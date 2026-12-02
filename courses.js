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
    changeShopping(() =>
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

    changeShopping(() =>
        client.from('shopping_items')
            .delete()
            .eq('id', x.id)
            .eq('household_id', stockHome)
            .select('id')
    );
}

function editShopping(x) {
    if (shoppingBusy || !stockHome) return;

    const dialog = document.createElement('dialog');
    const form = document.createElement('form');

    dialog.append(form);

    const name = document.createElement('input');
    name.value = x.name;
    name.required = true;
    name.maxLength = 150;
    name.setAttribute('aria-label', 'Produit');

    const quantity = document.createElement('input');
    quantity.type = 'number';
    quantity.min = '0.001';
    quantity.step = 'any';
    quantity.value = x.quantity;
    quantity.required = true;
    quantity.setAttribute('aria-label', 'Quantité');

    const unit = createShoppingUnit(x.unit);

    const save = el('button', 'Enregistrer');
    save.type = 'submit';

    const cancel = el('button', 'Annuler');
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();

    form.append(
        el('h2', 'Modifier le produit'),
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
    };

    content.append(dialog);
    dialog.showModal();
}

function renderCourses() {
    content.append(
        el('h1', 'Mes courses'),
        btn('Actualiser', async () => {
            await loadStocks();
            await loadShopping();
        }),
        el('h2', 'Courses automatiques')
    );

    if (stockError) {
        content.append(el('p', stockError, 'warning'));
    } else {
        const rows = getLowStocks();

        if (!rows.length) {
            content.append(panel('Tout est bon !', [
                'Aucun produit permanent à racheter.'
            ]));
        }

        for (const x of rows) {
            const p = el('section', '', 'panel');

            p.append(
                el('h2', x.name),
                el('p', 'Stock restant : ' + x.quantity + ' ' + x.unit),
                el('p', 'Seuil minimum : ' + x.minimum_quantity),
                el('p', 'À réapprovisionner', 'warning')
            );

            content.append(p);
        }
    }

    content.append(el('h2', 'Courses manuelles'));

    if (shoppingError) {
        content.append(el('p', shoppingError, 'warning'));
    }

    const form = document.createElement('form');
    form.className = 'panel';

    const name = document.createElement('input');
    name.placeholder = 'Nom du produit';
    name.required = true;
    name.maxLength = 150;
    name.setAttribute('aria-label', 'Nom du produit');

    const quantity = document.createElement('input');
    quantity.type = 'number';
    quantity.min = '0.001';
    quantity.step = 'any';
    quantity.value = '1';
    quantity.required = true;
    quantity.setAttribute('aria-label', 'Quantité');

    const unit = createShoppingUnit();

    const add = el('button', '+ Ajouter aux courses');
    add.type = 'submit';
    add.disabled = shoppingBusy;

    form.append(
        el('h2', 'Ajouter un produit'),
        el('label', 'Produit'),
        name,
        el('label', 'Quantité'),
        quantity,
        el('label', 'Unité'),
        unit,
        add
    );

    form.onsubmit = async e => {
        e.preventDefault();

        if (!name.value.trim() ||
            !unit.value ||
            !Number.isFinite(Number(quantity.value)) ||
            Number(quantity.value) <= 0) return;

        await addShopping(
            name.value.trim(),
            Number(quantity.value),
            unit.value
        );
    };

    content.append(form);

    const manualRows = shoppingHome === stockHome
        ? shoppingRows : [];

    if (!manualRows.length) {
        content.append(el('p', 'Aucun produit ajouté manuellement.'));
    }

    for (const x of manualRows) {
        const p = el('section', '', 'panel');
        const title = el('h2', x.name);

        if (x.checked) {
            title.style.textDecoration = 'line-through';
        }

        const check = btn(
            x.checked ? 'Annuler acheté' : 'Marquer comme acheté',
            () => toggleShopping(x)
        );

        const edit = btn('Modifier', () => editShopping(x));
        const remove = btn('Supprimer', () => deleteShopping(x));

        check.disabled = shoppingBusy;
        edit.disabled = shoppingBusy;
        remove.disabled = shoppingBusy;

        const actions = el('div', '', 'stock-actions');

        actions.append(check, edit, remove);

        p.append(
            title,
            el('p', x.quantity + ' ' + x.unit),
            el('p', x.checked ? 'Acheté' : 'À acheter'),
            actions
        );

        content.append(p);
    }
}
