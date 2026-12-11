/* ReSale — sélection multiple des produits et collecte des bénéfices */

/* ------------------------ Sélection multiple ------------------------ */
let psel = null;              // null : mode normal ; Set d'ids : mode sélection
let productRowsVisible = [];  // ids des produits affichés (après filtres)

function bulkBar(rows) {
  const n = psel.size, all = rows.length && rows.every((p) => psel.has(p.id)), sm = stockMap();
  const inStock = rows.filter((p) => sm[p.id] > 0).length;
  return `<div class="bulk-bar">
    <b>${n} sélectionné${n > 1 ? 's' : ''}</b>
    <button type="button" class="btn sm" data-action="selAll">${all ? 'Aucun' : `Tout (${rows.length})`}</button>
    ${inStock ? `<button type="button" class="btn sm" data-action="selStock" title="Sélectionner les produits disponibles en stock">En stock (${inStock})</button>` : ''}
    <span class="spacer"></span>
    <button type="button" class="btn sm primary" data-action="bulkSell" ${n ? '' : 'disabled'}>${icon('cart')}<span>Vendre</span></button>
    <button type="button" class="btn sm" data-action="bulkCat" ${n ? '' : 'disabled'}>${icon('edit')}<span>Catégorie</span></button>
    <button type="button" class="btn sm danger" data-action="bulkDelete" ${n ? '' : 'disabled'}>${icon('trash')}<span>Supprimer</span></button>
    <button type="button" class="icon-btn" data-action="selDone" title="Terminer" aria-label="Terminer">${icon('x')}</button>
  </div>`;
}
const productUsed = (id) => [...db.sales, ...db.purchases].some((x) => x.lines.some((l) => l.productId === id)) || db.adjustments.some((a) => a.productId === id);
function selStart(id) { psel = new Set(id ? [id] : []); render(); }
function selEnd() { psel = null; render(); }

function bulkCategory() {
  const ids = [...psel], cats = [...new Set(db.products.map((x) => x.category).filter(Boolean))].sort();
  const curr = [...new Set(ids.map((id) => byId(db.products, id)?.category || ''))];
  openModal({
    title: `Changer la catégorie (${ids.length} produit${ids.length > 1 ? 's' : ''})`,
    body: `<div class="form-grid">
      ${field('Nouvelle catégorie', inp('category', curr.length === 1 ? curr[0] : '', 'list="bulkCatList" autocomplete="off" placeholder="Choisir ou saisir une catégorie"') + `<datalist id="bulkCatList">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`, 'full')}
    </div>
    <p class="hint">Laissez vide pour retirer la catégorie des produits sélectionnés.</p>`,
    submitLabel: 'Appliquer',
    onSubmit(f) {
      // Réutilise l'orthographe d'une catégorie existante (majuscules, accents)
      const c = cats.find((x) => norm(x) === norm(f.category)) || f.category;
      let n = 0;
      for (const id of ids) { const p = byId(db.products, id); if (p && (p.category || '') !== c) { p.category = c; n++; } }
      psel = null; commit();
      toast(n ? `Catégorie ${c ? `« ${c} »` : 'retirée'} : ${n} produit${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}` : 'Aucun changement');
    },
  });
}

// Vente de tout le stock disponible des produits sélectionnés
function bulkSell() {
  const sm = stockMap(), ids = [...psel];
  const lines = ids.map((id) => byId(db.products, id)).filter((p) => p && sm[p.id] > 0).sort(byName)
    .map((p) => ({ productId: p.id, qty: round2(sm[p.id]), price: num(p.sellPrice) || '' }));
  const none = ids.length - lines.length;
  if (!lines.length) return toast('Aucun des produits sélectionnés n\'a de stock disponible', 'bad');
  psel = null; render();
  docForm('sale', null, { lines });
  if (none) toast(`${none} produit${none > 1 ? 's' : ''} sans stock non ajouté${none > 1 ? 's' : ''} à la vente`, 'warn');
}

function bulkDelete() {
  const ids = [...psel], used = ids.filter(productUsed), free = ids.filter((id) => !productUsed(id));
  if (!free.length) return toast(`${used.length > 1 ? 'Ces produits sont utilisés' : 'Ce produit est utilisé'} dans des ventes, achats ou ajustements : suppression impossible`, 'bad');
  const names = free.slice(0, 5).map((id) => `• ${byId(db.products, id)?.name}`).join('\n') + (free.length > 5 ? `\n… et ${free.length - 5} autre(s)` : '');
  const warn = used.length ? `\n\n${used.length} produit(s) déjà utilisé(s) dans des ventes, achats ou ajustements seront conservés.` : '';
  if (!confirm(`Supprimer ${free.length} produit${free.length > 1 ? 's' : ''} ? Cette action est irréversible.\n\n${names}${warn}`)) return;
  const del = new Set(free);
  db.products = db.products.filter((p) => !del.has(p.id));
  psel = null; commit();
  toast(`${free.length} produit${free.length > 1 ? 's' : ''} supprimé${free.length > 1 ? 's' : ''}${used.length ? ` · ${used.length} conservé(s)` : ''}`);
}

Object.assign(ACTIONS, {
  selStart: () => selStart(),
  selDone: () => selEnd(),
  toggleSel: (d) => { psel.has(d.id) ? psel.delete(d.id) : psel.add(d.id); refreshList(); },
  selAll: () => {
    const all = productRowsVisible.every((id) => psel.has(id));
    productRowsVisible.forEach((id) => (all ? psel.delete(id) : psel.add(id)));
    refreshList();
  },
  bulkCat: () => psel?.size && bulkCategory(),
  bulkSell: () => psel?.size && bulkSell(),
  selStock: () => { const sm = stockMap(); productRowsVisible.forEach((id) => sm[id] > 0 && psel.add(id)); refreshList(); },
  bulkDelete: () => psel?.size && bulkDelete(),
  collectProfit: () => profitForm(),
});
// Appui long (téléphone) ou clic droit sur un produit : démarre la sélection
document.addEventListener('contextmenu', (e) => {
  const tr = e.target.closest('tr[data-pid]');
  if (!tr || psel || e.target.closest('button, a')) return;
  e.preventDefault();
  selStart(tr.dataset.pid);
});
// Quitter la page Produits annule la sélection
window.addEventListener('hashchange', () => { if (psel && !location.hash.startsWith('#/products')) psel = null; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && psel && !modal.open) selEnd(); });

/* ------------------ Sélection multiple des ventes / achats ------------------ */
let dsel = null;          // null ou { kind: 'sale' | 'purchase', set: Set d'ids }
let docRowsVisible = [];  // ids des documents affichés (après filtres)

function docBulkBar(kind, rows) {
  const K = KIND[kind], set = dsel.set, n = set.size;
  const docs = [...set].map((id) => byId(db[K.coll], id)).filter(Boolean);
  const T = sum(docs, docTotal), P = sum(docs, (d) => docPaid(kind, d));
  const all = rows.length && rows.every((d) => set.has(d.id));
  const margin = kind === 'sale' ? `<span>Bénéfice<b class="${sum(docs, docMargin) < 0 ? 'neg' : ''}">${money(sum(docs, docMargin))}</b></span>` : '';
  return `<div class="bulk-bar">
    <b>${n} sélectionné${n > 1 ? 's' : ''}</b>
    <button type="button" class="btn sm" data-action="docSelAll">${all ? 'Aucun' : `Tout (${rows.length})`}</button>
    <span class="spacer"></span>
    <button type="button" class="btn sm danger" data-action="docBulkDelete" ${n ? '' : 'disabled'}>${icon('trash')}<span>Supprimer</span></button>
    <button type="button" class="icon-btn" data-action="docSelDone" title="Terminer" aria-label="Terminer">${icon('x')}</button>
    <div class="bulk-sums"><span>Total<b>${money(T)}</b></span><span>Payé<b>${money(P)}</b></span><span>Reste<b>${money(T - P)}</b></span>${margin}</div>
  </div>`;
}

function docBulkDelete() {
  const { kind } = dsel, K = KIND[kind], ids = new Set(dsel.set);
  const txs = db.transactions.filter((t) => t.docType === kind && ids.has(t.docId));
  const what = `${ids.size} ${(ids.size > 1 ? K.plural : K.label).toLowerCase()}`;
  if (!confirm(`Supprimer ${what}${txs.length ? ` et leurs ${txs.length} paiement(s)` : ''} ? Cette action est irréversible.${kind === 'purchase' ? '\n\nLe stock des produits sera diminué en conséquence.' : '\n\nLe stock des produits sera rétabli en conséquence.'}`)) return;
  db[K.coll] = db[K.coll].filter((d) => !ids.has(d.id));
  db.transactions = db.transactions.filter((t) => !(t.docType === kind && ids.has(t.docId)));
  dsel = null; commit();
  toast(`${what} supprimé${K.fem ? 'e' : ''}${ids.size > 1 ? 's' : ''}`);
}

Object.assign(ACTIONS, {
  docSelStart: (d) => { dsel = { kind: d.kind, set: new Set() }; render(); },
  docSelDone: () => { dsel = null; render(); },
  toggleDocSel: (d) => { dsel.set.has(d.id) ? dsel.set.delete(d.id) : dsel.set.add(d.id); refreshList(); },
  docSelAll: () => {
    const all = docRowsVisible.every((id) => dsel.set.has(id));
    docRowsVisible.forEach((id) => (all ? dsel.set.delete(id) : dsel.set.add(id)));
    refreshList();
  },
  docBulkDelete: () => dsel?.set.size && docBulkDelete(),
});
document.addEventListener('contextmenu', (e) => {
  const tr = e.target.closest('tr[data-did]');
  if (!tr || dsel || e.target.closest('button, a')) return;
  const kind = location.hash.startsWith('#/purchases') ? 'purchase' : 'sale';
  e.preventDefault();
  dsel = { kind, set: new Set([tr.dataset.did]) }; render();
});
window.addEventListener('hashchange', () => { if (dsel && !location.hash.startsWith(`#/${KIND[dsel.kind].route}`)) dsel = null; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dsel && !modal.open) { dsel = null; render(); } });

/* ------------------------ Collecte des bénéfices ------------------------ */
// Bénéfice encaissé : pour chaque paiement d'une vente, la part de marge correspondante
// (paiement × marge / total de la vente), regroupée par portefeuille d'encaissement.
// Un paiement déjà collecté porte profitOf = id de la collecte ; si les transferts de
// cette collecte sont supprimés, le paiement redevient disponible.
const profitGroups = () => new Set(db.transactions.filter((t) => t.profit?.group).map((t) => t.profit.group));
function realizedProfit(from, to) {
  const byWallet = {}, docs = new Set(), ids = [], done = profitGroups();
  let cashed = 0, profit = 0;
  for (const t of db.transactions) {
    if (t.docType !== 'sale' || (t.profitOf && done.has(t.profitOf))) continue;
    if ((from && t.date < from) || (to && t.date > to)) continue;
    const d = byId(db.sales, t.docId);
    if (!d) continue;
    // encaissement : part de marge ; remboursement d'un retour : la marge de l'article retourné est retirée
    const r = t.type === 'out' && t.retId ? d.returns?.find((x) => x.id === t.retId) : null;
    if (t.type === 'out' && !r) continue;
    // ratio calculé sur la vente avant retours : les retours sont corrigés par leurs remboursements
    const gTot = docSubtotal(d) - num(d.discount), gMargin = docMargin(d) + sum(d.returns || [], retMargin);
    const p = r ? -(num(t.amount) * retMargin(r)) / (retTotal(r) || 1) : gTot > 0 ? (num(t.amount) * gMargin) / gTot : 0;
    byWallet[t.walletId] = (byWallet[t.walletId] || 0) + p;
    cashed += t.type === 'in' ? num(t.amount) : -num(t.amount); profit += p; docs.add(d.id); ids.push(t.id);
  }
  return { byWallet, ids, docs: docs.size, cashed: round2(cashed), profit: round2(profit) };
}
const profitTxs = () => db.transactions.filter((t) => t.profit);
const lastProfit = () => profitTxs().sort(sortDesc)[0];
const firstSaleDate = () => db.sales.reduce((m, d) => (!m || (d.date && d.date < m) ? d.date : m), '') || today();

function profitForm() {
  const last = lastProfit();
  const defTarget = db.wallets.find((w) => /b[ée]n[ée]f/i.test(w.name))?.id || '__new';
  openModal({
    title: 'Collecter les bénéfices des ventes',
    submitLabel: 'Transférer',
    body: `<p class="hint">Calcule le bénéfice des produits vendus et <b>encaissés</b> sur la période (prix de vente − prix d'achat), puis le transfère depuis les portefeuilles où l'argent est entré vers le portefeuille de votre choix.</p>
      <div class="form-grid">
        ${field('Du', inp('from', firstSaleDate(), 'type="date" required'))}
        ${field('Au', inp('to', today(), 'type="date" required'))}
        ${field('Vers le portefeuille *', sel('target', [...walletOpts(), ['__new', '+ Nouveau portefeuille « Bénéfices »']], defTarget), 'full')}
      </div>
      <p class="hint">Les paiements déjà collectés ne sont jamais comptés deux fois.${last ? ` Dernière collecte : <b>${fmtDate(last.date)}</b>.` : ''}</p>
      <div id="profitBox"></div>
      ${field('Note', inp('note', ''), 'full')}`,
    onMount(form) {
      const box = $('#profitBox', form);
      const upd = () => {
        const { from, to, target } = form.elements;
        const r = realizedProfit(from.value, to.value);
        const src = Object.entries(r.byWallet).filter(([, v]) => round2(v) !== 0);
        box.innerHTML = `<div class="chips">
            <div class="chip">Ventes encaissées<b>${r.docs}</b></div>
            <div class="chip">Encaissé<b>${money(r.cashed)}</b></div>
            <div class="chip">Bénéfice<b class="${r.profit < 0 ? 'neg' : 'pos'}">${money(r.profit)}</b></div>
          </div>
          ${!src.length ? '<p class="hint">Aucun bénéfice encaissé sur cette période.</p>' : `<div class="profit-src">${src.map(([wid, v]) => {
            const w = byId(db.wallets, wid), same = wid === target.value, bal = w ? walletBalance(w) : 0;
            return `<div class="profit-row"><span>${esc(w?.name || '?')} <span class="muted small">(solde ${money(bal)})</span></span>
              ${same ? '<span class="muted small">déjà dans ce portefeuille</span>' : `<input type="number" step="any" min="0" name="amt_${wid}" value="${Math.max(0, round2(v))}" inputmode="decimal">`}</div>`;
          }).join('')}</div>`}`;
      };
      form.elements.from.addEventListener('change', upd);
      form.elements.to.addEventListener('change', upd);
      form.elements.target.addEventListener('change', upd);
      upd();
    },
    onSubmit(f) {
      if (!f.from || !f.to || f.from > f.to) { toast('Période invalide', 'bad'); return false; }
      const moves = Object.entries(f).filter(([k, v]) => k.startsWith('amt_') && num(v) > 0).map(([k, v]) => [k.slice(4), round2(num(v))]);
      if (!moves.length) { toast('Aucun montant à transférer', 'warn'); return false; }
      const short = moves.filter(([wid, a]) => walletBalance(byId(db.wallets, wid)) < a - EPS).map(([wid]) => byId(db.wallets, wid)?.name);
      if (short.length && !confirm(`Solde insuffisant dans : ${short.join(', ')}.\nTransférer quand même ?`)) return false;
      let target = f.target;
      if (target === '__new') { target = uid(); db.wallets.push({ id: target, name: 'Bénéfices', type: 'other', initial: 0 }); }
      const group = uid(), r = realizedProfit(f.from, f.to);
      const note = f.note || `Bénéfices des ventes du ${fmtDate(f.from)} au ${fmtDate(f.to)}`;
      for (const [wid, a] of moves) {
        if (wid === target) continue;
        addTx({ date: f.to > today() ? today() : f.to, type: 'transfer', walletId: wid, toWalletId: target, amount: a, category: 'Bénéfices', note, profit: { from: f.from, to: f.to, group } });
      }
      if (profitGroups().has(group)) r.ids.forEach((id) => { const t = byId(db.transactions, id); if (t) t.profitOf = group; });
      commit();
      toast(`${moneyTxt(sum(moves, ([, a]) => a))} transféré(s) vers « ${byId(db.wallets, target)?.name} »`);
    },
  });
}

// Bouton « Bénéfices » aussi dans la liste des ventes
{
  const base = ROUTES.sales;
  ROUTES.sales = (...a) => { const v = base(...a); v.actions = `<button class="btn" data-action="collectProfit" title="Collecter les bénéfices dans un portefeuille">${icon('coins')}<span class="lbl">Bénéfices</span></button>` + (v.actions || ''); return v; };
}

/* ------------------------ Raccourcis PC (souris / clavier) ------------------------ */
// Ctrl+clic (ou ⌘+clic) sur une ligne : démarre la sélection ; Maj+clic : sélectionne une plage
let selAnchor = null;
const selCtx = () => (psel ? { set: psel, rows: productRowsVisible } : dsel ? { set: dsel.set, rows: docRowsVisible } : null);
document.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-pid], tr[data-did]');
  if (!tr || e.target.closest('button, a, input')) return;
  const id = tr.dataset.pid || tr.dataset.did;
  const isDoc = !!tr.dataset.did;
  let ctx = selCtx();
  if (!ctx && (e.ctrlKey || e.metaKey || e.shiftKey)) {
    // démarre la sélection directement avec cette ligne
    e.preventDefault(); e.stopPropagation();
    if (isDoc) dsel = { kind: location.hash.startsWith('#/purchases') ? 'purchase' : 'sale', set: new Set([id]) };
    else psel = new Set([id]);
    selAnchor = id; render(); return;
  }
  if (!ctx) return;
  e.preventDefault(); e.stopPropagation();
  if (e.shiftKey && selAnchor && ctx.rows.includes(selAnchor)) {
    const a = ctx.rows.indexOf(selAnchor), b = ctx.rows.indexOf(id);
    ctx.rows.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => ctx.set.add(x));
    window.getSelection()?.removeAllRanges();
  } else {
    ctx.set.has(id) ? ctx.set.delete(id) : ctx.set.add(id);
    selAnchor = id;
  }
  refreshList();
}, true);
// Ctrl+A : tout sélectionner ; Suppr : supprimer la sélection
document.addEventListener('keydown', (e) => {
  const ctx = selCtx();
  if (!ctx || modal.open || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); ctx.rows.forEach((x) => ctx.set.add(x)); refreshList(); }
  else if (e.key === 'Delete' && ctx.set.size) { e.preventDefault(); psel ? bulkDelete() : docBulkDelete(); }
});

/* ------------------------ Mise à jour automatique ------------------------ */
// Vérifie s'il existe une nouvelle version quand l'application revient au premier plan,
// puis recharge la page dès que la nouvelle version est installée (si aucune saisie n'est en cours).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const hadController = !!navigator.serviceWorker.controller;
  const check = () => navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 30 * 60000);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    const apply = () => { if (reloading) return; reloading = true; location.reload(); };
    if (!modal.open && !psel && !dsel) apply();
    else toast('Nouvelle version de ReSale disponible : elle sera appliquée à la prochaine ouverture');
  });
}
