'use strict';

const pages = [
    ['stocks','Mes stocks','Ce qu’il reste',[]],
    ['courses','Mes courses','Ce qu’il manque',[]],
    ['recettes','Mes recettes','Quoi cuisiner',['Cari poulet','Gratin de chouchou']],
    ['menus','Mes menus','Les prochains repas',['Midi : cari poulet','Soir : gratin de chouchou']],
    ['carnet','Mon carnet','Recettes familiales',[]],
    ['receptions','Mes réceptions','Repas en famille',[]],
    ['scan','Scanner mes courses','Liste ou ticket',[]]
];

const nav = document.querySelector('#nav');
const content = document.querySelector('#content');
const search = document.querySelector('#search');

let active = 'home';

function el(tag, txt, cls) {
    const n = document.createElement(tag);
    n.textContent = txt;
    if (cls) n.className = cls;
    return n;
}

function panel(title, items) {
    const p = el('section', '', 'panel');
    p.append(el('h2', title));
    for (const item of items) {
        p.append(el('div', item, 'line'));
    }
    return p;
}

function stockSearchResult(row) {
    const button = btn('', () => {
        // Le stock a pu changer depuis l'affichage du résultat.
        const current = stockRows.find(x => x.id === row.id);
        if (!stockHome || stockBusy) return;
        if (!current) {
            render();
            return;
        }
        editStock(current);
    });

    button.className = 'line';
    Object.assign(button.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        width: '100%',
        background: '#fff',
        color: '#315b43',
        textAlign: 'left',
        borderRadius: '0',
        padding: '12px 0'
    });

    const info = el('div', '');
    info.style.minWidth = '0';
    info.style.overflowWrap = 'anywhere';

    const name = el('strong', row.name);
    name.style.display = 'block';

    const location = STORAGE_LABELS[row.storage] || row.storage;
    const details = el(
        'small',
        location + ' · ' + row.quantity + ' ' + row.unit,
        'muted'
    );
    details.style.display = 'block';

    const arrow = el('span', '›');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.style.fontSize = '24px';

    button.setAttribute('aria-label',
        'Ouvrir ' + row.name + ' · ' + location
    );

    info.append(name, details);
    button.append(info, arrow);
    return button;
}

function restorePage(uid) {
    try {
        const saved = sessionStorage.getItem('marmit-page:' + uid);
        if (saved === 'home' || pages.some(p => p[0] === saved)) {
            active = saved;
        }
    } catch (e) {}
}

function show(id) {
    active = id;

    try {
        if (activeUser) {
            sessionStorage.setItem('marmit-page:' + activeUser, id);
        }
    } catch (e) {}

    search.value = '';
    render();

    if (id === 'courses') {
        loadShopping();
    }
}

function render() {
    nav.replaceChildren();

    for (const [id, title, desc] of pages) {
        const b = el('button', title);
        b.append(el('small', desc));
        b.setAttribute('aria-current', String(active === id));
        b.onclick = () => show(id);
        nav.append(b);
    }

    content.replaceChildren();

    const q = search.value.trim().toLocaleLowerCase('fr');

    if (q) {
        content.append(el('h1', 'Résultats'));
        let count = 0;

        for (const [id, title, desc, items] of pages) {
            const stockMatches = id === 'stocks'
                ? stockRows.filter(x =>
                    (x.name + ' · ' + x.quantity + ' ' + x.unit)
                        .toLocaleLowerCase('fr').includes(q)
                )
                : [];

            const matches = id === 'stocks'
                ? stockMatches
                : items.filter(x =>
                    x.toLocaleLowerCase('fr').includes(q)
                );

            if ((title + ' ' + desc).toLocaleLowerCase('fr').includes(q) || matches.length) {
                const p = panel(
                    title,
                    id === 'stocks' ? [] : matches
                );

                if (id === 'stocks') {
                    for (const row of stockMatches) {
                        p.append(stockSearchResult(row));
                    }

                    if (stockError) {
                        p.append(el('p', stockError, 'warning'));
                    }
                }

                const b = el('button', 'Ouvrir');
                b.onclick = () => show(id);
                p.append(b);
                content.append(p);
                count++;
            }
        }

        if (!count) {
            content.append(el('p', 'Aucun résultat trouvé.'));
        }
        return;
    }

    if (active === 'home') {
        content.append(
            el('h1', 'Bonjour, la famille !'),
            panel('À racheter', stockRows.filter(x =>
                x.permanent &&
                x.minimum_quantity !== null &&
                Number(x.quantity) <= Number(x.minimum_quantity)
            ).map(x => x.name + ' : ' + x.quantity + ' ' + x.unit)),
            panel('À consommer en priorité', stockRows.filter(x =>
                x.expiry_date &&
                Number(x.quantity) > 0 &&
                x.expiry_date <= new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
            ).map(x => x.name + ' · ' + x.expiry_date)),
            panel('Idées de repas', ['Cari poulet', 'Gratin de chouchou'])
        );
        return;
    }

    if (active === 'stocks') {
        renderStocks();
        return;
    }

    if (active === 'courses') {
        renderCourses();
        return;
    }

    const p = pages.find(x => x[0] === active);

    content.append(
        el('h1', p[1]),
        panel('Aperçu', p[3].length ? p[3] : [
            'Cette rubrique sera développée dans une prochaine version.'
        ]),
        el('p', 'Les données sont fictives et non modifiables dans cette version.', 'muted')
    );
}

search.addEventListener('input', render);
document.querySelector('#home').onclick = () => show('home');
