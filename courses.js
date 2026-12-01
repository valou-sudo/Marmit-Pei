'use strict';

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

    if (active === 'courses' &&
        !content.querySelector('form')?.contains(document.activeElement)) {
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
        shoppingBusy = false;
        if (epoch === stockEpoch &&
            active === 'courses') render();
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

    const unit = document.createElement('input');
    unit.value = 'pièce';
    unit.required = true;
    unit.setAttribute('aria-label', 'Unité');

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
            !unit.value.trim() ||
            Number(quantity.value) <= 0) return;

        await addShopping(
            name.value.trim(),
            Number(quantity.value),
            unit.value.trim()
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

        const remove = btn('Supprimer', () => deleteShopping(x));

        check.disabled = shoppingBusy;
        remove.disabled = shoppingBusy;

        p.append(
            title,
            el('p', x.quantity + ' ' + x.unit),
            el('p', x.checked ? 'Acheté' : 'À acheter'),
            check,
            remove
        );

        content.append(p);
    }
}
