/* ReSale — espaces (sections) et espace « Personnel »
   - L'application s'ouvre sur l'écran « Espaces » : ReSale (commerce) et Personnel (salaires).
   - Chaque utilisateur a des droits d'accès par espace (user.access) ; les administrateurs ont tout.
   - Personnel : employés, salaires du mois, primes, retenues, avances / crédits, remboursements,
     paiements. Les mouvements d'argent peuvent être enregistrés dans la trésorerie (portefeuilles). */

ICONS.grid = 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z';
ICONS.briefcase = 'M3 7h18v13H3zM8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18';
ICONS.leaf = 'M5 21c0-9 5-15 16-16-1 11-7 16-16 16zM5 21l8-8';
ICONS.file = 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6';
ICONS.share = 'M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4';
ICONS.heart = 'M12 21s-7-4.4-9.5-9A5.5 5.5 0 0112 6.5 5.5 5.5 0 0121.5 12C19 16.6 12 21 12 21z';
ICONS.calendar = 'M3 5h18v16H3zM16 3v4M8 3v4M3 10h18';
ICONS.tool = 'M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z';
ICONS.house = 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-5h4v5';
ICONS.alert = 'M12 3l10 18H2zM12 10v5M12 18v.5';
ICONS.clip = 'M21 11.5l-8.6 8.6a5 5 0 01-7.1-7.1l8.6-8.6a3.3 3.3 0 014.7 4.7l-8.6 8.6a1.7 1.7 0 01-2.4-2.4l7.9-7.9';
ICONS.camera = 'M4 7h3l2-3h6l2 3h3a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1zM12 17a4 4 0 100-8 4 4 0 000 8z';
ICONS.qr = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2zM16 16h2v2h-2z';

/* ------------------------------- Espaces ------------------------------- */
const SECTIONS = {
  resale: {
    name: 'ReSale', sub: 'Achats, ventes, stock, clients, fournisseurs, trésorerie', icon: 'cart', home: 'dashboard',
    nav: NAV.map((x) => [...x]), bottom: BOTTOM.map((x) => [...x]),
  },
  staff: {
    name: 'Personnel', sub: 'Employés, salaires, avances & crédits, paiements', icon: 'briefcase', home: 'staff',
    nav: [['staff', 'Tableau de bord', 'home'], ['staff-emps', 'Employés', 'users'], ['staff-ops', 'Mouvements', 'layers'], ['staff-credits', 'Avances & crédits', 'pay'], ['settings', 'Paramètres', 'settings']],
    bottom: [['staff', 'Accueil', 'home'], ['staff-emps', 'Employés', 'users'], ['staff-ops', 'Mouvements', 'layers'], ['staff-credits', 'Crédits', 'pay']],
  },
  farm: {
    name: 'Fermes', sub: 'Dépenses de chaque ferme, relevés et remboursements (caissier)', icon: 'leaf', home: 'farm',
    nav: [['farm', 'Tableau de bord', 'home'], ['farm-units', 'Fermes', 'leaf'], ['farm-exp', 'Dépenses', 'receipt'], ['farm-reports', 'Relevés & remboursements', 'file'], ['farm-cats', 'Catégories', 'layers'], ['settings', 'Paramètres', 'settings']],
    bottom: [['farm', 'Accueil', 'home'], ['farm-exp', 'Dépenses', 'receipt'], ['farm-reports', 'Relevés', 'file'], ['farm-cats', 'Catégories', 'layers']],
  },
  zakat: {
    name: 'Zakat', sub: 'Aides aux nécessiteux, rénovations, enseignants du Coran — remboursées par TAIBA JAMIA', icon: 'heart', home: 'zakat',
    nav: [['zakat', 'Tableau de bord', 'home'], ['zakat-exp', 'Dépenses', 'receipt'], ['zakat-parties', 'Bénéficiaires', 'users'], ['zakat-renos', 'Rénovations', 'house'], ['zakat-artisans', 'Artisans', 'tool'], ['zakat-reports', 'Relevés & remboursements', 'file'], ['zakat-cats', 'Catégories', 'layers'], ['settings', 'Paramètres', 'settings']],
    bottom: [['zakat', 'Accueil', 'home'], ['zakat-exp', 'Dépenses', 'receipt'], ['zakat-parties', 'Bénéficiaires', 'users'], ['zakat-reports', 'Relevés', 'file']],
  },
};
const SECTION_KEYS = Object.keys(SECTIONS);
const routeSection = (r) => (r === 'home' || r === 'settings' || r === '' ? null : SECTION_KEYS.find((k) => k !== 'resale' && (r === k || r.startsWith(`${k}-`))) || 'resale');
// Droits : sans comptes tout est ouvert ; administrateur = tout ; sinon user.access (par défaut : ReSale seulement)
const userCanUser = (u, sec) => !u || u.role === 'admin' || (u.access ? !!u.access[sec] : sec === 'resale');
const userCan = (sec) => typeof usersOn !== 'function' || !usersOn() || userCanUser(currentUser, sec);
const allowedSections = () => SECTION_KEYS.filter(userCan);

const BOOT_SECTION = sessionStorage.getItem('resale-section') || ''; // espace au rechargement (certains espaces sont déclarés dans des fichiers chargés plus tard)
let activeSection = BOOT_SECTION || 'resale';
let chromeSection = '';
function setSection(sec) {
  if (sec) { activeSection = sec; sessionStorage.setItem('resale-section', sec); }
  const key = `${activeSection}|${allowedSections().join(',')}`;
  if (chromeSection === key) return;
  // espace pas encore déclaré (fichier chargé plus tard) : affichage provisoire de ReSale, reconstruit ensuite
  const S = SECTIONS[activeSection] || SECTIONS.resale;
  chromeSection = SECTIONS[activeSection] ? key : '';
  const multi = allowedSections().length > 1;
  NAV.splice(0, NAV.length, ...(multi ? [['home', 'Espaces', 'grid']] : []), ...S.nav);
  BOTTOM.splice(0, BOTTOM.length, ...S.bottom);
  buildChrome();
  const brand = $('.brand');
  if (brand) {
    brand.dataset.action = 'go'; brand.dataset.href = '#/home'; brand.style.cursor = 'pointer'; brand.title = 'Changer d\'espace';
    $('span', brand).textContent = S.name;
  }
}

const appRender = render;
render = function () {
  if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/home');
  const r = location.hash.split('/')[1] || 'home';
  const sec = routeSection(r);
  if (sec && !userCan(sec)) {
    toast(`Vous n'avez pas accès à l'espace ${SECTIONS[sec].name}`, 'warn');
    history.replaceState(null, '', '#/home');
    setSection(allowedSections()[0] || 'resale');
    return appRender();
  }
  if (!userCan(activeSection)) activeSection = allowedSections()[0] || 'resale';
  setSection(sec);
  appRender();
};

function viewHome() {
  const list = allowedSections();
  const stats = {
    resale: () => { const m = today().slice(0, 7), ventes = db.sales.filter((d) => d.date.startsWith(m)); return `${ventes.length} vente(s) ce mois · ${money(sum(ventes, docTotal))}`; },
    staff: () => { const e = db.employees.filter((x) => x.active !== false); return `${e.length} employé(s) · reste à payer ${money(sum(e, (x) => Math.max(0, empBalance(x.id).due)))}`; },
  };
  const html = `
    <p class="muted" style="margin-top:0">Bonjour${typeof currentUser !== 'undefined' && currentUser ? ` <b>${esc(currentUser.name || currentUser.username)}</b>` : ''} ! Choisissez un espace.</p>
    <div class="spaces">${list.map((k) => { const S = SECTIONS[k]; return `<a class="card space" href="#/${S.home}">
      <span class="space-ic">${icon(S.icon)}</span>
      <span class="space-txt"><b>${S.name}</b><span class="muted small">${S.sub}</span><span class="small">${(stats[k] || S.stat || (() => ''))()}</span></span>
      <span class="space-go">${icon('back')}</span></a>`; }).join('')}</div>
    ${!list.length ? empty('lock', "Ce compte n'a accès à aucun espace. Demandez à un administrateur.") : ''}`;
  return { title: 'Espaces', html };
}
ROUTES.home = viewHome;

// Sélecteur d'espace sur l'écran de connexion
function sectionPickerHtml(sel) {
  return `<div class="seg sec-pick" role="radiogroup" aria-label="Espace">${SECTION_KEYS.map((k) => `<button type="button" data-sec="${k}" class="${k === sel ? 'on' : ''}">${icon(SECTIONS[k].icon)} ${SECTIONS[k].name}</button>`).join('')}</div>`;
}
function bindSectionPicker(root, onPick) {
  $$('.sec-pick button', root).forEach((b) => (b.onclick = () => {
    $$('.sec-pick button', root).forEach((x) => x.classList.toggle('on', x === b));
    onPick(b.dataset.sec);
  }));
}
function enterSection(sec) {
  activeSection = sec; sessionStorage.setItem('resale-section', sec);
  history.replaceState(null, '', `#/${SECTIONS[sec].home}`);
}

/* ------------------------------ Personnel ------------------------------ */
const STAFF_OPS = {
  salary: { label: 'Salaire', due: 1, cls: 'info', month: true },
  bonus: { label: 'Prime', due: 1, cls: 'ok', month: true },
  deduction: { label: 'Retenue / absence', due: -1, cls: 'warn', month: true },
  payment: { label: 'Paiement de salaire', due: -1, cash: 'out', cls: 'ok' },
  advance: { label: 'Avance / crédit', credit: 1, cash: 'out', cls: 'bad' },
  repay: { label: 'Remboursement de crédit', credit: -1, cash: 'in', cls: 'ok' },
  offset: { label: 'Crédit retenu sur salaire', due: -1, credit: -1, cls: 'warn' },
};
const SALARY_TYPES = { month: 'Mensuel', day: 'Journalier' };
const curMonth = () => today().slice(0, 7);
const fmtMonth = (m) => (m ? new Date(`${m}-01T00:00:00`).toLocaleDateString(UI_LOCALE, { month: 'long', year: 'numeric' }) : '');
const empName = (id) => byId(db.employees, id)?.name || '(supprimé)';
const empOps = (id) => db.staffOps.filter((o) => o.employeeId === id);
function empBalance(id) {
  let due = 0, credit = 0, earned = 0, paid = 0;
  for (const o of empOps(id)) {
    const T = STAFF_OPS[o.type]; if (!T) continue;
    const a = num(o.amount);
    due += (T.due || 0) * a; credit += (T.credit || 0) * a;
    if (o.type === 'salary' || o.type === 'bonus') earned += a;
    if (o.type === 'deduction') earned -= a;
    if (o.type === 'payment' || o.type === 'offset') paid += a;
  }
  return { due: round2(due), credit: round2(credit), earned: round2(earned), paid: round2(paid), net: round2(due - credit) };
}
const activeEmployees = () => db.employees.filter((e) => e.active !== false).sort(byName);
const sortOps = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0);

function staffQuick() {
  return `<div class="quick quick-4">
    <button class="btn primary" data-action="staffPayroll">${icon('calendar')} Salaires du mois</button>
    <button class="btn ok" data-action="staffOp" data-type="payment">${icon('pay')} Payer</button>
    <button class="btn danger" data-action="staffOp" data-type="advance">${icon('out')} Avance</button>
    <button class="btn" data-action="staffOp" data-type="repay">${icon('in')} Remboursement</button>
  </div>`;
}
function empRows(list, { actions = true } = {}) {
  return list.map((e) => {
    const b = empBalance(e.id);
    return `<tr class="clickable" data-action="go" data-href="#/staff-emp/${e.id}">
      ${td('', `${esc(e.name)}${e.job ? ` <span class="muted small" style="font-weight:400">· ${esc(e.job)}</span>` : ''}${e.active === false ? ' <span class="badge">inactif</span>' : ''}`, 'td-main')}
      ${td('Salaire', `${money(e.salary)} <span class="muted small">/ ${e.salaryType === 'day' ? 'jour' : 'mois'}</span>`, 'num')}
      ${td('Reste à payer', `<b class="${b.due > EPS ? 'neg' : ''}">${money(b.due)}</b>`, 'num')}
      ${td('Crédit', b.credit > EPS ? `<b class="neg">${money(b.credit)}</b>` : money(b.credit), 'num')}
      ${td('', actions ? btnI('staffOp', 'pay', 'Payer', `data-type="payment" data-emp="${e.id}"`) + btnI('staffOp', 'out', 'Avance', `data-type="advance" data-emp="${e.id}"`) + btnI('payslip', 'print', 'Bulletin de paie', `data-emp="${e.id}"`) + btnI('editEmployee', 'edit', 'Modifier', `data-id="${e.id}"`) : '', 'td-actions')}</tr>`;
  });
}

function viewStaff() {
  const emps = activeEmployees(), m = curMonth();
  const monthOps = db.staffOps.filter((o) => (o.month || o.date.slice(0, 7)) === m);
  const masse = sum(monthOps.filter((o) => STAFF_OPS[o.type]?.month), (o) => STAFF_OPS[o.type].due * num(o.amount));
  const paidM = sum(db.staffOps.filter((o) => o.type === 'payment' && o.date.startsWith(m)), (o) => num(o.amount));
  const dueAll = sum(db.employees, (e) => Math.max(0, empBalance(e.id).due));
  const creditAll = sum(db.employees, (e) => Math.max(0, empBalance(e.id).credit));
  const missing = emps.filter((e) => !db.staffOps.some((o) => o.employeeId === e.id && o.type === 'salary' && o.month === m));
  const html = `
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Reste à payer</div><div class="value">${money(dueAll)}</div><div class="sub">salaires dus à ce jour</div></div>
      <div class="card kpi"><div class="label">Masse salariale — ${fmtMonth(m)}</div><div class="value">${money(masse)}</div><div class="sub">salaires + primes − retenues</div></div>
      <div class="card kpi"><div class="label">Payé ce mois</div><div class="value">${money(paidM)}</div><div class="sub">${db.staffOps.filter((o) => o.type === 'payment' && o.date.startsWith(m)).length} paiement(s)</div></div>
      <div class="card kpi"><div class="label">Avances & crédits</div><div class="value ${creditAll > EPS ? 'neg' : ''}">${money(creditAll)}</div><div class="sub">dû par les employés</div></div>
    </div>
    ${emps.length && missing.length ? `<div class="banner warn">${icon('calendar')}<span>Salaires de ${fmtMonth(m)} pas encore enregistrés pour ${missing.length} employé(s).</span><button class="btn sm" data-action="staffPayroll">Enregistrer</button></div>` : ''}
    ${staffQuick()}
    <div class="card section"><div class="section-head"><h3>Employés actifs</h3><a class="small" href="#/staff-emps">Tous les employés →</a></div>
      ${emps.length ? table(['Employé', 'Salaire#', 'Reste à payer#', 'Crédit#', ''], empRows(emps)) : empty('users', 'Aucun employé pour le moment.', `<button class="btn primary" data-action="editEmployee">${icon('plus')} Ajouter un employé</button>`)}
    </div>`;
  return { title: 'Personnel', html, actions: `<button class="btn" data-action="payslip" title="Bulletins de paie">${icon('print')}<span class="lbl">Bulletins</span></button><button class="btn primary" data-action="editEmployee">${icon('plus')}<span class="lbl">Employé</span></button>` };
}

function viewStaffEmployees() {
  ui.eq ??= ''; ui.ea ??= 'active';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher un employé, un poste, un téléphone…" data-filter="eq" value="${esc(ui.eq)}">
      <select data-filter="ea">${opts([['active', 'Actifs'], ['inactive', 'Inactifs'], ['', 'Tous']], ui.ea)}</select>
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.eq);
    const rows = [...db.employees].filter((e) => (!ui.ea || (ui.ea === 'active') === (e.active !== false)) && (!q || norm(`${e.name} ${e.job} ${e.phone}`).includes(q))).sort(byName);
    if (!db.employees.length) return empty('users', 'Aucun employé pour le moment.', `<button class="btn primary" data-action="editEmployee">${icon('plus')} Ajouter un employé</button>`);
    if (!rows.length) return empty('eye', 'Aucun résultat.');
    const foot = `<tfoot><tr>${td('', `${rows.length} employé(s)`, 'td-main')}${td('', '')}${td('Reste à payer', money(sum(rows, (e) => empBalance(e.id).due)), 'num')}${td('Crédit', money(sum(rows, (e) => empBalance(e.id).credit)), 'num')}${td('', '')}</tr></tfoot>`;
    return table(['Employé', 'Salaire#', 'Reste à payer#', 'Crédit#', ''], empRows(rows), foot);
  };
  return { title: 'Employés', html, list, actions: `<button class="btn" data-action="payslip" title="Bulletins de paie">${icon('print')}<span class="lbl">Bulletins</span></button><button class="btn primary" data-action="editEmployee">${icon('plus')}<span class="lbl">Employé</span></button>` };
}

function opRows(ops, { showEmp = true, running = false } = {}) {
  let due = 0, credit = 0;
  const rows = ops.map((o) => {
    const T = STAFF_OPS[o.type] || { label: o.type, cls: '' }, a = num(o.amount);
    due += (T.due || 0) * a; credit += (T.credit || 0) * a;
    const w = o.txId ? byId(db.wallets, byId(db.transactions, o.txId)?.walletId)?.name : '';
    const signed = (k) => (T[k] ? `<b class="${T[k] > 0 ? (k === 'due' ? '' : 'neg') : 'pos'}">${T[k] > 0 ? '+' : '−'}${money(a)}</b>` : '');
    return `<tr>
      ${td('', `${fmtDate(o.date)}${showEmp ? ` · <a href="#/staff-emp/${o.employeeId}">${esc(empName(o.employeeId))}</a>` : ''}`, 'td-main')}
      ${td('Opération', `<span class="badge ${T.cls}">${T.label}</span>${T.month && o.month ? ` <span class="muted small">${fmtMonth(o.month)}</span>` : ''}${o.note ? ` <span class="muted small">— ${esc(o.note)}</span>` : ''}`)}
      ${td('Salaire', signed('due'), 'num')}
      ${td('Crédit', signed('credit'), 'num')}
      ${running ? td('Reste à payer', money(due), 'num') + td('Crédit en cours', money(credit), 'num') : ''}
      ${td('Trésorerie', w ? esc(w) : '<span class="muted small">—</span>')}
      ${td('', btnI('editStaffOp', 'edit', 'Modifier', `data-id="${o.id}"`) + btnI('deleteStaffOp', 'trash', 'Supprimer', `data-id="${o.id}"`, 'danger'), 'td-actions')}</tr>`;
  });
  return rows;
}

function viewEmployee(id) {
  const e = byId(db.employees, id);
  if (!e) return { title: 'Employé', html: empty('eye', 'Employé introuvable.', '<a class="btn" href="#/staff-emps">Retour</a>') };
  const b = empBalance(id), ops = empOps(id).sort(sortOps);
  const btn = (type, ic, cls = '') => `<button class="btn ${cls}" data-action="staffOp" data-type="${type}" data-emp="${id}">${icon(ic)} ${STAFF_OPS[type].label}</button>`;
  const html = `
    <p><a href="#/staff-emps" class="small">← Employés</a></p>
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Reste à payer</div><div class="value">${money(b.due)}</div><div class="sub">${b.due < -EPS ? 'payé en trop' : 'salaire dû à ce jour'}</div></div>
      <div class="card kpi"><div class="label">Crédit en cours</div><div class="value ${b.credit > EPS ? 'neg' : ''}">${money(b.credit)}</div><div class="sub">avances non remboursées</div></div>
      <div class="card kpi"><div class="label">Solde net</div><div class="value ${b.net < -EPS ? 'neg' : ''}">${money(b.net)}</div><div class="sub">${b.net >= 0 ? "à verser à l'employé" : "dû par l'employé"}</div></div>
      <div class="card kpi"><div class="label">Salaire ${e.salaryType === 'day' ? 'journalier' : 'mensuel'}</div><div class="value">${money(e.salary)}</div><div class="sub">gagné au total : ${money(b.earned)}</div></div>
    </div>
    <div class="actions-row emp-actions">
      ${btn('payment', 'pay', 'primary')}${btn('salary', 'calendar')}${btn('bonus', 'plus')}${btn('deduction', 'out')}
      ${btn('advance', 'out', 'danger')}${btn('repay', 'in')}${b.credit > EPS && b.due > EPS ? btn('offset', 'swap') : ''}
    </div>
      <div class="card section emp-fiche"><h3>Fiche</h3>
        <dl class="info-list">
          <dt>Poste</dt><dd>${esc(e.job || '—')}</dd>
          <dt>Téléphone</dt><dd>${e.phone ? `<a href="tel:${esc(e.phone)}">${esc(e.phone)}</a>` : '—'}</dd>
          <dt>Embauche</dt><dd>${e.hireDate ? fmtDate(e.hireDate) : '—'}</dd>
          <dt>Statut</dt><dd>${e.active === false ? 'Inactif' : 'Actif'}</dd>
          ${e.note ? `<dt>Note</dt><dd>${esc(e.note)}</dd>` : ''}
        </dl>
        <div class="actions-row"><button class="btn" data-action="editEmployee" data-id="${id}">${icon('edit')} Modifier la fiche</button><button class="btn" data-action="payslip" data-emp="${id}">${icon('print')} Bulletin de paie</button></div>
      </div>
      <div class="card section"><h3>Historique</h3>
        ${ops.length ? table(['Date', 'Opération', 'Salaire#', 'Crédit#', 'Reste à payer#', 'Crédit en cours#', 'Trésorerie', ''], opRows(ops, { showEmp: false, running: true }).reverse()) : '<p class="muted small">Aucune opération pour le moment.</p>'}
      </div>
`;
  return { title: e.name, html, actions: `<button class="btn" data-action="payslip" data-emp="${id}" title="Bulletin de paie">${icon('print')}<span class="lbl">Bulletin</span></button><button class="btn primary" data-action="staffOp" data-type="payment" data-emp="${id}">${icon('pay')}<span class="lbl">Payer</span></button>` };
}

function viewStaffOps() {
  ui.om ??= ''; ui.ot ??= ''; ui.oq ??= '';
  const html = `${staffQuick()}<div class="toolbar">
      <input class="search" type="search" placeholder="Employé, note…" data-filter="oq" value="${esc(ui.oq)}">
      <select data-filter="ot">${opts([['', 'Toutes les opérations'], ...Object.entries(STAFF_OPS).map(([k, v]) => [k, v.label])], ui.ot)}</select>
      <input type="month" data-filter="om" value="${esc(ui.om)}" title="Mois">
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.oq);
    const rows = db.staffOps.filter((o) => (!ui.ot || o.type === ui.ot) && (!ui.om || (o.month || o.date.slice(0, 7)) === ui.om || o.date.startsWith(ui.om))
      && (!q || norm(`${empName(o.employeeId)} ${o.note}`).includes(q))).sort(sortOps).reverse();
    if (!db.staffOps.length) return empty('layers', 'Aucune opération pour le moment.');
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const t = (k) => sum(rows.filter((o) => o.type === k), (o) => num(o.amount));
    const chips = `<div class="chips"><div class="chip">Salaires + primes<b>${money(t('salary') + t('bonus'))}</b></div><div class="chip">Retenues<b>${money(t('deduction'))}</b></div><div class="chip">Payé<b class="pos">${money(t('payment'))}</b></div><div class="chip">Avances<b class="neg">${money(t('advance'))}</b></div><div class="chip">Remboursé<b>${money(t('repay') + t('offset'))}</b></div></div>`;
    return chips + table(['Date / employé', 'Opération', 'Salaire#', 'Crédit#', 'Trésorerie', ''], opRows(rows));
  };
  return { title: 'Mouvements du personnel', html, list };
}

function viewStaffCredits() {
  const rows = db.employees.map((e) => ({ e, b: empBalance(e.id) })).filter((x) => x.b.credit > EPS).sort((a, b) => b.b.credit - a.b.credit);
  const ops = db.staffOps.filter((o) => STAFF_OPS[o.type]?.credit).sort(sortOps).reverse().slice(0, 100);
  const html = `
    <div class="chips"><div class="chip">Crédits en cours<b class="neg">${money(sum(rows, (x) => x.b.credit))}</b></div><div class="chip">Employés concernés<b>${rows.length}</b></div></div>
    <div class="quick quick-3">
      <button class="btn danger" data-action="staffOp" data-type="advance">${icon('out')} Nouvelle avance</button>
      <button class="btn ok" data-action="staffOp" data-type="repay">${icon('in')} Remboursement</button>
      <button class="btn" data-action="staffOp" data-type="offset">${icon('swap')} Retenir sur salaire</button>
    </div>
    <div class="card section"><h3>Employés avec un crédit</h3>
      ${rows.length ? table(['Employé', 'Crédit en cours#', 'Reste à payer#', ''], rows.map(({ e, b }) => `<tr class="clickable" data-action="go" data-href="#/staff-emp/${e.id}">
        ${td('', esc(e.name), 'td-main')}${td('Crédit en cours', `<b class="neg">${money(b.credit)}</b>`, 'num')}${td('Reste à payer', money(b.due), 'num')}
        ${td('', btnI('staffOp', 'in', 'Remboursement', `data-type="repay" data-emp="${e.id}"`) + (b.due > EPS ? btnI('staffOp', 'swap', 'Retenir sur salaire', `data-type="offset" data-emp="${e.id}"`) : ''), 'td-actions')}</tr>`)) : '<p class="muted small">Aucun crédit en cours.</p>'}
    </div>
    <div class="card section"><h3>Historique des avances et remboursements</h3>
      ${ops.length ? table(['Date / employé', 'Opération', 'Salaire#', 'Crédit#', 'Trésorerie', ''], opRows(ops)) : '<p class="muted small">Aucune opération.</p>'}
    </div>`;
  return { title: 'Avances & crédits', html };
}

Object.assign(ROUTES, {
  staff: viewStaff,
  'staff-emps': viewStaffEmployees,
  'staff-emp': (id) => viewEmployee(id),
  'staff-ops': viewStaffOps,
  'staff-credits': viewStaffCredits,
});

/* ------------------------------ Formulaires ------------------------------ */
function employeeForm(id) {
  const e = id ? byId(db.employees, id) : null;
  const d = e || { name: '', phone: '', job: '', hireDate: today(), salaryType: 'month', salary: '', active: true, note: '' };
  const used = e && empOps(e.id).length;
  openModal({
    title: e ? "Modifier l'employé" : 'Nouvel employé',
    body: `<div class="form-grid">
      ${field('Nom complet *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
      ${field('Poste / fonction', inp('job', d.job, 'placeholder="ex. Vendeur, Magasinier…"'))}
      ${field('Téléphone', inp('phone', d.phone, 'type="tel"'))}
      ${field('Type de salaire', sel('salaryType', Object.entries(SALARY_TYPES), d.salaryType))}
      ${field('Salaire de base', numInp('salary', d.salary, 'min="0" placeholder="par mois ou par jour"'))}
      ${field("Date d'embauche", inp('hireDate', d.hireDate, 'type="date"'))}
      ${e ? `<label class="check" style="align-self:end"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}> Employé actif</label>` : ''}
      ${field('Note', inp('note', d.note), 'full')}
    </div>`,
    footExtra: e ? `<button type="button" class="btn danger" data-action="deleteEmployee" data-id="${e.id}" ${used ? 'disabled title="Employé avec des opérations : désactivez-le plutôt"' : ''}>${icon('trash')} Supprimer</button>` : '',
    onSubmit(f) {
      if (!f.name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const rec = { name: f.name, job: f.job, phone: f.phone, salaryType: f.salaryType, salary: num(f.salary), hireDate: f.hireDate, note: f.note, active: e ? f.active === 'on' : true };
      if (e) Object.assign(e, rec); else db.employees.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast('Employé enregistré');
    },
  });
}

// Catégorie de dépense « Salaires › Salaires » si elle existe (le paiement compte alors dans les dépenses)
function salaryExpense() {
  const cat = byId(db.expenseCats, 'ec-salaires'), sub = byId(db.expenseCats, 'ec-salaires-1');
  return cat ? { expCat: cat.id, expSub: sub?.parentId === cat.id ? sub.id : '', category: expenseLabel(cat.id, sub?.parentId === cat.id ? sub.id : '') } : { category: 'Salaires' };
}
function syncOpTx(o, inTreasury, walletId) {
  const T = STAFF_OPS[o.type], old = o.txId ? byId(db.transactions, o.txId) : null;
  if (!T.cash || !inTreasury || !walletId) {
    if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id);
    o.txId = ''; return;
  }
  const rec = {
    date: o.date, type: T.cash, walletId, amount: round2(num(o.amount)), staffOpId: o.id,
    note: `${T.label} — ${empName(o.employeeId)}${o.note ? ` (${o.note})` : ''}`,
    ...(o.type === 'payment' ? salaryExpense() : { category: o.type === 'advance' ? 'Avance employé' : 'Remboursement avance employé', expCat: '', expSub: '' }),
  };
  if (old) Object.assign(old, rec);
  else { addTx(rec); o.txId = db.transactions[db.transactions.length - 1].id; }
}

function staffOpForm(type, empId, opId) {
  const o = opId ? byId(db.staffOps, opId) : null;
  if (o) { type = o.type; empId = o.employeeId; }
  const emps = (o ? db.employees : activeEmployees()).slice().sort(byName);
  if (!emps.length) return toast("Ajoutez d'abord un employé", 'warn');
  const tx = o?.txId ? byId(db.transactions, o.txId) : null;
  const d = o || { date: today(), month: curMonth(), amount: '', note: '' };
  openModal({
    title: o ? "Modifier l'opération" : STAFF_OPS[type || 'payment'].label,
    body: `<div class="form-grid">
      ${field('Employé *', sel('employeeId', [['', '— Choisir —'], ...emps.map((e) => [e.id, e.name])], empId || (emps.length === 1 ? emps[0].id : '')), 'full')}
      ${field('Opération', sel('type', Object.entries(STAFF_OPS).map(([k, v]) => [k, v.label]), type || 'payment'))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      <div class="f-month">${field('Mois concerné', inp('month', d.month || curMonth(), 'type="month"'))}</div>
      ${field('Montant *', `<div class="input-row">${numInp('amount', d.amount, 'min="0.01" required')}<button type="button" class="btn sm" id="opAll">Tout</button></div>`)}
      <div class="f-cash full">
        <label class="check"><input type="checkbox" name="inTreasury" ${!o || tx ? 'checked' : ''}> Enregistrer dans la trésorerie</label>
        ${field('Portefeuille', sel('walletId', walletOpts(), tx?.walletId || db.wallets[0]?.id))}
      </div>
      ${field('Note', inp('note', d.note, 'placeholder="ex. avance pour…, chèque n°…"'), 'full')}
    </div>
    <p class="hint" id="opHint"></p>`,
    onMount(form) {
      const upd = () => {
        const t = form.elements.type.value, T = STAFF_OPS[t], eid = form.elements.employeeId.value;
        $('.f-month', form).hidden = !T.month;
        $('.f-cash', form).hidden = !T.cash;
        $('.modal-head h2', modal).textContent = o ? "Modifier l'opération" : T.label;
        const e = byId(db.employees, eid);
        let b = eid ? empBalance(eid) : null;
        if (b && o) { const k = num(o.amount), O = STAFF_OPS[o.type]; b = { ...b, due: b.due - (O.due || 0) * k, credit: b.credit - (O.credit || 0) * k }; }
        const sugg = !b ? 0 : t === 'payment' ? Math.max(0, b.due) : t === 'repay' ? Math.max(0, b.credit) : t === 'offset' ? Math.max(0, Math.min(b.credit, b.due)) : t === 'salary' && e?.salaryType !== 'day' ? num(e?.salary) : 0;
        form._sugg = round2(sugg);
        $('#opAll', form).hidden = !(form._sugg > 0);
        $('#opAll', form).textContent = form._sugg > 0 ? moneyTxt(form._sugg) : 'Tout';
        $('#opHint', form).innerHTML = b ? `${esc(e?.name || '')} : reste à payer <b>${money(b.due)}</b> · crédit en cours <b>${money(b.credit)}</b>${t === 'offset' ? '<br>Le montant est retiré du crédit ET du salaire à payer (aucun mouvement d\'argent).' : t === 'advance' ? "<br>L'avance augmente la dette de l'employé ; elle se rembourse en espèces ou par retenue sur salaire." : ''}` : '';
      };
      form.addEventListener('change', upd);
      $('#opAll', form).onclick = () => { form.elements.amount.value = form._sugg; };
      upd();
      if (!o && !form.elements.amount.value && form._sugg > 0 && ['salary', 'payment'].includes(form.elements.type.value)) form.elements.amount.value = form._sugg;
    },
    onSubmit(f) {
      const T = STAFF_OPS[f.type], amount = round2(num(f.amount));
      if (!f.employeeId) { toast('Choisissez un employé', 'bad'); return false; }
      if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (T.cash && f.inTreasury && !f.walletId) { toast('Choisissez un portefeuille', 'bad'); return false; }
      const b = empBalance(f.employeeId), prev = o && o.employeeId === f.employeeId ? num(o.amount) : 0, P = o ? STAFF_OPS[o.type] : {};
      const credit = b.credit - (P.credit || 0) * prev, due = b.due - (P.due || 0) * prev;
      if ((f.type === 'repay' || f.type === 'offset') && amount > credit + EPS && !confirm(`Le montant dépasse le crédit en cours (${moneyTxt(credit)}). Continuer ?`)) return false;
      if (f.type === 'payment' && amount > due + EPS && !confirm(`Le paiement dépasse le reste à payer (${moneyTxt(due)}) : l'excédent sera une avance sur salaire. Continuer ?`)) return false;
      const rec = { employeeId: f.employeeId, type: f.type, date: f.date || today(), month: T.month ? f.month || f.date.slice(0, 7) : '', amount, note: f.note };
      let op = o;
      if (op) Object.assign(op, rec); else { op = { id: uid(), createdAt: Date.now(), txId: '', ...rec }; db.staffOps.push(op); }
      syncOpTx(op, !!f.inTreasury, f.walletId);
      commit(); toast(`${T.label} enregistré${T.cash && f.inTreasury ? ' (trésorerie mise à jour)' : ''}`);
    },
  });
}

// Salaires du mois pour tous les employés actifs
function payrollForm() {
  const emps = activeEmployees();
  if (!emps.length) return toast("Ajoutez d'abord un employé", 'warn');
  openModal({
    title: 'Salaires du mois', wide: true, submitLabel: 'Enregistrer les salaires',
    body: `<div class="form-grid">
      ${field('Mois', inp('month', curMonth(), 'type="month" required'))}
      ${field("Date d'enregistrement", inp('date', today(), 'type="date" required'))}
    </div>
    <p class="hint">Enregistre le salaire <b>dû</b> à chaque employé (il apparaît dans « Reste à payer »). Les paiements se font ensuite avec « Payer ».</p>
    <div id="payRows"></div>
    <div class="total-box" style="margin-top:10px"><span>Total</span><strong id="payTotal"></strong></div>`,
    onMount(form) {
      const rows = () => {
        const m = form.elements.month.value;
        $('#payRows', form).innerHTML = `<div class="pay-rows">${emps.map((e) => {
          const done = db.staffOps.some((o) => o.employeeId === e.id && o.type === 'salary' && o.month === m);
          const day = e.salaryType === 'day';
          return `<div class="pay-row ${done ? 'done' : ''}">
            <label class="check"><input type="checkbox" data-e="${e.id}" ${done ? 'disabled' : 'checked'}> <b>${esc(e.name)}</b> <span class="muted small">${esc(e.job || '')}</span></label>
            ${done ? '<span class="badge info">déjà enregistré</span>' : `${day ? `<label class="mini"><span>Jours × ${moneyTxt(e.salary)}</span><input type="number" step="any" min="0" class="p-days" data-e="${e.id}" placeholder="0"></label>` : ''}
              <label class="mini"><span>Montant</span><input type="number" step="any" min="0" class="p-amt" data-e="${e.id}" value="${day ? '' : num(e.salary)}"></label>`}
          </div>`;
        }).join('')}</div>`;
        tot();
      };
      const tot = () => {
        let t = 0;
        $$('.p-amt', form).forEach((i) => { if ($(`input[type=checkbox][data-e="${i.dataset.e}"]`, form).checked) t += num(i.value); });
        $('#payTotal', form).textContent = moneyTxt(t);
      };
      form.elements.month.addEventListener('change', rows);
      form.addEventListener('input', (ev) => {
        if (ev.target.matches('.p-days')) { const e = byId(db.employees, ev.target.dataset.e); $(`.p-amt[data-e="${e.id}"]`, form).value = round2(num(ev.target.value) * num(e.salary)) || ''; }
        tot();
      });
      form.addEventListener('change', (ev) => { if (ev.target.matches('input[type=checkbox]')) tot(); });
      rows();
    },
    onSubmit(f, form) {
      const m = f.month; let n = 0;
      if (!m) { toast('Choisissez le mois', 'bad'); return false; }
      for (const i of $$('.p-amt', form)) {
        const e = byId(db.employees, i.dataset.e), chk = $(`input[type=checkbox][data-e="${e.id}"]`, form);
        if (!chk.checked || num(i.value) <= 0) continue;
        if (db.staffOps.some((o) => o.employeeId === e.id && o.type === 'salary' && o.month === m)) continue;
        const days = $(`.p-days[data-e="${e.id}"]`, form)?.value;
        db.staffOps.push({ id: uid(), createdAt: Date.now(), txId: '', employeeId: e.id, type: 'salary', date: f.date || today(), month: m, amount: round2(num(i.value)), note: days ? `${days} jour(s)` : '' });
        n++;
      }
      if (!n) { toast('Aucun salaire à enregistrer', 'warn'); return false; }
      commit(); toast(`${n} salaire(s) de ${fmtMonth(m)} enregistré(s)`);
    },
  });
}

function deleteStaffOp(id) {
  const o = byId(db.staffOps, id); if (!o) return;
  if (!confirm(`Supprimer « ${STAFF_OPS[o.type]?.label} » de ${empName(o.employeeId)} (${moneyTxt(o.amount)}) ?${o.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
  db.staffOps = db.staffOps.filter((x) => x.id !== id);
  if (o.txId) db.transactions = db.transactions.filter((t) => t.id !== o.txId);
  commit(); toast('Opération supprimée');
}

// Trésorerie : un mouvement créé par le Personnel se modifie / supprime depuis le Personnel
const baseEditTx = ACTIONS.editTx, baseDeleteTx = ACTIONS.deleteTx;
ACTIONS.editTx = (d) => { const t = byId(db.transactions, d.id); const o = t?.staffOpId && byId(db.staffOps, t.staffOpId); return o ? staffOpForm(null, null, o.id) : baseEditTx(d); };
ACTIONS.deleteTx = (d) => { const t = byId(db.transactions, d.id); const o = t?.staffOpId && byId(db.staffOps, t.staffOpId); return o ? deleteStaffOp(o.id) : baseDeleteTx(d); };

Object.assign(ACTIONS, {
  editEmployee: (d) => employeeForm(d.id),
  deleteEmployee: (d) => {
    const e = byId(db.employees, d.id); if (!e || empOps(e.id).length) return;
    if (!confirm(`Supprimer « ${e.name} » ?`)) return;
    db.employees = db.employees.filter((x) => x.id !== e.id); closeModal(); commit(); go('#/staff-emps');
  },
  staffOp: (d) => staffOpForm(d.type, d.emp),
  editStaffOp: (d) => staffOpForm(null, null, d.id),
  deleteStaffOp: (d) => deleteStaffOp(d.id),
  staffPayroll: () => payrollForm(),
});

/* ------------------------------ Bulletin de paie ------------------------------
   Pour un employé et un mois : gains (salaire, primes), retenues (absences, crédit retenu),
   net à payer, paiements du mois, reste à payer et crédit restant en fin de mois. */
const monthEnd = (m) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo, 0); return `${m}-${String(d.getDate()).padStart(2, '0')}`; };
function payslipData(empId, m) {
  const ops = empOps(empId).sort(sortOps);
  const inMonth = (o) => (STAFF_OPS[o.type]?.month ? o.month === m : (o.date || '').startsWith(m));
  const mo = ops.filter(inMonth), of = (t) => mo.filter((o) => o.type === t);
  const gains = [...of('salary'), ...of('bonus')], deds = of('deduction'), offsets = of('offset');
  const brut = sum(gains, (o) => num(o.amount)), net = brut - sum(deds, (o) => num(o.amount));
  // Soldes à la fin du mois (opérations datées jusqu'au dernier jour du mois)
  const end = monthEnd(m);
  let due = 0, credit = 0;
  for (const o of ops) {
    const T = STAFF_OPS[o.type]; if (!T) continue;
    const when = T.month && o.month ? (o.month <= m ? end : '9999') : o.date;
    if (when > end) continue;
    due += (T.due || 0) * num(o.amount); credit += (T.credit || 0) * num(o.amount);
  }
  return { mo, gains, deds, offsets, payments: of('payment'), advances: of('advance'), repays: of('repay'), brut, net, toPay: net - sum(offsets, (o) => num(o.amount)), due: round2(due), credit: round2(credit) };
}
function payslipHtml(empId, m) {
  const e = byId(db.employees, empId), S = db.settings, p = payslipData(empId, m);
  const line = (o, sign = '') => `<tr><td>${esc(STAFF_OPS[o.type].label)}${o.note ? ` <small>(${esc(o.note)})</small>` : ''}</td><td>${fmtDate(o.date)}</td><td class="num">${sign}${money(o.amount)}</td></tr>`;
  const wallet = (o) => (o.txId ? byId(db.wallets, byId(db.transactions, o.txId)?.walletId)?.name || '' : '');
  return `<div class="p-page">
    <div class="p-head">
      <div><h1>${esc(S.company)}</h1>${[S.address, S.phone, S.email, S.taxId].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      <div style="text-align:right"><h1>Bulletin de paie</h1><div>Période : <b>${fmtMonth(m)}</b></div><div>Édité le ${fmtDate(today())}</div></div>
    </div>
    <div class="p-box"><b>Employé :</b> ${esc(e.name)}${e.job ? ` — ${esc(e.job)}` : ''}
      ${[e.phone && `Tél. : ${esc(e.phone)}`, e.hireDate && `Embauché le ${fmtDate(e.hireDate)}`, `Salaire ${e.salaryType === 'day' ? 'journalier' : 'mensuel'} : ${money(e.salary)}`].filter(Boolean).map((x) => `<div>${x}</div>`).join('')}</div>
    <table><thead><tr><th>Élément</th><th>Date</th><th class="num">Montant</th></tr></thead><tbody>
      ${p.gains.map((o) => line(o)).join('') || '<tr><td colspan="3"><i>Aucun salaire enregistré pour ce mois</i></td></tr>'}
      ${p.deds.map((o) => line(o, '−')).join('')}
      ${p.offsets.map((o) => line(o, '−')).join('')}
    </tbody></table>
    <div class="p-totals">
      <div><span>Salaire brut (salaire + primes)</span><span>${money(p.brut)}</span></div>
      ${p.deds.length ? `<div><span>Retenues / absences</span><span>−${money(sum(p.deds, (o) => num(o.amount)))}</span></div>` : ''}
      ${p.offsets.length ? `<div><span>Remboursement d'avance retenu</span><span>−${money(sum(p.offsets, (o) => num(o.amount)))}</span></div>` : ''}
      <div class="grand"><span>Net à payer du mois</span><span>${money(p.toPay)}</span></div>
    </div>
    ${p.payments.length ? `<h3 style="margin-top:22px">Paiements du mois</h3><table><thead><tr><th>Date</th><th>Mode / portefeuille</th><th class="num">Montant</th></tr></thead><tbody>
      ${p.payments.map((o) => `<tr><td>${fmtDate(o.date)}</td><td>${esc(wallet(o) || '—')}${o.note ? ` <small>(${esc(o.note)})</small>` : ''}</td><td class="num">${money(o.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
    <div class="p-totals">
      <div><span>Total payé ce mois</span><span>${money(sum(p.payments, (o) => num(o.amount)))}</span></div>
      <div class="grand"><span>Reste à payer au ${fmtDate(monthEnd(m))}</span><span>${money(p.due)}</span></div>
      ${p.advances.length || p.repays.length || p.credit ? `<div><span>Avances du mois</span><span>${money(sum(p.advances, (o) => num(o.amount)))}</span></div>
      <div><span>Remboursements du mois</span><span>${money(sum([...p.repays, ...p.offsets], (o) => num(o.amount)))}</span></div>
      <div><span>Crédit restant dû par l'employé</span><span>${money(p.credit)}</span></div>` : ''}
    </div>
    <div class="p-sign"><div>Signature de l'employeur</div><div>Signature de l'employé</div></div>
  </div>`;
}
function printPayslips(ids, m) {
  $('#print').innerHTML = ids.map((id) => payslipHtml(id, m)).join('');
  closeModal();
  setTimeout(() => window.print(), 60);
}
function payslipForm(empId) {
  const emps = (empId ? [byId(db.employees, empId)] : db.employees.slice().sort(byName)).filter(Boolean);
  if (!emps.length) return toast("Ajoutez d'abord un employé", 'warn');
  // Mois proposé : le dernier mois avec un salaire enregistré, sinon le mois en cours
  const months = [...new Set(db.staffOps.filter((o) => o.type === 'salary' && (!empId || o.employeeId === empId)).map((o) => o.month))].sort();
  openModal({
    title: empId ? `Bulletin de paie — ${emps[0].name}` : 'Bulletins de paie', submitLabel: 'Imprimer',
    body: `<div class="form-grid">
      ${field('Mois', inp('month', months.at(-1) || curMonth(), 'type="month" required'))}
      ${empId ? '' : field('Employés', sel('who', [['all', 'Tous les employés ayant un salaire ce mois'], ...emps.map((e) => [e.id, e.name])], 'all'))}
    </div>
    <p class="hint" id="psHint"></p>`,
    onMount(form) {
      const upd = () => {
        const m = form.elements.month.value; if (!m) return;
        const list = empId ? emps : emps.filter((e) => payslipData(e.id, m).mo.length);
        const one = empId || (form.elements.who?.value !== 'all' ? form.elements.who.value : null);
        const p = one ? payslipData(one, m) : null;
        $('#psHint', form).innerHTML = one ? `${fmtMonth(m)} : brut <b>${money(p.brut)}</b> · net à payer <b>${money(p.toPay)}</b> · payé <b>${money(sum(p.payments, (o) => num(o.amount)))}</b>` : `${list.length} bulletin(s) pour ${fmtMonth(m)} (une page par employé).`;
      };
      form.addEventListener('change', upd); upd();
    },
    onSubmit(f) {
      if (!f.month) { toast('Choisissez le mois', 'bad'); return false; }
      const ids = empId ? [empId] : f.who !== 'all' ? [f.who] : emps.filter((e) => payslipData(e.id, f.month).mo.length).map((e) => e.id);
      if (!ids.length) { toast(`Aucune opération en ${fmtMonth(f.month)}`, 'warn'); return false; }
      printPayslips(ids, f.month);
      return false;
    },
  });
}
ACTIONS.payslip = (d) => payslipForm(d.emp || d.id || '');
