'use strict';
/* =====================================================================
   ReSale — espace « Logistique » : véhicules de l'entreprise.
   - Véhicules (immatriculation, chauffeur, kilométrage, intervalle de vidange).
   - Frais & entretien : assurance du véhicule, assurance marchandise, contrôle technique,
     scanner (diagnostic), vignette, vidange, réparation, lavage, carburant, autres frais.
     Chaque frais peut être enregistré dans la trésorerie (catégorie « Véhicules & logistique »).
   - Échéances (délais) : fin d'assurance, vignette, contrôle, prochain scanner, prochaine vidange
     (date ou kilométrage) → alertes « expiré » / « bientôt ».
   - Déplacements : lieu, motif, chauffeur, distance, frais, payé / non payé.
   ===================================================================== */

ICONS.car = 'M3 13l2.5-6h13L21 13v5H3zM3 13h18M6.5 18v2.5M17.5 18v2.5M7 15.5h.01M17 15.5h.01';
ICONS.pin = 'M12 21s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12zM12 11a2 2 0 100-4 2 2 0 000 4z';
ICONS.clock = 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 3';
ICONS.shield = 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z';
ICONS.drop = 'M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z';

/* ------------------------------ Outils communs ------------------------------ */
// Dates ISO (aaaa-mm-jj) sans décalage horaire
const dAdd = (iso, y = 0, m = 0, d = 0) => { const [Y, M, D] = String(iso || today()).split('-').map(Number); return new Date(Date.UTC(Y + y, M - 1 + m, D + d)).toISOString().slice(0, 10); };
const dDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const fmtInt = (n) => Math.round(num(n)).toLocaleString('fr-FR');
const fmtKm = (n) => `${fmtInt(n)} km`;
const datalist = (id, values) => `<datalist id="${id}">${[...new Set(values.map((x) => String(x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
// Catégorie de dépense créée à la demande (id fixe : même catégorie sur tous les appareils)
function spaceExpCat(topId, topName, subId, subName) {
  let top = byId(db.expenseCats, topId);
  if (!top) { top = { id: topId, name: topName, parentId: '', order: Math.max(-1, ...expenseTopCats().map((c) => c.order ?? 0)) + 1 }; db.expenseCats.push(top); }
  let sub = null;
  if (subId) {
    sub = byId(db.expenseCats, subId);
    if (!sub) { sub = { id: subId, name: subName, parentId: topId, order: db.expenseCats.filter((c) => c.parentId === topId).length }; db.expenseCats.push(sub); }
  }
  return { expCat: top.id, expSub: sub?.id || '', category: expenseLabel(top.id, sub?.id || '') };
}
// Mouvement de trésorerie lié à une fiche (rec.txId) : créé, mis à jour ou supprimé
function spaceSyncTx(rec, { on, walletId, amount, date, note, cat, link }) {
  const old = rec.txId ? byId(db.transactions, rec.txId) : null;
  if (!on || !walletId || !(round2(num(amount)) > 0)) {
    if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id);
    rec.txId = ''; return;
  }
  const t = { date: date || today(), type: 'out', walletId, amount: round2(num(amount)), note, ...cat, ...link };
  if (old) Object.assign(old, t);
  else { addTx(t); rec.txId = db.transactions[db.transactions.length - 1].id; }
}
const cashBlock = (tx, checked) => `<div class="f-cash full">
    <label class="check"><input type="checkbox" name="inTreasury" ${checked ? 'checked' : ''}> Enregistrer dans la trésorerie (dépense)</label>
    <div class="f-wallet">${field('Payé depuis', sel('walletId', walletOpts(), tx?.walletId || db.wallets[0]?.id))}</div>
  </div>`;
const bindCash = (form) => { const u = () => { $('.f-wallet', form).hidden = !form.elements.inTreasury.checked; }; form.elements.inTreasury.addEventListener('change', u); u(); };

/* ------------------------------ Données ------------------------------ */
const VEHICLE_TYPES = { car: 'Voiture', van: 'Utilitaire', truck: 'Camion', moto: 'Moto', other: 'Autre' };
// due : crée une échéance ; endL : libellé de la date d'échéance ; dflt : échéance proposée ; fleet : peut concerner toute la flotte
const VOPS = {
  insurance: { label: 'Assurance véhicule', cls: 'info', sk: 'assur', due: true, required: true, endL: "Assurance valable jusqu'au", dflt: (d) => dAdd(d, 1, 0, -1), prov: 'Assureur' },
  cargo: { label: 'Assurance marchandise', cls: 'info', sk: 'assur', due: true, fleet: true, endL: "Assurance valable jusqu'au", dflt: (d) => dAdd(d, 1, 0, -1), prov: 'Assureur' },
  control: { label: 'Contrôle technique', cls: 'info', sk: 'ctrl', due: true, endL: 'Prochain contrôle le', dflt: (d) => dAdd(d, 1), prov: 'Centre de contrôle', km: true },
  scanner: { label: 'Scanner (diagnostic)', cls: '', sk: 'ctrl', due: true, endL: 'Prochain scanner le', prov: 'Garage / centre', km: true },
  vignette: { label: 'Vignette', cls: 'warn', sk: 'vign', due: true, required: true, endL: "Vignette valable jusqu'au", dflt: (d) => dAdd(d, 1, 0, -1), prov: '' },
  oil: { label: 'Vidange', cls: 'ok', sk: 'vid', due: true, endL: 'Prochaine vidange au plus tard le', dflt: (d) => dAdd(d, 0, 6), prov: 'Garage', km: true, nextKm: true },
  repair: { label: 'Réparation', cls: 'bad', sk: 'rep', prov: 'Garage / mécanicien', km: true },
  wash: { label: 'Lavage', cls: '', sk: 'lav', prov: 'Station de lavage' },
  fuel: { label: 'Carburant', cls: '', sk: 'carb', prov: 'Station', km: true },
  other: { label: 'Autre frais', cls: '', sk: 'div', fleet: true, prov: 'Prestataire' },
};
const LOGI_SUBS = { assur: 'Assurances', ctrl: 'Contrôle technique & scanner', vign: 'Vignettes', vid: 'Vidanges & entretien', rep: 'Réparations', lav: 'Lavage', carb: 'Carburant', dep: 'Déplacements', div: 'Divers' };
const logiCat = (sk) => spaceExpCat('ec-logi', 'Véhicules & logistique', `ec-logi-${sk}`, LOGI_SUBS[sk]);
const LOGI_ALERT_DAYS = 30, LOGI_ALERT_KM = 1000;

const vLabel = (v) => (v ? `${v.name}${v.plate ? ` (${v.plate})` : ''}` : 'Toute la flotte');
const vName = (id) => (id ? vLabel(byId(db.vehicles, id)) || '(supprimé)' : 'Toute la flotte');
const vLink = (id) => (id && byId(db.vehicles, id) ? `<a href="#/logi-vehicle/${id}">${esc(vName(id))}</a>` : `<span class="muted">${esc(vName(id))}</span>`);
const activeVehicles = () => db.vehicles.filter((v) => v.active !== false).sort(byName);
const byDateDesc = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);
const plateKey = (s) => norm(s).replace(/[^a-z0-9]/g, '');
const findVehicle = (s) => { const k = plateKey(s), n = norm(String(s || '').trim()); return k ? db.vehicles.find((v) => (v.plate && plateKey(v.plate) === k) || norm(v.name).trim() === n || norm(vLabel(v)) === n) : null; };
const vOps = (id) => db.vehicleOps.filter((o) => o.vehicleId === id);
const yearOf = (d) => String(d || '').slice(0, 4);

/* ------------------------------ Échéances ------------------------------ */
// Pour chaque véhicule actif (et la flotte), le dernier frais de chaque type à échéance.
// level : 3 = expiré, 2 = bientôt, 1 = jamais enregistré, 0 = à jour
function logiDeadlines({ vehicleId } = {}) {
  const t0 = today(), out = [];
  const act = new Set(activeVehicles().map((v) => v.id));
  for (const [type, T] of Object.entries(VOPS)) {
    if (!T.due) continue;
    const ops = db.vehicleOps.filter((o) => o.type === type);
    const owners = new Set(ops.map((o) => o.vehicleId || '').filter((id) => !id || act.has(id)));
    if (T.required) act.forEach((id) => owners.add(id));
    for (const vid of owners) {
      if (vehicleId !== undefined && vid !== vehicleId) continue;
      const last = ops.filter((o) => (o.vehicleId || '') === vid).sort(byDateDesc)[0];
      const v = vid ? byId(db.vehicles, vid) : null;
      if (!last) { out.push({ type, vehicleId: vid, level: 1, text: 'Jamais enregistrée', sort: -1e6 }); continue; }
      if (!last.end && !last.nextKm) continue;
      let level = 0, parts = [], sort = 1e9;
      if (last.end) {
        const days = dDiff(t0, last.end); sort = days;
        if (days < 0) { level = 3; parts.push(`expirée depuis ${-days} j (${fmtDate(last.end)})`); }
        else if (days <= LOGI_ALERT_DAYS) { level = 2; parts.push(days === 0 ? "aujourd'hui" : `dans ${days} j (${fmtDate(last.end)})`); }
        else parts.push(`le ${fmtDate(last.end)}`);
      }
      if (last.nextKm && v) {
        const left = round2(num(last.nextKm) - num(v.km));
        if (left <= 0) { level = 3; parts.push(`dépassée de ${fmtKm(-left)}`); sort = Math.min(sort, -1); }
        else if (left <= LOGI_ALERT_KM) { level = Math.max(level, 2); parts.push(`dans ${fmtKm(left)}`); sort = Math.min(sort, 0); }
        else parts.push(`à ${fmtKm(last.nextKm)}`);
      }
      out.push({ type, vehicleId: vid, level, text: parts.join(' · '), sort, op: last });
    }
  }
  return out.sort((a, b) => b.level - a.level || a.sort - b.sort);
}
const DUE_BADGE = { 3: ['bad', 'Expiré'], 2: ['warn', 'Bientôt'], 1: ['warn', 'Manquant'], 0: ['ok', 'À jour'] };
const dueBadge = (x) => `<span class="badge ${DUE_BADGE[x.level][0]}">${DUE_BADGE[x.level][1]}</span>`;
function dueRows(list, { showVehicle = true } = {}) {
  return list.map((x) => `<tr>
    ${td('', `${showVehicle ? `${vLink(x.vehicleId)} · ` : ''}${esc(VOPS[x.type].label)}`, 'td-main')}
    ${td('État', dueBadge(x))}
    ${td('Échéance', esc(x.text))}
    ${td('', `<button class="btn sm" data-action="vop" data-type="${x.type}" data-veh="${x.vehicleId}">${icon('plus')} ${x.level === 1 ? 'Enregistrer' : 'Renouveler'}</button>`, 'td-actions')}</tr>`);
}

/* ------------------------------ Vues ------------------------------ */
function logiQuick() {
  return `<div class="quick quick-4">
    <button class="btn primary" data-action="vop" data-type="repair">${icon('plus')} Nouveau frais</button>
    <button class="btn" data-action="vop" data-type="oil">${icon('drop')} Vidange</button>
    <button class="btn" data-action="trip">${icon('pin')} Déplacement</button>
    <button class="btn" data-action="vop" data-type="insurance">${icon('shield')} Assurance</button>
  </div>`;
}
const vCost = (id, y) => sum(db.vehicleOps.filter((o) => o.vehicleId === id && (!y || yearOf(o.date) === y)), (o) => num(o.amount)) + sum(db.trips.filter((t) => t.vehicleId === id && (!y || yearOf(t.date) === y)), (t) => num(t.cost));
function vehicleRows(list) {
  const dl = logiDeadlines(), y = today().slice(0, 4);
  return list.map((v) => {
    const mine = dl.filter((x) => x.vehicleId === v.id), worst = mine[0];
    return `<tr class="clickable" data-action="go" data-href="#/logi-vehicle/${v.id}">
      ${td('', `${esc(v.name)}${v.plate ? ` <span class="plate">${esc(v.plate)}</span>` : ''}${v.active === false ? ' <span class="badge">inactif</span>' : ''}`, 'td-main')}
      ${td('Chauffeur', esc(v.driver || '—'))}
      ${td('Kilométrage', v.km ? fmtKm(v.km) : '—', 'num')}
      ${td('Échéances', worst && worst.level ? `${dueBadge(worst)} <span class="small">${esc(VOPS[worst.type].label)}</span>${mine.filter((x) => x.level).length > 1 ? ` <span class="muted small">+${mine.filter((x) => x.level).length - 1}</span>` : ''}` : '<span class="badge ok">À jour</span>')}
      ${td(`Frais ${y}`, money(vCost(v.id, y)), 'num')}
      ${td('', btnI('vop', 'plus', 'Ajouter un frais', `data-veh="${v.id}" data-type="repair"`) + btnI('editVehicle', 'edit', 'Modifier', `data-id="${v.id}"`), 'td-actions')}</tr>`;
  });
}

function viewLogi() {
  const vs = activeVehicles(), m = today().slice(0, 7), y = m.slice(0, 4);
  const dl = logiDeadlines(), alerts = dl.filter((x) => x.level);
  const costM = sum(db.vehicleOps.filter((o) => o.date.startsWith(m)), (o) => num(o.amount)) + sum(db.trips.filter((t) => t.date.startsWith(m)), (t) => num(t.cost));
  const costY = sum(db.vehicleOps.filter((o) => o.date.startsWith(y)), (o) => num(o.amount)) + sum(db.trips.filter((t) => t.date.startsWith(y)), (t) => num(t.cost));
  const unpaid = db.trips.filter((t) => !t.paid);
  const html = `
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Frais du mois</div><div class="value">${money(costM)}</div><div class="sub">${esc(fmtMonth(m))} · année : ${money(costY)}</div></div>
      <div class="card kpi"><div class="label">Véhicules actifs</div><div class="value">${vs.length}</div><div class="sub">${vs.length ? `${fmtKm(sum(vs, (v) => num(v.km)))} au total` : 'aucun véhicule'}</div></div>
      <div class="card kpi"><div class="label">Échéances</div><div class="value ${dl.some((x) => x.level === 3) ? 'neg' : ''}">${alerts.length}</div><div class="sub">${dl.filter((x) => x.level === 3).length} expirée(s) · ${dl.filter((x) => x.level === 2).length} bientôt</div></div>
      <div class="card kpi"><div class="label">Déplacements non payés</div><div class="value ${unpaid.length ? 'neg' : ''}">${money(sum(unpaid, (t) => num(t.cost)))}</div><div class="sub">${unpaid.length} déplacement(s)</div></div>
    </div>
    ${dl.some((x) => x.level === 3) ? `<div class="banner warn">${icon('alert')}<span>${dl.filter((x) => x.level === 3).length} échéance(s) dépassée(s) : assurance, vignette, vidange…</span><a class="btn sm" href="#/logi-due">Voir</a></div>` : ''}
    ${logiQuick()}
    ${alerts.length ? `<div class="card section"><div class="section-head"><h3>Échéances à surveiller</h3><a class="small" href="#/logi-due">Toutes les échéances →</a></div>
      ${table(['Véhicule / échéance', 'État', 'Date', ''], dueRows(alerts.slice(0, 8)))}</div>` : ''}
    <div class="card section"><div class="section-head"><h3>Véhicules</h3><a class="small" href="#/logi-vehicles">Tous les véhicules →</a></div>
      ${vs.length ? table(['Véhicule', 'Chauffeur', 'Kilométrage#', 'Échéances', `Frais ${y}#`, ''], vehicleRows(vs)) : empty('car', 'Aucun véhicule pour le moment.', `<button class="btn primary" data-action="editVehicle">${icon('plus')} Ajouter un véhicule</button>`)}
    </div>`;
  return { title: 'Logistique', html, actions: `<button class="btn primary" data-action="editVehicle">${icon('plus')}<span class="lbl">Véhicule</span></button>` };
}

function viewLogiVehicles() {
  ui.lvq ??= ''; ui.lva ??= 'active';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Nom, immatriculation, chauffeur…" data-filter="lvq" value="${esc(ui.lvq)}">
      <select data-filter="lva">${opts([['active', 'Actifs'], ['inactive', 'Inactifs'], ['', 'Tous']], ui.lva)}</select>
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.lvq);
    const rows = db.vehicles.filter((v) => (!ui.lva || (ui.lva === 'active') === (v.active !== false)) && (!q || norm(`${v.name} ${v.plate} ${v.driver} ${v.brand}`).includes(q))).sort(byName);
    if (!db.vehicles.length) return empty('car', 'Aucun véhicule pour le moment.', `<button class="btn primary" data-action="editVehicle">${icon('plus')} Ajouter un véhicule</button>`);
    if (!rows.length) return empty('eye', 'Aucun résultat.');
    const y = today().slice(0, 4);
    return table(['Véhicule', 'Chauffeur', 'Kilométrage#', 'Échéances', `Frais ${y}#`, ''], vehicleRows(rows), `<tfoot><tr>${td('', `${rows.length} véhicule(s)`, 'td-main')}${td('', '')}${td('', '')}${td('', '')}${td(`Frais ${y}`, money(sum(rows, (v) => vCost(v.id, y))), 'num')}${td('', '')}</tr></tfoot>`);
  };
  return { title: 'Véhicules', html, list, actions: `<button class="btn primary" data-action="editVehicle">${icon('plus')}<span class="lbl">Véhicule</span></button>` };
}

function vopRows(ops, { showVehicle = true } = {}) {
  return ops.map((o) => {
    const T = VOPS[o.type] || { label: o.type, cls: '' };
    const w = o.txId ? byId(db.wallets, byId(db.transactions, o.txId)?.walletId)?.name : '';
    const det = [o.provider, o.ref && `n° ${o.ref}`, o.km && fmtKm(o.km), o.note].filter(Boolean).map(esc).join(' · ');
    return `<tr>
      ${td('', `${fmtDate(o.date)}${showVehicle ? ` · ${vLink(o.vehicleId)}` : ''}`, 'td-main')}
      ${td('Frais', `<span class="badge ${T.cls}">${esc(T.label)}</span>${det ? ` <span class="muted small">— ${det}</span>` : ''}`)}
      ${td('Échéance', [o.end && fmtDate(o.end), o.nextKm && fmtKm(o.nextKm)].filter(Boolean).join(' · ') || '<span class="muted small">—</span>')}
      ${td('Trésorerie', w ? esc(w) : '<span class="muted small">—</span>')}
      ${td('Montant', money(o.amount), 'num')}
      ${td('', btnI('editVop', 'edit', 'Modifier', `data-id="${o.id}"`) + btnI('deleteVop', 'trash', 'Supprimer', `data-id="${o.id}"`, 'danger'), 'td-actions')}</tr>`;
  });
}
function tripRows(trips, { showVehicle = true } = {}) {
  return trips.map((t) => `<tr>
    ${td('', `${fmtDate(t.date)}${showVehicle ? ` · ${vLink(t.vehicleId)}` : ''}`, 'td-main')}
    ${td('Lieu', `<b>${esc(t.dest)}</b>${t.purpose ? ` <span class="muted small">— ${esc(t.purpose)}</span>` : ''}`)}
    ${td('Chauffeur', esc(t.driver || '—'))}
    ${td('Distance', t.distance ? fmtKm(t.distance) : '—', 'num')}
    ${td('Frais', money(t.cost), 'num')}
    ${td('Statut', t.paid ? `<span class="badge ok">Payé</span>${t.paidDate ? ` <span class="muted small">${fmtDate(t.paidDate)}</span>` : ''}` : `<span class="badge bad">Non payé</span> <button class="btn sm ok" data-action="tripPay" data-id="${t.id}">${icon('pay')} Payer</button>`)}
    ${td('', btnI('trip', 'edit', 'Modifier', `data-id="${t.id}"`) + btnI('deleteTrip', 'trash', 'Supprimer', `data-id="${t.id}"`, 'danger'), 'td-actions')}</tr>`);
}

function viewVehicle(id) {
  const v = byId(db.vehicles, id);
  if (!v) return { title: 'Véhicule', html: empty('eye', 'Véhicule introuvable.', '<a class="btn" href="#/logi-vehicles">Retour</a>') };
  const y = today().slice(0, 4), ops = vOps(id).sort(byDateDesc), trips = db.trips.filter((t) => t.vehicleId === id).sort(byDateDesc);
  const dl = logiDeadlines({ vehicleId: id }), unpaid = trips.filter((t) => !t.paid);
  const btn = (type, ic, cls = '') => `<button class="btn ${cls}" data-action="vop" data-type="${type}" data-veh="${id}">${icon(ic)} ${esc(VOPS[type].label)}</button>`;
  const html = `
    <p><a href="#/logi-vehicles" class="small">← Véhicules</a></p>
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Frais ${y}</div><div class="value">${money(vCost(id, y))}</div><div class="sub">depuis le début : ${money(vCost(id))}</div></div>
      <div class="card kpi"><div class="label">Kilométrage</div><div class="value">${v.km ? fmtKm(v.km) : '—'}</div><div class="sub">vidange tous les ${fmtKm(v.oilKm || 10000)}</div></div>
      <div class="card kpi"><div class="label">Échéances</div><div class="value ${dl.some((x) => x.level === 3) ? 'neg' : ''}">${dl.filter((x) => x.level).length}</div><div class="sub">à renouveler / surveiller</div></div>
      <div class="card kpi"><div class="label">Déplacements non payés</div><div class="value ${unpaid.length ? 'neg' : ''}">${money(sum(unpaid, (t) => num(t.cost)))}</div><div class="sub">${trips.length} déplacement(s) au total</div></div>
    </div>
    <div class="actions-row emp-actions">
      ${btn('oil', 'drop', 'primary')}${btn('insurance', 'shield')}${btn('vignette', 'receipt')}${btn('control', 'check')}${btn('scanner', 'eye')}${btn('repair', 'tool')}${btn('wash', 'drop')}${btn('fuel', 'coins')}
      <button class="btn" data-action="trip" data-veh="${id}">${icon('pin')} Déplacement</button>
    </div>
    <div class="card section emp-fiche"><h3>Fiche</h3>
      <dl class="info-list">
        <dt>Immatriculation</dt><dd>${esc(v.plate || '—')}</dd>
        <dt>Type</dt><dd>${esc(VEHICLE_TYPES[v.type] || '—')}${v.brand ? ` · ${esc(v.brand)}` : ''}${v.year ? ` · ${esc(v.year)}` : ''}</dd>
        <dt>Chauffeur</dt><dd>${esc(v.driver || '—')}</dd>
        <dt>Statut</dt><dd>${v.active === false ? 'Inactif' : 'Actif'}</dd>
        ${v.note ? `<dt>Note</dt><dd>${esc(v.note)}</dd>` : ''}
      </dl>
      <div class="actions-row"><button class="btn" data-action="editVehicle" data-id="${id}">${icon('edit')} Modifier la fiche</button></div>
    </div>
    <div class="card section"><h3>Échéances</h3>
      ${dl.length ? table(['Échéance', 'État', 'Date', ''], dueRows(dl, { showVehicle: false })) : '<p class="muted small">Aucune échéance enregistrée.</p>'}
    </div>
    <div class="card section"><h3>Frais & entretien</h3>
      ${ops.length ? table(['Date', 'Frais', 'Échéance', 'Trésorerie', 'Montant#', ''], vopRows(ops, { showVehicle: false })) : '<p class="muted small">Aucun frais pour le moment.</p>'}
    </div>
    <div class="card section"><h3>Déplacements</h3>
      ${trips.length ? table(['Date', 'Lieu', 'Chauffeur', 'Distance#', 'Frais#', 'Statut', ''], tripRows(trips, { showVehicle: false })) : '<p class="muted small">Aucun déplacement pour le moment.</p>'}
    </div>`;
  return { title: vLabel(v), html, actions: `<button class="btn primary" data-action="vop" data-type="repair" data-veh="${id}">${icon('plus')}<span class="lbl">Frais</span></button>` };
}

function viewLogiCosts() {
  ui.lcq ??= ''; ui.lct ??= ''; ui.lcv ??= ''; ui.lcm ??= '';
  const html = `${logiQuick()}<div class="toolbar">
      <input class="search" type="search" placeholder="Prestataire, n°, note…" data-filter="lcq" value="${esc(ui.lcq)}">
      <select data-filter="lct">${opts([['', 'Tous les frais'], ...Object.entries(VOPS).map(([k, v]) => [k, v.label])], ui.lct)}</select>
      <select data-filter="lcv">${opts([['', 'Tous les véhicules'], ['-', 'Toute la flotte'], ...db.vehicles.slice().sort(byName).map((v) => [v.id, vLabel(v)])], ui.lcv)}</select>
      <input type="month" data-filter="lcm" value="${esc(ui.lcm)}" title="Mois">
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.lcq);
    const rows = db.vehicleOps.filter((o) => (!ui.lct || o.type === ui.lct) && (!ui.lcv || (ui.lcv === '-' ? !o.vehicleId : o.vehicleId === ui.lcv)) && (!ui.lcm || o.date.startsWith(ui.lcm))
      && (!q || norm(`${vName(o.vehicleId)} ${o.provider} ${o.ref} ${o.note}`).includes(q))).sort(byDateDesc);
    if (!db.vehicleOps.length) return empty('receipt', 'Aucun frais pour le moment.');
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const by = Object.keys(VOPS).map((k) => [k, sum(rows.filter((o) => o.type === k), (o) => num(o.amount))]).filter(([, s]) => s > 0);
    const chips = `<div class="chips"><div class="chip">Total<b>${money(sum(rows, (o) => num(o.amount)))}</b></div>${by.map(([k, s]) => `<div class="chip">${esc(VOPS[k].label)}<b>${money(s)}</b></div>`).join('')}</div>`;
    return chips + table(['Date / véhicule', 'Frais', 'Échéance', 'Trésorerie', 'Montant#', ''], vopRows(rows));
  };
  return { title: 'Frais & entretien', html, list, actions: `<button class="btn primary" data-action="vop" data-type="repair">${icon('plus')}<span class="lbl">Frais</span></button>` };
}

function viewLogiTrips() {
  ui.ltq ??= ''; ui.ltp ??= ''; ui.ltv ??= ''; ui.ltm ??= '';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Lieu, motif, chauffeur…" data-filter="ltq" value="${esc(ui.ltq)}">
      <select data-filter="ltp">${opts([['', 'Payés et non payés'], ['no', 'Non payés'], ['yes', 'Payés']], ui.ltp)}</select>
      <select data-filter="ltv">${opts([['', 'Tous les véhicules'], ...db.vehicles.slice().sort(byName).map((v) => [v.id, vLabel(v)])], ui.ltv)}</select>
      <input type="month" data-filter="ltm" value="${esc(ui.ltm)}" title="Mois">
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.ltq);
    const rows = db.trips.filter((t) => (!ui.ltp || (ui.ltp === 'yes') === !!t.paid) && (!ui.ltv || t.vehicleId === ui.ltv) && (!ui.ltm || t.date.startsWith(ui.ltm))
      && (!q || norm(`${t.dest} ${t.purpose} ${t.driver} ${t.note} ${vName(t.vehicleId)}`).includes(q))).sort(byDateDesc);
    if (!db.trips.length) return empty('pin', 'Aucun déplacement pour le moment.', `<button class="btn primary" data-action="trip">${icon('plus')} Nouveau déplacement</button>`);
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const paid = rows.filter((t) => t.paid), unpaid = rows.filter((t) => !t.paid);
    const chips = `<div class="chips"><div class="chip">Déplacements<b>${rows.length}</b></div><div class="chip">Distance<b>${fmtKm(sum(rows, (t) => num(t.distance)))}</b></div><div class="chip">Frais<b>${money(sum(rows, (t) => num(t.cost)))}</b></div><div class="chip">Payé<b class="pos">${money(sum(paid, (t) => num(t.cost)))}</b></div><div class="chip">Non payé<b class="neg">${money(sum(unpaid, (t) => num(t.cost)))}</b></div></div>`;
    return chips + table(['Date / véhicule', 'Lieu', 'Chauffeur', 'Distance#', 'Frais#', 'Statut', ''], tripRows(rows));
  };
  return { title: 'Déplacements', html, list, actions: `<button class="btn primary" data-action="trip">${icon('plus')}<span class="lbl">Déplacement</span></button>` };
}

function viewLogiDue() {
  const dl = logiDeadlines();
  const html = `<p class="muted small">Dernière assurance, vignette, contrôle technique, scanner et vidange de chaque véhicule actif. « Bientôt » = moins de ${LOGI_ALERT_DAYS} jours ou ${fmtKm(LOGI_ALERT_KM)}.</p>
    <div class="chips"><div class="chip">Expirées<b class="${dl.some((x) => x.level === 3) ? 'neg' : ''}">${dl.filter((x) => x.level === 3).length}</b></div><div class="chip">Bientôt<b>${dl.filter((x) => x.level === 2).length}</b></div><div class="chip">Jamais enregistrées<b>${dl.filter((x) => x.level === 1).length}</b></div><div class="chip">À jour<b class="pos">${dl.filter((x) => !x.level).length}</b></div></div>
    ${dl.length ? `<div class="card section">${table(['Véhicule / échéance', 'État', 'Date', ''], dueRows(dl))}</div>` : empty('clock', 'Aucune échéance : ajoutez un véhicule puis son assurance, sa vignette, sa vidange…', `<button class="btn primary" data-action="editVehicle">${icon('plus')} Ajouter un véhicule</button>`)}`;
  return { title: 'Échéances', html };
}

Object.assign(ROUTES, {
  logi: viewLogi,
  'logi-vehicles': viewLogiVehicles,
  'logi-vehicle': (id) => viewVehicle(id),
  'logi-costs': viewLogiCosts,
  'logi-trips': viewLogiTrips,
  'logi-due': viewLogiDue,
});

/* ------------------------------ Formulaires ------------------------------ */
function vehicleForm(id) {
  const v = id ? byId(db.vehicles, id) : null;
  const d = v || { name: '', plate: '', type: 'car', brand: '', year: '', driver: '', km: '', oilKm: 10000, active: true, note: '' };
  const used = v && (vOps(v.id).length || db.trips.some((t) => t.vehicleId === v.id));
  openModal({
    title: v ? 'Modifier le véhicule' : 'Nouveau véhicule',
    body: `<div class="form-grid">
      ${field('Nom du véhicule *', inp('name', d.name, 'required autocomplete="off" placeholder="ex. Partner blanc, Camion 1…"'))}
      ${field('Immatriculation', inp('plate', d.plate, 'placeholder="ex. 01234-120-16" autocomplete="off"'))}
      ${field('Type', sel('type', Object.entries(VEHICLE_TYPES), d.type))}
      ${field('Marque / modèle', inp('brand', d.brand))}
      ${field('Année', numInp('year', d.year, 'min="1950" max="2100"'))}
      ${field('Chauffeur habituel', inp('driver', d.driver, 'list="lgDrivers"'))}
      ${field('Kilométrage actuel', numInp('km', d.km, 'min="0"'))}
      ${field('Vidange tous les (km)', numInp('oilKm', d.oilKm || 10000, 'min="500"'))}
      ${v ? '<label class="check" style="align-self:end"><input type="checkbox" name="active" ' + (d.active !== false ? 'checked' : '') + '> Véhicule actif</label>' : ''}
      ${field('Note', inp('note', d.note), 'full')}
    </div>${datalist('lgDrivers', [...db.employees.filter((e) => e.active !== false).map((e) => e.name), ...db.vehicles.map((x) => x.driver), ...db.trips.map((t) => t.driver)])}`,
    footExtra: v ? `<button type="button" class="btn danger" data-action="deleteVehicle" data-id="${v.id}" ${used ? 'disabled title="Véhicule avec des frais ou des déplacements : désactivez-le plutôt"' : ''}>${icon('trash')} Supprimer</button>` : '',
    onSubmit(f) {
      const name = f.name.trim();
      if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const plate = f.plate.trim().toUpperCase();
      if (plate && db.vehicles.some((x) => x.id !== id && plateKey(x.plate) === plateKey(plate))) { toast('Cette immatriculation existe déjà', 'bad'); return false; }
      const rec = { name, plate, type: f.type, brand: f.brand.trim(), year: f.year, driver: f.driver.trim(), km: num(f.km), oilKm: num(f.oilKm) || 10000, note: f.note, active: v ? f.active === 'on' : true };
      if (v) Object.assign(v, rec); else db.vehicles.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast('Véhicule enregistré');
    },
  });
}

function vopForm({ id, type, vehicleId } = {}) {
  const o = id ? byId(db.vehicleOps, id) : null;
  if (o) { type = o.type; vehicleId = o.vehicleId; }
  type = VOPS[type] ? type : 'repair';
  const vs = (o ? db.vehicles.slice() : activeVehicles()).sort(byName);
  if (!vs.length && !VOPS[type].fleet) return toast("Ajoutez d'abord un véhicule", 'warn');
  const tx = o?.txId ? byId(db.transactions, o.txId) : null;
  const d = o || { date: today(), amount: '', end: '', km: '', nextKm: '', provider: '', ref: '', note: '' };
  const vDef = vehicleId != null ? vehicleId : vs.length === 1 ? vs[0].id : '';
  openModal({
    title: o ? 'Modifier le frais' : VOPS[type].label,
    body: `<div class="form-grid">
      ${field('Véhicule', sel('vehicleId', [['', '— Toute la flotte —'], ...vs.map((v) => [v.id, vLabel(v)])], vDef), 'full')}
      ${field('Type de frais', sel('type', Object.entries(VOPS).map(([k, v]) => [k, v.label]), type))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Montant', numInp('amount', d.amount, 'min="0" placeholder="0"'))}
      <div class="f-prov">${field('<span class="lg-prov-l">Prestataire</span>', inp('provider', d.provider, 'list="lgProv" autocomplete="off"'))}</div>
      ${field('N° de police / facture', inp('ref', d.ref))}
      <div class="f-km">${field('Kilométrage au compteur', numInp('km', d.km, 'min="0"'))}</div>
      <div class="f-nkm">${field('Prochaine vidange à (km)', numInp('nextKm', d.nextKm, 'min="0"'))}</div>
      <div class="f-end">${field('<span class="lg-end-l">Échéance</span>', inp('end', d.end, 'type="date"'))}</div>
      ${cashBlock(tx, !o || tx)}
      ${field('Note', inp('note', d.note, 'placeholder="ex. pneus avant, pièce changée…"'), 'full')}
    </div>${datalist('lgProv', db.vehicleOps.map((x) => x.provider))}
    <p class="hint" id="lgHint"></p>`,
    onMount(form) {
      const E = form.elements;
      let endTouched = !!o, nkmTouched = !!o;
      E.end.addEventListener('input', () => { endTouched = true; });
      E.nextKm.addEventListener('input', () => { nkmTouched = true; });
      const upd = () => {
        const T = VOPS[E.type.value], v = byId(db.vehicles, E.vehicleId.value);
        $('.f-km', form).hidden = !T.km;
        $('.f-nkm', form).hidden = !T.nextKm;
        $('.f-end', form).hidden = !T.due;
        $('.f-prov', form).hidden = !T.prov;
        $('.lg-prov-l', form).textContent = T.prov || 'Prestataire';
        $('.lg-end-l', form).textContent = T.endL || 'Échéance';
        if (!o) $('.modal-head h2', modal).textContent = T.label;
        if (!endTouched) E.end.value = T.dflt ? T.dflt(E.date.value || today()) : '';
        if (T.km && !E.km.value && v?.km && !o) E.km.value = v.km;
        if (T.nextKm && !nkmTouched) E.nextKm.value = num(E.km.value) > 0 ? Math.round(num(E.km.value) + num(v?.oilKm || 10000)) : '';
        const last = v || T.fleet ? db.vehicleOps.filter((x) => x.type === E.type.value && (x.vehicleId || '') === (E.vehicleId.value || '') && x.id !== o?.id).sort(byDateDesc)[0] : null;
        $('#lgHint', form).innerHTML = [
          v?.km ? `Compteur actuel : <b>${fmtKm(v.km)}</b>` : '',
          last ? `Dernière fois : ${fmtDate(last.date)}${last.end ? ` → ${fmtDate(last.end)}` : ''}${num(last.amount) ? ` · ${money(last.amount)}` : ''}` : '',
        ].filter(Boolean).join('<br>');
      };
      form.addEventListener('change', (e) => { if (e.target.name === 'type' || e.target.name === 'vehicleId') { if (!o) { endTouched = false; nkmTouched = false; } } upd(); });
      E.km.addEventListener('input', () => { if (VOPS[E.type.value].nextKm && !nkmTouched) upd(); });
      bindCash(form);
      upd();
    },
    onSubmit(f) {
      const T = VOPS[f.type], amount = round2(num(f.amount));
      if (!f.vehicleId && !T.fleet) { toast('Choisissez un véhicule', 'bad'); return false; }
      if (amount < 0) { toast('Montant invalide', 'bad'); return false; }
      if (f.inTreasury && amount > 0 && !f.walletId) { toast('Choisissez un portefeuille', 'bad'); return false; }
      const rec = { vehicleId: f.vehicleId || '', type: f.type, date: f.date || today(), amount, provider: (f.provider || '').trim(), ref: (f.ref || '').trim(), note: f.note,
        km: T.km ? num(f.km) || '' : '', nextKm: T.nextKm ? num(f.nextKm) || '' : '', end: T.due ? f.end || '' : '' };
      let op = o;
      if (op) Object.assign(op, rec); else { op = { id: uid(), createdAt: Date.now(), txId: '', ...rec }; db.vehicleOps.push(op); }
      const v = byId(db.vehicles, op.vehicleId);
      if (v && num(op.km) > num(v.km)) v.km = num(op.km);
      spaceSyncTx(op, { on: !!f.inTreasury, walletId: f.walletId, amount, date: op.date, note: `${T.label} — ${vName(op.vehicleId)}${op.provider ? ` · ${op.provider}` : ''}${op.note ? ` (${op.note})` : ''}`, cat: logiCat(T.sk), link: { logiOpId: op.id } });
      commit(); toast(`${T.label} enregistré(e)${op.txId ? ' (trésorerie mise à jour)' : ''}`);
    },
  });
}

function tripForm({ id, vehicleId } = {}) {
  const t = id ? byId(db.trips, id) : null;
  const vs = (t ? db.vehicles.slice() : activeVehicles()).sort(byName);
  const tx = t?.txId ? byId(db.transactions, t.txId) : null;
  const d = t || { vehicleId: vehicleId ?? (vs.length === 1 ? vs[0].id : ''), date: today(), dest: '', purpose: '', driver: '', distance: '', cost: '', paid: false, paidDate: today(), note: '' };
  openModal({
    title: t ? 'Modifier le déplacement' : 'Nouveau déplacement',
    body: `<div class="form-grid">
      ${field('Véhicule', sel('vehicleId', [['', '— Aucun / autre —'], ...vs.map((v) => [v.id, vLabel(v)])], d.vehicleId))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Lieu / destination *', inp('dest', d.dest, 'required list="lgDest" autocomplete="off" placeholder="ex. Oran, client Benali, dépôt…"'))}
      ${field('Motif / client', inp('purpose', d.purpose, 'placeholder="ex. livraison, achat de marchandise…"'))}
      ${field('Chauffeur', inp('driver', d.driver, 'list="lgDrivers" autocomplete="off"'))}
      ${field('Distance (km)', numInp('distance', d.distance, 'min="0"'))}
      ${field('Frais du déplacement', numInp('cost', d.cost, 'min="0" placeholder="carburant, péage, repas…"'))}
      <div class="full"><label class="check"><input type="checkbox" name="paid" ${d.paid ? 'checked' : ''}> Déplacement payé</label></div>
      <div class="f-paid full form-grid" style="padding:0">
        ${field('Payé le', inp('paidDate', d.paidDate || today(), 'type="date"'))}
        ${cashBlock(tx, !t || tx)}
      </div>
      ${field('Note', inp('note', d.note), 'full')}
    </div>${datalist('lgDest', db.trips.map((x) => x.dest))}${datalist('lgDrivers', [...db.employees.filter((e) => e.active !== false).map((e) => e.name), ...db.vehicles.map((x) => x.driver), ...db.trips.map((x) => x.driver)])}`,
    onMount(form) {
      const E = form.elements;
      const upd = () => { $('.f-paid', form).hidden = !E.paid.checked; };
      E.paid.addEventListener('change', upd);
      E.vehicleId.addEventListener('change', () => { const v = byId(db.vehicles, E.vehicleId.value); if (v?.driver && !E.driver.value) E.driver.value = v.driver; });
      if (!t && !E.driver.value) { const v = byId(db.vehicles, E.vehicleId.value); if (v?.driver) E.driver.value = v.driver; }
      // Frais proposés : ceux du dernier déplacement vers le même lieu
      E.dest.addEventListener('change', () => { if (t || E.cost.value) return; const p = db.trips.filter((x) => norm(x.dest) === norm(E.dest.value)).sort(byDateDesc)[0]; if (p) { E.cost.value = p.cost || ''; if (!E.distance.value) E.distance.value = p.distance || ''; } });
      bindCash(form); upd();
    },
    onSubmit(f) {
      const dest = f.dest.trim(), cost = round2(num(f.cost));
      if (!dest) { toast('Le lieu est obligatoire', 'bad'); return false; }
      if (cost < 0) { toast('Montant invalide', 'bad'); return false; }
      const rec = { vehicleId: f.vehicleId || '', date: f.date || today(), dest, purpose: f.purpose.trim(), driver: f.driver.trim(), distance: num(f.distance) || '', cost, paid: !!f.paid, paidDate: f.paid ? f.paidDate || today() : '', note: f.note };
      let r = t;
      if (r) Object.assign(r, rec); else { r = { id: uid(), createdAt: Date.now(), txId: '', ...rec }; db.trips.push(r); }
      tripSync(r, !!(r.paid && f.inTreasury), f.walletId);
      commit(); toast(`Déplacement enregistré${r.paid ? ' (payé)' : ' (non payé)'}`);
    },
  });
}
function tripSync(r, on, walletId) {
  spaceSyncTx(r, { on, walletId, amount: r.cost, date: r.paidDate || r.date, note: `Déplacement — ${r.dest}${r.purpose ? ` (${r.purpose})` : ''}${r.vehicleId ? ` · ${vName(r.vehicleId)}` : ''}${r.driver ? ` · ${r.driver}` : ''}`, cat: logiCat('dep'), link: { tripId: r.id } });
}
function tripPayForm(id) {
  const t = byId(db.trips, id); if (!t) return;
  openModal({
    title: `Payer le déplacement — ${t.dest}`, submitLabel: 'Marquer payé',
    body: `<p class="small">${fmtDate(t.date)} · ${esc(vName(t.vehicleId))}${t.driver ? ` · ${esc(t.driver)}` : ''} — frais : <b>${money(t.cost)}</b></p>
      <div class="form-grid">${field('Payé le', inp('paidDate', today(), 'type="date"'))}${cashBlock(null, num(t.cost) > 0)}</div>`,
    onMount: bindCash,
    onSubmit(f) {
      t.paid = true; t.paidDate = f.paidDate || today();
      tripSync(t, !!f.inTreasury, f.walletId);
      commit(); toast(`Déplacement payé${t.txId ? ' (trésorerie mise à jour)' : ''}`);
    },
  });
}

function deleteVop(id) {
  const o = byId(db.vehicleOps, id); if (!o) return;
  if (!confirm(`Supprimer « ${VOPS[o.type]?.label} » de ${vName(o.vehicleId)} (${moneyTxt(o.amount)}) ?${o.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
  db.vehicleOps = db.vehicleOps.filter((x) => x.id !== id);
  if (o.txId) db.transactions = db.transactions.filter((t) => t.id !== o.txId);
  closeModal(); commit(); toast('Frais supprimé');
}
function deleteTrip(id) {
  const t = byId(db.trips, id); if (!t) return;
  if (!confirm(`Supprimer le déplacement vers « ${t.dest} » du ${fmtDate(t.date)} ?${t.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
  db.trips = db.trips.filter((x) => x.id !== id);
  if (t.txId) db.transactions = db.transactions.filter((x) => x.id !== t.txId);
  closeModal(); commit(); toast('Déplacement supprimé');
}

// Trésorerie / Dépenses : un mouvement créé par la Logistique se modifie / supprime depuis la Logistique
{
  const baseEdit = ACTIONS.editTx, baseDel = ACTIONS.deleteTx;
  const owner = (d) => { const t = byId(db.transactions, d.id); return t?.logiOpId && byId(db.vehicleOps, t.logiOpId) ? ['vop', t.logiOpId] : t?.tripId && byId(db.trips, t.tripId) ? ['trip', t.tripId] : null; };
  ACTIONS.editTx = (d) => { const o = owner(d); return !o ? baseEdit(d) : o[0] === 'vop' ? vopForm({ id: o[1] }) : tripForm({ id: o[1] }); };
  ACTIONS.deleteTx = (d) => { const o = owner(d); return !o ? baseDel(d) : o[0] === 'vop' ? deleteVop(o[1]) : deleteTrip(o[1]); };
}

Object.assign(ACTIONS, {
  editVehicle: (d) => vehicleForm(d.id),
  deleteVehicle: (d) => {
    const v = byId(db.vehicles, d.id); if (!v || vOps(v.id).length || db.trips.some((t) => t.vehicleId === v.id)) return;
    if (!confirm(`Supprimer « ${v.name} » ?`)) return;
    db.vehicles = db.vehicles.filter((x) => x.id !== v.id); closeModal(); commit(); go('#/logi-vehicles');
  },
  vop: (d) => vopForm({ type: d.type, vehicleId: d.veh }),
  editVop: (d) => vopForm({ id: d.id }),
  deleteVop: (d) => deleteVop(d.id),
  trip: (d) => tripForm({ id: d.id, vehicleId: d.veh }),
  tripPay: (d) => tripPayForm(d.id),
  deleteTrip: (d) => deleteTrip(d.id),
});

/* ------------------------------ Espace ------------------------------ */
SECTIONS.logi = {
  name: 'Logistique', sub: 'Véhicules, assurances, vignettes, vidanges, réparations, déplacements', icon: 'car', home: 'logi',
  nav: [['logi', 'Tableau de bord', 'home'], ['logi-vehicles', 'Véhicules', 'car'], ['logi-costs', 'Frais & entretien', 'receipt'], ['logi-trips', 'Déplacements', 'pin'], ['logi-due', 'Échéances', 'clock'], ['settings', 'Paramètres', 'settings']],
  bottom: [['logi', 'Accueil', 'home'], ['logi-vehicles', 'Véhicules', 'car'], ['logi-costs', 'Frais', 'receipt'], ['logi-trips', 'Déplacements', 'pin']],
  stat: () => { const n = activeVehicles().length, a = logiDeadlines().filter((x) => x.level >= 2).length; return `${n} véhicule(s)${a ? ` · ${a} échéance(s) à renouveler` : ''}`; },
};
SECTION_KEYS.splice(SECTION_KEYS.length, 0, 'logi');

/* ------------------------------ Excel : import / export ------------------------------ */
const VOP_SYN = {
  insurance: ['assurance', 'assurance vehicule', 'assurance auto', 'insurance'], cargo: ['assurance marchandise', 'assurance marchandises', 'marchandise', 'cargo'],
  control: ['controle', 'controle technique', 'ct'], scanner: ['scanner', 'diagnostic', 'scan'], vignette: ['vignette', 'timbre'],
  oil: ['vidange', 'huile', 'entretien', 'filtre'], repair: ['reparation', 'panne', 'mecanique', 'garage', 'piece', 'pieces'],
  wash: ['lavage', 'nettoyage'], fuel: ['carburant', 'essence', 'gasoil', 'gazoil', 'diesel', 'gpl', 'plein'], other: ['autre', 'divers', 'autre frais'],
};
function vopTypeOf(v) {
  const k = norm(cellStr(v)).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!k) return '';
  for (const [t, T] of Object.entries(VOPS)) if (norm(T.label).replace(/[^a-z0-9]+/g, ' ').trim() === k) return t;
  for (const [t, syn] of Object.entries(VOP_SYN)) if (syn.includes(k)) return t;
  for (const [t, syn] of Object.entries(VOP_SYN).reverse()) if (syn.some((s) => s.length > 3 && k.includes(s))) return t;
  return null;
}
// Véhicule d'une ligne importée : existant, sinon nouveau (si autorisé)
function ioVehicle(name, o, newV, line, errors) {
  const n = cellStr(name);
  if (!n) return { id: '' };
  const v = findVehicle(n) || newV.get(plateKey(n));
  if (v) return v;
  if (!o.createVeh) { errors.push({ line, msg: `véhicule inconnu « ${n} »` }); return null; }
  const looksPlate = /\d{3,}/.test(n) && !/\s{2,}/.test(n);
  const nv = { id: uid(), name: n, plate: looksPlate ? n.toUpperCase() : '', _new: true };
  newV.set(plateKey(n), nv); return nv;
}
function applyNewVehicles(plan, b) {
  for (const v of plan.newV) if (plan.items.some((x) => x.veh === v)) { db.vehicles.push({ id: v.id, createdAt: Date.now(), name: v.name, plate: v.plate, type: 'car', brand: '', year: '', driver: '', km: 0, oilKm: 10000, active: true, note: '' }); b.veh.push(v.id); }
}
const vehCell = (x) => `${esc(x.veh.id ? vLabel(x.veh) : 'Toute la flotte')}${x.veh._new ? ' <span class="badge ok">nouveau</span>' : ''}`;
const LOGI_IO = {
  key: 'logistique', title: 'Importer des frais de véhicules', see: '#/logi-costs',
  intro: 'Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par frais : véhicule (nom ou immatriculation), type (assurance, vignette, vidange, réparation, lavage, carburant…), date, montant, échéance… Les véhicules inconnus peuvent être créés.',
  template: [['Date', 'Véhicule', 'Type', 'Montant', 'Échéance', 'Kilométrage', 'Prestataire', 'Note', 'Portefeuille'],
    ['05/01/2026', '01234-120-16', 'Assurance véhicule', '28000', '04/01/2027', '', 'SAA', 'Tous risques', ''],
    ['12/03/2026', '01234-120-16', 'Vidange', '6500', '', '84500', 'Garage Amine', 'Huile + filtres', ''],
    ['20/03/2026', 'Camion 1', 'Lavage', '800', '', '', '', '', '']],
  fields: () => [
    { k: 'date', label: 'Date', syn: ['date', 'jour', 'le'] },
    { k: 'veh', label: 'Véhicule', syn: ['vehicule', 'voiture', 'camion', 'immatriculation', 'matricule', 'plaque', 'vehicle'] },
    { k: 'type', label: 'Type de frais', syn: ['type', 'frais', 'nature', 'operation', 'categorie', 'rubrique'] },
    { k: 'amount', label: 'Montant', req: true, syn: ['montant', 'somme', 'prix', 'total', 'cout', 'amount', 'valeur'] },
    { k: 'end', label: 'Échéance', syn: ['echeance', 'expiration', 'valable jusqu', 'fin', 'date fin', 'prochain', 'validite'] },
    { k: 'km', label: 'Kilométrage', syn: ['kilometrage', 'km', 'compteur', 'kilometres'] },
    { k: 'provider', label: 'Prestataire', syn: ['prestataire', 'garage', 'assureur', 'fournisseur', 'station', 'compagnie'] },
    { k: 'note', label: 'Note', syn: ['note', 'libelle', 'description', 'detail', 'remarque', 'commentaire', 'objet'] },
    { k: 'wallet', label: 'Portefeuille', syn: ['portefeuille', 'caisse', 'compte', 'paye avec', 'mode paiement', 'banque'] },
  ],
  optionsHtml: () => `${field('Type (si pas de colonne ou inconnu)', sel('defType', [['', 'Ne pas importer (erreur)'], ...Object.entries(VOPS).map(([k, v]) => [k, v.label])], 'other'))}
    ${field('Portefeuille (si pas de colonne)', sel('wallet', [['', 'Hors trésorerie'], ...walletOpts()], db.wallets[0]?.id))}
    <label class="check full"><input type="checkbox" name="createVeh" checked> Créer les véhicules inconnus</label>`,
  readOpts: (E) => ({ defType: E.defType.value, wallet: E.wallet.value, createVeh: E.createVeh.checked }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], newV = new Map();
    const existing = new Set(db.vehicleOps.map((x) => [x.vehicleId, x.type, x.date, round2(num(x.amount))].join('|')));
    table.rows.forEach((r, i) => {
      const line = i + 2, da = ioDateAmount(r, get, line, o, errors, warnings);
      if (!da) return;
      let type = m.type == null ? o.defType : vopTypeOf(get(r, 'type'));
      if (!type) { if (!o.defType) { errors.push({ line, msg: `type inconnu « ${cellStr(get(r, 'type'))} »` }); return; } if (cellStr(get(r, 'type'))) warnings.push({ line, msg: `type « ${cellStr(get(r, 'type'))} » inconnu : ${VOPS[o.defType].label}` }); type = o.defType; }
      const T = VOPS[type];
      const veh = ioVehicle(get(r, 'veh'), o, newV, line, errors);
      if (!veh) return;
      if (!veh.id && !T.fleet) { errors.push({ line, msg: 'véhicule manquant' }); return; }
      let end = T.due ? parseDateCell(get(r, 'end')) : '';
      if (end === null) { warnings.push({ line, msg: `échéance illisible « ${cellStr(get(r, 'end'))} » : ignorée` }); end = ''; }
      if (T.due && !end && T.dflt) end = T.dflt(da.date);
      const km = Math.round(parseNumber(get(r, 'km'))) || '';
      const vehObj = byId(db.vehicles, veh.id);
      const nextKm = T.nextKm && km ? km + num(vehObj?.oilKm || 10000) : '';
      const walletId = ioWallet(get(r, 'wallet'), o.wallet, line, warnings);
      if (o.skipDup && !veh._new && existing.has([veh.id, type, da.date, da.amount].join('|'))) { warnings.push({ line, msg: `déjà enregistrée (${fmtDate(da.date)}, ${moneyTxt(da.amount)}) : ignorée` }); return; }
      items.push({ line, ...da, veh, type, end: end || '', km, nextKm, provider: cellStr(get(r, 'provider')), note: cellStr(get(r, 'note')), walletId });
    });
    if (newV.size) warnings.unshift({ line: '—', msg: `${newV.size} nouveau(x) véhicule(s) : ${[...newV.values()].map((v) => v.name).join(', ')}` });
    return { items, errors, warnings, newV: [...newV.values()] };
  },
  apply(plan) {
    const b = { ops: [], veh: [] };
    applyNewVehicles(plan, b);
    for (const x of plan.items) {
      const op = { id: uid(), createdAt: Date.now(), txId: '', vehicleId: x.veh.id, type: x.type, date: x.date, amount: x.amount, provider: x.provider, ref: '', note: x.note, km: x.km, nextKm: x.nextKm, end: x.end, imported: true };
      db.vehicleOps.push(op);
      const v = byId(db.vehicles, op.vehicleId);
      if (v && num(op.km) > num(v.km)) v.km = num(op.km);
      spaceSyncTx(op, { on: !!x.walletId, walletId: x.walletId, amount: x.amount, date: x.date, note: `${VOPS[x.type].label} — ${vName(op.vehicleId)}${x.provider ? ` · ${x.provider}` : ''}${x.note ? ` (${x.note})` : ''}`, cat: logiCat(VOPS[x.type].sk), link: { logiOpId: op.id } });
      b.ops.push(op.id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.ops), tx = new Set(db.vehicleOps.filter((o) => ids.has(o.id) && o.txId).map((o) => o.txId));
    db.vehicleOps = db.vehicleOps.filter((o) => !ids.has(o.id));
    db.transactions = db.transactions.filter((t) => !tx.has(t.id));
    db.vehicles = db.vehicles.filter((v) => !b.veh.includes(v.id) || db.vehicleOps.some((o) => o.vehicleId === v.id) || db.trips.some((t) => t.vehicleId === v.id));
  },
  cols: ['Date', 'Véhicule', 'Frais', 'Échéance', 'Trésorerie', 'Montant#'],
  row: (x) => [fmtDate(x.date), vehCell(x), esc(VOPS[x.type].label), x.end ? fmtDate(x.end) : '—', esc(x.walletId ? byId(db.wallets, x.walletId)?.name || '' : '—'), money(x.amount)],
};
const yesNo = (v) => { const k = norm(cellStr(v)).trim(); return ['oui', 'o', 'yes', 'y', 'x', '1', 'paye', 'payee', 'vrai', 'true', 'regle', 'ok'].includes(k) ? true : ['non', 'n', 'no', '0', 'non paye', 'impaye', 'faux', 'false', ''].includes(k) ? false : null; };
const TRIP_IO = {
  key: 'deplacements', title: 'Importer des déplacements', see: '#/logi-trips',
  intro: "Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par déplacement : date, lieu, frais, payé (oui / non), véhicule, chauffeur, distance… Les déplacements payés peuvent être enregistrés dans la trésorerie.",
  template: [['Date', 'Lieu', 'Motif', 'Véhicule', 'Chauffeur', 'Distance', 'Frais', 'Payé', 'Portefeuille'],
    ['03/12/2026', 'Oran', 'Livraison client Benali', 'Camion 1', 'Karim', '420', '6000', 'oui', ''],
    ['08/12/2026', 'Blida', 'Achat de marchandise', 'Camion 1', 'Karim', '60', '1500', 'non', '']],
  fields: () => [
    { k: 'date', label: 'Date', syn: ['date', 'jour', 'le'] },
    { k: 'dest', label: 'Lieu / destination', req: true, syn: ['lieu', 'destination', 'ville', 'adresse', 'trajet', 'vers'] },
    { k: 'purpose', label: 'Motif / client', syn: ['motif', 'client', 'objet', 'raison', 'mission'] },
    { k: 'veh', label: 'Véhicule', syn: ['vehicule', 'voiture', 'camion', 'immatriculation', 'matricule', 'plaque'] },
    { k: 'driver', label: 'Chauffeur', syn: ['chauffeur', 'conducteur', 'livreur', 'employe'] },
    { k: 'distance', label: 'Distance (km)', syn: ['distance', 'km', 'kilometres', 'kilometrage'] },
    { k: 'amount', label: 'Frais', req: true, syn: ['frais', 'montant', 'cout', 'prix', 'total', 'somme'] },
    { k: 'paid', label: 'Payé (oui / non)', syn: ['paye', 'payé', 'statut', 'regle', 'paiement', 'etat'] },
    { k: 'wallet', label: 'Portefeuille', syn: ['portefeuille', 'caisse', 'compte', 'paye avec', 'banque'] },
  ],
  optionsHtml: () => `${field('Payé (si pas de colonne)', sel('defPaid', [['0', 'Non payé'], ['1', 'Payé']], '0'))}
    ${field('Portefeuille des déplacements payés', sel('wallet', [['', 'Hors trésorerie'], ...walletOpts()], ''))}
    <label class="check full"><input type="checkbox" name="createVeh" checked> Créer les véhicules inconnus</label>`,
  readOpts: (E) => ({ defPaid: E.defPaid.value === '1', wallet: E.wallet.value, createVeh: E.createVeh.checked }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], newV = new Map();
    const existing = new Set(db.trips.map((x) => [x.date, norm(x.dest), round2(num(x.cost))].join('|')));
    table.rows.forEach((r, i) => {
      const line = i + 2, da = ioDateAmount(r, get, line, o, errors, warnings);
      if (!da) return;
      const dest = cellStr(get(r, 'dest'));
      if (!dest) { errors.push({ line, msg: 'lieu manquant' }); return; }
      const veh = ioVehicle(get(r, 'veh'), o, newV, line, errors);
      if (!veh) return;
      let paid = m.paid == null ? o.defPaid : yesNo(get(r, 'paid'));
      if (paid === null) { warnings.push({ line, msg: `« ${cellStr(get(r, 'paid'))} » : compris comme non payé` }); paid = false; }
      const walletId = paid ? ioWallet(get(r, 'wallet'), o.wallet, line, warnings) : '';
      if (o.skipDup && existing.has([da.date, norm(dest), da.amount].join('|'))) { warnings.push({ line, msg: `déjà enregistré (${fmtDate(da.date)}, ${dest}) : ignoré` }); return; }
      items.push({ line, ...da, dest, purpose: cellStr(get(r, 'purpose')), veh, driver: cellStr(get(r, 'driver')), distance: Math.round(parseNumber(get(r, 'distance'))) || '', paid, walletId });
    });
    if (newV.size) warnings.unshift({ line: '—', msg: `${newV.size} nouveau(x) véhicule(s) : ${[...newV.values()].map((v) => v.name).join(', ')}` });
    return { items, errors, warnings, newV: [...newV.values()] };
  },
  apply(plan) {
    const b = { trips: [], veh: [] };
    applyNewVehicles(plan, b);
    for (const x of plan.items) {
      const t = { id: uid(), createdAt: Date.now(), txId: '', vehicleId: x.veh.id, date: x.date, dest: x.dest, purpose: x.purpose, driver: x.driver, distance: x.distance, cost: x.amount, paid: x.paid, paidDate: x.paid ? x.date : '', note: '', imported: true };
      db.trips.push(t);
      tripSync(t, !!(x.paid && x.walletId), x.walletId);
      b.trips.push(t.id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.trips), tx = new Set(db.trips.filter((t) => ids.has(t.id) && t.txId).map((t) => t.txId));
    db.trips = db.trips.filter((t) => !ids.has(t.id));
    db.transactions = db.transactions.filter((t) => !tx.has(t.id));
    db.vehicles = db.vehicles.filter((v) => !b.veh.includes(v.id) || db.vehicleOps.some((o) => o.vehicleId === v.id) || db.trips.some((t) => t.vehicleId === v.id));
  },
  cols: ['Date', 'Lieu', 'Véhicule', 'Statut', 'Frais#'],
  row: (x) => [fmtDate(x.date), `${esc(x.dest)}${x.purpose ? ` <span class="muted small">— ${esc(x.purpose)}</span>` : ''}`, vehCell(x), x.paid ? '<span class="badge ok">Payé</span>' : '<span class="badge bad">Non payé</span>', money(x.amount)],
};

function logiExportForm() {
  openModal({
    title: 'Exporter la logistique vers Excel', submitLabel: 'Télécharger le fichier Excel',
    body: `<div class="form-grid">${ioPeriodFields()}</div>
      <p class="hint">Feuilles : véhicules, frais & entretien, déplacements (payés / non payés), échéances et totaux par véhicule. Les frais et les déplacements peuvent être réimportés.</p>`,
    onMount: ioPeriodMount,
    onSubmit(f) {
      const P = ioPeriod(f);
      const ops = db.vehicleOps.filter((o) => P.ok(o.date)).sort((a, b) => -byDateDesc(a, b));
      const trips = db.trips.filter((t) => P.ok(t.date)).sort((a, b) => -byDateDesc(a, b));
      const txW = (r) => (r.txId ? byId(db.wallets, byId(db.transactions, r.txId)?.walletId)?.name || '' : '');
      const vs = db.vehicles.slice().sort(byName);
      const dl = logiDeadlines();
      const sheets = [
        { name: 'Véhicules', cols: [{ h: 'Véhicule', t: 's' }, { h: 'Immatriculation', t: 's' }, { h: 'Type', t: 's' }, { h: 'Marque / modèle', t: 's' }, { h: 'Année', t: 's' }, { h: 'Chauffeur', t: 's' }, { h: 'Kilométrage', t: 'n' }, { h: 'Statut', t: 's' }, { h: 'Frais (période)', t: 'n' }],
          rows: vs.map((v) => [v.name, v.plate || '', VEHICLE_TYPES[v.type] || '', v.brand || '', String(v.year || ''), v.driver || '', num(v.km), v.active === false ? 'Inactif' : 'Actif', round2(sum(ops.filter((o) => o.vehicleId === v.id), (o) => num(o.amount)) + sum(trips.filter((t) => t.vehicleId === v.id), (t) => num(t.cost)))]),
          foot: [`${vs.length} véhicule(s)`, '', '', '', '', '', '', 'Total', round2(sum(ops, (o) => num(o.amount)) + sum(trips, (t) => num(t.cost)))] },
        { name: 'Frais', cols: [{ h: 'Date', t: 'd' }, { h: 'Véhicule', t: 's' }, { h: 'Type', t: 's' }, { h: 'Montant', t: 'n' }, { h: 'Échéance', t: 'd' }, { h: 'Kilométrage', t: 'n' }, { h: 'Prestataire', t: 's' }, { h: 'N°', t: 's' }, { h: 'Note', t: 's' }, { h: 'Portefeuille', t: 's' }],
          rows: ops.map((o) => [o.date, o.vehicleId ? byId(db.vehicles, o.vehicleId)?.plate || vName(o.vehicleId) : '', VOPS[o.type]?.label || o.type, round2(num(o.amount)), o.end || '', o.km ? num(o.km) : '', o.provider || '', o.ref || '', o.note || '', txW(o)]),
          foot: [`${ops.length} frais`, '', 'Total', round2(sum(ops, (o) => num(o.amount))), '', '', '', '', '', ''] },
        { name: 'Déplacements', cols: [{ h: 'Date', t: 'd' }, { h: 'Lieu', t: 's' }, { h: 'Motif', t: 's' }, { h: 'Véhicule', t: 's' }, { h: 'Chauffeur', t: 's' }, { h: 'Distance', t: 'n' }, { h: 'Frais', t: 'n' }, { h: 'Payé', t: 's' }, { h: 'Payé le', t: 'd' }, { h: 'Portefeuille', t: 's' }],
          rows: trips.map((t) => [t.date, t.dest, t.purpose || '', t.vehicleId ? byId(db.vehicles, t.vehicleId)?.plate || vName(t.vehicleId) : '', t.driver || '', t.distance ? num(t.distance) : '', round2(num(t.cost)), t.paid ? 'oui' : 'non', t.paidDate || '', txW(t)]),
          foot: [`${trips.length} déplacement(s)`, '', '', '', '', round2(sum(trips, (t) => num(t.distance))), round2(sum(trips, (t) => num(t.cost))), `non payé : ${moneyTxt(sum(trips.filter((t) => !t.paid), (t) => num(t.cost)))}`, '', ''] },
        { name: 'Échéances', cols: [{ h: 'Véhicule', t: 's' }, { h: 'Échéance', t: 's' }, { h: 'État', t: 's' }, { h: 'Détail', t: 's' }],
          rows: dl.map((x) => [vName(x.vehicleId), VOPS[x.type].label, DUE_BADGE[x.level][1], x.text]) },
      ];
      exportXlsx(`logistique ${P.label}`, sheets);
    },
  });
}

IO_CFG.logistique = LOGI_IO; IO_CFG.deplacements = TRIP_IO;
for (const r of ['logi', 'logi-vehicles', 'logi-vehicle', 'logi-costs', 'logi-due']) ioWrapRoute(r, 'logiImport', 'logiExport');
ioWrapRoute('logi-trips', 'tripImport', 'logiExport');
Object.assign(ACTIONS, {
  logiImport: () => ioWizard(LOGI_IO),
  tripImport: () => ioWizard(TRIP_IO),
  logiExport: () => logiExportForm(),
});
if (typeof current !== 'undefined' && current) render();
