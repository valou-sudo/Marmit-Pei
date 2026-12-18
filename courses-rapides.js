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

    renderAutomaticShoppingItem = function (stock) {
        return simplifyRow(originalAutomatic(stock));
    };

    renderManualShoppingItem = function (shopping) {
        return simplifyRow(originalManual(shopping));
    };
})();
