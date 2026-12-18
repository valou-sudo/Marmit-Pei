'use strict';

(function () {
    const HYGIENE = 'Produits d’hygiène';
    if (!STOCK_CATEGORIES.placard.includes(HYGIENE)) {
        STOCK_CATEGORIES.placard.push(HYGIENE);
    }

    const locations = [
        ['all', 'Tous'],
        ['placard', 'Placards'],
        ['frigo', 'Frigo'],
        ['congelateur', 'Congélateur']
    ];

    // Les 16 photos sont réunies dans une seule image, de gauche à droite.
    const photoIndex = {
        'Riz, pâtes et féculents': 0,
        'Pâtes et riz': 0,
        'Conserves et bocaux': 1,
        'Conserves': 1,
        'Épices et condiments': 2,
        'Épices': 2,
        'Farines et pâtisserie': 3,
        'Pâtisserie': 3,
        'Huiles et vinaigres': 4,
        'Petit-déjeuner': 5,
        'Café et thé': 5,
        'Biscuits et gourmandises': 6,
        'Biscuits et goûters': 6,
        'Snacks': 6,
        'Boissons': 7,
        'Viandes et volailles': 8,
        'Viandes': 8,
        'Poissons et fruits de mer': 9,
        'Fruits et légumes': 10,
        'BOF et produits laitiers': 11,
        'Plats préparés': 12,
        'Plats préparés et restes': 12,
        'Plats maison': 12,
        'Pains et viennoiseries': 13,
        'Produits d’entretien': 14,
        'Entretien': 14,
        'Produits d’hygiène': 15
    };

    // La seconde planche possède 9 nouvelles photos, en 3 x 3.
    const extraPhotoIndex = {
        'Épicerie salée': 0,
        'Légumineuses': 1,
        'Sauces et condiments': 2,
        'Sauces': 2,
        'Charcuterie': 3,
        'Pâtes prêtes': 4,
        'Glaces et desserts': 5,
        'Autres surgelés': 6,
        'Boulangerie': 7
    };

    // Deux photos dédiées, indépendantes des planches.
    const individualPhotos = {
        'Épicerie salée': 'stock-epicerie-salee.webp',
        'Pâtes à tartiner et purées': 'stock-pates-tartiner.webp'
    };

    const style = document.createElement('style');
    style.textContent = `
        .mp-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
            margin: 14px 0;
        }
        @media (min-width: 650px) {
            .mp-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        }
        .mp-category {
            background: white;
            color: #315b43;
            border: 1px solid #e5d8c5;
            padding: 0;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            text-align: left;
            border-radius: 14px;
            height: 100%;
        }
        .mp-category-photo {
            display: block;
            width: 100%;
            aspect-ratio: 1;
            background: #e9dac4 url("stock-categories.webp") no-repeat;
            background-size: 400% 400%;
        }
        .mp-category-label {
            display: block;
            padding: 10px 10px 4px;
            font-weight: 700;
            overflow-wrap: anywhere;
        }
        .mp-category-count {
            display: block;
            padding: 0 10px 10px;
            margin-top: auto;
            color: #654532;
            font-size: 13px;
        }
        .mp-stock-row {
            background: white;
            border-radius: 12px;
            padding: 10px 12px;
            margin: 7px 0;
        }
        .mp-stock-top {
            display: flex;
            align-items: center;
            gap: 10px;
            justify-content: space-between;
        }
        .mp-stock-name { font-weight: 700; overflow-wrap: anywhere; }
        .mp-stock-quantity { color: #654532; margin-top: 3px; }
        .mp-stock-controls { display: flex; gap: 5px; flex-shrink: 0; }
        .mp-stock-controls button { min-width: 42px; min-height: 44px; padding: 8px; }
        .mp-stock-details { margin-top: 6px; color: #654532; font-size: 14px; }
        .mp-stock-details summary { cursor: pointer; padding: 6px 0; }
        .mp-stock-details p { margin: 5px 0; }
        .mp-stock-details .stock-actions { margin: 8px 0 0; }
        .mp-back { margin: 8px 0; }
        @media (max-width: 370px) {
            .mp-stock-top { flex-wrap: wrap; }
        }
    `;
    document.head.append(style);

    const openedDetails = new Set();
    let detailHome = null;

    function categoryOf(row) {
        return normalizeStockCategory(row.category, row.storage);
    }

    function countLabel(count) {
        return count + (count === 1 ? ' produit' : ' produits');
    }

    function selectCategory(category) {
        stockCategory = category;
        render();
        content.querySelector('.mp-back')?.focus();
    }

    function categoryTile(category, count) {
        const tile = btn('', () => selectCategory(category));
        tile.className = 'mp-category';

        const photo = el('span', '', 'mp-category-photo');
        const primary = Object.prototype.hasOwnProperty.call(photoIndex, category);
        const extra = Object.prototype.hasOwnProperty.call(extraPhotoIndex, category);
        const second = extra || !primary;
        const columns = second ? 3 : 4;
        const index = second
            ? (extra ? extraPhotoIndex[category] : 8)
            : photoIndex[category];

        if (second) {
            photo.style.backgroundImage = 'url("stock-categories-extra.webp")';
            photo.style.backgroundSize = '300% 300%';
        }
        photo.style.backgroundPosition =
            (index % columns) * 100 / (columns - 1) + '% ' +
            Math.floor(index / columns) * 100 / (columns - 1) + '%';

        if (Object.prototype.hasOwnProperty.call(individualPhotos, category)) {
            photo.style.backgroundImage = 'url("' + individualPhotos[category] + '")';
            photo.style.backgroundSize = '100% 100%';
            photo.style.backgroundPosition = 'center';
        }

        tile.append(
            photo,
            el('span', category, 'mp-category-label'),
            el('span', countLabel(count), 'mp-category-count')
        );
        return tile;
    }

    function compactStock(row) {
        // Réutilise les actions et informations de la fiche existante.
        const old = renderStockItem(row);
        const oldActions = old.querySelector('.stock-actions');
        const [minus, plus, modify, remove] = oldActions.children;
        const paragraphs = Array.from(old.querySelectorAll('p'));

        const card = el('article', '', 'mp-stock-row');
        const top = el('div', '', 'mp-stock-top');
        const info = el('div', '');
        info.append(
            el('div', row.name, 'mp-stock-name'),
            el('div', row.quantity + ' ' + row.unit, 'mp-stock-quantity')
        );

        minus.setAttribute('aria-label', 'Diminuer ' + row.name);
        plus.setAttribute('aria-label', 'Augmenter ' + row.name);

        modify.textContent = '✎';
        modify.setAttribute('aria-label', 'Modifier ' + row.name);
        modify.title = 'Modifier';

        const controls = el('div', '', 'mp-stock-controls');
        controls.append(minus, plus, modify);
        top.append(info, controls);

        const details = el('details', '', 'mp-stock-details');
        details.append(el('summary', 'Détails'));
        details.open = openedDetails.has(row.id);
        details.addEventListener('toggle', () => {
            if (!details.isConnected) return;
            if (details.open) openedDetails.add(row.id);
            else openedDetails.delete(row.id);
        });

        const actions = el('div', '', 'stock-actions');
        actions.append(remove);
        details.append(...paragraphs.slice(1), actions);

        card.append(top, details);
        return card;
    }

    renderStocks = function () {
        if (detailHome !== stockHome) {
            openedDetails.clear();
            detailHome = stockHome;
        }

        content.append(
            el('h1', 'Mes stocks'),
            btn('+ Ajouter un produit', () => editStock()),
            btn('Actualiser', loadStocks)
        );
        if (stockError) {
            content.append(el('p', stockError, 'warning'));
        }

        const filters = el('div', '', 'stock-actions');
        for (const [value, label] of locations) {
            const count = stockRows.filter(row =>
                value === 'all' || row.storage === value
            ).length;
            const button = btn(label + ' (' + count + ')', () => {
                stockFilter = value;
                stockCategory = 'all';
                render();
            });
            button.setAttribute('aria-pressed', String(stockFilter === value));
            filters.append(button);
        }
        content.append(filters);

        const rows = stockRows.filter(row =>
            stockFilter === 'all' || row.storage === stockFilter
        );

        if (stockCategory === 'all') {
            const counts = new Map();
            for (const row of rows) {
                const category = categoryOf(row);
                counts.set(category, (counts.get(category) || 0) + 1);
            }
            if (stockFilter === 'all' || stockFilter === 'placard') {
                if (!counts.has(HYGIENE)) counts.set(HYGIENE, 0);
            }

            const grid = el('div', '', 'mp-grid');
            for (const category of [...counts.keys()].sort(
                (a, b) => a.localeCompare(b, 'fr')
            )) {
                grid.append(categoryTile(category, counts.get(category)));
            }
            if (!counts.size) {
                content.append(el('p', 'Aucun produit dans cet emplacement.'));
            }
            content.append(grid);
            return;
        }

        const back = btn('← Toutes les catégories', () => {
            stockCategory = 'all';
            render();
        });
        back.className = 'mp-back';
        const selected = rows.filter(row => categoryOf(row) === stockCategory);
        content.append(
            back,
            el('h2', stockCategory + ' (' + selected.length + ')')
        );

        if (!selected.length) {
            content.append(el('p', 'Aucun produit dans cette catégorie.'));
            return;
        }

        for (const storage of ['placard', 'frigo', 'congelateur']) {
            const group = selected.filter(row => row.storage === storage);
            if (!group.length) continue;
            if (stockFilter === 'all') {
                content.append(el('h3', STORAGE_LABELS[storage]));
            }
            for (const row of group) {
                content.append(compactStock(row));
            }
        }
    };
})();
