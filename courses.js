'use strict';

function getLowStocks() {
    return stockRows.filter(x =>
        x.permanent &&
        x.minimum_quantity !== null &&
        Number(x.quantity) <= Number(x.minimum_quantity)
    );
}

function renderCourses() {
    content.append(
        el('h1', 'Mes courses'),
        el('p', 'Produits à réapprovisionner'),
        btn('Actualiser', loadStocks)
    );

    if (stockError) {
        content.append(el('p', stockError, 'warning'));
        return;
    }

    const rows = getLowStocks();

    if (!rows.length) {
        content.append(
            panel('Tout est bon !', [
                'Aucun produit permanent à racheter.'
            ])
        );
        return;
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
