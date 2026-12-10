'use strict';

let stockRows=[], stockHome=null, stockEpoch=0,
    stockBusy=false, stockError='', stockFilter='all',
    stockTimer=null, stockCategory='all';

const STOCK_CATEGORIES = {
    frigo: [
        'Fruits et légumes',
        'Viandes et volailles',
        'Poissons et fruits de mer',
        'Charcuterie',
        'BOF et produits laitiers',
        'Sauces et condiments',
        'Boissons',
        'Plats préparés et restes'
    ],
    placard: [
        'Riz, pâtes et féculents',
        'Conserves et bocaux',
        'Légumineuses',
        'Farines et pâtisserie',
        'Huiles et vinaigres',
        'Épices et condiments',
        'Petit-déjeuner',
        'Biscuits et gourmandises',
        'Boissons',
        'Produits d’entretien',
        'Autres produits'
    ],
    congelateur: [
        'Viandes et volailles',
        'Poissons et fruits de mer',
        'Fruits et légumes',
        'Plats préparés',
        'Pains et viennoiseries',
        'Glaces et desserts',
        'Autres surgelés'
    ]
};

const STORAGE_LABELS = {
    frigo: 'Frigo',
    placard: 'Placards',
    congelateur: 'Congélateur'
};

function normalizeStockCategory(category, storage) {
    if (
        storage === 'frigo' &&
        ['Œufs', 'Fromages', 'Produits laitiers', 'BOF']
            .includes(category)
    ) {
        return 'BOF et produits laitiers';
    }

    return category || 'Non classé';
}

function normalizeProductName(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/œ/g,'oe')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g,'')
        .trim();
}

// RECHERCHE PAR DEBUT DE MOT

function matchesCatalogueProduct(productName, searchValue) {
    const words = normalizeProductName(productName)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

    const queryWords = normalizeProductName(searchValue)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

    if (!queryWords.length) return false;

    return queryWords.every(queryWord =>
        words.some(word => word.startsWith(queryWord))
    );
}

function getStockCategories(storage) {
    return [...new Set([
        ...(STOCK_CATEGORIES[storage] || []),
        ...stockRows
            .filter(x => x.storage === storage)
            .map(x => normalizeStockCategory(
                x.category, x.storage
            )),
        'Non classé'
    ])];
}

function resetStocks() {
    stockEpoch++;
    stockHome = null;
    stockRows = [];
    stockBusy = false;
    stockError = '';
    stockFilter = 'all';
    stockCategory = 'all';

    shoppingRequest++;
    shoppingRows = [];
    shoppingHome = null;
    shoppingBusy = false;
    shoppingError = '';

    clearInterval(stockTimer);
    active = 'home';
    search.value = '';
    content.replaceChildren();
}

function startStocks(id) {
    clearInterval(stockTimer);
    stockHome = id;

    render();
    loadStocks();
    loadShopping();

    stockTimer = setInterval(() => {
        if (!document.hidden && !stockBusy && !shoppingBusy) {
            loadStocks();

            if (active === 'courses') {
                loadShopping();
            }
        }
    }, 15000);
}

async function loadStocks() {
    const epoch = stockEpoch, id = stockHome;

    if (!id || stockBusy) return;

    try {
        const {data,error} = await client
            .from('stock_items')
            .select('*')
            .eq('household_id',id)
            .order('name');

        if (epoch !== stockEpoch) return;
        if (error) throw error;

        stockRows = data || [];
        stockError = '';

    } catch(e) {
        if (epoch !== stockEpoch) return;

        stockError = 'Stocks indisponibles. Réessayez.';
    }

    if (
        epoch === stockEpoch &&
        !content.querySelector('form')
            ?.contains(document.activeElement) &&
        document.activeElement !== search &&
        !content.querySelector('dialog[open]')
    ) render();
}

function btn(label,fn) {
    const b = el('button',label);

    b.type = 'button';
    b.onclick = fn;
    b.disabled = stockBusy;

    return b;
}

async function mutate(fn) {
    if (stockBusy || !stockHome) return;

    const epoch = stockEpoch;

    stockBusy = true;

    try {
        const {data,error} = await fn();

        if (epoch !== stockEpoch) return;
        if (error) throw error;
        if (!data?.length) throw Error('Conflit');

        stockError = '';

    } catch(e) {
        if (epoch === stockEpoch) {
            stockError =
                'Modification non confirmée. Vérifiez le stock et réessayez.';
        }

    } finally {
        if (epoch === stockEpoch) {
            stockBusy = false;

            const msg = stockError;

            await loadStocks();

            if (msg) {
                stockError = msg;
                render();
            }
        }
    }
}

function adjust(x,delta) {
    const next = Math.max(
        0,
        Number(x.quantity) + delta
    );

    mutate(() => client.from('stock_items')
        .update({quantity:next})
        .eq('id',x.id)
        .eq('household_id',stockHome)
        .eq('quantity',x.quantity)
        .select('id'));
}

function editStock(x) {
    const d = document.createElement('dialog');
    const f = document.createElement('form');

    d.append(f);

    f.append(el(
        'h2',
        x ? 'Modifier le produit' : 'Ajouter un produit'
    ));

    const fields = {};

    function field(key,label,type,value,opts) {
        const l = el('label',label);

        const a = document.createElement(
            opts ? 'select' : 'input'
        );

        a.name = key;

        if (opts) {
            for (const [v,t] of opts) {
                const o = el('option',t);
                o.value = v;
                a.append(o);
            }
        } else {
            a.type = type;
        }

        if (type === 'checkbox') {
            a.checked = !!value;
        } else {
            a.value = value ?? '';
        }

        l.append(a);
        f.append(l);

        fields[key] = a;

        return a;
    }

    const name = field(
        'name',
        'Produit',
        'text',
        x?.name
    );

    name.required = true;
    name.maxLength = 150;

    name.placeholder =
        'Ex. œufs, riz, chouchou…';

    const suggestions = el('div','','stock-actions');

    if (!x) {
        f.append(suggestions);
    }

    const q = field(
        'quantity',
        'Quantité',
        'number',
        x?.quantity ?? 1
    );

    q.min = 0;
    q.step = 'any';
    q.required = true;

    const unitLabel = el('label','Unité');

    const unitSelect = createShoppingUnit(
        x?.unit || 'pièce'
    );

    unitSelect.name = 'unit';

    unitLabel.append(unitSelect);
    f.append(unitLabel);

    fields.unit = unitSelect;

    function setUnit(value) {
        const options = Array.from(unitSelect.options);

        const existing = options.find(o =>
            o.value.toLowerCase() ===
            value.toLowerCase()
        );

        if (existing) {
            unitSelect.value = existing.value;
        } else {
            const option = el('option',value);

            option.value = value;

            unitSelect.append(option);
            unitSelect.value = value;
        }
    }

    if (x?.unit) {
        setUnit(x.unit);
    }

    const storage = field(
        'storage',
        'Rangement',
        '',
        x?.storage ??
        (stockFilter === 'all'
            ? 'placard'
            : stockFilter),
        [
            ['frigo','Frigo'],
            ['placard','Placards'],
            ['congelateur','Congélateur']
        ]
    );

    const category = field(
        'category',
        'Catégorie',
        '',
        '',
        []
    );

    const custom = field(
        'custom_category',
        'Nouvelle catégorie',
        'text',
        ''
    );

    custom.maxLength = 80;
    custom.parentElement.hidden = true;

    function updateCategories(selected) {
        category.replaceChildren();

        const categories =
            getStockCategories(storage.value);

        selected = normalizeStockCategory(
            selected,
            storage.value
        );

        if (!categories.includes(selected)) {
            categories.push(selected);
        }

        for (const name of categories) {
            const option = el('option',name);

            option.value = name;

            category.append(option);
        }

        const add = el(
            'option',
            '+ Nouvelle catégorie'
        );

        add.value = '__custom__';

        category.append(add);
        category.value = selected;

        custom.parentElement.hidden = true;
        custom.required = false;
        custom.value = '';
    }

    updateCategories(
        x?.category ||
        (
            stockCategory !== 'all' &&
            getStockCategories(storage.value)
                .includes(stockCategory)
                ? stockCategory
                : 'Non classé'
        )
    );

    storage.onchange = () => {
        updateCategories('Non classé');
    };

    category.onchange = () => {
        const visible =
            category.value === '__custom__';

        custom.parentElement.hidden = !visible;
        custom.required = visible;

        if (visible) custom.focus();
    };

    function applyCatalogueProduct(product) {
        const [
            productName,
            productStorage,
            productCategory,
            productUnit
        ] = product;

        name.value = productName;
        storage.value = productStorage;

        updateCategories(productCategory);
        setUnit(productUnit);

        suggestions.replaceChildren();

        q.focus();
    }

    // SUGGESTIONS DU CATALOGUE CORRIGEES

    function showCatalogueSuggestions() {
        suggestions.replaceChildren();

        const query = normalizeProductName(name.value);

        if (!query) return;

        if (typeof PRODUCT_CATALOGUE === 'undefined') {
            return;
        }

        const matches = PRODUCT_CATALOGUE
            .filter(product =>
                matchesCatalogueProduct(
                    product[0],
                    query
                )
            )
            .slice(0,8);

        if (!matches.length) {
            suggestions.append(
                el(
                    'p',
                    'Produit personnalisé : complétez les informations.',
                    'muted'
                )
            );

            return;
        }

        for (const product of matches) {
            suggestions.append(
                btn(
                    product[0],
                    () => applyCatalogueProduct(product)
                )
            );
        }
    }

    if (!x) {
        name.addEventListener(
            'input',
            showCatalogueSuggestions
        );
    }

    field(
        'permanent',
        'Produit permanent',
        'checkbox',
        x?.permanent
    );

    const m = field(
        'minimum_quantity',
        'Seuil minimum (facultatif)',
        'number',
        x?.minimum_quantity
    );

    m.min = 0;
    m.step = 'any';

    // CONDITIONNEMENT D'ACHAT

    f.append(el('h3','Habitudes d’achat'));

    f.append(el(
        'p',
        'Indiquez le conditionnement que vous achetez habituellement.',
        'muted'
    ));

    const purchaseUnits = [
        ['','Non renseigné'],
        ['pièce','Pièce'],
        ['plaquette','Plaquette'],
        ['paquet','Paquet'],
        ['sac','Sac'],
        ['boîte','Boîte'],
        ['bouteille','Bouteille'],
        ['brique','Brique'],
        ['sachet','Sachet'],
        ['barquette','Barquette'],
        ['bocal','Bocal'],
        ['pot','Pot'],
        ['tube','Tube'],
        ['tablette','Tablette'],
        ['rouleau','Rouleau'],
        ['lot','Lot'],
        ['pack','Pack'],
        ['douzaine','Douzaine'],
        ['botte','Botte'],
        ['filet','Filet'],
        ['kg','Kilogramme'],
        ['L','Litre']
    ];

    if (
        x?.purchase_unit &&
        !purchaseUnits.some(
            item => item[0] === x.purchase_unit
        )
    ) {
        purchaseUnits.push([
            x.purchase_unit,
            x.purchase_unit
        ]);
    }

    purchaseUnits.push([
        '__custom__',
        '+ Autre conditionnement'
    ]);

    const purchaseUnit = field(
        'purchase_unit',
        'Conditionnement d’achat (facultatif)',
        '',
        x?.purchase_unit || '',
        purchaseUnits
    );

    const customPurchaseUnit = field(
        'custom_purchase_unit',
        'Autre conditionnement',
        'text',
        ''
    );

    customPurchaseUnit.maxLength = 50;
    customPurchaseUnit.placeholder =
        'Ex. carton, cagette…';

    customPurchaseUnit.parentElement.hidden = true;

    const purchaseQuantity = field(
        'purchase_quantity',
        'Quantité par conditionnement',
        'number',
        x?.purchase_quantity
    );

    purchaseQuantity.step = 'any';
    purchaseQuantity.min = 0;

    const purchaseHelp = el(
        'p',
        '',
        'muted'
    );

    f.append(purchaseHelp);

    function updatePurchaseHelp() {
        const unit = unitSelect.value || 'pièce';

        purchaseHelp.textContent =
            'Quantité contenue dans un conditionnement, ' +
            'exprimée en unité de stock : ' + unit + '.';
    }

    function updatePurchaseFields() {
        const enabled = purchaseUnit.value !== '';

        const customEnabled =
            purchaseUnit.value === '__custom__';

        customPurchaseUnit.parentElement.hidden =
            !customEnabled;

        customPurchaseUnit.required = customEnabled;

        purchaseQuantity.parentElement.hidden =
            !enabled;

        purchaseQuantity.required = enabled;

        purchaseHelp.hidden = !enabled;

        if (!enabled) {
            purchaseQuantity.value = '';
        }

        if (!customEnabled) {
            customPurchaseUnit.value = '';
        }

        purchaseQuantity.setCustomValidity('');

        updatePurchaseHelp();
    }

    purchaseUnit.addEventListener(
        'change',
        updatePurchaseFields
    );

    unitSelect.addEventListener(
        'change',
        updatePurchaseHelp
    );

    purchaseQuantity.addEventListener(
        'input',
        () => purchaseQuantity.setCustomValidity('')
    );

    name.addEventListener(
        'input',
        updatePurchaseHelp
    );

    suggestions.addEventListener(
        'click',
        updatePurchaseHelp
    );

    updatePurchaseFields();

    // DATE DE PEREMPTION

    field(
        'expiry_date',
        'Date de péremption (facultatif)',
        'date',
        x?.expiry_date
    );

    const save = el('button','Enregistrer');

    save.type = 'submit';

    f.append(
        save,
        btn('Annuler',()=>d.close())
    );

    d.addEventListener(
        'close',
        ()=>d.remove()
    );

    f.onsubmit = e => {
        e.preventDefault();

        const selectedCategory =
            category.value === '__custom__'
                ? custom.value.trim()
                : category.value;

        const selectedPurchaseUnit =
            purchaseUnit.value === '__custom__'
                ? customPurchaseUnit.value.trim()
                : purchaseUnit.value;

        const selectedPurchaseQuantity =
            selectedPurchaseUnit
                ? Number(purchaseQuantity.value)
                : null;

        if (
            purchaseUnit.value === '__custom__' &&
            !selectedPurchaseUnit
        ) {
            customPurchaseUnit.focus();
            return;
        }

        if (
            selectedPurchaseUnit &&
            (
                !Number.isFinite(selectedPurchaseQuantity) ||
                selectedPurchaseQuantity <= 0
            )
        ) {
            purchaseQuantity.setCustomValidity(
                'La quantité doit être supérieure à zéro.'
            );

            purchaseQuantity.reportValidity();
            return;
        }

        const v = {
            name:fields.name.value.trim(),
            quantity:Number(q.value),
            unit:fields.unit.value.trim(),
            storage:fields.storage.value,
            category:normalizeStockCategory(
                selectedCategory,
                fields.storage.value
            ),
            permanent:fields.permanent.checked,
            minimum_quantity:
                m.value === ''
                    ? null
                    : Number(m.value),
            purchase_unit:
                selectedPurchaseUnit || null,
            purchase_quantity:
                selectedPurchaseQuantity,
            expiry_date:
                fields.expiry_date.value || null
        };

        if (
            !v.name ||
            !v.unit ||
            !selectedCategory
        ) return;

        d.close();

        mutate(()=>x
            ? client.from('stock_items')
                .update(v)
                .eq('id',x.id)
                .eq('household_id',stockHome)
                .eq('quantity',x.quantity)
                .select('id')

            : client.from('stock_items')
                .insert({
                    ...v,
                    household_id:stockHome
                })
                .select('id')
        );
    };

    content.append(d);

    d.showModal();
}

function renderStockItem(x) {
    const p = el('section','','panel');

    p.append(
        el('h2',x.name),

        el('p',x.quantity+' '+x.unit),

        el(
            'p',
            (x.permanent
                ? 'Permanent'
                : 'Occasionnel') +

            (x.minimum_quantity !== null
                ? ' · Minimum : '+x.minimum_quantity
                : '') +

            (x.expiry_date
                ? ' · Date : '+x.expiry_date
                : ''),

            'muted'
        )
    );

    if (
        x.purchase_unit &&
        Number(x.purchase_quantity) > 0
    ) {
        p.append(
            el(
                'p',
                'Achat habituel : 1 ' +
                x.purchase_unit +
                ' (' +
                x.purchase_quantity +
                ' ' +
                x.unit +
                ')',
                'muted'
            )
        );
    }

    const a = el('div','','stock-actions');

    a.append(
        btn('−',()=>adjust(x,-1)),

        btn('+',()=>adjust(x,1)),

        btn('Modifier',()=>editStock(x)),

        btn('Supprimer',()=>{
            if (confirm('Supprimer '+x.name+' ?')) {
                mutate(()=>client.from('stock_items')
                    .delete()
                    .eq('id',x.id)
                    .eq('household_id',stockHome)
                    .select('id'));
            }
        })
    );

    p.append(a);

    return p;
}

function renderStocks() {
    content.append(
        el('h1','Mes stocks'),

        btn(
            '+ Ajouter un produit',
            ()=>editStock()
        ),

        btn('Actualiser',loadStocks)
    );

    if (stockError) {
        content.append(
            el('p',stockError,'warning')
        );
    }

    const filters = el(
        'div',
        '',
        'stock-actions'
    );

    for (const [v,t] of [
        ['all','Tous'],
        ['frigo','Frigo'],
        ['placard','Placards'],
        ['congelateur','Congélateur']
    ]) {
        const b = btn(t,()=>{
            stockFilter = v;
            stockCategory = 'all';
            render();
        });

        b.setAttribute(
            'aria-pressed',
            String(stockFilter === v)
        );

        filters.append(b);
    }

    content.append(filters);

    const categories = stockFilter === 'all'

        ? [...new Set(
            Object.keys(STOCK_CATEGORIES)
                .flatMap(getStockCategories)
          )]

        : getStockCategories(stockFilter);

    if (
        stockCategory !== 'all' &&
        !categories.includes(stockCategory)
    ) {
        stockCategory = 'all';
    }

    const categoryLabel = el(
        'label',
        'Filtrer par catégorie'
    );

    const categorySelect =
        document.createElement('select');

    const all = el(
        'option',
        'Toutes les catégories'
    );

    all.value = 'all';

    categorySelect.append(all);

    for (const name of categories) {
        const option = el('option',name);

        option.value = name;

        categorySelect.append(option);
    }

    categorySelect.value = stockCategory;

    categorySelect.onchange = () => {
        stockCategory = categorySelect.value;
        render();
    };

    categoryLabel.append(categorySelect);
    content.append(categoryLabel);

    const rows = stockRows.filter(x =>

        (
            stockFilter === 'all' ||
            x.storage === stockFilter
        ) &&

        (
            stockCategory === 'all' ||
            normalizeStockCategory(
                x.category,
                x.storage
            ) === stockCategory
        )
    );

    if (!rows.length) {
        content.append(
            el(
                'p',
                'Aucun produit dans cette sélection.'
            )
        );

        return;
    }

    for (const storage of [
        'frigo',
        'placard',
        'congelateur'
    ]) {
        const storageRows = rows.filter(
            x => x.storage === storage
        );

        if (!storageRows.length) continue;

        content.append(
            el('h2',STORAGE_LABELS[storage])
        );

        const groups = [...new Set(
            storageRows.map(x =>
                normalizeStockCategory(
                    x.category,
                    x.storage
                )
            )
        )].sort(
            (a,b)=>a.localeCompare(b,'fr')
        );

        for (const category of groups) {
            const items = storageRows.filter(
                x => normalizeStockCategory(
                    x.category,
                    x.storage
                ) === category
            );

            content.append(
                el(
                    'h3',
                    category+' ('+items.length+')'
                )
            );

            for (const x of items) {
                content.append(
                    renderStockItem(x)
                );
            }
        }
    }
}
