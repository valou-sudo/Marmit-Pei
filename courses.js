'use strict';

const shoppingUnits = [
    'pièce',
    'kg',
    'g',
'use strict';

const shoppingUnits = [
    'pièce',
    'kg',
    'g',
    'L',
    'cL',
    'mL',
    'paquet',
    'boîte',
    'bouteille',
    'sachet',
    'botte',
    'barquette',
    'douzaine'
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

let shoppingRows = [];
let shoppingHome = null;
let shoppingBusy = false;
let shoppingError = '';
let shoppingRequest = 0;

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
        if (epoch !== stockEpoch ||
            request !== shoppingRequest) return;

        shoppingRows = data || [];
        shoppingHome = id;
        shoppingError = '';

    } catch (e) {
        if (epoch !== stockEpoch ||
            request !== shoppingRequest) return;

        shoppingError = 'Courses indisponibles.';
    }

    if (
        active === 'courses' &&
        !content.querySelector('form')?.contains(document.activeElement) &&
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
        if (!data?.length) throw Error('Modification non confirmée');

        if (epoch === stockEpoch) {
            await loadShopping();
        }

    } catch (e) {
        if (epoch === stockEpoch) {
            shoppingError = 'Modification impossible. Réessayez.';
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

function addShopping(name, quantity, unit) {
    return changeShopping(() =>
        client.from('shopping_items').insert({
            household_id: stockHome,
            name: name,
            quantity: quantity,
            unit: unit,
            checked: false
        }).select('id')
    );
}

function toggleShopping(x) {
    return changeShopping(() =>
        client.from('shopping_items')
            .update({ checked: !x.checked })
            .eq('id', x.id)
            .eq('household_id', stockHome)
            .eq('checked', x.checked)
            .select('id')
    );
}

function deleteShopping(x) {
    if (!confirm('Supprimer ' + x.name + ' ?')) return;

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
    quantity.setAttribute('aria-label', 'Quantité');

    const unit = createShoppingUnit(x?.unit || 'pièce');

    const save = el(
        'button',
        x ? 'Enregistrer' : 'Ajouter aux courses'
    );

    save.type = 'submit';

    const cancel = el('button', 'Annuler');
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();

    form.append(
        el('h2', x ? 'Modifier le produit' : 'Ajouter un produit'),
        el('label', 'Produit'),
        name,
        el('label', 'Quantité'),
        quantity,
        el('label', 'Unité'),
        unit,
        save,
        cancel
    );

    dialog.addEventListener('close', () => dialog.remove());

    form.onsubmit = async e => {
        e.preventDefault();

        const newName = name.value.trim();
        const newQuantity = Number(quantity.value);
        const newUnit = unit.value;

        if (!newName ||
            !Number.isFinite(newQuantity) ||
            newQuantity <= 0 ||
            !newUnit) return;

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
    summary.setAttribute('aria-label', 'Actions pour ' + x.name);

    const actions = el('div', '', 'shopping-menu-actions');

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

function renderCourses() {
    const lowStocks = getLowStocks();

    const manualRows = shoppingHome === stockHome
        ? shoppingRows : [];

    const pending = manualRows.filter(x => !x.checked);
    const purchased = manualRows.filter(x => x.checked);

    const toolbar = el('div', '', 'shopping-toolbar');

    const add = btn('+ Ajouter un produit', () => shoppingDialog());
    add.disabled = shoppingBusy;

    toolbar.append(
        add,
        btn('Actualiser', async () => {
            await loadStocks();
            await loadShopping();
        })
    );

    content.append(
        el('h1', 'Mes courses'),
        toolbar
    );

    if (!stockError && !shoppingError && shoppingHome === stockHome) {
        content.append(
            el(
                'p',
                (lowStocks.length + pending.length) +
                ' produit(s) à acheter · ' +
                purchased.length +
                ' acheté(s)',
                'shopping-counter'
            )
        );
    }

    content.append(el('h2', 'Courses automatiques'));

    if (stockError) {
        content.append(el('p', stockError, 'warning'));
    } else {
        const automaticList = el('section', '', 'panel shopping-list');

        if (!lowStocks.length) {
            automaticList.append(
                el('p', 'Aucun produit à réapprovisionner.')
            );
        }

        for (const x of lowStocks) {
            const row = el('div', '', 'shopping-row');

            const info = el('div', '', 'shopping-info');

            info.append(
                el('strong', x.name),
                el(
                    'small',
                    'Stock minimum : ' + x.minimum_quantity + ' ' + x.unit,
                    'muted'
                )
            );

            row.append(
                el('span', '!', 'shopping-alert'),
                info,
                el(
                    'span',
                    'Stock actuel : ' + x.quantity + ' ' + x.unit,
                    'shopping-quantity'
                )
            );

            const missing = Math.max(
                0,
                Number(x.minimum_quantity) - Number(x.quantity)
            );

            info.append(
                el(
                    'small',
                    missing > 0
                        ? 'Quantité manquante : ' +
                          Number(missing.toFixed(9)) + ' ' + x.unit
                        : 'Seuil atteint : réapprovisionnement à prévoir',
                    'muted'
                )
            );

            automaticList.append(row);
        }

        content.append(automaticList);
    }

    content.append(el('h2', 'Courses manuelles'));

    if (shoppingError) {
        content.append(el('p', shoppingError, 'warning'));
    }

    const manualList = el('section', '', 'panel shopping-list');

    if (!manualRows.length) {
        manualList.append(
            el('p', 'Aucun produit ajouté manuellement.')
        );
    }

    for (const x of [...pending, ...purchased]) {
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

        const title = el('span', x.name, 'shopping-name');

        if (x.checked) {
            title.style.textDecoration = 'line-through';
        }

        row.append(
            check,
            title,
            el(
                'span',
                x.quantity + ' ' + x.unit,
                'shopping-quantity'
            ),
            shoppingActions(x)
        );

        manualList.append(row);
    }

    content.append(manualList);
}

    'L',
    'cL',
    'mL',
    'paquet',
    'boîte',
    'bouteille',
    'sachet',
    'botte',
    'barquette',
    'douzaine'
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

let shoppingRows = [];
let shoppingHome = null;
let shoppingBusy = false;
let shoppingError = '';
let shoppingRequest = 0;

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
        if (epoch !== stockEpoch ||
            request !== shoppingRequest) return;

        shoppingRows = data || [];
        shoppingHome = id;
        shoppingError = '';

    } catch (e) {
        if (epoch !== stockEpoch ||
            request !== shoppingRequest) return;

        shoppingError = 'Courses indisponibles.';
    }

    if (
        active === 'courses' &&
        !content.querySelector('form')?.contains(document.activeElement) &&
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
        if (!data?.length) throw Error('Modification non confirmée');

        if (epoch === stockEpoch) {
            await loadShopping();
        }

    } catch (e) {
        if (epoch === stockEpoch) {
            shoppingError = 'Modification impossible. Réessayez.';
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

function addShopping(name, quantity, unit) {
    return changeShopping(() =>
        client.from('shopping_items').insert({
            household_id: stockHome,
            name: name,
            quantity: quantity,
            unit: unit,
            checked: false
        }).select('id')
    );
}

function toggleShopping(x) {
    return changeShopping(() =>
        client.from('shopping_items')
            .update({ checked: !x.checked })
            .eq('id', x.id)
            .eq('household_id', stockHome)
            .eq('checked', x.checked)
            .select('id')
    );
}

function deleteShopping(x) {
    if (!confirm('Supprimer ' + x.name + ' ?')) return;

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
    quantity.setAttribute('aria-label', 'Quantité');

    const unit = createShoppingUnit(x?.unit || 'pièce');

    const save = el(
        'button',
        x ? 'Enregistrer' : 'Ajouter aux courses'
    );

    save.type = 'submit';

    const cancel = el('button', 'Annuler');
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();

    form.append(
        el('h2', x ? 'Modifier le produit' : 'Ajouter un produit'),
        el('label', 'Produit'),
        name,
        el('label', 'Quantité'),
        quantity,
        el('label', 'Unité'),
        unit,
        save,
        cancel
    );

    dialog.addEventListener('close', () => dialog.remove());

    form.onsubmit = async e => {
        e.preventDefault();

        const newName = name.value.trim();
        const newQuantity = Number(quantity.value);
        const newUnit = unit.value;

        if (!newName ||
            !Number.isFinite(newQuantity) ||
            newQuantity <= 0 ||
            !newUnit) return;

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
    summary.setAttribute('aria-label', 'Actions pour ' + x.name);

    const actions = el('div', '', 'shopping-menu-actions');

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

function renderCourses() {
    const lowStocks = getLowStocks();

    const manualRows = shoppingHome === stockHome
        ? shoppingRows : [];

    const pending = manualRows.filter(x => !x.checked);
    const purchased = manualRows.filter(x => x.checked);

    const toolbar = el('div', '', 'shopping-toolbar');

    const add = btn('+ Ajouter un produit', () => shoppingDialog());
    add.disabled = shoppingBusy;

    toolbar.append(
        add,
        btn('Actualiser', async () => {
            await loadStocks();
            await loadShopping();
        })
    );

    content.append(
        el('h1', 'Mes courses'),
        toolbar
    );

    if (!stockError && !shoppingError && shoppingHome === stockHome) {
        content.append(
            el(
                'p',
                (lowStocks.length + pending.length) +
                ' produit(s) à acheter · ' +
                purchased.length +
                ' acheté(s)',
                'shopping-counter'
            )
        );
    }

    content.append(el('h2', 'Courses automatiques'));

    if (stockError) {
        content.append(el('p', stockError, 'warning'));
    } else {
        const automaticList = el('section', '', 'panel shopping-list');

        if (!lowStocks.length) {
            automaticList.append(
                el('p', 'Aucun produit à réapprovisionner.')
            );
        }

        for (const x of lowStocks) {
            const row = el('div', '', 'shopping-row');

            const info = el('div', '', 'shopping-info');

            info.append(
                el('strong', x.name),
                el(
                    'small',
                    'Minimum : ' + x.minimum_quantity,
                    'muted'
                )
            );

            row.append(
                el('span', '!', 'shopping-alert'),
                info,
                el(
                    'span',
                    'Reste : ' + x.quantity + ' ' + x.unit,
                    'shopping-quantity'
                )
            );

            automaticList.append(row);
        }

        content.append(automaticList);
    }

    content.append(el('h2', 'Courses manuelles'));

    if (shoppingError) {
        content.append(el('p', shoppingError, 'warning'));
    }

    const manualList = el('section', '', 'panel shopping-list');

    if (!manualRows.length) {
        manualList.append(
            el('p', 'Aucun produit ajouté manuellement.')
        );
    }

    for (const x of [...pending, ...purchased]) {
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

        const title = el('span', x.name, 'shopping-name');

        if (x.checked) {
            title.style.textDecoration = 'line-through';
        }

        row.append(
            check,
            title,
            el(
                'span',
                x.quantity + ' ' + x.unit,
                'shopping-quantity'
            ),
            shoppingActions(x)
        );

        manualList.append(row);
    }

    content.append(manualList);
}
