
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
        'Produits laitiers',
        'Fromages',
        'Œufs',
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

function getStockCategories(storage) {
    return [...new Set([
        ...(STOCK_CATEGORIES[storage] || []),
        ...stockRows
            .filter(x => x.storage === storage)
            .map(x => x.category || 'Non classé'),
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
        !content.querySelector('form')?.contains(document.activeElement) &&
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
        if (epoch === stockEpoch)
            stockError = 'Modification non confirmée. Vérifiez le stock et réessayez.';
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
    const next = Math.max(0,Number(x.quantity)+delta);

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
    f.append(el('h2',x?'Modifier le produit':'Ajouter un produit'));

    const fields = {};

    function field(key,label,type,value,opts) {
        const l = el('label',label);
        const a = document.createElement(opts?'select':'input');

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

        if (type === 'checkbox') a.checked = !!value;
        else a.value = value ?? '';

        l.append(a);
        f.append(l);
        fields[key] = a;

        return a;
    }

    field('name','Produit','text',x?.name).required = true;
    fields.name.maxLength = 150;

    const q = field('quantity','Quantité','number',x?.quantity??1);
    q.min = 0;
    q.step = 'any';
    q.required = true;

    const unitLabel = el('label','Unité');
    const unitSelect = createShoppingUnit(x?.unit || 'pièce');

    unitSelect.name = 'unit';
    unitLabel.append(unitSelect);
    f.append(unitLabel);
    fields.unit = unitSelect;

    const storage = field(
        'storage',
        'Rangement',
        '',
        x?.storage ?? (stockFilter === 'all' ? 'placard' : stockFilter),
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

        const categories = getStockCategories(storage.value);

        if (selected && !categories.includes(selected)) {
            categories.push(selected);
        }

        for (const name of categories) {
            const option = el('option',name);
            option.value = name;
            category.append(option);
        }

        const add = el('option','+ Nouvelle catégorie');
        add.value = '__custom__';
        category.append(add);

        category.value = selected || 'Non classé';

        custom.parentElement.hidden = true;
        custom.required = false;
        custom.value = '';
    }

    updateCategories(
        x?.category ||
        (stockCategory !== 'all' &&
         getStockCategories(storage.value).includes(stockCategory)
            ? stockCategory
            : 'Non classé')
    );

    storage.onchange = () => updateCategories();

    category.onchange = () => {
        const visible = category.value === '__custom__';
        custom.parentElement.hidden = !visible;
        custom.required = visible;

        if (visible) custom.focus();
    };

    field('permanent','Produit permanent','checkbox',x?.permanent);

    const m = field(
        'minimum_quantity',
        'Seuil minimum (facultatif)',
        'number',
        x?.minimum_quantity
    );

    m.min = 0;
    m.step = 'any';

    field(
        'expiry_date',
        'Date de péremption (facultative)',
        'date',
        x?.expiry_date
    );

    const save = el('button','Enregistrer');
    save.type = 'submit';

    f.append(save,btn('Annuler',()=>d.close()));

    d.addEventListener('close',()=>d.remove());

    f.onsubmit = e => {
        e.preventDefault();

        const selectedCategory =
            category.value === '__custom__'
                ? custom.value.trim()
                : category.value;

        const v = {
            name:fields.name.value.trim(),
            quantity:Number(q.value),
            unit:fields.unit.value.trim(),
            storage:fields.storage.value,
            category:selectedCategory,
            permanent:fields.permanent.checked,
            minimum_quantity:m.value===''?null:Number(m.value),
            expiry_date:fields.expiry_date.value||null
        };

        if (!v.name || !v.unit || !v.category) return;

        d.close();

        mutate(()=>x
            ? client.from('stock_items')
                .update(v)
                .eq('id',x.id)
                .eq('household_id',stockHome)
                .eq('quantity',x.quantity)
                .select('id')
            : client.from('stock_items')
                .insert({...v,household_id:stockHome})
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
        el('p',
            (x.permanent?'Permanent':'Occasionnel')+
            (x.minimum_quantity!==null
                ?' · Minimum : '+x.minimum_quantity:'')+
            (x.expiry_date?' · Date : '+x.expiry_date:''),
            'muted'
        )
    );

    const a = el('div','','stock-actions');

    a.append(
        btn('−',()=>adjust(x,-1)),
        btn('+',()=>adjust(x,1)),
        btn('Modifier',()=>editStock(x)),
        btn('Supprimer',()=>{
            if (confirm('Supprimer '+x.name+' ?'))
                mutate(()=>client.from('stock_items')
                    .delete()
                    .eq('id',x.id)
                    .eq('household_id',stockHome)
                    .select('id'));
        })
    );

    p.append(a);
    return p;
}

function renderStocks() {
    content.append(
        el('h1','Mes stocks'),
        btn('+ Ajouter un produit',()=>editStock()),
        btn('Actualiser',loadStocks)
    );

    if (stockError)
        content.append(el('p',stockError,'warning'));

    const filters = el('div','','stock-actions');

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

        b.setAttribute('aria-pressed',String(stockFilter===v));
        filters.append(b);
    }

    content.append(filters);

    const categories = stockFilter === 'all'
        ? [...new Set(
            Object.keys(STOCK_CATEGORIES)
                .flatMap(getStockCategories)
          )]
        : getStockCategories(stockFilter);

    if (stockCategory !== 'all' &&
        !categories.includes(stockCategory)) {
        stockCategory = 'all';
    }

    const categoryLabel = el('label','Filtrer par catégorie');
    const categorySelect = document.createElement('select');

    const all = el('option','Toutes les catégories');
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
        (stockFilter === 'all' || x.storage === stockFilter) &&
        (stockCategory === 'all' ||
         (x.category || 'Non classé') === stockCategory)
    );

    if (!rows.length) {
        content.append(el('p','Aucun produit dans cette sélection.'));
        return;
    }

    for (const storage of ['frigo','placard','congelateur']) {
        const storageRows = rows.filter(x => x.storage === storage);

        if (!storageRows.length) continue;

        content.append(el('h2',STORAGE_LABELS[storage]));

        const groups = [...new Set(
            storageRows.map(x => x.category || 'Non classé')
        )].sort((a,b) => a.localeCompare(b,'fr'));

        for (const category of groups) {
            const items = storageRows.filter(
                x => (x.category || 'Non classé') === category
            );

            content.append(
                el('h3',category+' ('+items.length+')')
            );

            for (const x of items) {
                content.append(renderStockItem(x));
            }
        }
    }
}
