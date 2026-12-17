'use strict';
/* =====================================================================
   ReSale — espace « Devis / Prix ».
   - Liste de prix : articles avec prix d'achat, prix public et prix pro (revendeurs),
     historique des changements de prix, hausse / baisse groupée, impression du tarif.
   - Devis clients (clients de ReSale) : lignes tirées de la liste de prix ou libres,
     tarif public ou pro, remise par ligne et globale, TVA, validité, statut,
     impression, duplication et conversion en vente ReSale.
   - Import / export Excel.
   Clé de l'espace : « quote ».
   ===================================================================== */

ICONS.tag = 'M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8zM7.5 7.5h.01';
ICONS.quote = 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M8 13h8M8 17h5';

const QT_TIERS = [['public', 'Prix public'], ['pro', 'Prix pro']];
const QT_STATUS = { draft: ['Brouillon', ''], sent: ['Envoyé', 'info'], accepted: ['Accepté', 'ok'], refused: ['Refusé', 'bad'], expired: ['Expiré', 'warn'] };
const qtSet = () => ({ validity: 30, tax: 0, terms: '', ...(db.settings.qt || {}) });
const qtItemName = (it) => (it ? it.name : '(article supprimé)');
const qtPrice = (it, tier) => num(tier === 'pro' && num(it?.proPrice) ? it.proPrice : it?.price);
const qtMargin = (price, cost) => (num(price) && num(cost) ? Math.round(((num(price) - num(cost)) / num(price)) * 100) : null);
const qtCats = () => [...new Set(db.qtItems.map((x) => x.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
const qtClientName = (id) => byId(db.clients, id)?.name || 'Client comptoir';

// Montants d'un devis
const qtLineTotal = (l) => round2(num(l.qty) * num(l.price) * (1 - num(l.disc) / 100));
const qtSub = (q) => round2(sum(q.lines, qtLineTotal));
const qtHT = (q) => Math.max(0, round2(qtSub(q) - num(q.discount)));
const qtTax = (q) => round2(qtHT(q) * num(q.tax) / 100);
const qtTotal = (q) => round2(qtHT(q) + qtTax(q));
const qtStatusKey = (q) => ((q.status === 'draft' || q.status === 'sent') && q.validUntil && q.validUntil < today() ? 'expired' : q.status || 'draft');
const qtBadge = (q) => { const [l, c] = QT_STATUS[qtStatusKey(q)]; return `<span class="badge ${c}">${l}</span>`; };
function qtNextNumber() {
  db.seq.quote = (db.seq.quote || 0) + 1;
  return `D-${new Date().getFullYear()}-${String(db.seq.quote).padStart(4, '0')}`;
}
const addDays = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
// Garde l'ancien prix dans l'historique quand il change
function qtSetPrices(it, { cost = it.cost, price = it.price, proPrice = it.proPrice }) {
  const n = { cost: round2(num(cost)), price: round2(num(price)), proPrice: round2(num(proPrice)) };
  if (it.id && (n.cost !== num(it.cost) || n.price !== num(it.price) || n.proPrice !== num(it.proPrice))) {
    (it.history ||= []).push({ date: today(), cost: num(it.cost), price: num(it.price), proPrice: num(it.proPrice) });
    it.updatedAt = today();
  }
  Object.assign(it, n);
}

/* ------------------------------ Tableau de bord ------------------------------ */
function viewQuote() {
  ui.qtl ??= '';
  const m = today().slice(0, 7), open = db.quotes.filter((q) => ['draft', 'sent'].includes(qtStatusKey(q)));
  const monthQ = db.quotes.filter((q) => (q.date || '').startsWith(m)), acc = monthQ.filter((q) => q.status === 'accepted');
  const decided = db.quotes.filter((q) => q.status === 'accepted' || q.status === 'refused');
  const rate = decided.length ? Math.round((decided.filter((q) => q.status === 'accepted').length / decided.length) * 100) : null;
  const kpi = (label, value, sub = '', cls = '') => `<div class="card kpi ${cls}"><div class="label">${label}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const html = `
    <div class="quick">
      <button class="btn primary" data-action="qtNew">${icon('plus')} Nouveau devis</button>
      <button class="btn" data-action="qtItem">${icon('tag')} Nouvel article</button>
      <button class="btn" data-action="qtPrintPrices">${icon('print')} Imprimer le tarif</button>
    </div>
    ${!db.qtItems.length ? `<div class="card section"><h3>Pour commencer</h3><p class="muted">Ajoutez vos articles et leurs prix (public et pro), importez-les depuis Excel, ou reprenez les produits de ReSale. Vous pourrez ensuite faire des devis en quelques clics.</p><div class="actions-row"><button class="btn primary" data-action="qtItem">${icon('plus')} Nouvel article</button><button class="btn" data-action="qtImport">${icon('upload')} Importer</button>${db.products.length ? `<button class="btn" data-action="qtFromProducts">${icon('box')} Reprendre les produits ReSale</button>` : ''}</div></div>` : ''}
    <div class="grid kpis">
      ${kpi('Devis en cours', String(open.length), money(sum(open, qtTotal)), 'accent')}
      ${kpi('Acceptés ce mois', money(sum(acc, qtTotal)), `${acc.length} / ${monthQ.length} devis du mois`)}
      ${kpi("Taux d'acceptation", rate == null ? '—' : `${rate} %`, `${decided.length} devis acceptés ou refusés`)}
      ${kpi('Articles', String(db.qtItems.length), `${qtCats().length} catégorie(s)`)}
    </div>
    <div class="card section">
      <div class="section-head"><h3>Trouver un prix</h3><a href="#/quote-prices" class="small">Liste de prix →</a></div>
      <input class="search" type="search" placeholder="Nom, référence ou catégorie de l'article…" data-filter="qtl" value="${esc(ui.qtl)}" style="width:100%">
      <div id="list"></div>
    </div>`;
  const list = () => {
    const q = norm(ui.qtl);
    if (!q) {
      const rec = [...db.quotes].sort(sortDesc).slice(0, 8);
      return `<h3 style="margin-top:16px">Derniers devis</h3>${rec.length ? `<div class="list">${rec.map((x) => `<div class="list-item" data-action="qtView" data-id="${x.id}" style="cursor:pointer"><span class="grow"><b>${esc(x.number)}</b> · ${esc(qtClientName(x.clientId))}<br><span class="muted small">${fmtDate(x.date)} · ${x.lines.length} ligne(s)</span></span>${qtBadge(x)}<span class="num">${money(qtTotal(x))}</span></div>`).join('')}</div>` : '<p class="muted small">Aucun devis pour le moment.</p>'}`;
    }
    const rows = db.qtItems.filter((it) => norm(`${it.name} ${it.ref} ${it.category}`).includes(q)).sort(byName).slice(0, 15);
    if (!rows.length) return `<p class="muted small" style="margin-top:12px">Aucun article ne correspond.</p>`;
    return `<div class="list" style="margin-top:12px">${rows.map((it) => `<div class="list-item" data-action="qtItemView" data-id="${it.id}" style="cursor:pointer"><span class="grow"><b>${esc(it.name)}</b>${it.ref ? ` <span class="muted small">${esc(it.ref)}</span>` : ''}<br><span class="muted small">${esc(it.category || '')}${it.unit ? ` · par ${esc(it.unit)}` : ''}</span></span>
      <span class="num">${money(it.price)}<br><span class="small muted">public</span></span><span class="num">${num(it.proPrice) ? money(it.proPrice) : '—'}<br><span class="small muted">pro</span></span></div>`).join('')}</div>`;
  };
  return { title: 'Devis / Prix', html, list };
}

/* -------------------------------- Liste de prix -------------------------------- */
function viewQuotePrices() {
  ui.qpq ??= ''; ui.qpc ??= '';
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher un article, une référence…" data-filter="qpq" value="${esc(ui.qpq)}">
      <select data-filter="qpc">${opts([['', 'Toutes catégories'], ...qtCats().map((c) => [c, c])], ui.qpc)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    if (!db.qtItems.length) return empty('tag', 'Aucun article dans la liste de prix.', `<button class="btn primary" data-action="qtItem">${icon('plus')} Nouvel article</button>${db.products.length ? ` <button class="btn" data-action="qtFromProducts">${icon('box')} Reprendre les produits ReSale</button>` : ''}`);
    const q = norm(ui.qpq);
    const rows = db.qtItems.filter((it) => (!ui.qpc || it.category === ui.qpc) && (!q || norm(`${it.name} ${it.ref} ${it.category}`).includes(q)))
      .sort((a, b) => (a.category || '').localeCompare(b.category || '', 'fr') || byName(a, b));
    if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
    return `<div class="chips"><div class="chip">Articles<b>${rows.length}</b></div><button class="btn" data-action="qtBulk" data-cat="${esc(ui.qpc)}">${icon('coins')} Changer les prix</button></div>`
      + table(['Article', 'Réf.', 'Catégorie', "Prix d'achat#", 'Prix public#', 'Prix pro#', 'Marge#', ''], rows.map((it) => {
        const mg = qtMargin(it.price, it.cost);
        return `<tr class="clickable" data-action="qtItemView" data-id="${it.id}">
        ${td('', `${esc(it.name)}${it.unit ? ` <span class="muted small" style="font-weight:400">/ ${esc(it.unit)}</span>` : ''}`, 'td-main')}
        ${td('Réf.', esc(it.ref || '—'))}${td('Catégorie', esc(it.category || '—'))}
        ${td("Prix d'achat", num(it.cost) ? money(it.cost) : '—', 'num')}${td('Prix public', `<b>${money(it.price)}</b>`, 'num')}${td('Prix pro', num(it.proPrice) ? money(it.proPrice) : '—', 'num')}
        ${td('Marge', mg == null ? '—' : `${mg} %`, 'num')}
        ${td('', btnI('qtItem', 'edit', 'Modifier', `data-id="${it.id}"`), 'td-actions')}</tr>`;
      }));
  };
  return { title: 'Liste de prix', html, list, actions: `<button class="btn" data-action="qtPrintPrices" title="Imprimer le tarif">${icon('print')}<span class="lbl">Tarif</span></button><button class="btn primary" data-action="qtItem">${icon('plus')}<span class="lbl">Article</span></button>` };
}

function qtItemForm(id) {
  const it = id ? byId(db.qtItems, id) : null;
  const d = it || { name: '', ref: '', category: '', unit: '', cost: '', price: '', proPrice: '', note: '' };
  openModal({
    title: it ? `Modifier « ${it.name} »` : 'Nouvel article',
    body: `<div class="form-grid">
      ${field('Désignation *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
      ${field('Référence', inp('ref', d.ref, 'autocomplete="off"'))}
      ${field('Catégorie', inp('category', d.category, 'list="qtCatL" autocomplete="off"') + datalist('qtCatL', qtCats()))}
      ${field('Unité', inp('unit', d.unit, 'list="qtUnitL" placeholder="pièce, m², heure…"') + datalist('qtUnitL', ['pièce', 'm', 'm²', 'm³', 'kg', 'L', 'heure', 'jour', 'forfait', ...db.qtItems.map((x) => x.unit)]))}
      ${field("Prix d'achat", numInp('cost', d.cost, 'min="0" placeholder="facultatif"'))}
      ${field('Prix public *', numInp('price', d.price, 'min="0" required'))}
      ${field('Prix pro (revendeurs)', numInp('proPrice', d.proPrice, 'min="0" placeholder="facultatif"'))}
      ${field('Note', inp('note', d.note || ''), 'full')}
    </div><p class="hint qt-mg"></p>`,
    footExtra: it ? `<button type="button" class="btn danger" data-action="qtDeleteItem" data-id="${it.id}">${icon('trash')} Supprimer</button>` : '',
    onMount(form) {
      const E = form.elements;
      const upd = () => { const a = qtMargin(E.price.value, E.cost.value), b = qtMargin(E.proPrice.value, E.cost.value); $('.qt-mg', form).textContent = a == null ? '' : `Marge : ${a} % au prix public${b == null ? '' : `, ${b} % au prix pro`}.`; };
      for (const n of ['cost', 'price', 'proPrice']) E[n].addEventListener('input', upd);
      upd();
    },
    onSubmit(f) {
      const name = f.name.trim();
      if (!name) { toast('Désignation obligatoire', 'bad'); return false; }
      if (f.ref.trim() && db.qtItems.some((x) => x.id !== id && x.ref && norm(x.ref) === norm(f.ref))) { toast('Cette référence existe déjà', 'bad'); return false; }
      if (!it && db.qtItems.some((x) => norm(x.name) === norm(name)) && !confirm('Un article porte déjà ce nom. Le créer quand même ?')) return false;
      const rec = { name, ref: f.ref.trim(), category: f.category.trim(), unit: f.unit.trim(), note: f.note.trim() };
      if (it) { Object.assign(it, rec); qtSetPrices(it, f); }
      else { const x = { id: '', createdAt: Date.now(), updatedAt: today(), history: [], ...rec }; qtSetPrices(x, f); x.id = uid(); db.qtItems.push(x); }
      commit(); toast(it ? 'Article modifié' : 'Article ajouté');
    },
  });
}

// Fiche d'un article : prix, historique et derniers devis
function qtItemView(id) {
  const it = byId(db.qtItems, id); if (!it) return;
  const hist = [...(it.history || [])].reverse();
  const used = db.quotes.filter((q) => q.lines.some((l) => l.itemId === it.id)).sort(sortDesc).slice(0, 8);
  const mg = qtMargin(it.price, it.cost), mgp = qtMargin(it.proPrice, it.cost);
  openModal({
    title: it.name, wide: true, readOnly: true,
    body: `<div class="doc-head">
        <div><span>Prix public</span><b>${money(it.price)}</b>${it.unit ? ` / ${esc(it.unit)}` : ''}</div>
        <div><span>Prix pro</span><b>${num(it.proPrice) ? money(it.proPrice) : '—'}</b></div>
        <div><span>Prix d'achat</span>${num(it.cost) ? money(it.cost) : '—'}</div>
        <div><span>Marge</span>${mg == null ? '—' : `${mg} % public${mgp == null ? '' : ` · ${mgp} % pro`}`}</div>
        <div><span>Référence</span>${esc(it.ref || '—')}</div>
        <div><span>Catégorie</span>${esc(it.category || '—')}</div>
      </div>
      ${it.note ? `<p class="small">${esc(it.note)}</p>` : ''}
      <h3>Historique des prix</h3>
      ${hist.length ? `<table class="mini-tbl"><thead><tr><th>Jusqu'au</th><th class="num">Achat</th><th class="num">Public</th><th class="num">Pro</th></tr></thead><tbody>${hist.map((h) => `<tr><td>${fmtDate(h.date)}</td><td class="num">${num(h.cost) ? money(h.cost) : '—'}</td><td class="num">${money(h.price)}</td><td class="num">${num(h.proPrice) ? money(h.proPrice) : '—'}</td></tr>`).join('')}</tbody></table>` : `<p class="muted small">Aucun changement de prix${it.updatedAt ? ` depuis le ${fmtDate(it.updatedAt)}` : ''}.</p>`}
      <h3>Derniers devis</h3>
      ${used.length ? `<table class="mini-tbl"><thead><tr><th>Devis</th><th>Client</th><th>Statut</th><th class="num">Prix proposé</th></tr></thead><tbody>${used.map((q) => { const l = q.lines.find((x) => x.itemId === it.id); return `<tr><td><a href="#" data-action="qtView" data-id="${q.id}">${esc(q.number)}</a> <span class="muted small">${fmtDate(q.date)}</span></td><td>${esc(qtClientName(q.clientId))}</td><td>${qtBadge(q)}</td><td class="num">${money(l.price)}${num(l.disc) ? ` <span class="muted small">−${num(l.disc)} %</span>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted small">Cet article n\'apparaît dans aucun devis.</p>'}`,
    footExtra: `<button type="button" class="btn" data-action="qtItem" data-id="${it.id}">${icon('edit')} Modifier</button><button type="button" class="btn primary" data-action="qtNew" data-item="${it.id}">${icon('quote')} Devis avec cet article</button>`,
  });
}

// Hausse / baisse des prix en pourcentage
function qtBulkForm(cat = '') {
  openModal({
    title: 'Changer les prix', submitLabel: 'Appliquer',
    body: `<div class="form-grid">
      ${field('Articles', sel('cat', [['', `Tous les articles (${db.qtItems.length})`], ...qtCats().map((c) => [c, `${c} (${db.qtItems.filter((x) => x.category === c).length})`])], cat), 'full')}
      ${field('Prix concernés', sel('which', [['both', 'Public et pro'], ['price', 'Public seulement'], ['proPrice', 'Pro seulement'], ['cost', "Prix d'achat seulement"]], 'both'))}
      ${field('Variation (%)', numInp('pct', '', 'required placeholder="ex. 5 ou -10"'))}
      ${field('Arrondir à', sel('round', [['0', 'Pas d\'arrondi'], ['1', "l'unité"], ['10', 'la dizaine'], ['100', 'la centaine'], ['1000', 'au millier']], '0'))}
    </div><p class="hint">Les anciens prix restent visibles dans l'historique de chaque article.</p>`,
    onSubmit(f) {
      const pct = num(f.pct), r = num(f.round);
      if (!pct) { toast('Indiquez un pourcentage', 'bad'); return false; }
      const items = db.qtItems.filter((x) => !f.cat || x.category === f.cat);
      const keys = f.which === 'both' ? ['price', 'proPrice'] : [f.which];
      if (!confirm(`${pct > 0 ? 'Augmenter' : 'Baisser'} de ${Math.abs(pct)} % les prix de ${items.length} article(s) ?`)) return false;
      for (const it of items) {
        const n = {};
        for (const k of keys) if (num(it[k])) { let v = num(it[k]) * (1 + pct / 100); v = r ? Math.round(v / r) * r : round2(v); n[k] = Math.max(0, v); }
        qtSetPrices(it, n);
      }
      commit(); toast(`Prix modifiés pour ${items.length} article(s)`);
    },
  });
}

// Reprend les produits de ReSale dans la liste de prix (liés pour convertir un devis en vente)
function qtFromProducts() {
  let added = 0, linked = 0;
  for (const p of db.products) {
    const it = db.qtItems.find((x) => x.productId === p.id) || db.qtItems.find((x) => !x.productId && ((p.ref && x.ref && norm(x.ref) === norm(p.ref)) || norm(x.name) === norm(p.name)));
    if (it) { if (!it.productId) { it.productId = p.id; linked++; } continue; }
    db.qtItems.push({ id: uid(), createdAt: Date.now(), updatedAt: today(), history: [], productId: p.id, name: p.name, ref: p.ref || '', category: p.category || '', unit: p.unit || '', cost: round2(num(p.buyPrice)), price: round2(num(p.sellPrice)), proPrice: 0, note: '' });
    added++;
  }
  commit(); toast(`${added} article(s) ajouté(s)${linked ? `, ${linked} relié(s) à un produit` : ''}`);
}

// Tarif imprimable
function qtPrintPricesForm() {
  if (!db.qtItems.length) return toast('La liste de prix est vide', 'warn');
  openModal({
    title: 'Imprimer le tarif', submitLabel: 'Imprimer',
    body: `<div class="form-grid">
      ${field('Articles', sel('cat', [['', 'Tous les articles'], ...qtCats().map((c) => [c, c])], ui.qpc || ''), 'full')}
      ${field('Prix affichés', sel('cols', [['public', 'Prix public'], ['pro', 'Prix pro'], ['both', 'Public et pro']], 'public'))}
      ${field('Titre', inp('title', 'Liste de prix'))}
    </div>`,
    onSubmit(f) {
      const S = db.settings, items = db.qtItems.filter((x) => !f.cat || x.category === f.cat).sort((a, b) => (a.category || '').localeCompare(b.category || '', 'fr') || byName(a, b));
      const pub = f.cols !== 'pro', pro = f.cols !== 'public';
      const cats = [...new Set(items.map((x) => x.category || ''))];
      $('#print').innerHTML = `
        <div class="p-head"><div><h1>${esc(S.company)}</h1>${[S.address, S.phone, S.email].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
          <div style="text-align:right"><h1>${esc(f.title || 'Liste de prix')}</h1><div>${f.cat ? esc(f.cat) : ''}</div><div>Au ${fmtDate(today())}</div></div></div>
        <table><thead><tr><th>Réf.</th><th>Désignation</th><th>Unité</th>${pub ? '<th class="num">Prix public</th>' : ''}${pro ? '<th class="num">Prix pro</th>' : ''}</tr></thead><tbody>
        ${cats.map((c) => `${cats.length > 1 ? `<tr><td colspan="${3 + pub + pro}"><b>${esc(c || 'Sans catégorie')}</b></td></tr>` : ''}${items.filter((x) => (x.category || '') === c).map((x) => `<tr><td>${esc(x.ref || '')}</td><td>${esc(x.name)}</td><td>${esc(x.unit || '')}</td>${pub ? `<td class="num">${money(x.price)}</td>` : ''}${pro ? `<td class="num">${money(qtPrice(x, 'pro'))}</td>` : ''}</tr>`).join('')}`).join('')}
        </tbody></table>`;
      closeModal(); setTimeout(() => window.print(), 60);
      return false;
    },
  });
}

/* ------------------------------------ Devis ------------------------------------ */
function viewQuoteList() {
  ui.qqq ??= ''; ui.qqs ??= '';
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="N°, client, article…" data-filter="qqq" value="${esc(ui.qqq)}">
      <select data-filter="qqs">${opts([['', 'Tous les statuts'], ['open', 'En cours (brouillon, envoyé)'], ...Object.entries(QT_STATUS).map(([k, [l]]) => [k, l])], ui.qqs)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    if (!db.quotes.length) return empty('quote', 'Aucun devis pour le moment.', `<button class="btn primary" data-action="qtNew">${icon('plus')} Nouveau devis</button>`);
    const q = norm(ui.qqq);
    const rows = db.quotes.filter((x) => {
      const k = qtStatusKey(x);
      if (ui.qqs === 'open' ? !['draft', 'sent'].includes(k) : ui.qqs && k !== ui.qqs) return false;
      return !q || norm(`${x.number} ${qtClientName(x.clientId)} ${x.lines.map((l) => l.label).join(' ')} ${x.note || ''}`).includes(q);
    }).sort(sortDesc);
    if (!rows.length) return empty('eye', 'Aucun devis pour ces filtres.');
    return `<div class="chips"><div class="chip">Devis<b>${rows.length}</b></div><div class="chip">Total<b>${money(sum(rows, qtTotal))}</b></div></div>`
      + table(['N°', 'Date', 'Client', "Valable jusqu'au", 'Statut', 'Total#', ''], rows.map((x) => `<tr class="clickable" data-action="qtView" data-id="${x.id}">
        ${td('', `<b>${esc(x.number)}</b>`, 'td-main')}${td('Date', fmtDate(x.date))}${td('Client', esc(qtClientName(x.clientId)))}${td("Valable jusqu'au", x.validUntil ? fmtDate(x.validUntil) : '—')}
        ${td('Statut', qtBadge(x))}${td('Total', money(qtTotal(x)), 'num')}
        ${td('', btnI('qtPrint', 'print', 'Imprimer', `data-id="${x.id}"`) + btnI('qtEdit', 'edit', 'Modifier', `data-id="${x.id}"`), 'td-actions')}</tr>`),
      `<tfoot><tr>${td('', `${rows.length} devis`, 'td-main')}${td('', '')}${td('', '')}${td('', '')}${td('', '')}${td('Total', money(sum(rows, qtTotal)), 'num')}${td('', '')}</tr></tfoot>`);
  };
  return { title: 'Devis', html, list, actions: `<button class="btn primary" data-action="qtNew">${icon('plus')}<span class="lbl">Nouveau devis</span></button>` };
}

function qtCombos() {
  registerCombo('qtClient', {
    emptyLabel: 'Client comptoir',
    items: () => [...db.clients].sort(byName).map((c) => ({ value: c.id, label: c.name, sub: c.phone || '' })),
    create: (text) => { const c = { id: uid(), createdAt: Date.now(), name: text.trim(), phone: '', email: '', address: '', opening: 0, notes: '' }; db.clients.push(c); return { value: c.id, label: c.name }; },
  });
  registerCombo('qtItemPick', {
    items: () => [...db.qtItems].sort(byName).map((it) => ({ value: it.id, label: it.name, keys: `${it.ref} ${it.category}`, sub: `${it.ref ? `${it.ref} · ` : ''}public ${moneyTxt(it.price)}${num(it.proPrice) ? ` · pro ${moneyTxt(it.proPrice)}` : ''}` })),
  });
}

function qtForm(id, preset = {}) {
  const src = id ? byId(db.quotes, id) : preset.copy || null, S = qtSet();
  qtCombos();
  const tier0 = src?.tier || 'public';
  const lines = src ? src.lines.map((l) => ({ ...l })) : [];
  if (preset.itemId) { const it = byId(db.qtItems, preset.itemId); if (it) lines.push({ itemId: it.id, label: it.name, unit: it.unit || '', qty: 1, price: qtPrice(it, tier0), disc: '' }); }
  const date0 = id ? src.date : today();
  openModal({
    title: id ? `Modifier le devis ${src.number}` : 'Nouveau devis', wide: true, submitLabel: id ? 'Enregistrer' : 'Créer le devis',
    body: `<div class="form-grid">
      ${field('Client', combo({ name: 'clientId', src: 'qtClient', value: src?.clientId || preset.clientId || '', placeholder: 'Rechercher ou créer un client…' }))}
      ${field('Tarif', sel('tier', QT_TIERS, tier0))}
      ${field('Date', inp('date', date0, 'type="date" required'))}
      ${field("Valable jusqu'au", inp('validUntil', id ? src.validUntil || '' : addDays(date0, num(S.validity) || 30), 'type="date"'))}
      ${field('Ajouter un article de la liste de prix', `<div class="input-suffix">${combo({ cls: 'qt-pick', src: 'qtItemPick', placeholder: 'Rechercher un article…' })}<button type="button" class="btn qt-free">${icon('plus')} Ligne libre</button></div>`, 'full')}
    </div>
    <div class="qt-lines"></div>
    <div class="form-grid">
      ${field('Remise globale', numInp('discount', src?.discount || '', 'min="0" placeholder="0"'))}
      ${field('TVA (%)', numInp('tax', src ? src.tax || '' : S.tax || '', 'min="0" placeholder="0"'))}
      ${field('Conditions / note (imprimées sur le devis)', `<textarea name="note" rows="2">${esc(src ? src.note || '' : S.terms || '')}</textarea>`, 'full')}
    </div>
    <div class="totals qt-totals"></div>`,
    onMount(form) {
      const E = form.elements, box = $('.qt-lines', form);
      const cur = () => ({ lines, discount: E.discount.value, tax: E.tax.value });
      const tot = () => {
        const q = cur(), mg = sum(lines.filter((l) => l.itemId), (l) => { const it = byId(db.qtItems, l.itemId); return num(it?.cost) ? qtLineTotal(l) - num(l.qty) * num(it.cost) : 0; });
        $('.qt-totals', form).innerHTML = `<div><span>Sous-total</span><span>${money(qtSub(q))}</span></div>${num(q.discount) ? `<div><span>Remise</span><span>−${money(num(q.discount))}</span></div>` : ''}<div><span>Total HT</span><span>${money(qtHT(q))}</span></div>${num(q.tax) ? `<div><span>TVA ${num(q.tax)} %</span><span>${money(qtTax(q))}</span></div>` : ''}<div class="grand"><span>Total${num(q.tax) ? ' TTC' : ''}</span><span>${money(qtTotal(q))}</span></div>${mg ? `<div class="muted small"><span>Marge estimée (articles avec prix d'achat)</span><span>${money(mg - num(q.discount))}</span></div>` : ''}`;
      };
      const draw = () => {
        box.innerHTML = lines.length ? `<table class="mini-tbl"><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Remise %</th><th class="num">Total</th><th></th></tr></thead><tbody>${lines.map((l, i) => `<tr>
          <td><input class="qt-in" data-i="${i}" data-k="label" value="${esc(l.label)}" style="min-width:180px">${l.itemId ? '' : ' <span class="muted small">ligne libre</span>'}</td>
          <td class="num"><input class="qt-in" data-i="${i}" data-k="qty" type="number" step="any" min="0" value="${esc(l.qty)}" style="max-width:80px">${l.unit ? ` <span class="small muted">${esc(l.unit)}</span>` : ''}</td>
          <td class="num"><input class="qt-in" data-i="${i}" data-k="price" type="number" step="any" min="0" value="${esc(l.price)}" style="max-width:120px"></td>
          <td class="num"><input class="qt-in" data-i="${i}" data-k="disc" type="number" step="any" min="0" max="100" value="${esc(l.disc)}" style="max-width:70px"></td>
          <td class="num qt-lt" data-i="${i}">${money(qtLineTotal(l))}</td>
          <td>${btnI('', 'x', 'Retirer', `data-rm="${i}"`, 'danger')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Ajoutez des articles de la liste de prix, ou une ligne libre.</p>';
        tot();
      };
      box.addEventListener('input', (e) => {
        const t = e.target; if (!t.matches('.qt-in')) return;
        const l = lines[+t.dataset.i]; l[t.dataset.k] = t.value;
        const c = $(`.qt-lt[data-i="${t.dataset.i}"]`, box); if (c) c.innerHTML = money(qtLineTotal(l));
        tot();
      });
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { lines.splice(+b.dataset.rm, 1); draw(); } });
      E.discount.addEventListener('input', tot); E.tax.addEventListener('input', tot);
      E.tier.addEventListener('change', () => { for (const l of lines) { const it = byId(db.qtItems, l.itemId); if (it) l.price = qtPrice(it, E.tier.value); } draw(); });
      E.date.addEventListener('change', () => { if (E.date.value) E.validUntil.value = addDays(E.date.value, num(S.validity) || 30); });
      const pick = $('.qt-pick', form);
      pick.addEventListener('change', () => {
        const it = byId(db.qtItems, pick.value); if (!it) return;
        const same = lines.find((l) => l.itemId === it.id);
        if (same) same.qty = num(same.qty) + 1; else lines.push({ itemId: it.id, label: it.name, unit: it.unit || '', qty: 1, price: qtPrice(it, E.tier.value), disc: '' });
        const c = pick.closest('.combo'); pick.value = ''; $('.combo-input', c).value = '';
        draw(); setTimeout(() => $('.combo-input', c).focus(), 0);
      });
      $('.qt-free', form).onclick = () => { lines.push({ itemId: '', label: '', unit: '', qty: 1, price: '', disc: '' }); draw(); const ins = $$('.qt-in[data-k="label"]', box); ins[ins.length - 1]?.focus(); };
      form._lines = lines;
      draw();
    },
    onSubmit(f, form) {
      const ls = form._lines.filter((l) => String(l.label).trim() || num(l.price)).map((l) => ({ itemId: l.itemId || '', label: String(l.label).trim() || 'Article', unit: l.unit || '', qty: num(l.qty) || 1, price: round2(num(l.price)), disc: Math.min(100, Math.max(0, num(l.disc))) }));
      if (!ls.length) { toast('Ajoutez au moins une ligne', 'bad'); return false; }
      const rec = { date: f.date || today(), validUntil: f.validUntil || '', clientId: f.clientId || '', tier: f.tier, lines: ls, discount: round2(num(f.discount)), tax: num(f.tax), note: f.note.trim() };
      let q = id ? src : null;
      if (q) Object.assign(q, rec);
      else { q = { id: uid(), createdAt: Date.now(), number: qtNextNumber(), status: 'draft', ...rec }; db.quotes.push(q); }
      commit(); toast(id ? 'Devis modifié' : `Devis ${q.number} créé`);
      setTimeout(() => qtView(q.id), 0);
    },
  });
}

function qtView(id) {
  const q = byId(db.quotes, id); if (!q) return;
  const k = qtStatusKey(q), st = (s, label, cls = '') => `<button type="button" class="btn ${cls}" data-action="qtStatus" data-id="${q.id}" data-s="${s}">${label}</button>`;
  openModal({
    title: `Devis ${q.number}`, wide: true, readOnly: true,
    body: `<div class="doc-head">
        <div><span>Date</span>${fmtDate(q.date)}</div><div><span>Client</span>${esc(qtClientName(q.clientId))}</div>
        <div><span>Valable jusqu'au</span>${q.validUntil ? fmtDate(q.validUntil) : '—'}</div><div><span>Tarif</span>${q.tier === 'pro' ? 'Pro' : 'Public'}</div>
        <div><span>Statut</span>${qtBadge(q)}${q.saleId && byId(db.sales, q.saleId) ? ` <span class="small">→ vente ${esc(byId(db.sales, q.saleId).number)}</span>` : ''}</div>
      </div>
      <table class="mini-tbl"><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Remise</th><th class="num">Total</th></tr></thead><tbody>
      ${q.lines.map((l) => `<tr><td>${l.itemId && byId(db.qtItems, l.itemId) ? `<a href="#" data-action="qtItemView" data-id="${l.itemId}">${esc(l.label)}</a>` : esc(l.label)}</td><td class="num">${qty(l.qty)} ${esc(l.unit || '')}</td><td class="num">${money(l.price)}</td><td class="num">${num(l.disc) ? `${num(l.disc)} %` : ''}</td><td class="num">${money(qtLineTotal(l))}</td></tr>`).join('')}</tbody></table>
      <div class="totals">${num(q.discount) ? `<div><span>Remise</span><span>−${money(num(q.discount))}</span></div>` : ''}${num(q.tax) ? `<div><span>Total HT</span><span>${money(qtHT(q))}</span></div><div><span>TVA ${num(q.tax)} %</span><span>${money(qtTax(q))}</span></div>` : ''}<div class="grand"><span>Total${num(q.tax) ? ' TTC' : ''}</span><span>${money(qtTotal(q))}</span></div></div>
      ${q.note ? `<p class="small" style="white-space:pre-line">${esc(q.note)}</p>` : ''}
      <div class="actions-row">
        ${k !== 'sent' && q.status !== 'accepted' ? st('sent', 'Marquer envoyé') : ''}
        ${q.status !== 'accepted' ? st('accepted', `${icon('check')} Accepté`, 'ok') : ''}
        ${q.status !== 'refused' ? st('refused', 'Refusé') : ''}
        ${q.status === 'accepted' && !(q.saleId && byId(db.sales, q.saleId)) ? `<button type="button" class="btn primary" data-action="qtToSale" data-id="${q.id}">${icon('cart')} Convertir en vente</button>` : ''}
      </div>`,
    footExtra: `<button type="button" class="btn danger" data-action="qtDelete" data-id="${q.id}">${icon('trash')}</button>
      <button type="button" class="btn" data-action="qtDuplicate" data-id="${q.id}">Dupliquer</button>
      <button type="button" class="btn" data-action="qtEdit" data-id="${q.id}">${icon('edit')} Modifier</button>
      <button type="button" class="btn primary" data-action="qtPrint" data-id="${q.id}">${icon('print')} Imprimer</button>`,
  });
}

function qtPrint(id) {
  const q = byId(db.quotes, id); if (!q) return;
  const S = db.settings, c = byId(db.clients, q.clientId), anyDisc = q.lines.some((l) => num(l.disc));
  $('#print').innerHTML = `
    <div class="p-head">
      <div><h1>${esc(S.company)}</h1>${[S.address, S.phone, S.email, S.taxId].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      <div style="text-align:right"><h1>Devis</h1><div>N° <b>${esc(q.number)}</b></div><div>Date : ${fmtDate(q.date)}</div>${q.validUntil ? `<div>Valable jusqu'au : ${fmtDate(q.validUntil)}</div>` : ''}</div>
    </div>
    <div class="p-box"><b>Client :</b> ${esc(c?.name || 'Client comptoir')}${c ? [c.address, c.phone, c.email].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('') : ''}</div>
    <table><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th>${anyDisc ? '<th class="num">Remise</th>' : ''}<th class="num">Montant</th></tr></thead><tbody>
      ${q.lines.map((l) => { const it = byId(db.qtItems, l.itemId); return `<tr><td>${esc(l.label)}${it?.ref ? ` <small>(${esc(it.ref)})</small>` : ''}</td><td class="num">${qty(l.qty)} ${esc(l.unit || '')}</td><td class="num">${money(l.price)}</td>${anyDisc ? `<td class="num">${num(l.disc) ? `${num(l.disc)} %` : ''}</td>` : ''}<td class="num">${money(qtLineTotal(l))}</td></tr>`; }).join('')}
    </tbody></table>
    <div class="p-totals">
      ${num(q.discount) || num(q.tax) ? `<div><span>Sous-total</span><span>${money(qtSub(q))}</span></div>` : ''}
      ${num(q.discount) ? `<div><span>Remise</span><span>−${money(num(q.discount))}</span></div>` : ''}
      ${num(q.tax) ? `<div><span>Total HT</span><span>${money(qtHT(q))}</span></div><div><span>TVA ${num(q.tax)} %</span><span>${money(qtTax(q))}</span></div>` : ''}
      <div class="grand"><span>Total${num(q.tax) ? ' TTC' : ''}</span><span>${money(qtTotal(q))}</span></div>
    </div>
    ${q.note ? `<p style="margin-top:24px;white-space:pre-line">${esc(q.note)}</p>` : ''}
    <p style="margin-top:40px">Bon pour accord — date et signature du client :</p>`;
  closeModal();
  setTimeout(() => window.print(), 60);
}

// Devis accepté → vente ReSale (seulement les lignes reliées à un produit de ReSale)
function qtToSale(id) {
  const q = byId(db.quotes, id); if (!q) return;
  const ok = [], skip = [];
  for (const l of q.lines) { const it = byId(db.qtItems, l.itemId), p = it?.productId && byId(db.products, it.productId); if (p) ok.push({ productId: p.id, qty: num(l.qty), price: round2(num(l.price) * (1 - num(l.disc) / 100)) }); else skip.push(l.label); }
  if (!ok.length) return toast("Aucune ligne n'est reliée à un produit ReSale (utilisez « Reprendre les produits ReSale » dans la liste de prix)", 'warn');
  const warn = [skip.length ? `Lignes non reprises (pas de produit ReSale) : ${skip.join(', ')}.` : '', num(q.discount) ? `Remise globale à ressaisir : ${moneyTxt(q.discount)}.` : '', num(q.tax) ? 'La TVA n\'est pas reprise dans la vente.' : ''].filter(Boolean).join('\n');
  if (warn && !confirm(`${warn}\n\nOuvrir la vente quand même ?`)) return;
  const before = new Set(db.sales.map((s) => s.id));
  ui.qtPendingSale = { quoteId: q.id, before, partyId: q.clientId || '', at: Date.now() };
  docForm('sale', null, { partyId: q.clientId || '', lines: ok });
}
// Après l'enregistrement de la vente, on la relie au devis
{
  const baseCommit = commit;
  commit = function (...a) {
    const p = ui.qtPendingSale;
    if (p && Date.now() - p.at > 30 * 60e3) ui.qtPendingSale = null;
    else if (p) { const s = db.sales.find((x) => !p.before.has(x.id) && (x.partyId || '') === p.partyId); if (s) { const q = byId(db.quotes, p.quoteId); if (q) { q.saleId = s.id; q.status = 'accepted'; } ui.qtPendingSale = null; } }
    return baseCommit.apply(this, a);
  };
}

function qtSettingsForm() {
  const S = qtSet();
  openModal({
    title: 'Réglages des devis',
    body: `<div class="form-grid">
      ${field('Validité par défaut (jours)', numInp('validity', S.validity, 'min="1"'))}
      ${field('TVA par défaut (%)', numInp('tax', S.tax || '', 'min="0" placeholder="0"'))}
      ${field('Conditions par défaut (imprimées sur les devis)', `<textarea name="terms" rows="3" placeholder="ex. Acompte de 30 % à la commande. Délai de livraison : 15 jours.">${esc(S.terms)}</textarea>`, 'full')}
    </div>`,
    onSubmit(f) { db.settings.qt = { validity: Math.max(1, num(f.validity) || 30), tax: num(f.tax), terms: f.terms.trim() }; commit(); toast('Réglages enregistrés'); },
  });
}

/* ------------------------------ Excel : import / export ------------------------------ */
const QT_IO = {
  key: 'prices', title: 'Importer une liste de prix', see: '#/quote-prices',
  intro: "Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par article : désignation, référence, catégorie, prix… Un article déjà présent (même référence, ou même nom) voit ses prix mis à jour ; l'ancien prix reste dans son historique.",
  template: [['Référence', 'Désignation', 'Catégorie', 'Unité', "Prix d'achat", 'Prix public', 'Prix pro'],
    ['CM-001', 'Carrelage 60x60 gris', 'Carrelage', 'm²', '1800', '2600', '2300'],
    ['POSE-01', 'Pose carrelage', 'Main-d\'œuvre', 'm²', '', '900', '800']],
  fields: () => [
    { k: 'ref', label: 'Référence', syn: ['reference', 'ref', 'code', 'code article', 'sku'] },
    { k: 'name', label: 'Désignation', req: true, syn: ['designation', 'article', 'produit', 'libelle', 'nom', 'description'] },
    { k: 'category', label: 'Catégorie', syn: ['categorie', 'famille', 'rayon', 'groupe'] },
    { k: 'unit', label: 'Unité', syn: ['unite', 'u', 'conditionnement'] },
    { k: 'cost', label: "Prix d'achat", syn: ['prix d achat', 'achat', 'cout', 'prix achat', 'pa'] },
    { k: 'price', label: 'Prix public', syn: ['prix public', 'prix de vente', 'prix', 'pv', 'tarif', 'prix detail', 'prix client'] },
    { k: 'proPrice', label: 'Prix pro', syn: ['prix pro', 'pro', 'prix revendeur', 'revendeur', 'prix gros', 'gros', 'prix professionnel'] },
  ],
  optionsHtml: () => '',
  readOpts: () => ({}),
  plan(table, m) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], seen = new Set();
    table.rows.forEach((r, i) => {
      const line = i + 2, name = cellStr(get(r, 'name')), ref = cellStr(get(r, 'ref'));
      if (!name) { if (r.some((c) => String(c).trim())) errors.push({ line, msg: 'désignation manquante' }); return; }
      const key = ref ? `r:${norm(ref)}` : `n:${norm(name)}`;
      if (seen.has(key)) { warnings.push({ line, msg: `« ${name} » en double dans le fichier : ignoré` }); return; }
      const nums = {};
      for (const k of ['cost', 'price', 'proPrice']) {
        const raw = cellStr(get(r, k));
        if (raw === '') { nums[k] = null; continue; }
        const v = parseNumber(get(r, k));
        if (!Number.isFinite(v) || v < 0) { errors.push({ line, msg: `prix invalide « ${raw} »` }); return; }
        nums[k] = round2(v);
      }
      seen.add(key);
      const ex = (ref && db.qtItems.find((x) => x.ref && norm(x.ref) === norm(ref))) || db.qtItems.find((x) => norm(x.name) === norm(name));
      items.push({ line, ref, name, category: cellStr(get(r, 'category')), unit: cellStr(get(r, 'unit')), ...nums, exId: ex?.id || '' });
    });
    return { items, errors, warnings };
  },
  apply(plan) {
    const b = { created: [], updated: [] };
    for (const x of plan.items) {
      const ex = x.exId && byId(db.qtItems, x.exId);
      if (ex) {
        b.updated.push(structuredClone(ex));
        if (x.category) ex.category = x.category; if (x.unit) ex.unit = x.unit; if (x.ref && !ex.ref) ex.ref = x.ref;
        const n = {}; for (const k of ['cost', 'price', 'proPrice']) if (x[k] != null) n[k] = x[k];
        qtSetPrices(ex, n);
      } else {
        const it = { id: uid(), createdAt: Date.now(), updatedAt: today(), history: [], ref: x.ref, name: x.name, category: x.category, unit: x.unit, cost: x.cost || 0, price: x.price || 0, proPrice: x.proPrice || 0, note: '', imported: true };
        db.qtItems.push(it); b.created.push(it.id);
      }
    }
    return b;
  },
  undo(b) {
    db.qtItems = db.qtItems.filter((x) => !b.created.includes(x.id));
    for (const old of b.updated) { const i = db.qtItems.findIndex((x) => x.id === old.id); if (i >= 0) db.qtItems[i] = old; }
  },
  cols: ['Désignation', 'Réf.', 'Catégorie', 'Prix public#', 'Prix pro#', ''],
  row: (x) => [esc(x.name), esc(x.ref || '—'), esc(x.category || '—'), x.price == null ? '—' : money(x.price), x.proPrice == null ? '—' : money(x.proPrice), x.exId ? '<span class="badge warn">mise à jour</span>' : '<span class="badge ok">nouveau</span>'],
};
function qtExport() {
  const items = [...db.qtItems].sort((a, b) => (a.category || '').localeCompare(b.category || '', 'fr') || byName(a, b)), quotes = [...db.quotes].sort(sortAsc);
  exportXlsx(`devis et prix ${today()}`, [
    { name: 'Liste de prix', cols: [{ h: 'Référence', t: 's' }, { h: 'Désignation', t: 's' }, { h: 'Catégorie', t: 's' }, { h: 'Unité', t: 's' }, { h: "Prix d'achat", t: 'n' }, { h: 'Prix public', t: 'n' }, { h: 'Prix pro', t: 'n' }, { h: 'Marge (%)', t: 'n' }, { h: 'Mis à jour', t: 'd' }, { h: 'Note', t: 's' }],
      rows: items.map((x) => [x.ref || '', x.name, x.category || '', x.unit || '', num(x.cost) || '', num(x.price), num(x.proPrice) || '', qtMargin(x.price, x.cost) ?? '', x.updatedAt || '', x.note || '']) },
    { name: 'Devis', cols: [{ h: 'N°', t: 's' }, { h: 'Date', t: 'd' }, { h: "Valable jusqu'au", t: 'd' }, { h: 'Client', t: 's' }, { h: 'Tarif', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Total HT', t: 'n' }, { h: 'TVA', t: 'n' }, { h: 'Total', t: 'n' }, { h: 'Note', t: 's' }],
      rows: quotes.map((q) => [q.number, q.date, q.validUntil || '', qtClientName(q.clientId), q.tier === 'pro' ? 'Pro' : 'Public', QT_STATUS[qtStatusKey(q)][0], qtHT(q), qtTax(q), qtTotal(q), q.note || '']),
      foot: ['Total', '', '', '', '', '', round2(sum(quotes, qtHT)), round2(sum(quotes, qtTax)), round2(sum(quotes, qtTotal)), ''] },
    { name: 'Lignes de devis', cols: [{ h: 'Devis', t: 's' }, { h: 'Date', t: 'd' }, { h: 'Client', t: 's' }, { h: 'Désignation', t: 's' }, { h: 'Quantité', t: 'n' }, { h: 'Unité', t: 's' }, { h: 'Prix unitaire', t: 'n' }, { h: 'Remise (%)', t: 'n' }, { h: 'Montant', t: 'n' }],
      rows: quotes.flatMap((q) => q.lines.map((l) => [q.number, q.date, qtClientName(q.clientId), l.label, num(l.qty), l.unit || '', num(l.price), num(l.disc) || '', qtLineTotal(l)])) },
  ]);
}

/* --------------------------- Routes, espace, actions --------------------------- */
Object.assign(ROUTES, {
  quote: viewQuote,
  'quote-prices': viewQuotePrices,
  'quote-list': viewQuoteList,
});
SECTIONS.quote = {
  name: 'Devis / Prix', sub: 'Liste de prix (public et pro), devis clients imprimables, import / export Excel', icon: 'quote', home: 'quote',
  nav: [['quote', 'Tableau de bord', 'home'], ['quote-list', 'Devis', 'quote'], ['quote-prices', 'Liste de prix', 'tag'], ['settings', 'Paramètres', 'settings']],
  bottom: [['quote', 'Accueil', 'home'], ['quote-list', 'Devis', 'quote'], ['quote-prices', 'Prix', 'tag']],
  stat: () => { const o = db.quotes.filter((q) => ['draft', 'sent'].includes(qtStatusKey(q))); return `${db.qtItems.length} article(s) · ${o.length} devis en cours (${moneyTxt(sum(o, qtTotal))})`; },
};
SECTION_KEYS.push('quote');

IO_CFG.prices = QT_IO;
for (const r of ['quote', 'quote-prices', 'quote-list']) ioWrapRoute(r, 'qtImport', 'qtExport');
{
  const base = ROUTES.quote;
  ROUTES.quote = (...a) => { const v = base(...a); v.actions = `<button class="btn" data-action="qtSettings" title="Réglages des devis">${icon('settings')}<span class="lbl">Réglages</span></button>` + (v.actions || ''); return v; };
}
Object.assign(ACTIONS, {
  qtNew: (d) => qtForm(null, { itemId: d.item }),
  qtEdit: (d) => qtForm(d.id),
  qtView: (d) => qtView(d.id),
  qtPrint: (d) => qtPrint(d.id),
  qtDuplicate: (d) => { const q = byId(db.quotes, d.id); if (q) qtForm(null, { copy: { ...structuredClone(q), date: today() } }); },
  qtStatus: (d) => { const q = byId(db.quotes, d.id); if (!q) return; q.status = d.s; commit(); toast(`Devis ${QT_STATUS[d.s][0].toLowerCase()}`); qtView(q.id); },
  qtDelete: (d) => { const q = byId(db.quotes, d.id); if (!q || !confirmDelete(`le devis ${q.number}`)) return; db.quotes = db.quotes.filter((x) => x.id !== q.id); closeModal(); commit(); },
  qtToSale: (d) => qtToSale(d.id),
  qtItem: (d) => qtItemForm(d.id),
  qtItemView: (d) => qtItemView(d.id),
  qtDeleteItem: (d) => { const x = byId(db.qtItems, d.id); if (!x || !confirmDelete(`l'article « ${x.name} » (les devis existants gardent leurs lignes)`)) return; db.qtItems = db.qtItems.filter((y) => y.id !== d.id); closeModal(); commit(); },
  qtBulk: (d) => qtBulkForm(d.cat || ''),
  qtFromProducts: () => qtFromProducts(),
  qtPrintPrices: () => qtPrintPricesForm(),
  qtSettings: () => qtSettingsForm(),
  qtImport: () => ioWizard(QT_IO),
  qtExport: () => qtExport(),
});
if (typeof current !== 'undefined' && current) render();
