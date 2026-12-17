'use strict';
/* =====================================================================
   ReSale — espace « Resale 02 » : une deuxième copie de ReSale, avec ses propres données.
   Mêmes écrans et mêmes fonctions que ReSale (achats, ventes, stock, clients, fournisseurs,
   trésorerie, dépenses, automatiques, clôtures), mais sur d'autres collections :
   db.r2_products, db.r2_sales… et les compteurs db.seq.r2_sale…
   Pendant qu'on est dans Resale 02, « db » est une vue (Proxy) où db.products désigne
   db.r2_products (et inversement) ; l'enregistrement et la synchronisation voient toujours
   la vraie base. Le reste (paramètres, comptes, autres espaces) est partagé.
   ===================================================================== */

const R2_COLLS = ['products', 'suppliers', 'clients', 'wallets', 'purchases', 'sales', 'transactions', 'adjustments', 'expenseCats', 'recurrings', 'closings'];
const R2_SET = new Set(R2_COLLS);
const r2Map = (k) => {
  if (typeof k !== 'string') return k;
  if (R2_SET.has(k)) return `r2_${k}`;
  if (k.startsWith('r2_') && R2_SET.has(k.slice(3))) return k.slice(3); // vue symétrique : les deux jeux restent visibles
  return k;
};
let R2_MAIN = db;
const R2_SEQ = new Proxy({}, {
  get: (t, k) => (typeof k === 'string' ? R2_MAIN.seq[`r2_${k}`] : undefined),
  set: (t, k, v) => { R2_MAIN.seq[`r2_${k}`] = v; return true; },
  has: (t, k) => `r2_${String(k)}` in R2_MAIN.seq,
  ownKeys: () => Object.keys(R2_MAIN.seq).filter((k) => k.startsWith('r2_')).map((k) => k.slice(3)),
  getOwnPropertyDescriptor: (t, k) => { const v = R2_MAIN.seq[`r2_${String(k)}`]; return v === undefined ? undefined : { value: v, writable: true, enumerable: true, configurable: true }; },
});
const R2_DB = new Proxy({}, {
  get(t, k) {
    if (k === 'toJSON') return () => R2_MAIN; // sauvegardes, exports : toujours la vraie base
    if (k === 'seq') return R2_SEQ;
    return R2_MAIN[r2Map(k)];
  },
  set(t, k, v) { R2_MAIN[r2Map(k)] = v; return true; },
  has: (t, k) => r2Map(k) in R2_MAIN,
  deleteProperty(t, k) { delete R2_MAIN[r2Map(k)]; return true; },
  ownKeys: () => Reflect.ownKeys(R2_MAIN),
  getOwnPropertyDescriptor(t, k) { const m = r2Map(k); if (!(m in R2_MAIN)) return undefined; return { value: R2_MAIN[m], writable: true, enumerable: true, configurable: true }; },
});
const r2Mode = () => db === R2_DB;
function r2Main() { if (db !== R2_DB) R2_MAIN = db; return R2_MAIN; }
// Exécute fn avec une base donnée, puis remet la base courante
function withDb(target, fn) {
  r2Main();
  const prev = db;
  db = target === 'r2' ? R2_DB : R2_MAIN;
  try { return fn(); } finally { if (db === R2_DB || db === R2_MAIN) db = prev; }
}

// Fonctions qui doivent toujours voir la vraie base (enregistrement, synchronisation)
for (const name of ['save', 'snapshot', 'applyRemote']) {
  const base = globalThis[name]; // fonctions déclarées dans app.js (propriétés de l'objet global)
  globalThis[name] = function (...a) { return withDb('main', () => base.apply(this, a)); };
}

// Opérations automatiques : on traite les deux jeux de données
{
  const baseRun = runRecurring;
  runRecurring = function (o) { return withDb('main', () => baseRun(o)) + withDb('r2', () => baseRun(o)); };
}

/* ------------------------------ Espace ------------------------------ */
const r2Nav = (list) => list.map((x) => (x[0] === 'dashboard' ? ['resale2', ...x.slice(1)] : [...x]));
SECTIONS.resale2 = {
  name: 'Resale 02', sub: SECTIONS.resale.sub, icon: SECTIONS.resale.icon, home: 'resale2',
  get nav() { return r2Nav(SECTIONS.resale.nav); },
  get bottom() { return r2Nav(SECTIONS.resale.bottom); },
  stat: () => withDb('r2', () => { const m = today().slice(0, 7), v = db.sales.filter((d) => d.date.startsWith(m)); return `${v.length} vente(s) ce mois · ${money(sum(v, docTotal))}`; }),
};
SECTION_KEYS.push('resale2');
ROUTES.resale2 = (...a) => ROUTES.dashboard(...a);

// Les écrans de ReSale servent aux deux espaces : l'espace actif décide de la base utilisée.
let r2Prev = '';
render = function () {
  r2Main();
  if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/home');
  let r = location.hash.split('/')[1] || 'home';
  let sec = routeSection(r);
  if (sec === 'resale' && activeSection === 'resale2') {
    if (r === 'dashboard' && (r2Prev === 'home' || r2Prev === '')) sec = 'resale'; // ReSale choisi depuis l'écran Espaces
    else {
      sec = 'resale2';
      if (r === 'dashboard') { history.replaceState(null, '', '#/resale2'); r = 'resale2'; }
    }
  }
  r2Prev = r;
  if (sec && !userCan(sec)) {
    toast(`Vous n'avez pas accès à l'espace ${SECTIONS[sec].name}`, 'warn');
    history.replaceState(null, '', '#/home');
    setSection(allowedSections()[0] || 'resale');
    db = R2_MAIN;
    return appRender();
  }
  if (!userCan(activeSection)) activeSection = allowedSections()[0] || 'resale';
  setSection(sec);
  db = sec === 'resale2' ? R2_DB : R2_MAIN;
  appRender();
};

// La démo remplace toute la base : seulement dans ReSale
{
  const base = ACTIONS.loadDemo;
  ACTIONS.loadDemo = (d) => (r2Mode() ? toast('Les données de démonstration ne sont disponibles que dans ReSale', 'warn') : base(d));
}
// Rechargement de la page dans Resale 02 : le premier affichage (avant ce fichier) a pris ReSale
if (BOOT_SECTION === 'resale2' && routeSection(location.hash.split('/')[1] || 'home') === 'resale') { activeSection = 'resale2'; r2Prev = 'resale2'; }
if (typeof current !== 'undefined' && current) render();
