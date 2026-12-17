'use strict';
/* =====================================================================
   ReSale — espace « Stock » : scooters suivis au numéro de série.
   - Dépôts (magasins, entrepôts) et modèles (marque, modèle, prix d'achat / de vente).
   - Scooters : un enregistrement par n° de série, avec son dépôt, son propriétaire
     (l'entreprise, un associé, un dépôt-vente…), sa couleur et son prix d'achat.
   - Transferts entre dépôts (historique gardé), ventes aux clients (clients de ReSale)
     et paiements : chaque paiement est un encaissement dans la trésorerie.
   Clé de l'espace : « scoot » (la route « stock » appartient déjà à ReSale).
   ===================================================================== */

ICONS.scooter = 'M5 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM19 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM7.5 16.5h8l3-8h-3M13 4h3l2.5 4.5M5 14l2.5-4H13';

const SC_OWNER = () => db.settings.company || 'Entreprise';
const scModel = (u) => byId(db.scModels, u?.modelId);
const scModelName = (m) => (m ? [m.brand, m.name].filter(Boolean).join(' ') : '(modèle supprimé)');
const scUnitModelName = (u) => scModelName(scModel(u));
const scDepotName = (id) => byId(db.depots, id)?.name || '—';
const scClientName = (id) => byId(db.clients, id)?.name || 'Client comptoir';
const scSale = (u) => (u?.saleId ? byId(db.scSales, u.saleId) : null);
const scInStock = (u) => !scSale(u);
const scOwner = (u) => u.owner || SC_OWNER();
const scSerialKey = (s) => norm(s).replace(/[\s\-_.\/]/g, '');
const scBySerial = (s) => { const k = scSerialKey(s); return k ? db.scUnits.find((u) => scSerialKey(u.serial) === k) : null; };
const scSplitSerials = (txt) => String(txt || '').split(/[\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
const scOwners = () => [...new Set([SC_OWNER(), ...db.scUnits.map((u) => u.owner).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'fr'));

// Ventes
const scSaleTotal = (s) => Math.max(0, round2(sum(s.lines, (l) => num(l.price)) - num(s.discount)));
const scSaleTxs = (s) => db.transactions.filter((t) => t.scSaleId === s.id);
const scSalePaid = (s) => round2(sum(scSaleTxs(s), (t) => num(t.amount)));
const scSaleRest = (s) => round2(scSaleTotal(s) - scSalePaid(s));
function scSaleStatus(s) {
  const t = scSaleTotal(s), p = scSalePaid(s);
  if (p >= t - EPS) return ['Payé', 'ok', 'paid'];
  if (p > EPS) return ['Partiel', 'warn', 'partial'];
  return ['Non payé', 'bad', 'unpaid'];
}
const scSaleBadge = (s) => { const [l, c] = scSaleStatus(s); return `<span class="badge ${c}">${l}</span>`; };
function scNextNumber() {
  db.seq.scoot = (db.seq.scoot || 0) + 1;
  return `SC-${new Date().getFullYear()}-${String(db.seq.scoot).padStart(4, '0')}`;
}
const scStatusBadge = (u) => { const s = scSale(u); return s ? `<span class="badge info">Vendu</span> <span class="small">${esc(scClientName(s.clientId))}</span>` : '<span class="badge ok">En stock</span>'; };

/* ------------------------------ Tableau de bord ------------------------------ */
function viewScoot() {
  const inStock = db.scUnits.filter(scInStock), m = today().slice(0, 7);
  const salesM = db.scSales.filter((s) => s.date.startsWith(m));
  const due = sum(db.scSales, (s) => Math.max(0, scSaleRest(s)));
  const depots = [...db.depots].sort(byName);
  const models = [...db.scModels].sort((a, b) => scModelName(a).localeCompare(scModelName(b), 'fr')).filter((x) => inStock.some((u) => u.modelId === x.id));
  const cell = (mid, did) => inStock.filter((u) => u.modelId === mid && u.depotId === did).length;
  const link = (n, mid, did) => (n ? `<a href="#" data-action="scFilter" data-m="${mid || ''}" data-d="${did || ''}"><b>${n}</b></a>` : '<span class="muted">·</span>');
  const matrix = models.length && depots.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Modèle</th>${depots.map((d) => `<th class="num">${esc(d.name)}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
      ${models.map((x) => `<tr>${td('', esc(scModelName(x)), 'td-main')}${depots.map((d) => td(d.name, link(cell(x.id, d.id), x.id, d.id), 'num')).join('')}${td('Total', link(inStock.filter((u) => u.modelId === x.id).length, x.id, ''), 'num')}</tr>`).join('')}
    </tbody><tfoot><tr>${td('', 'Total', 'td-main')}${depots.map((d) => td(d.name, link(inStock.filter((u) => u.depotId === d.id).length, '', d.id), 'num')).join('')}${td('Total', `<b>${inStock.length}</b>`, 'num')}</tr></tfoot></table></div>` : '<p class="muted small">Aucun scooter en stock.</p>';
  const recentSales = [...db.scSales].sort(sortDesc).slice(0, 6), recentMoves = [...db.scMoves].sort(sortDesc).slice(0, 6);
  const kpi = (label, value, sub = '', cls = '') => `<div class="card kpi ${cls}"><div class="label">${label}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const html = `
    <div class="quick">
      <button class="btn primary" data-action="scAddUnits">${icon('plus')} Entrée en stock</button>
      <button class="btn" data-action="scTransfer">${icon('swap')} Transfert</button>
      <button class="btn ok" data-action="scNewSale">${icon('cart')} Nouvelle vente</button>
      <button class="btn" data-action="scClientPay">${icon('pay')} Encaisser</button>
    </div>
    ${!db.depots.length ? `<div class="card section"><h3>Pour commencer</h3><p class="muted">Créez vos dépôts, puis faites entrer vos scooters en stock avec leurs numéros de série (ou importez-les depuis Excel).</p><div class="actions-row"><button class="btn primary" data-action="scDepot">${icon('house')} Nouveau dépôt</button></div></div>` : ''}
    <div class="grid kpis">
      ${kpi('Scooters en stock', String(inStock.length), `${depots.length} dépôt(s)`, 'accent')}
      ${kpi('Valeur du stock', money(sum(inStock, (u) => num(u.buyPrice))), "au prix d'achat")}
      ${kpi('Ventes du mois', money(sum(salesM, scSaleTotal)), `${sum(salesM, (s) => s.lines.length)} scooter(s) vendu(s)`)}
      ${kpi('Reste à encaisser', `<a href="#/scoot-clients" class="${due > EPS ? 'neg' : ''}">${money(due)}</a>`, `${db.scSales.filter((s) => scSaleRest(s) > EPS).length} vente(s) non soldée(s)`)}
    </div>
    <div class="card section"><div class="section-head"><h3>Disponibles par modèle et par dépôt</h3><a href="#/scoot-units" class="small">Tous les scooters →</a></div>${matrix}</div>
    <div class="grid-2">
      <div class="card"><div class="section-head"><h3>Dernières ventes</h3><a href="#/scoot-sales" class="small">Tout voir →</a></div>
        ${recentSales.length ? `<div class="list">${recentSales.map((s) => `<div class="list-item" data-action="scViewSale" data-id="${s.id}" style="cursor:pointer"><span class="grow"><b>${esc(s.number)}</b> · ${esc(scClientName(s.clientId))}<br><span class="muted small">${fmtDate(s.date)} · ${s.lines.length} scooter(s)</span></span>${scSaleBadge(s)}<span class="num">${money(scSaleTotal(s))}</span></div>`).join('')}</div>` : '<p class="muted small">Aucune vente.</p>'}</div>
      <div class="card"><div class="section-head"><h3>Derniers transferts</h3><a href="#/scoot-moves" class="small">Tout voir →</a></div>
        ${recentMoves.length ? `<div class="list">${recentMoves.map((x) => `<div class="list-item"><span class="grow">${esc(scDepotName(x.fromId))} → ${esc(scDepotName(x.toId))}<br><span class="muted small">${fmtDate(x.date)}</span></span><span class="badge">${x.unitIds.length} scooter(s)</span></div>`).join('')}</div>` : '<p class="muted small">Aucun transfert.</p>'}</div>
    </div>`;
  return { title: 'Stock', html };
}

/* -------------------------------- Scooters -------------------------------- */
function viewScootUnits() {
  ui.scq ??= ''; ui.scd ??= ''; ui.scm ??= ''; ui.scs ??= 'stock'; ui.sco ??= '';
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="N° de série, modèle, propriétaire, client…" data-filter="scq" value="${esc(ui.scq)}">
      <select data-filter="scd">${opts([['', 'Tous les dépôts'], ...[...db.depots].sort(byName).map((d) => [d.id, d.name])], ui.scd)}</select>
      <select data-filter="scm">${opts([['', 'Tous les modèles'], ...db.scModels.map((x) => [x.id, scModelName(x)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'))], ui.scm)}</select>
      <select data-filter="scs">${opts([['stock', 'En stock'], ['sold', 'Vendus'], ['', 'Tous']], ui.scs)}</select>
      <select data-filter="sco">${opts([['', 'Tous les propriétaires'], ...scOwners().map((o) => [o, o])], ui.sco)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    if (!db.scUnits.length) return empty('scooter', 'Aucun scooter enregistré.', `<button class="btn primary" data-action="scAddUnits">${icon('plus')} Entrée en stock</button>`);
    const q = norm(ui.scq);
    const rows = db.scUnits.filter((u) => {
      if (ui.scd && u.depotId !== ui.scd) return false;
      if (ui.scm && u.modelId !== ui.scm) return false;
      if (ui.scs === 'stock' && !scInStock(u)) return false;
      if (ui.scs === 'sold' && scInStock(u)) return false;
      if (ui.sco && scOwner(u) !== ui.sco) return false;
      if (q && !norm(`${u.serial} ${scUnitModelName(u)} ${scOwner(u)} ${u.color || ''} ${scDepotName(u.depotId)} ${scSale(u) ? scClientName(scSale(u).clientId) : ''}`).includes(q)) return false;
      return true;
    }).sort((a, b) => scUnitModelName(a).localeCompare(scUnitModelName(b), 'fr') || String(a.serial).localeCompare(String(b.serial), 'fr', { numeric: true }));
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const stockRows = rows.filter(scInStock);
    return `<div class="chips"><div class="chip">Scooters<b>${rows.length}</b></div><div class="chip">En stock<b>${stockRows.length}</b></div><div class="chip">Valeur (achat)<b>${money(sum(stockRows, (u) => num(u.buyPrice)))}</b></div>
      ${stockRows.length && ui.scd ? `<button class="btn" data-action="scTransfer" data-from="${ui.scd}">${icon('swap')} Transférer depuis ce dépôt</button>` : ''}</div>`
      + table(['N° de série', 'Modèle', 'Dépôt', 'Propriétaire', 'Statut', "Prix d'achat#", ''], rows.map((u) => `<tr class="clickable" data-action="go" data-href="#/scoot-unit/${u.id}">
        ${td('', `<b>${esc(u.serial)}</b>${u.color ? ` <span class="muted small" style="font-weight:400">· ${esc(u.color)}</span>` : ''}`, 'td-main')}
        ${td('Modèle', esc(scUnitModelName(u)))}${td('Dépôt', esc(scDepotName(u.depotId)))}${td('Propriétaire', esc(scOwner(u)))}
        ${td('Statut', scStatusBadge(u))}${td("Prix d'achat", u.buyPrice ? money(u.buyPrice) : '—', 'num')}
        ${td('', (scInStock(u) ? btnI('scSellUnit', 'cart', 'Vendre', `data-id="${u.id}"`) + btnI('scTransfer', 'swap', 'Transférer', `data-unit="${u.id}"`) : '') + btnI('scEditUnit', 'edit', 'Modifier', `data-id="${u.id}"`), 'td-actions')}</tr>`));
  };
  return { title: 'Scooters', html, list, actions: `<button class="btn" data-action="scTransfer">${icon('swap')}<span class="lbl">Transfert</span></button><button class="btn primary" data-action="scAddUnits">${icon('plus')}<span class="lbl">Entrée en stock</span></button>` };
}

// Fiche d'un scooter : détails et historique
function viewScootUnit(id) {
  const u = byId(db.scUnits, id);
  if (!u) return { title: 'Scooter', html: empty('scooter', 'Scooter introuvable.', `<a class="btn" href="#/scoot-units">${icon('back')} Scooters</a>`) };
  const s = scSale(u);
  const ev = [{ date: u.inDate || '', ic: 'in', txt: `Entrée en stock — ${esc(scDepotName(u.firstDepotId || u.depotId))}${u.buyPrice ? ` · ${money(u.buyPrice)}` : ''}` }];
  for (const x of db.scMoves.filter((x) => x.unitIds.includes(u.id))) ev.push({ date: x.date, ic: 'swap', txt: `Transfert ${esc(scDepotName(x.fromId))} → ${esc(scDepotName(x.toId))}${x.note ? ` <span class="muted">— ${esc(x.note)}</span>` : ''}` });
  if (s) {
    const l = s.lines.find((x) => x.unitId === u.id);
    ev.push({ date: s.date, ic: 'cart', txt: `Vendu à <b>${esc(scClientName(s.clientId))}</b> — <a href="#" data-action="scViewSale" data-id="${s.id}">${esc(s.number)}</a> · ${money(l?.price || 0)} ${scSaleBadge(s)}` });
  }
  ev.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const html = `
    <div class="card section">
      <div class="doc-head">
        <div><span>N° de série</span><b>${esc(u.serial)}</b></div>
        <div><span>Modèle</span>${esc(scUnitModelName(u))}${u.color ? ` · ${esc(u.color)}` : ''}</div>
        <div><span>Dépôt</span>${esc(scDepotName(u.depotId))}</div>
        <div><span>Propriétaire</span>${esc(scOwner(u))}</div>
        <div><span>Statut</span>${scStatusBadge(u)}</div>
        <div><span>Prix d'achat</span>${u.buyPrice ? money(u.buyPrice) : '—'}</div>
      </div>
      ${u.note ? `<p class="small">${esc(u.note)}</p>` : ''}
      <div class="actions-row">${scInStock(u) ? `<button class="btn ok" data-action="scSellUnit" data-id="${u.id}">${icon('cart')} Vendre</button><button class="btn" data-action="scTransfer" data-unit="${u.id}">${icon('swap')} Transférer</button>` : ''}<button class="btn" data-action="scEditUnit" data-id="${u.id}">${icon('edit')} Modifier</button></div>
    </div>
    <div class="card section"><h3>Historique</h3><div class="list">${ev.map((e) => `<div class="list-item"><span>${icon(e.ic)}</span><span class="grow">${e.txt}</span><span class="muted small">${fmtDate(e.date)}</span></div>`).join('')}</div></div>`;
  return { title: `Scooter ${u.serial}`, html, actions: `<a class="btn" href="#/scoot-units">${icon('back')}<span class="lbl">Scooters</span></a>` };
}

// Listes déroulantes avec création : modèles et dépôts
function scRegisterCombos() {
  registerCombo('scModel', {
    items: () => db.scModels.map((x) => ({ value: x.id, label: scModelName(x), sub: [x.sellPrice ? `vente ${moneyTxt(x.sellPrice)}` : ''].filter(Boolean).join('') })).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    create: (text) => { const x = { id: uid(), createdAt: Date.now(), brand: '', name: text.trim(), buyPrice: 0, sellPrice: 0 }; db.scModels.push(x); return { value: x.id, label: scModelName(x) }; },
  });
  registerCombo('scDepot', {
    items: () => [...db.depots].sort(byName).map((d) => ({ value: d.id, label: d.name, sub: `${db.scUnits.filter((u) => u.depotId === d.id && scInStock(u)).length} en stock` })),
    create: (text) => { const d = { id: uid(), createdAt: Date.now(), name: text.trim(), address: '', manager: '', note: '' }; db.depots.push(d); return { value: d.id, label: d.name }; },
  });
}

// Entrée en stock : plusieurs numéros de série d'un coup
function scAddUnitsForm(preset = {}) {
  scRegisterCombos();
  const depot0 = preset.depotId || ui.scd || (db.depots.length === 1 ? db.depots[0].id : '');
  openModal({
    title: 'Entrée en stock', wide: true, submitLabel: 'Ajouter au stock',
    body: `<div class="form-grid">
      ${field('Modèle *', combo({ name: 'modelId', src: 'scModel', value: preset.modelId || '', placeholder: 'Rechercher ou créer un modèle…' }))}
      ${field('Dépôt *', combo({ name: 'depotId', src: 'scDepot', value: depot0, placeholder: 'Rechercher ou créer un dépôt…' }))}
      ${field('Propriétaire', inp('owner', SC_OWNER(), 'list="scOwnL" autocomplete="off"') + datalist('scOwnL', scOwners()))}
      ${field('Couleur', inp('color', '', 'placeholder="facultatif"'))}
      ${field("Prix d'achat (par scooter)", numInp('buyPrice', '', 'min="0" placeholder="0"'))}
      ${field("Date d'entrée", inp('inDate', today(), 'type="date"'))}
      ${field('Numéros de série * (un par ligne — vous pouvez scanner)', `<textarea name="serials" rows="6" placeholder="ex.\nVSN2026A0001\nVSN2026A0002" spellcheck="false" autocapitalize="characters"></textarea>`, 'full')}
      ${field('Note', inp('note', ''), 'full')}
    </div><p class="hint sc-prev"></p>`,
    onMount(form) {
      const E = form.elements;
      const upd = () => {
        const list = scSplitSerials(E.serials.value), seen = new Set(), dup = [], exist = [];
        for (const s of list) { const k = scSerialKey(s); if (seen.has(k)) dup.push(s); else if (scBySerial(s)) exist.push(s); seen.add(k); }
        $('.sc-prev', form).innerHTML = list.length ? `<b>${seen.size - exist.length}</b> scooter(s) à ajouter.${dup.length ? ` Doublons dans la liste : ${esc(dup.join(', '))}.` : ''}${exist.length ? ` <span class="neg">Déjà enregistrés (ignorés) : ${esc(exist.join(', '))}</span>` : ''}` : '';
      };
      E.serials.addEventListener('input', upd);
      E.modelId.addEventListener('change', () => { const x = byId(db.scModels, E.modelId.value); if (x?.buyPrice && !E.buyPrice.value) E.buyPrice.value = x.buyPrice; });
    },
    onSubmit(f) {
      if (!f.modelId) { toast('Choisissez un modèle', 'bad'); return false; }
      if (!f.depotId) { toast('Choisissez un dépôt', 'bad'); return false; }
      const seen = new Set(), add = [];
      for (const s of scSplitSerials(f.serials)) { const k = scSerialKey(s); if (seen.has(k) || scBySerial(s)) continue; seen.add(k); add.push(s); }
      if (!add.length) { toast('Aucun nouveau numéro de série', 'bad'); return false; }
      for (const serial of add) db.scUnits.push({ id: uid(), createdAt: Date.now(), serial, modelId: f.modelId, depotId: f.depotId, firstDepotId: f.depotId, owner: f.owner.trim() || SC_OWNER(), color: f.color.trim(), buyPrice: round2(num(f.buyPrice)), inDate: f.inDate || today(), note: f.note.trim(), saleId: '' });
      commit(); toast(`${add.length} scooter(s) ajouté(s) au stock`);
    },
  });
}

function scUnitForm(id) {
  const u = byId(db.scUnits, id); if (!u) return;
  scRegisterCombos();
  openModal({
    title: `Scooter ${u.serial}`,
    body: `<div class="form-grid">
      ${field('N° de série *', inp('serial', u.serial, 'required autocomplete="off"'))}
      ${field('Modèle *', combo({ name: 'modelId', src: 'scModel', value: u.modelId }))}
      ${field('Propriétaire', inp('owner', scOwner(u), 'list="scOwnL" autocomplete="off"') + datalist('scOwnL', scOwners()))}
      ${field('Couleur', inp('color', u.color || ''))}
      ${field("Prix d'achat", numInp('buyPrice', u.buyPrice || '', 'min="0"'))}
      ${field("Date d'entrée", inp('inDate', u.inDate || '', 'type="date"'))}
      ${field('Note', inp('note', u.note || ''), 'full')}
    </div><p class="hint">Dépôt actuel : <b>${esc(scDepotName(u.depotId))}</b> — pour le changer, faites un transfert (l'historique est gardé).</p>`,
    footExtra: `<button type="button" class="btn danger" data-action="scDeleteUnit" data-id="${u.id}" ${scSale(u) ? 'disabled title="Scooter vendu : supprimez d\'abord la vente"' : ''}>${icon('trash')} Supprimer</button>`,
    onSubmit(f) {
      const serial = f.serial.trim(), other = scBySerial(serial);
      if (!serial) { toast('Le numéro de série est obligatoire', 'bad'); return false; }
      if (other && other.id !== u.id) { toast(`Le n° ${serial} existe déjà`, 'bad'); return false; }
      if (!f.modelId) { toast('Choisissez un modèle', 'bad'); return false; }
      Object.assign(u, { serial, modelId: f.modelId, owner: f.owner.trim() || SC_OWNER(), color: f.color.trim(), buyPrice: round2(num(f.buyPrice)), inDate: f.inDate, note: f.note.trim() });
      commit(); toast('Scooter enregistré');
    },
  });
}
function scDeleteUnit(id) {
  const u = byId(db.scUnits, id); if (!u || scSale(u)) return;
  if (!confirmDelete(`le scooter ${u.serial}`)) return;
  db.scUnits = db.scUnits.filter((x) => x.id !== id);
  for (const m of db.scMoves) if (m.unitIds.includes(id)) m.unitIds = m.unitIds.filter((x) => x !== id);
  db.scMoves = db.scMoves.filter((m) => m.unitIds.length);
  closeModal(); commit(); toast('Scooter supprimé');
  if (location.hash.startsWith('#/scoot-unit/')) go('#/scoot-units');
}

/* ------------------------------- Transferts ------------------------------- */
function scTransferForm({ from = '', unit = '' } = {}) {
  const avail = (did) => db.scUnits.filter((u) => u.depotId === did && scInStock(u)).sort((a, b) => scUnitModelName(a).localeCompare(scUnitModelName(b), 'fr') || String(a.serial).localeCompare(String(b.serial), 'fr', { numeric: true }));
  const u0 = byId(db.scUnits, unit);
  from = u0?.depotId || from || db.depots.find((d) => avail(d.id).length)?.id || '';
  if (db.depots.length < 2) return toast('Créez au moins deux dépôts pour faire un transfert', 'warn');
  const depOpts = [...db.depots].sort(byName).map((d) => [d.id, `${d.name} (${avail(d.id).length})`]);
  openModal({
    title: 'Transfert entre dépôts', wide: true, submitLabel: 'Transférer',
    body: `<div class="form-grid">
      ${field('Depuis *', sel('fromId', depOpts, from))}
      ${field('Vers *', sel('toId', depOpts, db.depots.find((d) => d.id !== from)?.id))}
      ${field('Date', inp('date', today(), 'type="date"'))}
      ${field('Note', inp('note', '', 'placeholder="ex. camion, chauffeur…"'))}
      ${field('Scanner / taper un n° de série puis Entrée', inp('scan', '', 'autocomplete="off" spellcheck="false" placeholder="N° de série…"'), 'full')}
    </div>
    <div class="toolbar" style="margin:8px 0"><input class="search sc-filter" type="search" placeholder="Filtrer la liste…"><button type="button" class="btn sc-all">${icon('check')} Tout cocher</button><button type="button" class="btn sc-none">Aucun</button></div>
    <div class="sc-units" style="max-height:300px;overflow:auto"></div>
    <p class="hint sc-count"></p>`,
    onMount(form) {
      const E = form.elements, box = $('.sc-units', form), checked = new Set(u0 ? [u0.id] : []);
      const count = () => { $('.sc-count', form).innerHTML = `<b>${checked.size}</b> scooter(s) sélectionné(s)`; };
      const draw = () => {
        const q = norm($('.sc-filter', form).value), list = avail(E.fromId.value).filter((u) => !q || norm(`${u.serial} ${scUnitModelName(u)} ${scOwner(u)} ${u.color || ''}`).includes(q));
        for (const id of [...checked]) if (byId(db.scUnits, id)?.depotId !== E.fromId.value) checked.delete(id);
        box.innerHTML = list.length ? list.map((u) => `<label class="check"><input type="checkbox" value="${u.id}" ${checked.has(u.id) ? 'checked' : ''}> <b>${esc(u.serial)}</b> <span class="muted small">${esc(scUnitModelName(u))}${u.color ? ` · ${esc(u.color)}` : ''} · ${esc(scOwner(u))}</span></label>`).join('') : '<p class="muted small">Aucun scooter en stock dans ce dépôt.</p>';
        count();
      };
      box.addEventListener('change', (e) => { if (e.target.type === 'checkbox') { e.target.checked ? checked.add(e.target.value) : checked.delete(e.target.value); count(); } });
      E.fromId.addEventListener('change', () => { if (E.toId.value === E.fromId.value) E.toId.value = db.depots.find((d) => d.id !== E.fromId.value)?.id || ''; draw(); });
      $('.sc-filter', form).addEventListener('input', draw);
      $('.sc-all', form).onclick = () => { $$('input[type=checkbox]', box).forEach((c) => { c.checked = true; checked.add(c.value); }); count(); };
      $('.sc-none', form).onclick = () => { checked.clear(); draw(); };
      E.scan.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const s = E.scan.value.trim(); if (!s) return;
        const x = scBySerial(s);
        if (!x) toast(`N° ${s} introuvable`, 'bad');
        else if (!scInStock(x)) toast(`${x.serial} est déjà vendu`, 'bad');
        else {
          if (x.depotId !== E.fromId.value) { E.fromId.value = x.depotId; if (E.toId.value === x.depotId) E.toId.value = db.depots.find((d) => d.id !== x.depotId)?.id || ''; checked.clear(); }
          checked.add(x.id); toast(`${x.serial} ajouté`);
        }
        E.scan.value = ''; draw();
      });
      form._checked = checked;
      draw();
    },
    onSubmit(f, form) {
      const ids = [...form._checked].filter((id) => { const u = byId(db.scUnits, id); return u && u.depotId === f.fromId && scInStock(u); });
      if (f.fromId === f.toId) { toast('Choisissez deux dépôts différents', 'bad'); return false; }
      if (!ids.length) { toast('Sélectionnez au moins un scooter', 'bad'); return false; }
      db.scMoves.push({ id: uid(), createdAt: Date.now(), date: f.date || today(), fromId: f.fromId, toId: f.toId, unitIds: ids, note: f.note.trim() });
      for (const id of ids) byId(db.scUnits, id).depotId = f.toId;
      commit(); toast(`${ids.length} scooter(s) transféré(s) vers ${scDepotName(f.toId)}`);
    },
  });
}
// Annuler un transfert : seulement si ses scooters sont encore au dépôt d'arrivée et non vendus
function scDeleteMove(id) {
  const m = byId(db.scMoves, id); if (!m) return;
  const units = m.unitIds.map((x) => byId(db.scUnits, x)).filter(Boolean);
  const later = db.scMoves.some((x) => x.id !== m.id && (x.date > m.date || (x.date === m.date && x.createdAt > m.createdAt)) && x.unitIds.some((u) => m.unitIds.includes(u)));
  if (later || units.some((u) => u.depotId !== m.toId || !scInStock(u))) return toast('Impossible : des scooters de ce transfert ont été déplacés ou vendus depuis', 'bad');
  if (!confirm(`Annuler le transfert ${scDepotName(m.fromId)} → ${scDepotName(m.toId)} ?\n${units.length} scooter(s) reviendront à ${scDepotName(m.fromId)}.`)) return;
  for (const u of units) u.depotId = m.fromId;
  db.scMoves = db.scMoves.filter((x) => x.id !== id);
  commit(); toast('Transfert annulé');
}
function viewScootMoves() {
  ui.smq ??= '';
  const html = `<div class="toolbar"><input class="search" type="search" placeholder="Dépôt, n° de série, note…" data-filter="smq" value="${esc(ui.smq)}"></div><div id="list"></div>`;
  const list = () => {
    if (!db.scMoves.length) return empty('swap', 'Aucun transfert.', `<button class="btn primary" data-action="scTransfer">${icon('swap')} Nouveau transfert</button>`);
    const q = norm(ui.smq);
    const serials = (m) => m.unitIds.map((x) => byId(db.scUnits, x)?.serial).filter(Boolean);
    const rows = db.scMoves.filter((m) => !q || norm(`${scDepotName(m.fromId)} ${scDepotName(m.toId)} ${m.note} ${serials(m).join(' ')}`).includes(q)).sort(sortDesc);
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    return table(['Date', 'Depuis', 'Vers', 'Scooters#', 'N° de série', 'Note', ''], rows.map((m) => `<tr>
      ${td('', fmtDate(m.date), 'td-main')}${td('Depuis', esc(scDepotName(m.fromId)))}${td('Vers', esc(scDepotName(m.toId)))}${td('Scooters', String(m.unitIds.length), 'num')}
      ${td('N° de série', `<span class="small">${m.unitIds.map((x) => { const u = byId(db.scUnits, x); return u ? `<a href="#/scoot-unit/${u.id}">${esc(u.serial)}</a>` : ''; }).join(', ')}</span>`)}
      ${td('Note', esc(m.note || '—'))}${td('', btnI('scDeleteMove', 'undo', 'Annuler le transfert', `data-id="${m.id}"`, 'danger'), 'td-actions')}</tr>`));
  };
  return { title: 'Transferts', html, list, actions: `<button class="btn primary" data-action="scTransfer">${icon('swap')}<span class="lbl">Nouveau transfert</span></button>` };
}

/* --------------------------------- Dépôts --------------------------------- */
function viewScootDepots() {
  const html = db.depots.length ? `<div class="grid-2">${[...db.depots].sort(byName).map((d) => {
    const st = db.scUnits.filter((u) => u.depotId === d.id && scInStock(u));
    const byModel = [...new Set(st.map((u) => u.modelId))].map((mid) => [scModelName(byId(db.scModels, mid)), st.filter((u) => u.modelId === mid).length]).sort((a, b) => b[1] - a[1]);
    return `<div class="card"><div class="section-head"><h3>${icon('house')} ${esc(d.name)}</h3>${btnI('scDepot', 'edit', 'Modifier', `data-id="${d.id}"`)}</div>
      ${[d.address, d.manager && `Responsable : ${d.manager}`].filter(Boolean).length ? `<p class="small muted">${esc([d.address, d.manager && `Responsable : ${d.manager}`].filter(Boolean).join(' · '))}</p>` : ''}
      <div class="chips"><div class="chip">En stock<b>${st.length}</b></div><div class="chip">Valeur<b>${money(sum(st, (u) => num(u.buyPrice)))}</b></div></div>
      ${byModel.length ? `<div class="list">${byModel.map(([n, c]) => `<div class="list-item"><span class="grow">${esc(n)}</span><b>${c}</b></div>`).join('')}</div>` : '<p class="muted small">Vide.</p>'}
      <div class="actions-row"><button class="btn" data-action="scFilter" data-d="${d.id}" data-m="">${icon('eye')} Voir les n° de série</button><button class="btn" data-action="scAddUnits" data-depot="${d.id}">${icon('plus')} Entrée</button>${st.length ? `<button class="btn" data-action="scTransfer" data-from="${d.id}">${icon('swap')} Transfert</button>` : ''}</div></div>`;
  }).join('')}</div>` : empty('house', 'Aucun dépôt.', `<button class="btn primary" data-action="scDepot">${icon('plus')} Nouveau dépôt</button>`);
  return { title: 'Dépôts', html, actions: `<button class="btn primary" data-action="scDepot">${icon('plus')}<span class="lbl">Nouveau dépôt</span></button>` };
}
function scDepotForm(id) {
  const d = id ? byId(db.depots, id) : null;
  const used = d && (db.scUnits.some((u) => u.depotId === d.id) || db.scMoves.some((m) => m.fromId === d.id || m.toId === d.id));
  openModal({
    title: d ? 'Modifier le dépôt' : 'Nouveau dépôt',
    body: `<div class="form-grid">
      ${field('Nom *', inp('name', d?.name || '', 'required placeholder="ex. Magasin centre, Entrepôt Oran…"'), 'full')}
      ${field('Adresse', inp('address', d?.address || ''))}
      ${field('Responsable', inp('manager', d?.manager || ''))}
      ${field('Note', inp('note', d?.note || ''), 'full')}</div>`,
    footExtra: d ? `<button type="button" class="btn danger" data-action="scDeleteDepot" data-id="${d.id}" ${used ? 'disabled title="Dépôt utilisé par des scooters ou des transferts"' : ''}>${icon('trash')} Supprimer</button>` : '',
    onSubmit(f) {
      const name = f.name.trim();
      if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
      if (db.depots.some((x) => x.id !== id && norm(x.name) === norm(name))) { toast('Ce dépôt existe déjà', 'bad'); return false; }
      const rec = { name, address: f.address.trim(), manager: f.manager.trim(), note: f.note.trim() };
      if (d) Object.assign(d, rec); else db.depots.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast('Dépôt enregistré');
    },
  });
}

/* --------------------------------- Modèles --------------------------------- */
function viewScootModels() {
  const rows = [...db.scModels].sort((a, b) => scModelName(a).localeCompare(scModelName(b), 'fr')).map((x) => {
    const all = db.scUnits.filter((u) => u.modelId === x.id), st = all.filter(scInStock);
    return `<tr class="clickable" data-action="scModel" data-id="${x.id}">${td('', esc(scModelName(x)), 'td-main')}${td("Prix d'achat", x.buyPrice ? money(x.buyPrice) : '—', 'num')}${td('Prix de vente', x.sellPrice ? money(x.sellPrice) : '—', 'num')}
      ${td('En stock', `<a href="#" data-action="scFilter" data-m="${x.id}" data-d="">${st.length}</a>`, 'num')}${td('Vendus', String(all.length - st.length), 'num')}${td('', btnI('scModel', 'edit', 'Modifier', `data-id="${x.id}"`), 'td-actions')}</tr>`;
  });
  const html = db.scModels.length ? table(['Modèle', "Prix d'achat#", 'Prix de vente#', 'En stock#', 'Vendus#', ''], rows) : empty('layers', 'Aucun modèle.', `<button class="btn primary" data-action="scModel">${icon('plus')} Nouveau modèle</button>`);
  return { title: 'Modèles', html, actions: `<button class="btn primary" data-action="scModel">${icon('plus')}<span class="lbl">Nouveau modèle</span></button>` };
}
function scModelForm(id) {
  const x = id ? byId(db.scModels, id) : null, used = x && db.scUnits.some((u) => u.modelId === x.id);
  openModal({
    title: x ? 'Modifier le modèle' : 'Nouveau modèle',
    body: `<div class="form-grid">
      ${field('Marque', inp('brand', x?.brand || '', 'placeholder="ex. Yamaha, Niu, Sym…"'))}
      ${field('Modèle *', inp('name', x?.name || '', 'required placeholder="ex. NMax 125"'))}
      ${field("Prix d'achat", numInp('buyPrice', x?.buyPrice || '', 'min="0"'))}
      ${field('Prix de vente', numInp('sellPrice', x?.sellPrice || '', 'min="0"'))}</div>
      <p class="hint">Les prix servent de valeurs proposées à l'entrée en stock et à la vente.</p>`,
    footExtra: x ? `<button type="button" class="btn danger" data-action="scDeleteModel" data-id="${x.id}" ${used ? 'disabled title="Modèle utilisé par des scooters"' : ''}>${icon('trash')} Supprimer</button>` : '',
    onSubmit(f) {
      if (!f.name.trim()) { toast('Le modèle est obligatoire', 'bad'); return false; }
      const rec = { brand: f.brand.trim(), name: f.name.trim(), buyPrice: round2(num(f.buyPrice)), sellPrice: round2(num(f.sellPrice)) };
      if (x) Object.assign(x, rec); else db.scModels.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast('Modèle enregistré');
    },
  });
}

/* ---------------------------------- Ventes ---------------------------------- */
function scClientCombo() {
  registerCombo('scClient', {
    emptyLabel: 'Client comptoir',
    items: () => [...db.clients].sort(byName).map((c) => ({ value: c.id, label: c.name, sub: c.phone || '' })),
    create: (text) => { const c = { id: uid(), createdAt: Date.now(), name: text.trim(), phone: '', email: '', address: '', opening: 0, notes: '' }; db.clients.push(c); return { value: c.id, label: c.name }; },
  });
}
function scSaleForm(id, preset = {}) {
  const s = id ? byId(db.scSales, id) : null;
  scClientCombo();
  const lines = s ? s.lines.map((l) => ({ ...l })) : (preset.unitIds || []).map((uid_) => { const u = byId(db.scUnits, uid_); return { unitId: uid_, price: scModel(u)?.sellPrice || '' }; });
  const availFor = (u) => scInStock(u) || (s && u.saleId === s.id);
  registerCombo('scUnitAvail', {
    items: () => db.scUnits.filter(availFor).filter((u) => !lines.some((l) => l.unitId === u.id)).map((u) => ({ value: u.id, label: u.serial, sub: `${scUnitModelName(u)} · ${scDepotName(u.depotId)} · ${scOwner(u)}`, keys: u.color || '' })),
  });
  openModal({
    title: s ? `Modifier la vente ${s.number}` : 'Nouvelle vente de scooters', wide: true,
    body: `<div class="form-grid">
      ${field('Date', inp('date', s?.date || today(), 'type="date" required'))}
      ${field('Client', combo({ name: 'clientId', src: 'scClient', value: s?.clientId || preset.clientId || '', placeholder: 'Rechercher ou créer un client…' }))}
      ${field('Ajouter un scooter (n° de série)', combo({ cls: 'sc-pick', src: 'scUnitAvail', placeholder: 'Taper / scanner un n° de série…' }), 'full')}
    </div>
    <div class="sc-lines"></div>
    <div class="form-grid">
      ${field('Remise', numInp('discount', s?.discount || '', 'min="0" placeholder="0"'))}
      ${field('Note', inp('note', s?.note || ''))}
      ${s ? '' : `${field('Paiement reçu maintenant', `<div class="input-suffix">${numInp('paid', '', 'min="0" placeholder="0"')}<button type="button" class="btn sc-payall">Tout</button></div>`)}
      ${field('Portefeuille', sel('walletId', walletOpts(), db.wallets[0]?.id))}`}
    </div>
    <div class="totals sc-totals"></div>`,
    onMount(form) {
      const E = form.elements, box = $('.sc-lines', form);
      const total = () => Math.max(0, round2(sum(lines, (l) => num(l.price)) - num(E.discount.value)));
      const draw = () => {
        box.innerHTML = lines.length ? `<table class="mini-tbl"><thead><tr><th>N° de série</th><th>Modèle</th><th>Dépôt</th><th class="num">Prix</th><th></th></tr></thead><tbody>${lines.map((l, i) => { const u = byId(db.scUnits, l.unitId); return `<tr><td><b>${esc(u?.serial || '?')}</b></td><td>${esc(scUnitModelName(u))}</td><td>${esc(scDepotName(u?.depotId))}</td><td class="num"><input class="sc-price" data-i="${i}" type="number" step="any" min="0" value="${esc(l.price)}" style="max-width:130px"></td><td>${btnI('', 'x', 'Retirer', `data-rm="${i}"`, 'danger')}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted small">Ajoutez les scooters vendus avec le champ ci-dessus.</p>';
        tot();
      };
      const tot = () => { $('.sc-totals', form).innerHTML = `<div><span>${lines.length} scooter(s)</span><span>${money(sum(lines, (l) => num(l.price)))}</span></div><div class="grand"><span>Total</span><span>${money(total())}</span></div>`; };
      box.addEventListener('input', (e) => { if (e.target.matches('.sc-price')) { lines[+e.target.dataset.i].price = e.target.value; tot(); } });
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { lines.splice(+b.dataset.rm, 1); draw(); } });
      E.discount.addEventListener('input', tot);
      const pick = $('.sc-pick', form);
      pick.addEventListener('change', () => {
        const u = byId(db.scUnits, pick.value); if (!u) return;
        lines.push({ unitId: u.id, price: scModel(u)?.sellPrice || '' });
        const c = pick.closest('.combo'); pick.value = ''; $('.combo-input', c).value = '';
        draw(); setTimeout(() => $('.combo-input', c).focus(), 0);
      });
      if (E.paid) $('.sc-payall', form).onclick = () => { E.paid.value = total(); };
      form._lines = lines;
      draw();
    },
    onSubmit(f, form) {
      const ls = form._lines.map((l) => ({ unitId: l.unitId, price: round2(num(l.price)) }));
      if (!ls.length) { toast('Ajoutez au moins un scooter', 'bad'); return false; }
      for (const l of ls) { const u = byId(db.scUnits, l.unitId); if (!u || !availFor(u)) { toast(`${u?.serial || 'Un scooter'} n'est plus disponible`, 'bad'); return false; } }
      if (ls.some((l) => l.price <= 0) && !confirm('Un ou plusieurs scooters ont un prix à 0. Continuer ?')) return false;
      const paid = num(f.paid);
      if (paid > 0 && periodLocked(f.date || today())) return false;
      const rec = { date: f.date || today(), clientId: f.clientId || '', lines: ls, discount: round2(num(f.discount)), note: f.note.trim() };
      let sale = s;
      if (s) {
        for (const u of db.scUnits) if (u.saleId === s.id && !ls.some((l) => l.unitId === u.id)) u.saleId = '';
        Object.assign(s, rec);
      } else { sale = { id: uid(), createdAt: Date.now(), number: scNextNumber(), ...rec }; db.scSales.push(sale); }
      for (const l of ls) byId(db.scUnits, l.unitId).saleId = sale.id;
      if (!s && paid > 0) scAddPayment(sale, { amount: paid, date: sale.date, walletId: f.walletId, note: '' });
      commit(); toast(s ? 'Vente modifiée' : `Vente ${sale.number} enregistrée`);
      if (!s) scSaleView(sale.id);
    },
  });
}
function scAddPayment(s, { amount, date, walletId, note }) {
  addTx({ type: 'in', date, walletId, amount, category: 'Vente scooters', note: note || `Vente ${s.number} — ${scClientName(s.clientId)}`, scSaleId: s.id });
}
function scSaleView(id) {
  const s = byId(db.scSales, id); if (!s) return;
  const t = scSaleTotal(s), p = scSalePaid(s), pays = scSaleTxs(s).sort(sortAsc);
  openModal({
    title: `Vente ${s.number}`, wide: true, readOnly: true,
    body: `<div class="doc-head"><div><span>Date</span>${fmtDate(s.date)}</div><div><span>Client</span>${esc(scClientName(s.clientId))}</div><div><span>Statut</span>${scSaleBadge(s)}</div></div>
      <table class="mini-tbl"><thead><tr><th>N° de série</th><th>Modèle</th><th>Propriétaire</th><th class="num">Prix</th></tr></thead><tbody>
      ${s.lines.map((l) => { const u = byId(db.scUnits, l.unitId); return `<tr><td>${u ? `<a href="#/scoot-unit/${u.id}">${esc(u.serial)}</a>` : '?'}</td><td>${esc(scUnitModelName(u))}</td><td>${esc(u ? scOwner(u) : '')}</td><td class="num">${money(l.price)}</td></tr>`; }).join('')}</tbody></table>
      <div class="totals">${num(s.discount) ? `<div><span>Remise</span><span>−${money(s.discount)}</span></div>` : ''}
        <div class="grand"><span>Total</span><span>${money(t)}</span></div><div><span>Payé</span><span class="pos">${money(p)}</span></div><div><span>Reste</span><b class="${t - p > EPS ? 'neg' : ''}">${money(t - p)}</b></div></div>
      <h3 style="margin-top:16px">Paiements</h3>
      ${pays.length ? `<div class="list">${pays.map((x) => `<div class="list-item"><span class="grow">${fmtDate(x.date)} · ${esc(byId(db.wallets, x.walletId)?.name || '?')}${x.note ? ` <span class="muted small">— ${esc(x.note)}</span>` : ''}</span><span class="num">${money(x.amount)}</span>${txClosed(x) ? '' : btnI('scDeletePay', 'trash', 'Supprimer le paiement', `data-id="${x.id}"`, 'danger')}</div>`).join('')}</div>` : '<p class="muted small">Aucun paiement enregistré.</p>'}
      ${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}`,
    footExtra: `<button type="button" class="btn danger" data-action="scDeleteSale" data-id="${s.id}">${icon('trash')} Supprimer</button>${t - p > EPS ? `<button type="button" class="btn primary" data-action="scPay" data-id="${s.id}">${icon('pay')} Paiement</button>` : ''}<button type="button" class="btn" data-action="scEditSale" data-id="${s.id}">${icon('edit')} Modifier</button>`,
  });
}
function scPayForm(id) {
  const s = byId(db.scSales, id); if (!s) return;
  const rest = scSaleRest(s);
  openModal({
    title: `Paiement — vente ${s.number}`, submitLabel: 'Valider le paiement',
    body: `<p class="hint">${esc(scClientName(s.clientId))} · Total ${money(scSaleTotal(s))} · Reste <b>${money(rest)}</b></p>
      <div class="form-grid">
        ${field('Montant *', numInp('amount', rest > 0 ? rest : '', 'min="0.01" required'))}
        ${field('Date', inp('date', today(), 'type="date" required'))}
        ${field('Portefeuille', sel('walletId', walletOpts(), db.wallets[0]?.id), 'full')}
        ${field('Note', inp('note', '', 'placeholder="ex. chèque n°, versement…"'), 'full')}</div>`,
    onSubmit(f) {
      const a = num(f.amount);
      if (a <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (periodLocked(f.date)) return false;
      if (a > rest + EPS && !confirm(`Le montant dépasse le reste à payer (${moneyTxt(rest)}). Continuer ?`)) return false;
      scAddPayment(s, { amount: a, date: f.date, walletId: f.walletId, note: f.note.trim() });
      commit(); toast('Paiement enregistré'); scSaleView(s.id);
    },
  });
}
function scDeletePay(txId) {
  const t = byId(db.transactions, txId); if (!t) return;
  if (txClosed(t)) return toast('Période clôturée : lecture seule', 'warn');
  if (!confirmDelete(`ce paiement de ${moneyTxt(t.amount)}`)) return;
  db.transactions = db.transactions.filter((x) => x.id !== txId);
  commit(); toast('Paiement supprimé');
  if (byId(db.scSales, t.scSaleId)) scSaleView(t.scSaleId);
}
function scDeleteSale(id) {
  const s = byId(db.scSales, id); if (!s) return;
  const pays = scSaleTxs(s);
  if (pays.some(txClosed)) return toast('Des paiements sont dans une période clôturée : suppression impossible', 'bad');
  if (!confirm(`Supprimer la vente ${s.number}${pays.length ? ` et ses ${pays.length} paiement(s)` : ''} ?\nLes ${s.lines.length} scooter(s) reviendront en stock. Cette action est irréversible.`)) return;
  for (const u of db.scUnits) if (u.saleId === s.id) u.saleId = '';
  db.transactions = db.transactions.filter((t) => t.scSaleId !== s.id);
  db.scSales = db.scSales.filter((x) => x.id !== id);
  closeModal(); commit(); toast('Vente supprimée');
}
function viewScootSales() {
  ui.ssq ??= ''; ui.sss ??= ''; ui.ssm ??= '';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="N°, client, n° de série…" data-filter="ssq" value="${esc(ui.ssq)}">
      <select data-filter="sss">${opts([['', 'Tous les statuts'], ['unpaid', 'Non payé'], ['partial', 'Partiel'], ['paid', 'Payé'], ['open', 'Non soldé']], ui.sss)}</select>
      <input type="month" data-filter="ssm" value="${esc(ui.ssm)}" title="Mois"></div><div id="list"></div>`;
  const list = () => {
    if (!db.scSales.length) return empty('cart', 'Aucune vente de scooters.', `<button class="btn primary" data-action="scNewSale">${icon('plus')} Nouvelle vente</button>`);
    const q = norm(ui.ssq);
    const rows = db.scSales.filter((s) => {
      if (ui.ssm && !s.date.startsWith(ui.ssm)) return false;
      if (ui.sss) { const st = scSaleStatus(s)[2]; if (ui.sss === 'open' ? st === 'paid' : st !== ui.sss) return false; }
      if (q && !norm(`${s.number} ${scClientName(s.clientId)} ${s.note} ${s.lines.map((l) => byId(db.scUnits, l.unitId)?.serial).join(' ')}`).includes(q)) return false;
      return true;
    }).sort(sortDesc);
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    let T = 0, P = 0;
    const trs = rows.map((s) => {
      const t = scSaleTotal(s), p = scSalePaid(s); T += t; P += p;
      return `<tr class="clickable" data-action="scViewSale" data-id="${s.id}">${td('', `${esc(s.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(s.date)}</span>`, 'td-main')}
        ${td('Client', esc(scClientName(s.clientId)))}${td('Scooters', `<span class="small">${s.lines.map((l) => esc(byId(db.scUnits, l.unitId)?.serial || '?')).join(', ')}</span>`)}
        ${td('Total', money(t), 'num')}${td('Payé', money(p), 'num')}${td('Reste', `<b>${money(t - p)}</b>`, 'num')}${td('Statut', scSaleBadge(s))}
        ${td('', (t - p > EPS ? btnI('scPay', 'pay', 'Ajouter un paiement', `data-id="${s.id}"`) : '') + btnI('scEditSale', 'edit', 'Modifier', `data-id="${s.id}"`), 'td-actions')}</tr>`;
    });
    return table(['N° / date', 'Client', 'Scooters', 'Total#', 'Payé#', 'Reste#', 'Statut', ''], trs, `<tfoot><tr>${td('', `${rows.length} vente(s)`, 'td-main')}${td('', '')}${td('', '')}${td('Total', money(T), 'num')}${td('Payé', money(P), 'num')}${td('Reste', money(T - P), 'num')}${td('', '')}${td('', '')}</tr></tfoot>`);
  };
  return { title: 'Ventes de scooters', html, list, actions: `<button class="btn primary" data-action="scNewSale">${icon('plus')}<span class="lbl">Nouvelle vente</span></button>` };
}

/* --------------------------- Clients et paiements --------------------------- */
const scClientSales = (cid) => db.scSales.filter((s) => (s.clientId || '') === cid);
function viewScootClients() {
  ui.scc ??= '';
  const html = `<div class="toolbar"><input class="search" type="search" placeholder="Client…" data-filter="scc" value="${esc(ui.scc)}"></div><div id="list"></div>`;
  const list = () => {
    const ids = [...new Set(db.scSales.map((s) => s.clientId || ''))];
    if (!ids.length) return empty('users', 'Aucun client pour le moment.');
    const q = norm(ui.scc);
    const rows = ids.map((cid) => { const ss = scClientSales(cid); return { cid, n: sum(ss, (s) => s.lines.length), t: sum(ss, scSaleTotal), p: sum(ss, scSalePaid) }; })
      .filter((r) => !q || norm(scClientName(r.cid)).includes(q)).sort((a, b) => (b.t - b.p) - (a.t - a.p) || scClientName(a.cid).localeCompare(scClientName(b.cid), 'fr'));
    return table(['Client', 'Téléphone', 'Scooters#', 'Total#', 'Payé#', 'Reste#', ''], rows.map((r) => `<tr class="clickable" data-action="scClientSales" data-id="${r.cid}">
      ${td('', esc(scClientName(r.cid)), 'td-main')}${td('Téléphone', esc(byId(db.clients, r.cid)?.phone || '—'))}${td('Scooters', String(r.n), 'num')}
      ${td('Total', money(r.t), 'num')}${td('Payé', money(r.p), 'num')}${td('Reste', `<b class="${r.t - r.p > EPS ? 'neg' : ''}">${money(r.t - r.p)}</b>`, 'num')}
      ${td('', r.t - r.p > EPS ? btnI('scClientPay', 'pay', 'Encaisser un règlement', `data-id="${r.cid}"`) : '', 'td-actions')}</tr>`),
    `<tfoot><tr>${td('', `${rows.length} client(s)`, 'td-main')}${td('', '')}${td('Scooters', String(sum(rows, (r) => r.n)), 'num')}${td('Total', money(sum(rows, (r) => r.t)), 'num')}${td('Payé', money(sum(rows, (r) => r.p)), 'num')}${td('Reste', money(sum(rows, (r) => r.t - r.p)), 'num')}${td('', '')}</tr></tfoot>`);
  };
  return { title: 'Clients & paiements', html, list, actions: `<button class="btn primary" data-action="scClientPay">${icon('pay')}<span class="lbl">Encaisser</span></button>` };
}
// Règlement d'un client : réparti sur ses ventes non soldées, de la plus ancienne à la plus récente
function scClientPayForm(cid) {
  const owing = () => [...new Set(db.scSales.filter((s) => scSaleRest(s) > EPS).map((s) => s.clientId || ''))];
  if (!owing().length) return toast('Aucune vente à encaisser', 'warn');
  if (cid === undefined || !owing().includes(cid)) cid = owing()[0];
  const restOf = (c) => round2(sum(scClientSales(c), (s) => Math.max(0, scSaleRest(s))));
  openModal({
    title: 'Encaisser un règlement client', submitLabel: 'Valider le paiement',
    body: `<div class="form-grid">
      ${field('Client *', sel('clientId', owing().map((c) => [c, `${scClientName(c)} — reste ${moneyTxt(restOf(c))}`]), cid), 'full')}
      ${field('Montant *', numInp('amount', restOf(cid), 'min="0.01" required'))}
      ${field('Date', inp('date', today(), 'type="date" required'))}
      ${field('Portefeuille', sel('walletId', walletOpts(), db.wallets[0]?.id))}
      ${field('Note', inp('note', ''))}</div>
      <p class="hint">Le montant est réparti sur les ventes non soldées du client, de la plus ancienne à la plus récente.</p>`,
    onMount(form) { form.elements.clientId.addEventListener('change', () => { form.elements.amount.value = restOf(form.elements.clientId.value); }); },
    onSubmit(f) {
      let a = round2(num(f.amount));
      if (a <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (periodLocked(f.date)) return false;
      const sales = scClientSales(f.clientId).filter((s) => scSaleRest(s) > EPS).sort(sortAsc), total = restOf(f.clientId);
      if (a > total + EPS && !confirm(`Le montant dépasse le reste à payer (${moneyTxt(total)}). L'excédent sera porté sur la dernière vente. Continuer ?`)) return false;
      let n = 0;
      sales.forEach((s, i) => {
        if (a <= EPS) return;
        const part = i === sales.length - 1 ? a : Math.min(a, scSaleRest(s));
        scAddPayment(s, { amount: round2(part), date: f.date, walletId: f.walletId, note: f.note.trim() }); a = round2(a - part); n++;
      });
      commit(); toast(`Paiement enregistré sur ${n} vente(s)`);
    },
  });
}

/* ----------------------- Trésorerie : mouvements liés ----------------------- */
{
  const baseEdit = ACTIONS.editTx, baseDel = ACTIONS.deleteTx;
  const owner = (d) => { const t = byId(db.transactions, d.id); return t?.scSaleId && byId(db.scSales, t.scSaleId) ? t : null; };
  ACTIONS.editTx = (d) => { const t = owner(d); return t ? scSaleView(t.scSaleId) : baseEdit(d); };
  ACTIONS.deleteTx = (d) => { const t = owner(d); return t ? scDeletePay(t.id) : baseDel(d); };
}

/* ------------------------------ Excel : import / export ------------------------------ */
const SCOOT_IO = {
  key: 'scooters', title: 'Importer des scooters', see: '#/scoot-units',
  intro: "Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par scooter : n° de série, modèle, dépôt, propriétaire… Les modèles et dépôts inconnus sont créés.",
  template: [['N° de série', 'Marque', 'Modèle', 'Dépôt', 'Propriétaire', 'Couleur', "Prix d'achat", 'Prix de vente', "Date d'entrée"],
    ['VSN2026A0001', 'Yamaha', 'NMax 125', 'Magasin centre', '', 'Noir', '420000', '480000', '01/12/2026'],
    ['VSN2026A0002', 'Yamaha', 'NMax 125', 'Entrepôt', 'Associé Karim', 'Blanc', '420000', '480000', '01/12/2026']],
  fields: () => [
    { k: 'serial', label: 'N° de série', req: true, syn: ['n de serie', 'numero de serie', 'serie', 'serial', 'sn', 'vin', 'chassis', 'n chassis', 'numero'] },
    { k: 'brand', label: 'Marque', syn: ['marque', 'fabricant'] },
    { k: 'model', label: 'Modèle', syn: ['modele', 'model', 'designation', 'article', 'produit', 'scooter'] },
    { k: 'depot', label: 'Dépôt', syn: ['depot', 'magasin', 'entrepot', 'stock', 'emplacement', 'lieu'] },
    { k: 'owner', label: 'Propriétaire', syn: ['proprietaire', 'owner', 'appartient a', 'detenteur'] },
    { k: 'color', label: 'Couleur', syn: ['couleur', 'coloris'] },
    { k: 'buy', label: "Prix d'achat", syn: ['prix d achat', 'achat', 'cout', 'prix achat', 'valeur'] },
    { k: 'sell', label: 'Prix de vente', syn: ['prix de vente', 'vente', 'prix vente', 'prix'] },
    { k: 'date', label: "Date d'entrée", syn: ['date d entree', 'date', 'entree', 'reception'] },
  ],
  optionsHtml: () => `${field('Dépôt (si pas de colonne)', inp('defDepot', db.depots[0]?.name || '', `list="scDepIo" placeholder="ex. Magasin centre"`))}${datalist('scDepIo', db.depots.map((d) => d.name))}`,
  readOpts: (E) => ({ defDepot: E.defDepot.value.trim() }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], seen = new Set();
    table.rows.forEach((r, i) => {
      const line = i + 2, serial = cellStr(get(r, 'serial'));
      if (!serial) { if (r.some((c) => String(c).trim())) errors.push({ line, msg: 'n° de série manquant' }); return; }
      const k = scSerialKey(serial);
      if (seen.has(k) || scBySerial(serial)) { warnings.push({ line, msg: `n° ${serial} déjà enregistré : ignoré` }); return; }
      const depot = cellStr(get(r, 'depot')) || o.defDepot;
      if (!depot) { errors.push({ line, msg: 'dépôt manquant' }); return; }
      const model = cellStr(get(r, 'model')) || cellStr(get(r, 'brand'));
      if (!model) { errors.push({ line, msg: 'modèle manquant' }); return; }
      const buy = cellStr(get(r, 'buy')) === '' ? 0 : parseNumber(get(r, 'buy')), sell = cellStr(get(r, 'sell')) === '' ? 0 : parseNumber(get(r, 'sell'));
      if (!Number.isFinite(buy) || buy < 0) { errors.push({ line, msg: `prix d'achat invalide « ${cellStr(get(r, 'buy'))} »` }); return; }
      let date = parseDateCell(get(r, 'date'));
      if (date === null) { warnings.push({ line, msg: `date illisible « ${cellStr(get(r, 'date'))} » : ${fmtDate(o.defaultDate)}` }); date = ''; }
      seen.add(k);
      items.push({ line, serial, brand: cellStr(get(r, 'model')) ? cellStr(get(r, 'brand')) : '', model, depot, owner: cellStr(get(r, 'owner')), color: cellStr(get(r, 'color')), buy: round2(buy), sell: Number.isFinite(sell) ? round2(sell) : 0, date: date || o.defaultDate || today() });
    });
    return { items, errors, warnings };
  },
  apply(plan) {
    const b = { units: [], models: [], depots: [] };
    const findModel = (brand, name) => db.scModels.find((x) => norm(x.name) === norm(name) && (!brand || !x.brand || norm(x.brand) === norm(brand)));
    for (const x of plan.items) {
      let mo = findModel(x.brand, x.model);
      if (!mo) { mo = { id: uid(), createdAt: Date.now(), brand: x.brand, name: x.model, buyPrice: x.buy, sellPrice: x.sell }; db.scModels.push(mo); b.models.push(mo.id); }
      let de = db.depots.find((d) => norm(d.name) === norm(x.depot));
      if (!de) { de = { id: uid(), createdAt: Date.now(), name: x.depot, address: '', manager: '', note: '' }; db.depots.push(de); b.depots.push(de.id); }
      const u = { id: uid(), createdAt: Date.now(), serial: x.serial, modelId: mo.id, depotId: de.id, firstDepotId: de.id, owner: x.owner || SC_OWNER(), color: x.color, buyPrice: x.buy || mo.buyPrice || 0, inDate: x.date, note: '', saleId: '', imported: true };
      db.scUnits.push(u); b.units.push(u.id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.units);
    db.scUnits = db.scUnits.filter((u) => !ids.has(u.id) || u.saleId);
    db.scModels = db.scModels.filter((x) => !b.models.includes(x.id) || db.scUnits.some((u) => u.modelId === x.id));
    db.depots = db.depots.filter((x) => !b.depots.includes(x.id) || db.scUnits.some((u) => u.depotId === x.id));
  },
  cols: ['N° de série', 'Modèle', 'Dépôt', 'Propriétaire', "Prix d'achat#"],
  row: (x) => [esc(x.serial), esc([x.brand, x.model].filter(Boolean).join(' ')), esc(x.depot), esc(x.owner || SC_OWNER()), money(x.buy)],
};
function scootExport() {
  const units = [...db.scUnits].sort((a, b) => scDepotName(a.depotId).localeCompare(scDepotName(b.depotId), 'fr') || scUnitModelName(a).localeCompare(scUnitModelName(b), 'fr') || String(a.serial).localeCompare(String(b.serial), 'fr', { numeric: true }));
  const st = units.filter(scInStock), depots = [...db.depots].sort(byName), models = [...db.scModels].sort((a, b) => scModelName(a).localeCompare(scModelName(b), 'fr'));
  const sales = [...db.scSales].sort(sortAsc);
  exportXlsx(`stock scooters ${today()}`, [
    { name: 'Scooters', cols: [{ h: 'N° de série', t: 's' }, { h: 'Modèle', t: 's' }, { h: 'Couleur', t: 's' }, { h: 'Dépôt', t: 's' }, { h: 'Propriétaire', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Client', t: 's' }, { h: 'Vente', t: 's' }, { h: "Prix d'achat", t: 'n' }, { h: 'Prix de vente', t: 'n' }, { h: "Date d'entrée", t: 'd' }, { h: 'Note', t: 's' }],
      rows: units.map((u) => { const s = scSale(u); return [u.serial, scUnitModelName(u), u.color || '', scDepotName(u.depotId), scOwner(u), s ? 'Vendu' : 'En stock', s ? scClientName(s.clientId) : '', s?.number || '', num(u.buyPrice), s ? num(s.lines.find((l) => l.unitId === u.id)?.price) : '', u.inDate || '', u.note || '']; }) },
    { name: 'Stock par dépôt', cols: [{ h: 'Modèle', t: 's' }, ...depots.map((d) => ({ h: d.name, t: 'n' })), { h: 'Total', t: 'n' }],
      rows: models.map((x) => [scModelName(x), ...depots.map((d) => st.filter((u) => u.modelId === x.id && u.depotId === d.id).length), st.filter((u) => u.modelId === x.id).length]),
      foot: ['Total', ...depots.map((d) => st.filter((u) => u.depotId === d.id).length), st.length] },
    { name: 'Ventes', cols: [{ h: 'N°', t: 's' }, { h: 'Date', t: 'd' }, { h: 'Client', t: 's' }, { h: 'Scooters', t: 's' }, { h: 'Total', t: 'n' }, { h: 'Payé', t: 'n' }, { h: 'Reste', t: 'n' }, { h: 'Statut', t: 's' }],
      rows: sales.map((s) => [s.number, s.date, scClientName(s.clientId), s.lines.map((l) => byId(db.scUnits, l.unitId)?.serial || '').join(', '), scSaleTotal(s), scSalePaid(s), scSaleRest(s), scSaleStatus(s)[0]]),
      foot: ['Total', '', '', '', round2(sum(sales, scSaleTotal)), round2(sum(sales, scSalePaid)), round2(sum(sales, scSaleRest)), ''] },
    { name: 'Paiements', cols: [{ h: 'Date', t: 'd' }, { h: 'Vente', t: 's' }, { h: 'Client', t: 's' }, { h: 'Portefeuille', t: 's' }, { h: 'Montant', t: 'n' }, { h: 'Note', t: 's' }],
      rows: db.transactions.filter((t) => t.scSaleId).sort(sortAsc).map((t) => { const s = byId(db.scSales, t.scSaleId); return [t.date, s?.number || '', s ? scClientName(s.clientId) : '', byId(db.wallets, t.walletId)?.name || '', num(t.amount), t.note || '']; }) },
    { name: 'Transferts', cols: [{ h: 'Date', t: 'd' }, { h: 'Depuis', t: 's' }, { h: 'Vers', t: 's' }, { h: 'Nombre', t: 'n' }, { h: 'N° de série', t: 's' }, { h: 'Note', t: 's' }],
      rows: [...db.scMoves].sort(sortAsc).map((m) => [m.date, scDepotName(m.fromId), scDepotName(m.toId), m.unitIds.length, m.unitIds.map((x) => byId(db.scUnits, x)?.serial || '').join(', '), m.note || '']) },
  ]);
}

/* --------------------------- Routes, espace, actions --------------------------- */
Object.assign(ROUTES, {
  scoot: viewScoot,
  'scoot-units': viewScootUnits,
  'scoot-unit': (id) => viewScootUnit(id),
  'scoot-depots': viewScootDepots,
  'scoot-models': viewScootModels,
  'scoot-moves': viewScootMoves,
  'scoot-sales': viewScootSales,
  'scoot-clients': viewScootClients,
});
SECTIONS.scoot = {
  name: 'Stock', sub: 'Scooters par n° de série : dépôts, propriétaires, transferts, ventes et paiements des clients', icon: 'scooter', home: 'scoot',
  nav: [['scoot', 'Tableau de bord', 'home'], ['scoot-units', 'Scooters', 'scooter'], ['scoot-depots', 'Dépôts', 'house'], ['scoot-moves', 'Transferts', 'swap'], ['scoot-sales', 'Ventes', 'cart'], ['scoot-clients', 'Clients & paiements', 'users'], ['scoot-models', 'Modèles', 'layers'], ['settings', 'Paramètres', 'settings']],
  bottom: [['scoot', 'Accueil', 'home'], ['scoot-units', 'Scooters', 'scooter'], ['scoot-sales', 'Ventes', 'cart'], ['scoot-clients', 'Clients', 'users']],
  stat: () => `${db.scUnits.filter(scInStock).length} scooter(s) en stock · reste à encaisser ${moneyTxt(sum(db.scSales, (s) => Math.max(0, scSaleRest(s))))}`,
};
SECTION_KEYS.push('scoot');

IO_CFG.scooters = SCOOT_IO;
for (const r of ['scoot', 'scoot-units', 'scoot-depots', 'scoot-models', 'scoot-moves', 'scoot-sales', 'scoot-clients']) ioWrapRoute(r, 'scImport', 'scExport');
Object.assign(ACTIONS, {
  scAddUnits: (d) => scAddUnitsForm({ depotId: d.depot }),
  scEditUnit: (d) => scUnitForm(d.id),
  scDeleteUnit: (d) => scDeleteUnit(d.id),
  scTransfer: (d) => scTransferForm({ from: d.from, unit: d.unit }),
  scDeleteMove: (d) => scDeleteMove(d.id),
  scDepot: (d) => scDepotForm(d.id),
  scDeleteDepot: (d) => { const x = byId(db.depots, d.id); if (!x || !confirmDelete(`le dépôt « ${x.name} »`)) return; db.depots = db.depots.filter((y) => y.id !== d.id); closeModal(); commit(); },
  scModel: (d) => scModelForm(d.id),
  scDeleteModel: (d) => { const x = byId(db.scModels, d.id); if (!x || !confirmDelete(`le modèle « ${scModelName(x)} »`)) return; db.scModels = db.scModels.filter((y) => y.id !== d.id); closeModal(); commit(); },
  scFilter: (d) => { ui.scd = d.d || ''; ui.scm = d.m || ''; ui.scs = 'stock'; ui.scq = ''; ui.sco = ''; go('#/scoot-units'); },
  scNewSale: () => scSaleForm(),
  scSellUnit: (d) => scSaleForm(null, { unitIds: [d.id] }),
  scEditSale: (d) => scSaleForm(d.id),
  scViewSale: (d) => scSaleView(d.id),
  scPay: (d) => scPayForm(d.id),
  scDeletePay: (d) => scDeletePay(d.id),
  scDeleteSale: (d) => scDeleteSale(d.id),
  scClientPay: (d) => scClientPayForm(d.id),
  scClientSales: (d) => { ui.ssq = d.id ? scClientName(d.id) : 'Client comptoir'; ui.sss = ''; ui.ssm = ''; go('#/scoot-sales'); },
  scImport: () => ioWizard(SCOOT_IO),
  scExport: () => scootExport(),
});
if (typeof current !== 'undefined' && current) render();
