/* ReSale — retours clients et fournisseurs
   Un retour est enregistré dans le document d'origine (d.returns). Il :
   - remet en stock (retour client) ou sort du stock (retour fournisseur) les articles ;
   - diminue le total du document, donc le solde du client / fournisseur ;
   - peut donner lieu à un remboursement (transaction liée au document, avec retId). */

const RET = {
  sale: { label: 'Retour client', short: 'Retour client', prefix: 'RC', seq: 'retSale', refundType: 'out', refundLabel: 'Rembourser le client', refundCat: 'Retour client', stockWord: 'remis en stock' },
  purchase: { label: 'Retour fournisseur', short: 'Retour fournisseur', prefix: 'RF', seq: 'retPurchase', refundType: 'in', refundLabel: 'Remboursement reçu du fournisseur', refundCat: 'Retour fournisseur', stockWord: 'retirés du stock' },
};
function nextReturnNumber(kind) {
  const k = RET[kind].seq;
  db.seq[k] = (db.seq[k] || 0) + 1;
  return `${RET[kind].prefix}-${new Date().getFullYear()}-${String(db.seq[k]).padStart(4, '0')}`;
}
const returnedQty = (d, pid, exceptId) => sum((d.returns || []).filter((r) => r.id !== exceptId), (r) => sum(r.lines.filter((l) => l.productId === pid), (l) => num(l.qty)));
const retRefunds = (kind, d, r) => db.transactions.filter((t) => t.docType === kind && t.docId === d.id && t.retId === r.id);
const allReturns = () => ['sale', 'purchase'].flatMap((kind) => db[KIND[kind].coll].flatMap((d) => (d.returns || []).map((r) => ({ kind, d, r }))));

/* --------------------------- Formulaire de retour --------------------------- */
function returnForm(kind, docId) {
  const K = KIND[kind], R = RET[kind], d = byId(db[K.coll], docId);
  if (!d) return;
  const sm = stockMap();
  // Quantité encore retournable par ligne (un produit = une ligne dans un document)
  const rows = d.lines.map((l) => {
    const p = byId(db.products, l.productId), max = round2(num(l.qty) - returnedQty(d, l.productId));
    return { l, p, max };
  });
  if (!rows.some((x) => x.max > EPS)) return toast('Tous les articles de ce document ont déjà été retournés', 'warn');
  const paid = docPaid(kind, d), total = docTotal(d);
  openModal({
    title: `${R.label} — ${K.label.toLowerCase()} ${d.number}`, wide: true, submitLabel: 'Enregistrer le retour',
    body: `<p class="hint">${esc(docPartyName(kind, d))} · ${K.label} du ${fmtDate(d.date)} · Total actuel ${money(total)} · Réglé ${money(paid)}</p>
      <div class="form-grid">${field('Date du retour', inp('date', today(), 'type="date" required'))}</div>
      <h3>Articles retournés</h3>
      <div class="ret-lines">
        ${rows.map(({ l, p, max }, i) => `<div class="ret-line ${max <= EPS ? 'done' : ''}">
          <div class="ret-name"><b>${esc(p?.name || '(produit supprimé)')}</b>
            <span class="muted small">${K.label === 'Vente' ? 'Vendu' : 'Acheté'} : ${qty(l.qty)} ${esc(p?.unit || '')} à ${money(l.price)}${max < num(l.qty) - EPS ? ` · déjà retourné : ${qty(num(l.qty) - max)}` : ''}${kind === 'purchase' ? ` · en stock : ${qty(sm[l.productId] ?? 0)}` : ''}</span></div>
          ${max > EPS ? `<label class="mini"><span>Qté retournée (max ${qty(max)})</span>
            <div class="input-row"><input class="r-qty" data-i="${i}" type="number" step="any" min="0" max="${max}" inputmode="decimal" value="" placeholder="0"><button type="button" class="btn sm r-all" data-i="${i}" data-max="${max}">Tout</button></div></label>
            <label class="mini"><span>Prix unitaire</span><input class="r-price" data-i="${i}" type="number" step="any" min="0" inputmode="decimal" value="${num(l.price)}"></label>`
            : '<span class="badge info">Entièrement retourné</span>'}
        </div>`).join('')}
      </div>
      <button type="button" class="btn sm" id="retAll">${icon('undo')} Tout retourner</button>
      <div class="total-box" style="margin-top:12px"><span>Montant du retour</span><strong id="retTotal">${money(0)}</strong></div>
      <fieldset><legend>${R.refundLabel}</legend>
        <p class="hint" id="refundHint"></p>
        <div class="form-grid">
          ${field('Montant remboursé', `<div class="input-row">${numInp('refund', '', 'min="0" placeholder="0"')}<button type="button" class="btn sm" id="refundSuggest">Suggéré</button></div>`)}
          ${field('Portefeuille', sel('wallet', walletOpts(), db.wallets[0]?.id))}
        </div>
        <p class="hint">Laissez 0 pour garder le montant en avoir : il est déduit du solde ${kind === 'sale' ? 'du client' : 'dû au fournisseur'}.</p>
      </fieldset>
      ${field('Motif / note', inp('note', '', 'placeholder="ex. article défectueux, erreur de commande…"'), 'full')}`,
    onMount(form) {
      const calc = () => {
        let t = 0;
        $$('.r-qty', form).forEach((q) => { const i = q.dataset.i; t += num(q.value) * num($(`.r-price[data-i="${i}"]`, form).value); });
        t = round2(t);
        $('#retTotal', form).textContent = moneyTxt(t);
        // Ce qui a été payé au-delà du nouveau total peut être remboursé
        const sugg = Math.max(0, round2(paid - Math.max(0, total - t)));
        form._sugg = Math.min(sugg, t);
        $('#refundHint', form).innerHTML = t > 0
          ? `Nouveau total du document : <b>${money(Math.max(0, total - t))}</b> · déjà réglé : <b>${money(paid)}</b>${form._sugg > 0 ? ` → à rembourser : <b>${money(form._sugg)}</b>` : ' → rien à rembourser (le reste à payer diminue).'}`
          : 'Indiquez les quantités retournées.';
        return t;
      };
      form.addEventListener('input', (e) => { if (e.target.matches('.r-qty, .r-price')) { calc(); if (!form.elements.refund.dataset.touched) form.elements.refund.value = form._sugg || ''; } });
      form.elements.refund.addEventListener('input', () => (form.elements.refund.dataset.touched = '1'));
      form.addEventListener('click', (e) => {
        const b = e.target.closest('.r-all'); if (!b) return;
        $(`.r-qty[data-i="${b.dataset.i}"]`, form).value = b.dataset.max;
        form.dispatchEvent(new Event('input')); $(`.r-qty[data-i="${b.dataset.i}"]`, form).dispatchEvent(new Event('input', { bubbles: true }));
      });
      $('#retAll', form).onclick = () => { $$('.r-all', form).forEach((b) => ($(`.r-qty[data-i="${b.dataset.i}"]`, form).value = b.dataset.max)); $('.r-qty', form)?.dispatchEvent(new Event('input', { bubbles: true })); };
      $('#refundSuggest', form).onclick = () => { calc(); form.elements.refund.value = form._sugg || ''; };
      calc();
    },
    onSubmit(f, form) {
      const lines = [];
      for (const q of $$('.r-qty', form)) {
        const { l, p, max } = rows[q.dataset.i], n = num(q.value);
        if (n <= 0) continue;
        if (n > max + EPS) { toast(`${p?.name} : au maximum ${qty(max)} peut être retourné`, 'bad'); return false; }
        lines.push({ productId: l.productId, qty: round2(n), price: num($(`.r-price[data-i="${q.dataset.i}"]`, form).value), ...(kind === 'sale' ? { cost: num(l.cost) } : {}) });
      }
      if (!lines.length) { toast('Indiquez la quantité retournée d\'au moins un article', 'bad'); return false; }
      if (kind === 'purchase') {
        const short = lines.filter((l) => l.qty > (sm[l.productId] ?? 0) + EPS).map((l) => `• ${byId(db.products, l.productId)?.name} (en stock : ${qty(sm[l.productId] ?? 0)})`);
        if (short.length && !confirm(`Stock insuffisant pour ce retour :\n${short.join('\n')}\n\nEnregistrer quand même ?`)) return false;
      }
      if (periodLocked(f.date || today())) return false;
      const r = { id: uid(), number: nextReturnNumber(kind), createdAt: Date.now(), date: f.date || today(), lines, note: f.note };
      const refund = round2(num(f.refund));
      if (refund > retTotal(r) + EPS) { toast('Le remboursement dépasse le montant du retour', 'bad'); return false; }
      if (refund > 0 && !f.wallet) { toast('Choisissez un portefeuille', 'bad'); return false; }
      (d.returns ||= []).push(r);
      if (refund > 0) addTx({ date: r.date, type: R.refundType, walletId: f.wallet, amount: refund, category: R.refundCat, partyType: d.partyId ? K.party : '', partyId: d.partyId, docType: kind, docId: d.id, retId: r.id, note: '' });
      commit();
      toast(`${R.label} ${r.number} enregistré : ${lines.length} article(s) ${R.stockWord}${refund > 0 ? `, ${moneyTxt(refund)} remboursé(s)` : ''}`);
    },
  });
}

/* --------------------- Section « Retours » dans la fiche --------------------- */
function docReturnsHtml(kind, d) {
  const list = d.returns || [];
  if (!list.length) return '';
  return `<h3 style="margin-top:16px">Retours</h3><div class="list">${list.map((r) => {
    const refunded = sum(retRefunds(kind, d, r), (t) => num(t.amount));
    return `<div class="list-item"><span class="grow"><b>${esc(r.number)}</b> · ${fmtDate(r.date)}
      <span class="muted small">— ${r.lines.map((l) => `${esc(byId(db.products, l.productId)?.name || '?')} × ${qty(l.qty)}`).join(', ')}${refunded ? ` · remboursé ${money(refunded)}` : ' · en avoir'}${r.note ? ` · ${esc(r.note)}` : ''}</span></span>
      <span class="num neg">−${money(retTotal(r))}</span>${btnI('deleteReturn', 'trash', 'Supprimer le retour', `data-kind="${kind}" data-doc="${d.id}" data-id="${r.id}" data-reopen="1"`, 'danger')}</div>`;
  }).join('')}</div>`;
}

function deleteReturn(kind, docId, id, reopen) {
  const d = byId(db[KIND[kind].coll], docId), r = d?.returns?.find((x) => x.id === id);
  if (!r) return;
  const refunds = retRefunds(kind, d, r);
  if (!confirm(`Supprimer le retour ${r.number}${refunds.length ? ` et son remboursement (${moneyTxt(sum(refunds, (t) => num(t.amount)))})` : ''} ?\n\nLes articles ${kind === 'sale' ? 'ressortiront du stock' : 'reviendront en stock'}. Cette action est irréversible.`)) return;
  d.returns = d.returns.filter((x) => x.id !== id);
  db.transactions = db.transactions.filter((t) => !(t.docType === kind && t.docId === d.id && t.retId === id));
  commit(); toast('Retour supprimé');
  if (reopen) docView(kind, d.id);
}

/* ------------------------------ Page « Retours » ------------------------------ */
function viewReturns() {
  ui.rq ??= ''; ui.rk ??= '';
  const html = `
    <div class="quick quick-2">
      <button class="btn" data-action="pickReturnDoc" data-kind="sale">${icon('undo')} Retour client</button>
      <button class="btn" data-action="pickReturnDoc" data-kind="purchase">${icon('undo')} Retour fournisseur</button>
    </div>
    <div class="toolbar">
      <input class="search" type="search" placeholder="N°, client, fournisseur, produit…" data-filter="rq" value="${esc(ui.rq)}">
      <select data-filter="rk">${opts([['', 'Tous les retours'], ['sale', 'Retours clients'], ['purchase', 'Retours fournisseurs']], ui.rk)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.rq);
    const rows = allReturns().filter(({ kind, d, r }) => (!ui.rk || kind === ui.rk)
      && (!q || norm(`${r.number} ${d.number} ${docPartyName(kind, d)} ${r.note} ${r.lines.map((l) => byId(db.products, l.productId)?.name).join(' ')}`).includes(q)))
      .sort((a, b) => (b.r.date || '').localeCompare(a.r.date || '') || (b.r.createdAt || 0) - (a.r.createdAt || 0));
    if (!allReturns().length) return empty('undo', 'Aucun retour enregistré. Ouvrez une vente ou un achat puis « Retour », ou utilisez les boutons ci-dessus.');
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    const tot = (k) => sum(rows.filter((x) => x.kind === k), (x) => retTotal(x.r));
    const chips = `<div class="chips"><div class="chip">Retours clients<b>${money(tot('sale'))}</b></div><div class="chip">Retours fournisseurs<b>${money(tot('purchase'))}</b></div><div class="chip">Retours<b>${rows.length}</b></div></div>`;
    return chips + table(['N° / date', 'Type', 'Tiers', 'Document', 'Articles', 'Montant#', 'Remboursé#', ''], rows.map(({ kind, d, r }) => {
      const refunded = sum(retRefunds(kind, d, r), (t) => num(t.amount));
      return `<tr class="clickable" data-action="viewDoc" data-kind="${kind}" data-id="${d.id}">
        ${td('', `${esc(r.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(r.date)}</span>`, 'td-main')}
        ${td('Type', `<span class="badge ${kind === 'sale' ? 'ok' : 'warn'}">${RET[kind].short}</span>`)}
        ${td(PARTY[KIND[kind].party].label, esc(docPartyName(kind, d)))}
        ${td('Document', `${KIND[kind].label} ${esc(d.number)}`)}
        ${td('Articles', esc(r.lines.map((l) => `${byId(db.products, l.productId)?.name || '?'} × ${qty(l.qty)}`).join(', ')))}
        ${td('Montant', money(retTotal(r)), 'num')}
        ${td('Remboursé', refunded ? money(refunded) : '<span class="muted small">avoir</span>', 'num')}
        ${td('', btnI('deleteReturn', 'trash', 'Supprimer', `data-kind="${kind}" data-doc="${d.id}" data-id="${r.id}"`, 'danger'), 'td-actions')}</tr>`;
    }));
  };
  return { title: 'Retours', html, list };
}

// Choix du document d'origine (vente ou achat) avant le formulaire de retour
function pickReturnDoc(kind) {
  const K = KIND[kind], P = PARTY[K.party];
  if (!db[K.coll].length) return toast(`Aucun${K.fem ? 'e' : ''} ${K.label.toLowerCase()} enregistré${K.fem ? 'e' : ''}`, 'warn');
  registerCombo('retDoc', {
    items: () => [...db[K.coll]].sort(sortDesc).map((d) => ({
      value: d.id, label: `${d.number} — ${docPartyName(kind, d)}`, keys: d.lines.map((l) => byId(db.products, l.productId)?.name).join(' '),
      sub: `${fmtDate(d.date)} · ${moneyTxt(docTotal(d))} · ${d.lines.map((l) => byId(db.products, l.productId)?.name).filter(Boolean).slice(0, 3).join(', ')}${d.lines.length > 3 ? '…' : ''}`,
    })),
  });
  openModal({
    title: RET[kind].label, submitLabel: 'Continuer',
    body: `${field(`${K.label} d'origine`, combo({ name: 'doc', src: 'retDoc', value: '', placeholder: `Rechercher par n°, ${P.label.toLowerCase()} ou produit…` }), 'full')}
      <p class="hint">Choisissez ${K.fem ? 'la' : "l'"} ${K.label.toLowerCase()} concerné${K.fem ? 'e' : ''} : les articles et les prix seront repris.</p>`,
    onSubmit(f) {
      if (!f.doc) { toast(`Choisissez ${K.fem ? 'une' : 'un'} ${K.label.toLowerCase()}`, 'bad'); return false; }
      returnForm(kind, f.doc); // remplace le contenu de la fenêtre
      return false;
    },
  });
}

Object.assign(ACTIONS, {
  newReturn: (d) => returnForm(d.kind, d.id),
  pickReturnDoc: (d) => pickReturnDoc(d.kind),
  deleteReturn: (d) => deleteReturn(d.kind, d.doc, d.id, d.reopen),
});
