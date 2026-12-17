'use strict';
/* =====================================================================
   ReSale — gestion commerciale (produits, achats, ventes, fournisseurs,
   clients, trésorerie). 100 % navigateur, données en localStorage.
   ===================================================================== */

/* ---------------------------- Utilitaires ---------------------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const byId = (arr, id) => arr.find((x) => x.id === id);
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'fr');
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtN = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtQ = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const moneyTxt = (n) => `${fmtN.format(round2(n))} ${db.settings.currency}`;
const money = (n) => esc(moneyTxt(n));
const qty = (n) => fmtQ.format(n);
const fmtDate = (s) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('fr-FR') : '');
const EPS = 0.005;

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  layers: 'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  cart: 'M3 3h2l2.4 12.2a2 2 0 002 1.8h7.6a2 2 0 002-1.6L21 8H6M9 21h.01M18 21h.01',
  truck: 'M1 4h14v12H1zM15 9h4l3 3v4h-7M5.5 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM18.5 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  factory: 'M2 20h20V9l-6 4V9l-6 4V4H2zM6 16h.01M10 16h.01M14 16h.01M18 16h.01',
  wallet: 'M20 7H5a2 2 0 010-4h13v4M3 5v14a2 2 0 002 2h15V7M16 14h.01',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  plus: 'M12 5v14M5 12h14',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  pay: 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  in: 'M12 5v14M19 12l-7 7-7-7',
  out: 'M12 19V5M5 12l7-7 7 7',
  swap: 'M7 16V4M3 8l4-4 4 4M17 8v12M21 16l-4 4-4-4',
  x: 'M18 6L6 18M6 6l12 12',
  back: 'M19 12H5M12 19l-7-7 7-7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12',
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 7h8M8 11h8M8 15h5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  auto: 'M12 2a10 10 0 100 20V2z M12 2a10 10 0 010 20',
  check: 'M20 6L9 17l-5-5',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-4',
  coins: 'M12 8a8 3 0 100-6 8 3 0 000 6zM4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
};
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

/* ------------------------------ Données ------------------------------ */
const KEY = 'resale-db-v1';
// Catégories de dépenses par défaut (id fixes : pas de doublon entre appareils synchronisés)
const DEFAULT_EXPENSE_CATS = [
  ['loyer', 'Loyer', ['Magasin', 'Dépôt']],
  ['salaires', 'Salaires', ['Salaires', 'Primes', 'Charges sociales']],
  ['transport', 'Transport', ['Carburant', 'Livraison', 'Déplacements']],
  ['energie', 'Électricité / Eau', ['Électricité', 'Eau', 'Gaz']],
  ['telecom', 'Télécom & Internet', ['Internet', 'Téléphone']],
  ['taxes', 'Taxes & impôts', ['Impôts', 'Taxes', 'Timbres']],
  ['fournitures', 'Fournitures', ['Emballages', 'Papeterie', 'Nettoyage']],
  ['entretien', 'Entretien & réparations', []],
  ['marketing', 'Marketing', ['Publicité', 'Réseaux sociaux']],
  ['banque', 'Frais bancaires', []],
  ['divers', 'Divers', []],
].flatMap(([k, name, subs], i) => [{ id: `ec-${k}`, name, parentId: '', order: i },
  ...subs.map((n, j) => ({ id: `ec-${k}-${j + 1}`, name: n, parentId: `ec-${k}`, order: j }))]);
const emptyDb = () => ({
  v: 1,
  settings: { company: 'Ma Boutique', currency: 'DA', address: '', phone: '', email: '', taxId: '' },
  products: [], suppliers: [], clients: [],
  // id fixe : évite un doublon de caisse quand plusieurs appareils se synchronisent
  wallets: [{ id: 'w-main', name: 'Caisse principale', type: 'cash', initial: 0 }],
  purchases: [], sales: [], transactions: [],
  adjustments: [], // ajustements de stock (inventaire, casse, perte…)
  expenseCats: structuredClone(DEFAULT_EXPENSE_CATS), // catégories (parentId vide) et sous-catégories de dépenses
  users: [], // comptes (accounts.js) : empreinte du mot de passe uniquement
  farms: [], farmCats: [], farmExpenses: [], farmReports: [], // espace Ferme (recover.js)
  zakatCats: [], zakatExpenses: [], zakatReports: [], zakatParties: [], zakatArtisans: [], zakatJobs: [], // espace Zakat (recover.js)
  employees: [], staffOps: [], // espace Personnel (sections.js) : employés, salaires, avances, paiements
  vehicles: [], vehicleOps: [], trips: [], // espace Logistique (logistique.js) : véhicules, frais, déplacements
  tools: [], // espace Outils (outils.js) : matériel de l'entreprise
  depots: [], scModels: [], scUnits: [], scMoves: [], scSales: [], // espace Stock (scooters.js) : dépôts, modèles, n° de série, transferts, ventes
  qtItems: [], quotes: [], // espace Devis / Prix (devis.js) : liste de prix, devis clients
  recurrings: [], closings: [], // opérations automatiques et clôtures (tresorerie.js)
  // espace « Resale 02 » (resale2.js) : copie indépendante des données de ReSale (compteurs dans seq.r2_*)
  r2_products: [], r2_suppliers: [], r2_clients: [], r2_purchases: [], r2_sales: [], r2_transactions: [], r2_adjustments: [],
  r2_wallets: [{ id: 'w-main', name: 'Caisse principale', type: 'cash', initial: 0 }],
  r2_expenseCats: structuredClone(DEFAULT_EXPENSE_CATS), r2_recurrings: [], r2_closings: [],
  seq: { sale: 0, purchase: 0, retSale: 0, retPurchase: 0 },
});
function loadDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw), base = emptyDb();
      return { ...base, ...d, settings: { ...base.settings, ...d.settings }, seq: { ...base.seq, ...d.seq } };
    }
  } catch (e) { console.error(e); }
  return emptyDb();
}
let db = loadDb();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast("Impossible d'enregistrer (stockage plein ?)", 'bad'); }
  trackChanges();
}
function commit() { save(); render(); }

const KIND = {
  sale: { label: 'Vente', plural: 'Ventes', coll: 'sales', party: 'client', txType: 'in', priceField: 'sellPrice', prefix: 'V', route: 'sales', fem: true, docTitle: 'Facture', noParty: 'Client comptoir' },
  purchase: { label: 'Achat', plural: 'Achats', coll: 'purchases', party: 'supplier', txType: 'out', priceField: 'buyPrice', prefix: 'A', route: 'purchases', fem: false, docTitle: "Bon d'achat", noParty: 'Sans fournisseur' },
};
const PARTY = {
  client: { label: 'Client', plural: 'Clients', coll: 'clients', route: 'clients', docKind: 'sale', reduceTx: 'in', balLabel: 'À recevoir', payLabel: 'Encaisser un règlement' },
  supplier: { label: 'Fournisseur', plural: 'Fournisseurs', coll: 'suppliers', route: 'suppliers', docKind: 'purchase', reduceTx: 'out', balLabel: 'À payer', payLabel: 'Payer le fournisseur' },
};
const WALLET_TYPES = { cash: 'Caisse', bank: 'Banque', mobile: 'Mobile / e-wallet', other: 'Autre' };
const TX_TYPES = { in: ['Encaissement', 'ok'], out: ['Décaissement', 'bad'], transfer: ['Transfert', 'info'] };
const CATS = {
  in: ['Vente', 'Règlement client', 'Apport', 'Remboursement', 'Autre encaissement'],
  out: ['Achat', 'Règlement fournisseur', 'Loyer', 'Salaires', 'Transport', 'Électricité / Eau', 'Taxes', 'Retrait personnel', 'Autre dépense'],
};

/* ---------------------------- Calculs -------------------------------- */
const lineTotal = (l) => num(l.qty) * num(l.price);
const docSubtotal = (d) => sum(d.lines, lineTotal);
// Retours (client ou fournisseur) : enregistrés dans le document d'origine, d.returns = [{ id, number, date, lines, note }]
const retTotal = (r) => round2(sum(r.lines, lineTotal));
const retMargin = (r) => sum(r.lines, (l) => (num(l.price) - num(l.cost)) * num(l.qty));
const docReturned = (d) => round2(sum(d.returns || [], retTotal));
const docTotal = (d) => Math.max(0, round2(docSubtotal(d) - num(d.discount) - docReturned(d)));
const docTxs = (kind, d) => db.transactions.filter((t) => t.docType === kind && t.docId === d.id);
// Un remboursement (sens inverse : décaissement sur une vente, encaissement sur un achat) diminue le montant réglé
const docPaid = (kind, d) => round2(sum(docTxs(kind, d), (t) => (t.type === KIND[kind].txType ? num(t.amount) : -num(t.amount))));
const docRest = (kind, d) => round2(docTotal(d) - docPaid(kind, d));
function docStatus(kind, d) {
  const t = docTotal(d), p = docPaid(kind, d);
  if (t <= EPS && docReturned(d) > EPS && Math.abs(p) <= EPS) return ['Retourné', 'info', 'paid'];
  if (p >= t - EPS) return ['Payé', 'ok', 'paid'];
  if (p > EPS) return ['Partiel', 'warn', 'partial'];
  return ['Non payé', 'bad', 'unpaid'];
}
// Clôture (tresorerie.js) : achats / ventes soldés et mouvements jusqu'à cette date passent en lecture seule
const closedUntil = () => (db.closings || []).reduce((m, c) => (c.date > m ? c.date : m), '');
const txClosed = (t) => { const c = closedUntil(); return !!c && !!t?.date && t.date <= c; };
const docClosed = (kind, d) => { const c = closedUntil(); return !!c && !!d?.date && d.date <= c && docStatus(kind, d)[2] === 'paid'; };
function periodLocked(date) { const c = closedUntil(); if (c && date && date <= c) { toast(`Période clôturée jusqu'au ${fmtDate(c)} : choisissez une date postérieure`, 'bad'); return true; } return false; }
const docMargin = (d) => sum(d.lines, (l) => (num(l.price) - num(l.cost)) * num(l.qty)) - num(d.discount) - sum(d.returns || [], retMargin);
function stockMap(excludeDocId) {
  const m = {};
  for (const p of db.products) m[p.id] = num(p.initialStock);
  for (const d of db.purchases) if (d.id !== excludeDocId) for (const l of [...d.lines, ...(d.returns || []).flatMap((r) => r.lines.map((x) => ({ ...x, qty: -num(x.qty) })))]) if (l.productId in m) m[l.productId] += num(l.qty);
  for (const d of db.sales) if (d.id !== excludeDocId) for (const l of [...d.lines, ...(d.returns || []).flatMap((r) => r.lines.map((x) => ({ ...x, qty: -num(x.qty) })))]) if (l.productId in m) m[l.productId] -= num(l.qty);
  for (const a of db.adjustments) if (a.productId in m) m[a.productId] += num(a.qty);
  return m;
}
function walletBalance(w) {
  let b = num(w.initial);
  for (const t of db.transactions) {
    const a = num(t.amount);
    if (t.type === 'in' && t.walletId === w.id) b += a;
    else if (t.type === 'out' && t.walletId === w.id) b -= a;
    else if (t.type === 'transfer') { if (t.walletId === w.id) b -= a; if (t.toWalletId === w.id) b += a; }
  }
  return round2(b);
}
function partyBalance(type, id) {
  const P = PARTY[type], party = byId(db[P.coll], id);
  let b = num(party?.opening);
  for (const d of db[KIND[P.docKind].coll]) if (d.partyId === id) b += docTotal(d);
  for (const t of db.transactions) {
    if (t.type === 'transfer' || t.partyType !== type || t.partyId !== id) continue;
    b += t.type === P.reduceTx ? -num(t.amount) : num(t.amount);
  }
  return round2(b);
}
const partyName = (type, id) => byId(db[PARTY[type].coll], id)?.name;
const docPartyName = (kind, d) => (d.partyId ? partyName(KIND[kind].party, d.partyId) || '(supprimé)' : KIND[kind].noParty);
function nextNumber(kind) {
  db.seq[kind] = (db.seq[kind] || 0) + 1;
  return `${KIND[kind].prefix}-${new Date().getFullYear()}-${String(db.seq[kind]).padStart(4, '0')}`;
}
function txLabel(t) {
  if (t.docType && t.retId) { const d = byId(db[KIND[t.docType].coll], t.docId), r = d?.returns?.find((x) => x.id === t.retId); return `Remboursement retour ${r?.number || ''} (${KIND[t.docType].label.toLowerCase()} ${d?.number || ''})`; }
  if (t.docType) { const d = byId(db[KIND[t.docType].coll], t.docId); return `${KIND[t.docType].label} ${d?.number || ''}`.trim() + (t.note && t.note !== `${KIND[t.docType].label} ${d?.number}` ? ` — ${t.note}` : ''); }
  return t.note || '';
}

/* ------------------------------ UI helpers ---------------------------- */
const ui = { pq: '', dq: {}, ds: {}, dm: {}, cq: {}, tw: '', tt: '', tf: '', tto: '', tq: '' };
// (les listes avec recherche ne doivent pas être dans un <label> : un clic sur une option serait renvoyé au champ)
const field = (label, input, cls = '') => {
  const tag = input.includes('class="combo"') ? 'div' : 'label';
  return `<${tag} class="field ${cls}"><span>${label}</span>${input}</${tag}>`;
};
const inp = (name, val = '', attrs = '') => `<input name="${name}" value="${esc(val)}" ${attrs}>`;
const numInp = (name, val = '', attrs = '') => inp(name, val, `type="number" step="any" inputmode="decimal" ${attrs}`);
const opts = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
const sel = (name, list, val, attrs = '') => `<select name="${name}" ${attrs}>${opts(list, val)}</select>`;
const td = (label, content, cls = '') => `<td data-label="${esc(label)}" class="${cls}">${content}</td>`;
const table = (cols, rows, foot = '') => `<div class="table-wrap"><table class="tbl"><thead><tr>${cols.map((c) => `<th class="${c.endsWith('#') ? 'num' : ''}">${esc(c.replace('#', ''))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot}</table></div>`;
const btnI = (action, ic, title, data = '', cls = '') => `<button type="button" class="icon-btn ${cls}" data-action="${action}" ${data} title="${esc(title)}" aria-label="${esc(title)}">${icon(ic)}</button>`;
const empty = (ic, text, btn = '') => `<div class="empty">${icon(ic)}<p>${text}</p>${btn}</div>`;
const walletOpts = () => db.wallets.map((w) => [w.id, w.name]);

/* ------------------- Liste déroulante avec recherche -------------------- */
/* combo({src}) : champ texte + liste filtrée. La valeur choisie est dans un
   input caché (name / cls) qui déclenche « change » à chaque sélection.
   Source : registerCombo(key, { items: [..] | (combo) => [..], emptyLabel?, create?(texte) })
   item : { value, label, sub?, keys? (texte de recherche en plus), badge? } */
const comboSources = {};
const COMBO_MAX = 60;
const registerCombo = (key, src) => { comboSources[key] = src; };
const comboItems = (s, c) => (typeof s.items === 'function' ? s.items(c) : s.items)
  .map((i) => (i._s ? i : Object.assign(i, { _s: norm(`${i.label} ${i.sub || ''} ${i.keys || ''}`) })));
function combo({ name = '', cls = '', src, value = '', placeholder = 'Rechercher…', disabled = false, attrs = '' }) {
  const cur = value ? comboItems(comboSources[src]).find((i) => i.value === value) : null;
  return `<div class="combo" data-src="${src}">
    <input type="hidden" ${name ? `name="${name}"` : ''} class="${cls}" value="${esc(value)}" ${attrs}>
    <input type="text" class="combo-input" value="${esc(cur?.label || '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" ${disabled ? 'disabled' : ''}>
    ${disabled ? '' : `<button type="button" class="combo-clear" tabindex="-1" aria-label="Effacer">${icon('x')}</button>`}
    <div class="combo-list" role="listbox" hidden></div>
  </div>`;
}
function comboCurrent(c) {
  const v = $('input[type=hidden]', c).value;
  return v ? comboItems(comboSources[c.dataset.src], c).find((i) => i.value === v) : null;
}
function comboOpen(c, showAll = false) {
  const s = comboSources[c.dataset.src]; if (!s) return;
  const inp = $('.combo-input', c), cur = comboCurrent(c);
  const text = showAll || (cur && inp.value === cur.label) ? '' : inp.value.trim();
  const words = norm(text).split(/\s+/).filter(Boolean);
  const all = comboItems(s, c), list = all.filter((i) => words.every((w) => i._s.includes(w)));
  const opts = [];
  if (s.emptyLabel && !words.length) opts.push({ value: '', label: s.emptyLabel, muted: true });
  opts.push(...list.slice(0, COMBO_MAX));
  if (s.create && /\p{L}/u.test(text) && !all.some((i) => norm(i.label) === norm(text))) opts.push({ value: '', label: `Créer « ${text} »`, create: text });
  c._opts = opts;
  c._active = words.length ? (opts.length ? 0 : -1) : Math.max(0, opts.findIndex((o) => o.value === (cur?.value ?? '') && !o.create));
  renderComboList(c, list.length > COMBO_MAX ? list.length - COMBO_MAX : 0);
}
function renderComboList(c, more = 0) {
  const box = $('.combo-list', c);
  box.innerHTML = (c._opts.length
    ? c._opts.map((o, i) => `<div class="combo-opt ${i === c._active ? 'active' : ''} ${o.muted ? 'muted' : ''} ${o.create ? 'create' : ''}" data-i="${i}" role="option">
        <span class="combo-main">${o.create ? icon('plus') : ''}<span>${esc(o.label)}${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ''}</span></span>
        ${o.badge ? `<span class="badge info">${esc(o.badge)}</span>` : ''}</div>`).join('')
    : '<div class="combo-more">Aucun résultat</div>')
    + (more ? `<div class="combo-more">+ ${more} autre(s)… affinez la recherche</div>` : '');
  box.hidden = false;
  $('.combo-input', c).setAttribute('aria-expanded', 'true');
  $('.combo-opt.active', box)?.scrollIntoView({ block: 'nearest' });
}
function comboClose(c, restore = true) {
  $('.combo-list', c).hidden = true;
  $('.combo-input', c).setAttribute('aria-expanded', 'false');
  c._opts = null;
  if (restore) $('.combo-input', c).value = comboCurrent(c)?.label || '';
}
function comboSet(c, value, label) {
  const hid = $('input[type=hidden]', c), changed = hid.value !== value;
  hid.value = value;
  $('.combo-input', c).value = label;
  comboClose(c, false);
  if (changed) hid.dispatchEvent(new Event('change', { bubbles: true }));
}
function comboPick(c, i) {
  const o = c._opts?.[i]; if (!o) return;
  if (o.create) { const n = comboSources[c.dataset.src].create(o.create); if (n) comboSet(c, n.value, n.label); return; }
  comboSet(c, o.value, o.value ? o.label : '');
}
document.addEventListener('focusin', (e) => {
  if (!e.target.matches('.combo-input')) return;
  const c = e.target.closest('.combo');
  comboOpen(c, true);
  setTimeout(() => e.target.select(), 0);
});
document.addEventListener('input', (e) => { if (e.target.matches('.combo-input')) comboOpen(e.target.closest('.combo')); });
document.addEventListener('keydown', (e) => {
  if (!e.target.matches('.combo-input')) return;
  const c = e.target.closest('.combo'), open = !!c._opts;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!open) return comboOpen(c);
    if (!c._opts.length) return;
    c._active = (c._active + (e.key === 'ArrowDown' ? 1 : -1) + c._opts.length) % c._opts.length;
    renderComboList(c);
  } else if (e.key === 'Enter') {
    e.preventDefault(); // ne pas valider le formulaire
    if (open && c._active >= 0) comboPick(c, c._active);
  } else if (e.key === 'Escape' && open) {
    e.preventDefault(); e.stopPropagation(); // ne pas fermer la fenêtre
    comboClose(c);
  } else if (e.key === 'Tab' && open && c._active >= 0 && e.target.value !== (comboCurrent(c)?.label || '')) {
    comboPick(c, c._active);
  }
});
document.addEventListener('focusout', (e) => {
  if (!e.target.matches('.combo-input')) return;
  const c = e.target.closest('.combo');
  setTimeout(() => {
    if (c.contains(document.activeElement) || !c.isConnected) return;
    const s = comboSources[c.dataset.src];
    // champ vidé => « aucun » (si autorisé)
    if (!e.target.value.trim() && s?.emptyLabel && $('input[type=hidden]', c).value) comboSet(c, '', '');
    else if (c._opts) comboClose(c);
    else comboClose(c, true);
  }, 120);
});
document.addEventListener('mousedown', (e) => { if (e.target.closest('.combo-list, .combo-clear')) e.preventDefault(); });
document.addEventListener('click', (e) => {
  const opt = e.target.closest('.combo-opt');
  if (opt) return comboPick(opt.closest('.combo'), +opt.dataset.i);
  const clr = e.target.closest('.combo-clear');
  if (clr) { const c = clr.closest('.combo'); comboSet(c, '', ''); $('.combo-input', c).focus(); comboOpen(c, true); }
});

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `t ${type}`; el.textContent = msg;
  $('#toast').appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

/* -------------------------------- Modal ------------------------------- */
const modal = $('#modal');
function openModal({ title, body, submitLabel = 'Enregistrer', onSubmit, onMount, wide = false, footExtra = '', readOnly = false }) {
  modal.innerHTML = `<form class="modal-form">
    <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Fermer">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>
    <div class="modal-foot">${footExtra}<span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>${readOnly ? 'Fermer' : 'Annuler'}</button>
      ${readOnly ? '' : `<button type="submit" class="btn primary">${esc(submitLabel)}</button>`}
    </div></form>`;
  modal.classList.toggle('wide', wide);
  const form = $('form', modal);
  $$('[data-close]', modal).forEach((b) => (b.onclick = () => closeModal()));
  form.onsubmit = (e) => {
    e.preventDefault();
    if (readOnly) return closeModal();
    const data = Object.fromEntries(new FormData(form));
    for (const k in data) if (typeof data[k] === 'string') data[k] = data[k].trim();
    if (onSubmit && onSubmit(data, form) === false) return;
    closeModal();
  };
  if (!modal.open) { modal.showModal(); history.pushState({ resaleModal: true }, ''); } // le bouton Retour d'Android ferme la fenêtre
  onMount && onMount(form);
  if (matchMedia('(min-width: 701px)').matches) $('input:not([type=hidden]):not([readonly]), select, textarea', $('.modal-body', modal))?.focus();
}
function closeModal(fromBack) {
  if (modal.open) modal.close();
  modal.innerHTML = '';
  if (!fromBack && !modalBackPending && history.state?.resaleModal) { modalBackPending = true; history.back(); }
}
let modalBackPending = false, pendingHash = null;
window.addEventListener('popstate', () => {
  document.body.classList.remove('menu-open');
  if (modalBackPending) { // retour déclenché par closeModal : on applique la navigation demandée entre-temps
    modalBackPending = false;
    if (pendingHash) { const h = pendingHash; pendingHash = null; go(h); }
    return;
  }
  if (modal.open) closeModal(true);
});
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
modal.addEventListener('cancel', (e) => { e.preventDefault(); closeModal(); });

/* -------------------------------- Router ------------------------------ */
const NAV = [
  ['dashboard', 'Tableau de bord', 'home'],
  ['sales', 'Ventes', 'cart'],
  ['purchases', 'Achats', 'truck'],
  ['products', 'Produits', 'box'],
  ['stock', 'Mouvements de stock', 'layers'],
  ['clients', 'Clients', 'users'],
  ['suppliers', 'Fournisseurs', 'factory'],
  ['returns', 'Retours', 'undo'],
  ['treasury', 'Trésorerie', 'wallet'],
  ['expenses', 'Dépenses', 'receipt'],
  ['settings', 'Paramètres', 'settings'],
];
const BOTTOM = [['dashboard', 'Accueil', 'home'], ['sales', 'Ventes', 'cart'], ['purchases', 'Achats', 'truck'], ['treasury', 'Trésorerie', 'wallet']];
const ROUTES = {
  dashboard: viewDashboard,
  products: (id) => (id ? viewProductHistory(id) : viewProducts()),
  stock: viewStock,
  sales: () => viewDocs('sale'),
  purchases: () => viewDocs('purchase'),
  clients: (id) => (id ? viewParty('client', id) : viewParties('client')),
  suppliers: (id) => (id ? viewParty('supplier', id) : viewParties('supplier')),
  treasury: viewTreasury,
  expenses: () => viewExpenses(), // extras.js
  returns: () => viewReturns(), // returns.js
  settings: viewSettings,
};
let current = null, lastRouteKey = '';

function buildChrome() {
  $('#nav').innerHTML = NAV.map(([r, l, i], k) => `${r === 'treasury' ? '<div class="sep"></div>' : ''}<a href="#/${r}" data-route="${r}">${icon(i)}<span>${l}</span></a>`).join('');
  $('#bottomnav').innerHTML = BOTTOM.map(([r, l, i]) => `<a href="#/${r}" data-route="${r}">${icon(i)}<span>${l}</span></a>`).join('')
    + `<button type="button" data-action="openMenu" data-route="more">${icon('menu')}<span>Plus</span></button>`;
  $('.menu-btn').innerHTML = icon('menu');
}

function render() {
  const [, route = 'dashboard', param] = (location.hash || '#/dashboard').split('/');
  const r = ROUTES[route] ? route : 'dashboard';
  const v = ROUTES[r](param ? decodeURIComponent(param) : undefined);
  document.title = `${v.title} — ReSale`;
  $('#pageTitle').textContent = v.title;
  $('#topActions').innerHTML = v.actions || '';
  $('#view').innerHTML = v.html;
  const routeKey = `${r}/${param || ''}`;
  if (routeKey !== lastRouteKey) { lastRouteKey = routeKey; window.scrollTo(0, 0); }
  $('#companyName').textContent = db.settings.company || '';
  current = v;
  refreshList();
  const inBottom = BOTTOM.some(([b]) => b === r);
  $$('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === r || (!inBottom && a.dataset.route === 'more')));
  document.body.classList.remove('menu-open');
}
function refreshList() { if (current?.list) { const el = $('#list'); if (el) el.innerHTML = current.list(); } }
function go(hash) { if (modalBackPending) { pendingHash = hash; return; } if (location.hash === hash) render(); else location.hash = hash; }

/* ============================== VUES ================================== */

/* ---------------------------- Tableau de bord -------------------------- */
function viewDashboard() {
  const m = today().slice(0, 7);
  const monthLabel = new Date().toLocaleDateString(UI_LOCALE, { month: 'long', year: 'numeric' });
  const salesM = db.sales.filter((d) => d.date.startsWith(m));
  const purchM = db.purchases.filter((d) => d.date.startsWith(m));
  const txM = db.transactions.filter((t) => t.date.startsWith(m));
  const ca = sum(salesM, docTotal), ach = sum(purchM, docTotal), marge = sum(salesM, docMargin);
  const treso = sum(db.wallets, walletBalance);
  const creances = sum(db.clients, (c) => Math.max(0, partyBalance('client', c.id)));
  const dettes = sum(db.suppliers, (s) => Math.max(0, partyBalance('supplier', s.id)));
  const sm = stockMap();
  const stockVal = sum(db.products, (p) => Math.max(0, sm[p.id]) * num(p.buyPrice));
  const low = db.products.filter((p) => sm[p.id] <= num(p.minStock)).sort((a, b) => sm[a.id] - sm[b.id]);
  const encM = sum(txM.filter((t) => t.type === 'in'), (t) => num(t.amount));
  const decM = sum(txM.filter((t) => t.type === 'out'), (t) => num(t.amount));
  const depM = sum(txM.filter((t) => t.type === 'out' && t.expCat), (t) => num(t.amount));
  const kpi = (label, value, sub = '', cls = '') => `<div class="card kpi ${cls}"><div class="label">${label}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const recentTx = [...db.transactions].sort(sortDesc).slice(0, 8);
  const recentSales = [...db.sales].sort(sortDesc).slice(0, 6);

  const html = `
    <div class="quick">
      <button class="btn primary" data-action="newDoc" data-kind="sale">${icon('cart')} Nouvelle vente</button>
      <button class="btn" data-action="newDoc" data-kind="purchase">${icon('truck')} Nouvel achat</button>
      <button class="btn ok" data-action="newTx" data-type="in">${icon('in')} Encaissement</button>
      <button class="btn danger" data-action="newExpense">${icon('receipt')} Dépense</button>
    </div>
    ${backupBanner()}
    <div class="grid kpis">
      ${kpi('Trésorerie totale', money(treso), `${db.wallets.length} portefeuille(s)`, 'accent')}
      ${kpi(`Ventes — ${monthLabel}`, money(ca), `${salesM.length} vente(s)`)}
      ${kpi('Marge brute du mois', `<span class="${marge < 0 ? 'neg' : ''}">${money(marge)}</span>`, ca ? `${Math.round((marge / ca) * 100)} % du CA` : '')}
      ${kpi(`Achats — ${monthLabel}`, money(ach), `${purchM.length} achat(s)`)}
      ${kpi('Créances clients', money(creances), 'Reste à encaisser')}
      ${kpi('Dettes fournisseurs', money(dettes), 'Reste à payer')}
      ${kpi('Flux du mois', `<span class="${encM - decM < 0 ? 'neg' : 'pos'}">${money(encM - decM)}</span>`, `+${moneyTxt(encM)} / −${moneyTxt(decM)}`)}
      ${kpi('Valeur du stock', money(stockVal), `${db.products.length} produit(s), au prix d'achat`)}
      ${kpi('Dépenses du mois', `<a href="#/expenses" class="neg">${money(depM)}</a>`, 'Loyer, salaires, charges…')}
      ${kpi('Bénéfice net du mois', `<span class="${marge - depM < 0 ? 'neg' : 'pos'}">${money(marge - depM)}</span>`, 'Marge brute − dépenses')}
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="section-head"><h3>Portefeuilles</h3><a href="#/treasury" class="small">Trésorerie →</a></div>
        <div class="list">${db.wallets.map((w) => { const b = walletBalance(w); return `<div class="list-item"><span class="grow"><b>${esc(w.name)}</b> <span class="muted small">${WALLET_TYPES[w.type] || ''}</span></span><span class="num ${b < 0 ? 'neg' : ''}">${money(b)}</span></div>`; }).join('')}</div>
      </div>
      <div class="card">
        <div class="section-head"><h3>Alertes de stock</h3><a href="#/products" class="small">Produits →</a></div>
        ${low.length ? `<div class="list">${low.slice(0, 8).map((p) => `<div class="list-item"><span class="grow">${esc(p.name)}</span><span class="badge ${sm[p.id] <= 0 ? 'bad' : 'warn'}">${qty(sm[p.id])} ${esc(p.unit || '')}</span></div>`).join('')}</div>` : '<p class="muted small">Aucun produit sous le seuil minimum.</p>'}
      </div>
      <div class="card">
        <div class="section-head"><h3>Dernières ventes</h3><a href="#/sales" class="small">Tout voir →</a></div>
        ${recentSales.length ? `<div class="list">${recentSales.map((d) => { const [s, c] = docStatus('sale', d); return `<div class="list-item" data-action="viewDoc" data-kind="sale" data-id="${d.id}" style="cursor:pointer"><span class="grow"><b>${esc(d.number)}</b> · ${esc(docPartyName('sale', d))}<br><span class="muted small">${fmtDate(d.date)}</span></span><span class="badge ${c}">${s}</span><span class="num">${money(docTotal(d))}</span></div>`; }).join('')}</div>` : '<p class="muted small">Aucune vente.</p>'}
      </div>
      <div class="card">
        <div class="section-head"><h3>Derniers mouvements</h3><a href="#/treasury" class="small">Tout voir →</a></div>
        ${recentTx.length ? `<div class="list">${recentTx.map((t) => `<div class="list-item"><span class="grow">${esc(t.category || TX_TYPES[t.type][0])}<br><span class="muted small">${fmtDate(t.date)} · ${esc(txLabel(t) || txWalletLabel(t))}</span></span>${txAmount(t)}</div>`).join('')}</div>` : '<p class="muted small">Aucun mouvement.</p>'}
      </div>
    </div>
    ${!db.products.length && !db.sales.length ? `<div class="card section"><h3>Bienvenue 👋</h3><p class="muted">Commencez par ajouter vos produits, clients et fournisseurs — ou chargez des données de démonstration pour explorer l'application.</p><div class="actions-row"><a class="btn primary" href="#/products">${icon('box')} Ajouter des produits</a><button class="btn" data-action="loadDemo">Charger la démo</button></div></div>` : ''}
  `;
  return { title: 'Tableau de bord', html };
}
const sortDesc = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);
const sortAsc = (a, b) => -sortDesc(a, b);

/* ------------------------------- Produits ------------------------------ */
function viewProducts() {
  const cats = [...new Set(db.products.map((p) => p.category).filter(Boolean))].sort();
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher un produit, une référence…" data-filter="pq" value="${esc(ui.pq)}">
      <select data-filter="pc"><option value="">Toutes catégories</option>${opts(cats.map((c) => [c, c]), ui.pc)}</select>
      <select data-filter="ps">${opts([['', 'Tout le stock'], ['in', 'En stock'], ['low', 'Sous le seuil'], ['out', 'En rupture']], ui.ps)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.pq), sm = stockMap();
    const rows = db.products
      .filter((p) => (!q || norm(`${p.name} ${p.ref} ${p.category}`).includes(q)) && (!ui.pc || p.category === ui.pc)
        && (!ui.ps || (ui.ps === 'in' ? sm[p.id] > 0 : ui.ps === 'low' ? sm[p.id] <= num(p.minStock) : sm[p.id] <= 0)))
      .sort(byName);
    productRowsVisible = rows.map((p) => p.id);
    if (!db.products.length) return empty('box', 'Aucun produit pour le moment.', `<button class="btn primary" data-action="editProduct">${icon('plus')} Ajouter un produit</button>`);
    if (!rows.length) return empty('box', 'Aucun résultat.');
    return (psel ? bulkBar(rows) : '') + table(['Produit', 'Réf.', 'Catégorie', 'Prix achat#', 'Prix vente#', 'Marge#', 'Stock#', ''], rows.map((p) => {
      const s = sm[p.id], cls = s <= 0 ? 'bad' : s <= num(p.minStock) ? 'warn' : 'ok';
      const mg = num(p.sellPrice) - num(p.buyPrice), on = psel?.has(p.id);
      return `<tr class="clickable ${on ? 'sel' : ''}" data-pid="${p.id}" ${psel ? `data-action="toggleSel" data-id="${p.id}"` : `data-action="go" data-href="#/products/${p.id}"`}>${td('', (psel ? `<span class="sel-box">${on ? icon('check') : ''}</span>` : '') + esc(p.name), 'td-main')}${td('Réf.', esc(p.ref || '—'))}${td('Catégorie', esc(p.category || '—'))}
        ${td('Prix achat', money(p.buyPrice), 'num')}${td('Prix vente', money(p.sellPrice), 'num')}
        ${td('Marge', `${money(mg)}${num(p.sellPrice) ? ` <span class="muted small">(${Math.round((mg / num(p.sellPrice)) * 100)} %)</span>` : ''}`, 'num')}
        ${td('Stock', `<span class="badge ${cls}">${qty(s)} ${esc(p.unit || '')}</span>`, 'num')}
        ${psel ? td('', '') : td('', btnI('go', 'layers', 'Mouvements', `data-href="#/products/${p.id}"`) + btnI('adjustStock', 'plus', 'Ajuster le stock', `data-product="${p.id}"`) + btnI('editProduct', 'edit', 'Modifier', `data-id="${p.id}"`) + btnI('deleteProduct', 'trash', 'Supprimer', `data-id="${p.id}"`, 'danger'), 'td-actions')}</tr>`;
    }));
  };
  return { title: 'Produits', html, list, actions: `${db.products.length ? `<button class="btn ${psel ? 'primary' : ''}" data-action="${psel ? 'selDone' : 'selStart'}" title="Sélection multiple">${icon('check')}<span class="lbl">${psel ? 'Terminer' : 'Sélectionner'}</span></button>` : ''}<button class="btn" data-action="importOpen" data-kind="products" title="Importer depuis Excel / CSV">${icon('upload')}<span class="lbl">Importer</span></button><button class="btn primary" data-action="editProduct">${icon('plus')}<span class="lbl">Produit</span></button>` };
}

function productForm(id) {
  const p = id ? byId(db.products, id) : null;
  const d = p || { name: '', ref: '', category: '', unit: 'pcs', buyPrice: '', sellPrice: '', initialStock: 0, minStock: 0 };
  const cats = [...new Set(db.products.map((x) => x.category).filter(Boolean))];
  openModal({
    title: p ? 'Modifier le produit' : 'Nouveau produit',
    body: `<div class="form-grid">
      ${field('Désignation *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
      ${field('Référence / code', inp('ref', d.ref, 'autocomplete="off"'))}
      ${field('Catégorie', inp('category', d.category, 'list="catList" autocomplete="off"') + `<datalist id="catList">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      ${field("Prix d'achat", numInp('buyPrice', d.buyPrice, 'min="0"'))}
      ${field('Prix de vente', numInp('sellPrice', d.sellPrice, 'min="0"'))}
      ${field('Unité', inp('unit', d.unit, 'list="unitList" placeholder="pcs, kg, m…"') + '<datalist id="unitList"><option value="pcs"><option value="kg"><option value="g"><option value="L"><option value="m"><option value="carton"><option value="paquet"></datalist>')}
      ${field('Stock minimum (alerte)', numInp('minStock', d.minStock, 'min="0"'))}
      ${field('Stock initial', numInp('initialStock', d.initialStock))}
    </div>
    <p class="hint">Le stock courant est calculé automatiquement : stock initial + achats − ventes.</p>`,
    onSubmit(f) {
      if (!f.name) { toast('La désignation est obligatoire', 'bad'); return false; }
      const twin = db.products.find((x) => x.id !== id && norm(x.name).replace(/\s+/g, ' ').trim() === norm(f.name).replace(/\s+/g, ' '));
      if (twin) { toast(`Le produit « ${twin.name} » existe déjà`, 'bad'); return false; }
      if (f.ref && db.products.some((x) => x.ref && norm(x.ref) === norm(f.ref) && x.id !== id)) { toast('Cette référence existe déjà', 'bad'); return false; }
      const rec = { name: f.name, ref: f.ref, category: f.category, unit: f.unit, buyPrice: num(f.buyPrice), sellPrice: num(f.sellPrice), initialStock: num(f.initialStock), minStock: num(f.minStock) };
      if (p) Object.assign(p, rec); else db.products.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast(p ? 'Produit modifié' : 'Produit ajouté');
    },
  });
}

/* -------------------------- Mouvements de stock ------------------------ */
const MV_TYPES = { init: ['Stock initial', 'info'], purchase: ['Achat', 'ok'], sale: ['Vente', 'bad'], adj: ['Ajustement', 'warn'], retSale: ['Retour client', 'ok'], retPurchase: ['Retour fournisseur', 'bad'] };
const ADJ_REASONS = { in: ['Retour client', 'Correction', 'Don / échantillon reçu', 'Autre entrée'], out: ['Casse / perte', 'Vol', 'Usage interne', 'Retour fournisseur', 'Péremption', 'Autre sortie'] };

// Tous les mouvements, du plus ancien au plus récent, avec le stock après chaque mouvement
function stockMovements() {
  const mv = [];
  for (const p of db.products) if (num(p.initialStock)) mv.push({ key: `i-${p.id}`, date: '', createdAt: 0, productId: p.id, type: 'init', qty: num(p.initialStock), label: 'Stock initial' });
  for (const [kind, sign] of [['purchase', 1], ['sale', -1]]) {
    for (const d of db[KIND[kind].coll]) {
      d.lines.forEach((l, i) => mv.push({ key: `${d.id}-${i}`, date: d.date, createdAt: d.createdAt || 0, productId: l.productId, type: kind, qty: sign * num(l.qty), price: num(l.price), doc: d, label: `${KIND[kind].label} ${d.number}`, party: docPartyName(kind, d) }));
      for (const r of d.returns || []) r.lines.forEach((l, i) => mv.push({ key: `${r.id}-${i}`, date: r.date, createdAt: r.createdAt || 0, productId: l.productId, type: kind === 'sale' ? 'retSale' : 'retPurchase', qty: -sign * num(l.qty), price: num(l.price), doc: d, docKind: kind, label: `Retour ${r.number} (${KIND[kind].label.toLowerCase()} ${d.number})`, party: docPartyName(kind, d) }));
    }
  }
  for (const a of db.adjustments) mv.push({ key: a.id, date: a.date, createdAt: a.createdAt || 0, productId: a.productId, type: 'adj', qty: num(a.qty), adj: a, label: a.reason || 'Ajustement', party: a.note || '' });
  mv.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt);
  const run = {};
  for (const m of mv) m.after = run[m.productId] = round2((run[m.productId] || 0) + m.qty);
  return mv;
}

const productSource = (emptyLabel) => ({
  emptyLabel,
  items: () => { const sm = stockMap(); return [...db.products].sort(byName).map((p) => ({ value: p.id, label: p.name, keys: `${p.ref} ${p.category}`, sub: `${p.ref ? `${p.ref} · ` : ''}Stock ${qty(sm[p.id])} ${p.unit || ''}` })); },
});

function mvRows(rows, showProduct = true) {
  return rows.map((m) => {
    const p = byId(db.products, m.productId), [tl, tc] = MV_TYPES[m.type];
    const clickable = m.doc ? `class="clickable" data-action="viewDoc" data-kind="${m.docKind || m.type}" data-id="${m.doc.id}"` : '';
    const actions = m.adj ? btnI('editAdj', 'edit', 'Modifier', `data-id="${m.adj.id}"`) + btnI('deleteAdj', 'trash', 'Supprimer', `data-id="${m.adj.id}"`, 'danger') : '';
    return `<tr ${clickable}>
      ${td('', showProduct ? `${esc(p?.name || '(supprimé)')} <span class="muted small" style="font-weight:400">· ${m.date ? fmtDate(m.date) : 'initial'}</span>` : (m.date ? fmtDate(m.date) : '—'), 'td-main')}
      ${showProduct ? td('Date', m.date ? fmtDate(m.date) : '—') : ''}
      ${td('Type', `<span class="badge ${tc}">${tl}</span>`)}
      ${td('Opération', `${esc(m.label)}${m.party ? ` <span class="muted small">· ${esc(m.party)}</span>` : ''}`)}
      ${td('Entrée', m.qty > 0 ? `<b class="pos">+${qty(m.qty)}</b>` : '', 'num')}
      ${td('Sortie', m.qty < 0 ? `<b class="neg">−${qty(-m.qty)}</b>` : '', 'num')}
      ${td('Stock après', `<b>${qty(m.after)}</b> ${esc(p?.unit || '')}`, 'num')}
      ${td('', actions, 'td-actions')}</tr>`;
  });
}

function viewStock() {
  registerCombo('stockProd', productSource('Tous les produits'));
  ui.sp ??= ''; ui.st ??= ''; ui.sf ??= ''; ui.sto ??= '';
  const html = `
    <div class="toolbar">
      <div class="search">${combo({ src: 'stockProd', value: ui.sp, placeholder: 'Filtrer par produit…', attrs: 'data-filter="sp"' })}</div>
      <select data-filter="st">${opts([['', 'Tous les mouvements'], ['in', 'Entrées'], ['out', 'Sorties'], ['purchase', 'Achats'], ['sale', 'Ventes'], ['retSale', 'Retours clients'], ['retPurchase', 'Retours fournisseurs'], ['adj', 'Ajustements']], ui.st)}</select>
      <input type="date" data-filter="sf" value="${esc(ui.sf)}" title="Du">
      <input type="date" data-filter="sto" value="${esc(ui.sto)}" title="Au">
    </div>
    <div id="list"></div>`;
  const list = () => {
    const rows = stockMovements().filter((m) => (!ui.sp || m.productId === ui.sp)
      && (!ui.st || (ui.st === 'in' ? m.qty > 0 : ui.st === 'out' ? m.qty < 0 : m.type === ui.st))
      && (!ui.sf || (m.date && m.date >= ui.sf)) && (!ui.sto || (m.date || '') <= ui.sto)).reverse();
    if (!rows.length) return empty('layers', db.products.length ? 'Aucun mouvement pour ces filtres.' : 'Aucun produit pour le moment.');
    const inQ = sum(rows.filter((m) => m.qty > 0), (m) => m.qty), outQ = -sum(rows.filter((m) => m.qty < 0), (m) => m.qty);
    const chips = `<div class="chips"><div class="chip">Entrées<b class="pos">+${qty(inQ)}</b></div><div class="chip">Sorties<b class="neg">−${qty(outQ)}</b></div><div class="chip">Mouvements<b>${rows.length}</b></div>${ui.sp ? `<div class="chip">Stock actuel<b>${qty(stockMap()[ui.sp] ?? 0)}</b></div>` : ''}</div>`;
    return chips + table(['Produit', 'Date', 'Type', 'Opération', 'Entrée#', 'Sortie#', 'Stock après#', ''], mvRows(rows.slice(0, 500)))
      + (rows.length > 500 ? `<p class="hint">500 mouvements affichés sur ${rows.length} : utilisez les filtres.</p>` : '');
  };
  return { title: 'Mouvements de stock', html, list, actions: `<button class="btn primary" data-action="adjustStock" data-product="${esc(ui.sp)}">${icon('plus')}<span class="lbl">Ajustement / inventaire</span></button>` };
}

function viewProductHistory(id) {
  const p = byId(db.products, id);
  if (!p) return { title: 'Produit', html: empty('eye', 'Produit introuvable.', '<a class="btn" href="#/products">Retour</a>') };
  const mv = stockMovements().filter((m) => m.productId === id);
  const stock = stockMap()[id];
  const buys = mv.filter((m) => m.type === 'purchase'), sells = mv.filter((m) => m.type === 'sale'), adjs = mv.filter((m) => m.type === 'adj');
  const sold = -sum(sells, (m) => m.qty), ca = sum(sells, (m) => -m.qty * m.price);
  const marge = sum(db.sales, (d) => sum(d.lines.filter((l) => l.productId === id), (l) => (num(l.price) - num(l.cost)) * num(l.qty)));
  const lastBuy = buys.at(-1), lastSale = sells.at(-1);
  const cls = stock <= 0 ? 'bad' : stock <= num(p.minStock) ? 'warn' : 'ok';
  const html = `
    <p><a href="#/products" class="small">← Produits</a></p>
    <div class="grid kpis">
      <div class="card kpi accent"><div class="label">Stock actuel</div><div class="value">${qty(stock)} ${esc(p.unit || '')}</div><div class="sub">Seuil d'alerte : ${qty(num(p.minStock))} · <span class="badge ${cls}" style="background:rgba(255,255,255,.85)">${stock <= 0 ? 'Rupture' : stock <= num(p.minStock) ? 'Bas' : 'OK'}</span></div></div>
      <div class="card kpi"><div class="label">Valeur du stock</div><div class="value">${money(Math.max(0, stock) * num(p.buyPrice))}</div><div class="sub">au prix d'achat (${money(p.buyPrice)})</div></div>
      <div class="card kpi"><div class="label">Total acheté</div><div class="value">${qty(sum(buys, (m) => m.qty))}</div><div class="sub">${money(sum(buys, (m) => m.qty * m.price))} · ${buys.length} achat(s)</div></div>
      <div class="card kpi"><div class="label">Total vendu</div><div class="value">${qty(sold)}</div><div class="sub">${money(ca)} · ${sells.length} vente(s)</div></div>
      <div class="card kpi"><div class="label">Marge réalisée</div><div class="value ${marge < 0 ? 'neg' : ''}">${money(marge)}</div><div class="sub">${ca ? `${Math.round((marge / ca) * 100)} % du CA` : '—'}</div></div>
      <div class="card kpi"><div class="label">Ajustements</div><div class="value">${adjs.length ? `${sum(adjs, (m) => m.qty) > 0 ? '+' : ''}${qty(sum(adjs, (m) => m.qty))}` : '0'}</div><div class="sub">${adjs.length} ajustement(s)</div></div>
    </div>
    <div class="card section">
      <dl class="info-list">
        <dt>Référence</dt><dd>${esc(p.ref || '—')}</dd>
        <dt>Catégorie</dt><dd>${esc(p.category || '—')}</dd>
        <dt>Prix vente</dt><dd>${money(p.sellPrice)}</dd>
        <dt>Dernier achat</dt><dd>${lastBuy ? `${fmtDate(lastBuy.date)} · ${qty(lastBuy.qty)} × ${money(lastBuy.price)} · ${esc(lastBuy.party)}` : '—'}</dd>
        <dt>Dernière vente</dt><dd>${lastSale ? `${fmtDate(lastSale.date)} · ${qty(-lastSale.qty)} × ${money(lastSale.price)} · ${esc(lastSale.party)}` : '—'}</dd>
      </dl>
      <div class="actions-row">
        <button class="btn primary" data-action="adjustStock" data-product="${p.id}">${icon('plus')} Ajustement / inventaire</button>
        <button class="btn" data-action="editProduct" data-id="${p.id}">${icon('edit')} Modifier le produit</button>
      </div>
    </div>
    <div class="section"><div class="section-head"><h3>Historique des mouvements</h3></div>
      ${mv.length ? table(['Date', 'Type', 'Opération', 'Entrée#', 'Sortie#', 'Stock après#', ''], mvRows([...mv].reverse(), false)) : empty('layers', 'Aucun mouvement.')}
    </div>`;
  return { title: p.name, html };
}

function adjustForm(productId, id) {
  const a = id ? byId(db.adjustments, id) : null;
  if (!db.products.length) return toast("Ajoutez d'abord des produits", 'warn');
  registerCombo('adjProd', productSource());
  const mode0 = a ? (num(a.qty) >= 0 ? 'in' : 'out') : 'count';
  const d = a ? { ...a, qty: Math.abs(num(a.qty)) } : { productId: productId || '', date: today(), qty: '', reason: '', note: '' };
  openModal({
    title: a ? "Modifier l'ajustement" : 'Ajustement de stock / inventaire',
    body: `<div class="form-grid">
        ${field('Produit *', combo({ name: 'productId', src: 'adjProd', value: d.productId, placeholder: 'Rechercher un produit…', disabled: !!a }), 'full')}
        ${field('Type', sel('mode', [...(a ? [] : [['count', 'Inventaire (quantité comptée)']]), ['in', 'Entrée (+)'], ['out', 'Sortie (−)']], mode0))}
        ${field('Date', inp('date', d.date, 'type="date" required'))}
        ${field('<span id="qtyLabel">Quantité</span>', numInp('qty', d.qty, 'min="0" required'))}
        ${field('Motif', inp('reason', d.reason, 'list="reasonList" autocomplete="off"') + '<datalist id="reasonList"></datalist>')}
        ${field('Note', inp('note', d.note), 'full')}
      </div>
      <p class="hint" id="adjInfo"></p>`,
    onMount(form) {
      const info = () => {
        const pid = form.elements.productId.value, mode = form.elements.mode.value, cur = pid ? stockMap()[pid] ?? 0 : null;
        const p = byId(db.products, pid), u = esc(p?.unit || '');
        $('#qtyLabel', form).textContent = mode === 'count' ? 'Quantité comptée *' : 'Quantité *';
        $('#reasonList', form).innerHTML = (mode === 'count' ? ['Inventaire'] : ADJ_REASONS[mode]).map((r) => `<option value="${esc(r)}">`).join('');
        if (!form.elements.reason.value || form.elements.reason.dataset.auto) { form.elements.reason.value = mode === 'count' ? 'Inventaire' : ''; form.elements.reason.dataset.auto = '1'; }
        let txt = '';
        if (cur !== null) {
          const base = a ? cur - num(a.qty) : cur, q = num(form.elements.qty.value);
          const after = mode === 'count' ? q : base + (mode === 'in' ? q : -q);
          txt = `Stock ${a ? 'hors cet ajustement' : 'actuel'} : <b>${qty(base)} ${u}</b>`;
          if (form.elements.qty.value !== '') txt += ` → après : <b>${qty(after)} ${u}</b>${mode === 'count' ? ` (écart ${after - base >= 0 ? '+' : ''}${qty(after - base)})` : ''}`;
        }
        $('#adjInfo', form).innerHTML = txt;
      };
      form.elements.reason.addEventListener('input', (e) => delete e.target.dataset.auto);
      form.addEventListener('input', info); form.addEventListener('change', info);
      info();
    },
    onSubmit(f) {
      const pid = a ? a.productId : f.productId;
      if (!pid) { toast('Choisissez un produit', 'bad'); return false; }
      if (f.qty === '' || num(f.qty) < 0) { toast('Quantité invalide', 'bad'); return false; }
      let q = num(f.qty);
      if (f.mode === 'count') {
        q = round2(q - stockMap()[pid]);
        if (Math.abs(q) < 1e-9) { toast('Aucun écart : le stock est déjà juste'); return; }
      } else if (f.mode === 'out') q = -q;
      if (!q) { toast('Quantité invalide', 'bad'); return false; }
      const rec = { productId: pid, date: f.date || today(), qty: q, reason: f.reason || (f.mode === 'count' ? 'Inventaire' : q > 0 ? 'Entrée' : 'Sortie'), note: f.note };
      if (a) Object.assign(a, rec); else db.adjustments.push({ id: uid(), createdAt: Date.now(), ...rec });
      commit();
      toast(`Stock ajusté : ${q > 0 ? '+' : '−'}${qty(Math.abs(q))} · ${byId(db.products, pid).name}`);
    },
  });
}

/* ------------------------- Ventes / Achats ----------------------------- */
function viewDocs(kind) {
  const K = KIND[kind];
  ui.dq[kind] ??= ''; ui.ds[kind] ??= ''; ui.dm[kind] ??= '';
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="N°, ${PARTY[K.party].label.toLowerCase()}, produit…" data-filter="dq.${kind}" value="${esc(ui.dq[kind])}">
      <select data-filter="ds.${kind}">${opts([['', 'Tous les statuts'], ['unpaid', 'Non payé'], ['partial', 'Partiel'], ['paid', 'Payé'], ['open', 'Non soldé']], ui.ds[kind])}</select>
      <input type="month" data-filter="dm.${kind}" value="${esc(ui.dm[kind])}" title="Mois">
    </div>
    ${typeof closedNote === 'function' ? closedNote(kind) : ''}
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.dq[kind]), st = ui.ds[kind], mo = ui.dm[kind];
    const rows = db[K.coll].filter((d) => {
      if (docClosed(kind, d)) return false;
      if (mo && !d.date.startsWith(mo)) return false;
      if (st) { const s = docStatus(kind, d)[2]; if (st === 'open' ? s === 'paid' : s !== st) return false; }
      if (q) { const hay = `${d.number} ${docPartyName(kind, d)} ${d.note} ${d.lines.map((l) => byId(db.products, l.productId)?.name).join(' ')}`; if (!norm(hay).includes(q)) return false; }
      return true;
    }).sort(sortDesc);
    const S = dsel?.kind === kind ? dsel.set : null;
    docRowsVisible = rows.map((d) => d.id);
    if (!db[K.coll].some((d) => !docClosed(kind, d))) return empty(kind === 'sale' ? 'cart' : 'truck', `Aucun${K.fem ? 'e' : ''} ${K.label.toLowerCase()} enregistré${K.fem ? 'e' : ''}.`, `<button class="btn primary" data-action="newDoc" data-kind="${kind}">${icon('plus')} Nouve${K.fem ? 'lle' : 'l'} ${K.label.toLowerCase()}</button>`);
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    let T = 0, P = 0;
    const trs = rows.map((d) => {
      const t = docTotal(d), p = docPaid(kind, d), [s, c] = docStatus(kind, d); T += t; P += p;
      const on = S?.has(d.id);
      return `<tr class="clickable ${on ? 'sel' : ''}" data-did="${d.id}" ${S ? `data-action="toggleDocSel" data-id="${d.id}"` : `data-action="viewDoc" data-kind="${kind}" data-id="${d.id}"`}>
        ${td('', `${S ? `<span class="sel-box">${on ? icon('check') : ''}</span>` : ''}${esc(d.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(d.date)}</span>`, 'td-main')}
        ${td(PARTY[K.party].label, esc(docPartyName(kind, d)))}
        ${td('Total', money(t), 'num')}${td('Payé', money(p), 'num')}${td('Reste', `<b>${money(t - p)}</b>`, 'num')}
        ${td('Statut', `<span class="badge ${c}">${s}</span>`)}
        ${S ? td('', '') : td('', (t - p > EPS ? btnI('payDoc', 'pay', 'Ajouter un paiement', `data-kind="${kind}" data-id="${d.id}"`) : '')
          + btnI('printDoc', 'print', 'Imprimer', `data-kind="${kind}" data-id="${d.id}"`)
          + btnI('editDoc', 'edit', 'Modifier', `data-kind="${kind}" data-id="${d.id}"`)
          + btnI('deleteDoc', 'trash', 'Supprimer', `data-kind="${kind}" data-id="${d.id}"`, 'danger'), 'td-actions')}</tr>`;
    });
    const foot = `<tfoot><tr>${td('', `${rows.length} document(s)`, 'td-main')}${td('', '')}${td('Total', money(T), 'num')}${td('Payé', money(P), 'num')}${td('Reste', money(T - P), 'num')}${td('', '')}${td('', '')}</tr></tfoot>`;
    return (S ? docBulkBar(kind, rows) : '') + table(['N° / date', PARTY[K.party].label, 'Total#', 'Payé#', 'Reste#', 'Statut', ''], trs, foot);
  };
  const selOn = dsel?.kind === kind;
  return { title: K.plural, html, list, actions: `${db[K.coll].length ? `<button class="btn ${selOn ? 'primary' : ''}" data-action="${selOn ? 'docSelDone' : 'docSelStart'}" data-kind="${kind}" title="Sélection multiple">${icon('check')}<span class="lbl">${selOn ? 'Terminer' : 'Sélectionner'}</span></button>` : ''}<button class="btn" data-action="importOpen" data-kind="${kind}" title="Importer depuis Excel / CSV">${icon('upload')}<span class="lbl">Importer</span></button><button class="btn primary" data-action="newDoc" data-kind="${kind}">${icon('plus')}<span class="lbl">Nouve${K.fem ? 'lle' : 'l'} ${K.label.toLowerCase()}</span></button>` };
}

function docForm(kind, id, preset = {}) {
  const K = KIND[kind], P = PARTY[K.party];
  const doc = id ? byId(db[K.coll], id) : null;
  if (!db.products.length) {
    return openModal({ title: `Nouve${K.fem ? 'lle' : 'l'} ${K.label.toLowerCase()}`, readOnly: true, body: empty('box', "Ajoutez d'abord au moins un produit.", `<a class="btn primary" href="#/products" data-close>${icon('box')} Aller aux produits</a>`) });
  }
  const d = doc ? structuredClone(doc) : { date: today(), partyId: preset.partyId || '', lines: preset.lines || [{ productId: '', qty: 1, price: '' }], discount: '', note: '' };
  const sm = stockMap(doc?.id);
  const oldCost0 = {}; (doc?.lines || []).forEach((l) => (oldCost0[l.productId] = num(l.cost)));
  const priceWarning = (pid, price) => {
    const p = byId(db.products, pid); if (!p || price === '') return '';
    const cost = oldCost0[pid] ?? num(p.buyPrice), v = num(price);
    if (v <= 0) return 'Vente à 0';
    if (v < cost - EPS) return `Sous le prix d'achat (${moneyTxt(cost)})`;
    return '';
  };
  registerCombo('party', partySource(K.party, K.noParty));
  // Produits : « déjà ajouté » si présent sur une autre ligne du document
  registerCombo('prod', {
    items: (c) => {
      const own = c ? $('input[type=hidden]', c).value : '';
      const used = new Set($$('#lines .l-prod', modal).map((i) => i.value).filter((v) => v && v !== own));
      return [...db.products].sort(byName).map((p) => ({
        value: p.id, label: p.name, keys: `${p.ref} ${p.category}`,
        sub: `${p.ref ? `${p.ref} · ` : ''}Stock ${qty(sm[p.id])} ${p.unit || ''} · ${moneyTxt(p[K.priceField])}`,
        badge: used.has(p.id) ? 'déjà ajouté' : '',
      }));
    },
  });
  const lineHtml = (l) => `<div class="line">
      ${combo({ cls: 'l-prod', src: 'prod', value: l.productId, placeholder: 'Rechercher un produit (nom, réf.)…' })}
      <label class="mini"><span>Qté</span><input class="l-qty" type="number" step="any" min="0" inputmode="decimal" value="${esc(l.qty)}"></label>
      <label class="mini"><span>Prix unitaire</span><input class="l-price" type="number" step="any" min="0" inputmode="decimal" value="${esc(l.price)}"></label>
      <div class="l-total"></div>
      <button type="button" class="icon-btn danger l-del" title="Retirer la ligne" aria-label="Retirer la ligne">${icon('trash')}</button>
    </div>`;

  openModal({
    title: doc ? `Modifier ${K.label.toLowerCase()} ${doc.number}` : `Nouve${K.fem ? 'lle' : 'l'} ${K.label.toLowerCase()}`,
    wide: true,
    body: `<div class="form-grid">
        ${field('Date', inp('date', d.date, 'type="date" required'))}
        ${field(P.label, combo({ name: 'partyId', src: 'party', value: d.partyId, placeholder: `Rechercher… (vide = ${K.noParty})` }))}
      </div>
      <h3>Articles</h3>
      <div class="lines" id="lines">${d.lines.map(lineHtml).join('')}</div>
      <button type="button" class="btn sm" id="addLine">${icon('plus')} Ajouter une ligne</button>
      <div class="form-grid" style="margin-top:14px">
        ${field('Remise (montant)', numInp('discount', d.discount, 'min="0" placeholder="0"'))}
        <div class="total-box"><span>Total</span><strong id="docTotal"></strong></div>
      </div>
      ${doc && docReturned(doc) ? `<p class="hint">Retours déjà enregistrés sur ce document : <b>−${money(docReturned(doc))}</b> (déduits du total).</p>` : ''}
      ${doc ? `<p class="hint">Déjà réglé : <b>${money(docPaid(kind, doc))}</b>. Les paiements se gèrent depuis la fiche du document ou la trésorerie.</p>`
        : `<fieldset><legend>${kind === 'sale' ? 'Encaissement immédiat' : 'Paiement immédiat'}</legend><div class="form-grid">
            ${field('Montant payé', `<div class="input-row">${numInp('payAmount', '', 'min="0" placeholder="0"')}<button type="button" class="btn sm" id="payAll">Tout</button></div>`)}
            ${field('Portefeuille', sel('payWallet', walletOpts(), db.wallets[0]?.id))}
          </div></fieldset>`}
      ${kind === 'purchase' ? '<label class="check"><input type="checkbox" name="updatePrices" checked> Mettre à jour le prix d\'achat des produits avec ces prix</label>' : ''}
      ${field('Note', `<textarea name="note" rows="2">${esc(d.note)}</textarea>`)}`,
    onMount(form) {
      const linesEl = $('#lines', form);
      const recalc = () => {
        let t = 0;
        $$('.line', linesEl).forEach((r) => {
          const lt = num($('.l-qty', r).value) * num($('.l-price', r).value); t += lt;
          // Vente : alerte si le prix est nul ou inférieur au prix d'achat
          const w = kind === 'sale' ? priceWarning($('.l-prod', r).value, $('.l-price', r).value) : '';
          $('.l-total', r).innerHTML = esc(moneyTxt(lt)) + (w ? `<span class="l-warn">⚠ ${esc(w)}</span>` : '');
          $('.l-price', r).classList.toggle('below', !!w);
        });
        t = Math.max(0, round2(t - num(form.elements.discount.value)));
        $('#docTotal', form).textContent = moneyTxt(t);
        return t;
      };
      linesEl.addEventListener('input', recalc);
      const blank = () => lineHtml({ productId: '', qty: 1, price: '' });
      const removeLine = (line) => {
        if ($$('.line', linesEl).length > 1) line.remove();
        else line.outerHTML = blank();
      };
      linesEl.addEventListener('change', (e) => {
        if (!e.target.classList.contains('l-prod')) return;
        const line = e.target.closest('.line'), pid = e.target.value;
        // Produit déjà présent sur une autre ligne : on cumule la quantité au lieu de dupliquer
        const other = pid && $$('.line', linesEl).find((r) => r !== line && $('.l-prod', r).value === pid);
        if (other) {
          const q = $('.l-qty', other);
          q.value = round2(num(q.value) + (num($('.l-qty', line).value) || 1));
          removeLine(line);
          other.classList.remove('flash'); void other.offsetWidth; other.classList.add('flash');
          toast(`${byId(db.products, pid).name} : déjà dans la liste, quantité portée à ${qty(num(q.value))}`);
          recalc();
          q.focus(); q.select();
          return;
        }
        const p = byId(db.products, pid);
        if (p) { $('.l-price', line).value = num(p[K.priceField]); const q = $('.l-qty', line); q.focus(); q.select(); }
        recalc();
      });
      linesEl.addEventListener('click', (e) => {
        const b = e.target.closest('.l-del'); if (!b) return;
        removeLine(b.closest('.line'));
        recalc();
      });
      $('#addLine', form).onclick = () => {
        // réutilise une ligne vide existante plutôt que d'en ajouter une autre
        const emptyLine = $$('.line', linesEl).find((r) => !$('.l-prod', r).value);
        if (!emptyLine) linesEl.insertAdjacentHTML('beforeend', blank());
        recalc();
        $('.combo-input', emptyLine || $('.line:last-child', linesEl)).focus();
      };
      form.elements.discount.addEventListener('input', recalc);
      $('#payAll', form)?.addEventListener('click', () => { form.elements.payAmount.value = recalc(); });
      recalc();
    },
    onSubmit(f, form) {
      const oldCost = {}; (doc?.lines || []).forEach((l) => (oldCost[l.productId] = l.cost));
      // Fusion de sécurité : un produit = une ligne (même produit + même prix => quantités cumulées)
      const lines = [];
      for (const r of $$('.line', form)) {
        const l = { productId: $('.l-prod', r).value, qty: num($('.l-qty', r).value), price: num($('.l-price', r).value) };
        if (!l.productId || l.qty <= 0) continue;
        const same = lines.find((x) => x.productId === l.productId);
        if (same && same.price !== l.price) { toast(`${byId(db.products, l.productId).name} apparaît deux fois avec des prix différents`, 'bad'); return false; }
        if (same) same.qty = round2(same.qty + l.qty); else lines.push(l);
      }
      if (!lines.length) { toast('Ajoutez au moins un article avec une quantité', 'bad'); return false; }
      if (kind === 'sale') {
        lines.forEach((l) => (l.cost = oldCost[l.productId] ?? num(byId(db.products, l.productId)?.buyPrice)));
        const need = {}; lines.forEach((l) => (need[l.productId] = (need[l.productId] || 0) + l.qty));
        const short = Object.entries(need).filter(([pid, q]) => q > sm[pid] + 1e-9).map(([pid]) => `• ${byId(db.products, pid).name} (disponible : ${qty(sm[pid])})`);
        if (short.length && !confirm(`Stock insuffisant :\n${short.join('\n')}\n\nEnregistrer quand même ?`)) return false;
        const low = lines.filter((l) => l.price <= 0 || l.price < num(l.cost) - EPS)
          .map((l) => `• ${byId(db.products, l.productId).name} : ${l.price <= 0 ? 'vendu à 0' : `vendu ${moneyTxt(l.price)}, acheté ${moneyTxt(l.cost)}`} (perte ${moneyTxt((num(l.cost) - l.price) * l.qty)})`);
        if (low.length && !confirm(`⚠ Attention : prix de vente nul ou inférieur au prix d'achat\n\n${low.join('\n')}\n\nEnregistrer quand même ?`)) return false;
      }
      if (periodLocked(f.date || today())) return false;
      const rec = { date: f.date || today(), partyId: f.partyId, lines, discount: num(f.discount), note: f.note };
      const total = docTotal(rec), pay = num(f.payAmount);
      if (pay > total + EPS) { toast('Le montant payé dépasse le total', 'bad'); return false; }
      if (pay > 0 && !f.payWallet) { toast('Choisissez un portefeuille', 'bad'); return false; }
      let saved;
      if (doc) {
        Object.assign(doc, rec); saved = doc;
        db.transactions.forEach((t) => { if (t.docType === kind && t.docId === doc.id) { t.partyId = doc.partyId; t.partyType = doc.partyId ? K.party : ''; } });
        if (docPaid(kind, doc) > docTotal(doc) + EPS) toast('Attention : les paiements dépassent le nouveau total', 'warn');
      } else {
        saved = { id: uid(), number: nextNumber(kind), createdAt: Date.now(), ...rec };
        db[K.coll].push(saved);
        if (pay > 0) addTx({ date: saved.date, type: K.txType, walletId: f.payWallet, amount: pay, category: K.label, partyType: saved.partyId ? K.party : '', partyId: saved.partyId, docType: kind, docId: saved.id, note: '' });
      }
      if (kind === 'purchase' && f.updatePrices) lines.forEach((l) => { const p = byId(db.products, l.productId); if (p) p.buyPrice = l.price; });
      commit();
      toast(`${K.label} ${saved.number} enregistré${K.fem ? 'e' : ''}`);
    },
  });
}

function docView(kind, id) {
  const K = KIND[kind], d = byId(db[K.coll], id); if (!d) return;
  const t = docTotal(d), p = docPaid(kind, d), [s, c] = docStatus(kind, d);
  const pays = docTxs(kind, d).sort(sortAsc), locked = docClosed(kind, d);
  openModal({
    title: `${K.label} ${d.number}`, wide: true, readOnly: true,
    body: `${locked ? `<p class="hint">${icon('lock')} Document clôturé (période close jusqu'au ${fmtDate(closedUntil())}) : lecture seule.</p>` : ''}<div class="doc-head">
        <div><span>Date</span>${fmtDate(d.date)}</div>
        <div><span>${PARTY[K.party].label}</span>${d.partyId ? `<a href="#/${PARTY[K.party].route}/${d.partyId}" data-close>${esc(docPartyName(kind, d))}</a>` : esc(K.noParty)}</div>
        <div><span>Statut</span><span class="badge ${c}">${s}</span></div>
      </div>
      <table class="mini-tbl"><thead><tr><th>Produit</th><th class="num">Qté</th><th class="num">P.U.</th><th class="num">Total</th></tr></thead><tbody>
        ${d.lines.map((l) => { const pr = byId(db.products, l.productId); return `<tr><td>${esc(pr?.name || '(produit supprimé)')}</td><td class="num">${qty(l.qty)} ${esc(pr?.unit || '')}</td><td class="num">${money(l.price)}</td><td class="num">${money(lineTotal(l))}</td></tr>`; }).join('')}
      </tbody></table>
      <div class="totals">
        ${num(d.discount) || docReturned(d) ? `<div><span>Sous-total</span><span>${money(docSubtotal(d))}</span></div>${num(d.discount) ? `<div><span>Remise</span><span>−${money(d.discount)}</span></div>` : ''}${docReturned(d) ? `<div><span>Retours</span><span>−${money(docReturned(d))}</span></div>` : ''}` : ''}
        <div class="grand"><span>Total</span><span>${money(t)}</span></div>
        <div><span>Payé</span><span class="pos">${money(p)}</span></div>
        <div><span>Reste</span><b class="${t - p > EPS ? 'neg' : ''}">${money(t - p)}</b></div>
        ${kind === 'sale' ? `<div class="muted small"><span>Marge brute</span><span>${money(docMargin(d))}</span></div>` : ''}
      </div>
      <h3 style="margin-top:16px">Paiements</h3>
      ${pays.length ? `<div class="list">${pays.map((x) => `<div class="list-item"><span class="grow">${fmtDate(x.date)} · ${esc(byId(db.wallets, x.walletId)?.name || '?')}${x.note ? ` <span class="muted small">— ${esc(x.note)}</span>` : ''}</span><span class="num">${money(x.amount)}</span>${txClosed(x) ? '' : btnI('deleteTx', 'trash', 'Supprimer le paiement', `data-id="${x.id}" data-reopen="${kind}:${d.id}"`, 'danger')}</div>`).join('')}</div>` : '<p class="muted small">Aucun paiement enregistré.</p>'}
      ${d.note ? `<h3 style="margin-top:16px">Note</h3><p>${esc(d.note)}</p>` : ''}
      ${docReturnsHtml(kind, d)}`,
    footExtra: locked ? `<button type="button" class="btn" data-action="printDoc" data-kind="${kind}" data-id="${d.id}">${icon('print')} Imprimer</button>` : `<button type="button" class="btn" data-action="newReturn" data-kind="${kind}" data-id="${d.id}">${icon('undo')} Retour</button>${t - p > EPS ? `<button type="button" class="btn primary" data-action="payDoc" data-kind="${kind}" data-id="${d.id}">${icon('pay')} Paiement</button>` : ''}
      <button type="button" class="btn" data-action="printDoc" data-kind="${kind}" data-id="${d.id}">${icon('print')} Imprimer</button>
      <button type="button" class="btn" data-action="editDoc" data-kind="${kind}" data-id="${d.id}">${icon('edit')} Modifier</button>`,
  });
}

function payDocForm(kind, id) {
  const K = KIND[kind], d = byId(db[K.coll], id); if (!d) return;
  const rest = docRest(kind, d);
  openModal({
    title: `${kind === 'sale' ? 'Encaissement' : 'Paiement'} — ${K.label} ${d.number}`,
    body: `<p class="hint">${esc(docPartyName(kind, d))} · Total ${money(docTotal(d))} · Reste <b>${money(rest)}</b></p>
      <div class="form-grid">
        ${field('Montant *', numInp('amount', rest, 'min="0.01" required'))}
        ${field('Date', inp('date', today(), 'type="date" required'))}
        ${field('Portefeuille', sel('walletId', walletOpts(), db.wallets[0]?.id), 'full')}
        ${field('Note', inp('note', '', 'placeholder="ex. chèque n°, référence virement…"'), 'full')}
      </div>`,
    submitLabel: 'Valider le paiement',
    onSubmit(f) {
      const a = num(f.amount);
      if (a <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (a > rest + EPS && !confirm(`Le montant dépasse le reste à payer (${moneyTxt(rest)}). Continuer ?`)) return false;
      if (periodLocked(f.date)) return false;
      addTx({ date: f.date, type: K.txType, walletId: f.walletId, amount: a, category: K.label, partyType: d.partyId ? K.party : '', partyId: d.partyId, docType: kind, docId: d.id, note: f.note });
      commit(); toast('Paiement enregistré');
    },
  });
}

function printDoc(kind, id) {
  const K = KIND[kind], d = byId(db[K.coll], id); if (!d) return;
  const S = db.settings, party = d.partyId ? byId(db[PARTY[K.party].coll], d.partyId) : null;
  const t = docTotal(d), p = docPaid(kind, d);
  $('#print').innerHTML = `
    <div class="p-head">
      <div><h1>${esc(S.company)}</h1>${[S.address, S.phone, S.email, S.taxId].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      <div style="text-align:right"><h1>${K.docTitle}</h1><div>N° <b>${esc(d.number)}</b></div><div>Date : ${fmtDate(d.date)}</div></div>
    </div>
    <div class="p-box"><b>${PARTY[K.party].label} :</b> ${esc(party?.name || K.noParty)}${party ? [party.address, party.phone, party.email].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('') : ''}</div>
    <table><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Montant</th></tr></thead><tbody>
      ${d.lines.map((l) => { const pr = byId(db.products, l.productId); return `<tr><td>${esc(pr?.name || '')}${pr?.ref ? ` <small>(${esc(pr.ref)})</small>` : ''}</td><td class="num">${qty(l.qty)} ${esc(pr?.unit || '')}</td><td class="num">${money(l.price)}</td><td class="num">${money(lineTotal(l))}</td></tr>`; }).join('')}
    </tbody></table>
    <div class="p-totals">
      ${num(d.discount) || docReturned(d) ? `<div><span>Sous-total</span><span>${money(docSubtotal(d))}</span></div>${num(d.discount) ? `<div><span>Remise</span><span>−${money(d.discount)}</span></div>` : ''}${docReturned(d) ? `<div><span>Retours</span><span>−${money(docReturned(d))}</span></div>` : ''}` : ''}
      <div class="grand"><span>Total</span><span>${money(t)}</span></div>
      <div><span>Réglé</span><span>${money(p)}</span></div>
      <div><span>Reste à payer</span><span>${money(t - p)}</span></div>
    </div>
    ${d.note ? `<p style="margin-top:24px">${esc(d.note)}</p>` : ''}`;
  closeModal();
  setTimeout(() => window.print(), 60);
}

/* -------------------------- Clients / Fournisseurs --------------------- */
function viewParties(type) {
  const P = PARTY[type], K = KIND[P.docKind];
  ui.cq[type] ??= '';
  const html = `<div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher par nom, téléphone, e-mail…" data-filter="cq.${type}" value="${esc(ui.cq[type])}">
      <select data-filter="cb.${type}">${opts([['', 'Tous'], ['due', `Solde ${P.balLabel.toLowerCase()}`]], ui.cb?.[type])}</select>
    </div><div id="list"></div>`;
  const list = () => {
    const q = norm(ui.cq[type]), onlyDue = ui.cb?.[type] === 'due';
    const all = db[P.coll];
    if (!all.length) return empty(type === 'client' ? 'users' : 'factory', `Aucun ${P.label.toLowerCase()} pour le moment.`, `<button class="btn primary" data-action="editParty" data-type="${type}">${icon('plus')} Ajouter un ${P.label.toLowerCase()}</button> <button class="btn" data-action="importOpen" data-kind="${type}">${icon('upload')} Importer une liste</button>`);
    let totBal = 0;
    const rows = all.filter((c) => !q || norm(`${c.name} ${c.phone} ${c.email} ${c.address}`).includes(q))
      .map((c) => ({ c, bal: partyBalance(type, c.id), docs: db[K.coll].filter((d) => d.partyId === c.id) }))
      .filter((x) => !onlyDue || x.bal > EPS)
      .sort((a, b) => byName(a.c, b.c));
    if (!rows.length) return empty('eye', 'Aucun résultat.');
    const trs = rows.map(({ c, bal, docs }) => {
      totBal += bal;
      return `<tr class="clickable" data-action="go" data-href="#/${P.route}/${c.id}">
        ${td('', esc(c.name), 'td-main')}${td('Téléphone', c.phone ? `<a href="tel:${esc(c.phone)}" onclick="event.stopPropagation()">${esc(c.phone)}</a>` : '—')}
        ${td(K.plural, `${docs.length} · ${money(sum(docs, docTotal))}`, 'num')}
        ${td(P.balLabel, `<b class="${bal > EPS ? 'neg' : bal < -EPS ? 'pos' : ''}">${money(bal)}</b>`, 'num')}
        ${td('', (bal > EPS ? btnI('payParty', 'pay', P.payLabel, `data-type="${type}" data-id="${c.id}"`) : '') + btnI('editParty', 'edit', 'Modifier', `data-type="${type}" data-id="${c.id}"`) + btnI('deleteParty', 'trash', 'Supprimer', `data-type="${type}" data-id="${c.id}"`, 'danger'), 'td-actions')}</tr>`;
    });
    const foot = `<tfoot><tr>${td('', `${rows.length} ${P.label.toLowerCase()}(s)`, 'td-main')}${td('', '')}${td('', '')}${td(`Total ${P.balLabel.toLowerCase()}`, money(totBal), 'num')}${td('', '')}</tr></tfoot>`;
    return table(['Nom', 'Téléphone', `${K.plural}#`, `${P.balLabel}#`, ''], trs, foot);
  };
  return { title: P.plural, html, list, actions: `<button class="btn" data-action="importOpen" data-kind="${type}" title="Importer depuis Excel / CSV">${icon('upload')}<span class="lbl">Importer</span></button><button class="btn primary" data-action="editParty" data-type="${type}">${icon('plus')}<span class="lbl">${P.label}</span></button>` };
}

// Source de recherche clients / fournisseurs, avec création rapide par le nom
function partySource(type, emptyLabel) {
  const P = PARTY[type];
  return {
    emptyLabel,
    items: () => [...db[P.coll]].sort(byName).map((p) => ({ value: p.id, label: p.name, sub: [p.phone, p.address].filter(Boolean).join(' · '), keys: p.email })),
    create: (name) => {
      const rec = { id: uid(), createdAt: Date.now(), name, phone: '', email: '', address: '', opening: 0, notes: '' };
      db[P.coll].push(rec); save();
      toast(`${P.label} « ${name} » créé`);
      return { value: rec.id, label: name };
    },
  };
}

function partyForm(type, id) {
  const P = PARTY[type], c = id ? byId(db[P.coll], id) : null;
  const d = c || { name: '', phone: '', email: '', address: '', opening: '', notes: '' };
  openModal({
    title: c ? `Modifier ${P.label.toLowerCase()}` : `Nouveau ${P.label.toLowerCase()}`,
    body: `<div class="form-grid">
      ${field('Nom / raison sociale *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
      ${field('Téléphone', inp('phone', d.phone, 'type="tel" inputmode="tel"'))}
      ${field('E-mail', inp('email', d.email, 'type="email"'))}
      ${field('Adresse', inp('address', d.address), 'full')}
      ${field(`Solde initial (${P.balLabel.toLowerCase()})`, numInp('opening', d.opening, 'placeholder="0"'))}
      ${field('Notes', `<textarea name="notes" rows="2">${esc(d.notes)}</textarea>`, 'full')}
    </div>`,
    onSubmit(f) {
      if (!f.name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const twin = db[P.coll].find((x) => x.id !== id && norm(x.name).trim() === norm(f.name));
      if (twin && !confirm(`Un ${P.label.toLowerCase()} nommé « ${twin.name} » existe déjà${twin.phone ? ` (${twin.phone})` : ''}.\nCréer quand même un doublon ?`)) return false;
      const rec = { name: f.name, phone: f.phone, email: f.email, address: f.address, opening: num(f.opening), notes: f.notes };
      if (c) Object.assign(c, rec); else db[P.coll].push({ id: uid(), createdAt: Date.now(), ...rec });
      commit(); toast(c ? 'Modifications enregistrées' : `${P.label} ajouté`);
    },
  });
}

function viewParty(type, id) {
  const P = PARTY[type], K = KIND[P.docKind], c = byId(db[P.coll], id);
  if (!c) return { title: P.label, html: empty('eye', 'Introuvable.', `<a class="btn" href="#/${P.route}">Retour</a>`) };
  const docs = db[K.coll].filter((d) => d.partyId === id);
  const txs = db.transactions.filter((t) => t.type !== 'transfer' && t.partyType === type && t.partyId === id);
  const bal = partyBalance(type, id);
  const entries = [
    ...docs.map((d) => ({ date: d.date, createdAt: d.createdAt, label: `${K.label} ${d.number}`, debit: docTotal(d), credit: 0, doc: d })),
    ...txs.map((t) => { const red = t.type === P.reduceTx; return { date: t.date, createdAt: t.createdAt, label: `${red ? (type === 'client' ? 'Règlement reçu' : 'Règlement versé') : TX_TYPES[t.type][0]}${t.docType ? ` (${txLabel(t)})` : t.note ? ` — ${t.note}` : ''}`, debit: red ? 0 : num(t.amount), credit: red ? num(t.amount) : 0 }; }),
  ].sort(sortAsc);
  let run = num(c.opening);
  const rows = [];
  if (num(c.opening)) rows.push(`<tr>${td('', 'Solde initial', 'td-main')}${td('Date', '—')}${td('Facturé', '', 'num')}${td('Réglé', '', 'num')}${td('Solde', money(run), 'num')}</tr>`);
  for (const e of entries) {
    run += e.debit - e.credit;
    rows.push(`<tr ${e.doc ? `class="clickable" data-action="viewDoc" data-kind="${P.docKind}" data-id="${e.doc.id}"` : ''}>${td('', esc(e.label), 'td-main')}${td('Date', fmtDate(e.date))}${td('Facturé', e.debit ? money(e.debit) : '', 'num')}${td('Réglé', e.credit ? `<span class="pos">${money(e.credit)}</span>` : '', 'num')}${td('Solde', `<b>${money(run)}</b>`, 'num')}</tr>`);
  }
  const html = `
    <p><a href="#/${P.route}" class="small">${icon('back').replace('class="ic"', 'class="ic" style="width:14px;height:14px;vertical-align:-2px"')} ${P.plural}</a></p>
    <div class="grid kpis">
      <div class="card kpi ${bal > EPS ? '' : 'accent'}"><div class="label">${P.balLabel}</div><div class="value ${bal > EPS ? 'neg' : ''}">${money(bal)}</div></div>
      <div class="card kpi"><div class="label">Total ${K.plural.toLowerCase()}</div><div class="value">${money(sum(docs, docTotal))}</div><div class="sub">${docs.length} document(s)</div></div>
      <div class="card kpi"><div class="label">Total réglé</div><div class="value">${money(sum(txs.filter((t) => t.type === P.reduceTx), (t) => num(t.amount)))}</div><div class="sub">${txs.length} mouvement(s)</div></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h3>Coordonnées</h3>
        <dl class="info-list">
          <dt>Téléphone</dt><dd>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '—'}</dd>
          <dt>E-mail</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd>
          <dt>Adresse</dt><dd>${esc(c.address || '—')}</dd>
          ${c.notes ? `<dt>Notes</dt><dd>${esc(c.notes)}</dd>` : ''}
        </dl>
        <div class="actions-row">
          <button class="btn primary" data-action="payParty" data-type="${type}" data-id="${c.id}">${icon('pay')} ${P.payLabel}</button>
          <button class="btn" data-action="newDoc" data-kind="${P.docKind}" data-party="${c.id}">${icon('plus')} Nouve${K.fem ? 'lle' : 'l'} ${K.label.toLowerCase()}</button>
          <button class="btn ghost" data-action="editParty" data-type="${type}" data-id="${c.id}">${icon('edit')} Modifier</button>
        </div>
      </div>
    </div>
    <div class="section"><div class="section-head"><h3>Relevé de compte</h3></div>
      ${rows.length ? table(['Opération', 'Date', 'Facturé#', 'Réglé#', 'Solde#'], rows) : empty('eye', 'Aucune opération.')}
    </div>`;
  return { title: c.name, html };
}

function payPartyForm(type, id) {
  const P = PARTY[type], K = KIND[P.docKind], c = byId(db[P.coll], id); if (!c) return;
  const bal = partyBalance(type, id);
  const open = db[K.coll].filter((d) => d.partyId === id && docRest(P.docKind, d) > EPS).sort(sortAsc);
  openModal({
    title: `${P.payLabel} — ${c.name}`,
    body: `<p class="hint">${P.balLabel} : <b>${money(bal)}</b> · ${open.length} document(s) non soldé(s)</p>
      <div class="form-grid">
        ${field('Montant *', numInp('amount', bal > 0 ? bal : '', 'min="0.01" required'))}
        ${field('Date', inp('date', today(), 'type="date" required'))}
        ${field('Portefeuille', sel('walletId', walletOpts(), db.wallets[0]?.id), 'full')}
        ${field('Note', inp('note', '', 'placeholder="ex. chèque n°, virement…"'), 'full')}
      </div>
      ${open.length ? '<label class="check"><input type="checkbox" name="allocate" checked> Affecter automatiquement aux documents non soldés (du plus ancien au plus récent)</label>' : ''}`,
    submitLabel: 'Valider',
    onSubmit(f) {
      let a = num(f.amount);
      if (a <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (periodLocked(f.date)) return false;
      const base = { date: f.date, type: P.reduceTx, walletId: f.walletId, partyType: type, partyId: id, note: f.note };
      if (f.allocate) {
        for (const d of open) {
          if (a <= EPS) break;
          const part = Math.min(a, docRest(P.docKind, d));
          addTx({ ...base, amount: round2(part), category: K.label, docType: P.docKind, docId: d.id });
          a = round2(a - part);
        }
      }
      if (a > EPS) addTx({ ...base, amount: a, category: type === 'client' ? 'Règlement client' : 'Règlement fournisseur' });
      commit(); toast('Règlement enregistré');
    },
  });
}

/* ------------------------------ Trésorerie ----------------------------- */
function addTx(t) { db.transactions.push({ id: uid(), createdAt: Date.now(), docType: '', docId: '', partyType: '', partyId: '', note: '', category: '', ...t, amount: round2(num(t.amount)) }); }
const txWalletLabel = (t) => t.type === 'transfer'
  ? `${byId(db.wallets, t.walletId)?.name || '?'} → ${byId(db.wallets, t.toWalletId)?.name || '?'}`
  : byId(db.wallets, t.walletId)?.name || '?';
const txAmount = (t) => t.type === 'in' ? `<b class="num pos">+${money(t.amount)}</b>` : t.type === 'out' ? `<b class="num neg">−${money(t.amount)}</b>` : `<b class="num">${money(t.amount)}</b>`;

function viewTreasury() {
  const total = sum(db.wallets, walletBalance);
  const html = `
    <div class="wallets">
      ${db.wallets.map((w) => { const b = walletBalance(w); return `<div class="card wallet"><div class="w-type">${WALLET_TYPES[w.type] || ''}</div><div class="w-name">${esc(w.name)}</div><div class="w-bal ${b < 0 ? 'neg' : ''}">${money(b)}</div>${btnI('editWallet', 'edit', 'Modifier', `data-id="${w.id}"`)}</div>`; }).join('')}
      <button class="card wallet add" data-action="editWallet">${icon('plus')} Portefeuille</button>
    </div>
    <div class="chips"><div class="chip">Solde total<b>${money(total)}</b></div></div>
    <div class="quick quick-4">
      <button class="btn ok" data-action="newTx" data-type="in">${icon('in')} Encaissement</button>
      <button class="btn danger" data-action="newTx" data-type="out">${icon('out')} Décaissement</button>
      <button class="btn" data-action="newTx" data-type="transfer">${icon('swap')} Transfert</button>
      <button class="btn" data-action="collectProfit">${icon('coins')} Bénéfices</button>
    </div>
    <div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher (libellé, catégorie, tiers…)" data-filter="tq" value="${esc(ui.tq)}">
      <select data-filter="tw"><option value="">Tous portefeuilles</option>${opts(walletOpts(), ui.tw)}</select>
      <select data-filter="tt">${opts([['', 'Tous types'], ['in', 'Encaissements'], ['out', 'Décaissements'], ['transfer', 'Transferts']], ui.tt)}</select>
      <input type="date" data-filter="tf" value="${esc(ui.tf)}" title="Du">
      <input type="date" data-filter="tto" value="${esc(ui.tto)}" title="Au">
    </div>
    ${typeof closedNote === 'function' ? closedNote('tx') : ''}
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.tq);
    const rows = db.transactions.filter((t) => {
      if (txClosed(t)) return false;
      if (ui.tw && t.walletId !== ui.tw && t.toWalletId !== ui.tw) return false;
      if (ui.tt && t.type !== ui.tt) return false;
      if (ui.tf && t.date < ui.tf) return false;
      if (ui.tto && t.date > ui.tto) return false;
      if (q && !norm(`${t.category} ${txLabel(t)} ${t.partyType ? partyName(t.partyType, t.partyId) : ''} ${txWalletLabel(t)}`).includes(q)) return false;
      return true;
    }).sort(sortDesc);
    if (!db.transactions.some((t) => !txClosed(t))) return empty('wallet', 'Aucun mouvement de trésorerie.');
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    // Pour les transferts, le sens dépend du portefeuille filtré
    const signed = (t) => t.type === 'in' ? num(t.amount) : t.type === 'out' ? -num(t.amount) : ui.tw ? (t.toWalletId === ui.tw ? num(t.amount) : -num(t.amount)) : 0;
    const enc = sum(rows.filter((t) => signed(t) > 0), signed), dec = -sum(rows.filter((t) => signed(t) < 0), signed);
    const chips = `<div class="chips"><div class="chip">Entrées<b class="pos">+${money(enc)}</b></div><div class="chip">Sorties<b class="neg">−${money(dec)}</b></div><div class="chip">Net<b class="${enc - dec < 0 ? 'neg' : 'pos'}">${money(enc - dec)}</b></div><div class="chip">Mouvements<b>${rows.length}</b></div></div>`;
    return chips + table(['Date', 'Type', 'Portefeuille', 'Catégorie', 'Tiers', 'Libellé', 'Montant#', ''], rows.map((t) => {
      const [tl, tc] = TX_TYPES[t.type];
      const pn = t.partyType ? partyName(t.partyType, t.partyId) : '';
      return `<tr>${td('', fmtDate(t.date), 'td-main')}${td('Type', `<span class="badge ${tc}">${tl}</span>`)}
        ${td('Portefeuille', esc(txWalletLabel(t)))}${td('Catégorie', esc(t.category || '—'))}
        ${td('Tiers', pn ? `<a href="#/${PARTY[t.partyType].route}/${t.partyId}">${esc(pn)}</a>` : '—')}
        ${td('Libellé', t.docType ? `<a href="#" data-action="viewDoc" data-kind="${t.docType}" data-id="${t.docId}">${esc(txLabel(t))}</a>` : esc(t.note || '—'))}
        ${td('Montant', txAmount(t), 'num')}
        ${td('', btnI('editTx', 'edit', 'Modifier', `data-id="${t.id}"`) + btnI('deleteTx', 'trash', 'Supprimer', `data-id="${t.id}"`, 'danger'), 'td-actions')}</tr>`;
    }));
  };
  return { title: 'Trésorerie', html, list };
}

function txForm(type, id, preset = {}) {
  const t = id ? byId(db.transactions, id) : null;
  if (t) type = t.type;
  const d = t || { date: today(), walletId: ui.tw || db.wallets[0]?.id, toWalletId: '', amount: '', category: '', partyType: '', partyId: '', note: '', ...preset };
  const linked = t?.docType;
  const titles = { in: 'Encaissement', out: 'Décaissement', transfer: 'Transfert entre portefeuilles' };
  let body;
  if (type === 'transfer') {
    if (db.wallets.length < 2) { toast('Créez au moins deux portefeuilles pour effectuer un transfert', 'warn'); return; }
    body = `<div class="form-grid">
      ${field('De *', sel('walletId', walletOpts(), d.walletId))}
      ${field('Vers *', sel('toWalletId', walletOpts(), d.toWalletId || db.wallets.find((w) => w.id !== d.walletId)?.id))}
      ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Note', inp('note', d.note), 'full')}</div>`;
  } else {
    // Clients d'abord pour un encaissement, fournisseurs d'abord pour un décaissement
    const order = type === 'in' ? ['client', 'supplier'] : ['supplier', 'client'];
    registerCombo('tiers', {
      emptyLabel: 'Aucun tiers',
      items: () => order.flatMap((pt) => [...db[PARTY[pt].coll]].sort(byName).map((p) => ({
        value: `${pt}:${p.id}`, label: p.name, sub: [PARTY[pt].label, p.phone].filter(Boolean).join(' · '), keys: PARTY[pt].label,
      }))),
    });
    const pv = d.partyType ? `${d.partyType}:${d.partyId}` : '';
    body = `${linked ? `<p class="hint">Lié à : <b>${esc(txLabel(t))}</b>. Le tiers et la catégorie suivent le document.</p>` : ''}
      <div class="form-grid">
      ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Portefeuille *', sel('walletId', walletOpts(), d.walletId))}
      ${field('Catégorie', inp('category', d.category, `list="catL" autocomplete="off" ${linked ? 'readonly' : ''}`) + `<datalist id="catL">${(type === 'out' ? [...new Set([...expenseTopCats().map((c) => c.name), ...CATS.out])] : CATS[type]).map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      ${field('Tiers (client ou fournisseur)', combo({ name: 'party', src: 'tiers', value: pv, placeholder: 'Rechercher un client ou un fournisseur…', disabled: !!linked }), 'full')}
      ${field('Libellé / note', inp('note', d.note), 'full')}</div>`;
  }
  openModal({
    title: (t ? 'Modifier — ' : '') + titles[type], body,
    onSubmit(f) {
      const amount = num(f.amount);
      if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (!f.walletId) { toast('Choisissez un portefeuille', 'bad'); return false; }
      if (periodLocked(f.date || today())) return false;
      const rec = { date: f.date || today(), walletId: f.walletId, amount: round2(amount), note: f.note };
      if (type === 'transfer') {
        if (f.walletId === f.toWalletId) { toast('Choisissez deux portefeuilles différents', 'bad'); return false; }
        Object.assign(rec, { toWalletId: f.toWalletId, category: 'Transfert' });
      } else {
        rec.category = f.category;
        if (type === 'out' && !linked) { const ec = matchExpenseCat(f.category); rec.expCat = ec?.id || ''; if (!ec) rec.expSub = ''; }
        if (!linked) { const [pt = '', pid = ''] = (f.party || '').split(':'); rec.partyType = pt; rec.partyId = pid; }
      }
      if (t) Object.assign(t, rec); else addTx({ type, ...rec });
      commit(); toast('Mouvement enregistré');
    },
  });
}

function walletForm(id) {
  const w = id ? byId(db.wallets, id) : null;
  const d = w || { name: '', type: 'cash', initial: '' };
  const used = w && db.transactions.some((t) => t.walletId === w.id || t.toWalletId === w.id);
  openModal({
    title: w ? 'Modifier le portefeuille' : 'Nouveau portefeuille',
    body: `<div class="form-grid">
      ${field('Nom *', inp('name', d.name, 'required placeholder="ex. Caisse magasin, Banque, CCP, Baridimob…"'), 'full')}
      ${field('Type', sel('type', Object.entries(WALLET_TYPES), d.type))}
      ${field('Solde initial', numInp('initial', d.initial, 'placeholder="0"'))}
    </div>`,
    footExtra: w ? `<button type="button" class="btn danger" data-action="deleteWallet" data-id="${w.id}" ${used ? 'disabled title="Portefeuille utilisé par des mouvements"' : ''}>${icon('trash')} Supprimer</button>` : '',
    onSubmit(f) {
      if (!f.name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const rec = { name: f.name, type: f.type, initial: num(f.initial) };
      if (w) Object.assign(w, rec); else db.wallets.push({ id: uid(), ...rec });
      commit(); toast('Portefeuille enregistré');
    },
  });
}

/* --------------------------- Synchronisation --------------------------- */
/* Hors ligne d'abord : chaque appareil garde sa copie locale. À chaque
   enregistrement, on compare l'état à la dernière version connue (« shadow »)
   pour trouver les enregistrements modifiés/supprimés, mis en file d'attente
   puis envoyés. Conflit : la modification la plus récente gagne.
   Deux modes : « drive » (Google Drive de l'utilisateur, dossier privé de l'app)
   ou « server » (serveur ReSale, server.js). */
const CFG = window.RESALE_CONFIG || {};
const SYNC_KEY = 'resale-sync-v1';
const COLLS = ['products', 'suppliers', 'clients', 'wallets', 'purchases', 'sales', 'transactions', 'adjustments', 'expenseCats', 'users', 'employees', 'staffOps', 'farms', 'farmCats', 'farmExpenses', 'farmReports', 'zakatCats', 'zakatExpenses', 'zakatReports', 'zakatParties', 'zakatArtisans', 'zakatJobs', 'vehicles', 'vehicleOps', 'trips', 'tools', 'recurrings', 'closings', 'depots', 'scModels', 'scUnits', 'scMoves', 'scSales', 'qtItems', 'quotes', 'r2_products', 'r2_suppliers', 'r2_clients', 'r2_wallets', 'r2_purchases', 'r2_sales', 'r2_transactions', 'r2_adjustments', 'r2_expenseCats', 'r2_recurrings', 'r2_closings'];
const syncDefault = () => ({ mode: '', url: '', token: '', user: '', rev: 0, dbId: '', fileId: '', driveVersion: '', pending: {}, shadow: {}, lastSync: 0 });
function loadSync() {
  try {
    const s = { ...syncDefault(), ...JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') };
    if (!s.mode && s.token) s.mode = 'server'; // ancienne version
    return s;
  } catch { return syncDefault(); }
}
let sync = loadSync();
const syncOn = () => (sync.mode === 'drive' ? !!sync.user : sync.mode === 'server' && !!sync.token);
let syncState = syncOn() ? 'pending' : 'off', syncError = '', syncing = false, syncAgain = false, syncTimer = null;
function saveSync() { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch { toast('Stockage plein : synchronisation impossible', 'bad'); } }
const pendingCount = () => Object.keys(sync.pending).length;

function snapshot() {
  const m = {};
  for (const c of COLLS) for (const r of db[c]) m[`${c}/${r.id}`] = JSON.stringify(r);
  m['meta/settings'] = JSON.stringify(db.settings);
  m['meta/seq'] = JSON.stringify(db.seq);
  return m;
}
function trackChanges(schedule = true) {
  if (!syncOn()) return;
  const snap = snapshot(), now = Date.now();
  let n = 0;
  for (const k in snap) if (snap[k] !== sync.shadow[k]) { sync.pending[k] = { data: snap[k], t: now }; n++; }
  for (const k in sync.shadow) if (!(k in snap)) { sync.pending[k] = { data: null, t: now }; n++; }
  sync.shadow = snap;
  if (!n) return;
  saveSync();
  if (!syncing) setSyncState(sync.mode === 'drive' && !tokenValid() ? 'auth' : 'pending');
  if (schedule) scheduleSync();
}
// Après réinitialisation du stockage distant : renvoie tout, avec la priorité la plus basse (t = 1)
// pour ne jamais écraser une valeur plus récente déjà renvoyée par un autre appareil.
function requeueAll() {
  const snap = snapshot();
  for (const k in snap) if (!sync.pending[k]) sync.pending[k] = { data: snap[k], t: 1 };
  sync.shadow = snap;
}
function scheduleSync(delay = 800) { if (!syncOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(doSync, delay); }

function applyRemote(r) {
  const key = `${r.coll}/${r.id}`;
  let data = null;
  if (r.data != null) { try { data = JSON.parse(r.data); } catch { return; } }
  if (r.coll === 'meta') {
    if (!data) return;
    if (r.id === 'settings') db.settings = { ...emptyDb().settings, ...data };
    else if (r.id === 'seq') for (const k in data) db.seq[k] = Math.max(num(db.seq[k]), num(data[k]));
    else return;
  } else if (COLLS.includes(r.coll)) {
    const arr = db[r.coll], i = arr.findIndex((x) => x.id === r.id);
    if (data) { if (i >= 0) arr[i] = data; else arr.push(data); } else if (i >= 0) arr.splice(i, 1);
  } else return;
  if (r.data == null) delete sync.shadow[key]; else sync.shadow[key] = r.data;
}
// Applique les enregistrements reçus, sauf ceux modifiés localement pendant l'envoi (ils seront renvoyés)
function applyIncoming(records, sent) {
  let changed = false;
  for (const r of records) {
    const key = `${r.coll}/${r.id}`, p = sync.pending[key];
    if (p && (!sent[key] || p.t !== sent[key].t)) continue;
    if ((r.data ?? undefined) === sync.shadow[key]) continue; // déjà à jour
    applyRemote(r); changed = true;
  }
  return changed;
}

async function doSync() {
  if (!syncOn()) return;
  if (syncing) { syncAgain = true; return; }
  if (!navigator.onLine) { setSyncState('offline'); return; }
  if (sync.mode === 'drive' && !tokenValid()) { setSyncState('auth'); return; }
  syncing = true; setSyncState('syncing');
  const sent = { ...sync.pending };
  try {
    const changed = sync.mode === 'drive' ? await syncDrive(sent) : await syncServer(sent);
    if (changed === null || !syncOn()) return; // à relancer / déconnecté pendant la requête
    for (const k in sent) if (sync.pending[k] && sync.pending[k].t === sent[k].t) delete sync.pending[k];
    sync.lastSync = Date.now();
    if (changed) localStorage.setItem(KEY, JSON.stringify(db));
    trackChanges(false); // ex. compteurs de numérotation fusionnés
    saveSync();
    syncError = '';
    setSyncState(pendingCount() ? 'pending' : 'ok');
    if (pendingCount()) syncAgain = true;
    if (changed) render();
  } catch (e) {
    if (e.status === 401) {
      if (sync.mode === 'drive') { gToken = null; localStorage.removeItem(GKEY); setSyncState('auth'); }
      else { sync.token = ''; saveSync(); setSyncState('auth'); toast('Session expirée : reconnectez-vous dans Paramètres', 'warn'); }
    } else {
      syncError = navigator.onLine ? e.message : '';
      setSyncState(navigator.onLine ? 'error' : 'offline');
    }
  } finally {
    syncing = false;
    if (syncAgain && syncOn()) { syncAgain = false; scheduleSync(syncState === 'error' ? 15000 : 300); }
  }
}

/* ---- Mode serveur ReSale ---- */
async function api(route, body, token = sync.token, base = sync.url) {
  const r = await fetch(`${base.replace(/\/+$/, '')}/api/${route}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch { /* réponse vide */ }
  if (!r.ok) throw Object.assign(new Error(j.error || `Erreur serveur (${r.status})`), { status: r.status });
  return j;
}
async function syncServer(sent) {
  const changes = Object.entries(sent).map(([k, v]) => { const i = k.indexOf('/'); return { coll: k.slice(0, i), id: k.slice(i + 1), data: v.data, t: v.t }; });
  const res = await api('sync', { since: sync.rev, changes });
  if (!syncOn()) return null;
  if ((sync.dbId && res.dbId !== sync.dbId) || res.rev < sync.rev) {
    // Base serveur remplacée/réinitialisée : on renvoie tout et on repart de zéro
    sync.dbId = res.dbId; sync.rev = 0;
    requeueAll(); saveSync(); syncAgain = true;
    return null;
  }
  sync.dbId = res.dbId;
  const changed = applyIncoming(res.records, sent);
  sync.rev = res.rev;
  return changed;
}

/* ---- Mode Google Drive ---- */
// Un seul fichier JSON dans le dossier privé de l'application (appDataFolder) :
// invisible dans « Mon Drive », accessible uniquement par ReSale.
const DRIVE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_FILE = 'resale-data.json';
// drive.appdata : données synchronisées (dossier caché) · drive.file : sauvegardes visibles créées par ReSale (aucun autre fichier)
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file openid email';
const GKEY = 'resale-gtoken';
let gToken = (() => { try { return JSON.parse(localStorage.getItem(GKEY)); } catch { return null; } })();
const tokenValid = () => !!gToken && gToken.exp > Date.now() + 60e3;
const driveAvailable = () => !!CFG.googleClientId && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname));
let gisPromise = null, tokenClient = null;
function loadGis() {
  return (gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = resolve;
    s.onerror = () => { gisPromise = null; s.remove(); reject(new Error('Impossible de joindre Google (hors ligne ?)')); };
    document.head.appendChild(s);
  }));
}
// À appeler directement depuis un clic (Google ouvre une petite fenêtre)
function requestDriveToken(prompt = '') {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) { loadGis().catch(() => {}); return reject(new Error('Google se charge encore… réessayez dans un instant')); }
    tokenClient ??= google.accounts.oauth2.initTokenClient({ client_id: CFG.googleClientId, scope: DRIVE_SCOPE, callback: () => {} });
    tokenClient.callback = (resp) => {
      if (resp.error) return reject(new Error(resp.error_description || resp.error));
      if (!google.accounts.oauth2.hasGrantedAllScopes(resp, 'https://www.googleapis.com/auth/drive.appdata')) return reject(new Error("Autorisez l'accès à Google Drive pour synchroniser"));
      gToken = { access: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000, scope: resp.scope || '' };
      localStorage.setItem(GKEY, JSON.stringify(gToken));
      resolve(gToken);
    };
    tokenClient.error_callback = (err) => reject(new Error(err?.type === 'popup_closed' ? 'Fenêtre Google fermée' : err?.type === 'popup_failed_to_open' ? 'Fenêtre Google bloquée : autorisez les pop-ups' : err?.message || 'Connexion Google annulée'));
    tokenClient.requestAccessToken({ prompt, ...(sync.mode === 'drive' && sync.user ? { login_hint: sync.user } : {}) });
  });
}
async function gfetch(url, opts = {}) {
  if (!tokenValid()) throw Object.assign(new Error('Autorisation Google expirée'), { status: 401 });
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${gToken.access}`, ...(opts.headers || {}) } });
  if (r.status === 401) throw Object.assign(new Error('Autorisation Google expirée'), { status: 401 });
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).error?.message; } catch { /* */ }
    throw Object.assign(new Error(`Google Drive : ${m || `erreur ${r.status}`}`), { status: r.status });
  }
  return r;
}
async function driveFind() {
  const q = encodeURIComponent(`name='${DRIVE_FILE}' and trashed=false`);
  const j = await (await gfetch(`${DRIVE}/files?spaces=appDataFolder&q=${q}&orderBy=createdTime&pageSize=10&fields=files(id,version)`)).json();
  return j.files?.[0] || null;
}
async function driveCreate(content) {
  const b = `resale${Date.now()}`;
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: DRIVE_FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${b}--`;
  return (await gfetch(`${DRIVE_UP}/files?uploadType=multipart&fields=id,version`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).json();
}
async function syncDrive(sent) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let meta = await driveFind();
    if (sync.fileId && (!meta || meta.id !== sync.fileId)) {
      // Fichier Drive supprimé ou remplacé : on renvoie toutes les données locales
      sync.fileId = ''; sync.driveVersion = '';
      requeueAll(); Object.assign(sent, sync.pending);
    }
    if (meta && meta.version === sync.driveVersion && !Object.keys(sent).length) return false; // rien de neuf
    const remote = meta ? await (await gfetch(`${DRIVE}/files/${meta.id}?alt=media`)).json().catch(() => ({})) : {};
    const R = remote.records || {};
    let dirty = !meta;
    for (const [k, v] of Object.entries(sent)) {
      const cur = R[k];
      if (!cur || v.t > cur.t) { R[k] = { d: v.data, t: v.t }; dirty = true; } // égalité : la valeur existante est gardée
    }
    let version = meta?.version;
    if (dirty) {
      const content = JSON.stringify({ app: 'ReSale', v: 1, updated: Date.now(), records: R });
      if (meta) {
        // Quelqu'un a écrit pendant qu'on fusionnait ? on recommence avec sa version
        const now = await (await gfetch(`${DRIVE}/files/${meta.id}?fields=version`)).json();
        if (now.version !== meta.version) continue;
        version = (await (await gfetch(`${DRIVE_UP}/files/${meta.id}?uploadType=media&fields=id,version`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content })).json()).version;
      } else {
        meta = await driveCreate(content); version = meta.version;
      }
    }
    const records = Object.entries(R).map(([k, v]) => { const i = k.indexOf('/'); return { coll: k.slice(0, i), id: k.slice(i + 1), data: v.d, t: v.t }; });
    const changed = applyIncoming(records, sent);
    sync.fileId = meta.id; sync.driveVersion = version;
    return changed;
  }
  throw new Error("Écritures simultanées sur Google Drive : nouvel essai dans un instant");
}
async function driveConnect() {
  if (!driveAvailable()) return toast("Google Drive n'est pas configuré pour cette adresse", 'bad');
  try {
    await requestDriveToken(sync.mode === 'drive' ? '' : 'select_account');
  } catch (e) { return toast(e.message, 'bad'); }
  if (sync.mode === 'drive' && sync.user) { scheduleSync(50); return; } // simple renouvellement
  let email = '';
  try { email = (await (await gfetch('https://www.googleapis.com/oauth2/v3/userinfo')).json()).email || ''; } catch { /* facultatif */ }
  const hasLocal = COLLS.some((c) => db[c].some((x) => x.id !== 'w-main'));
  let merge = false;
  if (hasLocal) merge = confirm("Cet appareil contient déjà des données.\n\nOK : les ajouter à celles de Google Drive (fusion)\nAnnuler : les remplacer par les données de Google Drive");
  if (hasLocal && !merge) { db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db)); }
  sync = { ...syncDefault(), mode: 'drive', user: email || 'Google Drive' };
  if (merge) {
    // t = 1 : en cas de conflit (mêmes identifiants), la version déjà sur Drive gagne
    sync.shadow = snapshot();
    for (const k in sync.shadow) sync.pending[k] = { data: sync.shadow[k], t: 1 };
  }
  saveSync(); render();
  await doSync();
  if (syncState === 'ok' || syncState === 'pending') toast(`Synchronisé avec Google Drive${email ? ` (${email})` : ''}`);
}

function setSyncState(s) {
  syncState = s;
  const b = $('#syncBadge');
  if (b) {
    const map = { ok: ['ok', 'Synchronisé'], pending: ['warn', `${pendingCount()} en attente`], syncing: ['info', 'Synchro…'], offline: ['', 'Hors ligne'], error: ['bad', 'Erreur synchro'], auth: ['bad', sync.mode === 'drive' ? 'Toucher pour synchroniser' : 'Reconnexion'] };
    if (!map[s]) b.className = 'hidden';
    else {
      const [c, l] = map[s];
      b.className = `badge sync-badge ${c} ${s}`;
      b.innerHTML = `<span class="dot"></span><span class="lbl">${l}</span>`;
      b.title = s === 'error' ? syncError : s === 'auth' && sync.mode === 'drive' ? "L'autorisation Google a expiré (1 h) : touchez pour la renouveler" : l;
    }
  }
  const info = $('#syncInfo');
  if (info) info.innerHTML = syncInfoText();
}
function syncInfoText() {
  const last = sync.lastSync ? new Date(sync.lastSync).toLocaleString(UI_LOCALE) : 'jamais';
  return `Dernière synchronisation : <b>${esc(last)}</b> · ${pendingCount()} modification(s) en attente`
    + (syncState === 'error' ? ` · <span class="neg">${esc(syncError)}</span>` : syncState === 'offline' ? ' · <span class="muted">hors ligne</span>'
      : syncState === 'auth' && sync.mode === 'drive' ? ' · <span class="neg">autorisation Google à renouveler</span>' : '');
}

async function syncConnect(mode, url, username, password) {
  url = (url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+/.test(url)) throw new Error('Adresse du serveur invalide (ex. http://192.168.1.10:5180)');
  const r = await api(mode, { username, password }, '', url);
  const hasLocal = COLLS.some((c) => db[c].some((x) => x.id !== 'w-main'));
  let merge = mode === 'register' && hasLocal;
  if (mode === 'login' && hasLocal) {
    merge = confirm("Cet appareil contient déjà des données.\n\nOK : les ajouter au compte (fusion)\nAnnuler : les remplacer par les données du compte");
  }
  if (hasLocal && !merge) { db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db)); }
  sync = { ...syncDefault(), mode: 'server', url, token: r.token, user: r.username };
  if (merge) {
    // t = 1 : en cas de conflit (mêmes identifiants), la version déjà sur le serveur gagne
    sync.shadow = snapshot();
    for (const k in sync.shadow) sync.pending[k] = { data: sync.shadow[k], t: 1 };
  }
  saveSync();
  render();
  await doSync();
  if (syncState === 'ok' || syncState === 'pending') toast(`Connecté : ${r.username}`);
}
async function syncLogout() {
  const n = pendingCount();
  if (!confirm(`Se déconnecter de la synchronisation ?\nLes données restent sur cet appareil.${n ? `\n\nAttention : ${n} modification(s) pas encore envoyée(s).` : ''}`)) return;
  if (sync.mode === 'server') { api('logout', {}).catch(() => {}); sync = { ...syncDefault(), url: sync.url, user: sync.user }; }
  else {
    if (gToken && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(gToken.access, () => {});
    gToken = null; localStorage.removeItem(GKEY);
    sync = syncDefault();
  }
  saveSync(); setSyncState('off'); render();
}
// Bouton/badge « Synchroniser » : renouvelle l'autorisation Google si besoin (doit venir d'un clic)
function syncNowAction() {
  if (!syncOn()) return go('#/settings');
  if (sync.mode === 'drive' && !tokenValid()) {
    requestDriveToken('').then(() => doSync(), (e) => toast(e.message, 'bad'));
    return;
  }
  doSync();
}

setInterval(() => { if (syncOn() && document.visibilityState === 'visible') doSync(); }, 30000);
window.addEventListener('online', () => scheduleSync(100));
window.addEventListener('offline', () => { if (syncOn()) setSyncState('offline'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(100); });
if (driveAvailable()) loadGis().catch(() => {}); // préchargé : la fenêtre Google doit s'ouvrir dès le clic

/* ------------------------------ Paramètres ----------------------------- */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (current?.title === 'Paramètres') render(); });

function viewSettings() {
  const S = db.settings;
  const counts = `${db.products.length} produits · ${db.clients.length} clients · ${db.suppliers.length} fournisseurs · ${db.sales.length} ventes · ${db.purchases.length} achats · ${db.transactions.length} mouvements`;
  const defUrl = sync.url || (location.protocol.startsWith('http') ? location.origin : '');
  const driveCard = `
    <div class="sync-opt">
      <h4>${icon('upload')} Google Drive <span class="badge ok">recommandé</span></h4>
      <p class="muted small">Vos données sont enregistrées dans votre Google Drive (dossier privé de l'application, invisible dans « Mon Drive »). Fonctionne partout, sans VPN, même si le PC est éteint. Connectez chaque appareil (PC, téléphone…) au <b>même compte Google</b>.</p>
      ${driveAvailable() ? `<button type="button" class="btn primary" data-action="driveConnect">Se connecter avec Google</button>`
        : `<p class="small neg">${CFG.googleClientId ? "Google Drive n'est disponible qu'en HTTPS (version en ligne de l'application)." : "Google Drive n'est pas encore configuré (voir GUIDE-GOOGLE-DRIVE.md)."}</p>`}
    </div>`;
  const serverForm = `
    <details class="sync-opt" ${sync.mode === 'server' || (!driveAvailable() && location.protocol.startsWith('http')) ? 'open' : ''}>
      <summary><h4>Serveur ReSale (réseau local)</h4></summary>
      <form id="syncForm">
        <div class="form-grid">
          ${field('Adresse du serveur', inp('url', defUrl, 'type="url" required placeholder="http://192.168.1.10:5180" autocapitalize="none"'), 'full')}
          ${field("Nom d'utilisateur", inp('username', sync.mode === 'server' ? sync.user : '', 'required autocomplete="username" autocapitalize="none" spellcheck="false"'))}
          ${field('Mot de passe', '<input name="password" type="password" required minlength="6" autocomplete="current-password">')}
        </div>
        <div class="actions-row">
          <button class="btn primary" type="submit" value="login">Se connecter</button>
          <button class="btn" type="submit" value="register">Créer le compte</button>
        </div>
      </form>
    </details>`;
  const syncCard = syncOn() ? `
    <div class="card">
      <h3>Synchronisation</h3>
      <p class="small">${sync.mode === 'drive' ? `Google Drive · <b>${esc(sync.user)}</b>` : `Serveur · <b>${esc(sync.user)}</b> · <span class="muted">${esc(sync.url)}</span>`}</p>
      <p class="small" id="syncInfo">${syncInfoText()}</p>
      <div class="actions-row">
        <button class="btn primary" data-action="syncNow">Synchroniser maintenant</button>
        <button class="btn" data-action="syncLogout">Se déconnecter</button>
      </div>
      ${sync.mode === 'drive' ? '<p class="hint">Par sécurité, Google demande de renouveler l\'autorisation toutes les heures : touchez alors le badge rouge en haut (« Toucher pour synchroniser »). Vos modifications restent enregistrées en attendant.</p>' : ''}
    </div>` : `
    <div class="card">
      <h3>Synchronisation</h3>
      ${syncState === 'auth' ? '<p class="small neg">Session expirée : reconnectez-vous.</p>' : ''}
      ${driveCard}
      ${serverForm}
    </div>`;
  const html = `
    ${syncCard}
    <form class="card" id="settingsForm">
      <h3>Entreprise</h3>
      <div class="form-grid">
        ${field('Nom de l\'entreprise', inp('company', S.company))}
        ${field('Devise', inp('currency', S.currency, 'list="curList" placeholder="DA, €, MAD, TND, $…"') + '<datalist id="curList"><option value="DA"><option value="€"><option value="MAD"><option value="TND"><option value="FCFA"><option value="$"></datalist>')}
        ${field('Adresse', inp('address', S.address), 'full')}
        ${field('Téléphone', inp('phone', S.phone, 'type="tel"'))}
        ${field('E-mail', inp('email', S.email, 'type="email"'))}
        ${field('N° fiscal / RC / NIF', inp('taxId', S.taxId), 'full')}
      </div>
      <button class="btn primary" type="submit">Enregistrer</button>
    </form>
    ${settingsExtras(counts)}
    ${installPrompt ? `<div class="card"><h3>Application</h3><p class="muted small">Installez ReSale sur cet appareil pour l'ouvrir comme une application, même hors ligne.</p><button class="btn primary" data-action="install">Installer l'application</button></div>` : ''}
    <p class="muted small" style="margin-top:16px">ReSale · fonctionne hors ligne</p>`;
  return { title: 'Paramètres', html };
}

function exportData() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `resale-sauvegarde-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Sauvegarde exportée');
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || !Array.isArray(d.products) || !Array.isArray(d.transactions)) throw new Error('format');
      if (!confirm('Remplacer toutes les données actuelles par celles du fichier ?')) return;
      const base = emptyDb();
      db = { ...base, ...d, settings: { ...base.settings, ...d.settings }, seq: { ...base.seq, ...d.seq } };
      commit(); toast('Données importées');
    } catch { toast('Fichier invalide', 'bad'); }
  };
  r.readAsText(file);
}

function loadDemo() {
  if ((db.products.length || db.sales.length || db.transactions.length) && !confirm('Remplacer les données actuelles par des données de démonstration ?')) return;
  db = emptyDb();
  const dAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const cash = db.wallets[0]; cash.initial = 50000;
  const bank = { id: uid(), name: 'Banque', type: 'bank', initial: 250000 }; db.wallets.push(bank);
  const mob = { id: uid(), name: 'Paiement mobile', type: 'mobile', initial: 0 }; db.wallets.push(mob);
  const P = (name, ref, category, buyPrice, sellPrice, initialStock, minStock, unit = 'pcs') => { const p = { id: uid(), name, ref, category, buyPrice, sellPrice, initialStock, minStock, unit, createdAt: Date.now() }; db.products.push(p); return p; };
  const p1 = P('Smartphone A15', 'SM-A15', 'Téléphonie', 24000, 29500, 3, 2);
  const p2 = P('Écouteurs Bluetooth', 'EC-BT1', 'Accessoires', 1800, 3200, 10, 5);
  const p3 = P('Chargeur rapide 25W', 'CH-25W', 'Accessoires', 900, 1800, 20, 8);
  const p4 = P('Coque silicone', 'CQ-SIL', 'Accessoires', 200, 600, 40, 15);
  const p5 = P('Tablette 10"', 'TB-10', 'Informatique', 31000, 38500, 1, 2);
  const p6 = P('Câble USB-C 1m', 'CB-UC1', 'Accessoires', 150, 450, 5, 10);
  const C = (name, phone, address, coll) => { const c = { id: uid(), name, phone, email: '', address, opening: 0, notes: '', createdAt: Date.now() }; db[coll].push(c); return c; };
  const c1 = C('Karim Benali', '0550 12 34 56', 'Centre-ville', 'clients');
  const c2 = C('Sarah Mansouri', '0661 98 76 54', 'Cité des oliviers', 'clients');
  const c3 = C('Entreprise Nour SARL', '021 45 67 89', 'Zone industrielle', 'clients');
  const s1 = C('Grossiste Tech Import', '023 11 22 33', 'Marché de gros', 'suppliers');
  const s2 = C('AccessPro Distribution', '0770 44 55 66', 'Rue du commerce', 'suppliers');
  const doc = (kind, ago, party, lines, pay, wallet, discount = 0) => {
    const K = KIND[kind];
    const d = { id: uid(), number: nextNumber(kind), date: dAgo(ago), partyId: party?.id || '', discount, note: '', createdAt: Date.now() - ago * 864e5,
      lines: lines.map(([p, q, price]) => ({ productId: p.id, qty: q, price: price ?? p[K.priceField], ...(kind === 'sale' ? { cost: p.buyPrice } : {}) })) };
    db[K.coll].push(d);
    const amt = pay === 'all' ? docTotal(d) : pay;
    if (amt > 0) addTx({ date: d.date, type: K.txType, walletId: wallet.id, amount: amt, category: K.label, partyType: d.partyId ? K.party : '', partyId: d.partyId, docType: kind, docId: d.id });
    return d;
  };
  doc('purchase', 40, s1, [[p1, 6], [p5, 3]], 'all', bank);
  doc('purchase', 25, s2, [[p2, 20], [p3, 30], [p4, 50]], 40000, bank);
  doc('purchase', 6, s2, [[p6, 30], [p3, 10]], 0, cash);
  doc('sale', 33, c3, [[p5, 2], [p3, 4]], 'all', bank);
  doc('sale', 20, c1, [[p1, 1], [p4, 1]], 'all', cash);
  doc('sale', 12, c2, [[p2, 2], [p3, 1]], 4000, mob);
  doc('sale', 5, null, [[p4, 6], [p6, 4]], 'all', cash);
  doc('sale', 3, c3, [[p1, 3], [p2, 5]], 50000, bank, 1500);
  doc('sale', 1, c1, [[p3, 2], [p4, 2]], 0, cash);
  addTx({ date: dAgo(28), type: 'out', walletId: bank.id, amount: 35000, category: 'Loyer', note: 'Loyer du local' });
  addTx({ date: dAgo(15), type: 'out', walletId: cash.id, amount: 2500, category: 'Transport', note: 'Livraison marchandise' });
  addTx({ date: dAgo(10), type: 'transfer', walletId: cash.id, toWalletId: bank.id, amount: 30000, category: 'Transfert', note: 'Versement en banque' });
  addTx({ date: dAgo(2), type: 'out', walletId: cash.id, amount: 1800, category: 'Électricité / Eau' });
  commit(); toast('Données de démonstration chargées');
}

/* ------------------------------ Actions -------------------------------- */
function confirmDelete(what) { return confirm(`Supprimer ${what} ? Cette action est irréversible.`); }
const ACTIONS = {
  openMenu: () => document.body.classList.add('menu-open'),
  closeMenu: () => document.body.classList.remove('menu-open'),
  go: (d) => go(d.href),
  editProduct: (d) => productForm(d.id),
  adjustStock: (d) => adjustForm(d.product),
  editAdj: (d) => adjustForm(null, d.id),
  deleteAdj: (d) => {
    if (!confirmDelete('cet ajustement de stock')) return;
    db.adjustments = db.adjustments.filter((a) => a.id !== d.id); commit(); toast('Ajustement supprimé');
  },
  deleteProduct: (d) => {
    const p = byId(db.products, d.id);
    if ([...db.sales, ...db.purchases].some((x) => x.lines.some((l) => l.productId === d.id)) || db.adjustments.some((a) => a.productId === d.id)) return toast('Produit utilisé dans des ventes, achats ou ajustements : suppression impossible', 'bad');
    if (confirmDelete(`le produit « ${p.name} »`)) { db.products = db.products.filter((x) => x.id !== d.id); commit(); toast('Produit supprimé'); }
  },
  newDoc: (d) => docForm(d.kind, null, { partyId: d.party }),
  editDoc: (d) => docForm(d.kind, d.id),
  viewDoc: (d) => docView(d.kind, d.id),
  payDoc: (d) => payDocForm(d.kind, d.id),
  printDoc: (d) => printDoc(d.kind, d.id),
  deleteDoc: (d) => {
    const K = KIND[d.kind], doc = byId(db[K.coll], d.id), n = docTxs(d.kind, doc).length;
    if (!confirmDelete(`${K.label.toLowerCase()} ${doc.number}${n ? ` et ses ${n} paiement(s)` : ''}`)) return;
    db[K.coll] = db[K.coll].filter((x) => x.id !== d.id);
    db.transactions = db.transactions.filter((t) => !(t.docType === d.kind && t.docId === d.id));
    closeModal(); commit(); toast('Document supprimé');
  },
  editParty: (d) => partyForm(d.type, d.id),
  payParty: (d) => payPartyForm(d.type, d.id),
  deleteParty: (d) => {
    const P = PARTY[d.type], c = byId(db[P.coll], d.id);
    if (db[KIND[P.docKind].coll].some((x) => x.partyId === d.id) || db.transactions.some((t) => t.partyType === d.type && t.partyId === d.id)) return toast(`Ce ${P.label.toLowerCase()} a des opérations : suppression impossible`, 'bad');
    if (confirmDelete(`« ${c.name} »`)) { db[P.coll] = db[P.coll].filter((x) => x.id !== d.id); commit(); toast('Supprimé'); }
  },
  newTx: (d) => txForm(d.type),
  editTx: (d) => (byId(db.transactions, d.id)?.expCat ? expenseForm(d.id) : txForm(null, d.id)),
  deleteTx: (d) => {
    if (!confirmDelete('ce mouvement')) return;
    db.transactions = db.transactions.filter((t) => t.id !== d.id);
    save(); render(); toast('Mouvement supprimé');
    if (d.reopen) { const [k, id] = d.reopen.split(':'); docView(k, id); }
  },
  editWallet: (d) => walletForm(d.id),
  deleteWallet: (d) => {
    if (db.wallets.length <= 1) return toast('Il faut au moins un portefeuille', 'bad');
    if (!confirmDelete('ce portefeuille')) return;
    db.wallets = db.wallets.filter((w) => w.id !== d.id);
    if (ui.tw === d.id) ui.tw = '';
    closeModal(); commit();
  },
  exportData,
  loadDemo,
  resetData: () => {
    if (prompt('Tapez EFFACER pour supprimer définitivement toutes les données de cet appareil.') !== 'EFFACER') return;
    db = emptyDb(); commit(); toast('Données effacées');
  },
  syncNow: () => syncNowAction(),
  driveConnect: () => driveConnect(),
  syncLogout,
  install: async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; render(); },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  e.stopPropagation();
  if (modal.open && !modal.contains(el)) closeModal();
  fn(el.dataset, el, e);
});
// Liens à l'intérieur de la modale : fermer avant de naviguer
modal.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#/"]'); if (a) { e.preventDefault(); closeModal(); go(a.getAttribute('href')); } });

function setFilter(el) {
  const path = el.dataset.filter.split('.');
  if (path.length === 2) { ui[path[0]] ??= {}; ui[path[0]][path[1]] = el.value; } else ui[path[0]] = el.value;
  refreshList();
}
document.addEventListener('input', (e) => { if (e.target.matches('[data-filter]')) setFilter(e.target); });
document.addEventListener('change', (e) => {
  if (e.target.matches('select[data-filter], input[type=date][data-filter], input[type=month][data-filter], input[type=hidden][data-filter]')) setFilter(e.target);
  if (e.target.id === 'importFile' && e.target.files[0]) { importData(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id === 'syncForm') {
    e.preventDefault();
    const form = e.target, f = Object.fromEntries(new FormData(form));
    const mode = e.submitter?.value === 'register' ? 'register' : 'login';
    $$('button', form).forEach((b) => (b.disabled = true));
    try { await syncConnect(mode, f.url, f.username.trim(), f.password); }
    catch (err) { toast(err.status ? err.message : `Serveur injoignable : ${err.message}`, 'bad'); }
    finally { $$('button', form).forEach((b) => (b.disabled = false)); }
    return;
  }
  if (e.target.id !== 'settingsForm') return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  for (const k in f) f[k] = f[k].trim();
  Object.assign(db.settings, f, { currency: f.currency || 'DA' });
  commit(); toast('Paramètres enregistrés');
});

window.addEventListener('hashchange', () => { closeModal(true); render(); });
window.addEventListener('storage', (e) => {
  if (e.key === KEY) { db = loadDb(); render(); }
  if (e.key === SYNC_KEY) { sync = loadSync(); setSyncState(syncOn() ? (pendingCount() ? 'pending' : 'ok') : 'off'); }
  if (e.key === GKEY) { try { gToken = JSON.parse(e.newValue); } catch { gToken = null; } }
});

/* -------------------------------- Init -------------------------------- */
// Démarrage : voir la fin de extras.js (chargé après ce fichier)
function startApp() {
  buildChrome();
  render();
  setSyncState(syncState);
  if (syncOn()) scheduleSync(200);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
