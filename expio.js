'use strict';
/* =====================================================================
   ReSale — import / export Excel des dépenses pour les espaces qui ne
   l'avaient pas encore : ReSale (page Dépenses) et Personnel (mouvements).
   (Fermes et Zakat ont leur propre import / export dans recover.js.)
   Utilise la lecture d'import.js (readTableFile, parseCsv, toTable,
   parseNumber, parseDateCell, autoMap, cellStr) et exportXlsx d'export.js.
   ===================================================================== */

/* ------------------------- Assistant d'import générique ------------------------- */
// cfg : { key, title, fields, intro, template: [[...]], optionsHtml(), readOpts(form), plan(table, map, opts),
//         apply(plan) → batch, undo(batch), cols: [titres], row(item) → [cellules html], see: '#/route' }
const ioLast = {};
function ioWizard(cfg) {
  openModal({
    title: cfg.title, wide: true, readOnly: true,
    body: `<p class="muted small">${cfg.intro}</p>
      <label class="dropzone" id="ioDrop">${icon('upload')}<b>Choisir un fichier</b><span class="muted small">ou le glisser ici · .xlsx, .csv</span>
        <input type="file" id="ioFile" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls" hidden></label>
      <p class="small" style="margin:14px 0 6px"><b>Ou collez des cellules copiées depuis Excel</b> (avec la ligne de titres) :</p>
      <textarea id="ioPaste" rows="5" placeholder="Sélectionnez les cellules dans Excel, Ctrl+C, puis collez ici (Ctrl+V)"></textarea>
      <div class="actions-row"><button type="button" class="btn" id="ioPasteGo">Analyser le texte collé</button>
        <button type="button" class="btn ghost" id="ioTpl">${icon('download')} Télécharger un modèle</button></div>`,
    onMount(form) {
      const next = (rows) => { try { ioMapping(cfg, toTable(rows)); } catch (e) { toast(e.message, 'bad'); } };
      const fromFile = async (file) => { if (!file) return; try { next(await readTableFile(file)); } catch (e) { toast(e.message || 'Fichier illisible', 'bad'); } };
      $('#ioFile', form).addEventListener('change', (e) => fromFile(e.target.files[0]));
      const drop = $('#ioDrop', form);
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); fromFile(e.dataTransfer.files[0]); });
      $('#ioPasteGo', form).onclick = () => { const t = $('#ioPaste', form).value; if (!t.trim()) return toast("Collez d'abord des cellules", 'warn'); next(parseCsv(t)); };
      $('#ioTpl', form).onclick = () => {
        const csv = '﻿' + cfg.template.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
        downloadFile(new File([csv], `modele-import-${cfg.key}.csv`, { type: 'text/csv' }));
      };
    },
  });
}
function ioMapping(cfg, table) {
  const fields = cfg.fields(), map = autoMap(fields, table.headers);
  let plan = null;
  openModal({
    title: `${cfg.title} — colonnes`, wide: true, submitLabel: 'Importer',
    footExtra: '<button type="button" class="btn ghost" id="ioBack">← Autre fichier</button>',
    body: `<p class="small muted">${table.rows.length} ligne(s) lue(s). Vérifiez à quelle colonne de votre fichier correspond chaque information :</p>
      <div class="map-grid">${fields.map((f) => `<label class="field"><span>${esc(f.label)}${f.req ? ' *' : ''}</span>
        <select data-map="${f.k}"><option value="">— aucune —</option>${table.headers.map((h, i) => `<option value="${i}" ${map[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="form-grid" style="margin-top:14px">${cfg.optionsHtml()}
        ${field('Date si la cellule est vide', inp('defaultDate', today(), 'type="date"'))}
        <label class="check full"><input type="checkbox" name="skipDup" checked> Ignorer les lignes déjà enregistrées (même date, montant et libellé)</label>
      </div>
      <div id="ioPreview"></div>`,
    onMount(form) {
      $('#ioBack', form).onclick = () => ioWizard(cfg);
      const refresh = () => {
        const m = {}; $$('[data-map]', form).forEach((s) => { if (s.value !== '') m[s.dataset.map] = Number(s.value); });
        const missing = fields.filter((f) => f.req && m[f.k] == null);
        const btn = $('button[type=submit]', form);
        if (missing.length) { plan = null; btn.disabled = true; $('#ioPreview', form).innerHTML = `<p class="neg small">Choisissez la colonne : ${missing.map((f) => esc(f.label)).join(', ')}</p>`; return; }
        const E = form.elements;
        plan = cfg.plan(table, m, { ...cfg.readOpts(E), defaultDate: E.defaultDate.value, skipDup: E.skipDup.checked });
        $('#ioPreview', form).innerHTML = ioPreview(cfg, plan);
        btn.textContent = `Importer ${plan.items.length} ligne(s)`; btn.disabled = !plan.items.length;
      };
      form.addEventListener('change', refresh);
      refresh();
    },
    onSubmit() {
      if (!plan || !plan.items.length) return false;
      ioLast[cfg.key] = cfg.apply(plan);
      commit();
      openModal({
        title: 'Import terminé', readOnly: true,
        body: `<div class="chips"><div class="chip">Lignes importées<b>${plan.items.length}</b></div><div class="chip">Total<b>${money(sum(plan.items, (x) => x.amount))}</b></div>${plan.newCats ? `<div class="chip">Catégories créées<b>${plan.newCats}</b></div>` : ''}</div>
          ${plan.errors.length ? `<p class="small neg">${plan.errors.length} ligne(s) ignorée(s) à cause d'erreurs.</p>` : ''}
          <p class="small">Les lignes importées restent modifiables normalement.</p>`,
        footExtra: `<button type="button" class="btn primary" data-action="go" data-href="${cfg.see}">Voir</button>
          <button type="button" class="btn danger" data-action="ioUndo" data-k="${cfg.key}">Annuler l'import</button>`,
      });
      return false;
    },
  });
}
function ioPreview(cfg, plan) {
  const list = (arr, cls) => (arr.length ? `<details class="imp-msgs ${cls}" ${cls === 'bad' ? 'open' : ''}><summary>${arr.length} ${cls === 'bad' ? 'ligne(s) ignorée(s)' : 'remarque(s)'}</summary><ul>${arr.slice(0, 50).map((e) => `<li>Ligne ${e.line} : ${esc(e.msg)}</li>`).join('')}${arr.length > 50 ? `<li>… et ${arr.length - 50} autre(s)</li>` : ''}</ul></details>` : '');
  return `<h3 style="margin-top:16px">Aperçu</h3>
    <div class="chips"><div class="chip">Lignes<b>${plan.items.length}</b></div><div class="chip">Total<b>${money(sum(plan.items, (x) => x.amount))}</b></div>${plan.newCats != null ? `<div class="chip">Nouvelles catégories<b>${plan.newCats}</b></div>` : ''}<div class="chip">Erreurs<b class="${plan.errors.length ? 'neg' : ''}">${plan.errors.length}</b></div></div>
    ${list(plan.errors, 'bad')}${list(plan.warnings, 'warn')}
    <div class="table-scroll"><table class="mini-tbl"><thead><tr>${cfg.cols.map((h) => `<th${h.endsWith('#') ? ' class="num"' : ''}>${esc(h.replace(/#$/, ''))}</th>`).join('')}</tr></thead><tbody>
    ${plan.items.slice(0, 30).map((x) => `<tr>${cfg.row(x).map((c, i) => `<td${cfg.cols[i].endsWith('#') ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>${plan.items.length > 30 ? `<p class="hint">… et ${plan.items.length - 30} autre(s)</p>` : ''}`;
}
// Ligne commune : date et montant
function ioDateAmount(r, get, line, o, errors, warnings) {
  const amount = round2(parseNumber(get(r, 'amount')));
  if (!Number.isFinite(amount) || amount <= 0) { if (r.some((c) => String(c).trim())) errors.push({ line, msg: `montant invalide « ${cellStr(get(r, 'amount'))} »` }); return null; }
  let date = parseDateCell(get(r, 'date'));
  if (date === null) { errors.push({ line, msg: `date illisible « ${cellStr(get(r, 'date'))} »` }); return null; }
  if (!date) { date = o.defaultDate || today(); warnings.push({ line, msg: `sans date : ${fmtDate(date)}` }); }
  return { date, amount };
}
const ioWallet = (name, fallback, line, warnings) => {
  const wn = cellStr(name);
  if (!wn) return fallback;
  const w = db.wallets.find((x) => norm(x.name) === norm(wn));
  if (w) return w.id;
  warnings.push({ line, msg: `portefeuille « ${wn} » inconnu : ${byId(db.wallets, fallback)?.name || '—'}` });
  return fallback;
};
const ioPeriodFields = (def = 'all') => `${field('Période', sel('period', [['all', 'Tout'], ['year', `Année ${today().slice(0, 4)}`], ['month', 'Un mois'], ['range', 'Du … au …']], def))}
  <div class="xp-month">${field('Mois', inp('month', today().slice(0, 7), 'type="month"'))}</div>
  <div class="xp-range">${field('Du', inp('from', `${today().slice(0, 4)}-01-01`, 'type="date"'))}${field('Au', inp('to', today(), 'type="date"'))}</div>`;
const ioPeriodMount = (form) => { const upd = () => { const p = form.elements.period.value; $('.xp-month', form).hidden = p !== 'month'; $('.xp-range', form).hidden = p !== 'range'; }; form.addEventListener('change', upd); upd(); };
function ioPeriod(f) {
  const y = today().slice(0, 4);
  return {
    ok: (d) => f.period === 'all' || (f.period === 'year' ? (d || '').startsWith(y) : f.period === 'month' ? (d || '').startsWith(f.month) : (!f.from || d >= f.from) && (!f.to || d <= f.to)),
    label: f.period === 'all' ? 'tout' : f.period === 'year' ? y : f.period === 'month' ? f.month : `${f.from}_${f.to}`,
  };
}

/* ------------------------------ ReSale : dépenses ------------------------------ */
const EXP_IO = {
  key: 'depenses', title: 'Importer des dépenses', see: '#/expenses',
  intro: 'Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par dépense (date, montant, catégorie, libellé…). Les colonnes sont reconnues automatiquement et vous pourrez les corriger. La catégorie peut être écrite en une colonne (« Loyer › Magasin ») ou en deux.',
  template: [['Date', 'Montant', 'Catégorie', 'Sous-catégorie', 'Libellé', 'Portefeuille'],
    ['01/12/2026', '35000', 'Loyer', '', 'Loyer décembre', ''],
    ['05/12/2026', '4200', 'Électricité / eau', '', 'Facture Sonelgaz', ''],
    ['10/12/2026', '1500', 'Transport', '', 'Livraison client', '']],
  fields: () => [
    { k: 'date', label: 'Date', syn: ['date', 'jour', 'date depense', 'le'] },
    { k: 'amount', label: 'Montant', req: true, syn: ['montant', 'somme', 'prix', 'total', 'amount', 'cout', 'depense', 'valeur', 'debit'] },
    { k: 'cat', label: 'Catégorie', syn: ['categorie', 'category', 'rubrique', 'poste', 'type', 'nature', 'famille'] },
    { k: 'sub', label: 'Sous-catégorie', syn: ['sous categorie', 'sous-categorie', 'sous rubrique'] },
    { k: 'note', label: 'Libellé / bénéficiaire', syn: ['libelle', 'description', 'detail', 'note', 'designation', 'objet', 'beneficiaire', 'fournisseur', 'motif', 'commentaire'] },
    { k: 'wallet', label: 'Portefeuille', syn: ['portefeuille', 'caisse', 'compte', 'paye avec', 'mode paiement', 'mode de paiement', 'banque'] },
  ],
  optionsHtml: () => `${field('Payé depuis (si pas de colonne)', sel('wallet', walletOpts(), db.wallets[0]?.id))}
    ${field('Lignes sans catégorie reconnue', sel('defaultCat', [['', 'Ne pas importer (erreur)'], ...expenseTopCats().map((c) => [c.id, c.name])], ''))}
    <label class="check full"><input type="checkbox" name="createCats" checked> Créer automatiquement les catégories inconnues</label>`,
  readOpts: (E) => ({ wallet: E.wallet.value, defaultCat: E.defaultCat.value, createCats: E.createCats.checked }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], created = [];
    const all = () => [...db.expenseCats, ...created];
    const find = (name, pid) => all().find((c) => (c.parentId || '') === pid && norm(c.name).trim() === norm(name).trim());
    const existing = new Set(db.transactions.filter(isExpense).map((t) => [t.date, round2(num(t.amount)), norm(t.note || '')].join('|')));
    table.rows.forEach((r, i) => {
      const line = i + 2, da = ioDateAmount(r, get, line, o, errors, warnings);
      if (!da) return;
      const names = [get(r, 'cat'), get(r, 'sub')].flatMap((n) => String(n || '').split(/\s*[>›»]\s*/)).map((n) => n.trim()).filter(Boolean).slice(0, 2);
      let cat = null, sub = null;
      if (names.length) {
        cat = find(names[0], '') || (names.length === 1 ? null : null) || matchExpenseCat(names[0]);
        if (!cat && names.length === 1) { const s = db.expenseCats.filter((c) => c.parentId && norm(c.name).trim() === norm(names[0]).trim()); if (s.length === 1) { sub = s[0]; cat = byId(db.expenseCats, s[0].parentId); } }
        if (!cat && o.createCats) { cat = { id: uid(), name: names[0], parentId: '', _new: true }; created.push(cat); }
        if (cat && names[1]) {
          sub = find(names[1], cat.id);
          if (!sub && o.createCats) { sub = { id: uid(), name: names[1], parentId: cat.id, _new: true }; created.push(sub); }
          if (!sub) warnings.push({ line, msg: `sous-catégorie « ${names[1]} » inconnue : ignorée` });
        }
      }
      if (!cat) {
        if (!o.defaultCat) { errors.push({ line, msg: names.length ? `catégorie inconnue « ${names.join(' › ')} »` : 'sans catégorie' }); return; }
        if (names.length) warnings.push({ line, msg: `catégorie « ${names.join(' › ')} » inconnue : classée dans ${byId(db.expenseCats, o.defaultCat)?.name}` });
        cat = byId(db.expenseCats, o.defaultCat); sub = null;
      }
      const note = cellStr(get(r, 'note'));
      const walletId = ioWallet(get(r, 'wallet'), o.wallet, line, warnings);
      if (!walletId) { errors.push({ line, msg: 'aucun portefeuille' }); return; }
      if (o.skipDup && existing.has([da.date, da.amount, norm(note)].join('|'))) { warnings.push({ line, msg: `déjà enregistrée (${fmtDate(da.date)}, ${moneyTxt(da.amount)}) : ignorée` }); return; }
      items.push({ line, ...da, cat, sub, note, walletId });
    });
    const used = new Set(items.flatMap((x) => [x.cat.id, x.sub?.id]));
    const newCats = created.filter((c) => used.has(c.id));
    return { items, errors, warnings, created: newCats, newCats: newCats.length };
  },
  apply(plan) {
    const b = { tx: [], cats: [] };
    for (const c of plan.created) {
      const sib = db.expenseCats.filter((x) => (x.parentId || '') === c.parentId);
      db.expenseCats.push({ id: c.id, name: c.name, parentId: c.parentId, order: Math.max(-1, ...sib.map((x) => x.order ?? 0)) + 1 });
      b.cats.push(c.id);
    }
    for (const x of plan.items) {
      addTx({ type: 'out', date: x.date, walletId: x.walletId, amount: x.amount, note: x.note, expCat: x.cat.id, expSub: x.sub?.id || '', category: expenseLabel(x.cat.id, x.sub?.id), imported: true });
      b.tx.push(db.transactions[db.transactions.length - 1].id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.tx);
    db.transactions = db.transactions.filter((t) => !ids.has(t.id));
    db.expenseCats = db.expenseCats.filter((c) => !b.cats.includes(c.id) || db.transactions.some((t) => t.expCat === c.id || t.expSub === c.id));
  },
  cols: ['Date', 'Catégorie', 'Libellé', 'Portefeuille', 'Montant#'],
  row: (x) => [fmtDate(x.date), `${esc(x.cat.name)}${x.sub ? ` › ${esc(x.sub.name)}` : ''}${x.cat._new || x.sub?._new ? ' <span class="badge ok">nouvelle</span>' : ''}`, esc(x.note || '—'), esc(byId(db.wallets, x.walletId)?.name || ''), money(x.amount)],
};

function expExportForm() {
  openModal({
    title: 'Exporter les dépenses vers Excel', submitLabel: 'Télécharger le fichier Excel',
    body: `<div class="form-grid">${ioPeriodFields()}</div>
      <p class="hint">Feuilles : dépenses (catégorie et sous-catégorie séparées), totaux par catégorie et par mois. Montants et dates sont de vrais nombres et dates Excel. Ce fichier peut être réimporté.</p>`,
    onMount: ioPeriodMount,
    onSubmit(f) {
      const P = ioPeriod(f);
      const rows = db.transactions.filter((t) => isExpense(t) && P.ok(t.date)).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
      const total = round2(sum(rows, (t) => num(t.amount)));
      const catN = (id) => byId(db.expenseCats, id)?.name || '';
      const sheets = [{
        name: 'Dépenses',
        cols: [{ h: 'Date', t: 'd' }, { h: 'Catégorie', t: 's' }, { h: 'Sous-catégorie', t: 's' }, { h: 'Libellé', t: 's' }, { h: 'Portefeuille', t: 's' }, { h: 'Montant', t: 'n' }],
        rows: rows.map((t) => [t.date, catN(t.expCat) || t.category || '', t.expSub ? catN(t.expSub) : '', t.note || '', byId(db.wallets, t.walletId)?.name || '', round2(num(t.amount))]),
        foot: [`${rows.length} dépense(s)`, '', '', '', 'Total', total],
      }];
      const catRows = [];
      for (const c of expenseTopCats()) {
        const l = rows.filter((t) => t.expCat === c.id); if (!l.length) continue;
        catRows.push([c.name, '', round2(sum(l, (t) => num(t.amount)))]);
        for (const s of expenseSubs(c.id)) { const ls = l.filter((t) => t.expSub === s.id); if (ls.length) catRows.push([`    ${s.name}`, 'Sous-catégorie', round2(sum(ls, (t) => num(t.amount)))]); }
      }
      sheets.push({ name: 'Par catégorie', cols: [{ h: 'Catégorie', t: 's' }, { h: 'Niveau', t: 's' }, { h: 'Montant', t: 'n' }], rows: catRows, foot: ['Total', '', total] });
      const months = [...new Set(rows.map((t) => t.date.slice(0, 7)))].sort();
      const tops = expenseTopCats().filter((c) => rows.some((t) => t.expCat === c.id));
      sheets.push({
        name: 'Par mois',
        cols: [{ h: 'Mois', t: 's' }, ...tops.map((c) => ({ h: c.name, t: 'n' })), { h: 'Total', t: 'n' }],
        rows: months.map((m) => { const l = rows.filter((t) => t.date.startsWith(m)); return [fmtMonth(m), ...tops.map((c) => round2(sum(l.filter((t) => t.expCat === c.id), (t) => num(t.amount)))), round2(sum(l, (t) => num(t.amount)))]; }),
        foot: ['Total', ...tops.map((c) => round2(sum(rows.filter((t) => t.expCat === c.id), (t) => num(t.amount)))), total],
      });
      exportXlsx(`depenses ${P.label}`, sheets);
    },
  });
}

/* ------------------------------ Personnel : mouvements ------------------------------ */
const STAFF_TYPE_SYN = {
  salary: ['salaire', 'paie', 'salary'], bonus: ['prime', 'bonus', 'gratification'], deduction: ['retenue', 'absence', 'deduction', 'penalite'],
  payment: ['paiement', 'paiement de salaire', 'versement', 'paye', 'payment'], advance: ['avance', 'credit', 'pret', 'acompte', 'avance credit'],
  repay: ['remboursement', 'remboursement de credit', 'rembourse', 'repay'], offset: ['credit retenu sur salaire', 'retenu sur salaire', 'compensation'],
};
function staffTypeOf(v) {
  const k = norm(cellStr(v)).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!k) return '';
  for (const [t, T] of Object.entries(STAFF_OPS)) if (norm(T.label).replace(/[^a-z0-9]+/g, ' ').trim() === k) return t;
  for (const [t, syn] of Object.entries(STAFF_TYPE_SYN)) if (syn.includes(k)) return t;
  for (const [t, syn] of Object.entries(STAFF_TYPE_SYN)) if (syn.some((s) => k.startsWith(s))) return t;
  return null;
}
const STAFF_IO = {
  key: 'personnel', title: 'Importer des mouvements du personnel', see: '#/staff-ops',
  intro: "Fichier Excel (.xlsx) ou CSV, avec une ligne de titres puis une ligne par opération : employé, opération (Salaire, Prime, Retenue, Paiement, Avance, Remboursement), date, montant… Les employés inconnus peuvent être créés.",
  template: [['Date', 'Employé', 'Opération', 'Mois', 'Montant', 'Note', 'Portefeuille'],
    ['30/11/2026', 'Karim Bensalem', 'Salaire', '11/2026', '45000', '', ''],
    ['02/12/2026', 'Karim Bensalem', 'Paiement', '', '45000', 'Salaire de novembre', ''],
    ['10/12/2026', 'Yacine Amrani', 'Avance', '', '10000', 'Avance', '']],
  fields: () => [
    { k: 'date', label: 'Date', syn: ['date', 'jour', 'le'] },
    { k: 'emp', label: 'Employé', req: true, syn: ['employe', 'nom', 'salarie', 'ouvrier', 'nom employe', 'nom et prenom', 'personne'] },
    { k: 'type', label: 'Opération', syn: ['operation', 'type', 'nature', 'mouvement', 'libelle operation'] },
    { k: 'month', label: 'Mois concerné', syn: ['mois', 'mois concerne', 'periode', 'month'] },
    { k: 'amount', label: 'Montant', req: true, syn: ['montant', 'somme', 'total', 'amount', 'valeur'] },
    { k: 'note', label: 'Note', syn: ['note', 'remarque', 'commentaire', 'detail', 'description', 'libelle'] },
    { k: 'wallet', label: 'Portefeuille', syn: ['portefeuille', 'caisse', 'compte', 'paye avec', 'mode paiement', 'banque'] },
  ],
  optionsHtml: () => `${field('Opération (si pas de colonne)', sel('defType', Object.entries(STAFF_OPS).map(([k, v]) => [k, v.label]), 'payment'))}
    ${field('Portefeuille (si pas de colonne)', sel('wallet', [['', 'Hors trésorerie'], ...walletOpts()], db.wallets[0]?.id))}
    <label class="check full"><input type="checkbox" name="createEmps" checked> Créer les employés inconnus</label>`,
  readOpts: (E) => ({ defType: E.defType.value, wallet: E.wallet.value, createEmps: E.createEmps.checked }),
  plan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const items = [], errors = [], warnings = [], newEmps = new Map();
    const existing = new Set(db.staffOps.map((x) => [x.employeeId, x.type, x.date, round2(num(x.amount))].join('|')));
    table.rows.forEach((r, i) => {
      const line = i + 2, da = ioDateAmount(r, get, line, o, errors, warnings);
      if (!da) return;
      const en = cellStr(get(r, 'emp'));
      if (!en) { errors.push({ line, msg: 'employé manquant' }); return; }
      let emp = db.employees.find((e) => nameKey(e.name) === nameKey(en)) || newEmps.get(nameKey(en));
      if (!emp) {
        if (!o.createEmps) { errors.push({ line, msg: `employé inconnu « ${en} »` }); return; }
        emp = { id: uid(), name: en, _new: true }; newEmps.set(nameKey(en), emp);
      }
      let type = m.type == null ? o.defType : staffTypeOf(get(r, 'type'));
      if (type === '') type = o.defType;
      if (!type) { errors.push({ line, msg: `opération inconnue « ${cellStr(get(r, 'type'))} »` }); return; }
      const T = STAFF_OPS[type];
      let month = '';
      if (T.month) {
        const mv = get(r, 'month');
        const d = typeof mv === 'number' ? parseDateCell(mv) : cellStr(mv);
        const mm = /^(\d{4})[-/.](\d{1,2})/.exec(d || '') || /^(\d{1,2})[-/.](\d{4})$/.exec(d || '');
        month = mm ? (mm[1].length === 4 ? `${mm[1]}-${mm[2].padStart(2, '0')}` : `${mm[2]}-${mm[1].padStart(2, '0')}`) : da.date.slice(0, 7);
      }
      const walletId = T.cash ? ioWallet(get(r, 'wallet'), o.wallet, line, warnings) : '';
      if (o.skipDup && !emp._new && existing.has([emp.id, type, da.date, da.amount].join('|'))) { warnings.push({ line, msg: `déjà enregistrée (${fmtDate(da.date)}, ${moneyTxt(da.amount)}) : ignorée` }); return; }
      items.push({ line, ...da, emp, type, month, note: cellStr(get(r, 'note')), walletId });
    });
    if (newEmps.size) warnings.unshift({ line: '—', msg: `${newEmps.size} nouvel(s) employé(s) : ${[...newEmps.values()].map((e) => e.name).join(', ')}` });
    return { items, errors, warnings, newEmps: [...newEmps.values()] };
  },
  apply(plan) {
    const b = { ops: [], emps: [] };
    for (const e of plan.newEmps) if (plan.items.some((x) => x.emp === e)) { db.employees.push({ id: e.id, createdAt: Date.now(), name: e.name, job: '', phone: '', salary: 0, salaryType: 'month', active: true, note: '' }); b.emps.push(e.id); }
    for (const x of plan.items) {
      const op = { id: uid(), createdAt: Date.now(), txId: '', employeeId: x.emp.id, type: x.type, date: x.date, month: x.month, amount: x.amount, note: x.note, imported: true };
      db.staffOps.push(op);
      syncOpTx(op, !!x.walletId, x.walletId);
      b.ops.push(op.id);
    }
    return b;
  },
  undo(b) {
    const ids = new Set(b.ops), tx = new Set(db.staffOps.filter((o) => ids.has(o.id) && o.txId).map((o) => o.txId));
    db.staffOps = db.staffOps.filter((o) => !ids.has(o.id));
    db.transactions = db.transactions.filter((t) => !tx.has(t.id));
    db.employees = db.employees.filter((e) => !b.emps.includes(e.id) || db.staffOps.some((o) => o.employeeId === e.id));
  },
  cols: ['Date', 'Employé', 'Opération', 'Trésorerie', 'Montant#'],
  row: (x) => [fmtDate(x.date), `${esc(x.emp.name)}${x.emp._new ? ' <span class="badge ok">nouveau</span>' : ''}`, `${esc(STAFF_OPS[x.type].label)}${x.month ? ` <span class="muted small">${fmtMonth(x.month)}</span>` : ''}`, esc(x.walletId ? byId(db.wallets, x.walletId)?.name || '' : '—'), money(x.amount)],
};

function staffExportForm() {
  openModal({
    title: 'Exporter le personnel vers Excel', submitLabel: 'Télécharger le fichier Excel',
    body: `<div class="form-grid">${ioPeriodFields()}</div>
      <p class="hint">Feuilles : mouvements (salaires, primes, retenues, paiements, avances, remboursements), soldes par employé et totaux par mois. Les mouvements peuvent être réimportés.</p>`,
    onMount: ioPeriodMount,
    onSubmit(f) {
      const P = ioPeriod(f);
      const ops = db.staffOps.filter((o) => P.ok(o.date)).sort(sortOps);
      const txW = (o) => (o.txId ? byId(db.wallets, byId(db.transactions, o.txId)?.walletId)?.name || '' : '');
      const sheets = [{
        name: 'Mouvements',
        cols: [{ h: 'Date', t: 'd' }, { h: 'Employé', t: 's' }, { h: 'Opération', t: 's' }, { h: 'Mois', t: 's' }, { h: 'Note', t: 's' }, { h: 'Portefeuille', t: 's' }, { h: 'Montant', t: 'n' }],
        rows: ops.map((o) => [o.date, empName(o.employeeId), STAFF_OPS[o.type]?.label || o.type, o.month ? `${o.month.slice(5)}/${o.month.slice(0, 4)}` : '', o.note || '', txW(o), round2(num(o.amount))]),
        foot: [`${ops.length} mouvement(s)`, '', '', '', '', '', ''],
      }];
      const emps = [...db.employees].sort(byName);
      sheets.push({
        name: 'Employés',
        cols: [{ h: 'Employé', t: 's' }, { h: 'Poste', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Salaire', t: 'n' }, { h: 'Type de salaire', t: 's' }, { h: 'Gagné', t: 'n' }, { h: 'Payé', t: 'n' }, { h: 'Reste à payer', t: 'n' }, { h: 'Crédit en cours', t: 'n' }],
        rows: emps.map((e) => { const b = empBalance(e.id); return [e.name, e.job || '', e.active === false ? 'Inactif' : 'Actif', num(e.salary), SALARY_TYPES[e.salaryType || 'month'], b.earned, b.paid, b.due, b.credit]; }),
        foot: ['Total', '', '', '', '', ...['earned', 'paid', 'due', 'credit'].map((k) => round2(sum(emps, (e) => empBalance(e.id)[k])))],
      });
      const months = [...new Set(ops.map((o) => o.date.slice(0, 7)))].sort();
      const types = Object.keys(STAFF_OPS).filter((t) => ops.some((o) => o.type === t));
      sheets.push({
        name: 'Par mois',
        cols: [{ h: 'Mois', t: 's' }, ...types.map((t) => ({ h: STAFF_OPS[t].label, t: 'n' }))],
        rows: months.map((m) => [fmtMonth(m), ...types.map((t) => round2(sum(ops.filter((o) => o.type === t && o.date.startsWith(m)), (o) => num(o.amount))))]),
        foot: ['Total', ...types.map((t) => round2(sum(ops.filter((o) => o.type === t), (o) => num(o.amount))))],
      });
      exportXlsx(`personnel ${P.label}`, sheets);
    },
  });
}

/* ------------------------------ Boutons des pages ------------------------------ */
const IO_CFG = { depenses: EXP_IO, personnel: STAFF_IO };
const ioBtns = (imp, exp) => `<button class="btn" data-action="${imp}" title="Importer depuis Excel / CSV">${icon('upload')}<span class="lbl">Importer</span></button><button class="btn" data-action="${exp}" title="Exporter vers Excel">${icon('download')}<span class="lbl">Excel</span></button>`;
function ioWrapRoute(name, imp, exp) {
  const base = ROUTES[name];
  if (!base) return;
  ROUTES[name] = (...a) => {
    const v = base(...a);
    if (v && typeof v === 'object') { v.noPageExport = true; v.actions = ioBtns(imp, exp) + (v.actions || ''); }
    return v;
  };
}
ioWrapRoute('expenses', 'expImport', 'expExport');
for (const r of ['staff', 'staff-emps', 'staff-ops']) ioWrapRoute(r, 'staffImport', 'staffExport');
Object.assign(ACTIONS, {
  expImport: () => ioWizard(EXP_IO),
  expExport: () => expExportForm(),
  staffImport: () => ioWizard(STAFF_IO),
  staffExport: () => staffExportForm(),
  ioUndo: (d) => {
    const cfg = IO_CFG[d.k], b = ioLast[d.k];
    if (!cfg || !b) return;
    if (!confirm("Annuler l'import ? Les lignes importées seront supprimées.")) return;
    cfg.undo(b); delete ioLast[d.k];
    closeModal(); commit(); toast('Import annulé');
  },
});
if (typeof current !== 'undefined' && current) render();
