'use strict';
/* Trésorerie (ReSale) :
   1. Opérations automatiques : entrées d'argent (ex. salaire le 1er de chaque mois), dépenses
      ou transferts qui reviennent à date fixe. Chaque échéance arrivée est enregistrée toute seule
      dans la trésorerie (id fixe « rec-<opération>-<date> » : pas de doublon entre appareils).
   2. Clôture : les achats / ventes soldés et les mouvements jusqu'à une date passent en archives,
      consultables en lecture seule ; les portefeuilles gardent leurs soldes. */

ICONS.repeat = 'M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3';

/* ======================= Opérations automatiques ======================= */
const REC_TYPES = { in: ['Entrée d\'argent', 'ok'], out: ['Dépense', 'bad'], transfer: ['Transfert', 'info'] };
const REC_FREQ = { month: ['mois', 'Chaque mois'], week: ['semaine(s)', 'Chaque semaine'], year: ['an(s)', 'Chaque année'] };
const REC_IN_CATS = ['Salaire', 'Loyer perçu', 'Apport', 'Remboursement', 'Revenu', 'Autre encaissement'];
const pad2 = (n) => String(n).padStart(2, '0');
// Date d'un jour du mois, ramenée au dernier jour si le mois est plus court (31 → 30, 28…)
function isoOf(y, m, d) {
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return `${y}-${pad2(m + 1)}-${pad2(Math.min(d, last))}`;
}
const recEvery = (r) => Math.max(1, Math.round(num(r.every) || 1));
// k-ième échéance (k = 0 : la première date)
function recDate(r, k) {
  const [y, m, d] = r.start.split('-').map(Number), n = k * recEvery(r);
  if (r.freq === 'week') return new Date(Date.UTC(y, m - 1, d + 7 * n)).toISOString().slice(0, 10);
  if (r.freq === 'year') return isoOf(y + n, m - 1, d);
  return isoOf(y, m - 1 + n, d);
}
const REC_MAX = 5000;
function recNext(r) {
  if (!r.start) return '';
  for (let k = 0; k < REC_MAX; k++) { const x = recDate(r, k); if (r.end && x > r.end) return ''; if (!r.lastRun || x > r.lastRun) return x; }
  return '';
}
// Échéances déjà arrivées et pas encore enregistrées (aperçu dans le formulaire)
function recDue(r, upTo = today()) {
  const out = [];
  if (!r.start) return out;
  for (let k = 0; k < REC_MAX; k++) {
    const x = recDate(r, k);
    if (x > upTo || (r.end && x > r.end)) break;
    if (!r.lastRun || x > r.lastRun) out.push(x);
  }
  return out;
}
const recFreqLabel = (r) => (recEvery(r) === 1 ? REC_FREQ[r.freq]?.[1] : `Tous les ${recEvery(r)} ${REC_FREQ[r.freq]?.[0]}`)
  + (r.freq === 'month' && r.start ? ` · le ${Number(r.start.slice(8))}` : '');
const recWalletLabel = (r) => r.type === 'transfer'
  ? `${byId(db.wallets, r.walletId)?.name || '?'} → ${byId(db.wallets, r.toWalletId)?.name || '?'}`
  : byId(db.wallets, r.walletId)?.name || '?';
const recCatLabel = (r) => (r.type === 'out' ? expenseLabel(r.expCat, r.expSub) : r.type === 'in' ? r.category || '' : 'Transfert');
// Montant ramené au mois (pour les totaux)
const recMonthly = (r) => num(r.amount) / recEvery(r) * (r.freq === 'week' ? 52 / 12 : r.freq === 'year' ? 1 / 12 : 1);
const recActive = (r) => !r.paused && !!recNext(r);

function recTx(r, date, id) {
  const t = { id, createdAt: Date.now(), date, type: r.type, walletId: r.walletId, amount: round2(num(r.amount)), note: r.label, category: recCatLabel(r), docType: '', docId: '', partyType: '', partyId: '', recId: r.id };
  if (r.type === 'out') Object.assign(t, { expCat: r.expCat, expSub: r.expSub || '' });
  if (r.type === 'transfer') t.toWalletId = r.toWalletId;
  return t;
}
let recRunning = false;
// Enregistre toutes les échéances arrivées ; renvoie le nombre de mouvements créés
function runRecurring({ quiet = false } = {}) {
  if (recRunning || !Array.isArray(db.recurrings) || !db.recurrings.length) return 0;
  if (typeof syncing !== 'undefined' && syncing) { setTimeout(() => runRecurring({ quiet }), 3000); return 0; } // attendre les données des autres appareils
  recRunning = true;
  let n = 0, changed = false;
  try {
    const lock = closedUntil(), ids = new Set(db.transactions.map((t) => t.id));
    for (const r of db.recurrings) {
      if (r.paused || !r.start || !byId(db.wallets, r.walletId) || (r.type === 'transfer' && !byId(db.wallets, r.toWalletId))) continue;
      let last = r.lastRun || '';
      for (const x of recDue(r)) {
        last = x;
        if (lock && x <= lock) continue; // période clôturée : rien à enregistrer
        const id = `rec-${r.id}-${x}`;
        if (ids.has(id)) continue;
        db.transactions.push(recTx(r, x, id)); ids.add(id); n++;
      }
      if (last !== (r.lastRun || '')) { r.lastRun = last; changed = true; }
    }
  } finally { recRunning = false; }
  if (changed || n) { save(); render(); }
  if (n && !quiet) toast(`${n} opération(s) automatique(s) enregistrée(s)`);
  return n;
}

function viewRecurring() {
  const list = [...(db.recurrings || [])].sort((a, b) => (recNext(a) || '9999').localeCompare(recNext(b) || '9999') || String(a.label).localeCompare(String(b.label), 'fr'));
  const act = list.filter(recActive);
  const mIn = sum(act.filter((r) => r.type === 'in'), recMonthly), mOut = sum(act.filter((r) => r.type === 'out'), recMonthly);
  const count = (r) => db.transactions.filter((t) => t.recId === r.id).length;
  const rows = list.map((r) => {
    const [tl, tc] = REC_TYPES[r.type] || REC_TYPES.in, nx = recNext(r);
    const state = r.paused ? '<span class="badge warn">Suspendue</span>' : nx ? `${fmtDate(nx)}` : '<span class="badge">Terminée</span>';
    const amt = r.type === 'in' ? `<b class="num pos">+${money(r.amount)}</b>` : r.type === 'out' ? `<b class="num neg">−${money(r.amount)}</b>` : `<b class="num">${money(r.amount)}</b>`;
    return `<tr class="clickable" data-action="editRec" data-id="${r.id}">
      ${td('', `${esc(r.label)}${recCatLabel(r) && recCatLabel(r) !== r.label ? `<br><span class="muted small" style="font-weight:400">${esc(recCatLabel(r))}</span>` : ''}`, 'td-main')}
      ${td('Type', `<span class="badge ${tc}">${tl}</span>`)}
      ${td('Fréquence', esc(recFreqLabel(r)))}
      ${td('Portefeuille', esc(recWalletLabel(r)))}
      ${td('Prochaine', state)}
      ${td('Enregistrées', String(count(r)), 'num')}
      ${td('Montant', amt, 'num')}
      ${td('', btnI('pauseRec', r.paused ? 'check' : 'clock', r.paused ? 'Reprendre' : 'Suspendre', `data-id="${r.id}"`) + btnI('editRec', 'edit', 'Modifier', `data-id="${r.id}"`) + btnI('deleteRec', 'trash', 'Supprimer', `data-id="${r.id}"`, 'danger'), 'td-actions')}</tr>`;
  });
  const html = `
    <p class="hint" style="margin-top:0">${icon('repeat')} Les opérations qui reviennent (salaire le 1er du mois, loyer, abonnement, virement vers la caisse…) sont enregistrées <b>toutes seules</b> dans la trésorerie le jour venu, dès que l'application est ouverte.</p>
    ${list.length ? `<div class="chips"><div class="chip">Entrées / mois<b class="pos">+${money(mIn)}</b></div><div class="chip">Dépenses / mois<b class="neg">−${money(mOut)}</b></div><div class="chip">Net / mois<b class="${mIn - mOut < 0 ? 'neg' : 'pos'}">${money(mIn - mOut)}</b></div><div class="chip">Actives<b>${act.length}</b></div></div>
    ${table(['Opération', 'Type', 'Fréquence', 'Portefeuille', 'Prochaine', 'Enregistrées#', 'Montant#', ''], rows)}`
    : empty('repeat', 'Aucune opération automatique.<br><span class="small">Ex. : salaire de 50 000 DA le 1er de chaque mois.</span>', `<button class="btn primary" data-action="newRec" data-type="in">${icon('plus')} Nouvelle opération automatique</button>`)}`;
  return { title: 'Opérations automatiques', html, actions: `<a class="btn" href="#/treasury">${icon('wallet')}<span class="lbl">Trésorerie</span></a><button class="btn primary" data-action="newRec" data-type="in">${icon('plus')}<span class="lbl">Nouvelle opération</span></button>` };
}

function recForm(id, type = 'in') {
  const r = id ? byId(db.recurrings, id) : null;
  if (!r && !db.wallets.length) return toast("Créez d'abord un portefeuille", 'bad');
  const t0 = today(), nextFirst = isoOf(Number(t0.slice(0, 4)), Number(t0.slice(5, 7)), 1); // 1er du mois prochain
  const d = r || { type, label: '', amount: '', walletId: db.wallets[0]?.id, toWalletId: db.wallets[1]?.id || '', category: 'Salaire', expCat: '', expSub: '', freq: 'month', every: 1, start: nextFirst, end: '', paused: false };
  const subOpts = (cat) => [['', '— Aucune —'], ...expenseSubs(cat).map((s) => [s.id, s.name])];
  const n = r ? db.transactions.filter((t) => t.recId === r.id).length : 0;
  openModal({
    title: r ? "Modifier l'opération automatique" : 'Nouvelle opération automatique',
    body: `<div class="form-grid">
      ${field('Type', sel('type', Object.entries(REC_TYPES).map(([k, v]) => [k, v[0]]), d.type))}
      ${field('Libellé *', inp('label', d.label, 'required placeholder="ex. Salaire, Loyer, Abonnement internet…" autocomplete="off"'))}
      ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
      ${field('<span class="rf-lbl-w">Portefeuille</span> *', sel('walletId', walletOpts(), d.walletId))}
      ${field('Vers *', sel('toWalletId', walletOpts(), d.toWalletId), 'rf rf-transfer')}
      ${field('Catégorie', inp('category', d.category, 'list="recCatL" autocomplete="off"') + `<datalist id="recCatL">${REC_IN_CATS.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`, 'rf rf-in')}
      ${field('Catégorie de dépense *', sel('expCat', [['', 'Choisir…'], ...expenseTopCats().map((c) => [c.id, c.name])], d.expCat), 'rf rf-out')}
      ${field('Sous-catégorie', sel('expSub', subOpts(d.expCat), d.expSub), 'rf rf-out')}
      ${field('Fréquence', sel('freq', Object.entries(REC_FREQ).map(([k, v]) => [k, v[1]]), d.freq))}
      ${field('Tous les', `<div class="input-suffix">${numInp('every', d.every || 1, 'min="1" step="1"')}<span class="rf-unit"></span></div>`)}
      ${field('Première échéance *', inp('start', d.start, 'type="date" required'))}
      ${field('Jusqu\'au (facultatif)', inp('end', d.end || '', 'type="date"'))}
      ${r ? `<label class="check full"><input type="checkbox" name="paused" ${d.paused ? 'checked' : ''}> Suspendre (aucune nouvelle échéance enregistrée)</label>` : ''}
    </div>
    <p class="hint rec-preview"></p>
    ${n ? `<p class="hint">${n} mouvement(s) déjà enregistré(s) : ils ne changent pas ; la modification vaut pour les prochaines échéances.</p>` : ''}`,
    footExtra: r ? `<button type="button" class="btn danger" data-action="deleteRec" data-id="${r.id}">${icon('trash')} Supprimer</button>` : '',
    onMount(form) {
      const E = form.elements;
      const upd = () => {
        const ty = E.type.value;
        $$('.rf', form).forEach((el) => { el.hidden = !el.classList.contains(`rf-${ty}`); });
        $('.rf-lbl-w', form).textContent = ty === 'in' ? 'Vers le portefeuille' : ty === 'out' ? 'Payé depuis' : 'De';
        $('.rf-unit', form).textContent = REC_FREQ[E.freq.value][0];
        const tmp = { start: E.start.value, freq: E.freq.value, every: E.every.value, end: E.end.value, lastRun: r?.lastRun || '' };
        const due = tmp.start ? recDue(tmp) : [], nx = tmp.start ? recNext({ ...tmp, lastRun: due.length ? due[due.length - 1] : tmp.lastRun }) : '';
        const lock = closedUntil(), dueOk = due.filter((x) => !lock || x > lock);
        $('.rec-preview', form).innerHTML = !tmp.start ? '' : [
          dueOk.length ? `<b>${dueOk.length}</b> échéance(s) déjà passée(s) (du ${fmtDate(dueOk[0])} au ${fmtDate(dueOk[dueOk.length - 1])}) seront enregistrées tout de suite.` : '',
          nx ? `Prochaine échéance : <b>${fmtDate(nx)}</b>.` : 'Aucune échéance à venir.',
        ].filter(Boolean).join(' ');
      };
      E.expCat.addEventListener('change', () => { E.expSub.innerHTML = opts(subOpts(E.expCat.value), ''); });
      for (const k of ['type', 'freq', 'every', 'start', 'end']) E[k].addEventListener('input', upd), E[k].addEventListener('change', upd);
      upd();
    },
    onSubmit(f) {
      const amount = num(f.amount), ty = f.type;
      if (!f.label.trim()) { toast('Le libellé est obligatoire', 'bad'); return false; }
      if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (!f.start) { toast('Indiquez la première échéance', 'bad'); return false; }
      if (f.end && f.end < f.start) { toast('La date de fin est avant la première échéance', 'bad'); return false; }
      if (ty === 'out' && !f.expCat) { toast('Choisissez une catégorie de dépense', 'bad'); return false; }
      if (ty === 'transfer' && f.walletId === f.toWalletId) { toast('Choisissez deux portefeuilles différents', 'bad'); return false; }
      const rec = { type: ty, label: f.label.trim(), amount: round2(amount), walletId: f.walletId, toWalletId: ty === 'transfer' ? f.toWalletId : '', category: ty === 'in' ? f.category.trim() : '', expCat: ty === 'out' ? f.expCat : '', expSub: ty === 'out' ? f.expSub || '' : '', freq: f.freq, every: Math.max(1, Math.round(num(f.every) || 1)), start: f.start, end: f.end || '', paused: f.paused === 'on' };
      // En modification, lastRun est gardé : les échéances déjà traitées ne reviennent pas
      if (r) Object.assign(r, rec, { updatedAt: Date.now() });
      else db.recurrings.push({ id: uid(), createdAt: Date.now(), lastRun: '', ...rec });
      commit();
      const k = runRecurring({ quiet: true });
      toast(k ? `Opération enregistrée · ${k} échéance(s) passée(s) ajoutée(s) à la trésorerie` : 'Opération automatique enregistrée');
    },
  });
}
function deleteRec(id) {
  const r = byId(db.recurrings, id); if (!r) return;
  const n = db.transactions.filter((t) => t.recId === id).length;
  if (!confirm(`Supprimer l'opération automatique « ${r.label} » ?${n ? `\n\nLes ${n} mouvement(s) déjà enregistré(s) restent dans la trésorerie.` : ''}`)) return;
  db.recurrings = db.recurrings.filter((x) => x.id !== id);
  closeModal(); commit(); toast('Opération automatique supprimée');
}

/* =============================== Clôture =============================== */
const lockMsg = () => toast(`Période clôturée jusqu'au ${fmtDate(closedUntil())} : lecture seule (Clôtures & archives)`, 'warn');
const closingsSorted = () => [...(db.closings || [])].sort((a, b) => a.date.localeCompare(b.date));
const closingFrom = (c) => { const prev = closingsSorted().filter((x) => x.date < c.date).pop(); return prev ? prev.date : ''; };
const inRange = (date, from, to) => !!date && date <= to && (!from || date > from);
function walletBalanceAt(w, date) {
  let b = num(w.initial);
  for (const t of db.transactions) {
    if (t.date > date) continue;
    const a = num(t.amount);
    if (t.type === 'in' && t.walletId === w.id) b += a;
    else if (t.type === 'out' && t.walletId === w.id) b -= a;
    else if (t.type === 'transfer') { if (t.walletId === w.id) b -= a; if (t.toWalletId === w.id) b += a; }
  }
  return round2(b);
}
// Ce que la clôture à cette date archive (depuis la clôture précédente)
function closingPlan(date) {
  const from = closedUntil(), pick = (kind) => db[KIND[kind].coll].filter((d) => inRange(d.date, from, date));
  const part = (kind) => { const all = pick(kind), done = all.filter((d) => docStatus(kind, d)[2] === 'paid'); return { done, open: all.filter((d) => !done.includes(d)) }; };
  const S = part('sale'), P = part('purchase'), txs = db.transactions.filter((t) => inRange(t.date, from, date));
  return { from, S, P, txs,
    stats: { sales: S.done.length, salesTotal: round2(sum(S.done, docTotal)), margin: round2(sum(S.done, docMargin)), purchases: P.done.length, purchasesTotal: round2(sum(P.done, docTotal)),
      openSales: S.open.length, openPurchases: P.open.length, tx: txs.length,
      in: round2(sum(txs.filter((t) => t.type === 'in'), (t) => num(t.amount))), out: round2(sum(txs.filter((t) => t.type === 'out'), (t) => num(t.amount))) },
    wallets: db.wallets.map((w) => ({ id: w.id, name: w.name, balance: walletBalanceAt(w, date) })) };
}
function closedNote(what) {
  const c = closedUntil(); if (!c) return '';
  const n = what === 'tx' ? db.transactions.filter(txClosed).length : db[KIND[what].coll].filter((d) => docClosed(what, d)).length;
  if (!n) return '';
  const lbl = what === 'tx' ? 'mouvement(s)' : what === 'sale' ? 'vente(s)' : 'achat(s)';
  return `<p class="hint closed-note">${icon('lock')} Clôturé jusqu'au <b>${fmtDate(c)}</b> : <b>${n}</b> ${lbl} en archives (lecture seule). <a href="#/closing">Voir les archives →</a></p>`;
}

function closingForm() {
  if (!isAdmin()) return toast('Action réservée aux administrateurs', 'warn');
  const prev = closedUntil(), t0 = today();
  const endPrevMonth = isoOf(Number(t0.slice(0, 4)), Number(t0.slice(5, 7)) - 1, 31);
  const dflt = endPrevMonth > prev ? endPrevMonth : t0;
  const minD = prev ? new Date(Date.parse(`${prev}T00:00:00Z`) + 864e5).toISOString().slice(0, 10) : '';
  openModal({
    title: 'Clôturer les achats et ventes', submitLabel: 'Clôturer',
    body: `<p class="hint" style="margin-top:0">Les <b>achats et ventes soldés</b> et les <b>mouvements de trésorerie</b> jusqu'à la date choisie passent en archives : ils restent consultables (lecture seule) dans « Clôtures & archives » mais disparaissent des listes. <b>Les portefeuilles gardent leurs soldes</b>, le stock et les soldes clients / fournisseurs ne changent pas.<br>Les documents non soldés restent ouverts jusqu'à leur paiement.</p>
      <div class="form-grid">
        ${field('Clôturer jusqu\'au (inclus) *', inp('date', dflt, `type="date" required max="${t0}" ${minD ? `min="${minD}"` : ''}`))}
        ${field('Note', inp('note', '', 'placeholder="ex. Exercice 2026, fin de saison…"'))}
      </div>
      ${prev ? `<p class="hint">Clôture précédente : ${fmtDate(prev)}.</p>` : ''}
      <div class="closing-preview"></div>`,
    onMount(form) {
      const upd = () => {
        const dt = form.elements.date.value, box = $('.closing-preview', form);
        if (!dt || (prev && dt <= prev) || dt > t0) { box.innerHTML = '<p class="hint">Choisissez une date après la clôture précédente et pas dans le futur.</p>'; return; }
        const p = closingPlan(dt), s = p.stats;
        box.innerHTML = `<div class="chips">
            <div class="chip">Ventes archivées<b>${s.sales}</b></div><div class="chip">Achats archivés<b>${s.purchases}</b></div><div class="chip">Mouvements<b>${s.tx}</b></div>
            ${s.openSales + s.openPurchases ? `<div class="chip">Restent ouverts (non soldés)<b class="neg">${s.openSales + s.openPurchases}</b></div>` : ''}</div>
          <table class="mini-tbl"><thead><tr><th>Portefeuille</th><th class="num">Solde au ${fmtDate(dt)}</th></tr></thead><tbody>
          ${p.wallets.map((w) => `<tr><td>${esc(w.name)}</td><td class="num">${money(w.balance)}</td></tr>`).join('')}</tbody></table>`;
      };
      form.elements.date.addEventListener('input', upd); form.elements.date.addEventListener('change', upd); upd();
    },
    onSubmit(f) {
      const dt = f.date;
      if (!dt || dt > t0) { toast('Date invalide', 'bad'); return false; }
      if (prev && dt <= prev) { toast(`Choisissez une date après la clôture précédente (${fmtDate(prev)})`, 'bad'); return false; }
      const p = closingPlan(dt);
      if (!p.stats.sales && !p.stats.purchases && !p.stats.tx && !confirm('Rien à archiver jusqu\'à cette date. Clôturer quand même ?')) return false;
      if (!confirm(`Clôturer jusqu'au ${fmtDate(dt)} ?\n\n${p.stats.sales} vente(s), ${p.stats.purchases} achat(s) et ${p.stats.tx} mouvement(s) passeront en lecture seule.\nVous pourrez rouvrir la période plus tard (administrateur).`)) return false;
      db.closings.push({ id: uid(), createdAt: Date.now(), date: dt, note: f.note.trim(), by: (typeof currentUser !== 'undefined' && currentUser?.name) || '', stats: p.stats, wallets: p.wallets });
      commit(); toast(`Période clôturée jusqu'au ${fmtDate(dt)}`); go('#/closing');
    },
  });
}
function reopenClosing(id) {
  if (!isAdmin()) return toast('Action réservée aux administrateurs', 'warn');
  const c = byId(db.closings, id); if (!c) return;
  if (closingsSorted().pop()?.id !== id) return toast('Rouvrez d\'abord la clôture la plus récente', 'warn');
  if (!confirm(`Rouvrir la période clôturée au ${fmtDate(c.date)} ?\n\nLes achats, ventes et mouvements de cette période redeviennent visibles et modifiables.`)) return;
  db.closings = db.closings.filter((x) => x.id !== id);
  commit(); toast('Période rouverte'); go('#/closing');
}

function viewClosings() {
  const list = closingsSorted().reverse(), last = list[0];
  const admin = isAdmin();
  const card = (c) => {
    const s = c.stats || {}, from = closingFrom(c);
    return `<div class="card section">
      <div class="section-head"><h3>${icon('lock')} Clôture au ${fmtDate(c.date)}</h3><span class="muted small">${from ? `du ${fmtDate(from)} (exclu)` : 'depuis le début'}${c.by ? ` · par ${esc(c.by)}` : ''} · ${new Date(c.createdAt).toLocaleDateString(UI_LOCALE)}</span></div>
      ${c.note ? `<p class="small">${esc(c.note)}</p>` : ''}
      <div class="chips"><div class="chip">Ventes<b>${s.sales ?? '—'}</b></div><div class="chip">CA<b>${money(s.salesTotal || 0)}</b></div><div class="chip">Marge<b>${money(s.margin || 0)}</b></div><div class="chip">Achats<b>${s.purchases ?? '—'}</b></div><div class="chip">Total achats<b>${money(s.purchasesTotal || 0)}</b></div><div class="chip">Mouvements<b>${s.tx ?? '—'}</b></div></div>
      ${(c.wallets || []).length ? `<p class="small muted" style="margin:6px 0 4px">Soldes à la clôture</p><div class="chips">${c.wallets.map((w) => `<div class="chip">${esc(w.name)}<b class="${w.balance < 0 ? 'neg' : ''}">${money(w.balance)}</b></div>`).join('')}</div>` : ''}
      <div class="actions-row"><a class="btn primary" href="#/closing/${c.id}">${icon('eye')} Consulter</a><button class="btn" data-action="closingExport" data-id="${c.id}">${icon('download')} Excel</button>${admin && c === last ? `<button class="btn danger" data-action="reopenClosing" data-id="${c.id}">${icon('undo')} Rouvrir</button>` : ''}</div>
    </div>`;
  };
  const html = `
    <div class="card section"><h3>Trésorerie actuelle</h3>
      <div class="chips">${db.wallets.map((w) => { const b = walletBalance(w); return `<div class="chip">${esc(w.name)}<b class="${b < 0 ? 'neg' : ''}">${money(b)}</b></div>`; }).join('')}<div class="chip">Total<b>${money(sum(db.wallets, walletBalance))}</b></div></div>
      <p class="hint" style="margin-bottom:0">La clôture range les achats, ventes et mouvements passés en archives (lecture seule) : il ne reste que les portefeuilles et leurs soldes. ${admin ? '' : 'Seul un administrateur peut clôturer ou rouvrir une période.'}</p></div>
    ${list.length ? list.map(card).join('') : empty('archive', 'Aucune période clôturée.', admin ? `<button class="btn primary" data-action="newClosing">${icon('lock')} Clôturer une période</button>` : '')}`;
  return { title: 'Clôtures & archives', html, actions: admin ? `<button class="btn primary" data-action="newClosing">${icon('lock')}<span class="lbl">Clôturer</span></button>` : '' };
}

// Contenu archivé d'une clôture : ventes et achats soldés de la période, mouvements
function closingContent(c) {
  const from = closingFrom(c), docs = (kind) => db[KIND[kind].coll].filter((d) => inRange(d.date, from, c.date) && docClosed(kind, d)).sort(sortDesc);
  return { from, sale: docs('sale'), purchase: docs('purchase'), tx: db.transactions.filter((t) => inRange(t.date, from, c.date)).sort(sortDesc) };
}
function viewClosing(id) {
  const c = byId(db.closings, id);
  if (!c) return { title: 'Clôtures & archives', html: empty('archive', 'Clôture introuvable.', `<a class="btn" href="#/closing">${icon('back')} Retour</a>`) };
  ui.clTab ??= 'sale'; ui.clq ??= '';
  const C = closingContent(c);
  const tabs = [['sale', `Ventes (${C.sale.length})`], ['purchase', `Achats (${C.purchase.length})`], ['tx', `Mouvements (${C.tx.length})`]];
  const html = `
    <p class="hint" style="margin-top:0">${icon('lock')} Archives en lecture seule — ${C.from ? `du ${fmtDate(C.from)} (exclu) ` : 'depuis le début '}au ${fmtDate(c.date)}.${c.note ? ` ${esc(c.note)}` : ''}</p>
    <div class="toolbar">
      <select data-filter="clTab">${opts(tabs, ui.clTab)}</select>
      <input class="search" type="search" placeholder="Rechercher…" data-filter="clq" value="${esc(ui.clq)}">
    </div>
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.clq), tab = ui.clTab;
    if (tab === 'tx') {
      const rows = C.tx.filter((t) => !q || norm(`${t.category} ${txLabel(t)} ${t.partyType ? partyName(t.partyType, t.partyId) : ''} ${txWalletLabel(t)}`).includes(q));
      if (!rows.length) return empty('wallet', 'Aucun mouvement.');
      const enc = sum(rows.filter((t) => t.type === 'in'), (t) => num(t.amount)), dec = sum(rows.filter((t) => t.type === 'out'), (t) => num(t.amount));
      return `<div class="chips"><div class="chip">Entrées<b class="pos">+${money(enc)}</b></div><div class="chip">Sorties<b class="neg">−${money(dec)}</b></div><div class="chip">Net<b class="${enc - dec < 0 ? 'neg' : 'pos'}">${money(enc - dec)}</b></div></div>`
        + table(['Date', 'Type', 'Portefeuille', 'Catégorie', 'Libellé', 'Montant#'], rows.map((t) => {
          const [tl, tc] = TX_TYPES[t.type];
          return `<tr>${td('', fmtDate(t.date), 'td-main')}${td('Type', `<span class="badge ${tc}">${tl}</span>`)}${td('Portefeuille', esc(txWalletLabel(t)))}${td('Catégorie', esc(t.category || '—'))}
            ${td('Libellé', t.docType ? `<a href="#" data-action="viewDoc" data-kind="${t.docType}" data-id="${t.docId}">${esc(txLabel(t))}</a>` : esc(t.note || '—'))}${td('Montant', txAmount(t), 'num')}</tr>`;
        }));
    }
    const kind = tab, K = KIND[kind];
    const rows = C[kind].filter((d) => !q || norm(`${d.number} ${docPartyName(kind, d)} ${d.note} ${d.lines.map((l) => byId(db.products, l.productId)?.name).join(' ')}`).includes(q));
    if (!rows.length) return empty(kind === 'sale' ? 'cart' : 'truck', `Aucun${K.fem ? 'e' : ''} ${K.label.toLowerCase()} archivé${K.fem ? 'e' : ''}.`);
    const T = sum(rows, docTotal);
    return table(['N° / date', PARTY[K.party].label, 'Total#', ...(kind === 'sale' ? ['Marge#'] : []), 'Statut'], rows.map((d) => {
      const [s, cl] = docStatus(kind, d);
      return `<tr class="clickable" data-action="viewDoc" data-kind="${kind}" data-id="${d.id}">${td('', `${esc(d.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(d.date)}</span>`, 'td-main')}${td(PARTY[K.party].label, esc(docPartyName(kind, d)))}${td('Total', money(docTotal(d)), 'num')}${kind === 'sale' ? td('Marge', money(docMargin(d)), 'num') : ''}${td('Statut', `<span class="badge ${cl}">${s}</span>`)}</tr>`;
    }), `<tfoot><tr>${td('', `${rows.length} document(s)`, 'td-main')}${td('', '')}${td('Total', money(T), 'num')}${kind === 'sale' ? td('Marge', money(sum(rows, docMargin)), 'num') : ''}${td('', '')}</tr></tfoot>`);
  };
  return { title: `Clôture au ${fmtDate(c.date)}`, html, list, actions: `<a class="btn" href="#/closing">${icon('back')}<span class="lbl">Archives</span></a><button class="btn" data-action="closingExport" data-id="${c.id}" title="Ventes, achats, trésorerie et soldes dans un classeur">${icon('download')}<span class="lbl">Tout exporter</span></button>` };
}
function closingExport(id) {
  const c = byId(db.closings, id); if (!c) return;
  const C = closingContent(c);
  const docSheet = (kind, name) => ({ name, cols: [{ h: 'N°', t: 's' }, { h: 'Date', t: 'd' }, { h: PARTY[KIND[kind].party].label, t: 's' }, { h: 'Total', t: 'n' }, { h: 'Payé', t: 'n' }, ...(kind === 'sale' ? [{ h: 'Marge', t: 'n' }] : []), { h: 'Note', t: 's' }],
    rows: C[kind].map((d) => [d.number, d.date, docPartyName(kind, d), docTotal(d), docPaid(kind, d), ...(kind === 'sale' ? [round2(docMargin(d))] : []), d.note || '']),
    foot: ['Total', '', '', round2(sum(C[kind], docTotal)), round2(sum(C[kind], (d) => docPaid(kind, d))), ...(kind === 'sale' ? [round2(sum(C[kind], docMargin))] : []), ''] });
  exportXlsx(`clôture ${c.date}`, [
    docSheet('sale', 'Ventes'), docSheet('purchase', 'Achats'),
    { name: 'Trésorerie', cols: [{ h: 'Date', t: 'd' }, { h: 'Type', t: 's' }, { h: 'Portefeuille', t: 's' }, { h: 'Catégorie', t: 's' }, { h: 'Libellé', t: 's' }, { h: 'Montant', t: 'n' }],
      rows: C.tx.map((t) => [t.date, TX_TYPES[t.type][0], txWalletLabel(t), t.category || '', txLabel(t), t.type === 'out' ? -num(t.amount) : num(t.amount)]) },
    { name: 'Soldes', cols: [{ h: 'Portefeuille', t: 's' }, { h: `Solde au ${c.date}`, t: 'n' }], rows: (c.wallets || []).map((w) => [w.name, w.balance]) },
  ]);
}

/* ======================== Routes, menus, verrous ======================== */
ROUTES.auto = viewRecurring;
ROUTES.closing = (id) => (id ? viewClosing(id) : viewClosings());
{
  const nav = SECTIONS.resale.nav, at = nav.findIndex((x) => x[0] === 'expenses');
  nav.splice(at + 1, 0, ['auto', 'Opérations automatiques', 'repeat'], ['closing', 'Clôtures & archives', 'archive']);
  if (typeof chromeSection !== 'undefined') chromeSection = ''; // reconstruire le menu
  const baseTreso = ROUTES.treasury;
  ROUTES.treasury = (...a) => {
    const v = baseTreso(...a);
    v.actions = `${v.actions || ''}<a class="btn" href="#/auto" title="Opérations automatiques (salaire, loyer…)">${icon('repeat')}<span class="lbl">Automatiques</span></a><a class="btn" href="#/closing" title="Clôtures & archives">${icon('archive')}<span class="lbl">Clôtures</span></a>`;
    return v;
  };
}
{
  // Lecture seule pour ce qui est clôturé
  const docOf = (kind, id) => (KIND[kind] ? byId(db[KIND[kind].coll], id) : null);
  const guardDoc = (fn, idKey = 'id') => (d, ...r) => (docClosed(d.kind, docOf(d.kind, d[idKey])) ? lockMsg() : fn(d, ...r));
  const guardTx = (fn) => (d, ...r) => (txClosed(byId(db.transactions, d.id)) ? lockMsg() : fn(d, ...r));
  for (const k of ['editDoc', 'deleteDoc', 'newReturn']) ACTIONS[k] = guardDoc(ACTIONS[k]);
  ACTIONS.deleteReturn = guardDoc(ACTIONS.deleteReturn, 'doc');
  for (const k of ['editTx', 'deleteTx', 'deleteExpense']) ACTIONS[k] = guardTx(ACTIONS[k]);
}
Object.assign(ACTIONS, {
  newRec: (d) => recForm(null, d.type || 'in'),
  editRec: (d) => recForm(d.id),
  deleteRec: (d) => deleteRec(d.id),
  pauseRec: (d) => { const r = byId(db.recurrings, d.id); if (!r) return; r.paused = !r.paused; r.updatedAt = Date.now(); commit(); if (!r.paused) runRecurring(); toast(r.paused ? 'Opération suspendue' : 'Opération reprise'); },
  newClosing: () => closingForm(),
  reopenClosing: (d) => reopenClosing(d.id),
  closingExport: (d) => closingExport(d.id),
});

// Enregistrement automatique : au démarrage (après la 1re synchro), au retour sur l'appli, toutes les 15 min
setTimeout(() => runRecurring(), 2500);
setInterval(() => runRecurring(), 15 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') runRecurring(); });
if (typeof current !== 'undefined' && current) render();
