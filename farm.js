/* ReSale — espace « Ferme »
   - Dépenses de la ferme classées en catégories › sous-catégories › sous-sous-catégories (3 niveaux).
   - Les dépenses sont regroupées dans des « relevés » envoyés au caissier de l'entreprise (IBN AOUF par défaut),
     qui les vérifie puis rembourse. Suivi : brouillon → envoyé → vérifié → remboursé (partiellement ou totalement).
   - Une dépense peut être payée « hors trésorerie » (argent personnel) ou depuis un portefeuille ;
     un remboursement peut être encaissé dans un portefeuille. */

const FARM_MAX_DEPTH = 3;
const farmPayer = () => db.settings.farmPayer || 'IBN AOUF';
const farmName = () => db.settings.farmName || 'Ferme';

/* ------------------------------ Catégories ------------------------------ */
const FARM_DEFAULT_CATS = [
  ['Alimentation animaux', [['Aliment bétail', ['Orge', 'Son', 'Foin / paille', 'Concentré']], ['Aliment volaille', []], ['Eau & abreuvement', []]]],
  ['Santé animale', [['Vétérinaire', ['Visites', 'Médicaments', 'Vaccins']], ['Hygiène & désinfection', []]]],
  ['Main-d\'œuvre', [['Ouvriers journaliers', []], ['Gardien', []], ['Repas ouvriers', []]]],
  ['Cultures', [['Semences & plants', []], ['Engrais', []], ['Traitements', []], ['Irrigation', []]]],
  ['Énergie & carburant', [['Gasoil', []], ['Électricité', []], ['Gaz', []]]],
  ['Matériel & entretien', [['Réparations', ['Tracteur', 'Pompe', 'Bâtiments']], ['Pièces de rechange', []], ['Outillage', []]]],
  ['Transport', [['Location camion', []], ['Frais de route', []]]],
  ['Achats d\'animaux', [['Bovins', []], ['Ovins', []], ['Volailles', []]]],
  ['Divers', []],
];
// Identifiants fixes : deux appareils qui créent les catégories par défaut créent les mêmes (pas de doublons à la synchro)
const slugId = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function ensureFarmCats() {
  if (db.farmCats.length) return false;
  const add = (name, parentId, kids) => {
    const id = `fc-${parentId ? `${parentId.slice(3)}--` : ''}${slugId(name)}`;
    db.farmCats.push({ id, name, parentId: parentId || '', createdAt: Date.now() });
    for (const k of kids) Array.isArray(k) ? add(k[0], id, k[1]) : add(k, id, []);
  };
  for (const [n, kids] of FARM_DEFAULT_CATS) add(n, '', kids);
  return true;
}
const fcById = (id) => byId(db.farmCats, id);
const fcKids = (id) => db.farmCats.filter((c) => (c.parentId || '') === (id || '')).sort(byName);
const fcDepth = (id) => { let d = 0, c = fcById(id); while (c) { d++; c = c.parentId ? fcById(c.parentId) : null; } return d; };
const fcChain = (id) => { const out = []; let c = fcById(id); while (c) { out.unshift(c); c = c.parentId ? fcById(c.parentId) : null; } return out; };
const fcPath = (id) => fcChain(id).map((c) => c.name).join(' › ') || '(sans catégorie)';
const fcRoot = (id) => fcChain(id)[0]?.id || '';
function fcSubtree(id) { const s = new Set([id]); let grew = true; while (grew) { grew = false; for (const c of db.farmCats) if (s.has(c.parentId) && !s.has(c.id)) { s.add(c.id); grew = true; } } return s; }
const fcHeight = (id) => { const k = fcKids(id); return 1 + (k.length ? Math.max(...k.map((x) => fcHeight(x.id))) : 0); };
function fcOptions(withAll = true) {
  const out = withAll ? [['', 'Toutes les catégories']] : [];
  const walk = (pid, lvl) => fcKids(pid).forEach((c) => { out.push([c.id, `${'   '.repeat(lvl)}${lvl ? '└ ' : ''}${c.name}`]); walk(c.id, lvl + 1); });
  walk('', 0);
  return out;
}

/* ------------------------------ Calculs ------------------------------ */
const fRep = (e) => (e.reportId ? byId(db.farmReports, e.reportId) : null);
const fCounted = (e) => !e.rejected;
const repExpenses = (r) => db.farmExpenses.filter((e) => e.reportId === r.id).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
const repTotal = (r) => round2(sum(repExpenses(r).filter(fCounted), (e) => num(e.amount)));
const repPaid = (r) => round2(sum(r.payments || [], (p) => num(p.amount)));
const repRest = (r) => round2(repTotal(r) - repPaid(r));
function repStatus(r) {
  const t = repTotal(r), p = repPaid(r);
  if (t > EPS && p >= t - EPS) return ['Remboursé', 'ok', 'paid'];
  if (p > EPS) return ['Partiellement remboursé', 'warn', 'partial'];
  if (r.status === 'verified') return ['Vérifié — en attente de paiement', 'info', 'verified'];
  if (r.status === 'sent') return ['Envoyé au caissier', 'info', 'sent'];
  return ['Brouillon', '', 'draft'];
}
const repLocked = (r) => r && (r.status !== 'draft' || (r.payments || []).length > 0);
const freeExpenses = () => db.farmExpenses.filter((e) => !e.reportId);
function expState(e) {
  const r = fRep(e);
  if (!r) return ['Non déclarée', 'warn', 'free'];
  if (e.rejected) return ['Refusée', 'bad', 'rejected'];
  const st = repStatus(r);
  return st[2] === 'paid' ? ['Remboursée', 'ok', 'paid'] : [`Relevé ${r.number}`, 'info', 'pending'];
}
const farmPending = () => round2(sum(freeExpenses(), (e) => num(e.amount)) + sum(db.farmReports, (r) => Math.max(0, repRest(r))));
function farmHomeStat() {
  const m = today().slice(0, 7);
  return `${money(sum(db.farmExpenses.filter((e) => e.date.startsWith(m)), (e) => num(e.amount)))} ce mois · à récupérer ${money(farmPending())}`;
}
function nextReportNumber() {
  const y = today().slice(0, 4);
  const n = Math.max(0, ...db.farmReports.map((r) => (r.number || '').match(new RegExp(`^REL-${y}-(\\d+)$`))).filter(Boolean).map((m) => +m[1]));
  return `REL-${y}-${String(n + 1).padStart(3, '0')}`;
}
// Totaux par catégorie (arbre) pour une liste de dépenses
function catTotals(list) {
  const t = {};
  for (const e of list) for (const c of fcChain(e.catId)) t[c.id] = (t[c.id] || 0) + num(e.amount);
  const none = sum(list.filter((e) => !fcById(e.catId)), (e) => num(e.amount));
  return { t, none };
}
const walletName = (id) => byId(db.wallets, id)?.name || '';

/* ------------------------------ Trésorerie ------------------------------ */
function syncFarmExpTx(e) {
  const old = e.txId ? byId(db.transactions, e.txId) : null;
  if (!e.walletId) { if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id); e.txId = ''; return; }
  // Pas de expCat : la dépense de la ferme n'entre pas dans les dépenses du commerce
  const rec = { date: e.date, type: 'out', walletId: e.walletId, amount: round2(num(e.amount)), farmExpId: e.id, expCat: '', expSub: '', category: `Ferme › ${fcPath(e.catId)}`, note: [e.supplier, e.note].filter(Boolean).join(' — ') };
  if (old) Object.assign(old, rec); else { addTx(rec); e.txId = db.transactions[db.transactions.length - 1].id; }
}
function syncFarmPayTx(r, p) {
  const old = p.txId ? byId(db.transactions, p.txId) : null;
  if (!p.walletId) { if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id); p.txId = ''; return; }
  const rec = { date: p.date, type: 'in', walletId: p.walletId, amount: round2(num(p.amount)), farmReportId: r.id, farmPayId: p.id, category: `Remboursement ferme (${r.payer || farmPayer()})`, note: `Relevé ${r.number}${p.note ? ` — ${p.note}` : ''}` };
  if (old) Object.assign(old, rec); else { addTx(rec); p.txId = db.transactions[db.transactions.length - 1].id; }
}

/* ------------------------------ Vues ------------------------------ */
function farmQuick() {
  return `<div class="quick quick-4">
    <button class="btn primary" data-action="farmExp">${icon('plus')} Dépense</button>
    <button class="btn" data-action="farmReportNew">${icon('file')} Nouveau relevé</button>
    <button class="btn ok" data-action="farmPay">${icon('in')} Remboursement reçu</button>
    <a class="btn" href="#/farm-cats">${icon('layers')} Catégories</a>
  </div>`;
}
function expRows(list, { showRep = true } = {}) {
  return list.map((e) => {
    const [lbl, cls] = expState(e);
    return `<tr class="clickable ${e.rejected ? 'rejected' : ''}" data-action="farmExp" data-id="${e.id}">
      ${td('', `${fmtDate(e.date)} · ${esc(fcPath(e.catId))}`, 'td-main')}
      ${td('Description', `${e.supplier ? `<b>${esc(e.supplier)}</b> ` : ''}${esc(e.note || '')}${e.walletId ? ` <span class="muted small">· ${esc(walletName(e.walletId))}</span>` : ''}` || '—')}
      ${showRep ? td('Statut', `<span class="badge ${cls}">${esc(lbl)}</span>`) : ''}
      ${td('Montant', `<b>${money(e.amount)}</b>`, 'num')}
      ${td('', btnI('farmExp', 'edit', 'Modifier', `data-id="${e.id}"`) + btnI('farmExpDel', 'trash', 'Supprimer', `data-id="${e.id}"`, 'danger'), 'td-actions')}</tr>`;
  });
}
function catBars(list) {
  const { t, none } = catTotals(list), total = sum(list, (e) => num(e.amount));
  const roots = fcKids('').map((c) => [c, t[c.id] || 0]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  if (none > 0) roots.push([{ id: '', name: '(sans catégorie)' }, none]);
  if (!roots.length) return '<p class="muted small">Aucune dépense sur la période.</p>';
  return `<div class="cat-bars">${roots.map(([c, v]) => `<button type="button" class="cat-bar" data-action="farmFilterCat" data-id="${c.id}" title="Voir le détail">
    <span class="cb-name">${esc(c.name)}</span><span class="cb-val">${money(v)} <span class="muted small">${Math.round((v / total) * 100)} %</span></span>
    <span class="cb-track"><span style="width:${Math.max(2, (v / roots[0][1]) * 100)}%"></span></span></button>`).join('')}</div>`;
}

function viewFarm() {
  if (ensureFarmCats()) save();
  const m = today().slice(0, 7), y = today().slice(0, 4);
  ui.fperiod ??= 'month';
  const month = db.farmExpenses.filter((e) => e.date.startsWith(m)), year = db.farmExpenses.filter((e) => e.date.startsWith(y));
  const free = freeExpenses(), freeT = sum(free, (e) => num(e.amount));
  const open = db.farmReports.filter((r) => repRest(r) > EPS).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const waiting = sum(open, (r) => repRest(r));
  const paidY = sum(db.farmReports, (r) => sum((r.payments || []).filter((p) => (p.date || '').startsWith(y)), (p) => num(p.amount)));
  const period = { month: [month, fmtMonth(m)], year: [year, `année ${y}`], all: [db.farmExpenses, 'depuis le début'] }[ui.fperiod];
  const html = `
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">À récupérer</div><div class="value">${money(freeT + waiting)}</div><div class="sub">auprès de ${esc(farmPayer())}</div></div>
      <div class="card kpi"><div class="label">Dépenses — ${fmtMonth(m)}</div><div class="value">${money(sum(month, (e) => num(e.amount)))}</div><div class="sub">${month.length} dépense(s) · année : ${money(sum(year, (e) => num(e.amount)))}</div></div>
      <div class="card kpi"><div class="label">Pas encore déclarées</div><div class="value ${freeT > EPS ? 'neg' : ''}">${money(freeT)}</div><div class="sub">${free.length} dépense(s) hors relevé</div></div>
      <div class="card kpi"><div class="label">Remboursé en ${y}</div><div class="value pos">${money(paidY)}</div><div class="sub">en attente : ${money(waiting)} (${open.length} relevé(s))</div></div>
    </div>
    ${free.length ? `<div class="banner warn">${icon('file')}<span>${free.length} dépense(s) (${money(freeT)}) ne sont dans aucun relevé.</span><button class="btn sm" data-action="farmReportNew">Préparer le relevé</button></div>` : ''}
    ${farmQuick()}
    <div class="grid-2">
      <div class="card section"><div class="section-head"><h3>Par catégorie — ${period[1]}</h3>
        <div class="seg sm">${[['month', 'Mois'], ['year', 'Année'], ['all', 'Tout']].map(([k, l]) => `<button type="button" data-action="farmPeriod" data-p="${k}" class="${ui.fperiod === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${catBars(period[0])}
      </div>
      <div class="card section"><div class="section-head"><h3>Relevés en attente de paiement</h3><a class="small" href="#/farm-reports">Tous les relevés →</a></div>
        ${open.length ? `<div class="list farm-list">${open.map((r) => { const [l, c] = repStatus(r); return `<a class="list-item" href="#/farm-report/${r.id}"><span><b>${esc(r.number)}</b> <span class="badge ${c}">${l}</span><br><span class="muted small">${fmtDate(r.date)} · total ${money(repTotal(r))}</span></span><b class="neg">${money(repRest(r))}</b></a>`; }).join('')}</div>` : '<p class="muted small">Aucun relevé en attente.</p>'}
      </div>
    </div>
    <div class="card section"><div class="section-head"><h3>Dernières dépenses</h3><a class="small" href="#/farm-exp">Toutes les dépenses →</a></div>
      ${db.farmExpenses.length ? table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows([...db.farmExpenses].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8))) : empty('receipt', 'Aucune dépense pour le moment.', `<button class="btn primary" data-action="farmExp">${icon('plus')} Ajouter une dépense</button>`)}
    </div>`;
  return { title: farmName(), html, actions: `<button class="btn primary" data-action="farmExp">${icon('plus')}<span class="lbl">Dépense</span></button>` };
}

function viewFarmExpenses() {
  if (ensureFarmCats()) save();
  ui.fq ??= ''; ui.fm ??= ''; ui.fc ??= ''; ui.fs ??= '';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Fournisseur, description…" data-filter="fq" value="${esc(ui.fq)}">
      <select data-filter="fc">${opts(fcOptions(), ui.fc)}</select>
      <select data-filter="fs">${opts([['', 'Tous les statuts'], ['free', 'Non déclarées'], ['pending', 'En attente de remboursement'], ['paid', 'Remboursées'], ['rejected', 'Refusées']], ui.fs)}</select>
      <input type="month" data-filter="fm" value="${esc(ui.fm)}" title="Mois">
    </div><div id="list"></div>`;
  const list = () => {
    if (!db.farmExpenses.length) return empty('receipt', 'Aucune dépense pour le moment.', `<button class="btn primary" data-action="farmExp">${icon('plus')} Ajouter une dépense</button>`);
    const q = norm(ui.fq), sub = ui.fc ? fcSubtree(ui.fc) : null;
    const rows = db.farmExpenses.filter((e) => (!ui.fm || e.date.startsWith(ui.fm)) && (!sub || sub.has(e.catId)) && (!ui.fs || expState(e)[2] === ui.fs)
      && (!q || norm(`${e.supplier} ${e.note} ${fcPath(e.catId)}`).includes(q)))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const tot = (k) => sum(rows.filter((e) => expState(e)[2] === k), (e) => num(e.amount));
    const chips = `<div class="chips"><div class="chip">Total<b>${money(sum(rows, (e) => num(e.amount)))}</b></div><div class="chip">Non déclarées<b class="neg">${money(tot('free'))}</b></div><div class="chip">En attente<b>${money(tot('pending'))}</b></div><div class="chip">Remboursées<b class="pos">${money(tot('paid'))}</b></div>${tot('rejected') ? `<div class="chip">Refusées<b>${money(tot('rejected'))}</b></div>` : ''}</div>`;
    const foot = `<tfoot><tr>${td('', `${rows.length} dépense(s)`, 'td-main')}${td('', '')}${td('', '')}${td('Total', money(sum(rows, (e) => num(e.amount))), 'num')}${td('', '')}</tr></tfoot>`;
    return chips + (ui.fc ? `<div class="card section"><h3>Détail — ${esc(fcPath(ui.fc))}</h3>${catTree(rows, ui.fc)}</div>` : '') + table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows(rows), foot);
  };
  return { title: 'Dépenses de la ferme', html, list, actions: `<button class="btn" data-action="farmReportNew" title="Préparer un relevé">${icon('file')}<span class="lbl">Relevé</span></button><button class="btn primary" data-action="farmExp">${icon('plus')}<span class="lbl">Dépense</span></button>` };
}

// Arbre catégorie › sous-catégorie › sous-sous-catégorie avec totaux
function catTree(list, rootId = '') {
  const { t, none } = catTotals(list);
  const rows = [];
  const walk = (pid, lvl) => fcKids(pid).forEach((c) => { if (!t[c.id]) return; rows.push(`<div class="ct-row lvl${lvl}"><span>${esc(c.name)}</span><b>${money(t[c.id])}</b></div>`); walk(c.id, lvl + 1); });
  if (rootId) { const c = fcById(rootId); if (c && t[c.id]) { rows.push(`<div class="ct-row lvl0"><span>${esc(c.name)}</span><b>${money(t[c.id])}</b></div>`); walk(c.id, 1); } } else walk('', 0);
  if (!rootId && none > 0) rows.push(`<div class="ct-row lvl0"><span>(sans catégorie)</span><b>${money(none)}</b></div>`);
  return `<div class="cat-totals">${rows.join('') || '<p class="muted small">—</p>'}</div>`;
}

function viewFarmReports() {
  const rows = [...db.farmReports].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  const html = `
    <div class="chips"><div class="chip">Total des relevés<b>${money(sum(rows, repTotal))}</b></div><div class="chip">Remboursé<b class="pos">${money(sum(rows, repPaid))}</b></div><div class="chip">Reste à recevoir<b class="neg">${money(sum(rows, (r) => Math.max(0, repRest(r))))}</b></div><div class="chip">Hors relevé<b>${money(sum(freeExpenses(), (e) => num(e.amount)))}</b></div></div>
    <div class="quick quick-2">
      <button class="btn primary" data-action="farmReportNew">${icon('file')} Nouveau relevé</button>
      <button class="btn ok" data-action="farmPay">${icon('in')} Remboursement reçu</button>
    </div>
    ${rows.length ? table(['Relevé', 'Statut', 'Dépenses#', 'Total#', 'Remboursé#', 'Reste#'], rows.map((r) => { const [l, c] = repStatus(r), ex = repExpenses(r); return `<tr class="clickable" data-action="go" data-href="#/farm-report/${r.id}">
      ${td('', `${esc(r.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(r.date)}${r.from || r.to ? ` · ${r.from ? fmtDate(r.from) : '…'} → ${r.to ? fmtDate(r.to) : '…'}` : ''}</span>`, 'td-main')}
      ${td('Statut', `<span class="badge ${c}">${l}</span>`)}${td('Dépenses', ex.length, 'num')}${td('Total', money(repTotal(r)), 'num')}${td('Remboursé', money(repPaid(r)), 'num')}${td('Reste', `<b class="${repRest(r) > EPS ? 'neg' : ''}">${money(repRest(r))}</b>`, 'num')}</tr>`; }))
    : empty('file', `Aucun relevé. Regroupez vos dépenses dans un relevé pour l'envoyer à ${esc(farmPayer())}.`, `<button class="btn primary" data-action="farmReportNew">${icon('file')} Préparer un relevé</button>`)}`;
  return { title: 'Relevés & remboursements', html };
}

function viewFarmReport(id) {
  const r = byId(db.farmReports, id);
  if (!r) return { title: 'Relevé', html: empty('eye', 'Relevé introuvable.', '<a class="btn" href="#/farm-reports">Retour</a>') };
  const [l, c, st] = repStatus(r), ex = repExpenses(r), counted = ex.filter(fCounted), rej = ex.filter((e) => e.rejected);
  const draft = r.status === 'draft' && !(r.payments || []).length;
  const html = `
    <p><a href="#/farm-reports" class="small">← Relevés</a></p>
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Total à rembourser</div><div class="value">${money(repTotal(r))}</div><div class="sub">${counted.length} dépense(s)${rej.length ? ` · ${rej.length} refusée(s)` : ''}</div></div>
      <div class="card kpi"><div class="label">Remboursé</div><div class="value pos">${money(repPaid(r))}</div><div class="sub">${(r.payments || []).length} paiement(s)</div></div>
      <div class="card kpi"><div class="label">Reste à recevoir</div><div class="value ${repRest(r) > EPS ? 'neg' : ''}">${money(repRest(r))}</div><div class="sub">de ${esc(r.payer || farmPayer())}</div></div>
      <div class="card kpi"><div class="label">Statut</div><div class="value" style="font-size:18px"><span class="badge ${c}">${l}</span></div><div class="sub">${r.sentAt ? `envoyé le ${fmtDate(r.sentAt)}` : `créé le ${fmtDate(r.date)}`}${r.verifiedAt ? ` · vérifié le ${fmtDate(r.verifiedAt)}` : ''}</div></div>
    </div>
    <div class="actions-row rep-actions">
      <button class="btn" data-action="farmReportPrint" data-id="${id}">${icon('print')} Imprimer / PDF</button>
      <button class="btn" data-action="farmReportShare" data-id="${id}">${icon('share')} Envoyer</button>
      <button class="btn" data-action="farmReportCsv" data-id="${id}">${icon('download')} Excel (CSV)</button>
      ${r.status === 'draft' ? `<button class="btn primary" data-action="farmReportStatus" data-id="${id}" data-s="sent">${icon('check')} Marquer envoyé</button>` : ''}
      ${r.status === 'sent' && st !== 'paid' ? `<button class="btn primary" data-action="farmReportStatus" data-id="${id}" data-s="verified">${icon('check')} Marquer vérifié</button>` : ''}
      ${st !== 'paid' ? `<button class="btn ok" data-action="farmPay" data-id="${id}">${icon('in')} Remboursement reçu</button>` : ''}
      ${draft ? `<button class="btn" data-action="farmReportAdd" data-id="${id}">${icon('plus')} Ajouter des dépenses</button>` : ''}
      ${r.status !== 'draft' && !(r.payments || []).length ? `<button class="btn" data-action="farmReportStatus" data-id="${id}" data-s="draft">${icon('undo')} Repasser en brouillon</button>` : ''}
      ${!(r.payments || []).length ? `<button class="btn danger" data-action="farmReportDel" data-id="${id}">${icon('trash')} Supprimer le relevé</button>` : ''}
    </div>
    ${!draft ? `<p class="hint">Relevé ${r.status === 'draft' ? 'avec remboursement' : 'envoyé'} : ses dépenses ne sont plus modifiables. Si le caissier refuse une dépense, utilisez « Refuser » : elle sort du total.</p>` : '<p class="hint">Brouillon : vous pouvez encore ajouter ou retirer des dépenses. Imprimez ou envoyez-le, puis « Marquer envoyé ».</p>'}
    <div class="grid-2">
      <div class="card section"><h3>Par catégorie</h3>${catTree(counted)}</div>
      <div class="card section"><h3>Remboursements reçus</h3>
        ${(r.payments || []).length ? `<div class="list farm-list">${r.payments.map((p) => `<div class="list-item"><span>${fmtDate(p.date)} — <b>${money(p.amount)}</b><br><span class="muted small">${p.walletId ? `encaissé dans ${esc(walletName(p.walletId))}` : 'hors trésorerie'}${p.note ? ` · ${esc(p.note)}` : ''}</span></span>${btnI('farmPayDel', 'trash', 'Supprimer', `data-id="${id}" data-p="${p.id}"`, 'danger')}</div>`).join('')}</div>` : '<p class="muted small">Aucun remboursement pour le moment.</p>'}
      </div>
    </div>
    <div class="card section"><h3>Dépenses du relevé</h3>
      ${ex.length ? table(['Date · catégorie', 'Description', 'Montant#', ''], ex.map((e) => `<tr class="${e.rejected ? 'rejected' : ''}">
        ${td('', `${fmtDate(e.date)} · ${esc(fcPath(e.catId))}${e.rejected ? ' <span class="badge bad">refusée</span>' : ''}`, 'td-main')}
        ${td('Description', `${e.supplier ? `<b>${esc(e.supplier)}</b> ` : ''}${esc(e.note || '')}` || '—')}
        ${td('Montant', money(e.amount), 'num')}
        ${td('', (draft ? btnI('farmExp', 'edit', 'Modifier', `data-id="${e.id}"`) + btnI('farmReportRemove', 'x', 'Retirer du relevé', `data-id="${e.id}"`) : '') + (st !== 'paid' || e.rejected ? `<button type="button" class="btn sm" data-action="farmReject" data-id="${e.id}">${e.rejected ? 'Rétablir' : 'Refuser'}</button>` : ''), 'td-actions')}</tr>`), `<tfoot><tr>${td('', 'Total', 'td-main')}${td('', '')}${td('Total', money(repTotal(r)), 'num')}${td('', '')}</tr></tfoot>`) : '<p class="muted small">Aucune dépense dans ce relevé.</p>'}
    </div>
    ${r.note ? `<div class="card section"><h3>Note</h3><p>${esc(r.note)}</p></div>` : ''}`;
  return { title: `Relevé ${r.number}`, html, actions: `<button class="btn" data-action="farmReportPrint" data-id="${id}">${icon('print')}<span class="lbl">Imprimer</span></button>` };
}

function viewFarmCats() {
  if (ensureFarmCats()) save();
  const { t } = catTotals(db.farmExpenses);
  const node = (c, lvl) => {
    const kids = fcKids(c.id), used = [...fcSubtree(c.id)].some((id) => db.farmExpenses.some((e) => e.catId === id));
    return `<div class="fc-node lvl${lvl}">
      <div class="fc-row"><span class="fc-name">${esc(c.name)}${kids.length ? ` <span class="muted small">(${kids.length})</span>` : ''}</span>
        <span class="fc-tot muted small">${t[c.id] ? money(t[c.id]) : ''}</span>
        <span class="fc-btns">${lvl < FARM_MAX_DEPTH - 1 ? btnI('farmCatEdit', 'plus', 'Ajouter une sous-catégorie', `data-parent="${c.id}"`) : ''}${btnI('farmCatEdit', 'edit', 'Modifier / déplacer', `data-id="${c.id}"`)}${btnI('farmCatDel', 'trash', used ? 'Utilisée par des dépenses' : kids.length ? 'Supprimez d\'abord les sous-catégories' : 'Supprimer', `data-id="${c.id}" ${used || kids.length ? 'disabled' : ''}`, 'danger')}</span></div>
      ${kids.map((k) => node(k, lvl + 1)).join('')}</div>`;
  };
  const html = `
    <div class="card section"><div class="section-head"><h3>Réglages de la ferme</h3><button class="btn sm" data-action="farmSettings">${icon('edit')} Modifier</button></div>
      <dl class="info-list"><dt>Nom</dt><dd>${esc(farmName())}</dd><dt>Remboursé par</dt><dd>${esc(farmPayer())} <span class="muted small">(caissier de l'entreprise)</span></dd></dl></div>
    <div class="card section"><div class="section-head"><h3>Catégories › sous-catégories › sous-sous-catégories</h3><button class="btn sm primary" data-action="farmCatEdit">${icon('plus')} Catégorie</button></div>
      <div class="fc-tree">${fcKids('').map((c) => node(c, 0)).join('') || '<p class="muted small">Aucune catégorie.</p>'}</div>
      <p class="hint">Jusqu'à 3 niveaux. Une catégorie utilisée par des dépenses ne peut pas être supprimée, mais elle peut être renommée ou déplacée.</p>
    </div>`;
  return { title: 'Catégories de la ferme', html, actions: `<button class="btn primary" data-action="farmCatEdit">${icon('plus')}<span class="lbl">Catégorie</span></button>` };
}

Object.assign(ROUTES, {
  farm: viewFarm,
  'farm-exp': viewFarmExpenses,
  'farm-reports': viewFarmReports,
  'farm-report': (id) => viewFarmReport(id),
  'farm-cats': viewFarmCats,
});

/* ------------------------------ Formulaires ------------------------------ */
function farmCatForm(id, parentId) {
  const c = id ? fcById(id) : null;
  const pid = c ? c.parentId || '' : parentId || '';
  const height = c ? fcHeight(c.id) : 1;
  const sub = c ? fcSubtree(c.id) : new Set();
  const parents = [['', '— Aucune (catégorie principale) —'], ...fcOptions(false).filter(([cid]) => !sub.has(cid) && fcDepth(cid) + height <= FARM_MAX_DEPTH)];
  openModal({
    title: c ? 'Modifier la catégorie' : pid ? 'Nouvelle sous-catégorie' : 'Nouvelle catégorie',
    body: `<div class="form-grid">
      ${field('Nom *', inp('name', c?.name || '', 'required autocomplete="off"'), 'full')}
      ${field('Placer dans', sel('parentId', parents, pid), 'full')}
    </div>`,
    onSubmit(f) {
      const name = f.name.trim();
      if (!name) { toast('Nom obligatoire', 'bad'); return false; }
      if (db.farmCats.some((x) => x.id !== id && (x.parentId || '') === (f.parentId || '') && norm(x.name) === norm(name))) { toast('Cette catégorie existe déjà à cet endroit', 'bad'); return false; }
      if (c) Object.assign(c, { name, parentId: f.parentId || '' });
      else db.farmCats.push({ id: uid(), name, parentId: f.parentId || '', createdAt: Date.now() });
      for (const e of db.farmExpenses) if (e.txId) syncFarmExpTx(e); // libellés en trésorerie
      commit(); toast('Catégorie enregistrée');
    },
  });
}

// Choix de catégorie en cascade (3 listes)
function catPickerHtml(catId) {
  const chain = fcChain(catId).map((c) => c.id);
  return `<div class="cat-pick full">${[0, 1, 2].map((i) => `<label class="field"><span>${['Catégorie *', 'Sous-catégorie', 'Sous-sous-catégorie'][i]}</span><select data-lvl="${i}" data-val="${chain[i] || ''}"></select></label>`).join('')}<input type="hidden" name="catId" value="${esc(catId || '')}"></div>`;
}
function bindCatPicker(form) {
  const sels = $$('.cat-pick select', form);
  const fill = (i) => {
    const s = sels[i], parent = i ? sels[i - 1].value : '';
    const wrap = s.closest('.field');
    if (i && (!parent || parent === '__new')) { wrap.hidden = true; s.innerHTML = ''; return; }
    const kids = fcKids(parent);
    s.innerHTML = opts([['', i ? '— (aucune) —' : '— Choisir —'], ...kids.map((c) => [c.id, c.name]), ['__new', '+ Nouvelle…']], s.dataset.val || '');
    wrap.hidden = false;
  };
  const update = () => { const v = [...sels].map((s) => s.value).filter((x) => x && x !== '__new'); form.elements.catId.value = v.at(-1) || ''; };
  sels.forEach((s, i) => (s.onchange = () => {
    if (s.value === '__new') {
      const name = (prompt(`Nom de la nouvelle ${['catégorie', 'sous-catégorie', 'sous-sous-catégorie'][i]} :`) || '').trim();
      const parent = i ? sels[i - 1].value : '';
      if (name) {
        const ex = fcKids(parent).find((c) => norm(c.name) === norm(name));
        const nc = ex || { id: uid(), name, parentId: parent, createdAt: Date.now() };
        if (!ex) { db.farmCats.push(nc); save(); }
        s.dataset.val = nc.id;
      } else s.dataset.val = '';
      fill(i);
    } else s.dataset.val = s.value;
    for (let j = i + 1; j < sels.length; j++) { sels[j].dataset.val = ''; fill(j); }
    update();
  }));
  sels.forEach((_, i) => fill(i));
  update();
}

function farmExpForm(id, preset = {}) {
  if (ensureFarmCats()) save();
  const e = id ? byId(db.farmExpenses, id) : null;
  const r = e && fRep(e), locked = repLocked(r);
  const d = e || { date: today(), amount: '', catId: preset.catId || ui.lastFarmCat || '', supplier: '', note: '', walletId: ui.lastFarmWallet ?? '' };
  const suppliers = [...new Set(db.farmExpenses.map((x) => x.supplier).filter(Boolean))].sort();
  openModal({
    title: e ? (locked ? 'Dépense (relevé envoyé)' : 'Modifier la dépense') : 'Nouvelle dépense de la ferme',
    readOnly: locked,
    body: `${locked ? `<p class="banner warn">${icon('lock')}<span>Cette dépense est dans le relevé <b>${esc(r.number)}</b> (${repStatus(r)[0].toLowerCase()}). Repassez le relevé en brouillon pour la modifier.</span></p>` : ''}
    <fieldset ${locked ? 'disabled' : ''} style="border:0;padding:0;margin:0"><div class="form-grid">
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
      ${catPickerHtml(d.catId)}
      ${field('Fournisseur / bénéficiaire', inp('supplier', d.supplier, 'list="farmSup" autocomplete="off"') + `<datalist id="farmSup">${suppliers.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`)}
      ${field('Payé avec', sel('walletId', [['', 'Mon argent (hors trésorerie)'], ...walletOpts()], d.walletId || ''))}
      ${field('Description / détail', inp('note', d.note, 'placeholder="ex. 20 sacs d\'orge, facture n°…"'), 'full')}
    </div></fieldset>
    ${r && !locked ? `<p class="hint">Dans le relevé brouillon ${esc(r.number)}.</p>` : ''}`,
    footExtra: e && !locked ? `<button type="button" class="btn danger" data-action="farmExpDel" data-id="${e.id}">${icon('trash')} Supprimer</button>` : '',
    onMount(form) { if (!locked) bindCatPicker(form); },
    onSubmit(f) {
      const amount = round2(num(f.amount));
      if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (!f.catId) { toast('Choisissez une catégorie', 'bad'); return false; }
      const rec = { date: f.date || today(), amount, catId: f.catId, supplier: f.supplier.trim(), note: f.note.trim(), walletId: f.walletId || '' };
      let x = e;
      if (x) Object.assign(x, rec); else { x = { id: uid(), createdAt: Date.now(), reportId: '', rejected: false, txId: '', ...rec }; db.farmExpenses.push(x); }
      syncFarmExpTx(x);
      ui.lastFarmCat = f.catId; ui.lastFarmWallet = f.walletId || '';
      commit(); toast(e ? 'Dépense modifiée' : `Dépense enregistrée : ${moneyTxt(amount)}`);
    },
  });
}
function farmExpDelete(id) {
  const e = byId(db.farmExpenses, id); if (!e) return;
  const r = fRep(e);
  if (repLocked(r)) return toast(`Dépense dans le relevé ${r.number} (envoyé) : impossible de la supprimer`, 'warn');
  if (!confirm(`Supprimer la dépense de ${moneyTxt(e.amount)} (${fcPath(e.catId)}) ?${e.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
  db.farmExpenses = db.farmExpenses.filter((x) => x.id !== id);
  if (e.txId) db.transactions = db.transactions.filter((t) => t.id !== e.txId);
  closeModal(); commit(); toast('Dépense supprimée');
}

// Choix des dépenses (hors relevé) pour un relevé neuf ou existant
function farmReportForm(reportId) {
  const r = reportId ? byId(db.farmReports, reportId) : null;
  const free = freeExpenses().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (!free.length) return toast(r ? 'Aucune dépense hors relevé à ajouter' : 'Aucune dépense à déclarer : toutes sont déjà dans un relevé', 'warn');
  openModal({
    title: r ? `Ajouter au relevé ${r.number}` : 'Nouveau relevé de dépenses', wide: true, submitLabel: r ? 'Ajouter' : 'Créer le relevé',
    body: `<div class="form-grid">
      ${field('Du', inp('from', free[0].date, 'type="date"'))}
      ${field('Au', inp('to', today(), 'type="date"'))}
      ${r ? '' : field('Remboursé par', inp('payer', farmPayer()))}
      ${r ? '' : field('Note', inp('note', '', 'placeholder="ex. dépenses de novembre"'))}
    </div>
    <div class="section-head" style="margin-top:8px"><label class="check"><input type="checkbox" id="frAll" checked> <b>Tout cocher</b></label><span>Total : <b id="frTot"></b></span></div>
    <div id="frRows" class="fr-rows"></div>`,
    onMount(form) {
      const rows = () => {
        const a = form.elements.from.value, b = form.elements.to.value;
        const list = free.filter((e) => (!a || e.date >= a) && (!b || e.date <= b));
        $('#frRows', form).innerHTML = list.length ? list.map((e) => `<label class="check fr-row"><input type="checkbox" data-e="${e.id}" checked><span>${fmtDate(e.date)} · <b>${esc(fcPath(e.catId))}</b>${e.supplier || e.note ? `<br><span class="muted small">${esc([e.supplier, e.note].filter(Boolean).join(' — '))}</span>` : ''}</span><b>${money(e.amount)}</b></label>`).join('') : '<p class="muted small">Aucune dépense hors relevé sur cette période.</p>';
        tot();
      };
      const tot = () => { $('#frTot', form).textContent = moneyTxt(sum($$('#frRows input:checked', form), (i) => num(byId(db.farmExpenses, i.dataset.e).amount))); };
      form.elements.from.addEventListener('change', rows); form.elements.to.addEventListener('change', rows);
      $('#frAll', form).onchange = (ev) => { $$('#frRows input', form).forEach((i) => (i.checked = ev.target.checked)); tot(); };
      form.addEventListener('change', (ev) => { if (ev.target.matches('#frRows input')) tot(); });
      rows();
    },
    onSubmit(f, form) {
      const ids = $$('#frRows input:checked', form).map((i) => i.dataset.e);
      if (!ids.length) { toast('Cochez au moins une dépense', 'bad'); return false; }
      let rep = r;
      if (!rep) {
        rep = { id: uid(), createdAt: Date.now(), number: nextReportNumber(), date: today(), from: f.from, to: f.to, payer: (f.payer || '').trim() || farmPayer(), status: 'draft', sentAt: '', verifiedAt: '', payments: [], note: f.note };
        db.farmReports.push(rep);
      } else {
        if (f.from && (!rep.from || f.from < rep.from)) rep.from = f.from;
        if (f.to && (!rep.to || f.to > rep.to)) rep.to = f.to;
      }
      for (const id of ids) { const e = byId(db.farmExpenses, id); if (e && !e.reportId) { e.reportId = rep.id; e.rejected = false; } }
      commit(); toast(`${ids.length} dépense(s) dans le relevé ${rep.number}`);
      setTimeout(() => go(`#/farm-report/${rep.id}`), 0);
    },
  });
}

function farmPayForm(reportId) {
  const open = db.farmReports.filter((r) => repRest(r) > EPS).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (!open.length) return toast(freeExpenses().length ? "Créez d'abord un relevé avec vos dépenses" : 'Aucun relevé en attente de remboursement', 'warn');
  const def = reportId && open.some((r) => r.id === reportId) ? reportId : open[0].id;
  openModal({
    title: 'Remboursement reçu',
    body: `<div class="form-grid">
      ${field('Relevé', sel('reportId', open.map((r) => [r.id, `${r.number} — reste ${moneyTxt(repRest(r))}`]), def), 'full')}
      ${field('Date', inp('date', today(), 'type="date" required'))}
      ${field('Montant reçu *', `<div class="input-row">${numInp('amount', '', 'min="0.01" required')}<button type="button" class="btn sm" id="fpAll">Tout</button></div>`)}
      ${field('Encaissé dans', sel('walletId', [['', 'Hors trésorerie (mon argent)'], ...walletOpts()], ui.lastFarmPayWallet ?? ''))}
      ${field('Note', inp('note', '', 'placeholder="ex. espèces, chèque n°…"'))}
    </div><p class="hint" id="fpHint"></p>`,
    onMount(form) {
      const upd = () => { const r = byId(db.farmReports, form.elements.reportId.value); form._rest = repRest(r); $('#fpAll', form).textContent = moneyTxt(form._rest); $('#fpHint', form).innerHTML = `Relevé ${esc(r.number)} : total ${money(repTotal(r))} · déjà remboursé ${money(repPaid(r))} · <b>reste ${money(form._rest)}</b>`; };
      form.elements.reportId.addEventListener('change', () => { upd(); form.elements.amount.value = form._rest; });
      $('#fpAll', form).onclick = () => { form.elements.amount.value = form._rest; };
      upd(); form.elements.amount.value = form._rest;
    },
    onSubmit(f) {
      const r = byId(db.farmReports, f.reportId), amount = round2(num(f.amount));
      if (!r || amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (amount > repRest(r) + EPS && !confirm(`Le montant dépasse le reste du relevé (${moneyTxt(repRest(r))}). Continuer ?`)) return false;
      const p = { id: uid(), date: f.date || today(), amount, walletId: f.walletId || '', note: f.note, txId: '' };
      r.payments = [...(r.payments || []), p];
      if (r.status === 'draft') { r.status = 'sent'; r.sentAt ||= p.date; }
      syncFarmPayTx(r, p);
      ui.lastFarmPayWallet = f.walletId || '';
      commit(); toast(`Remboursement de ${moneyTxt(amount)} enregistré${repRest(r) <= EPS ? ' — relevé soldé' : ''}`);
    },
  });
}

function farmSettingsForm() {
  openModal({
    title: 'Réglages de la ferme',
    body: `<div class="form-grid">
      ${field('Nom de la ferme', inp('farmName', farmName()), 'full')}
      ${field('Remboursé par (caissier)', inp('farmPayer', farmPayer()), 'full')}
    </div>`,
    onSubmit(f) { db.settings.farmName = f.farmName.trim() || 'Ferme'; db.settings.farmPayer = f.farmPayer.trim() || 'IBN AOUF'; commit(); toast('Réglages enregistrés'); },
  });
}

/* ------------------------------ Impression / envoi ------------------------------ */
function farmReportPrintHtml(r) {
  const S = db.settings, ex = repExpenses(r), counted = ex.filter(fCounted), rej = ex.filter((e) => e.rejected);
  const { t, none } = catTotals(counted);
  const sumRows = [];
  const walk = (pid, lvl) => fcKids(pid).forEach((c) => { if (!t[c.id]) return; sumRows.push(`<tr class="lv${lvl}"><td style="padding-left:${6 + lvl * 18}px">${lvl ? '└ ' : ''}${esc(c.name)}</td><td class="num">${money(t[c.id])}</td></tr>`); walk(c.id, lvl + 1); });
  walk('', 0);
  if (none > 0) sumRows.push(`<tr class="lv0"><td>(sans catégorie)</td><td class="num">${money(none)}</td></tr>`);
  return `<div class="p-page farm-print">
    <div class="p-head">
      <div><h1>${esc(farmName())}</h1>${[S.company !== farmName() ? S.company : '', S.address, S.phone].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      <div style="text-align:right"><h1>Relevé de dépenses</h1><div>N° <b>${esc(r.number)}</b></div><div>Date : ${fmtDate(r.date)}</div>${r.from || r.to ? `<div>Période : ${r.from ? fmtDate(r.from) : '…'} au ${r.to ? fmtDate(r.to) : '…'}</div>` : ''}</div>
    </div>
    <div class="p-box"><b>À l'attention de :</b> ${esc(r.payer || farmPayer())} — caissier de l'entreprise<div>Objet : remboursement des dépenses de la ferme avancées</div>${r.note ? `<div>${esc(r.note)}</div>` : ''}</div>
    <h3 style="margin-top:18px">Récapitulatif par catégorie</h3>
    <table><thead><tr><th>Catégorie › sous-catégorie › sous-sous-catégorie</th><th class="num">Montant</th></tr></thead><tbody>${sumRows.join('')}</tbody></table>
    <h3 style="margin-top:18px">Détail des dépenses (${counted.length})</h3>
    <table><thead><tr><th>Date</th><th>Catégorie</th><th>Fournisseur / détail</th><th class="num">Montant</th></tr></thead><tbody>
      ${counted.map((e) => `<tr><td>${fmtDate(e.date)}</td><td>${esc(fcPath(e.catId))}</td><td>${esc([e.supplier, e.note].filter(Boolean).join(' — '))}</td><td class="num">${money(e.amount)}</td></tr>`).join('')}
    </tbody></table>
    ${rej.length ? `<p style="margin-top:10px"><small>Dépenses refusées (non comptées) : ${rej.map((e) => `${fmtDate(e.date)} ${esc(fcPath(e.catId))} ${money(e.amount)}`).join(' ; ')}</small></p>` : ''}
    <div class="p-totals">
      <div class="grand"><span>Total à rembourser</span><span>${money(repTotal(r))}</span></div>
      ${(r.payments || []).map((p) => `<div><span>Remboursé le ${fmtDate(p.date)}</span><span>−${money(p.amount)}</span></div>`).join('')}
      ${(r.payments || []).length ? `<div class="grand"><span>Reste à rembourser</span><span>${money(repRest(r))}</span></div>` : ''}
    </div>
    <div class="p-sign"><div>Établi par</div><div>Vérifié par le caissier (${esc(r.payer || farmPayer())})</div><div>Payé le …… / …… / ……</div></div>
  </div>`;
}
function farmReportText(r) {
  const { t } = catTotals(repExpenses(r).filter(fCounted));
  const lines = fcKids('').filter((c) => t[c.id]).map((c) => `• ${c.name} : ${moneyTxt(t[c.id])}`);
  return `${farmName()} — Relevé de dépenses ${r.number}\n${r.from || r.to ? `Période : ${r.from ? fmtDate(r.from) : '…'} au ${r.to ? fmtDate(r.to) : '…'}\n` : ''}À l'attention de : ${r.payer || farmPayer()}\n\n${lines.join('\n')}\n\nTotal à rembourser : ${moneyTxt(repTotal(r))}${repPaid(r) ? `\nDéjà remboursé : ${moneyTxt(repPaid(r))}\nReste : ${moneyTxt(repRest(r))}` : ''}`;
}
function farmReportCsvFile(r) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`, n = (v) => String(round2(num(v))).replace('.', ',');
  const rows = [['Date', 'Catégorie', 'Sous-catégorie', 'Sous-sous-catégorie', 'Fournisseur', 'Détail', 'Montant', 'Statut']];
  for (const e of repExpenses(r)) { const ch = fcChain(e.catId).map((c) => c.name); rows.push([fmtDate(e.date), ch[0] || '', ch[1] || '', ch[2] || '', e.supplier, e.note, n(e.amount), e.rejected ? 'Refusée' : 'À rembourser']); }
  rows.push(['', '', '', '', '', 'TOTAL', n(repTotal(r)), '']);
  const csv = '﻿' + rows.map((x) => x.map((v, i) => (i === 6 ? v : q(v))).join(';')).join('\r\n');
  return new File([csv], `releve-${r.number}.csv`, { type: 'text/csv' });
}
async function farmReportShare(r) {
  const text = farmReportText(r), file = farmReportCsvFile(r);
  try {
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ title: `Relevé ${r.number}`, text, files: [file] });
    if (navigator.share) return await navigator.share({ title: `Relevé ${r.number}`, text });
  } catch (err) { if (err?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Résumé copié : collez-le dans WhatsApp ou un e-mail'); } catch { toast('Partage non disponible : utilisez Imprimer / PDF', 'warn'); }
}

/* ------------------------------ Actions ------------------------------ */
const farmBaseEditTx = ACTIONS.editTx, farmBaseDeleteTx = ACTIONS.deleteTx;
ACTIONS.editTx = (d) => {
  const t = byId(db.transactions, d.id);
  if (t?.farmExpId && byId(db.farmExpenses, t.farmExpId)) return farmExpForm(t.farmExpId);
  if (t?.farmReportId && byId(db.farmReports, t.farmReportId)) return go(`#/farm-report/${t.farmReportId}`);
  return farmBaseEditTx(d);
};
ACTIONS.deleteTx = (d) => {
  const t = byId(db.transactions, d.id);
  if (t?.farmExpId && byId(db.farmExpenses, t.farmExpId)) return farmExpDelete(t.farmExpId);
  if (t?.farmReportId && byId(db.farmReports, t.farmReportId)) return ACTIONS.farmPayDel({ id: t.farmReportId, p: t.farmPayId });
  return farmBaseDeleteTx(d);
};

Object.assign(ACTIONS, {
  farmExp: (d) => farmExpForm(d.id),
  farmExpDel: (d) => farmExpDelete(d.id),
  farmCatEdit: (d) => farmCatForm(d.id, d.parent),
  farmCatDel: (d) => {
    const c = fcById(d.id); if (!c) return;
    if (fcKids(c.id).length || db.farmExpenses.some((e) => e.catId === c.id)) return toast('Catégorie utilisée : impossible de la supprimer', 'warn');
    if (!confirm(`Supprimer la catégorie « ${c.name} » ?`)) return;
    db.farmCats = db.farmCats.filter((x) => x.id !== c.id); commit(); toast('Catégorie supprimée');
  },
  farmSettings: () => farmSettingsForm(),
  farmPeriod: (d) => { ui.fperiod = d.p; render(); },
  farmFilterCat: (d) => { ui.fc = d.id || ''; ui.fm = ui.fperiod === 'month' ? today().slice(0, 7) : ''; ui.fs = ''; ui.fq = ''; go('#/farm-exp'); },
  farmReportNew: () => farmReportForm(),
  farmReportAdd: (d) => farmReportForm(d.id),
  farmReportRemove: (d) => { const e = byId(db.farmExpenses, d.id), r = e && fRep(e); if (!e || repLocked(r)) return; e.reportId = ''; e.rejected = false; commit(); toast('Dépense retirée du relevé'); },
  farmReject: (d) => {
    const e = byId(db.farmExpenses, d.id); if (!e) return;
    if (!e.rejected && !confirm(`Le caissier refuse cette dépense (${moneyTxt(e.amount)}) ? Elle ne sera plus comptée dans le relevé.`)) return;
    e.rejected = !e.rejected; commit(); toast(e.rejected ? 'Dépense refusée : retirée du total' : 'Dépense rétablie');
  },
  farmReportStatus: (d) => {
    const r = byId(db.farmReports, d.id); if (!r) return;
    if (d.s === 'draft' && (r.payments || []).length) return;
    r.status = d.s;
    if (d.s === 'sent') r.sentAt = today();
    if (d.s === 'verified') r.verifiedAt = today();
    if (d.s === 'draft') { r.sentAt = ''; r.verifiedAt = ''; }
    commit(); toast({ sent: `Relevé marqué envoyé à ${r.payer || farmPayer()}`, verified: 'Relevé vérifié par le caissier', draft: 'Relevé repassé en brouillon' }[d.s]);
  },
  farmReportDel: (d) => {
    const r = byId(db.farmReports, d.id); if (!r || (r.payments || []).length) return;
    if (!confirm(`Supprimer le relevé ${r.number} ? Ses dépenses ne sont pas supprimées : elles redeviennent « non déclarées ».`)) return;
    for (const e of db.farmExpenses) if (e.reportId === r.id) { e.reportId = ''; e.rejected = false; }
    db.farmReports = db.farmReports.filter((x) => x.id !== r.id); commit(); go('#/farm-reports'); toast('Relevé supprimé');
  },
  farmPay: (d) => farmPayForm(d.id),
  farmPayDel: (d) => {
    const r = byId(db.farmReports, d.id), p = r && (r.payments || []).find((x) => x.id === d.p); if (!p) return;
    if (!confirm(`Supprimer le remboursement de ${moneyTxt(p.amount)} du ${fmtDate(p.date)} ?${p.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
    r.payments = r.payments.filter((x) => x.id !== p.id);
    if (p.txId) db.transactions = db.transactions.filter((t) => t.id !== p.txId);
    commit(); toast('Remboursement supprimé');
  },
  farmReportPrint: (d) => { const r = byId(db.farmReports, d.id); if (!r) return; $('#print').innerHTML = farmReportPrintHtml(r); closeModal(); setTimeout(() => window.print(), 60); },
  farmReportShare: (d) => { const r = byId(db.farmReports, d.id); if (r) farmReportShare(r); },
  farmReportCsv: (d) => { const r = byId(db.farmReports, d.id); if (r) { downloadFile(farmReportCsvFile(r)); toast('Fichier Excel (CSV) téléchargé'); } },
});
