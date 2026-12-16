'use strict';
/* =====================================================================
   ReSale — espace « Outils » : le matériel et l'outillage de l'entreprise.
   - Outils / équipements : bureautique, informatique, service après-vente (clés, visseuses…),
     outillage, mobilier… avec quantité, valeur d'achat, date d'achat, état, emplacement
     et personne à qui l'outil est confié.
   - Valeur du parc : valeur d'achat et valeur actuelle estimée (amortissement linéaire
     sur la durée de vie choisie ; un outil perdu ou hors service ne compte plus).
   - L'achat peut être enregistré dans la trésorerie (catégorie « Matériel & outils »).
   ===================================================================== */

ICONS.wrench = ICONS.tool;

const TOOL_CATS = ['Bureautique', 'Informatique', 'Service après-vente', 'Outillage', 'Mobilier', 'Sécurité', 'Autre'];
// keep : l'outil compte dans la valeur du parc
const TOOL_STATES = {
  new: { label: 'Neuf', cls: 'info', keep: true },
  good: { label: 'Bon état', cls: 'ok', keep: true },
  worn: { label: 'Usé', cls: 'warn', keep: true },
  broken: { label: 'En panne / à réparer', cls: 'bad', keep: true, watch: true },
  lost: { label: 'Perdu / volé', cls: 'bad', watch: true },
  out: { label: 'Hors service / sorti', cls: '' },
};
const toolCats = () => [...new Set([...TOOL_CATS, ...db.tools.map((t) => t.cat).filter(Boolean)])];
const toolBuy = (t) => round2(num(t.qty || 1) * num(t.value));
// Valeur actuelle : linéaire sur t.life années à partir de la date d'achat
function toolNow(t) {
  if (!TOOL_STATES[t.state || 'good']?.keep) return 0;
  const buy = toolBuy(t), life = num(t.life);
  if (!life || !t.buyDate) return buy;
  const years = Math.max(0, dDiff(t.buyDate, today()) / 365.25);
  return round2(buy * Math.max(0, 1 - years / life));
}
const toolState = (t) => TOOL_STATES[t.state || 'good'] || TOOL_STATES.good;
const toolBadge = (t) => `<span class="badge ${toolState(t).cls}">${esc(toolState(t).label)}</span>`;
const toolQty = (t) => num(t.qty ?? 1);
const fmtQty = (n) => (Number.isInteger(num(n)) ? num(n).toLocaleString('fr-FR') : fmtN.format(n));

function toolRows(list) {
  return list.map((t) => `<tr class="clickable" data-action="editTool" data-id="${t.id}">
    ${td('', `${esc(t.name)}${[t.brand, t.serial && `n° ${t.serial}`].filter(Boolean).length ? ` <span class="muted small" style="font-weight:400">· ${esc([t.brand, t.serial && `n° ${t.serial}`].filter(Boolean).join(' · '))}</span>` : ''}`, 'td-main')}
    ${td('Catégorie', esc(t.cat || '—'))}
    ${td('Qté', fmtQty(toolQty(t)), 'num')}
    ${td('État', toolBadge(t))}
    ${td('Confié à / lieu', esc([t.holder, t.location].filter(Boolean).join(' · ') || '—'))}
    ${td("Valeur d'achat", money(toolBuy(t)), 'num')}
    ${td('Valeur actuelle', money(toolNow(t)), 'num')}
    ${td('', btnI('copyTool', 'plus', 'Dupliquer', `data-id="${t.id}"`) + btnI('editTool', 'edit', 'Modifier', `data-id="${t.id}"`), 'td-actions')}</tr>`);
}
const TOOL_COLS = ['Outil', 'Catégorie', 'Qté#', 'État', 'Confié à / lieu', "Valeur d'achat#", 'Valeur actuelle#', ''];
const toolFoot = (rows) => `<tfoot><tr>${td('', `${rows.length} article(s)`, 'td-main')}${td('', '')}${td('Qté', fmtQty(sum(rows, toolQty)), 'num')}${td('', '')}${td('', '')}${td("Valeur d'achat", money(sum(rows, toolBuy)), 'num')}${td('Valeur actuelle', money(sum(rows, toolNow)), 'num')}${td('', '')}</tr></tfoot>`;

function viewTools() {
  const all = db.tools, kept = all.filter((t) => toolState(t).keep), watch = all.filter((t) => toolState(t).watch);
  const cats = toolCats().map((c) => [c, all.filter((t) => (t.cat || 'Autre') === c)]).filter(([, l]) => l.length);
  const holders = [...new Set(all.map((t) => t.holder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')).map((h) => [h, all.filter((t) => t.holder === h && toolState(t).keep)]).filter(([, l]) => l.length);
  const html = `
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Valeur actuelle du parc</div><div class="value">${money(sum(kept, toolNow))}</div><div class="sub">après usure estimée</div></div>
      <div class="card kpi"><div class="label">Valeur d'achat</div><div class="value">${money(sum(kept, toolBuy))}</div><div class="sub">outils en service</div></div>
      <div class="card kpi"><div class="label">Outils</div><div class="value">${fmtQty(sum(kept, toolQty))}</div><div class="sub">${kept.length} article(s) · ${cats.length} catégorie(s)</div></div>
      <div class="card kpi"><div class="label">À surveiller</div><div class="value ${watch.length ? 'neg' : ''}">${watch.length}</div><div class="sub">en panne, perdus ou volés</div></div>
    </div>
    <div class="quick quick-3">
      <button class="btn primary" data-action="editTool">${icon('plus')} Nouvel outil</button>
      <a class="btn" href="#/tools-list">${icon('tool')} Tous les outils</a>
      <button class="btn" data-action="toolsExport">${icon('download')} Inventaire Excel</button>
    </div>
    ${all.length ? '' : empty('tool', 'Aucun outil pour le moment. Ajoutez votre matériel de bureau, d\'informatique, de service après-vente (clés, visseuses…)…', `<button class="btn primary" data-action="editTool">${icon('plus')} Ajouter un outil</button>`)}
    ${cats.length ? `<div class="card section"><div class="section-head"><h3>Par catégorie</h3><a class="small" href="#/tools-list">Tous les outils →</a></div>
      ${table(['Catégorie', 'Articles#', 'Qté#', "Valeur d'achat#", 'Valeur actuelle#'], cats.map(([c, l]) => { const k = l.filter((t) => toolState(t).keep); return `<tr class="clickable" data-action="toolsCat" data-cat="${esc(c)}">
        ${td('', esc(c), 'td-main')}${td('Articles', l.length, 'num')}${td('Qté', fmtQty(sum(k, toolQty)), 'num')}${td("Valeur d'achat", money(sum(k, toolBuy)), 'num')}${td('Valeur actuelle', money(sum(k, toolNow)), 'num')}</tr>`; }),
        `<tfoot><tr>${td('', 'Total', 'td-main')}${td('Articles', all.length, 'num')}${td('Qté', fmtQty(sum(kept, toolQty)), 'num')}${td("Valeur d'achat", money(sum(kept, toolBuy)), 'num')}${td('Valeur actuelle', money(sum(kept, toolNow)), 'num')}</tr></tfoot>`)}</div>` : ''}
    ${watch.length ? `<div class="card section"><h3>À surveiller</h3>${table(TOOL_COLS, toolRows(watch))}</div>` : ''}
    ${holders.length ? `<div class="card section"><h3>Outils confiés</h3>
      ${table(['Personne', 'Outils', "Valeur d'achat#"], holders.map(([h, l]) => `<tr class="clickable" data-action="toolsHolder" data-h="${esc(h)}">${td('', esc(h), 'td-main')}${td('Outils', esc(l.map((t) => (toolQty(t) > 1 ? `${t.name} ×${toolQty(t)}` : t.name)).join(', ')))}${td("Valeur d'achat", money(sum(l, toolBuy)), 'num')}</tr>`))}</div>` : ''}`;
  return { title: 'Outils', html, actions: `<button class="btn primary" data-action="editTool">${icon('plus')}<span class="lbl">Outil</span></button>` };
}

function viewToolsList() {
  ui.tlq ??= ''; ui.tlc ??= ''; ui.tls ??= ''; ui.tlh ??= '';
  const holders = [...new Set(db.tools.map((t) => t.holder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Nom, marque, n° de série, lieu…" data-filter="tlq" value="${esc(ui.tlq)}">
      <select data-filter="tlc">${opts([['', 'Toutes catégories'], ...toolCats().map((c) => [c, c])], ui.tlc)}</select>
      <select data-filter="tls">${opts([['', 'Tous les états'], ['keep', 'En service'], ...Object.entries(TOOL_STATES).map(([k, v]) => [k, v.label])], ui.tls)}</select>
      ${holders.length ? `<select data-filter="tlh">${opts([['', 'Toutes les personnes'], ...holders.map((h) => [h, h])], ui.tlh)}</select>` : ''}
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.tlq);
    const rows = db.tools.filter((t) => (!ui.tlc || (t.cat || 'Autre') === ui.tlc) && (!ui.tls || (ui.tls === 'keep' ? toolState(t).keep : (t.state || 'good') === ui.tls)) && (!ui.tlh || t.holder === ui.tlh)
      && (!q || norm(`${t.name} ${t.brand} ${t.serial} ${t.location} ${t.holder} ${t.note} ${t.cat}`).includes(q))).sort((a, b) => (a.cat || '').localeCompare(b.cat || '', 'fr') || byName(a, b));
    if (!db.tools.length) return empty('tool', 'Aucun outil pour le moment.', `<button class="btn primary" data-action="editTool">${icon('plus')} Ajouter un outil</button>`);
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    return table(TOOL_COLS, toolRows(rows), toolFoot(rows));
  };
  return { title: 'Outils & matériel', html, list, actions: `<button class="btn primary" data-action="editTool">${icon('plus')}<span class="lbl">Outil</span></button>` };
}
Object.assign(ROUTES, { tools: viewTools, 'tools-list': viewToolsList });

function toolForm(id, copyOf) {
  const t = id ? byId(db.tools, id) : null, src = copyOf ? byId(db.tools, copyOf) : null;
  const tx = t?.txId ? byId(db.transactions, t.txId) : null;
  const d = t || (src ? { ...src, serial: '', note: '', txId: '' } : { name: '', cat: ui.tlc || '', brand: '', serial: '', qty: 1, value: '', buyDate: today(), life: '', state: 'new', location: '', holder: '', note: '' });
  openModal({
    title: t ? "Modifier l'outil" : src ? 'Dupliquer un outil' : 'Nouvel outil',
    body: `<div class="form-grid">
      ${field('Nom de l\'outil *', inp('name', d.name, 'required autocomplete="off" placeholder="ex. Visseuse Bosch, Imprimante, Jeu de clés…"'), 'full')}
      ${field('Catégorie', inp('cat', d.cat, 'list="tlCats" autocomplete="off" placeholder="ex. Bureautique, Service après-vente…"'))}
      ${field('Marque / modèle', inp('brand', d.brand))}
      ${field('N° de série / référence', inp('serial', d.serial))}
      ${field('Quantité', numInp('qty', d.qty ?? 1, 'min="0"'))}
      ${field('Valeur unitaire (achat)', numInp('value', d.value, 'min="0"'))}
      ${field("Date d'achat", inp('buyDate', d.buyDate, 'type="date"'))}
      ${field('Durée de vie (années)', numInp('life', d.life, 'min="0" placeholder="vide = pas d\'usure"'))}
      ${field('État', sel('state', Object.entries(TOOL_STATES).map(([k, v]) => [k, v.label]), d.state || 'good'))}
      ${field('Confié à', inp('holder', d.holder, 'list="tlHolders" autocomplete="off" placeholder="employé, technicien…"'))}
      ${field('Emplacement', inp('location', d.location, 'list="tlLocs" autocomplete="off" placeholder="ex. Bureau, Atelier, Camion 1…"'))}
      ${cashBlock(tx, !!tx)}
      ${field('Note', inp('note', d.note), 'full')}
    </div>${datalist('tlCats', toolCats())}${datalist('tlHolders', [...db.employees.filter((e) => e.active !== false).map((e) => e.name), ...db.tools.map((x) => x.holder)])}${datalist('tlLocs', [...db.tools.map((x) => x.location), ...(typeof db.vehicles !== 'undefined' ? db.vehicles.map((v) => v.name) : [])])}
    <p class="hint" id="tlHint"></p>`,
    footExtra: t ? `<button type="button" class="btn danger" data-action="deleteTool" data-id="${t.id}">${icon('trash')} Supprimer</button>` : '',
    onMount(form) {
      const E = form.elements;
      const upd = () => {
        const x = { qty: E.qty.value, value: E.value.value, buyDate: E.buyDate.value, life: E.life.value, state: E.state.value };
        $('#tlHint', form).innerHTML = `Valeur d'achat : <b>${money(toolBuy(x))}</b> · valeur actuelle estimée : <b>${money(toolNow(x))}</b>${toolState(x).keep ? '' : ' (ne compte plus dans le parc)'}`;
      };
      form.addEventListener('input', upd); form.addEventListener('change', upd);
      bindCash(form); upd();
    },
    onSubmit(f) {
      const name = f.name.trim();
      if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const rec = { name, cat: f.cat.trim(), brand: f.brand.trim(), serial: f.serial.trim(), qty: f.qty === '' ? 1 : num(f.qty), value: round2(num(f.value)), buyDate: f.buyDate, life: num(f.life) || '', state: f.state, holder: f.holder.trim(), location: f.location.trim(), note: f.note };
      if (rec.serial && db.tools.some((x) => x.id !== id && x.serial && norm(x.serial) === norm(rec.serial) && norm(x.name) === norm(name)) && !confirm(`Un outil « ${name} » avec le n° ${rec.serial} existe déjà. Enregistrer quand même ?`)) return false;
      let r = t;
      if (r) Object.assign(r, rec); else { r = { id: uid(), createdAt: Date.now(), txId: '', ...rec }; db.tools.push(r); }
      toolSync(r, !!f.inTreasury, f.walletId);
      commit(); toast(`Outil enregistré${r.txId ? ' (achat dans la trésorerie)' : ''}`);
    },
  });
}
function toolSync(r, on, walletId) {
  spaceSyncTx(r, { on, walletId, amount: toolBuy(r), date: r.buyDate || today(), note: `Achat outil — ${r.name}${toolQty(r) !== 1 ? ` ×${toolQty(r)}` : ''}${r.brand ? ` (${r.brand})` : ''}`, cat: spaceExpCat('ec-outils', 'Matériel & outils', '', ''), link: { toolId: r.id } });
}
function deleteTool(id) {
  const t = byId(db.tools, id); if (!t) return;
  if (!confirm(`Supprimer « ${t.name} » de l'inventaire ?${t.txId ? '\nLe mouvement de trésorerie (achat) lié sera aussi supprimé.' : '\nAstuce : pour un outil perdu ou sorti, changez plutôt son état.'}`)) return;
  db.tools = db.tools.filter((x) => x.id !== id);
  if (t.txId) db.transactions = db.transactions.filter((x) => x.id !== t.txId);
  closeModal(); commit(); toast('Outil supprimé');
}
{
  const baseEdit = ACTIONS.editTx, baseDel = ACTIONS.deleteTx;
  const owner = (d) => { const t = byId(db.transactions, d.id); return t?.toolId && byId(db.tools, t.toolId) ? t.toolId : null; };
  ACTIONS.editTx = (d) => { const o = owner(d); return o ? toolForm(o) : baseEdit(d); };
  ACTIONS.deleteTx = (d) => { const o = owner(d); return o ? deleteTool(o) : baseDel(d); };
}
Object.assign(ACTIONS, {
  editTool: (d) => toolForm(d.id),
  copyTool: (d) => toolForm(null, d.id),
  deleteTool: (d) => deleteTool(d.id),
  toolsCat: (d) => { ui.tlc = d.cat; ui.tls = ''; ui.tlh = ''; go('#/tools-list'); },
  toolsHolder: (d) => { ui.tlh = d.h; ui.tlc = ''; ui.tls = 'keep'; go('#/tools-list'); },
});

SECTIONS.tools = {
  name: 'Outils', sub: "Matériel de l'entreprise : bureautique, service après-vente (clés, visseuses…), valeur du parc", icon: 'tool', home: 'tools',
  nav: [['tools', 'Tableau de bord', 'home'], ['tools-list', 'Outils & matériel', 'tool'], ['settings', 'Paramètres', 'settings']],
  bottom: [['tools', 'Accueil', 'home'], ['tools-list', 'Outils', 'tool']],
  stat: () => { const k = db.tools.filter((t) => toolState(t).keep); return `${fmtQty(sum(k, toolQty))} outil(s) · valeur ${moneyTxt(sum(k, toolNow))}`; },
};
SECTION_KEYS.push('tools');

/* ------------------------------ Excel : import / export ------------------------------ */
function toolStateOf(v) {
  const k = norm(cellStr(v)).trim();
  if (!k) return '';
  for (const [s, S] of Object.entries(TOOL_STATES)) if (norm(S.label) === k) return s;
  const SYN = { new: ['neuf', 'nouveau', 'new'], good: ['bon', 'bon etat', 'ok', 'bien', 'fonctionne'], worn: ['use', 'usee', 'usage', 'vieux', 'moyen'], broken: ['panne', 'en panne', 'casse', 'a reparer', 'defectueux', 'hs'], lost: ['perdu', 'vole', 'volee', 'disparu'], out: ['hors service', 'sorti', 'reforme', 'jete', 'vendu'] };
  for (const [s, syn] of Object.entries(SYN)) if (syn.includes(k)) return s;
  for (const [s, syn] of Object.entries(SYN)) if (syn.some((x) => x.length > 3 && k.includes(x))) return s;
  return null;
}
const TOOLS_IO = {
  key: 'outils', title: 'Importer des outils', see: '#/tools-list',
  intro: "Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par outil : nom, catégorie, quantité, valeur, date d'achat, état, personne, emplacement… Les colonnes sont reconnues automatiquement.",
  template: [['Outil', 'Catégorie', 'Marque', 'N° de série', 'Quantité', 'Valeur unitaire', "Date d'achat", 'Durée de vie', 'État', 'Confié à', 'Emplacement'],
    ['Visseuse sans fil', 'Service après-vente', 'Bosch GSR 12V', 'SN-55821', '2', '14500', '15/03/2026', '4', 'Bon état', 'Karim', 'Atelier'],
    ['Jeu de clés plates', 'Service après-vente', 'Facom', '', '3', '6200', '15/03/2026', '', 'Bon état', '', 'Camion 1'],
    ['Imprimante laser', 'Bureautique', 'HP M110', '', '1', '32000', '02/01/2026', '5', 'Neuf', '', 'Bureau']],
  fields: () => [
    { k: 'name', label: 'Outil', req: true, syn: ['outil', 'nom', 'designation', 'article', 'materiel', 'equipement', 'libelle', 'produit'] },
    { k: 'cat', label: 'Catégorie', syn: ['categorie', 'famille', 'type', 'rubrique', 'service'] },
    { k: 'brand', label: 'Marque / modèle', syn: ['marque', 'modele', 'marque modele'] },
    { k: 'serial', label: 'N° de série', syn: ['n de serie', 'serie', 'numero de serie', 'reference', 'ref', 'sn'] },
    { k: 'qty', label: 'Quantité', syn: ['quantite', 'qte', 'qt', 'nombre', 'nb'] },
    { k: 'value', label: 'Valeur unitaire', syn: ['valeur unitaire', 'valeur', 'prix', 'prix unitaire', 'prix d achat', 'cout', 'montant'] },
    { k: 'date', label: "Date d'achat", syn: ['date d achat', 'date', 'achete le', 'acquisition'] },
    { k: 'life', label: 'Durée de vie (années)', syn: ['duree de vie', 'duree', 'amortissement', 'annees'] },
    { k: 'state', label: 'État', syn: ['etat', 'statut', 'condition'] },
    { k: 'holder', label: 'Confié à', syn: ['confie a', 'attribue a', 'responsable', 'utilisateur', 'employe', 'technicien'] },
    { k: 'location', label: 'Emplacement', syn: ['emplacement', 'lieu', 'localisation', 'magasin', 'depot', 'bureau'] },
  ],
  optionsHtml: () => `${field('Catégorie (si pas de colonne)', inp('defCat', '', 'list="tlCatsIo" placeholder="ex. Outillage"'))}${datalist('tlCatsIo', toolCats())}
    ${field('Achats dans la trésorerie', sel('wallet', [['', 'Non (inventaire seulement)'], ...walletOpts()], ''))}`,
  readOpts: (E) => ({ defCat: E.defCat.value.trim(), wallet: E.wallet.value }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [];
    const key = (x) => [norm(x.name), norm(x.serial || ''), norm(x.cat || '')].join('|');
    const existing = new Set(db.tools.map(key));
    table.rows.forEach((r, i) => {
      const line = i + 2, name = cellStr(get(r, 'name'));
      if (!name) { if (r.some((c) => String(c).trim())) errors.push({ line, msg: 'nom manquant' }); return; }
      const qv = m.qty == null || cellStr(get(r, 'qty')) === '' ? 1 : parseNumber(get(r, 'qty'));
      if (!Number.isFinite(qv) || qv < 0) { errors.push({ line, msg: `quantité invalide « ${cellStr(get(r, 'qty'))} »` }); return; }
      const vv = cellStr(get(r, 'value')) === '' ? 0 : parseNumber(get(r, 'value'));
      if (!Number.isFinite(vv) || vv < 0) { errors.push({ line, msg: `valeur invalide « ${cellStr(get(r, 'value'))} »` }); return; }
      let date = parseDateCell(get(r, 'date'));
      if (date === null) { warnings.push({ line, msg: `date illisible « ${cellStr(get(r, 'date'))} » : ${fmtDate(o.defaultDate)}` }); date = ''; }
      let state = toolStateOf(get(r, 'state'));
      if (state === null) { warnings.push({ line, msg: `état « ${cellStr(get(r, 'state'))} » inconnu : Bon état` }); state = ''; }
      const x = { line, name, cat: cellStr(get(r, 'cat')) || o.defCat, brand: cellStr(get(r, 'brand')), serial: cellStr(get(r, 'serial')), qty: qv, value: round2(vv), date: date || o.defaultDate || today(),
        life: num(parseNumber(get(r, 'life'))) || '', state: state || 'good', holder: cellStr(get(r, 'holder')), location: cellStr(get(r, 'location')) };
      x.amount = round2(x.qty * x.value);
      if (o.skipDup && existing.has(key(x))) { warnings.push({ line, msg: `« ${name} » déjà dans l'inventaire : ignoré` }); return; }
      existing.add(key(x));
      items.push(x);
    });
    return { items, errors, warnings };
  },
  apply(plan) {
    const b = { tools: [] };
    for (const x of plan.items) {
      const t = { id: uid(), createdAt: Date.now(), txId: '', name: x.name, cat: x.cat, brand: x.brand, serial: x.serial, qty: x.qty, value: x.value, buyDate: x.date, life: x.life, state: x.state, holder: x.holder, location: x.location, note: '', imported: true };
      db.tools.push(t);
      if (plan.wallet) toolSync(t, true, plan.wallet);
      b.tools.push(t.id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.tools), tx = new Set(db.tools.filter((t) => ids.has(t.id) && t.txId).map((t) => t.txId));
    db.tools = db.tools.filter((t) => !ids.has(t.id));
    db.transactions = db.transactions.filter((t) => !tx.has(t.id));
  },
  cols: ['Outil', 'Catégorie', 'Qté#', 'État', 'Valeur#'],
  row: (x) => [`${esc(x.name)}${x.brand ? ` <span class="muted small">${esc(x.brand)}</span>` : ''}`, esc(x.cat || '—'), fmtQty(x.qty), esc(TOOL_STATES[x.state].label), money(x.amount)],
};
// Le portefeuille choisi dans les options doit suivre le plan jusqu'à apply()
{
  const basePlan = TOOLS_IO.plan;
  TOOLS_IO.plan = (table, m, o) => ({ ...basePlan(table, m, o), wallet: o.wallet });
}

function toolsExportForm() {
  const sheets = () => {
    const all = db.tools.slice().sort((a, b) => (a.cat || '').localeCompare(b.cat || '', 'fr') || byName(a, b)), kept = all.filter((t) => toolState(t).keep);
    const cats = toolCats().map((c) => [c, all.filter((t) => (t.cat || 'Autre') === c)]).filter(([, l]) => l.length);
    const holders = [...new Set(all.map((t) => t.holder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    return [
      { name: 'Outils', cols: [{ h: 'Outil', t: 's' }, { h: 'Catégorie', t: 's' }, { h: 'Marque', t: 's' }, { h: 'N° de série', t: 's' }, { h: 'Quantité', t: 'n' }, { h: 'Valeur unitaire', t: 'n' }, { h: "Valeur d'achat", t: 'n' }, { h: 'Valeur actuelle', t: 'n' }, { h: "Date d'achat", t: 'd' }, { h: 'Durée de vie', t: 'n' }, { h: 'État', t: 's' }, { h: 'Confié à', t: 's' }, { h: 'Emplacement', t: 's' }, { h: 'Note', t: 's' }],
        rows: all.map((t) => [t.name, t.cat || '', t.brand || '', t.serial || '', toolQty(t), num(t.value), toolBuy(t), toolNow(t), t.buyDate || '', t.life ? num(t.life) : '', toolState(t).label, t.holder || '', t.location || '', t.note || '']),
        foot: [`${all.length} article(s)`, '', '', '', sum(kept, toolQty), '', round2(sum(kept, toolBuy)), round2(sum(kept, toolNow)), '', '', '', '', '', ''] },
      { name: 'Par catégorie', cols: [{ h: 'Catégorie', t: 's' }, { h: 'Articles', t: 'n' }, { h: 'Quantité', t: 'n' }, { h: "Valeur d'achat", t: 'n' }, { h: 'Valeur actuelle', t: 'n' }],
        rows: cats.map(([c, l]) => { const k = l.filter((t) => toolState(t).keep); return [c, l.length, sum(k, toolQty), round2(sum(k, toolBuy)), round2(sum(k, toolNow))]; }),
        foot: ['Total', all.length, sum(kept, toolQty), round2(sum(kept, toolBuy)), round2(sum(kept, toolNow))] },
      { name: 'Par personne', cols: [{ h: 'Personne', t: 's' }, { h: 'Outil', t: 's' }, { h: 'Quantité', t: 'n' }, { h: "Valeur d'achat", t: 'n' }],
        rows: holders.flatMap((h) => all.filter((t) => t.holder === h).map((t) => [h, t.name, toolQty(t), toolBuy(t)])) },
    ];
  };
  exportXlsx(`outils ${today()}`, sheets());
}

IO_CFG.outils = TOOLS_IO;
for (const r of ['tools', 'tools-list']) ioWrapRoute(r, 'toolsImport', 'toolsExport');
Object.assign(ACTIONS, {
  toolsImport: () => ioWizard(TOOLS_IO),
  toolsExport: () => toolsExportForm(),
});
if (typeof current !== 'undefined' && current) render();
