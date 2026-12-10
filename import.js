'use strict';
/* =====================================================================
   ReSale — import Excel (.xlsx) / CSV / cellules collées
   Produits, achats, ventes. Utilise les fonctions globales de app.js.
   ===================================================================== */

/* ------------------------------ Lecture ------------------------------- */
// Décompression ZIP minimale (fichiers .xlsx), sans bibliothèque
async function unzipEntries(buf, wanted) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Fichier Excel illisible');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lo = dv.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!wanted(name)) continue;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    const data = u8.subarray(start, start + size);
    if (method === 0) out[name] = data;
    else if (method === 8) out[name] = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  return out;
}
async function readXlsx(buf) {
  const files = await unzipEntries(buf, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const dec = new TextDecoder();
  const xml = (n) => (files[n] ? new DOMParser().parseFromString(dec.decode(files[n]), 'application/xml') : null);
  const byTag = (doc, tag) => [...doc.getElementsByTagNameNS('*', tag)];
  // Première feuille du classeur
  let sheetPath = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort()[0];
  const wb = xml('xl/workbook.xml'), rels = xml('xl/_rels/workbook.xml.rels');
  const first = wb && byTag(wb, 'sheet')[0];
  if (first && rels) {
    const rid = first.getAttribute('r:id') || [...first.attributes].find((a) => a.localName === 'id')?.value;
    const rel = byTag(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target').replace(/^\/?(xl\/)?/, ''); if (files[`xl/${t}`]) sheetPath = `xl/${t}`; }
  }
  if (!sheetPath) throw new Error('Aucune feuille trouvée dans le fichier');
  const ss = xml('xl/sharedStrings.xml');
  const shared = ss ? byTag(ss, 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join('')) : [];
  const rows = [];
  for (const row of byTag(xml(sheetPath), 'row')) {
    const r = Number(row.getAttribute('r')) - 1 || rows.length, cells = [];
    for (const c of byTag(row, 'c')) {
      const ref = c.getAttribute('r') || '', letters = ref.replace(/\d+/g, '');
      let col = cells.length;
      if (letters) { col = 0; for (const ch of letters) col = col * 26 + ch.charCodeAt(0) - 64; col--; }
      const t = c.getAttribute('t'), v = byTag(c, 'v')[0]?.textContent;
      let val = '';
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = byTag(c, 't').map((x) => x.textContent).join('');
      else if (t === 'str' || t === 'e') val = v ?? '';
      else if (t === 'b') val = v === '1' ? 'VRAI' : 'FAUX';
      else val = v == null ? '' : Number(v);
      cells[col] = val;
    }
    rows[r] = Array.from(cells, (x) => x ?? '');
  }
  return Array.from(rows, (x) => x || []);
}
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delim = ['\t', ';', ','].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function readTableFile(file) {
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'xls') throw new Error('Ancien format .xls : dans Excel, « Enregistrer sous » → Classeur Excel (.xlsx) ou CSV');
  if (ext === 'xlsx' || ext === 'xlsm') return readXlsx(await file.arrayBuffer());
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); // CSV Excel « ANSI »
  return parseCsv(text);
}
const cellStr = (v) => (v == null ? '' : String(v).trim());
function toTable(rows) {
  rows = rows.map((r) => r.map((c) => (typeof c === 'string' ? c.trim() : c))).filter((r) => r.some((c) => c !== '' && c != null));
  if (rows.length < 2) throw new Error('Il faut une ligne de titres puis au moins une ligne de données');
  const width = Math.max(...rows.map((r) => r.length));
  const headers = Array.from({ length: width }, (_, i) => cellStr(rows[0][i]) || `Colonne ${i + 1}`);
  return { headers, rows: rows.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) };
}

/* ---------------------------- Conversions ----------------------------- */
function parseNumber(v) {
  if (typeof v === 'number') return v;
  let s = cellStr(v).replace(/[\s  ]/g, '').replace(/[^\d.,-]/g, '');
  if (!s || s === '-') return NaN;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}
function parseDateCell(v) {
  if (v === '' || v == null) return '';
  const ymd = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
  };
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(cellStr(v))) {
    const n = Number(v);
    return n > 20000 && n < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10) : null;
  }
  const s = cellStr(v);
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return ymd(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (m) return ymd(m[3].length === 2 ? `20${m[3]}` : m[3], m[2], m[1]);
  return null;
}
const hnorm = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
const nameKey = (s) => hnorm(s);

/* ------------------------- Champs reconnus ---------------------------- */
const isParty = (kind) => kind === 'client' || kind === 'supplier';
function importFields(kind) {
  if (isParty(kind)) return [
    { k: 'name', label: 'Nom', req: true, syn: ['nom', 'name', 'raison sociale', 'societe', 'entreprise', 'nom complet', 'nom et prenom', 'nom prenom', kind === 'client' ? 'client' : 'fournisseur', kind === 'client' ? 'nom client' : 'nom fournisseur', 'designation', 'libelle'] },
    { k: 'phone', label: 'Téléphone', syn: ['telephone', 'tel', 'tél', 'phone', 'mobile', 'portable', 'gsm', 'numero', 'n telephone', 'contact', 'whatsapp'] },
    { k: 'email', label: 'E-mail', syn: ['email', 'e mail', 'mail', 'courriel', 'adresse mail', 'adresse email'] },
    { k: 'address', label: 'Adresse', syn: ['adresse', 'address', 'ville', 'wilaya', 'localite', 'commune', 'city'] },
    { k: 'opening', label: `Solde initial (${PARTY[kind].balLabel.toLowerCase()})`, num: true, syn: ['solde', 'solde initial', 'dette', 'credit', 'creance', 'reste', 'reste a payer', 'montant du', 'du', 'balance', 'ancien solde', 'a recevoir', 'a payer'] },
    { k: 'notes', label: 'Notes', syn: ['note', 'notes', 'remarque', 'commentaire', 'observation', 'observations', 'nif', 'rc'] },
  ];
  if (kind === 'products') return [
    { k: 'name', label: 'Désignation', req: true, syn: ['designation', 'nom', 'produit', 'article', 'libelle', 'nom produit', 'nom article', 'name', 'description', 'intitule'] },
    { k: 'ref', label: 'Référence', syn: ['reference', 'ref', 'code', 'code article', 'code produit', 'sku', 'code barre', 'codebarre', 'barcode', 'ean'] },
    { k: 'category', label: 'Catégorie', syn: ['categorie', 'famille', 'category', 'rayon', 'groupe', 'type'] },
    { k: 'unit', label: 'Unité', syn: ['unite', 'unit', 'u', 'um', 'unite de mesure'] },
    { k: 'buyPrice', label: "Prix d'achat", num: true, syn: ['prix achat', 'prix d achat', 'pa', 'pu achat', 'cout', 'cout achat', 'cost', 'achat', 'prix de revient'] },
    { k: 'sellPrice', label: 'Prix de vente', num: true, syn: ['prix vente', 'prix de vente', 'pv', 'pu vente', 'prix', 'price', 'vente', 'tarif'] },
    { k: 'initialStock', label: 'Stock', num: true, syn: ['stock', 'stock initial', 'quantite', 'qte', 'qty', 'stock actuel', 'quantite en stock'] },
    { k: 'minStock', label: 'Stock minimum', num: true, syn: ['stock minimum', 'stock min', 'minimum', 'seuil', 'alerte', 'seuil alerte', 'stock alerte'] },
  ];
  const sale = kind === 'sale';
  return [
    { k: 'date', label: 'Date', syn: ['date', 'jour', 'date facture', 'date document', 'date bon', 'date vente', 'date achat'] },
    { k: 'number', label: 'N° document', syn: ['n', 'no', 'num', 'numero', 'n facture', 'numero facture', 'facture', 'n bon', 'bon', 'piece', 'n piece', 'n document', 'document', 'invoice', 'n ticket', 'ticket'] },
    { k: 'party', label: sale ? 'Client' : 'Fournisseur', syn: sale ? ['client', 'nom client', 'customer', 'acheteur', 'tiers'] : ['fournisseur', 'nom fournisseur', 'supplier', 'vendeur', 'tiers'] },
    { k: 'product', label: 'Produit', req: true, syn: ['produit', 'article', 'designation', 'libelle', 'nom produit', 'description', 'item', 'nom article'] },
    { k: 'ref', label: 'Réf. produit', syn: ['reference', 'ref', 'code', 'code article', 'ref produit', 'sku', 'code barre', 'code produit'] },
    { k: 'qty', label: 'Quantité', req: true, num: true, syn: ['quantite', 'qte', 'qty', 'quantity', 'nombre', 'nb', 'qt'] },
    { k: 'price', label: 'Prix unitaire', num: true, syn: ['prix unitaire', 'pu', 'prix', 'price', 'prix u', 'pu ht', 'pu ttc', sale ? 'prix vente' : 'prix achat', sale ? 'prix de vente' : 'prix d achat'] },
    { k: 'lineTotal', label: 'Montant de la ligne', num: true, syn: ['montant', 'total', 'total ligne', 'montant ligne', 'amount', 'montant ht', 'montant ttc', 'sous total'] },
    { k: 'discount', label: 'Remise (document)', num: true, syn: ['remise', 'discount', 'rabais', 'reduction'] },
    { k: 'paid', label: 'Montant payé', syn: ['paye', 'montant paye', 'reglement', 'regle', 'paid', 'versement', 'acompte', 'encaisse', 'avance', 'paiement', 'montant regle'] },
    { k: 'wallet', label: 'Portefeuille / caisse', syn: ['portefeuille', 'caisse', 'compte', 'mode paiement', 'mode de paiement', 'wallet', 'banque', 'moyen de paiement'] },
    { k: 'note', label: 'Note', syn: ['note', 'remarque', 'commentaire', 'observation', 'notes', 'observations'] },
  ];
}
function autoMap(fields, headers) {
  const H = headers.map(hnorm), map = {}, used = new Set();
  for (const pass of [0, 1]) {
    for (const f of fields) {
      if (map[f.k] != null) continue;
      const keys = [hnorm(f.label), ...f.syn.map(hnorm)];
      const i = H.findIndex((h, j) => !used.has(j) && (pass === 0 ? keys.includes(h)
        : keys.some((k) => k.length > 3 && (` ${h} `).includes(` ${k} `))));
      if (i >= 0) { map[f.k] = i; used.add(i); }
    }
  }
  return map;
}

/* --------------------------- Plan d'import ---------------------------- */
// Calcule tout sans rien modifier : sert à l'aperçu ET à l'import.
function findProduct(ref, name) {
  if (ref) { const r = norm(ref).trim(); const p = db.products.find((x) => x.ref && norm(x.ref).trim() === r); if (p) return p; }
  if (name) {
    const k = nameKey(name);
    return db.products.find((x) => nameKey(x.name) === k) || db.products.find((x) => x.ref && norm(x.ref).trim() === norm(name).trim());
  }
  return null;
}
function planProducts(table, map, opts) {
  const fields = importFields('products'), errors = [], warnings = [], byKey = new Map();
  const get = (r, k) => (map[k] == null || map[k] === '' ? '' : r[map[k]]);
  table.rows.forEach((r, i) => {
    const line = i + 2, name = cellStr(get(r, 'name')), ref = cellStr(get(r, 'ref'));
    if (!name && !ref) return;
    if (!name) return errors.push({ line, msg: 'désignation manquante' });
    const rec = { name, ref, category: cellStr(get(r, 'category')), unit: cellStr(get(r, 'unit')) };
    for (const f of fields.filter((x) => x.num)) {
      const raw = get(r, f.k);
      if (raw === '' || raw == null) continue;
      const n = parseNumber(raw);
      if (Number.isNaN(n)) return errors.push({ line, msg: `${f.label} invalide (« ${cellStr(raw)} »)` });
      rec[f.k] = round2(n);
    }
    const key = ref ? `r:${norm(ref).trim()}` : `n:${nameKey(name)}`;
    if (byKey.has(key)) warnings.push({ line, msg: `« ${name} » apparaît plusieurs fois : la dernière ligne est utilisée` });
    byKey.set(key, { line, rec });
  });
  const items = [...byKey.values()].map(({ line, rec }) => {
    const existing = findProduct(rec.ref, rec.name);
    return { line, rec, existing, action: existing ? (opts.existing === 'skip' ? 'skip' : 'update') : 'new' };
  });
  return { kind: 'products', items, errors, warnings };
}
function phoneStr(v) {
  if (typeof v === 'number') { const t = String(Math.round(v)); return t.length === 9 ? '0' + t : t; } // Excel retire le 0 initial
  return cellStr(v);
}
function planParties(kind, table, map, opts) {
  const P = PARTY[kind], errors = [], warnings = [], byKey = new Map();
  const get = (r, k) => (map[k] == null || map[k] === '' ? '' : r[map[k]]);
  table.rows.forEach((r, i) => {
    const line = i + 2, name = cellStr(get(r, 'name'));
    const rec = { name, phone: phoneStr(get(r, 'phone')), email: cellStr(get(r, 'email')), address: cellStr(get(r, 'address')), notes: cellStr(get(r, 'notes')) };
    if (!name) { if (rec.phone || rec.email) errors.push({ line, msg: 'nom manquant' }); return; }
    const raw = get(r, 'opening');
    if (raw !== '' && raw != null) { const n = parseNumber(raw); if (Number.isNaN(n)) return errors.push({ line, msg: `solde invalide (« ${cellStr(raw)} »)` }); rec.opening = round2(n); }
    const key = nameKey(name);
    if (byKey.has(key)) warnings.push({ line, msg: `« ${name} » apparaît plusieurs fois : la dernière ligne est utilisée` });
    byKey.set(key, { line, rec });
  });
  const items = [...byKey.values()].map(({ line, rec }) => {
    const existing = db[P.coll].find((x) => nameKey(x.name) === nameKey(rec.name));
    return { line, rec, existing, action: existing ? (opts.existing === 'skip' ? 'skip' : 'update') : 'new' };
  });
  return { kind, items, errors, warnings };
}
function parsePaid(raw, total, defaultPaid) {
  const s = hnorm(raw);
  if (raw === '' || raw == null) return defaultPaid === 'all' ? total : 0;
  if (/^(oui|yes|y|paye|payee|regle|reglee|x|ok|cash|comptant|espece|especes|total|solde)$/.test(s)) return total;
  if (/^(non|no|n|credit|a credit|impaye|0)$/.test(s)) return 0;
  const n = parseNumber(raw);
  return Number.isNaN(n) ? null : Math.min(Math.max(0, round2(n)), total);
}
function planDocs(kind, table, map, opts) {
  const K = KIND[kind], P = PARTY[K.party];
  const errors = [], warnings = [], groups = new Map();
  const get = (r, k) => (map[k] == null || map[k] === '' ? '' : r[map[k]]);
  table.rows.forEach((r, i) => {
    const line = i + 2, product = cellStr(get(r, 'product')), ref = cellStr(get(r, 'ref')), qtyRaw = get(r, 'qty');
    if (!product && !ref && cellStr(qtyRaw) === '') return; // ligne vide / de total
    const dateRaw = get(r, 'date'), date = parseDateCell(dateRaw);
    if (date === null) return errors.push({ line, msg: `date invalide (« ${cellStr(dateRaw)} »)` });
    const q = parseNumber(qtyRaw);
    if (!(q > 0)) return errors.push({ line, msg: `quantité invalide (« ${cellStr(qtyRaw)} »)` });
    let price = parseNumber(get(r, 'price'));
    const lt = parseNumber(get(r, 'lineTotal'));
    if (Number.isNaN(price) && !Number.isNaN(lt)) price = lt / q;
    const number = cellStr(get(r, 'number')), party = cellStr(get(r, 'party'));
    const key = number ? `n:${number}` : `d:${date}|${nameKey(party)}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, number, date: '', party: '', discount: '', paid: '', wallet: '', note: '', firstLine: line, lines: [] }));
    if (!g.date && date) g.date = date;
    if (!g.party && party) g.party = party;
    for (const k of ['discount', 'paid', 'wallet', 'note']) if (g[k] === '' && cellStr(get(r, k)) !== '') g[k] = get(r, k);
    g.lines.push({ line, product, ref, qty: q, price });
  });

  const newProducts = new Map(), newParties = new Map(), docs = [];
  const already = new Set(db[K.coll].map((d) => d.importRef).filter(Boolean));
  for (const g of groups.values()) {
    if (g.number && already.has(g.number)) { warnings.push({ line: g.firstLine, msg: `${K.label} « ${g.number} » déjà importé${K.fem ? 'e' : ''} : ignoré${K.fem ? 'e' : ''}` }); continue; }
    const lines = []; let bad = false;
    for (const l of g.lines) {
      let p = findProduct(l.ref, l.product);
      if (!p) {
        const k = l.ref ? `r:${norm(l.ref).trim()}` : `n:${nameKey(l.product)}`;
        p = newProducts.get(k);
        if (!p) {
          if (!opts.createProducts) { errors.push({ line: l.line, msg: `produit inconnu « ${l.product || l.ref} »` }); bad = true; continue; }
          p = { id: uid(), name: l.product || l.ref, ref: l.ref, category: '', unit: 'pcs', buyPrice: kind === 'purchase' && l.price >= 0 ? round2(l.price) : 0, sellPrice: kind === 'sale' && l.price >= 0 ? round2(l.price) : 0, initialStock: 0, minStock: 0, _new: true };
          newProducts.set(k, p);
        }
      }
      const price = Number.isNaN(l.price) ? num(p[K.priceField]) : round2(l.price);
      const same = lines.find((x) => x.productId === p.id && x.price === price);
      if (same) same.qty = round2(same.qty + l.qty);
      else {
        if (lines.some((x) => x.productId === p.id)) warnings.push({ line: l.line, msg: `« ${p.name} » deux fois avec des prix différents dans ${g.number || 'le même document'}` });
        lines.push({ productId: p.id, qty: round2(l.qty), price, ...(kind === 'sale' ? { cost: num(p.buyPrice) } : {}) });
      }
    }
    if (bad && !lines.length) continue;
    let partyId = '', partyNew = false;
    if (g.party) {
      const k = nameKey(g.party);
      const ex = db[P.coll].find((x) => nameKey(x.name) === k);
      if (ex) partyId = ex.id;
      else if (opts.createParties) { let np = newParties.get(k); if (!np) newParties.set(k, (np = { id: uid(), name: g.party, phone: '', email: '', address: '', opening: 0, notes: '' })); partyId = np.id; partyNew = true; }
      else warnings.push({ line: g.firstLine, msg: `${P.label.toLowerCase()} inconnu « ${g.party} » : document sans ${P.label.toLowerCase()}` });
    }
    let walletId = opts.wallet;
    if (cellStr(g.wallet)) {
      const k = nameKey(g.wallet);
      const w = db.wallets.find((x) => nameKey(x.name) === k) || db.wallets.find((x) => nameKey(WALLET_TYPES[x.type] || '') === k);
      if (w) walletId = w.id; else warnings.push({ line: g.firstLine, msg: `portefeuille « ${cellStr(g.wallet)} » inconnu : ${byId(db.wallets, opts.wallet)?.name} utilisé` });
    }
    let discount = parseNumber(g.discount);
    if (Number.isNaN(discount)) discount = 0;
    const doc = { date: g.date || today(), partyId, lines, discount: round2(discount), note: cellStr(g.note) };
    if (!g.date) warnings.push({ line: g.firstLine, msg: "date manquante : date d'aujourd'hui utilisée" });
    const total = docTotal(doc);
    const paid = parsePaid(g.paid, total, opts.defaultPaid);
    if (paid === null) { warnings.push({ line: g.firstLine, msg: `montant payé illisible (« ${cellStr(g.paid)} ») : non payé` }); }
    docs.push({ ...doc, importRef: g.number, paid: paid || 0, walletId, partyNew, partyName: g.party, total, lineCount: lines.length });
  }
  docs.sort((a, b) => a.date.localeCompare(b.date));
  return { kind, docs, errors, warnings, newProducts: [...newProducts.values()], newParties: [...newParties.values()] };
}

/* ------------------------------ Import -------------------------------- */
let lastImport = null;
function applyImport(plan, opts) {
  const batch = { kind: plan.kind, at: Date.now(), created: { products: [], clients: [], suppliers: [], sales: [], purchases: [], transactions: [], adjustments: [] }, updated: [] };
  const now = Date.now();
  if (isParty(plan.kind)) {
    const coll = PARTY[plan.kind].coll;
    for (const it of plan.items) {
      const r = it.rec;
      if (it.action === 'new') {
        const c = { id: uid(), createdAt: now, name: r.name, phone: r.phone, email: r.email, address: r.address, opening: r.opening ?? 0, notes: r.notes };
        db[coll].push(c); batch.created[coll].push(c.id);
      } else if (it.action === 'update') {
        const c = it.existing;
        batch.updated.push({ coll, id: c.id, before: structuredClone(c) });
        for (const k of ['phone', 'email', 'address', 'notes']) if (r[k]) c[k] = r[k];
        if (r.opening !== undefined) c.opening = r.opening;
      }
    }
  } else if (plan.kind === 'products') {
    const sm = stockMap();
    for (const it of plan.items) {
      const r = it.rec;
      if (it.action === 'new') {
        const p = { id: uid(), createdAt: now, name: r.name, ref: r.ref, category: r.category, unit: r.unit || 'pcs', buyPrice: r.buyPrice ?? 0, sellPrice: r.sellPrice ?? 0, initialStock: r.initialStock ?? 0, minStock: r.minStock ?? 0 };
        db.products.push(p); batch.created.products.push(p.id);
      } else if (it.action === 'update') {
        const p = it.existing;
        batch.updated.push({ id: p.id, before: structuredClone(p) });
        for (const k of ['name', 'ref', 'category', 'unit']) if (r[k]) p[k] = r[k];
        for (const k of ['buyPrice', 'sellPrice', 'minStock']) if (r[k] !== undefined) p[k] = r[k];
        if (opts.existing === 'stock' && r.initialStock !== undefined) {
          const diff = round2(r.initialStock - (sm[p.id] ?? 0));
          if (diff) { const a = { id: uid(), createdAt: now, productId: p.id, date: today(), qty: diff, reason: 'Inventaire (import)', note: '' }; db.adjustments.push(a); batch.created.adjustments.push(a.id); }
        }
      }
    }
  } else {
    const kind = plan.kind, K = KIND[kind], P = PARTY[K.party];
    for (const p of plan.newProducts) { const { _new, ...rec } = p; db.products.push({ ...rec, createdAt: now }); batch.created.products.push(p.id); }
    for (const c of plan.newParties) { db[P.coll].push({ ...c, createdAt: now }); batch.created[P.coll].push(c.id); }
    plan.docs.forEach((d, i) => {
      const rec = { id: uid(), number: nextNumber(kind), createdAt: now + i, date: d.date, partyId: d.partyId, lines: d.lines, discount: d.discount,
        note: [d.note, d.importRef ? `Réf. import : ${d.importRef}` : ''].filter(Boolean).join(' · '), importRef: d.importRef || '' };
      db[K.coll].push(rec); batch.created[K.coll].push(rec.id);
      if (d.paid > 0) {
        addTx({ date: d.date, type: K.txType, walletId: d.walletId, amount: d.paid, category: K.label, partyType: d.partyId ? K.party : '', partyId: d.partyId, docType: kind, docId: rec.id });
        batch.created.transactions.push(db.transactions.at(-1).id);
      }
    });
  }
  lastImport = batch;
  commit();
  return batch;
}
function undoImport() {
  const b = lastImport; if (!b) return;
  const c = b.created;
  const createdProducts = new Set(c.products);
  const createdDocs = new Set([...c.sales, ...c.purchases]);
  const usedElsewhere = [...db.sales, ...db.purchases].some((d) => !createdDocs.has(d.id) && d.lines.some((l) => createdProducts.has(l.productId)))
    || db.adjustments.some((a) => !c.adjustments.includes(a.id) && createdProducts.has(a.productId));
  if (usedElsewhere) return toast("Des produits importés ont déjà été utilisés ailleurs : annulation impossible", 'bad');
  if (!confirm("Annuler cet import ? Tout ce qu'il a créé ou modifié sera retiré.")) return;
  for (const coll of Object.keys(c)) { const ids = new Set(c[coll]); if (ids.size) db[coll] = db[coll].filter((x) => !ids.has(x.id)); }
  for (const u of b.updated) { const coll = u.coll || 'products'; const i = db[coll].findIndex((p) => p.id === u.id); if (i >= 0) db[coll][i] = u.before; }
  lastImport = null;
  closeModal(); commit(); toast('Import annulé');
}

/* ----------------------------- Interface ------------------------------ */
const IMPORT_TITLES = { client: 'Importer des clients', supplier: 'Importer des fournisseurs', products: 'Importer des produits', sale: 'Importer des ventes', purchase: 'Importer des achats' };
function importTemplate(kind) {
  const T = {
    client: [['Nom', 'Téléphone', 'E-mail', 'Adresse', 'Solde initial', 'Notes'],
      ['Karim Benali', '0661 23 45 67', 'karim@exemple.com', 'Alger', '0', ''],
      ['Boutique El Amel', '0550 11 22 33', '', 'Blida', '12000', 'Doit 12 000 DA']],
    supplier: [['Nom', 'Téléphone', 'E-mail', 'Adresse', 'Solde initial', 'Notes'],
      ['Grossiste Tech Import', '021 45 67 89', 'contact@exemple.com', 'Alger', '0', '']],
    products: [["Désignation", "Référence", "Catégorie", "Unité", "Prix d'achat", "Prix de vente", "Stock", "Stock minimum"],
      ['Smartphone A15', 'SM-A15', 'Téléphonie', 'pcs', '24000', '29500', '5', '2'],
      ['Coque silicone', 'CQ-SIL', 'Accessoires', 'pcs', '200', '600', '40', '10']],
    sale: [['Date', 'N° facture', 'Client', 'Produit', 'Référence', 'Quantité', 'Prix unitaire', 'Remise', 'Montant payé', 'Portefeuille', 'Note'],
      ['10/12/2026', 'F-001', 'Karim Benali', 'Smartphone A15', 'SM-A15', '1', '29500', '', '30100', 'Caisse principale', ''],
      ['10/12/2026', 'F-001', 'Karim Benali', 'Coque silicone', 'CQ-SIL', '1', '600', '', '', '', ''],
      ['11/12/2026', 'F-002', '', 'Coque silicone', 'CQ-SIL', '3', '600', '', 'oui', '', 'Client de passage']],
    purchase: [['Date', 'N° bon', 'Fournisseur', 'Produit', 'Référence', 'Quantité', "Prix d'achat", 'Remise', 'Montant payé', 'Portefeuille', 'Note'],
      ['05/12/2026', 'BA-101', 'Grossiste Tech Import', 'Smartphone A15', 'SM-A15', '5', '24000', '', '120000', 'Banque', ''],
      ['05/12/2026', 'BA-101', 'Grossiste Tech Import', 'Coque silicone', 'CQ-SIL', '50', '200', '', '', '', '']],
  }[kind];
  const csv = '﻿' + T.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `modele-import-${{ products: 'produits', sale: 'ventes', purchase: 'achats', client: 'clients', supplier: 'fournisseurs' }[kind]}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importWizard(kind) {
  openModal({
    title: IMPORT_TITLES[kind], wide: true, readOnly: true,
    body: `<p class="muted small">Fichier <b>Excel (.xlsx)</b> ou <b>CSV</b>, avec une ligne de titres de colonnes. Les colonnes sont reconnues automatiquement et vous pourrez les corriger avant l'import.
        ${!KIND[kind] ? '' : `Une ligne par article : les lignes ayant le même <b>N° de document</b> (ou à défaut la même date et le même ${PARTY[KIND[kind].party].label.toLowerCase()}) forment un${KIND[kind].fem ? 'e' : ''} seul${KIND[kind].fem ? 'e' : ''} ${KIND[kind].label.toLowerCase()}.`}</p>
      <label class="dropzone" id="impDrop">${icon('upload')}<b>Choisir un fichier</b><span class="muted small">ou le glisser ici · .xlsx, .csv</span>
        <input type="file" id="impFile" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls" hidden></label>
      <p class="small" style="margin:14px 0 6px"><b>Ou collez des cellules copiées depuis Excel</b> (avec la ligne de titres) :</p>
      <textarea id="impPaste" rows="5" placeholder="Sélectionnez les cellules dans Excel, Ctrl+C, puis collez ici (Ctrl+V)"></textarea>
      <div class="actions-row"><button type="button" class="btn" id="impPasteGo">Analyser le texte collé</button>
        <button type="button" class="btn ghost" data-action="importTemplate" data-kind="${kind}">${icon('download')} Télécharger un modèle</button></div>`,
    onMount(form) {
      const go = (rows) => { try { importMapping(kind, toTable(rows)); } catch (e) { toast(e.message, 'bad'); } };
      const fromFile = async (file) => { if (!file) return; try { go(await readTableFile(file)); } catch (e) { toast(e.message || 'Fichier illisible', 'bad'); } };
      $('#impFile', form).addEventListener('change', (e) => fromFile(e.target.files[0]));
      const drop = $('#impDrop', form);
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); fromFile(e.dataTransfer.files[0]); });
      $('#impPasteGo', form).onclick = () => { const t = $('#impPaste', form).value; if (!t.trim()) return toast('Collez d\'abord des cellules', 'warn'); go(parseCsv(t)); };
    },
  });
}

function importMapping(kind, table) {
  const fields = importFields(kind), map = autoMap(fields, table.headers);
  const K = KIND[kind];
  const optsHtml = isParty(kind)
    ? field(`${PARTY[kind].plural} déjà existants (même nom)`, sel('existing', [['update', 'Mettre à jour (téléphone, adresse, solde…)'], ['skip', 'Ne pas modifier']], 'update'), 'full')
    : kind === 'products'
    ? field('Produits déjà existants (même référence ou même nom)', sel('existing', [['update', 'Mettre à jour (prix, catégorie…)'], ['stock', 'Mettre à jour + corriger le stock (inventaire)'], ['skip', 'Ne pas modifier']], 'update'), 'full')
    : `${field('Portefeuille par défaut des paiements', sel('wallet', walletOpts(), db.wallets[0]?.id))}
       ${field('Sans « montant payé »', sel('defaultPaid', [['none', 'Non payé'], ['all', 'Entièrement payé']], 'none'))}
       <label class="check full"><input type="checkbox" name="createProducts" checked> Créer automatiquement les produits inconnus</label>
       <label class="check full"><input type="checkbox" name="createParties" checked> Créer automatiquement les ${PARTY[K.party].plural.toLowerCase()} inconnus</label>`;
  let plan = null;
  openModal({
    title: `${IMPORT_TITLES[kind]} — colonnes`, wide: true,
    submitLabel: 'Importer',
    footExtra: `<button type="button" class="btn ghost" id="impBack">← Autre fichier</button>`,
    body: `<p class="small muted">${table.rows.length} ligne(s) lue(s). Vérifiez à quelle colonne de votre fichier correspond chaque information :</p>
      <div class="map-grid">${fields.map((f) => `<label class="field"><span>${esc(f.label)}${f.req ? ' *' : ''}</span>
        <select data-map="${f.k}"><option value="">— aucune —</option>${table.headers.map((h, i) => `<option value="${i}" ${map[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="form-grid" style="margin-top:14px">${optsHtml}</div>
      <div id="impPreview"></div>`,
    onMount(form) {
      $('#impBack', form).onclick = () => importWizard(kind);
      const opts = () => ({
        existing: form.elements.existing?.value, wallet: form.elements.wallet?.value, defaultPaid: form.elements.defaultPaid?.value,
        createProducts: form.elements.createProducts?.checked, createParties: form.elements.createParties?.checked,
      });
      const refresh = () => {
        const m = {}; $$('[data-map]', form).forEach((s) => { if (s.value !== '') m[s.dataset.map] = Number(s.value); });
        const missing = fields.filter((f) => f.req && m[f.k] == null);
        if (missing.length) { plan = null; $('#impPreview', form).innerHTML = `<p class="neg small">Choisissez la colonne : ${missing.map((f) => esc(f.label)).join(', ')}</p>`; return; }
        plan = isParty(kind) ? planParties(kind, table, m, opts()) : kind === 'products' ? planProducts(table, m, opts()) : planDocs(kind, table, m, opts());
        $('#impPreview', form).innerHTML = previewHtml(plan);
        const n = plan.items ? plan.items.filter((x) => x.action !== 'skip').length : plan.docs.length;
        const btn = $('button[type=submit]', form);
        btn.textContent = isParty(kind) ? `Importer ${n} ${PARTY[kind].label.toLowerCase()}(s)` : kind === 'products' ? `Importer ${n} produit(s)` : `Importer ${n} ${(n > 1 ? K.plural : K.label).toLowerCase()}`;
        btn.disabled = !n;
      };
      form.addEventListener('change', refresh);
      refresh();
    },
    onSubmit(f) {
      if (!plan) return false;
      const b = applyImport(plan, f);
      importSummary(kind, plan, b);
      return false; // la fenêtre affiche maintenant le résumé
    },
  });
}

function previewHtml(plan) {
  const list = (arr, cls) => arr.length ? `<details class="imp-msgs ${cls}" ${cls === 'bad' ? 'open' : ''}><summary>${arr.length} ${cls === 'bad' ? 'ligne(s) ignorée(s)' : 'remarque(s)'}</summary><ul>${arr.slice(0, 50).map((e) => `<li>Ligne ${e.line} : ${esc(e.msg)}</li>`).join('')}${arr.length > 50 ? `<li>… et ${arr.length - 50} autre(s)</li>` : ''}</ul></details>` : '';
  if (isParty(plan.kind)) {
    const c = (a) => plan.items.filter((x) => x.action === a).length, P = PARTY[plan.kind];
    return `<h3 style="margin-top:16px">Aperçu</h3>
      <div class="chips"><div class="chip">Nouveaux<b class="pos">${c('new')}</b></div><div class="chip">Mis à jour<b>${c('update')}</b></div><div class="chip">Inchangés<b>${c('skip')}</b></div><div class="chip">Erreurs<b class="${plan.errors.length ? 'neg' : ''}">${plan.errors.length}</b></div></div>
      ${list(plan.errors, 'bad')}${list(plan.warnings, 'warn')}
      <div class="table-scroll"><table class="mini-tbl"><thead><tr><th>Nom</th><th>Téléphone</th><th>Adresse</th><th class="num">${esc(P.balLabel)}</th><th></th></tr></thead><tbody>
      ${plan.items.slice(0, 30).map((x) => `<tr><td>${esc(x.rec.name)}</td><td>${esc(x.rec.phone || '')}</td><td>${esc(x.rec.address || '')}</td><td class="num">${x.rec.opening !== undefined ? money(x.rec.opening) : '—'}</td>
        <td>${x.action === 'new' ? '<span class="badge ok">nouveau</span>' : x.action === 'update' ? '<span class="badge info">mise à jour</span>' : '<span class="badge">inchangé</span>'}</td></tr>`).join('')}
      </tbody></table></div>${plan.items.length > 30 ? `<p class="hint">… et ${plan.items.length - 30} autre(s)</p>` : ''}`;
  }
  if (plan.kind === 'products') {
    const c = (a) => plan.items.filter((x) => x.action === a).length;
    const stockNote = plan.items.some((x) => x.action === 'update' && x.rec.initialStock !== undefined);
    return `<h3 style="margin-top:16px">Aperçu</h3>
      <div class="chips"><div class="chip">Nouveaux<b class="pos">${c('new')}</b></div><div class="chip">Mis à jour<b>${c('update')}</b></div><div class="chip">Inchangés<b>${c('skip')}</b></div><div class="chip">Erreurs<b class="${plan.errors.length ? 'neg' : ''}">${plan.errors.length}</b></div></div>
      ${list(plan.errors, 'bad')}${list(plan.warnings, 'warn')}
      <div class="table-scroll"><table class="mini-tbl"><thead><tr><th>Désignation</th><th>Réf.</th><th class="num">Achat</th><th class="num">Vente</th><th class="num">Stock</th><th></th></tr></thead><tbody>
      ${plan.items.slice(0, 30).map((x) => `<tr><td>${esc(x.rec.name)}</td><td>${esc(x.rec.ref || '')}</td><td class="num">${x.rec.buyPrice !== undefined ? money(x.rec.buyPrice) : '—'}</td><td class="num">${x.rec.sellPrice !== undefined ? money(x.rec.sellPrice) : '—'}</td><td class="num">${x.rec.initialStock !== undefined ? qty(x.rec.initialStock) : '—'}</td>
        <td>${x.action === 'new' ? '<span class="badge ok">nouveau</span>' : x.action === 'update' ? '<span class="badge info">mise à jour</span>' : '<span class="badge">inchangé</span>'}</td></tr>`).join('')}
      </tbody></table></div>${plan.items.length > 30 ? `<p class="hint">… et ${plan.items.length - 30} autre(s)</p>` : ''}
      ${stockNote ? '<p class="hint">Pour les produits existants, la colonne Stock n\'est prise en compte qu\'avec l\'option « corriger le stock (inventaire) ».</p>' : ''}`;
  }
  const K = KIND[plan.kind];
  const total = sum(plan.docs, (d) => d.total), paid = sum(plan.docs, (d) => d.paid);
  return `<h3 style="margin-top:16px">Aperçu</h3>
    <div class="chips"><div class="chip">${K.plural}<b>${plan.docs.length}</b></div><div class="chip">Articles<b>${sum(plan.docs, (d) => d.lineCount)}</b></div><div class="chip">Total<b>${money(total)}</b></div><div class="chip">Payé<b class="pos">${money(paid)}</b></div>
      <div class="chip">Nouveaux produits<b>${plan.newProducts.length}</b></div><div class="chip">Nouveaux ${PARTY[K.party].plural.toLowerCase()}<b>${plan.newParties.length}</b></div><div class="chip">Erreurs<b class="${plan.errors.length ? 'neg' : ''}">${plan.errors.length}</b></div></div>
    ${list(plan.errors, 'bad')}${list(plan.warnings, 'warn')}
    ${plan.newProducts.length ? `<p class="hint">Nouveaux produits : ${plan.newProducts.slice(0, 15).map((p) => esc(p.name)).join(', ')}${plan.newProducts.length > 15 ? '…' : ''}${plan.kind === 'sale' ? " — pensez à compléter leur prix d'achat pour calculer la marge." : ''}</p>` : ''}
    <div class="table-scroll"><table class="mini-tbl"><thead><tr><th>Date</th><th>N° fichier</th><th>${PARTY[K.party].label}</th><th class="num">Articles</th><th class="num">Total</th><th class="num">Payé</th></tr></thead><tbody>
    ${plan.docs.slice(0, 30).map((d) => `<tr><td>${fmtDate(d.date)}</td><td>${esc(d.importRef || '—')}</td><td>${d.partyId ? esc(d.partyName) + (d.partyNew ? ' <span class="badge ok">nouveau</span>' : '') : `<span class="muted">${esc(K.noParty)}</span>`}</td><td class="num">${d.lineCount}</td><td class="num">${money(d.total)}</td><td class="num">${money(d.paid)}</td></tr>`).join('')}
    </tbody></table></div>${plan.docs.length > 30 ? `<p class="hint">… et ${plan.docs.length - 30} autre(s)</p>` : ''}`;
}

function importSummary(kind, plan, b) {
  const K = KIND[kind], c = b.created, P = PARTY[kind];
  const route = P ? P.route : kind === 'products' ? 'products' : K.route;
  const rows = P ? [[`${P.plural} créés`, c[P.coll].length], [`${P.plural} mis à jour`, b.updated.length]]
    : kind === 'products'
    ? [['Produits créés', c.products.length], ['Produits mis à jour', b.updated.length], ['Corrections de stock', c.adjustments.length]]
    : [[K.plural, c[K.coll].length], ['Paiements enregistrés', c.transactions.length], ['Produits créés', c.products.length], [`${PARTY[K.party].plural} créés`, c[PARTY[K.party].coll].length]];
  openModal({
    title: 'Import terminé', readOnly: true,
    body: `<div class="chips">${rows.map(([l, n]) => `<div class="chip">${l}<b>${n}</b></div>`).join('')}</div>
      ${plan.errors.length ? `<p class="small neg">${plan.errors.length} ligne(s) ignorée(s) à cause d'erreurs.</p>` : ''}
      <p class="small">Tout ce qui a été importé est modifiable normalement (bouton ✎ dans la liste). ${K ? `Le numéro d'origine est conservé dans la note (« Réf. import »), ce qui évite d'importer deux fois le même document.` : ''}</p>`,
    footExtra: `<button type="button" class="btn primary" data-action="importGo" data-href="#/${route}">Voir ${P ? `les ${P.plural.toLowerCase()}` : kind === 'products' ? 'les produits' : `les ${K.plural.toLowerCase()}`}</button>
      <button type="button" class="btn danger" data-action="undoImport">Annuler l'import</button>`,
  });
}

Object.assign(ACTIONS, {
  importOpen: (d) => importWizard(d.kind),
  importTemplate: (d) => importTemplate(d.kind),
  undoImport: () => undoImport(),
  importGo: (d) => { closeModal(); go(d.href); },
});
