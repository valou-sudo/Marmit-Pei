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

// CHARGEMENT DES COURSES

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

// PRODUITS ACHETES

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

function getPurchasedManualShopping() {
    if (shoppingHome !== stockHome) {
        return [];
    }

    return shoppingRows
        .filter(x => Boolean(x.checked))
        .sort(
            (a, b) => a.name.localeCompare(
                b.name,
                'fr'
            )
        );
}

// OUTILS DU RANGEMENT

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

function createStorageField(label, control) {
    const wrapper = el('label', label);

    wrapper.append(control);

    return wrapper;
}

function createStorageSelect(options) {
    const select = document.createElement('select');

    for (const item of options) {
        const option = el('option', item.label);

        option.value = item.value;

        select.append(option);
    }

    return select;
}

function normalizeStorageName(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/œ/g, 'oe')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/\s+/g, ' ');
}

function getStorageLocationLabel(value) {
    const labels = {
        frigo: 'Frigo',
        placard: 'Placard',
        congelateur: 'Congélateur'
    };

    return labels[value] || value;
}

function convertStorageQuantity(
    quantity,
    fromUnit,
    toUnit
) {
    const value = Number(quantity);

    if (!Number.isFinite(value)) {
        return null;
    }

    if (fromUnit === toUnit) {
        return value;
    }

    const mass = {
        kg: 1000,
        g: 1
    };

    const volume = {
        L: 1000,
        cL: 10,
        mL: 1
    };

    if (
        Object.hasOwn(mass, fromUnit) &&
        Object.hasOwn(mass, toUnit)
    ) {
        return value *
            mass[fromUnit] /
            mass[toUnit];
    }

    if (
        Object.hasOwn(volume, fromUnit) &&
        Object.hasOwn(volume, toUnit)
    ) {
        return value *
            volume[fromUnit] /
            volume[toUnit];
    }

    if (
        fromUnit === 'douzaine' &&
        toUnit === 'pièce'
    ) {
        return value * 12;
    }

    if (
        fromUnit === 'pièce' &&
        toUnit === 'douzaine'
    ) {
        return value / 12;
    }

    return null;
}

function getManualSuggestedQuantity(
    shopping,
    stock
) {
    const converted = convertStorageQuantity(
        shopping.quantity,
        shopping.unit,
        stock.unit
    );

    if (converted !== null) {
        return Number(converted.toFixed(9));
    }

    if (
        shopping.unit === stock.purchase_unit &&
        Number(stock.purchase_quantity) > 0
    ) {
        return Number(
            (
                Number(shopping.quantity) *
                Number(stock.purchase_quantity)
            ).toFixed(9)
        );
    }

    return null;
}

function getStorageCatalogueProduct(name) {
    if (
        typeof PRODUCT_CATALOGUE === 'undefined' ||
        !Array.isArray(PRODUCT_CATALOGUE)
    ) {
        return null;
    }

    const normalized = normalizeStorageName(name);

    return PRODUCT_CATALOGUE.find(
        product =>
            normalizeStorageName(product[0]) ===
            normalized
    ) || null;
}

function getStorageCategoryOptions(storage) {
    const categories = new Set([
        'Non classé'
    ]);

    if (
        typeof PRODUCT_CATALOGUE !== 'undefined' &&
        Array.isArray(PRODUCT_CATALOGUE)
    ) {
        for (const product of PRODUCT_CATALOGUE) {
            if (
                product[1] === storage &&
                product[2]
            ) {
                categories.add(product[2]);
            }
        }
    }

    for (const stock of stockRows) {
        if (
            stock.storage === storage &&
            stock.category
        ) {
            categories.add(stock.category);
        }
    }

    return [...categories].sort(
        (a, b) => a.localeCompare(b, 'fr')
    );
}

// PANNEAU DE RANGEMENT AUTOMATIQUE

function createAutomaticStorageEntry(x) {
    const details = getAutomaticPurchaseDetails(x);

    const panel = el('section', '', 'panel');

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

    const include =
        document.createElement('input');

    include.type = 'checkbox';
    include.checked = true;

    const includeLabel = el(
        'label',
        'Ranger ce produit'
    );

    includeLabel.prepend(include);

    panel.append(includeLabel);

    const fields = el('div', '');

    let countInput = null;
    let packageInput = null;
    let quantityInput = null;

    if (details.packaged) {
        countInput = createStorageQuantityInput(
            details.count,
            'Nombre de conditionnements pour ' +
            x.name,
            true
        );

        packageInput = createStorageQuantityInput(
            details.packageQuantity,
            'Quantité par conditionnement pour ' +
            x.name
        );

        fields.append(
            createStorageField(
                'Nombre de conditionnements (' +
                pluralShoppingUnit(
                    details.packageUnit,
                    2
                ) +
                ')',
                countInput
            ),
            createStorageField(
                'Quantité par conditionnement (' +
                x.unit +
                ')',
                packageInput
            )
        );

    } else {
        quantityInput = createStorageQuantityInput(
            details.quantity,
            'Quantité achetée pour ' +
            x.name
        );

        fields.append(
            createStorageField(
                'Quantité achetée (' +
                x.unit +
                ')',
                quantityInput
            )
        );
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

        if (
            !Number.isFinite(quantity) ||
            quantity <= 0
        ) {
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

    return {
        panel: panel,
        include: include,
        type: 'automatic',

        getPayload() {
            const quantity = getQuantity();

            if (
                !Number.isFinite(quantity) ||
                quantity <= 0 ||
                !x.shopping_checked_at ||
                inputs.some(
                    input => !input.checkValidity()
                )
            ) {
                throw Error(
                    'Vérifiez les informations de ' +
                    x.name +
                    '.'
                );
            }

            return {
                id: x.id,
                quantity: quantity,
                checked_at:
                    x.shopping_checked_at
            };
        }
    };
}

// PANNEAU DE RANGEMENT MANUEL

function createManualStorageEntry(x) {
    const panel = el('section', '', 'panel');

    panel.append(
        el('h3', x.name),
        el(
            'p',
            'Achat prévu : ' +
            formatShoppingQuantity(
                x.quantity,
                x.unit
            ),
            'muted'
        )
    );

    const include =
        document.createElement('input');

    include.type = 'checkbox';
    include.checked = true;

    const includeLabel = el(
        'label',
        'Traiter ce produit'
    );

    includeLabel.prepend(include);

    panel.append(includeLabel);

    const fields = el('div', '');

    panel.append(fields);

    const action = createStorageSelect([
        {
            value: '',
            label: 'Choisir une action'
        },
        {
            value: 'existing',
            label: 'Ajouter à un stock existant'
        },
        {
            value: 'new',
            label: 'Créer un nouveau produit'
        },
        {
            value: 'remove',
            label: 'Retirer sans stocker'
        }
    ]);

    action.required = true;

    fields.append(
        createStorageField(
            'Que faire de cet achat ?',
            action
        )
    );

    // RECHERCHE DES STOCKS EXISTANTS

    const sortedStocks = stockRows
        .slice()
        .sort(
            (a, b) => a.name.localeCompare(
                b.name,
                'fr'
            )
        );

    const matches = sortedStocks.filter(
        stock =>
            normalizeStorageName(stock.name) ===
            normalizeStorageName(x.name)
    );

    const existingFields = el('div', '');

    const stockOptions = [
        {
            value: '',
            label: 'Sélectionner un produit'
        }
    ];

    for (const stock of sortedStocks) {
        stockOptions.push({
            value: stock.id,
            label:
                stock.name +
                ' (' +
                getStorageLocationLabel(
                    stock.storage
                ) +
                ' - ' +
                formatShoppingQuantity(
                    stock.quantity,
                    stock.unit
                ) +
                ')'
        });
    }

    const target = createStorageSelect(
        stockOptions
    );

    target.required = true;

    const existingQuantity =
        createStorageQuantityInput(
            '',
            'Quantité à ajouter au stock'
        );

    const existingQuantityLabel =
        createStorageField(
            'Quantité à ajouter',
            existingQuantity
        );

    const existingInfo = el('p', '', 'muted');
    const existingPreview = el('p', '');

    existingFields.append(
        createStorageField(
            'Produit en stock',
            target
        ),
        existingQuantityLabel,
        existingInfo,
        existingPreview
    );

    if (matches.length === 1) {
        target.value = matches[0].id;
    }

    function getTargetStock() {
        return sortedStocks.find(
            stock => stock.id === target.value
        );
    }

    function updateExistingPreview() {
        const stock = getTargetStock();

        if (!stock) {
            existingPreview.textContent = '';

            return;
        }

        const quantity = Number(
            existingQuantity.value
        );

        if (
            !Number.isFinite(quantity) ||
            quantity <= 0
        ) {
            existingPreview.textContent =
                'Indiquez la quantité réellement achetée.';

            return;
        }

        const next = Number(
            (
                Number(stock.quantity) +
                quantity
            ).toFixed(9)
        );

        existingPreview.textContent =
            'Nouveau stock estimé : ' +
            formatShoppingQuantity(
                next,
                stock.unit
            );
    }

    function updateExistingTarget() {
        const stock = getTargetStock();

        existingQuantity.value = '';
        existingInfo.textContent = '';
        existingPreview.textContent = '';

        existingQuantityLabel.firstChild.textContent =
            'Quantité à ajouter';

        if (!stock) return;

        existingQuantityLabel.firstChild.textContent =
            'Quantité à ajouter (' +
            stock.unit +
            ')';

        const suggested =
            getManualSuggestedQuantity(
                x,
                stock
            );

        if (suggested !== null) {
            existingQuantity.value = suggested;

            existingInfo.textContent =
                'Quantité proposée : vérifiez-la ' +
                'avant de valider.';

        } else {
            existingInfo.textContent =
                'Les unités sont différentes. ' +
                'Indiquez la quantité réelle en ' +
                stock.unit +
                '.';
        }

        updateExistingPreview();
    }

    target.onchange = updateExistingTarget;

    existingQuantity.oninput =
        updateExistingPreview;

    // CREATION D'UN NOUVEAU PRODUIT

    const newFields = el('div', '');

    const catalogue =
        getStorageCatalogueProduct(x.name);

    const name = document.createElement('input');

    name.value = x.name;
    name.required = true;
    name.maxLength = 150;

    const newQuantity =
        createStorageQuantityInput(
            x.quantity,
            'Quantité du nouveau produit'
        );

    const newUnit = createShoppingUnit(x.unit);

    const storage = createStorageSelect([
        {
            value: '',
            label: 'Choisir un emplacement'
        },
        {
            value: 'frigo',
            label: 'Frigo'
        },
        {
            value: 'placard',
            label: 'Placard'
        },
        {
            value: 'congelateur',
            label: 'Congélateur'
        }
    ]);

    storage.required = true;

    if (catalogue) {
        storage.value = catalogue[1];
    }

    const category =
        document.createElement('select');

    const customCategory =
        document.createElement('input');

    customCategory.placeholder =
        'Nom de la catégorie';

    customCategory.maxLength = 100;

    const customCategoryLabel =
        createStorageField(
            'Nouvelle catégorie',
            customCategory
        );

    const expiry =
        document.createElement('input');

    expiry.type = 'date';

    function updateCategories(preferred = '') {
        category.replaceChildren();

        const options =
            getStorageCategoryOptions(
                storage.value
            );

        if (
            preferred &&
            !options.includes(preferred)
        ) {
            options.push(preferred);
        }

        for (const value of options) {
            const option = el('option', value);

            option.value = value;

            category.append(option);
        }

        const custom = el(
            'option',
            '+ Nouvelle catégorie'
        );

        custom.value = '__custom__';

        category.append(custom);

        category.value = preferred ||
            'Non classé';

        updateManualVisibility();
    }

    const newPreview = el('p', '');

    function updateNewPreview() {
        const quantity = Number(
            newQuantity.value
        );

        if (
            !Number.isFinite(quantity) ||
            quantity <= 0
        ) {
            newPreview.textContent = '';

            return;
        }

        newPreview.textContent =
            'Nouveau stock : ' +
            formatShoppingQuantity(
                quantity,
                newUnit.value
            );
    }

    let previousNewUnit = newUnit.value;

    newUnit.onchange = () => {
        const converted =
            convertStorageQuantity(
                newQuantity.value,
                previousNewUnit,
                newUnit.value
            );

        newQuantity.value =
            converted !== null && converted > 0
                ? Number(converted.toFixed(9))
                : '';

        previousNewUnit = newUnit.value;

        updateNewPreview();
    };

    newQuantity.oninput = updateNewPreview;

    storage.onchange = () => {
        updateCategories();
    };

    category.onchange = () => {
        updateManualVisibility();
    };

    newFields.append(
        createStorageField(
            'Nom du produit',
            name
        ),
        createStorageField(
            'Quantité réellement achetée',
            newQuantity
        ),
        createStorageField(
            'Unité du stock',
            newUnit
        ),
        createStorageField(
            'Emplacement',
            storage
        ),
        createStorageField(
            'Catégorie',
            category
        ),
        customCategoryLabel,
        createStorageField(
            'Date de péremption (facultative)',
            expiry
        ),
        el(
            'p',
            'Ce produit sera créé comme non permanent.',
            'muted'
        ),
        newPreview
    );

    // RETRAIT SANS STOCKAGE

    const removeFields = el('div', '');

    removeFields.append(
        el(
            'p',
            'Ce produit sera retiré de la liste ' +
            'de courses sans modifier les stocks.',
            'muted'
        )
    );

    const removeConfirm =
        document.createElement('input');

    removeConfirm.type = 'checkbox';

    const removeLabel = el(
        'label',
        'Je confirme le retrait sans stockage'
    );

    removeLabel.prepend(removeConfirm);

    removeFields.append(removeLabel);

    fields.append(
        existingFields,
        newFields,
        removeFields
    );

    function setFieldsEnabled(
        container,
        enabled
    ) {
        container.hidden = !enabled;

        for (
            const control of
            container.querySelectorAll(
                'input, select'
            )
        ) {
            control.disabled = !enabled;
        }
    }

    function updateManualVisibility() {
        const enabled = include.checked;

        fields.hidden = !enabled;

        action.disabled = !enabled;

        setFieldsEnabled(
            existingFields,
            enabled &&
            action.value === 'existing'
        );

        setFieldsEnabled(
            newFields,
            enabled &&
            action.value === 'new'
        );

        setFieldsEnabled(
            removeFields,
            enabled &&
            action.value === 'remove'
        );

        const showCustom =
            enabled &&
            action.value === 'new' &&
            category.value === '__custom__';

        customCategoryLabel.hidden =
            !showCustom;

        customCategory.disabled =
            !showCustom;

        customCategory.required =
            showCustom;
    }

    include.onchange =
        updateManualVisibility;

    action.onchange =
        updateManualVisibility;

    updateCategories(
        catalogue ? catalogue[2] : ''
    );

    updateExistingTarget();

    updateNewPreview();

    updateManualVisibility();

    // PREPARATION DES DONNEES POUR SUPABASE

    return {
        panel: panel,
        include: include,
        type: 'manual',

        getPayload() {
            const payload = {
                id: x.id,
                action: action.value,
                expected_name: x.name,
                expected_quantity: x.quantity,
                expected_unit: x.unit
            };

            if (action.value === 'existing') {
                const stock = getTargetStock();

                const quantity = Number(
                    existingQuantity.value
                );

                if (
                    !stock ||
                    !Number.isFinite(quantity) ||
                    quantity <= 0 ||
                    !existingQuantity.checkValidity()
                ) {
                    throw Error(
                        'Vérifiez le stock et la quantité de ' +
                        x.name +
                        '.'
                    );
                }

                payload.stock_id = stock.id;
                payload.quantity = quantity;
                payload.unit = stock.unit;

                return payload;
            }

            if (action.value === 'new') {
                const quantity = Number(
                    newQuantity.value
                );

                const categoryValue =
                    category.value === '__custom__'
                        ? customCategory.value.trim()
                        : category.value;

                if (
                    !name.value.trim() ||
                    !Number.isFinite(quantity) ||
                    quantity <= 0 ||
                    !newQuantity.checkValidity() ||
                    !newUnit.value ||
                    !storage.value ||
                    !categoryValue
                ) {
                    throw Error(
                        'Complétez les informations de ' +
                        x.name +
                        '.'
                    );
                }

                payload.name =
                    name.value.trim();

                payload.quantity = quantity;

                payload.unit = newUnit.value;

                payload.storage = storage.value;

                payload.category = categoryValue;

                payload.expiry_date =
                    expiry.value || null;

                return payload;
            }

            if (action.value === 'remove') {
                if (!removeConfirm.checked) {
                    throw Error(
                        'Confirmez le retrait de ' +
                        x.name +
                        '.'
                    );
                }

                return payload;
            }

            throw Error(
                'Choisissez une action pour ' +
                x.name +
                '.'
            );
        }
    };
}

// FENETRE UNIQUE DE RANGEMENT

function storageDialog() {
    if (
        shoppingBusy ||
        stockBusy ||
        !stockHome ||
        stockError
    ) return;

    const automaticItems =
        getPurchasedAutomaticStocks();

    const manualItems = shoppingError
        ? []
        : getPurchasedManualShopping();

    if (
        !automaticItems.length &&
        !manualItems.length
    ) return;

    const home = stockHome;
    const epoch = stockEpoch;

    const dialog =
        document.createElement('dialog');

    const form =
        document.createElement('form');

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

    if (automaticItems.length) {
        form.append(
            el('h3', 'Courses automatiques')
        );

        for (const x of automaticItems) {
            const entry =
                createAutomaticStorageEntry(x);

            entries.push(entry);

            form.append(entry.panel);
        }
    }

    if (manualItems.length) {
        form.append(
            el('h3', 'Courses manuelles')
        );

        for (const x of manualItems) {
            const entry =
                createManualStorageEntry(x);

            entries.push(entry);

            form.append(entry.panel);
        }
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
        () => {
            dialog.remove();

            if (
                !shoppingBusy &&
                active === 'courses'
            ) {
                render();
            }
        }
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

        const automaticPayload = [];
        const manualPayload = [];

        try {
            for (const entry of selected) {
                const payload =
                    entry.getPayload();

                if (
                    entry.type === 'automatic'
                ) {
                    automaticPayload.push(payload);

                } else {
                    manualPayload.push(payload);
                }
            }

        } catch (e) {
            message.textContent = e.message;

            return;
        }

        // VERIFICATION DES DOUBLONS

        const newProducts = manualPayload.filter(
            item => item.action === 'new'
        );

        const knownProducts = new Set(
            stockRows.map(
                stock =>
                    normalizeStorageName(
                        stock.name
                    ) +
                    '|' +
                    stock.storage
            )
        );

        for (const item of newProducts) {
            const key =
                normalizeStorageName(item.name) +
                '|' +
                item.storage;

            if (knownProducts.has(key)) {
                message.textContent =
                    item.name +
                    ' existe déjà dans cet emplacement. ' +
                    'Choisissez le stock existant.';

                return;
            }

            knownProducts.add(key);
        }

        shoppingBusy = true;
        shoppingError = '';

        save.disabled = true;
        cancel.disabled = true;

        const controls = Array.from(
            form.querySelectorAll(
                'input, select'
            )
        );

        for (const control of controls) {
            control.disabled = true;
        }

        let automaticDone = 0;
        let manualDone = 0;

        message.textContent =
            'Rangement en cours…';

        try {
            // RANGEMENT AUTOMATIQUE

            if (automaticPayload.length) {
                const { data, error } =
                    await client.rpc(
                        'store_automatic_shopping',
                        {
                            p_household_id: home,
                            p_items: automaticPayload
                        }
                    );

                if (error) throw error;

                if (
                    Number(data) !==
                    automaticPayload.length
                ) {
                    throw Error(
                        'Rangement automatique non confirmé'
                    );
                }

                automaticDone = Number(data);
            }

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            // RANGEMENT MANUEL

            if (manualPayload.length) {
                const { data, error } =
                    await client.rpc(
                        'store_manual_shopping',
                        {
                            p_household_id: home,
                            p_items: manualPayload
                        }
                    );

                if (error) throw error;

                if (
                    Number(data) !==
                    manualPayload.length
                ) {
                    throw Error(
                        'Rangement manuel non confirmé'
                    );
                }

                manualDone = Number(data);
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

            await loadShopping();

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            shoppingBusy = false;

            if (active === 'courses') {
                render();
            }

            alert(
                (automaticDone + manualDone) +
                ' produit(s) traité(s) avec succès.'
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

            await loadShopping();

            if (
                epoch !== stockEpoch ||
                home !== stockHome
            ) return;

            shoppingBusy = false;

            if (dialog.open) {
                let text =
                    'Le rangement complet ' +
                    'n’a pas été confirmé. ';

                if (automaticDone > 0) {
                    text +=
                        automaticDone +
                        ' achat(s) automatique(s) ' +
                        'déjà enregistré(s). ';
                }

                if (manualDone > 0) {
                    text +=
                        manualDone +
                        ' achat(s) manuel(s) ' +
                        'déjà enregistré(s). ';
                }

                text +=
                    'Fermez cette fenêtre et vérifiez ' +
                    'vos stocks et vos courses ' +
                    'avant de réessayer.';

                message.textContent = text;

                save.disabled = true;
                cancel.disabled = false;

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

    const dialog =
        document.createElement('dialog');

    const form =
        document.createElement('form');

    dialog.append(form);

    const name =
        document.createElement('input');

    name.value = x?.name || '';
    name.placeholder = 'Nom du produit';
    name.required = true;
    name.maxLength = 150;
    name.setAttribute('aria-label', 'Produit');

    const quantity =
        document.createElement('input');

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
    const menu =
        document.createElement('details');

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
    const checked =
        Boolean(x.shopping_checked);

    const row = el(
        'div',
        '',
        checked
            ? 'shopping-row shopping-checked'
            : 'shopping-row'
    );

    const check =
        document.createElement('input');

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
        title.style.textDecoration =
            'line-through';

        quantity.style.textDecoration =
            'line-through';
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

    const check =
        document.createElement('input');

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
        title.style.textDecoration =
            'line-through';

        quantity.style.textDecoration =
            'line-through';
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

    const manualRows =
        shoppingHome === stockHome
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

    refresh.disabled =
        shoppingBusy || stockBusy;

    toolbar.append(refresh);

    // BOUTON UNIQUE DE RANGEMENT

    const availablePurchased =
        automaticPurchased.length +
        (
            shoppingError
                ? 0
                : purchased.length
        );

    if (
        availablePurchased > 0 &&
        !stockError
    ) {
        const store = btn(
            'Ranger mes courses (' +
            availablePurchased +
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
            el(
                'p',
                shoppingError,
                'warning'
            )
        );
    }

    // COURSES AUTOMATIQUES

    content.append(
        el('h2', 'Courses automatiques')
    );

    if (stockError) {
        content.append(
            el(
                'p',
                stockError,
                'warning'
            )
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
