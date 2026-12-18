'use strict';

(function () {
    // Conserve toutes les actions et les données de courses existantes.
    const originalAutomatic = renderAutomaticShoppingItem;
    const originalManual = renderManualShoppingItem;

    function simplifyRow(row) {
        const quantity = row.querySelector('.shopping-quantity');

        if (quantity) {
            quantity.remove();
        }

        return row;
    }

    function makeStockClickable(row, stock) {
        const title = row.querySelector('.shopping-name');
        if (!title) return row;

        const button = btn('', () => {
            if (!stockHome || stockBusy || shoppingBusy) return;

            const current = stockRows.find(x => x.id === stock.id);

            if (!current) {
                render();
                return;
            }

            // Ne pas comptabiliser un achat déjà coché une deuxième fois.
            if (current.shopping_checked) {
                alert(
                    'Ce produit est déjà marqué comme acheté. ' +
                    'Décochez-le avant de corriger son stock, ' +
                    'ou utilisez Ranger mes courses.'
                );
                return;
            }

            editStock(current);
        });

        button.className = 'shopping-name';
        button.disabled = stockBusy || shoppingBusy;

        Object.assign(button.style, {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            textAlign: 'left',
            background: 'transparent',
            color: stock.shopping_checked ? '#8b8b8b' : '#315b43',
            padding: '8px 0',
            minHeight: '44px',
            textDecoration: stock.shopping_checked
                ? 'line-through'
                : 'none'
        });

        const name = el('span', stock.name);
        name.style.minWidth = '0';
        name.style.overflowWrap = 'anywhere';

        const arrow = el('span', '›');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.style.fontSize = '24px';

        button.setAttribute('aria-label', 'Modifier le stock : ' + stock.name);
        button.append(name, arrow);
        title.replaceWith(button);

        return row;
    }

    renderAutomaticShoppingItem = function (stock) {
        return makeStockClickable(
            simplifyRow(originalAutomatic(stock)),
            stock
        );
    };

    renderManualShoppingItem = function (shopping) {
        return simplifyRow(originalManual(shopping));
    };
})();
