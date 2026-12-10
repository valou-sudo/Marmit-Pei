'use strict';

const shoppingUnits = [
    'pièce', 'kg', 'g', 'L', 'cL', 'mL',
    'paquet', 'boîte', 'bouteille', 'sachet',
    'botte', 'barquette', 'douzaine',
    'plaquette', 'sac', 'brique', 'bocal',
    'pot', 'tube', 'tablette', 'rouleau',
    'lot', 'pack', 'filet'
];

function createShoppingUnit(value = 'pièce') {
    const select = document.createElement('select');

    select.required = true;
    select.setAttribute('aria-label', 'Unité');

    const units = [...shoppingUnits];

    if (value && !units.includes(value)) {
        units.push(value);
    }

    for (const unit of units) {
        const option = el('option', unit);
        option.value = unit;
        select.append(option);
    }

    select.value = value;

    return select;
}

function getLowStocks() {
    return stockRows.filter(x =>
        x.permanent &&
        x.minimum_quantity !== null &&
        Number(x.quantity) <= Number(x.minimum_quantity)
    );
}

function formatShoppingNumber(value) {
    return Number(value).toLocaleString('fr-FR', {
        maximumFractionDigits: 9
    });
}

function pluralShoppingUnit(unit, quantity) {
    if (Number(quantity) <= 1) return unit;

    const plurals = {
        'pièce': 'pièces',
        'paquet': 'paquets',
        'boîte': 'boîtes',
        'bouteille': 'bouteilles',
        'sachet': 'sachets',
        'botte': 'bottes',
        'barquette': 'barquettes',
        'douzaine': 'douzaines',
        'plaquette': 'plaquettes',
        'sac': 'sacs',
        'brique': 'briques',
        'bocal': 'bocaux',
        'pot': 'pots',
        'tube': 'tubes',
        'tablette': 'tablettes',
        'rouleau': 'rouleaux',
        'lot': 'lots',
        'pack': 'packs',
        'filet': 'filets',
        'carton': 'cartons',
        'cagette': 'cagettes'
    };

    return plurals[unit] || unit;
}

function formatShoppingQuantity(quantity, unit) {
    return formatShoppingNumber(quantity) +
        ' ' +
        pluralShoppingUnit(unit, quantity);
}

// CALCUL DES ACHATS AUTOMATIQUES

function getAutomaticPurchaseDetails(x) {
    const current = Number(x.quantity);
    const minimum = Number(x.minimum_quantity);

    const missing = Math.max(
        0,
        Number((minimum - current).toFixed(9))
    );

    const packageQuantity = Number(x.purchase_quantity);
    const packageUnit = String(x.purchase_unit || '').trim();

    if (
        packageUnit &&
        Number.isFinite(packageQuantity) &&
        packageQuantity > 0
    ) {
        const ratio = Number(
            (missing / packageQuantity).toFixed(9)
        );

        const packageCount = Math.max(
            1,
            Math.ceil(ratio)
        );

        return {
            packaged: true,
            count: packageCount,
            packageQuantity: packageQuantity,
            packageUnit: packageUnit,
            quantity: packageCount * packageQuantity
        };
    }

    return {
        packaged: false,
        count: 1,
        packageQuantity: missing > 0 ? missing : 1,
        packageUnit: x.unit,
        quantity: missing > 0 ? missing : 1
    };
}

function getAutomaticPurchase(x) {
    const details = getAutomaticPurchaseDetails(x);

    if (details.packaged) {
        let label = formatShoppingQuantity(
            details.count,
            details.packageUnit
        );

        if (x.unit === 'pièce') {
            label += ' de ' +
                formatShoppingNumber(
                    details.packageQuantity
                );
        } else {
            label += ' de ' +
                formatShoppingQuantity(
                    details.packageQuantity,
                    x.unit
                );
        }

        return label;
    }

    const missing = Math.max(
        0,
        Number(
            (
                Number(x.minimum_quantity) -
                Number(x.quantity)
            ).toFixed(9)
        )
    );

    if (missing > 0) {
        return formatShoppingQuantity(
            missing,
            x.unit
        );
    }

    return 'À prévoir';
}

let shoppingRows = [];
let shoppingHome = null;
let shoppingBusy = false;
let shoppingError = '';
let shoppingRequest = 0;

// CHARGEMENT DES COURSES MANUELLES

async function loadShopping() {
    const id = stockHome;
    const epoch = stockEpoch;
    const request = ++shoppingRequest;

    if (!id) return;

    try {
        const { data, error } = await client
            .from('shopping_items')
            .select('*')
            .eq('household_id', id)
            .order('created_at');

        if (error) throw error;

        if (
            epoch !== stockEpoch ||
            request !== shoppingRequest
        ) return;

        shoppingRows = data || [];
        shoppingHome = id;
        shoppingError = '';

    } catch (e) {
        if (
            epoch !== stockEpoch ||
            request !== shoppingRequest
        ) return;

        shoppingError = 'Courses indisponibles.';
    }

    if (
        active === 'courses' &&
        !content.querySelector('form')
            ?.contains(document.activeElement) &&
        !content.querySelector('dialog[open]')
    ) {
        render();
    }
}

async function changeShopping(action) {
    if (shoppingBusy || !stockHome) return;

    const epoch = stockEpoch;

    shoppingBusy = true;

    try {
        const { data, error } = await action();

        if (error) throw error;

        if (!data?.length) {
            throw Error('Modification non confirmée');
        }

        if (epoch === stockEpoch) {
            await loadShopping();
        }

    } catch (e) {
        if (epoch === stockEpoch) {
            shoppingError =
                'Modification impossible. Réessayez.';
        }

    } finally {
        if (epoch === stockEpoch) {
            shoppingBusy = false;

            if (active === 'courses') {
                render();
            }
        }
    }
}

// VALIDATION DES COURSES AUTOMATIQUES

async function toggleAutomaticShopping(x) {
    if (shoppingBusy || !stockHome) return;

    const home = stockHome;
    const epoch = stockEpoch;

    const previousChecked =
        Boolean(x.shopping_checked);

    const newChecked = !previousChecked;

    shoppingBusy = true;
    shoppingError = '';

    try {
        const { data, error } = await client
            .from('stock_items')
            .update({
                shopping_checked: newChecked,
                shopping_checked_at: newChecked
                    ? new Date().toISOString()
                    : null
            })
            .eq('id', x.id)
            .eq('household_id', home)
            .eq('shopping_checked', previousChecked)
            .select('id');

        if (error) throw error;

        if (!data?.length) {
            throw Error('Modification non confirmée');
        }

        if (
            epoch === stockEpoch &&
            home === stockHome
        ) {
            await loadStocks();
        }

    } catch (e) {
        if (
            epoch === stockEpoch &&
            home === stockHome
        ) {
            await loadStocks();

            if (
                epoch === stockEpoch &&
                home === stockHome
            ) {
                shoppingError =
                    'Validation impossible. Réessayez.';
            }
        }

    } finally {
        if (
            epoch === stockEpoch &&
            home === stockHome
        ) {
            shoppingBusy = false;

            if (active === 'courses') {
                render();
            }
        }
    }
}

// RANGEMENT DES COURSES AUTOMATIQUES

function getPurchasedAutomaticStocks() {
    return stockRows
        .filter(x => Boolean(x.shopping_checked))
        .sort(
            (a, b) => a.name.localeCompare(
                b.name,
                'fr'
            )
        );
}

function createStorageQuantityInput(
    value,
    label,
    integer = false
) {
    const input = document.createElement('input');

    input.type = 'number';
    input.min = integer ? '1' : '0.000000001';
    input.step = integer ? '1' : 'any';
    input.value = value;
    input.required = true;

    input.setAttribute('aria-label', label);

    return input;
}

function storageDialog() {
    if (
        shoppingBusy ||
        stockBusy ||
        !stockHome ||
        stockError
    ) return;

    const items = getPurchasedAutomaticStocks();

    if (!items.length) return;

    const home = stockHome;
    const epoch = stockEpoch;

    const dialog = document.createElement('dialog');
    const form = document.createElement('form');

    dialog.append(form);

    form.append(
        el('h2', 'Ranger mes courses'),
        el(
            'p',
            'Confirmez les quantités réellement achetées.',
            'muted'
        )
    );

    const entries = [];

    for (const x of items) {
        const details = getAutomaticPurchaseDetails(x);

        const panel = el(
            'section',
            '',
            'panel'
        );

        panel.append(
            el('h3', x.name),
            el(
                'p',
                'Stock actuel : ' +
                formatShoppingQuantity(
                    x.quantity,
                    x.unit
                ),
                'muted'
            )
        );

        const includeLabel = el(
            'label',
            'Ranger ce produit'
        );

        const include =
            document.createElement('input');

        include.type = 'checkbox';
        include.checked = true;

        includeLabel.prepend(include);

        panel.append(includeLabel);

        const fields = el('div', '');

        let countInput = null;
        let packageInput = null;
        let quantityInput = null;

        if (details.packaged) {
            const countLabel = el(
                'label',
                'Nombre de conditionnements (' +
                pluralShoppingUnit(
                    details.packageUnit,
                    2
                ) +
                ')'
            );

            countInput = createStorageQuantityInput(
                details.count,
                'Nombre de conditionnements pour ' +
                x.name,
                true
            );

            countLabel.append(countInput);

            const packageLabel = el(
                'label',
                'Quantité par conditionnement (' +
                x.unit +
                ')'
            );

            packageInput = createStorageQuantityInput(
                details.packageQuantity,
                'Quantité par conditionnement pour ' +
                x.name
            );

            packageLabel.append(packageInput);

            fields.append(
                countLabel,
                packageLabel
            );

        } else {
            const quantityLabel = el(
                'label',
                'Quantité achetée (' +
                x.unit +
                ')'
            );

            quantityInput = createStorageQuantityInput(
                details.quantity,
                'Quantité achetée pour ' +
                x.name
            );

            quantityLabel.append(quantityInput);

            fields.append(quantityLabel);
        }

        const added = el('p', '', 'muted');
        const preview = el('p', '');

        fields.append(added, preview);

        panel.append(fields);

        function getQuantity() {
            if (details.packaged) {
                return Number(
                    (
                        Number(countInput.value) *
                        Number(packageInput.value)
                    ).toFixed(9)
                );
            }

            return Number(
                Number(quantityInput.value).toFixed(9)
            );
        }

        function updatePreview() {
            const quantity = getQuantity();

            const valid =
                Number.isFinite(quantity) &&
                quantity > 0;

            if (!valid) {
                added.textContent =
                    'Indiquez une quantité valide.';

                preview.textContent = '';

                return;
            }

            const next = Number(
                (
                    Number(x.quantity) + quantity
                ).toFixed(9)
            );

            added.textContent =
                'Quantité à ajouter : ' +
                formatShoppingQuantity(
                    quantity,
                    x.unit
                );

            preview.textContent =
                'Nouveau stock estimé : ' +
                formatShoppingQuantity(
                    next,
                    x.unit
                );
        }

        const inputs = [
            countInput,
            packageInput,
            quantityInput
        ].filter(Boolean);

        for (const input of inputs) {
            input.addEventListener(
                'input',
                updatePreview
            );
        }

        include.onchange = () => {
            fields.hidden = !include.checked;

            for (const input of inputs) {
                input.disabled = !include.checked;
            }
        };

        updatePreview();

        entries.push({
            stock: x,
            include: include,
            getQuantity: getQuantity,
            inputs: inputs
        });

        form.append(panel);
    }

    const message = el('p', '', 'warning');

    message.setAttribute('role', 'status');

    const save = el(
        'button',
        'Valider le rangement'
    );

    save.type = 'submit';

    const cancel = el('button', 'Annuler');

    cancel.type = 'button';

    cancel.onclick = () => {
        if (!shoppingBusy) {
            dialog.close();
        }
    };

    form.append(
        message,
        save,
        cancel
    );

    dialog.addEventListener(
        'cancel',
        e => {
            if (shoppingBusy) {
                e.preventDefault();
            }
        }
    );

    dialog.addEventListener(
        'close',
        () => dialog.remove()
    );

    form.onsubmit = async e => {
        e.preventDefault();

        if (
            shoppingBusy ||
            stockBusy ||
            home !== stockHome ||
            epoch !== stockEpoch
        ) return;

        const selected = entries.filter(
            entry => entry.include.checked
        );

        if (!selected.length) {
            message.textContent =
                'Sélectionnez au moins un produit.';

            return;
        }

        const payload = [];

        for (const entry of selected) {
            const quantity = entry.getQuantity();

            if (
                !Number.isFinite(quantity) ||
                quantity <= 0 ||
                !entry.stock.shopping_checked_at ||
                entry.inputs.some(
                    input => !input.checkValidity()
                )
            ) {
                message.textContent =
                    'Vérifiez les informations de ' +
                    entry.stock.name +
                    '.';

                return;
            }

            payload.push({
                id: entry.stock.id,
                quantity: quantity,
                checked_at:
                    entry.stock.shopping_checked_at
            });
        }

        shoppingBusy = true;
        shoppingError = '';

        save.disabled = true;
        cancel.disabled = true;

        const controls = Array.from(
            form.querySelectorAll('input')
        );

        const previousStates = controls.map(
            input => input.disabled
        );

        for (const input of controls) {
            input.disabled = true;
        }

        message.textContent =
            'Rangement en cours…';

        try {
            const { data, error } = await client.rpc(
                'store_automatic_shopping',
                {
                    p_household_id: home,
                    p_items: payload
                }
            );

            if (error) throw error;

            if (Number(data) !== payload.length) {
                throw Error(
                    'Rangement non confirmé'
                );
            }

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            dialog.close();

            await loadStocks();

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            shoppingBusy = false;

            if (active === 'courses') {
                render();
            }

            alert(
                payload.length +
                ' produit(s) rangé(s) avec succès.'
            );

        } catch (e) {
            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            console.error(
                'Erreur de rangement :',
                e
            );

            await loadStocks();

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            shoppingBusy = false;

            if (dialog.open) {
                message.textContent =
                    'Rangement non confirmé. ' +
                    'Fermez cette fenêtre et vérifiez ' +
                    'vos stocks avant de réessayer.';

                save.disabled = true;
                cancel.disabled = false;

                for (let i = 0; i < controls.length; i++) {
                    controls[i].disabled =
                        previousStates[i];
                }

                dialog.addEventListener(
                    'close',
                    () => {
                        if (active === 'courses') {
                            render();
                        }
                    },
                    { once: true }
                );

            } else if (active === 'courses') {
                render();
            }

        } finally {
            if (
                epoch === stockEpoch &&
                home === stockHome
            ) {
                shoppingBusy = false;
            }
        }
    };

    content.append(dialog);

    dialog.showModal();
}

// AJOUT DES COURSES MANUELLES

function addShopping(name, quantity, unit) {
    return changeShopping(() =>
        client.from('shopping_items')
            .insert({
                household_id: stockHome,
                name: name,
                quantity: quantity,
                unit: unit,
                checked: false
            })
            .select('id')
    );
}

function toggleShopping(x) {
    return changeShopping(() =>
        client.from('shopping_items')
            .update({
                checked: !x.checked
            })
            .eq('id', x.id)
            .eq('household_id', stockHome)
            .eq('checked', x.checked)
            .select('id')
    );
}

function deleteShopping(x) {
    if (!confirm('Supprimer ' + x.name + ' ?')) {
        return;
    }

    return changeShopping(() =>
        client.from('shopping_items')
            .delete()
            .eq('id', x.id)
            .eq('household_id', stockHome)
            .select('id')
    );
}

function shoppingDialog(x = null) {
    if (shoppingBusy || !stockHome) return;

    const dialog = document.createElement('dialog');
    const form = document.createElement('form');

    dialog.append(form);

    const name = document.createElement('input');

    name.value = x?.name || '';
    name.placeholder = 'Nom du produit';
    name.required = true;
    name.maxLength = 150;
    name.setAttribute('aria-label', 'Produit');

    const quantity = document.createElement('input');

    quantity.type = 'number';
    quantity.min = '0.001';
    quantity.step = 'any';
    quantity.value = x?.quantity ?? 1;
    quantity.required = true;

    quantity.setAttribute(
        'aria-label',
        'Quantité'
    );

    const unit = createShoppingUnit(
        x?.unit || 'pièce'
    );

    const save = el(
        'button',
        x ? 'Enregistrer' : 'Ajouter aux courses'
    );

    save.type = 'submit';

    const cancel = el('button', 'Annuler');

    cancel.type = 'button';
    cancel.onclick = () => dialog.close();

    form.append(
        el(
            'h2',
            x ? 'Modifier le produit' : 'Ajouter un produit'
        ),
        el('label', 'Produit'),
        name,
        el('label', 'Quantité'),
        quantity,
        el('label', 'Unité'),
        unit,
        save,
        cancel
    );

    dialog.addEventListener(
        'close',
        () => dialog.remove()
    );

    form.onsubmit = async e => {
        e.preventDefault();

        const newName = name.value.trim();
        const newQuantity = Number(quantity.value);
        const newUnit = unit.value;

        if (
            !newName ||
            !Number.isFinite(newQuantity) ||
            newQuantity <= 0 ||
            !newUnit
        ) return;

        dialog.close();

        if (x) {
            await changeShopping(() =>
                client.from('shopping_items')
                    .update({
                        name: newName,
                        quantity: newQuantity,
                        unit: newUnit
                    })
                    .eq('id', x.id)
                    .eq('household_id', stockHome)
                    .eq('name', x.name)
                    .eq('quantity', x.quantity)
                    .eq('unit', x.unit)
                    .select('id')
            );

        } else {
            await addShopping(
                newName,
                newQuantity,
                newUnit
            );
        }
    };

    content.append(dialog);

    dialog.showModal();
}

function editShopping(x) {
    shoppingDialog(x);
}

function shoppingActions(x) {
    const menu = document.createElement('details');

    menu.className = 'shopping-menu';

    const summary = el('summary', '⋮');

    summary.setAttribute(
        'aria-label',
        'Actions pour ' + x.name
    );

    const actions = el(
        'div',
        '',
        'shopping-menu-actions'
    );

    const edit = btn('Modifier', () => {
        menu.open = false;
        editShopping(x);
    });

    const remove = btn('Supprimer', () => {
        menu.open = false;
        deleteShopping(x);
    });

    edit.disabled = shoppingBusy;
    remove.disabled = shoppingBusy;

    actions.append(edit, remove);
    menu.append(summary, actions);

    return menu;
}

// AFFICHAGE DES COURSES AUTOMATIQUES

function renderAutomaticShoppingItem(x) {
    const checked = Boolean(x.shopping_checked);

    const row = el(
        'div',
        '',
        checked
            ? 'shopping-row shopping-checked'
            : 'shopping-row'
    );

    const check = document.createElement('input');

    check.type = 'checkbox';
    check.checked = checked;
    check.disabled = shoppingBusy;
    check.className = 'shopping-checkbox';

    check.setAttribute(
        'aria-label',
        checked
            ? 'Annuler acheté : ' + x.name
            : 'Marquer comme acheté : ' + x.name
    );

    check.onchange = async () => {
        check.disabled = true;
        await toggleAutomaticShopping(x);
    };

    const title = el(
        'span',
        x.name,
        'shopping-name'
    );

    const quantity = el(
        'span',
        getAutomaticPurchase(x),
        'shopping-quantity'
    );

    if (checked) {
        title.style.textDecoration = 'line-through';
        quantity.style.textDecoration = 'line-through';
    }

    row.append(
        check,
        title,
        quantity
    );

    return row;
}

// AFFICHAGE DES COURSES MANUELLES

function renderManualShoppingItem(x) {
    const row = el(
        'div',
        '',
        x.checked
            ? 'shopping-row shopping-checked'
            : 'shopping-row'
    );

    const check = document.createElement('input');

    check.type = 'checkbox';
    check.checked = x.checked;
    check.disabled = shoppingBusy;
    check.className = 'shopping-checkbox';

    check.setAttribute(
        'aria-label',
        x.checked
            ? 'Annuler acheté : ' + x.name
            : 'Marquer comme acheté : ' + x.name
    );

    check.onchange = async () => {
        check.disabled = true;
        await toggleShopping(x);
    };

    const title = el(
        'span',
        x.name,
        'shopping-name'
    );

    const quantity = el(
        'span',
        formatShoppingQuantity(
            x.quantity,
            x.unit
        ),
        'shopping-quantity'
    );

    if (x.checked) {
        title.style.textDecoration = 'line-through';
        quantity.style.textDecoration = 'line-through';
    }

    row.append(
        check,
        title,
        quantity,
        shoppingActions(x)
    );

    return row;
}

// PAGE MES COURSES

function renderCourses() {
    const lowStocks = getLowStocks()
        .slice()
        .sort(
            (a, b) => a.name.localeCompare(
                b.name,
                'fr'
            )
        );

    const automaticPending = lowStocks.filter(
        x => !x.shopping_checked
    );

    const automaticPurchased =
        getPurchasedAutomaticStocks();

    const manualRows = shoppingHome === stockHome
        ? shoppingRows
        : [];

    const pending = manualRows.filter(
        x => !x.checked
    );

    const purchased = manualRows.filter(
        x => x.checked
    );

    const totalPending =
        automaticPending.length +
        pending.length;

    const totalPurchased =
        automaticPurchased.length +
        purchased.length;

    // BARRE D'OUTILS PRINCIPALE

    const toolbar = el(
        'div',
        '',
        'shopping-toolbar'
    );

    const refresh = btn(
        'Actualiser',
        async () => {
            await loadStocks();
            await loadShopping();
        }
    );

    refresh.disabled = shoppingBusy || stockBusy;

    toolbar.append(refresh);

    // BOUTON RANGER MES COURSES

    if (automaticPurchased.length && !stockError) {
        const store = btn(
            'Ranger mes courses (' +
            automaticPurchased.length +
            ')',
            storageDialog
        );

        store.disabled =
            shoppingBusy || stockBusy;

        toolbar.append(store);
    }

    content.append(
        el('h1', 'Mes courses'),
        toolbar
    );

    if (
        !stockError &&
        !shoppingError &&
        shoppingHome === stockHome
    ) {
        content.append(
            el(
                'p',
                totalPending +
                ' produit(s) à acheter · ' +
                totalPurchased +
                ' acheté(s)',
                'shopping-counter'
            )
        );
    }

    if (shoppingError) {
        content.append(
            el('p', shoppingError, 'warning')
        );
    }

    // COURSES AUTOMATIQUES

    content.append(
        el('h2', 'Courses automatiques')
    );

    if (stockError) {
        content.append(
            el('p', stockError, 'warning')
        );

    } else {
        const automaticList = el(
            'section',
            '',
            'panel shopping-list'
        );

        if (
            !automaticPending.length &&
            !automaticPurchased.length
        ) {
            automaticList.append(
                el(
                    'p',
                    'Aucun produit à réapprovisionner.'
                )
            );
        }

        for (const x of [
            ...automaticPending,
            ...automaticPurchased
        ]) {
            automaticList.append(
                renderAutomaticShoppingItem(x)
            );
        }

        content.append(automaticList);
    }

    // COURSES MANUELLES

    content.append(
        el('h2', 'Courses manuelles')
    );

    const manualToolbar = el(
        'div',
        '',
        'shopping-toolbar'
    );

    const add = btn(
        '+ Ajouter un produit',
        () => shoppingDialog()
    );

    add.disabled = shoppingBusy;

    manualToolbar.append(add);

    content.append(manualToolbar);

    const manualList = el(
        'section',
        '',
        'panel shopping-list'
    );

    if (!manualRows.length) {
        manualList.append(
            el(
                'p',
                'Aucun produit ajouté manuellement.'
            )
        );
    }

    for (const x of [
        ...pending,
        ...purchased
    ]) {
        manualList.append(
            renderManualShoppingItem(x)
        );
    }

    content.append(manualList);
}
