/* ReSale — espaces « dépenses à récupérer » : Ferme et Zakat
   - Dépenses classées en catégories › sous-catégories › sous-sous-catégories (3 niveaux).
   - Les dépenses sont regroupées dans des « relevés » envoyés à celui qui rembourse
     (Ferme : caissier de l'entreprise IBN AOUF ; Zakat : l'association TAIBA JAMIA),
     qui les vérifie puis rembourse. Suivi : brouillon → envoyé → vérifié → remboursé (partiellement ou totalement).
   - Une dépense peut être payée « hors trésorerie » (argent personnel) ou depuis un portefeuille ;
     un remboursement peut être encaissé dans un portefeuille. */

function makeRecoverSpace(K) {
  const FARM_MAX_DEPTH = 3;
  /* ------------------------------ Plusieurs fermes ------------------------------ */
  // K.unitColl : l'espace gère plusieurs unités (fermes), chacune avec sa comptabilité :
  // ses dépenses, ses relevés, son caissier et ses remboursements. Les catégories sont communes.
  const MULTI = !!K.unitColl;
  const MAIN_UNIT = `${K.key}-main`; // les anciennes dépenses (sans unité) appartiennent à la première ferme
  const UNIT_PREF = `resale-${K.key}-unit`;
  function units() {
    if (!MULTI) return [];
    const c = db[K.unitColl];
    if (!c.length) { c.push({ id: MAIN_UNIT, createdAt: Date.now(), name: db.settings[`${K.key}Name`] || K.name, payer: db.settings[`${K.key}Payer`] || K.payer, note: '', active: true }); save(); }
    return c;
  }
  const unitOf = (x) => x?.unitId || MAIN_UNIT;
  const unitById = (id) => byId(units(), id);
  function curUnit() {
    const all = units(); let id = '';
    try { id = localStorage.getItem(UNIT_PREF) || ''; } catch {}
    return all.find((u) => u.id === id && u.active !== false) || all.find((u) => u.active !== false) || all[0];
  }
  const setUnit = (id) => { try { localStorage.setItem(UNIT_PREF, id); } catch {} };
  const inUnit = (x) => !MULTI || unitOf(x) === curUnit().id;
  const EX = () => (MULTI ? db[K.exps].filter(inUnit) : db[K.exps]);
  const RP = () => (MULTI ? db[K.reps].filter(inUnit) : db[K.reps]);
  const farmPayer = () => (MULTI ? curUnit().payer || K.payer : db.settings[`${K.key}Payer`] || K.payer);
  const farmName = () => (MULTI ? curUnit().name : db.settings[`${K.key}Name`] || K.name);
  const unitName = (x) => (MULTI ? unitById(unitOf(x))?.name || K.name : farmName());
  // Couleur de chaque ferme : choisie par l'utilisateur, sinon attribuée dans l'ordre de création
  const UNIT_COLORS = ['#2e7d32', '#1565c0', '#e65100', '#6a1b9a', '#00838f', '#c62828', '#6d4c41', '#ad1457', '#283593', '#827717'];
  const unitColor = (u) => (u && /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : UNIT_COLORS[Math.max(0, units().indexOf(u)) % UNIT_COLORS.length]);
  const unitColorOf = (x) => unitColor(unitById(unitOf(x)));
  const unitTag = (x) => `<span class="unit-tag" style="--u:${unitColorOf(x)}"><i></i>${esc(unitName(x))}</span>`;
  /* ---- Numérotation interne (N° FB-2026-0001) + QR code + justificatifs ---- */
  const REFS = !!K.refs && MULTI;
  const SMALLW = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'et', 'el', 'a', 'au', 'aux']);
  const autoPrefix = (name) => (norm(name).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !SMALLW.has(w)).map((w) => w[0]).join('').slice(0, 4).toUpperCase() || 'F');
  function unitPrefix(u) {
    if (u?.prefix) return u.prefix;
    const p = autoPrefix(u?.name || K.name);
    const same = units().filter((x) => (x.prefix ? x.prefix === p : autoPrefix(x.name) === p));
    const i = same.indexOf(u);
    return i > 0 ? `${p}${i + 1}` : p;
  }
  function nextRef(unitId, date) {
    const u = unitById(unitId), y = String(date || today()).slice(0, 4), pre = `${unitPrefix(u)}-${y}-`;
    let n = 0;
    for (const e of db[K.exps]) if (e.ref?.startsWith(pre)) n = Math.max(n, parseInt(e.ref.slice(pre.length), 10) || 0);
    if (u) { u.seq = { ...(u.seq || {}) }; n = Math.max(n, u.seq[y] || 0) + 1; u.seq[y] = n; } else n++;
    return pre + String(n).padStart(4, '0');
  }
  function ensureRefs() {
    if (!REFS) return false;
    const todo = db[K.exps].filter((e) => !e.ref).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
    for (const e of todo) e.ref = nextRef(unitOf(e), e.date);
    return todo.length > 0;
  }
  const refUrl = (e) => `${location.origin}${location.pathname}#/${K.key}-ref/${encodeURIComponent(e.ref)}`;
  const refTag = (e) => (REFS && e.ref ? `<span class="exp-ref">${esc(e.ref)}</span>` : '');
  const rcCount = (e) => (e.receipts || []).length;
  const rcTag = (e) => (rcCount(e) ? `<span class="rc-tag" title="${rcCount(e)} justificatif(s)">${icon('clip')}${rcCount(e) > 1 ? rcCount(e) : ''}</span>` : '');
  function labelHtml(d) {
    return `<div class="qr-label" style="--u:${d.color}">${qrSvg(d.url, 116)}<div class="ql-txt"><div class="ql-farm">${esc(d.farm)}</div><div class="ql-ref">${esc(d.ref)}</div><div class="ql-line">${esc(d.line)}</div><div class="ql-cat">${esc(d.cat)}</div>${d.sup ? `<div class="ql-cat">${esc(d.sup)}</div>` : ''}</div></div>`;
  }
  const labelData = (e) => ({ url: refUrl(e), ref: e.ref || '', farm: unitName(e), line: `${fmtDate(e.date)} · ${moneyTxt(e.amount)}`, cat: fcPath(e.catId), sup: e.supplier || '', color: unitColorOf(e) });
  // Une étiquette par page, au format exact de l'imprimante (tailles en mm)
  function labelOneHtml(d, [w, h]) {
    const row = LabelPrinter.layout(w, h) === 'row';
    const q = row ? Math.min(h - 4, w * 0.5) : Math.min(w - 4, h * 0.58), tw = row ? w - q - 5.5 : w - 4;
    const base = row ? Math.min(h, tw * 1.4) : Math.min(w * 0.7, (h - q - 3) / 0.62), f = (k) => `${(base * k).toFixed(2)}mm`;
    const rf = `${Math.min(base * 0.16, tw / (Math.max(4, d.ref.length) * 0.62)).toFixed(2)}mm`;
    return `<div class="qr-one${row ? '' : ' col'}" style="--u:${d.color};width:${w}mm;height:${h}mm">${qrSvg(d.url, 100).replace('width="100" height="100"', `style="width:${q.toFixed(2)}mm;height:${q.toFixed(2)}mm"`)}<div class="ql-txt"><div class="ql-farm" style="font-size:${f(0.1)}">${esc(d.farm)}</div><div class="ql-ref" style="font-size:${rf}">${esc(d.ref)}</div><div style="font-size:${Math.min(base * 0.09, tw / (Math.max(8, d.line.length) * 0.5)).toFixed(2)}mm">${esc(d.line)}</div><div class="ql-cat" style="font-size:${f(0.08)}">${esc(d.cat)}</div>${d.sup ? `<div class="ql-cat" style="font-size:${f(0.08)}">${esc(d.sup)}</div>` : ''}</div></div>`;
  }
  let lpBusy = false;
  async function printLabels(list, { test = false } = {}) {
    if (!list.length) return toast('Aucune dépense', 'warn');
    if (!test && ensureRefs()) save();
    const c = LabelPrinter.cfg(), prof = LabelPrinter.profile(c), copies = Math.min(5, Math.max(1, parseInt(c.copies, 10) || 1));
    const data = list.map((e) => (test ? e : labelData(e)));
    if (prof.out === 'pc') {
      if (lpBusy) return toast('Impression en cours…', 'warn');
      lpBusy = true;
      try {
        let n = 0;
        for (const d of data) { await LabelPrinter.pcPrint(d, prof, copies); n += copies; }
        toast(`${n} étiquette(s) envoyée(s) à ${prof.printer}`);
      } catch (err) { toast(`Impression impossible : ${err?.message || err}`, 'bad'); }
      finally { lpBusy = false; }
      return;
    }
    if (prof.out === 'bt') {
      if (lpBusy) return toast('Impression en cours…', 'warn');
      lpBusy = true;
      try {
        if (!LabelPrinter.isConnected()) toast('Connexion à l\'imprimante…');
        let n = 0;
        for (const d of data) for (let k = 0; k < copies; k++) { await LabelPrinter.btPrint(d); n++; }
        toast(`${n} étiquette(s) envoyée(s) à ${LabelPrinter.cfg().btName || 'l\'imprimante'}`);
      } catch (err) {
        if (err?.name === 'NotFoundError') toast('Aucune imprimante choisie', 'warn');
        else toast(`Impression impossible : ${err?.message || err}`, 'bad');
      } finally { lpBusy = false; }
      return;
    }
    const sz = LabelPrinter.size(prof);
    const many = data.flatMap((d) => Array(copies).fill(d));
    $('#print').innerHTML = sz ? `<div class="qr-roll">${many.map((d) => labelOneHtml(d, sz)).join('')}</div>` : `<div class="p-page qr-sheet">${many.map((d) => labelHtml(d)).join('')}</div>`;
    let st = document.getElementById('lp-page');
    if (sz) { if (!st) { st = document.createElement('style'); st.id = 'lp-page'; document.head.append(st); } st.textContent = `@page { size: ${sz[0]}mm ${sz[1]}mm; margin: 0; }`; } else st?.remove();
    setTimeout(() => window.print(), 60);
  }
  window.addEventListener('afterprint', () => document.getElementById('lp-page')?.remove());
  function printerForm(o = {}) {
    const bt = !!navigator.bluetooth;
    const kiosk = `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --app=${location.origin}${location.pathname}`;
    const sample = { url: `${location.origin}${location.pathname}#/${K.key}-ref/TEST`, ref: `${unitPrefix(curUnit())}-${today().slice(0, 4)}-0000`, farm: farmName(), line: `${fmtDate(today())} · ${moneyTxt(1234.5)}`, cat: 'Étiquette de test', sup: '', color: unitColor(curUnit()) };
    const c0 = LabelPrinter.cfg();
    openModal({
      title: 'Profils d\'imprimante',
      body: `<p class="hint lp-intro">La taille des étiquettes de chaque imprimante. Mettez la même taille que dans les réglages de l'imprimante. Le ticket s'adapte : large → QR à gauche, haut → QR en haut. Gardé sur cet appareil.</p>
      <div class="lp-list" id="lpList"></div>
      <h3 class="lp-edt" id="lpEdTitle"></h3>
      <div class="form-grid">
        ${field('Nom', inp('pname', '', 'maxlength="40" placeholder="ex. Xprinter 45×35"'), 'full')}
        <div class="full lp-wh">${field('Largeur (mm)', numInp('pw', '', 'min="10" max="300"'))}${field('Hauteur (mm)', numInp('ph', '', 'min="10" max="300"'))}<button type="button" class="btn lp-swap" id="lpSwap" title="Inverser largeur et hauteur">⇄</button></div>
        ${field('Imprimante', sel('pout', LabelPrinter.OUTS, 'system'), 'full')}
        <div class="full lp-bt"><div class="lp-status"><span id="lpState">${LabelPrinter.isConnected() ? `Connectée : <b>${esc(c0.btName)}</b>` : c0.btName ? `Dernière imprimante : <b>${esc(c0.btName)}</b> (se reconnecte à l'impression)` : 'Aucune imprimante connectée'}</span>
          <button type="button" class="btn sm" id="lpConnect" ${bt ? '' : 'disabled'}>${icon('swap')} Connecter une imprimante</button></div>
          ${bt ? '' : '<p class="banner warn"><span>Le Bluetooth web n\'est pas disponible dans ce navigateur. Utilisez Chrome ou Edge (Android ou PC).</span></p>'}
          <div class="lp-usb"><span><b>Imprimante branchée en USB sur ce PC ?</b> La recherche Bluetooth ne la trouvera pas.</span><button type="button" class="btn sm primary" id="lpToPc">${icon('print')} Utiliser l'imprimante USB de ce PC</button></div></div>
        <div class="full lp-pc">
          <div class="lp-row2">${field('Imprimante Windows', sel('pprinter', [], ''))}<button type="button" class="btn lp-swap" id="lpRefresh" title="Rechercher les imprimantes">↻</button></div>
          <div class="lp-row2">${field('Langage', sel('plang', [['tspl', 'TSPL — étiquettes (Xprinter, TSC…)'], ['escpos', 'ESC/POS — tickets de caisse'], ['driver', 'Pilote Windows (autres imprimantes)']], 'tspl'))}<span class="lp-gapf">${field('Espace entre étiquettes (mm)', numInp('pgap', 2, 'min="0" max="20"'))}</span></div>
          <div class="lp-status"><span id="lpPcState"></span></div></div>
        <div class="full lp-off"><div class="lp-row2">${field('Décalage horizontal (mm)', numInp('pox', 0, 'min="-15" max="15" step="0.5"'))}${field('Décalage vertical (mm)', numInp('poy', 0, 'min="-15" max="15" step="0.5"'))}</div>
          <span class="hint">Si l'impression sort décalée : négatif = vers la gauche / le haut, positif = vers la droite / le bas. Ex. texte coupé à droite → −3.</span></div>
        <div class="full lp-prev-wrap"><span class="hint" id="lpPrevTxt"></span><div class="lp-prev" id="lpPrev"></div></div>
        <div class="full lp-acts"><button type="button" class="btn" id="lpNew">${icon('plus')} Nouveau profil</button><button type="button" class="btn danger ghost" id="lpDel">${icon('trash')}</button><span class="spacer"></span><button type="button" class="btn primary" id="lpSave">✓ Enregistrer le profil</button></div>
      </div>
      <div class="form-grid lp-gen">
        ${field('Copies par étiquette', numInp('copies', c0.copies, 'min="1" max="5" step="1"'))}
        <label class="check full"><input type="checkbox" name="auto" ${c0.auto ? 'checked' : ''}> Imprimer l'étiquette automatiquement à l'enregistrement d'une nouvelle dépense</label>
      </div>
      <div class="lp-sys lp-help"><b>Impression sans fenêtre sur PC :</b> la fenêtre d'impression du navigateur ne peut pas être supprimée par un site. Pour imprimer directement sur l'imprimante par défaut de Windows, ouvrez l'application avec ce raccourci (Chrome fermé avant) :
        <code id="lpKiosk">${esc(kiosk)}</code><button type="button" class="btn sm" id="lpCopy">${icon('archive')} Copier</button>
        <span class="hint">Mettez l'imprimante d'étiquettes comme imprimante par défaut de Windows, avec la même taille de papier que le profil. Pour Edge, remplacez le chemin par celui de msedge.exe.</span></div>
      <div class="lp-pc lp-help"><b>Imprimante branchée sur ce PC :</b> lancez une fois <b>imprimante-relais.cmd</b> (dans le dossier ReSale) et laissez sa fenêtre ouverte, réduite. ReSale voit alors les imprimantes de Windows et imprime directement, sans fenêtre, à la taille du profil.
        <span class="hint">Pour qu'il démarre avec Windows : touches Windows + R → <code>shell:startup</code> → mettez-y un raccourci vers imprimante-relais.cmd. Si Chrome demande l'accès aux appareils du réseau local, acceptez.</span></div>
      <div class="lp-bt lp-help"><b>Bluetooth :</b> imprimantes thermiques ESC/POS en Bluetooth basse consommation. Choisissez-la une fois avec « Connecter » ; ensuite le bouton Étiquette imprime directement, sans fenêtre, à la taille du profil.</div>`,
      submitLabel: 'Enregistrer et fermer',
      footExtra: `<button type="button" class="btn" id="lpTest">${icon('print')} Imprimer un test</button>`,
      onMount(form) {
        const dlg = form.closest('dialog'), q = (s) => dlg.querySelector(s);
        let editId = LabelPrinter.profiles().some((x) => x.id === o.id) ? o.id : LabelPrinter.profile().id;
        modal.addEventListener('close', () => { if (/^#\/settings/.test(location.hash)) setTimeout(render, 0); }, { once: true }); // la carte des Paramètres se met à jour
        const list = () => LabelPrinter.profiles();
        const put = (l, active) => LabelPrinter.setCfg({ profiles: l, ...(active ? { active } : {}) });
        const desc = (p) => (p.out === 'a4' ? 'planche A4' : `${p.w} × ${p.h} mm · ${LabelPrinter.orient(p.w, p.h)}`);
        const outName = (p) => (p.out === 'bt' ? 'Bluetooth direct' : p.out === 'a4' ? 'Planche A4' : p.out === 'pc' ? `PC : ${p.printer || '?'}` : 'Fenêtre d\'impression');
        let printers = null, wantPrinter = '';
        const fillPrinters = () => {
          const names = (printers || []).map((x) => x.name);
          if (wantPrinter && !names.includes(wantPrinter)) names.unshift(wantPrinter);
          form.pprinter.innerHTML = names.length ? names.map((n) => `<option value="${esc(n)}">${esc(n)}${(printers || []).find((x) => x.name === n)?.default ? ' (par défaut)' : ''}</option>`).join('') : '<option value="">— aucune —</option>';
          form.pprinter.value = wantPrinter || (printers || []).find((x) => LabelPrinter.guessLang(x.name) === 'tspl')?.name || (printers || []).find((x) => x.default)?.name || names[0] || '';
          if (!wantPrinter) form.plang.value = LabelPrinter.guessLang(form.pprinter.value);
          gapShow();
        };
        const refresh = async () => {
          const st = q('#lpPcState');
          st.textContent = 'Recherche des imprimantes du PC…';
          try { printers = await LabelPrinter.pcPrinters(); st.innerHTML = `Relais actif : <b>${printers.length}</b> imprimante(s) trouvée(s)`; }
          catch (err) { printers = []; if (err.code === 'LNA') st.innerHTML = `<span>${lnaHelp()}</span>`; else st.textContent = err.message; }
          fillPrinters();
        };
        const gapShow = () => { q('.lp-gapf').hidden = form.plang.value !== 'tspl'; };
        const renderList = () => {
          const act = LabelPrinter.profile().id;
          q('#lpList').innerHTML = list().map((p) => `<div class="lp-item${p.id === act ? ' on' : ''}${p.id === editId ? ' ed' : ''}" data-id="${p.id}">
            <label class="lp-use"><input type="radio" name="lpActive" value="${p.id}" ${p.id === act ? 'checked' : ''}> <span>${p.id === act ? 'Utilisé' : 'Utiliser'}</span></label>
            <div class="lp-name"><b>${esc(p.name)}</b><small>${esc(outName(p))}</small></div>
            <span class="lp-dim">${esc(desc(p))}</span>
            <button type="button" class="icon-btn lp-edit" data-id="${p.id}" title="Modifier">${icon('edit')}</button></div>`).join('');
        };
        const vals = () => ({ name: form.pname.value.trim(), w: Math.round(parseFloat(form.pw.value) * 10) / 10, h: Math.round(parseFloat(form.ph.value) * 10) / 10, out: form.pout.value,
          ...(['pc', 'bt'].includes(form.pout.value) ? { ox: Math.min(15, Math.max(-15, parseFloat(form.pox.value) || 0)), oy: Math.min(15, Math.max(-15, parseFloat(form.poy.value) || 0)) } : {}),
          ...(form.pout.value === 'pc' ? { printer: form.pprinter.value, lang: form.plang.value, gap: Math.min(20, Math.max(0, parseFloat(form.pgap.value) || 0)) } : {}) });
        const show = () => {
          const o = form.pout.value;
          dlg.querySelectorAll('.lp-bt').forEach((x) => (x.hidden = o !== 'bt'));
          dlg.querySelectorAll('.lp-sys').forEach((x) => (x.hidden = o === 'bt' || o === 'pc'));
          dlg.querySelectorAll('.lp-pc').forEach((x) => (x.hidden = o !== 'pc'));
          q('.lp-off').hidden = !['pc', 'bt'].includes(o);
          if (o === 'pc' && !printers) refresh();
          q('.lp-wh').hidden = o === 'a4';
          preview();
        };
        const preview = () => {
          const v = vals(), box = q('#lpPrev'), t = q('#lpPrevTxt');
          if (v.out === 'a4') { box.innerHTML = ''; t.textContent = 'Planche A4 : 24 étiquettes par feuille.'; return; }
          if (!(v.w >= 10 && v.h >= 10)) { box.innerHTML = ''; t.textContent = ''; return; }
          const p = { w: v.w, h: v.h, ox: v.ox, oy: v.oy }, cv = LabelPrinter.shifted(sample, p, ...LabelPrinter.dotsOf(p));
          const k = Math.min(260 / v.w, 150 / v.h);
          cv.style.width = `${Math.round(v.w * k)}px`; cv.style.height = `${Math.round(v.h * k)}px`;
          box.replaceChildren(cv);
          t.textContent = `Aperçu ${v.w} × ${v.h} mm — ${LabelPrinter.layout(v.w, v.h) === 'row' ? 'QR à gauche' : 'QR en haut'}`;
        };
        const load = (id) => {
          const p = list().find((x) => x.id === id);
          editId = p ? p.id : null;
          q('#lpEdTitle').textContent = p ? `Modifier « ${p.name} »` : 'Nouveau profil';
          form.pname.value = p ? p.name : '';
          form.pw.value = p ? p.w : 50; form.ph.value = p ? p.h : 30;
          form.pout.value = p ? p.out : (['bt', 'pc'].includes(LabelPrinter.profile().out) ? LabelPrinter.profile().out : 'system');
          wantPrinter = p?.printer || ''; form.plang.value = p?.lang || 'tspl'; form.pgap.value = p?.gap ?? 2; form.pox.value = p?.ox ?? 0; form.poy.value = p?.oy ?? 0;
          if (printers) fillPrinters(); else gapShow();
          q('#lpDel').hidden = !p || list().length < 2;
          renderList(); show();
          if (!p) form.pname.focus();
        };
        const saveProfile = (quiet) => {
          const v = vals();
          if (!v.name) { if (!quiet) { toast('Donnez un nom au profil', 'warn'); form.pname.focus(); } return false; }
          if (v.out !== 'a4' && !(v.w >= 10 && v.w <= 300 && v.h >= 10 && v.h <= 300)) { if (!quiet) toast('Largeur et hauteur : entre 10 et 300 mm', 'warn'); return false; }
          if (v.out === 'a4') { v.w = 210; v.h = 297; }
          if (v.out === 'pc' && !v.printer) { if (!quiet) toast('Choisissez l\'imprimante Windows (lancez le relais si la liste est vide)', 'warn'); return false; }
          const l = list().map((x) => ({ ...x }));
          const i = l.findIndex((x) => x.id === editId);
          if (i >= 0) l[i] = { ...l[i], ...v };
          else { editId = `p${Date.now().toString(36)}`; l.push({ id: editId, ...v }); }
          put(l, i >= 0 ? null : editId);
          return true;
        };
        q('#lpList').addEventListener('change', (e) => { if (e.target.name === 'lpActive') { put(list(), e.target.value); load(e.target.value); toast(`Profil utilisé : ${LabelPrinter.profile().name}`); } });
        q('#lpList').addEventListener('click', (e) => { const b = e.target.closest('.lp-edit'); if (b) load(b.dataset.id); });
        q('#lpSwap').addEventListener('click', () => { const w = form.pw.value; form.pw.value = form.ph.value; form.ph.value = w; preview(); });
        q('#lpNew').addEventListener('click', () => load(null));
        q('#lpDel').addEventListener('click', () => {
          const p = list().find((x) => x.id === editId);
          if (!p || list().length < 2 || !confirm(`Supprimer le profil « ${p.name} » ?`)) return;
          const l = list().filter((x) => x.id !== editId);
          put(l, LabelPrinter.profile().id === editId ? l[0].id : null);
          load(LabelPrinter.profile().id); toast('Profil supprimé');
        });
        q('#lpSave').addEventListener('click', () => { if (saveProfile()) { load(editId); toast('Profil enregistré'); } });
        ['pw', 'ph', 'pox', 'poy'].forEach((n) => form[n].addEventListener('input', preview));
        form.pout.addEventListener('change', show);
        form.pprinter.addEventListener('change', () => { wantPrinter = form.pprinter.value; form.plang.value = LabelPrinter.guessLang(wantPrinter); gapShow(); });
        form.plang.addEventListener('change', gapShow);
        q('#lpRefresh').addEventListener('click', refresh);
        q('#lpConnect')?.addEventListener('click', async () => {
          const stEl = q('#lpState');
          try { stEl.textContent = 'Recherche…'; const name = await LabelPrinter.btConnect(true); stEl.innerHTML = `Connectée : <b>${esc(name)}</b>`; toast(`Imprimante connectée : ${name}`); }
          catch (err) {
            const m = String(err?.message || err);
            const msg = err?.name === 'NotFoundError' ? (/adapter|globally disabled|not available/i.test(m) ? 'Bluetooth éteint ou absent sur cet appareil' : 'Aucune imprimante Bluetooth choisie (une imprimante USB n\'apparaît pas ici)')
              : err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'Accès au Bluetooth refusé par le navigateur'
              : /adapter|not available/i.test(m) ? 'Bluetooth éteint ou absent sur cet appareil' : `Échec : ${m}`;
            stEl.textContent = msg; toast(msg, 'warn');
          }
        });
        q('#lpToPc').addEventListener('click', () => {
          form.pout.value = 'pc'; show();
          if (!form.pname.value.trim() || /bluetooth|ticket \d+ mm/i.test(form.pname.value)) form.pname.value = 'Imprimante USB';
          toast('Choisissez l\'imprimante dans la liste, puis « Enregistrer le profil »');
        });
        q('#lpCopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(kiosk); toast('Raccourci copié'); } catch { toast('Copie impossible : sélectionnez le texte', 'warn'); } });
        const keepGen = () => LabelPrinter.setCfg({ copies: Math.min(5, Math.max(1, parseInt(form.copies.value, 10) || 1)), auto: form.auto.checked });
        q('#lpTest').addEventListener('click', () => {
          if (!saveProfile()) return;
          if (LabelPrinter.profile().id !== editId) put(list(), editId);
          keepGen(); load(editId); printLabels([sample], { test: true });
        });
        form._lpSave = () => saveProfile();
        load(o.new ? null : editId);
      },
      onSubmit(f, form) {
        if (!form._lpSave()) return false;
        LabelPrinter.setCfg({ copies: Math.min(5, Math.max(1, parseInt(f.copies, 10) || 1)), auto: f.auto === 'on' });
        toast(`Imprimante : ${LabelPrinter.profile().name} (sur cet appareil)`);
        if (/^#\/settings/.test(location.hash)) setTimeout(render, 50);
      },
    });
  }
  // Justificatifs : fichiers dans IndexedDB (sur l'appareil), la liste {id, name, type, size} dans la dépense
  async function rcAdd(files, list) {
    try { navigator.storage?.persist?.(); } catch {}
    for (const file of files) {
      if (!/^image\//.test(file.type) && file.type !== 'application/pdf') { toast(`${file.name} : seulement des photos ou des PDF`, 'warn'); continue; }
      if (file.size > 15e6) { toast(`${file.name} : trop gros (15 Mo maximum)`, 'warn'); continue; }
      const blob = await compressImage(file);
      const conv = blob !== file;
      const meta = { id: uid(), name: conv ? `${(file.name || 'photo').replace(/\.[^.]+$/, '')}.jpg` : file.name || 'justificatif', type: blob.type || file.type, size: blob.size, at: Date.now() };
      try { await fileStore.put({ ...meta, space: K.key, blob }); } catch { toast("Impossible d'enregistrer le justificatif (stockage plein ?)", 'bad'); continue; }
      list.push(meta);
    }
  }
  async function rcRender(box, list, editable) {
    box.innerHTML = list.length ? list.map((m) => `<div class="rc-item"><button type="button" class="rc-open ${m.type === 'application/pdf' ? 'pdf' : ''}" data-fid="${m.id}" title="${esc(m.name)}">${m.type === 'application/pdf' ? `${icon('file')}<span>PDF</span>` : ''}</button>${editable ? `<button type="button" class="rc-del" data-fid="${m.id}" aria-label="Retirer" title="Retirer">×</button>` : ''}</div>`).join('') : '<span class="muted small">Aucun justificatif.</span>';
    for (const m of list) {
      const el = box.querySelector(`.rc-open[data-fid="${m.id}"]`); if (!el) continue;
      const f = await fileStore.get(m.id).catch(() => null);
      if (!f) { el.classList.add('missing'); el.innerHTML = '<span>absent sur cet appareil</span>'; continue; }
      if (m.type.startsWith('image/')) { el.style.backgroundImage = `url(${URL.createObjectURL(f.blob)})`; el.classList.add('img'); }
    }
  }
  async function rcOpen(id, title = '') {
    const f = await fileStore.get(id).catch(() => null);
    if (!f) return toast('Ce justificatif a été ajouté sur un autre appareil', 'warn');
    const url = URL.createObjectURL(f.blob);
    const v = document.createElement('dialog'); v.className = 'rc-viewer';
    v.innerHTML = `<div class="rc-v-bar"><b>${esc(title || f.name)}</b><span><a class="btn sm" href="${url}" download="${esc(f.name)}">${icon('download')} Enregistrer</a> <button type="button" class="btn sm" data-x>${icon('x')} Fermer</button></span></div>${f.type === 'application/pdf' ? `<iframe src="${url}" title="${esc(f.name)}"></iframe>` : `<img src="${url}" alt="${esc(f.name)}">`}`;
    document.body.append(v);
    const close = () => { v.close(); v.remove(); URL.revokeObjectURL(url); };
    v.addEventListener('click', (ev) => { if (ev.target === v || ev.target.closest('[data-x]') || ev.target.tagName === 'IMG') close(); });
    v.addEventListener('cancel', (ev) => { ev.preventDefault(); close(); });
    v.showModal();
  }
  const rcDrop = (list) => list.forEach((m) => fileStore.del(m.id).catch(() => {}));
  // Ménage : fichiers orphelins (ajoutés puis jamais enregistrés), au plus une fois par jour
  if (REFS) setTimeout(async () => {
    try {
      const k = `resale-${K.key}-rcgc`, last = +localStorage.getItem(k) || 0;
      if (Date.now() - last < 864e5 || !db[K.exps].length) return;
      localStorage.setItem(k, String(Date.now()));
      const used = new Set(COLLS.flatMap((c) => db[c] || []).flatMap((r) => (r.receipts || []).map((m) => m.id)));
      for (const f of await fileStore.all()) if (f.space === K.key && !used.has(f.id) && Date.now() - (f.at || 0) > 7 * 864e5) await fileStore.del(f.id);
    } catch {}
  }, 8000);

  function unitBar() {
    if (!MULTI) return '';
    const act = units().filter((u) => u.active !== false), cur = curUnit();
    return `<div class="unit-hero" style="--u:${unitColor(cur)}">
      <div class="unit-hero-main">${icon(SECTIONS[K.key].icon)}<div class="unit-hero-txt"><div class="unit-hero-k">Ferme</div><h2>${esc(cur.name)}</h2><div class="unit-hero-sub">Remboursée par ${esc(cur.payer || K.payer)}${cur.note ? ` · ${esc(cur.note)}` : ''}</div></div>
        <a class="unit-hero-link" href="#/${K.key}-units">${act.length > 1 ? 'Toutes les fermes' : '+ Ajouter une ferme'}</a></div>
      ${act.length > 1 ? `<div class="unit-switch">${act.map((u) => `<button type="button" data-action="${K.key}Unit" data-id="${u.id}" class="unit-chip ${u.id === cur.id ? 'on' : ''}" style="--c:${unitColor(u)}"><i></i>${esc(u.name)}</button>`).join('')}</div>` : ''}
    </div>`;
  }

  /* ------------------------------ Catégories ------------------------------ */
  const FARM_DEFAULT_CATS = [
    ['Alimentation animaux', [['Aliment bétail', ['Orge', 'Son', 'Foin / paille', 'Concentré']], ['Aliment volaille', []], ['Eau & abreuvement', []]]],
    ['Santé animale', [['Vétérinaire', ['Visites', 'Médicaments', 'Vaccins']], ['Hygiène & désinfection', []]]],
    ['Main-d\'œuvre', [['Ouvriers journaliers', []], ['Gardien', []], ['Repas ouvriers', []]]],
    ['Cultures', [['Semences & plants', []], ['Engrais', []], ['Traitements', []], ['Irrigation', []]]],
    ['Énergie & carburant', [['Gasoil', []], ['Électricité', []], ['Gaz', []]]],
    ['Matériel & entretien', [['Réparations', ['Tracteur', 'Pompe', 'Bâtiments']], ['Pièces de rechange', []], ['Outillage', []]]],
    ['Transport', [['Location camion', []], ['Frais de route', []]]],
    ['Achats d\'animaux', [['Bovins', []], ['Ovins', []], ['Volailles', []]]],
    ['Divers', []],
  ];
  const DEFAULT_CATS = K.cats || FARM_DEFAULT_CATS;
  // Identifiants fixes : deux appareils qui créent les catégories par défaut créent les mêmes (pas de doublons à la synchro)
  const slugId = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function ensureFarmCats() {
    if (db[K.cats_coll].length) return false;
    const add = (name, parentId, kids) => {
      const id = `${K.catPrefix}-${parentId ? `${parentId.slice(K.catPrefix.length + 1)}--` : ''}${slugId(name)}`;
      db[K.cats_coll].push({ id, name, parentId: parentId || '', createdAt: Date.now() });
      for (const k of kids) Array.isArray(k) ? add(k[0], id, k[1]) : add(k, id, []);
    };
    for (const [n, kids] of DEFAULT_CATS) add(n, '', kids);
    return true;
  }
  const fcById = (id) => byId(db[K.cats_coll], id);
  const fcKids = (id) => db[K.cats_coll].filter((c) => (c.parentId || '') === (id || '')).sort(byName);
  const fcDepth = (id) => { let d = 0, c = fcById(id); while (c) { d++; c = c.parentId ? fcById(c.parentId) : null; } return d; };
  const fcChain = (id) => { const out = []; let c = fcById(id); while (c) { out.unshift(c); c = c.parentId ? fcById(c.parentId) : null; } return out; };
  const fcPath = (id) => fcChain(id).map((c) => c.name).join(' › ') || '(sans catégorie)';
  const fcRoot = (id) => fcChain(id)[0]?.id || '';
  function fcSubtree(id) { const s = new Set([id]); let grew = true; while (grew) { grew = false; for (const c of db[K.cats_coll]) if (s.has(c.parentId) && !s.has(c.id)) { s.add(c.id); grew = true; } } return s; }
  const fcHeight = (id) => { const k = fcKids(id); return 1 + (k.length ? Math.max(...k.map((x) => fcHeight(x.id))) : 0); };
  function fcOptions(withAll = true) {
    const out = withAll ? [['', 'Toutes les catégories']] : [];
    const walk = (pid, lvl) => fcKids(pid).forEach((c) => { out.push([c.id, `${'   '.repeat(lvl)}${lvl ? '└ ' : ''}${c.name}`]); walk(c.id, lvl + 1); });
    walk('', 0);
    return out;
  }

  /* ------------------------------ Calculs ------------------------------ */
  const fRep = (e) => (e.reportId ? byId(db[K.reps], e.reportId) : null);
  const fCounted = (e) => !e.rejected;
  const repExpenses = (r) => db[K.exps].filter((e) => e.reportId === r.id).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
  const repTotal = (r) => round2(sum(repExpenses(r).filter(fCounted), (e) => num(e.amount)));
  const repPaid = (r) => round2(sum(r.payments || [], (p) => num(p.amount)));
  const repRest = (r) => round2(repTotal(r) - repPaid(r));
  function repStatus(r) {
    const t = repTotal(r), p = repPaid(r);
    if (t > EPS && p >= t - EPS) return ['Remboursé', 'ok', 'paid'];
    if (p > EPS) return ['Partiellement remboursé', 'warn', 'partial'];
    if (r.status === 'verified') return ['Vérifié — en attente de paiement', 'info', 'verified'];
    if (r.status === 'sent') return [`Envoyé à ${K.whoTo}`, 'info', 'sent'];
    return ['Brouillon', '', 'draft'];
  }
  const repLocked = (r) => r && (r.status !== 'draft' || (r.payments || []).length > 0);
  const freeExpenses = () => EX().filter((e) => !e.reportId);
  function expState(e) {
    const r = fRep(e);
    if (!r) return ['Non déclarée', 'warn', 'free'];
    if (e.rejected) return ['Refusée', 'bad', 'rejected'];
    const st = repStatus(r);
    return st[2] === 'paid' ? ['Remboursée', 'ok', 'paid'] : [`Relevé ${r.number}`, 'info', 'pending'];
  }
  const farmPending = () => round2(sum(freeExpenses(), (e) => num(e.amount)) + sum(RP(), (r) => Math.max(0, repRest(r))));
  function farmHomeStat() {
    const m = today().slice(0, 7);
    if (MULTI) {
      const all = db[K.exps], pend = sum(all.filter((e) => !e.reportId), (e) => num(e.amount)) + sum(db[K.reps], (r) => Math.max(0, repRest(r)));
      const n = units().filter((u) => u.active !== false).length;
      return `${n > 1 ? `${n} fermes · ` : ''}${money(sum(all.filter((e) => e.date.startsWith(m)), (e) => num(e.amount)))} ce mois · à récupérer ${money(pend)}`;
    }
    return `${money(sum(db[K.exps].filter((e) => e.date.startsWith(m)), (e) => num(e.amount)))} ce mois · à récupérer ${money(farmPending())}`;
  }
  function nextReportNumber() {
    const y = today().slice(0, 4);
    const n = Math.max(0, ...db[K.reps].map((r) => (r.number || '').match(new RegExp(`^${K.numPrefix}-${y}-(\\d+)$`))).filter(Boolean).map((m) => +m[1]));
    return `${K.numPrefix}-${y}-${String(n + 1).padStart(3, '0')}`;
  }
  // Totaux par catégorie (arbre) pour une liste de dépenses
  function catTotals(list) {
    const t = {};
    for (const e of list) for (const c of fcChain(e.catId)) t[c.id] = (t[c.id] || 0) + num(e.amount);
    const none = sum(list.filter((e) => !fcById(e.catId)), (e) => num(e.amount));
    return { t, none };
  }
  const walletName = (id) => byId(db.wallets, id)?.name || '';

  /* ------------------------------ Trésorerie ------------------------------ */
  function syncFarmExpTx(e) {
    const old = e.txId ? byId(db.transactions, e.txId) : null;
    if (!e.walletId) { if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id); e.txId = ''; return; }
    // Pas de expCat : la dépense n'entre pas dans les dépenses du commerce
    const rec = { date: e.date, type: 'out', walletId: e.walletId, amount: round2(num(e.amount)), [`${K.key}ExpId`]: e.id, expCat: '', expSub: '', category: `${MULTI ? unitName(e) : K.txPrefix} › ${fcPath(e.catId)}`, note: [e.supplier, artName(e) && `artisan : ${artName(e)}`, e.note].filter(Boolean).join(' — ') };
    if (old) Object.assign(old, rec); else { addTx(rec); e.txId = db.transactions[db.transactions.length - 1].id; }
  }
  function syncFarmPayTx(r, p) {
    const old = p.txId ? byId(db.transactions, p.txId) : null;
    if (!p.walletId) { if (old) db.transactions = db.transactions.filter((t) => t.id !== old.id); p.txId = ''; return; }
    const rec = { date: p.date, type: 'in', walletId: p.walletId, amount: round2(num(p.amount)), [`${K.key}ReportId`]: r.id, [`${K.key}PayId`]: p.id, category: `${K.refundLabel}${MULTI ? ` — ${unitName(r)}` : ''} (${r.payer || farmPayer()})`, note: `Relevé ${r.number}${p.note ? ` — ${p.note}` : ''}` };
    if (old) Object.assign(old, rec); else { addTx(rec); p.txId = db.transactions[db.transactions.length - 1].id; }
  }

  /* ------------------------------ Vues ------------------------------ */
  function farmQuick() {
    return `<div class="quick quick-4">
      <button class="btn primary" data-action="${K.key}Exp">${icon('plus')} Dépense</button>
      <button class="btn" data-action="${K.key}ReportNew">${icon('file')} Nouveau relevé</button>
      <button class="btn ok" data-action="${K.key}Pay">${icon('in')} Remboursement reçu</button>
      ${K.partyColl ? `<a class="btn" href="#/${K.key}-parties">${icon('users')} ${K.L.parties}</a>` : `<a class="btn" href="#/${K.key}-cats">${icon('layers')} Catégories</a>`}
    </div>`;
  }
  function expRows(list, { showRep = true } = {}) {
    return list.map((e) => {
      const [lbl, cls] = expState(e);
      return `<tr class="clickable ${e.rejected ? 'rejected' : ''}" data-action="${K.key}Exp" data-id="${e.id}">
        ${td('', `${refTag(e)}${fmtDate(e.date)} · ${esc(fcPath(e.catId))}`, 'td-main')}
        ${td('Description', `${rcTag(e)}${e.supplier ? `<b>${esc(e.supplier)}</b> ` : ''}${artTag(e)}${esc(e.note || '')}${e.walletId ? ` <span class="muted small">· ${esc(walletName(e.walletId))}</span>` : ''}` || '—')}
        ${showRep ? td('Statut', `<span class="badge ${cls}">${esc(lbl)}</span>`) : ''}
        ${td('Montant', `<b>${money(e.amount)}</b>`, 'num')}
        ${td('', (REFS && e.ref ? btnI(`${K.key}ExpLabel`, 'qr', "Imprimer l'étiquette QR", `data-id="${e.id}"`) : '') + btnI(`${K.key}Exp`, 'edit', 'Modifier', `data-id="${e.id}"`) + btnI(`${K.key}ExpDel`, 'trash', 'Supprimer', `data-id="${e.id}"`, 'danger'), 'td-actions')}</tr>`;
    });
  }
  function catBars(list) {
    const { t, none } = catTotals(list), total = sum(list, (e) => num(e.amount));
    const roots = fcKids('').map((c) => [c, t[c.id] || 0]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (none > 0) roots.push([{ id: '', name: '(sans catégorie)' }, none]);
    if (!roots.length) return '<p class="muted small">Aucune dépense sur la période.</p>';
    return `<div class="cat-bars">${roots.map(([c, v]) => `<button type="button" class="cat-bar" data-action="${K.key}FilterCat" data-id="${c.id}" title="Voir le détail">
      <span class="cb-name">${esc(c.name)}</span><span class="cb-val">${money(v)} <span class="muted small">${Math.round((v / total) * 100)} %</span></span>
      <span class="cb-track"><span style="width:${Math.max(2, (v / roots[0][1]) * 100)}%"></span></span></button>`).join('')}</div>`;
  }

  function viewFarm() {
    if (ensureFarmCats()) save();
    const m = today().slice(0, 7), y = today().slice(0, 4);
    ui[`${K.key}_period`] ??= 'month';
    const month = EX().filter((e) => e.date.startsWith(m)), year = EX().filter((e) => e.date.startsWith(y));
    const free = freeExpenses(), freeT = sum(free, (e) => num(e.amount));
    const open = RP().filter((r) => repRest(r) > EPS).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const waiting = sum(open, (r) => repRest(r));
    const paidY = sum(RP(), (r) => sum((r.payments || []).filter((p) => (p.date || '').startsWith(y)), (p) => num(p.amount)));
    const period = { month: [month, fmtMonth(m)], year: [year, `année ${y}`], all: [EX(), 'depuis le début'] }[ui[`${K.key}_period`]];
    if (ensureRefs()) save();
    const html = `${unitBar()}
      <div class="grid kpis">
        <div class="card kpi accent"${MULTI ? ` style="background:${unitColor(curUnit())};color:#fff"` : ''}><div class="label">À récupérer</div><div class="value">${money(freeT + waiting)}</div><div class="sub">auprès de ${esc(farmPayer())}</div></div>
        <div class="card kpi"><div class="label">Dépenses — ${fmtMonth(m)}</div><div class="value">${money(sum(month, (e) => num(e.amount)))}</div><div class="sub">${month.length} dépense(s) · année : ${money(sum(year, (e) => num(e.amount)))}</div></div>
        <div class="card kpi"><div class="label">Pas encore déclarées</div><div class="value ${freeT > EPS ? 'neg' : ''}">${money(freeT)}</div><div class="sub">${free.length} dépense(s) hors relevé</div></div>
        <div class="card kpi"><div class="label">Remboursé en ${y}</div><div class="value pos">${money(paidY)}</div><div class="sub">en attente : ${money(waiting)} (${open.length} relevé(s))</div></div>
      </div>
      ${free.length ? `<div class="banner warn">${icon('file')}<span>${free.length} dépense(s) (${money(freeT)}) ne sont dans aucun relevé.</span><button class="btn sm" data-action="${K.key}ReportNew">Préparer le relevé</button></div>` : ''}
      ${farmQuick()}
      <div class="grid-2">
        <div class="card section"><div class="section-head"><h3>Par catégorie — ${period[1]}</h3>
          <div class="seg sm">${[['month', 'Mois'], ['year', 'Année'], ['all', 'Tout']].map(([k, l]) => `<button type="button" data-action="${K.key}Period" data-p="${k}" class="${ui[`${K.key}_period`] === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          ${catBars(period[0])}
        </div>
        <div class="card section"><div class="section-head"><h3>Relevés en attente de paiement</h3><a class="small" href="#/${K.key}-reports">Tous les relevés →</a></div>
          ${open.length ? `<div class="list farm-list">${open.map((r) => { const [l, c] = repStatus(r); return `<a class="list-item" href="#/${K.key}-report/${r.id}"><span><b>${esc(r.number)}</b> <span class="badge ${c}">${l}</span><br><span class="muted small">${fmtDate(r.date)} · total ${money(repTotal(r))}</span></span><b class="neg">${money(repRest(r))}</b></a>`; }).join('')}</div>` : '<p class="muted small">Aucun relevé en attente.</p>'}
        </div>
      </div>
      <div class="card section"><div class="section-head"><h3>Dernières dépenses</h3><a class="small" href="#/${K.key}-exp">Toutes les dépenses →</a></div>
        ${EX().length ? table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows([...EX()].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8))) : empty('receipt', 'Aucune dépense pour le moment.', `<button class="btn primary" data-action="${K.key}Exp">${icon('plus')} Ajouter une dépense</button>`)}
      </div>`;
    return { title: farmName(), html, noPageExport: true, actions: `<button class="btn" data-action="${K.key}Export" title="Exporter vers Excel">${icon('download')}<span class="lbl">Excel</span></button><button class="btn primary" data-action="${K.key}Exp">${icon('plus')}<span class="lbl">Dépense</span></button>` };
  }

  function viewFarmExpenses() {
    if (ensureFarmCats() | ensureRefs()) save();
    ui[`${K.key}_q`] ??= ''; ui[`${K.key}_m`] ??= ''; ui[`${K.key}_c`] ??= ''; ui[`${K.key}_s`] ??= '';
    const html = `${unitBar()}<div class="toolbar">
        <input class="search" type="search" placeholder="${REFS ? 'N°, ' : ''}${K.partyLabel}${K.artisanColl ? ', artisan' : ''}, description…" data-filter="${K.key}_q" value="${esc(ui[`${K.key}_q`])}">
        <select data-filter="${K.key}_c">${opts(fcOptions(), ui[`${K.key}_c`])}</select>
        <select data-filter="${K.key}_s">${opts([['', 'Tous les statuts'], ['free', 'Non déclarées'], ['pending', 'En attente de remboursement'], ['paid', 'Remboursées'], ['rejected', 'Refusées']], ui[`${K.key}_s`])}</select>
        <input type="month" data-filter="${K.key}_m" value="${esc(ui[`${K.key}_m`])}" title="Mois">
      </div><div id="list"></div>`;
    const list = () => {
      if (!EX().length) return empty('receipt', 'Aucune dépense pour le moment.', `<button class="btn primary" data-action="${K.key}Exp">${icon('plus')} Ajouter une dépense</button> <button class="btn" data-action="${K.key}Import">${icon('upload')} Importer depuis Excel</button>`);
      const q = norm(ui[`${K.key}_q`]), sub = ui[`${K.key}_c`] ? fcSubtree(ui[`${K.key}_c`]) : null;
      const rows = EX().filter((e) => (!ui[`${K.key}_m`] || e.date.startsWith(ui[`${K.key}_m`])) && (!sub || sub.has(e.catId)) && (!ui[`${K.key}_s`] || expState(e)[2] === ui[`${K.key}_s`])
        && (!q || norm(`${e.ref || ''} ${e.supplier} ${artName(e)} ${e.note} ${fcPath(e.catId)}`).includes(q)))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
      if (!rows.length) return empty('eye', 'Aucun résultat pour ces filtres.');
      const tot = (k) => sum(rows.filter((e) => expState(e)[2] === k), (e) => num(e.amount));
      const chips = `<div class="chips"><div class="chip">Total<b>${money(sum(rows, (e) => num(e.amount)))}</b></div><div class="chip">Non déclarées<b class="neg">${money(tot('free'))}</b></div><div class="chip">En attente<b>${money(tot('pending'))}</b></div><div class="chip">Remboursées<b class="pos">${money(tot('paid'))}</b></div>${tot('rejected') ? `<div class="chip">Refusées<b>${money(tot('rejected'))}</b></div>` : ''}</div>`;
      const foot = `<tfoot><tr>${td('', `${rows.length} dépense(s)`, 'td-main')}${td('', '')}${td('', '')}${td('Total', money(sum(rows, (e) => num(e.amount))), 'num')}${td('', '')}</tr></tfoot>`;
      return chips + (ui[`${K.key}_c`] ? `<div class="card section"><h3>Détail — ${esc(fcPath(ui[`${K.key}_c`]))}</h3>${catTree(rows, ui[`${K.key}_c`])}</div>` : '') + table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows(rows), foot);
    };
    return { title: K.L.exps, html, list, actions: `<button class="btn" data-action="${K.key}Import" title="Importer depuis Excel / CSV">${icon('upload')}<span class="lbl">Importer</span></button><button class="btn" data-action="${K.key}ReportNew" title="Préparer un relevé">${icon('file')}<span class="lbl">Relevé</span></button><button class="btn primary" data-action="${K.key}Exp">${icon('plus')}<span class="lbl">Dépense</span></button>` };
  }

  // Arbre catégorie › sous-catégorie › sous-sous-catégorie avec totaux
  function catTree(list, rootId = '') {
    const { t, none } = catTotals(list);
    const rows = [];
    const walk = (pid, lvl) => fcKids(pid).forEach((c) => { if (!t[c.id]) return; rows.push(`<div class="ct-row lvl${lvl}"><span>${esc(c.name)}</span><b>${money(t[c.id])}</b></div>`); walk(c.id, lvl + 1); });
    if (rootId) { const c = fcById(rootId); if (c && t[c.id]) { rows.push(`<div class="ct-row lvl0"><span>${esc(c.name)}</span><b>${money(t[c.id])}</b></div>`); walk(c.id, 1); } } else walk('', 0);
    if (!rootId && none > 0) rows.push(`<div class="ct-row lvl0"><span>(sans catégorie)</span><b>${money(none)}</b></div>`);
    return `<div class="cat-totals">${rows.join('') || '<p class="muted small">—</p>'}</div>`;
  }

  function viewFarmReports() {
    if (ensureRefs()) save();
    const rows = [...RP()].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
    const html = `${unitBar()}
      <div class="chips"><div class="chip">Total des relevés<b>${money(sum(rows, repTotal))}</b></div><div class="chip">Remboursé<b class="pos">${money(sum(rows, repPaid))}</b></div><div class="chip">Reste à recevoir<b class="neg">${money(sum(rows, (r) => Math.max(0, repRest(r))))}</b></div><div class="chip">Hors relevé<b>${money(sum(freeExpenses(), (e) => num(e.amount)))}</b></div></div>
      <div class="quick quick-2">
        <button class="btn primary" data-action="${K.key}ReportNew">${icon('file')} Nouveau relevé</button>
        <button class="btn ok" data-action="${K.key}Pay">${icon('in')} Remboursement reçu</button>
      </div>
      ${rows.length ? table(['Relevé', 'Statut', 'Dépenses#', 'Total#', 'Remboursé#', 'Reste#'], rows.map((r) => { const [l, c] = repStatus(r), ex = repExpenses(r); return `<tr class="clickable" data-action="go" data-href="#/${K.key}-report/${r.id}">
        ${td('', `${esc(r.number)} <span class="muted small" style="font-weight:400">· ${fmtDate(r.date)}${r.from || r.to ? ` · ${r.from ? fmtDate(r.from) : '…'} → ${r.to ? fmtDate(r.to) : '…'}` : ''}</span>`, 'td-main')}
        ${td('Statut', `<span class="badge ${c}">${l}</span>`)}${td('Dépenses', ex.length, 'num')}${td('Total', money(repTotal(r)), 'num')}${td('Remboursé', money(repPaid(r)), 'num')}${td('Reste', `<b class="${repRest(r) > EPS ? 'neg' : ''}">${money(repRest(r))}</b>`, 'num')}</tr>`; }))
      : empty('file', `Aucun relevé. Regroupez vos dépenses dans un relevé pour l'envoyer à ${esc(farmPayer())}.`, `<button class="btn primary" data-action="${K.key}ReportNew">${icon('file')} Préparer un relevé</button>`)}`;
    return { title: 'Relevés & remboursements', html, noPageExport: true, actions: `<button class="btn" data-action="${K.key}Export" title="Exporter vers Excel">${icon('download')}<span class="lbl">Excel</span></button>` };
  }

  function viewFarmReport(id) {
    if (ensureRefs()) save();
    const r = byId(db[K.reps], id);
    if (!r) return { title: 'Relevé', html: empty('eye', 'Relevé introuvable.', '<a class="btn" href="#/${K.key}-reports">Retour</a>') };
    const [l, c, st] = repStatus(r), ex = repExpenses(r), counted = ex.filter(fCounted), rej = ex.filter((e) => e.rejected);
    const draft = r.status === 'draft' && !(r.payments || []).length;
    const html = `
      <p><a href="#/${K.key}-reports" class="small">← Relevés</a>${MULTI ? ` · ${unitTag(r)}` : ''}</p>
      <div class="grid kpis">
        <div class="card kpi accent"><div class="label">Total à rembourser</div><div class="value">${money(repTotal(r))}</div><div class="sub">${counted.length} dépense(s)${rej.length ? ` · ${rej.length} refusée(s)` : ''}</div></div>
        <div class="card kpi"><div class="label">Remboursé</div><div class="value pos">${money(repPaid(r))}</div><div class="sub">${(r.payments || []).length} paiement(s)</div></div>
        <div class="card kpi"><div class="label">Reste à recevoir</div><div class="value ${repRest(r) > EPS ? 'neg' : ''}">${money(repRest(r))}</div><div class="sub">de ${esc(r.payer || farmPayer())}</div></div>
        <div class="card kpi"><div class="label">Statut</div><div class="value" style="font-size:18px"><span class="badge ${c}">${l}</span></div><div class="sub">${r.sentAt ? `envoyé le ${fmtDate(r.sentAt)}` : `créé le ${fmtDate(r.date)}`}${r.verifiedAt ? ` · vérifié le ${fmtDate(r.verifiedAt)}` : ''}</div></div>
      </div>
      <div class="actions-row rep-actions">
        <button class="btn" data-action="${K.key}ReportPrint" data-id="${id}">${icon('print')} Imprimer / PDF</button>
        <button class="btn" data-action="${K.key}ReportShare" data-id="${id}">${icon('share')} Envoyer</button>
        <button class="btn" data-action="${K.key}ReportCsv" data-id="${id}">${icon('download')} Excel (CSV)</button>
        ${REFS ? `<button class="btn" data-action="${K.key}ReportPrintRc" data-id="${id}" title="Le relevé, puis chaque justificatif sur sa page">${icon('clip')} Imprimer avec justificatifs</button>
        <button class="btn" data-action="${K.key}ReportLabels" data-id="${id}" title="Étiquettes à coller sur les tickets / factures">${icon('qr')} Étiquettes QR</button>
        <button class="btn" data-action="${K.key}Printer" title="Régler l'imprimante d'étiquettes">${icon('settings')} Imprimante</button>` : ''}
        ${r.status === 'draft' ? `<button class="btn primary" data-action="${K.key}ReportStatus" data-id="${id}" data-s="sent">${icon('check')} Marquer envoyé</button>` : ''}
        ${r.status === 'sent' && st !== 'paid' ? `<button class="btn primary" data-action="${K.key}ReportStatus" data-id="${id}" data-s="verified">${icon('check')} Marquer vérifié</button>` : ''}
        ${st !== 'paid' ? `<button class="btn ok" data-action="${K.key}Pay" data-id="${id}">${icon('in')} Remboursement reçu</button>` : ''}
        ${draft ? `<button class="btn" data-action="${K.key}ReportAdd" data-id="${id}">${icon('plus')} Ajouter des dépenses</button>` : ''}
        ${r.status !== 'draft' && !(r.payments || []).length ? `<button class="btn" data-action="${K.key}ReportStatus" data-id="${id}" data-s="draft">${icon('undo')} Repasser en brouillon</button>` : ''}
        ${!(r.payments || []).length ? `<button class="btn danger" data-action="${K.key}ReportDel" data-id="${id}">${icon('trash')} Supprimer le relevé</button>` : ''}
      </div>
      ${!draft ? `<p class="hint">Relevé ${r.status === 'draft' ? 'avec remboursement' : 'envoyé'} : ses dépenses ne sont plus modifiables. Si ${K.who} refuse une dépense, utilisez « Refuser » : elle sort du total.</p>` : '<p class="hint">Brouillon : vous pouvez encore ajouter ou retirer des dépenses. Imprimez ou envoyez-le, puis « Marquer envoyé ».</p>'}
      <div class="grid-2">
        <div class="card section"><h3>Par catégorie</h3>${catTree(counted)}</div>
        <div class="card section"><h3>Remboursements reçus</h3>
          ${(r.payments || []).length ? `<div class="list farm-list">${r.payments.map((p) => `<div class="list-item"><span>${fmtDate(p.date)} — <b>${money(p.amount)}</b><br><span class="muted small">${p.walletId ? `encaissé dans ${esc(walletName(p.walletId))}` : 'hors trésorerie'}${p.note ? ` · ${esc(p.note)}` : ''}</span></span>${btnI(`${K.key}PayDel`, 'trash', 'Supprimer', `data-id="${id}" data-p="${p.id}"`, 'danger')}</div>`).join('')}</div>` : '<p class="muted small">Aucun remboursement pour le moment.</p>'}
        </div>
      </div>
      <div class="card section"><div class="section-head"><h3>Dépenses du relevé</h3>${REFS && ex.length ? `<span class="badge ${ex.every(rcCount) ? 'ok' : 'warn'}">justificatifs : ${ex.filter(rcCount).length}/${ex.length}</span>` : ''}</div>
        ${ex.length ? table(['Date · catégorie', 'Description', 'Montant#', ''], ex.map((e) => `<tr class="clickable ${e.rejected ? 'rejected' : ''}" data-action="${K.key}Exp" data-id="${e.id}">
          ${td('', `${refTag(e)}${fmtDate(e.date)} · ${esc(fcPath(e.catId))}${e.rejected ? ' <span class="badge bad">refusée</span>' : ''}`, 'td-main')}
          ${td('Description', `${rcTag(e)}${e.supplier ? `<b>${esc(e.supplier)}</b> ` : ''}${artTag(e)}${esc(e.note || '')}` || '—')}
          ${td('Montant', money(e.amount), 'num')}
          ${td('', (draft ? btnI(`${K.key}Exp`, 'edit', 'Modifier', `data-id="${e.id}"`) + btnI(`${K.key}ReportRemove`, 'x', 'Retirer du relevé', `data-id="${e.id}"`) : '') + (st !== 'paid' || e.rejected ? `<button type="button" class="btn sm" data-action="${K.key}Reject" data-id="${e.id}">${e.rejected ? 'Rétablir' : 'Refuser'}</button>` : ''), 'td-actions')}</tr>`), `<tfoot><tr>${td('', 'Total', 'td-main')}${td('', '')}${td('Total', money(repTotal(r)), 'num')}${td('', '')}</tr></tfoot>`) : '<p class="muted small">Aucune dépense dans ce relevé.</p>'}
      </div>
      ${r.note ? `<div class="card section"><h3>Note</h3><p>${esc(r.note)}</p></div>` : ''}`;
    return { title: `Relevé ${r.number}`, html, actions: `<button class="btn" data-action="${K.key}ReportPrint" data-id="${id}">${icon('print')}<span class="lbl">Imprimer</span></button>` };
  }

  function viewFarmCats() {
    if (ensureFarmCats()) save();
    const { t } = catTotals(EX());
    const node = (c, lvl) => {
      const kids = fcKids(c.id), used = [...fcSubtree(c.id)].some((id) => db[K.exps].some((e) => e.catId === id));
      return `<div class="fc-node lvl${lvl}">
        <div class="fc-row"><span class="fc-name">${esc(c.name)}${kids.length ? ` <span class="muted small">(${kids.length})</span>` : ''}</span>
          <span class="fc-tot muted small">${t[c.id] ? money(t[c.id]) : ''}</span>
          <span class="fc-btns">${lvl < FARM_MAX_DEPTH - 1 ? btnI(`${K.key}CatEdit`, 'plus', 'Ajouter une sous-catégorie', `data-parent="${c.id}"`) : ''}${btnI(`${K.key}CatEdit`, 'edit', 'Modifier / déplacer', `data-id="${c.id}"`)}${btnI(`${K.key}CatDel`, 'trash', used ? 'Utilisée par des dépenses' : kids.length ? 'Supprimez d\'abord les sous-catégories' : 'Supprimer', `data-id="${c.id}" ${used || kids.length ? 'disabled' : ''}`, 'danger')}</span></div>
        ${kids.map((k) => node(k, lvl + 1)).join('')}</div>`;
    };
    const html = `
      <div class="card section"><div class="section-head"><h3>${K.L.settings}</h3><button class="btn sm" data-action="${K.key}Settings">${icon('edit')} Modifier</button></div>
        <dl class="info-list"><dt>Nom</dt><dd>${esc(farmName())}</dd><dt>Remboursé par</dt><dd>${esc(farmPayer())} <span class="muted small">(${K.payerRole})</span></dd></dl></div>
      <div class="card section"><div class="section-head"><h3>Catégories › sous-catégories › sous-sous-catégories</h3><button class="btn sm primary" data-action="${K.key}CatEdit">${icon('plus')} Catégorie</button></div>
        <div class="fc-tree">${fcKids('').map((c) => node(c, 0)).join('') || '<p class="muted small">Aucune catégorie.</p>'}</div>
        <p class="hint">Jusqu'à 3 niveaux. Une catégorie utilisée par des dépenses ne peut pas être supprimée, mais elle peut être renommée ou déplacée.</p>
      </div>`;
    return { title: K.L.cats, html, actions: `<button class="btn primary" data-action="${K.key}CatEdit">${icon('plus')}<span class="lbl">Catégorie</span></button>` };
  }

  Object.assign(ROUTES, {
    [K.key]: viewFarm,
    [`${K.key}-exp`]: viewFarmExpenses,
    [`${K.key}-reports`]: viewFarmReports,
    [`${K.key}-report`]: (id) => viewFarmReport(id),
    [`${K.key}-ref`]: (ref) => {
      if (ensureRefs()) save();
      const want = decodeURIComponent(ref || '').trim().toUpperCase(), e = db[K.exps].find((x) => (x.ref || '').toUpperCase() === want);
      if (!e) return { title: 'Dépense introuvable', html: empty('eye', `Aucune dépense n° ${esc(want)} sur cet appareil.`, `<a class="btn" href="#/${K.key}-exp">Voir les dépenses</a>`) };
      if (MULTI) setUnit(unitOf(e));
      history.replaceState(null, '', `#/${K.key}-exp`);
      setTimeout(() => farmExpForm(e.id), 50);
      return viewFarmExpenses();
    },
    [`${K.key}-cats`]: viewFarmCats,
  });
  SECTIONS[K.key].stat = farmHomeStat;

  /* ------------------------------ Formulaires ------------------------------ */
  function farmCatForm(id, parentId) {
    const c = id ? fcById(id) : null;
    const pid = c ? c.parentId || '' : parentId || '';
    const height = c ? fcHeight(c.id) : 1;
    const sub = c ? fcSubtree(c.id) : new Set();
    const parents = [['', '— Aucune (catégorie principale) —'], ...fcOptions(false).filter(([cid]) => !sub.has(cid) && fcDepth(cid) + height <= FARM_MAX_DEPTH)];
    openModal({
      title: c ? 'Modifier la catégorie' : pid ? 'Nouvelle sous-catégorie' : 'Nouvelle catégorie',
      body: `<div class="form-grid">
        ${field('Nom *', inp('name', c?.name || '', 'required autocomplete="off"'), 'full')}
        ${field('Placer dans', sel('parentId', parents, pid), 'full')}
      </div>`,
      onSubmit(f) {
        const name = f.name.trim();
        if (!name) { toast('Nom obligatoire', 'bad'); return false; }
        if (db[K.cats_coll].some((x) => x.id !== id && (x.parentId || '') === (f.parentId || '') && norm(x.name) === norm(name))) { toast('Cette catégorie existe déjà à cet endroit', 'bad'); return false; }
        if (c) Object.assign(c, { name, parentId: f.parentId || '' });
        else db[K.cats_coll].push({ id: uid(), name, parentId: f.parentId || '', createdAt: Date.now() });
        for (const e of db[K.exps]) if (e.txId) syncFarmExpTx(e); // libellés en trésorerie
        commit(); toast('Catégorie enregistrée');
      },
    });
  }

  // Choix de catégorie en cascade (3 listes)
  function catPickerHtml(catId) {
    const chain = fcChain(catId).map((c) => c.id);
    return `<div class="cat-pick full">${[0, 1, 2].map((i) => `<label class="field"><span>${['Catégorie *', 'Sous-catégorie', 'Sous-sous-catégorie'][i]}</span><select data-lvl="${i}" data-val="${chain[i] || ''}"></select></label>`).join('')}<input type="hidden" name="catId" value="${esc(catId || '')}"></div>`;
  }
  function bindCatPicker(form) {
    const sels = $$('.cat-pick select', form);
    const fill = (i) => {
      const s = sels[i], parent = i ? sels[i - 1].value : '';
      const wrap = s.closest('.field');
      if (i && (!parent || parent === '__new')) { wrap.hidden = true; s.innerHTML = ''; return; }
      const kids = fcKids(parent);
      s.innerHTML = opts([['', i ? '— (aucune) —' : '— Choisir —'], ...kids.map((c) => [c.id, c.name]), ['__new', '+ Nouvelle…']], s.dataset.val || '');
      wrap.hidden = false;
    };
    const update = () => { const v = [...sels].map((s) => s.value).filter((x) => x && x !== '__new'); form.elements.catId.value = v.at(-1) || ''; };
    sels.forEach((s, i) => (s.onchange = () => {
      if (s.value === '__new') {
        const name = (prompt(`Nom de la nouvelle ${['catégorie', 'sous-catégorie', 'sous-sous-catégorie'][i]} :`) || '').trim();
        const parent = i ? sels[i - 1].value : '';
        if (name) {
          const ex = fcKids(parent).find((c) => norm(c.name) === norm(name));
          const nc = ex || { id: uid(), name, parentId: parent, createdAt: Date.now() };
          if (!ex) { db[K.cats_coll].push(nc); save(); }
          s.dataset.val = nc.id;
        } else s.dataset.val = '';
        fill(i);
      } else s.dataset.val = s.value;
      for (let j = i + 1; j < sels.length; j++) { sels[j].dataset.val = ''; fill(j); }
      update();
    }));
    sels.forEach((_, i) => fill(i));
    update();
  }

  function farmExpForm(id, preset = {}) {
    if (ensureFarmCats()) save();
    const e = id ? byId(db[K.exps], id) : null;
    const r = e && fRep(e), locked = repLocked(r);
    const d = e || { date: today(), amount: preset.amount || '', catId: preset.catId || ui[`${K.key}_lastCat`] || '', supplier: preset.party || '', artisanId: preset.artisanId || '', jobId: preset.jobId || '', note: '', walletId: ui[`${K.key}_lastWallet`] ?? '' };
    const suppliers = [...new Set([...(K.partyColl ? db[K.partyColl].filter((x) => x.active !== false).map((x) => x.name) : []), ...EX().map((x) => x.supplier)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (REFS && e && !e.ref && ensureRefs()) save();
    const rcList = REFS ? [...(e?.receipts || [])] : [], rcStart = new Set(rcList.map((m) => m.id));
    let rcSaved = false;
    const refBlock = !REFS ? '' : e?.ref
      ? `<div class="exp-refbox" style="--u:${unitColorOf(e)}"><div class="qr-mini" data-action="${K.key}ExpLabel" data-id="${e.id}" title="Imprimer l'étiquette">${qrSvg(refUrl(e), 84)}</div><div><div class="muted small">N° de la dépense</div><div class="exp-refbig">${esc(e.ref)}</div><div class="actions-row"><button type="button" class="btn sm primary" data-action="${K.key}ExpLabel" data-id="${e.id}">${icon('print')} Imprimer l'étiquette</button><button type="button" class="btn sm" data-action="${K.key}Printer" title="Régler l'imprimante d'étiquettes">${icon('settings')}</button></div></div></div>`
      : `<p class="hint">Un numéro (ex. ${esc(unitPrefix(curUnit()))}-${today().slice(0, 4)}-0001) et un QR code seront attribués à l'enregistrement.</p>`;
    const rcBlock = !REFS ? '' : `<div class="rc-field"><div class="rc-title">${icon('clip')} Justificatifs <span class="muted small">(ticket, facture, photo, PDF)</span></div><div class="rc-list" id="rcList"></div>
      ${locked ? '' : `<div class="actions-row"><label class="btn sm">${icon('camera')} Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-rc></label><label class="btn sm">${icon('clip')} Joindre un fichier<input type="file" accept="image/*,application/pdf" multiple hidden data-rc></label></div><span class="hint">Les justificatifs restent sur cet appareil (photos réduites automatiquement).</span>`}</div>`;
    openModal({
      title: e ? (locked ? 'Dépense (relevé envoyé)' : 'Modifier la dépense') : K.L.newExp,
      readOnly: locked,
      body: `${refBlock}${locked ? `<p class="banner warn">${icon('lock')}<span>Cette dépense est dans le relevé <b>${esc(r.number)}</b> (${repStatus(r)[0].toLowerCase()}). Repassez le relevé en brouillon pour la modifier.</span></p>` : ''}
      <fieldset ${locked ? 'disabled' : ''} style="border:0;padding:0;margin:0"><div class="form-grid">
        ${MULTI && units().filter((u) => u.active !== false).length > 1 ? field('Ferme', sel('unitId', units().filter((u) => u.active !== false || u.id === unitOf(e)).map((u) => [u.id, u.name]), e ? unitOf(e) : curUnit().id) + (e?.reportId ? '<span class="hint">dans un relevé : ferme non modifiable</span>' : ''), 'full') : ''}
        ${field('Date', inp('date', d.date, 'type="date" required'))}
        ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
        ${catPickerHtml(d.catId)}
        ${field(K.partyLabel, inp('supplier', d.supplier, 'list="farmSup" autocomplete="off"') + `<datalist id="farmSup">${suppliers.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`)}
        ${artFieldHtml(d)}
        ${field('Payé avec', sel('walletId', [['', 'Mon argent (hors trésorerie)'], ...walletOpts()], d.walletId || ''))}
        ${field('Description / détail', inp('note', d.note, `placeholder="${esc(K.notePh)}"`), 'full')}
      </div></fieldset>
      ${rcBlock}
      ${r && !locked ? `<p class="hint">Dans le relevé brouillon ${esc(r.number)}.</p>` : ''}`,
      footExtra: e && !locked ? `<button type="button" class="btn danger" data-action="${K.key}ExpDel" data-id="${e.id}">${icon('trash')} Supprimer</button>` : '',
      onMount(form) {
        if (!locked) bindCatPicker(form); bindArtField(form); bindJobSelect(form);
        const box = form.querySelector('#rcList'); if (!box) return;
        rcRender(box, rcList, !locked);
        box.addEventListener('click', (ev) => {
          const del = ev.target.closest('.rc-del'), op = ev.target.closest('.rc-open');
          if (del) { const i = rcList.findIndex((m) => m.id === del.dataset.fid); if (i >= 0) rcList.splice(i, 1); rcRender(box, rcList, !locked); }
          else if (op) rcOpen(op.dataset.fid, e?.ref ? `${e.ref} — ${fcPath(e.catId)}` : '');
        });
        form.querySelectorAll('[data-rc]').forEach((inpEl) => inpEl.addEventListener('change', async () => {
          const files = [...inpEl.files]; inpEl.value = ''; if (!files.length) return;
          box.insertAdjacentHTML('beforeend', '<span class="muted small rc-wait">Ajout…</span>');
          await rcAdd(files, rcList); rcRender(box, rcList, true);
        }));
        // Formulaire fermé sans enregistrer : on retire les fichiers ajoutés entre-temps
        modal.addEventListener('close', () => { if (!rcSaved) rcDrop(rcList.filter((m) => !rcStart.has(m.id))); }, { once: true });
      },
      onSubmit(f) {
        const amount = round2(num(f.amount));
        if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
        if (!f.catId) { toast('Choisissez une catégorie', 'bad'); return false; }
        const rec = { date: f.date || today(), amount, catId: f.catId, supplier: f.supplier.trim(), note: f.note.trim(), walletId: f.walletId || '' };
        if (MULTI && f.unitId) {
          if (e?.reportId && f.unitId !== unitOf(e)) { toast('Dépense dans un relevé : retirez-la du relevé pour changer de ferme', 'bad'); return false; }
          rec.unitId = f.unitId;
          if (f.unitId !== curUnit().id) setTimeout(() => toast(`Enregistrée dans « ${unitById(f.unitId)?.name} »`), 1200);
        }
        if (K.artisanColl && !applyJob(rec, f, e)) return false;
        if (K.partyColl && rec.supplier && !checkPartyType(rec.supplier, rec.catId)) return false;
        if (K.partyColl) {
          const before = db[K.partyColl].length, pt = rec.supplier ? partyFor(rec.supplier, rec.catId) : null;
          rec.partyId = pt?.id || ''; if (pt) rec.supplier = pt.name;
          if (db[K.partyColl].length > before) setTimeout(() => toast(`Nouveau bénéficiaire ajouté : ${pt.name}`), 1200);
        }
        if (K.artisanColl) {
          const an = (f.artisan || '').trim(), before = db[K.artisanColl].length, ar = an ? artisanFor(an, rec.catId) : null;
          rec.artisanId = ar?.id || '';
          if (db[K.artisanColl].length > before) setTimeout(() => toast(`Nouvel artisan ajouté : ${ar.name}${ar.trade ? ` (${ar.trade})` : ''}`), 2000);
        }
        if (REFS) rec.receipts = [...rcList];
        let x = e;
        const movedFrom = e && MULTI ? unitOf(e) : '';
        if (x) Object.assign(x, rec); else { x = { id: uid(), createdAt: Date.now(), reportId: '', rejected: false, txId: '', ...(MULTI ? { unitId: curUnit().id } : {}), ...rec }; db[K.exps].push(x); }
        if (REFS) {
          if (!x.ref || (movedFrom && movedFrom !== unitOf(x))) { const old = x.ref; x.ref = nextRef(unitOf(x), x.date); if (old) setTimeout(() => toast(`Nouveau numéro : ${x.ref} (ancien ${old})`), 2400); }
          rcSaved = true; rcDrop((e?.receipts || []).filter((m) => !rcList.some((n) => n.id === m.id)));
        }
        syncFarmExpTx(x);
        ui[`${K.key}_lastCat`] = f.catId; ui[`${K.key}_lastWallet`] = f.walletId || '';
        commit(); toast(e ? 'Dépense modifiée' : `Dépense enregistrée : ${moneyTxt(amount)}${x.ref ? ` — N° ${x.ref}` : ''}`);
        if (REFS && !e && LabelPrinter.cfg().auto) setTimeout(() => printLabels([x]), 250);
      },
    });
  }
  function farmExpDelete(id) {
    const e = byId(db[K.exps], id); if (!e) return;
    const r = fRep(e);
    if (repLocked(r)) return toast(`Dépense dans le relevé ${r.number} (envoyé) : impossible de la supprimer`, 'warn');
    if (!confirm(`Supprimer la dépense ${e.ref ? `${e.ref} ` : ''}de ${moneyTxt(e.amount)} (${fcPath(e.catId)}) ?${e.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}${rcCount(e) ? `\nSes ${rcCount(e)} justificatif(s) seront aussi supprimés.` : ''}`)) return;
    db[K.exps] = db[K.exps].filter((x) => x.id !== id);
    if (e.txId) db.transactions = db.transactions.filter((t) => t.id !== e.txId);
    if (e.receipts?.length) rcDrop(e.receipts);
    closeModal(); commit(); toast('Dépense supprimée');
  }

  // Choix des dépenses (hors relevé) pour un relevé neuf ou existant
  function farmReportForm(reportId) {
    const r = reportId ? byId(db[K.reps], reportId) : null;
    const free = freeExpenses().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    if (!free.length) return toast(r ? 'Aucune dépense hors relevé à ajouter' : 'Aucune dépense à déclarer : toutes sont déjà dans un relevé', 'warn');
    openModal({
      title: r ? `Ajouter au relevé ${r.number}` : 'Nouveau relevé de dépenses', wide: true, submitLabel: r ? 'Ajouter' : 'Créer le relevé',
      body: `<div class="form-grid">
        ${field('Du', inp('from', free[0].date, 'type="date"'))}
        ${field('Au', inp('to', today(), 'type="date"'))}
        ${r ? '' : field('Remboursé par', inp('payer', farmPayer()))}
        ${r ? '' : field('Note', inp('note', '', 'placeholder="ex. dépenses de novembre"'))}
      </div>
      <div class="section-head" style="margin-top:8px"><label class="check"><input type="checkbox" id="frAll" checked> <b>Tout cocher</b></label><span>Total : <b id="frTot"></b></span></div>
      <div id="frRows" class="fr-rows"></div>`,
      onMount(form) {
        const rows = () => {
          const a = form.elements.from.value, b = form.elements.to.value;
          const list = free.filter((e) => (!a || e.date >= a) && (!b || e.date <= b));
          $('#frRows', form).innerHTML = list.length ? list.map((e) => `<label class="check fr-row"><input type="checkbox" data-e="${e.id}" checked><span>${fmtDate(e.date)} · <b>${esc(fcPath(e.catId))}</b>${e.supplier || e.note ? `<br><span class="muted small">${esc([e.supplier, e.note].filter(Boolean).join(' — '))}</span>` : ''}</span><b>${money(e.amount)}</b></label>`).join('') : '<p class="muted small">Aucune dépense hors relevé sur cette période.</p>';
          tot();
        };
        const tot = () => { $('#frTot', form).textContent = moneyTxt(sum($$('#frRows input:checked', form), (i) => num(byId(db[K.exps], i.dataset.e).amount))); };
        form.elements.from.addEventListener('change', rows); form.elements.to.addEventListener('change', rows);
        $('#frAll', form).onchange = (ev) => { $$('#frRows input', form).forEach((i) => (i.checked = ev.target.checked)); tot(); };
        form.addEventListener('change', (ev) => { if (ev.target.matches('#frRows input')) tot(); });
        rows();
      },
      onSubmit(f, form) {
        const ids = $$('#frRows input:checked', form).map((i) => i.dataset.e);
        if (!ids.length) { toast('Cochez au moins une dépense', 'bad'); return false; }
        let rep = r;
        if (!rep) {
          rep = { id: uid(), createdAt: Date.now(), number: nextReportNumber(), date: today(), from: f.from, to: f.to, ...(MULTI ? { unitId: curUnit().id } : {}), payer: (f.payer || '').trim() || farmPayer(), status: 'draft', sentAt: '', verifiedAt: '', payments: [], note: f.note };
          db[K.reps].push(rep);
        } else {
          if (f.from && (!rep.from || f.from < rep.from)) rep.from = f.from;
          if (f.to && (!rep.to || f.to > rep.to)) rep.to = f.to;
        }
        for (const id of ids) { const e = byId(db[K.exps], id); if (e && !e.reportId) { e.reportId = rep.id; e.rejected = false; } }
        commit(); toast(`${ids.length} dépense(s) dans le relevé ${rep.number}`);
        setTimeout(() => go(`#/${K.key}-report/${rep.id}`), 0);
      },
    });
  }

  function farmPayForm(reportId) {
    const open = RP().filter((r) => repRest(r) > EPS).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    if (!open.length) return toast(freeExpenses().length ? "Créez d'abord un relevé avec vos dépenses" : 'Aucun relevé en attente de remboursement', 'warn');
    const def = reportId && open.some((r) => r.id === reportId) ? reportId : open[0].id;
    openModal({
      title: 'Remboursement reçu',
      body: `<div class="form-grid">
        ${field('Relevé', sel('reportId', open.map((r) => [r.id, `${r.number} — reste ${moneyTxt(repRest(r))}`]), def), 'full')}
        ${field('Date', inp('date', today(), 'type="date" required'))}
        ${field('Montant reçu *', `<div class="input-row">${numInp('amount', '', 'min="0.01" required')}<button type="button" class="btn sm" id="fpAll">Tout</button></div>`)}
        ${field('Encaissé dans', sel('walletId', [['', 'Hors trésorerie (mon argent)'], ...walletOpts()], ui[`${K.key}_lastPayWallet`] ?? ''))}
        ${field('Note', inp('note', '', 'placeholder="ex. espèces, chèque n°…"'))}
      </div><p class="hint" id="fpHint"></p>`,
      onMount(form) {
        const upd = () => { const r = byId(db[K.reps], form.elements.reportId.value); form._rest = repRest(r); $('#fpAll', form).textContent = moneyTxt(form._rest); $('#fpHint', form).innerHTML = `Relevé ${esc(r.number)} : total ${money(repTotal(r))} · déjà remboursé ${money(repPaid(r))} · <b>reste ${money(form._rest)}</b>`; };
        form.elements.reportId.addEventListener('change', () => { upd(); form.elements.amount.value = form._rest; });
        $('#fpAll', form).onclick = () => { form.elements.amount.value = form._rest; };
        upd(); form.elements.amount.value = form._rest;
      },
      onSubmit(f) {
        const r = byId(db[K.reps], f.reportId), amount = round2(num(f.amount));
        if (!r || amount <= 0) { toast('Montant invalide', 'bad'); return false; }
        if (amount > repRest(r) + EPS && !confirm(`Le montant dépasse le reste du relevé (${moneyTxt(repRest(r))}). Continuer ?`)) return false;
        const p = { id: uid(), date: f.date || today(), amount, walletId: f.walletId || '', note: f.note, txId: '' };
        r.payments = [...(r.payments || []), p];
        if (r.status === 'draft') { r.status = 'sent'; r.sentAt ||= p.date; }
        syncFarmPayTx(r, p);
        ui[`${K.key}_lastPayWallet`] = f.walletId || '';
        commit(); toast(`Remboursement de ${moneyTxt(amount)} enregistré${repRest(r) <= EPS ? ' — relevé soldé' : ''}`);
      },
    });
  }

  function farmSettingsForm() {
    openModal({
      title: K.L.settings,
      body: `<div class="form-grid">
        ${field(K.L.nameField, inp('farmName', farmName()), 'full')}
        ${field(`Remboursé par (${K.payerRole})`, inp(`${K.key}Payer`, farmPayer()), 'full')}
      </div>`,
      onSubmit(f) {
        const name = f.farmName.trim() || K.name, payer = f[`${K.key}Payer`].trim() || K.payer;
        if (MULTI) { const u = curUnit(); u.name = name; u.payer = payer; for (const e of db[K.exps]) if (e.txId && unitOf(e) === u.id) syncFarmExpTx(e); }
        else { db.settings[`${K.key}Name`] = name; db.settings[`${K.key}Payer`] = payer; }
        commit(); toast('Réglages enregistrés');
      },
    });
  }

  /* ------------------------------ Impression / envoi ------------------------------ */
  function farmReportPrintHtml(r) {
    const S = db.settings, ex = repExpenses(r), counted = ex.filter(fCounted), rej = ex.filter((e) => e.rejected);
    const { t, none } = catTotals(counted);
    const sumRows = [];
    const walk = (pid, lvl) => fcKids(pid).forEach((c) => { if (!t[c.id]) return; sumRows.push(`<tr class="lv${lvl}"><td style="padding-left:${6 + lvl * 18}px">${lvl ? '└ ' : ''}${esc(c.name)}</td><td class="num">${money(t[c.id])}</td></tr>`); walk(c.id, lvl + 1); });
    walk('', 0);
    if (none > 0) sumRows.push(`<tr class="lv0"><td>(sans catégorie)</td><td class="num">${money(none)}</td></tr>`);
    return `<div class="p-page farm-print">
      <div class="p-head">
        <div><h1${MULTI ? ` style="color:${unitColorOf(r)}"` : ''}>${esc(unitName(r))}</h1>${[S.company !== unitName(r) ? S.company : '', S.address, S.phone].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
        <div style="text-align:right"><h1>${K.L.printTitle}</h1><div>N° <b>${esc(r.number)}</b></div><div>Date : ${fmtDate(r.date)}</div>${r.from || r.to ? `<div>Période : ${r.from ? fmtDate(r.from) : '…'} au ${r.to ? fmtDate(r.to) : '…'}</div>` : ''}</div>
      </div>
      <div class="p-box"><b>À l'attention de :</b> ${esc(r.payer || farmPayer())} — ${K.payerRole}<div>Objet : ${K.L.object}</div>${r.note ? `<div>${esc(r.note)}</div>` : ''}</div>
      <h3 style="margin-top:18px">Récapitulatif par catégorie</h3>
      <table><thead><tr><th>Catégorie › sous-catégorie › sous-sous-catégorie</th><th class="num">Montant</th></tr></thead><tbody>${sumRows.join('')}</tbody></table>
      ${K.partyColl ? partyPrintSummary(counted) : ''}
      ${K.artisanColl ? artPrintSummary(counted) : ''}
      <h3 style="margin-top:18px">Détail des dépenses (${counted.length})</h3>
      <table><thead><tr>${REFS ? '<th>N°</th>' : ''}<th>Date</th><th>Catégorie</th><th>${K.partyLabel} / détail</th>${REFS ? '<th>Justif.</th>' : ''}<th class="num">Montant</th></tr></thead><tbody>
        ${counted.map((e) => `<tr>${REFS ? `<td style="white-space:nowrap"><b>${esc(e.ref || '')}</b></td>` : ''}<td>${fmtDate(e.date)}</td><td>${esc(fcPath(e.catId))}</td><td>${esc([e.supplier, artName(e) && `artisan : ${artName(e)}`, e.note].filter(Boolean).join(' — '))}</td>${REFS ? `<td>${rcCount(e) ? `oui${rcCount(e) > 1 ? ` (${rcCount(e)})` : ''}` : '—'}</td>` : ''}<td class="num">${money(e.amount)}</td></tr>`).join('')}
      </tbody></table>
      ${rej.length ? `<p style="margin-top:10px"><small>Dépenses refusées (non comptées) : ${rej.map((e) => `${e.ref ? `${esc(e.ref)} ` : ''}${fmtDate(e.date)} ${esc(fcPath(e.catId))} ${money(e.amount)}`).join(' ; ')}</small></p>` : ''}
      <div class="p-totals">
        <div class="grand"><span>Total à rembourser</span><span>${money(repTotal(r))}</span></div>
        ${(r.payments || []).map((p) => `<div><span>Remboursé le ${fmtDate(p.date)}</span><span>−${money(p.amount)}</span></div>`).join('')}
        ${(r.payments || []).length ? `<div class="grand"><span>Reste à rembourser</span><span>${money(repRest(r))}</span></div>` : ''}
      </div>
      <div class="p-sign"><div>Établi par</div><div>Vérifié par ${K.who} (${esc(r.payer || farmPayer())})</div><div>Payé le …… / …… / ……</div></div>
    </div>`;
  }
  function farmReportText(r) {
    const { t } = catTotals(repExpenses(r).filter(fCounted));
    const lines = fcKids('').filter((c) => t[c.id]).map((c) => `• ${c.name} : ${moneyTxt(t[c.id])}`);
    return `${unitName(r)} — ${K.L.printTitle} ${r.number}\n${r.from || r.to ? `Période : ${r.from ? fmtDate(r.from) : '…'} au ${r.to ? fmtDate(r.to) : '…'}\n` : ''}À l'attention de : ${r.payer || farmPayer()}\n\n${lines.join('\n')}\n\nTotal à rembourser : ${moneyTxt(repTotal(r))}${repPaid(r) ? `\nDéjà remboursé : ${moneyTxt(repPaid(r))}\nReste : ${moneyTxt(repRest(r))}` : ''}`;
  }
  function farmReportCsvFile(r) {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`, n = (v) => String(round2(num(v))).replace('.', ',');
    const A = !!K.artisanColl;
    const R = REFS ? 1 : 0;
    const rows = [[...(R ? ['N°'] : []), 'Date', 'Catégorie', 'Sous-catégorie', 'Sous-sous-catégorie', K.partyLabel, ...(A ? ['Artisan'] : []), 'Détail', 'Montant', 'Statut']];
    for (const e of repExpenses(r)) { const ch = fcChain(e.catId).map((c) => c.name); rows.push([...(R ? [e.ref || ''] : []), fmtDate(e.date), ch[0] || '', ch[1] || '', ch[2] || '', e.supplier, ...(A ? [artName(e, true)] : []), e.note, n(e.amount), e.rejected ? 'Refusée' : 'À rembourser']); }
    rows.push([...(R ? [''] : []), '', '', '', '', '', ...(A ? [''] : []), 'TOTAL', n(repTotal(r)), '']);
    const mi = (A ? 7 : 6) + R;
    const csv = '﻿' + rows.map((x) => x.map((v, i) => (i === mi ? v : q(v))).join(';')).join('\r\n');
    return new File([csv], `releve-${r.number}.csv`, { type: 'text/csv' });
  }
  async function farmReportShare(r) {
    const text = farmReportText(r), file = farmReportCsvFile(r);
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ title: `Relevé ${r.number}`, text, files: [file] });
      if (navigator.share) return await navigator.share({ title: `Relevé ${r.number}`, text });
    } catch (err) { if (err?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Résumé copié : collez-le dans WhatsApp ou un e-mail'); } catch { toast('Partage non disponible : utilisez Imprimer / PDF', 'warn'); }
  }

  /* ------------------------------ Actions ------------------------------ */
  const farmBaseEditTx = ACTIONS.editTx, farmBaseDeleteTx = ACTIONS.deleteTx;
  ACTIONS.editTx = (d) => {
    const t = byId(db.transactions, d.id);
    if (t?.[`${K.key}ExpId`] && byId(db[K.exps], t[`${K.key}ExpId`])) return farmExpForm(t[`${K.key}ExpId`]);
    if (t?.[`${K.key}ReportId`] && byId(db[K.reps], t[`${K.key}ReportId`])) return go(`#/${K.key}-report/${t[`${K.key}ReportId`]}`);
    return farmBaseEditTx(d);
  };
  ACTIONS.deleteTx = (d) => {
    const t = byId(db.transactions, d.id);
    if (t?.[`${K.key}ExpId`] && byId(db[K.exps], t[`${K.key}ExpId`])) return farmExpDelete(t[`${K.key}ExpId`]);
    if (t?.[`${K.key}ReportId`] && byId(db[K.reps], t[`${K.key}ReportId`])) return ACTIONS[`${K.key}PayDel`]({ id: t[`${K.key}ReportId`], p: t[`${K.key}PayId`] });
    return farmBaseDeleteTx(d);
  };

  Object.assign(ACTIONS, {
    [`${K.key}Exp`]: (d) => farmExpForm(d.id),
    [`${K.key}ExpDel`]: (d) => farmExpDelete(d.id),
    [`${K.key}ExpLabel`]: (d) => { const e = byId(db[K.exps], d.id); if (e) printLabels([e]); },
    [`${K.key}Printer`]: (d) => printerForm(d || {}),
    [`${K.key}ReportLabels`]: (d) => { const r = byId(db[K.reps], d.id); if (r) printLabels(repExpenses(r).filter(fCounted)); },
    [`${K.key}ReportPrintRc`]: async (d) => {
      const r = byId(db[K.reps], d.id); if (!r) return;
      if (ensureRefs()) save();
      const pages = [];
      for (const e of repExpenses(r).filter(fCounted)) for (const m of e.receipts || []) {
        const f = await fileStore.get(m.id).catch(() => null);
        const head = `<div class="rc-p-head" style="--u:${unitColorOf(e)}"><b>${esc(e.ref || '')}</b><span>${fmtDate(e.date)} · ${esc(moneyTxt(e.amount))} · ${esc(fcPath(e.catId))}${e.supplier ? ` · ${esc(e.supplier)}` : ''}</span></div>`;
        pages.push(`<div class="p-page rc-page">${head}${!f ? `<p>Justificatif « ${esc(m.name)} » absent sur cet appareil.</p>` : m.type.startsWith('image/') ? `<img src="${URL.createObjectURL(f.blob)}" alt="">` : `<p>PDF joint : « ${esc(m.name)} » — à imprimer séparément.</p>`}</div>`);
      }
      if (!pages.length) toast('Aucun justificatif dans ce relevé : impression du relevé seul', 'warn');
      $('#print').innerHTML = farmReportPrintHtml(r) + pages.join('');
      await Promise.all([...$('#print').querySelectorAll('img')].map((i) => (i.complete ? 0 : new Promise((res) => { i.onload = i.onerror = res; }))));
      closeModal(); setTimeout(() => window.print(), 80);
    },
    [`${K.key}CatEdit`]: (d) => farmCatForm(d.id, d.parent),
    [`${K.key}CatDel`]: (d) => {
      const c = fcById(d.id); if (!c) return;
      if (fcKids(c.id).length || db[K.exps].some((e) => e.catId === c.id)) return toast('Catégorie utilisée : impossible de la supprimer', 'warn');
      if (!confirm(`Supprimer la catégorie « ${c.name} » ?`)) return;
      db[K.cats_coll] = db[K.cats_coll].filter((x) => x.id !== c.id); commit(); toast('Catégorie supprimée');
    },
    [`${K.key}Settings`]: () => farmSettingsForm(),
    [`${K.key}Period`]: (d) => { ui[`${K.key}_period`] = d.p; render(); },
    [`${K.key}FilterCat`]: (d) => { ui[`${K.key}_c`] = d.id || ''; ui[`${K.key}_m`] = ui[`${K.key}_period`] === 'month' ? today().slice(0, 7) : ''; ui[`${K.key}_s`] = ''; ui[`${K.key}_q`] = ''; go(`#/${K.key}-exp`); },
    [`${K.key}ReportNew`]: () => farmReportForm(),
    [`${K.key}ReportAdd`]: (d) => farmReportForm(d.id),
    [`${K.key}ReportRemove`]: (d) => { const e = byId(db[K.exps], d.id), r = e && fRep(e); if (!e || repLocked(r)) return; e.reportId = ''; e.rejected = false; commit(); toast('Dépense retirée du relevé'); },
    [`${K.key}Reject`]: (d) => {
      const e = byId(db[K.exps], d.id); if (!e) return;
      if (!e.rejected && !confirm(`${K.who[0].toUpperCase() + K.who.slice(1)} refuse cette dépense (${moneyTxt(e.amount)}) ? Elle ne sera plus comptée dans le relevé.`)) return;
      e.rejected = !e.rejected; commit(); toast(e.rejected ? 'Dépense refusée : retirée du total' : 'Dépense rétablie');
    },
    [`${K.key}ReportStatus`]: (d) => {
      const r = byId(db[K.reps], d.id); if (!r) return;
      if (d.s === 'draft' && (r.payments || []).length) return;
      r.status = d.s;
      if (d.s === 'sent') r.sentAt = today();
      if (d.s === 'verified') r.verifiedAt = today();
      if (d.s === 'draft') { r.sentAt = ''; r.verifiedAt = ''; }
      commit(); toast({ sent: `Relevé marqué envoyé à ${r.payer || farmPayer()}`, verified: `Relevé vérifié par ${K.who}`, draft: 'Relevé repassé en brouillon' }[d.s]);
    },
    [`${K.key}ReportDel`]: (d) => {
      const r = byId(db[K.reps], d.id); if (!r || (r.payments || []).length) return;
      if (!confirm(`Supprimer le relevé ${r.number} ? Ses dépenses ne sont pas supprimées : elles redeviennent « non déclarées ».`)) return;
      for (const e of db[K.exps]) if (e.reportId === r.id) { e.reportId = ''; e.rejected = false; }
      db[K.reps] = db[K.reps].filter((x) => x.id !== r.id); commit(); go(`#/${K.key}-reports`); toast('Relevé supprimé');
    },
    [`${K.key}Pay`]: (d) => farmPayForm(d.id),
    [`${K.key}PayDel`]: (d) => {
      const r = byId(db[K.reps], d.id), p = r && (r.payments || []).find((x) => x.id === d.p); if (!p) return;
      if (!confirm(`Supprimer le remboursement de ${moneyTxt(p.amount)} du ${fmtDate(p.date)} ?${p.txId ? '\nLe mouvement de trésorerie lié sera aussi supprimé.' : ''}`)) return;
      r.payments = r.payments.filter((x) => x.id !== p.id);
      if (p.txId) db.transactions = db.transactions.filter((t) => t.id !== p.txId);
      commit(); toast('Remboursement supprimé');
    },
    [`${K.key}ReportPrint`]: (d) => { const r = byId(db[K.reps], d.id); if (!r) return; $('#print').innerHTML = farmReportPrintHtml(r); closeModal(); setTimeout(() => window.print(), 60); },
    [`${K.key}ReportShare`]: (d) => { const r = byId(db[K.reps], d.id); if (r) farmReportShare(r); },
    [`${K.key}ReportCsv`]: (d) => { const r = byId(db[K.reps], d.id); if (r) { downloadFile(farmReportCsvFile(r)); toast('Fichier Excel (CSV) téléchargé'); } },
  });

  /* ------------------------------ Import de dépenses ------------------------------ */
  // Fichier Excel (.xlsx) / CSV / cellules collées : une ligne = une dépense.
  // Utilise les fonctions de lecture d'import.js (readTableFile, parseCsv, toTable, parseNumber, parseDateCell, autoMap).
  const IMP_SEP = /\s*[>›»]\s*/;
  function impFields() {
    return [
      { k: 'date', label: 'Date', syn: ['date', 'jour', 'date depense', 'date facture', 'le'] },
      { k: 'amount', label: 'Montant', req: true, syn: ['montant', 'somme', 'prix', 'total', 'amount', 'cout', 'depense', 'valeur', 'montant da', 'montant dzd', 'debit'] },
      { k: 'cat', label: 'Catégorie', syn: ['categorie', 'category', 'rubrique', 'poste', 'type', 'type de depense', 'nature', 'famille'] },
      { k: 'sub', label: 'Sous-catégorie', syn: ['sous categorie', 'sous-categorie', 'sous rubrique', 'detail categorie'] },
      { k: 'subsub', label: 'Sous-sous-catégorie', syn: ['sous sous categorie', 'sous-sous-categorie'] },
      { k: 'supplier', label: K.partyLabel, syn: K.partyColl ? ['beneficiaire', 'nom', 'nom beneficiaire', 'famille', 'personne', 'pour', 'au profit de'] : ['fournisseur', 'beneficiaire', 'tiers', 'vendeur', 'payee a', 'paye a', 'nom'] },
      ...(K.artisanColl ? [{ k: 'artisan', label: 'Artisan', syn: ['artisan', 'ouvrier', 'menuisier', 'plombier', 'macon', 'entrepreneur', 'prestataire'] }] : []),
      { k: 'note', label: 'Description / détail', syn: ['description', 'detail', 'libelle', 'note', 'designation', 'objet', 'remarque', 'observation', 'commentaire', 'motif'] },
      { k: 'wallet', label: 'Payé avec (portefeuille)', syn: ['portefeuille', 'caisse', 'compte', 'paye avec', 'mode paiement', 'mode de paiement', 'payment'] },
      ...(MULTI ? [{ k: 'unit', label: 'Ferme', syn: ['ferme', 'farm', 'exploitation', 'site'] }] : []),
    ];
  }
  // Retrouve (ou prévoit) la catégorie d'une ligne. names = [catégorie, sous-catégorie, sous-sous-catégorie]
  function impResolveCat(names, create, created) {
    names = names.flatMap((n) => String(n || '').split(IMP_SEP)).map((n) => n.trim()).filter(Boolean).slice(0, FARM_MAX_DEPTH);
    if (!names.length) return { id: '' };
    const kids = (pid) => [...fcKids(pid), ...created.filter((c) => c.parentId === (pid || ''))];
    // Un seul nom connu ailleurs dans l'arbre (ex. « Vétérinaire ») : on le prend
    if (names.length === 1) {
      const any = [...db[K.cats_coll], ...created].filter((c) => norm(c.name) === norm(names[0]));
      if (any.length === 1) return { id: any[0].id };
    }
    let pid = '', isNew = false;
    for (const n of names) {
      let c = kids(pid).find((x) => norm(x.name) === norm(n));
      if (!c) {
        if (!create) return { id: '', missing: names.join(' › ') };
        c = { id: uid(), name: n, parentId: pid, createdAt: Date.now() }; created.push(c); isNew = true;
      }
      pid = c.id;
    }
    return { id: pid, isNew };
  }
  function impPlan(table, m, o) {
    const get = (r, k) => (m[k] == null ? '' : r[m[k]]);
    const created = [], items = [], errors = [], warnings = [];
    const existing = new Set(db[K.exps].map((e) => [unitOf(e), e.date, round2(num(e.amount)), e.catId, norm(e.supplier || ''), norm(e.note || '')].join('|')));
    const wallets = db.wallets || [];
    table.rows.forEach((r, i) => {
      const line = i + 2;
      const amount = round2(parseNumber(get(r, 'amount')));
      if (!Number.isFinite(amount) || amount <= 0) { if (String(get(r, 'amount')).trim() || r.some((c) => String(c).trim())) errors.push({ line, msg: `montant invalide « ${cellStr(get(r, 'amount'))} »` }); return; }
      let date = parseDateCell(get(r, 'date'));
      if (date === null) { errors.push({ line, msg: `date illisible « ${cellStr(get(r, 'date'))} »` }); return; }
      if (!date) { date = o.defaultDate || today(); warnings.push({ line, msg: `sans date : ${fmtDate(date)}` }); }
      let cat = impResolveCat([get(r, 'cat'), get(r, 'sub'), get(r, 'subsub')], o.createCats, created);
      if (!cat.id) {
        if (!o.defaultCat) { errors.push({ line, msg: cat.missing ? `catégorie inconnue « ${cat.missing} »` : 'sans catégorie' }); return; }
        if (cat.missing) warnings.push({ line, msg: `catégorie « ${cat.missing} » inconnue : classée dans ${fcPath(o.defaultCat)}` });
        cat = { id: o.defaultCat };
      }
      let walletId = o.wallet || '';
      const wn = cellStr(get(r, 'wallet'));
      if (wn) { const w = wallets.find((x) => norm(x.name) === norm(wn)); if (w) walletId = w.id; else if (/^(non|perso|personnel|mon argent|hors)/i.test(wn)) walletId = ''; else warnings.push({ line, msg: `portefeuille « ${wn} » inconnu : ${walletId ? walletName(walletId) : 'hors trésorerie'}` }); }
      let unitId = MULTI ? o.unit : '';
      const un = MULTI ? cellStr(get(r, 'unit')) : '';
      if (un) { const u = units().find((x) => norm(x.name) === norm(un)); if (u) unitId = u.id; else warnings.push({ line, msg: `ferme « ${un} » inconnue : ${unitById(o.unit)?.name}` }); }
      const rec = { date, amount, catId: cat.id, supplier: cellStr(get(r, 'supplier')), artisan: cellStr(get(r, 'artisan')), note: cellStr(get(r, 'note')), walletId, unitId };
      const key = [unitId || MAIN_UNIT, date, amount, cat.id, norm(rec.supplier), norm(rec.note)].join('|');
      if (o.skipDup && existing.has(key)) { warnings.push({ line, msg: `déjà enregistrée (${fmtDate(date)}, ${moneyTxt(amount)}) : ignorée` }); return; }
      items.push({ line, rec, newCat: !!cat.isNew });
    });
    return { items, errors, warnings, created };
  }
  function impApply(plan) {
    const b = { exps: [], tx: [], cats: [], parties: [], artisans: [] };
    // Catégories nouvelles (créées avec les identifiants prévus)
    const usedIds = new Set(plan.items.map((x) => x.rec.catId));
    const need = new Set();
    for (const c of plan.created) if (usedIds.has(c.id)) { let x = c; while (x) { need.add(x.id); x = plan.created.find((y) => y.id === x.parentId); } }
    for (const c of plan.created) if (need.has(c.id)) { db[K.cats_coll].push({ ...c }); b.cats.push(c.id); }
    const pBefore = K.partyColl ? new Set(db[K.partyColl].map((x) => x.id)) : null;
    const aBefore = K.artisanColl ? new Set(db[K.artisanColl].map((x) => x.id)) : null;
    for (const { rec } of plan.items) {
      const x = { id: uid(), createdAt: Date.now(), reportId: '', rejected: false, txId: '', date: rec.date, amount: rec.amount, catId: rec.catId, supplier: rec.supplier, note: rec.note, walletId: rec.walletId, imported: true, ...(MULTI ? { unitId: rec.unitId } : {}) };
      if (K.partyColl && x.supplier) { const pt = partyFor(x.supplier, x.catId); partyAddType(pt, x.catId); x.partyId = pt.id; x.supplier = pt.name; }
      if (K.artisanColl && rec.artisan) x.artisanId = artisanFor(rec.artisan, x.catId).id;
      db[K.exps].push(x); b.exps.push(x.id);
      syncFarmExpTx(x); if (x.txId) b.tx.push(x.txId);
    }
    if (pBefore) b.parties = db[K.partyColl].filter((x) => !pBefore.has(x.id)).map((x) => x.id);
    if (aBefore) b.artisans = db[K.artisanColl].filter((x) => !aBefore.has(x.id)).map((x) => x.id);
    ensureRefs();
    commit();
    return b;
  }
  let impLast = null;
  function impUndo() {
    const b = impLast; if (!b) return;
    const ids = new Set(b.exps);
    if (db[K.exps].some((e) => ids.has(e.id) && e.reportId)) return toast('Des dépenses importées sont déjà dans un relevé : retirez-les du relevé avant d\'annuler', 'bad');
    if (!confirm(`Annuler l'import ? ${b.exps.length} dépense(s) seront supprimées.`)) return;
    db[K.exps] = db[K.exps].filter((e) => !ids.has(e.id));
    const tx = new Set(b.tx); db.transactions = db.transactions.filter((t) => !tx.has(t.id));
    const stillUsed = (cid) => db[K.exps].some((e) => e.catId === cid) || db[K.cats_coll].some((c) => c.parentId === cid && !b.cats.includes(c.id));
    db[K.cats_coll] = db[K.cats_coll].filter((c) => !b.cats.includes(c.id) || stillUsed(c.id));
    if (K.partyColl) db[K.partyColl] = db[K.partyColl].filter((p) => !b.parties.includes(p.id) || db[K.exps].some((e) => e.partyId === p.id));
    if (K.artisanColl) db[K.artisanColl] = db[K.artisanColl].filter((a) => !b.artisans.includes(a.id) || db[K.exps].some((e) => e.artisanId === a.id));
    impLast = null; closeModal(); commit(); toast('Import annulé');
  }
  function impTemplate() {
    const rows = K.partyColl
      ? [['Date', 'Montant', 'Catégorie', 'Sous-catégorie', 'Sous-sous-catégorie', 'Bénéficiaire', ...(K.artisanColl ? ['Artisan'] : []), 'Description', 'Portefeuille'],
        ['02/12/2026', '8000', 'Nécessiteux et démunis', 'Aide alimentaire', 'Couffin / denrées', 'Famille Haddad', ...(K.artisanColl ? [''] : []), 'Couffin de décembre', ''],
        ['05/12/2026', '25000', 'Rénovation de maison', 'Plomberie', '', 'Famille Khelifi', ...(K.artisanColl ? ['Ahmed Bennani'] : []), 'Salle de bain', ''],
        ['30/12/2026', '30000', 'Enseignants du Coran', 'Salaires', '', 'Cheikh Omar', ...(K.artisanColl ? [''] : []), 'Salaire de décembre', '']]
      : [['Date', 'Montant', 'Catégorie', 'Sous-catégorie', 'Sous-sous-catégorie', 'Fournisseur', 'Description', 'Portefeuille', ...(MULTI ? ['Ferme'] : [])],
        ['03/12/2026', '45000', 'Alimentation animaux', 'Aliment bétail', 'Orge', 'Moulin Ben Ali', '20 sacs', '', ...(MULTI ? [farmName()] : [])],
        ['04/12/2026', '6000', 'Santé animale', 'Vétérinaire', 'Visites', 'Dr Saidi', 'Visite troupeau', '', ...(MULTI ? [farmName()] : [])],
        ['06/12/2026', '12000', 'Énergie & carburant', 'Gasoil', '', 'Station Naftal', '', '', ...(MULTI ? [farmName()] : [])]];
    const csv = '﻿' + rows.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
    downloadFile(new File([csv], `modele-import-depenses-${K.key}.csv`, { type: 'text/csv' }));
  }
  function impWizard() {
    if (ensureFarmCats()) save();
    openModal({
      title: `Importer des dépenses${MULTI ? ` — ${farmName()}` : ''}`, wide: true, readOnly: true,
      body: `<p class="muted small">Fichier <b>Excel (.xlsx)</b> ou <b>CSV</b>, avec une ligne de titres puis <b>une ligne par dépense</b> (date, montant, catégorie…). Les colonnes sont reconnues automatiquement et vous pourrez les corriger. La catégorie peut être écrite en une colonne (« Santé animale › Vétérinaire ») ou en plusieurs.</p>
        <label class="dropzone" id="impDrop">${icon('upload')}<b>Choisir un fichier</b><span class="muted small">ou le glisser ici · .xlsx, .csv</span>
          <input type="file" id="impFile" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls" hidden></label>
        <p class="small" style="margin:14px 0 6px"><b>Ou collez des cellules copiées depuis Excel</b> (avec la ligne de titres) :</p>
        <textarea id="impPaste" rows="5" placeholder="Sélectionnez les cellules dans Excel, Ctrl+C, puis collez ici (Ctrl+V)"></textarea>
        <div class="actions-row"><button type="button" class="btn" id="impPasteGo">Analyser le texte collé</button>
          <button type="button" class="btn ghost" data-action="${K.key}ImportTemplate">${icon('download')} Télécharger un modèle</button></div>`,
      onMount(form) {
        const next = (rows) => { try { impMapping(toTable(rows)); } catch (e) { toast(e.message, 'bad'); } };
        const fromFile = async (file) => { if (!file) return; try { next(await readTableFile(file)); } catch (e) { toast(e.message || 'Fichier illisible', 'bad'); } };
        $('#impFile', form).addEventListener('change', (e) => fromFile(e.target.files[0]));
        const drop = $('#impDrop', form);
        drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); fromFile(e.dataTransfer.files[0]); });
        $('#impPasteGo', form).onclick = () => { const t = $('#impPaste', form).value; if (!t.trim()) return toast("Collez d'abord des cellules", 'warn'); next(parseCsv(t)); };
      },
    });
  }
  function impMapping(table) {
    const fields = impFields(), map = autoMap(fields, table.headers);
    let plan = null;
    openModal({
      title: 'Importer des dépenses — colonnes', wide: true, submitLabel: 'Importer',
      footExtra: '<button type="button" class="btn ghost" id="impBack">← Autre fichier</button>',
      body: `<p class="small muted">${table.rows.length} ligne(s) lue(s). Vérifiez à quelle colonne de votre fichier correspond chaque information :</p>
        <div class="map-grid">${fields.map((f) => `<label class="field"><span>${esc(f.label)}${f.req ? ' *' : ''}</span>
          <select data-map="${f.k}"><option value="">— aucune —</option>${table.headers.map((h, i) => `<option value="${i}" ${map[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="form-grid" style="margin-top:14px">
          ${MULTI ? field('Ferme (si pas de colonne Ferme)', sel('unit', units().filter((u) => u.active !== false).map((u) => [u.id, u.name]), curUnit().id)) : ''}
          ${field('Payé avec (si pas de colonne)', sel('wallet', [['', 'Mon argent (hors trésorerie)'], ...walletOpts()], ''))}
          ${field('Lignes sans catégorie reconnue', sel('defaultCat', [['', 'Ne pas importer (erreur)'], ...fcOptions(false)], ''), 'full')}
          ${field('Date si la cellule est vide', inp('defaultDate', today(), 'type="date"'))}
          <label class="check full"><input type="checkbox" name="createCats" checked> Créer automatiquement les catégories inconnues</label>
          <label class="check full"><input type="checkbox" name="skipDup" checked> Ignorer les dépenses déjà enregistrées (même date, montant, catégorie et description)</label>
        </div>
        <div id="impPreview"></div>`,
      onMount(form) {
        $('#impBack', form).onclick = () => impWizard();
        const refresh = () => {
          const m = {}; $$('[data-map]', form).forEach((s) => { if (s.value !== '') m[s.dataset.map] = Number(s.value); });
          const missing = fields.filter((f) => f.req && m[f.k] == null);
          const btn = $('button[type=submit]', form);
          if (missing.length) { plan = null; btn.disabled = true; $('#impPreview', form).innerHTML = `<p class="neg small">Choisissez la colonne : ${missing.map((f) => esc(f.label)).join(', ')}</p>`; return; }
          const E = form.elements;
          plan = impPlan(table, m, { unit: E.unit?.value, wallet: E.wallet.value, defaultCat: E.defaultCat.value, defaultDate: E.defaultDate.value, createCats: E.createCats.checked, skipDup: E.skipDup.checked });
          $('#impPreview', form).innerHTML = impPreview(plan);
          btn.textContent = `Importer ${plan.items.length} dépense(s)`; btn.disabled = !plan.items.length;
        };
        form.addEventListener('change', refresh);
        refresh();
      },
      onSubmit() {
        if (!plan || !plan.items.length) return false;
        impLast = impApply(plan);
        impSummary(plan, impLast);
        return false;
      },
    });
  }
  function impPreview(plan) {
    const list = (arr, cls) => (arr.length ? `<details class="imp-msgs ${cls}" ${cls === 'bad' ? 'open' : ''}><summary>${arr.length} ${cls === 'bad' ? 'ligne(s) ignorée(s)' : 'remarque(s)'}</summary><ul>${arr.slice(0, 50).map((e) => `<li>Ligne ${e.line} : ${esc(e.msg)}</li>`).join('')}${arr.length > 50 ? `<li>… et ${arr.length - 50} autre(s)</li>` : ''}</ul></details>` : '');
    const pathOf = (id) => { const out = []; let c = fcById(id) || plan.created.find((x) => x.id === id); while (c) { out.unshift(c.name); c = c.parentId ? fcById(c.parentId) || plan.created.find((x) => x.id === c.parentId) : null; } return out.join(' › '); };
    const used = new Set(plan.items.map((x) => x.rec.catId));
    const newCats = plan.created.filter((c) => used.has(c.id)).map((c) => pathOf(c.id));
    const units2 = MULTI ? [...new Set(plan.items.map((x) => x.rec.unitId))] : [];
    return `<h3 style="margin-top:16px">Aperçu</h3>
      <div class="chips"><div class="chip">Dépenses<b>${plan.items.length}</b></div><div class="chip">Total<b>${money(sum(plan.items, (x) => x.rec.amount))}</b></div><div class="chip">Nouvelles catégories<b>${newCats.length}</b></div><div class="chip">Erreurs<b class="${plan.errors.length ? 'neg' : ''}">${plan.errors.length}</b></div>${units2.length > 1 ? `<div class="chip">Fermes<b>${units2.length}</b></div>` : ''}</div>
      ${list(plan.errors, 'bad')}${list(plan.warnings, 'warn')}
      ${newCats.length ? `<p class="hint">Nouvelles catégories : ${newCats.slice(0, 12).map(esc).join(' ; ')}${newCats.length > 12 ? '…' : ''}</p>` : ''}
      <div class="table-scroll"><table class="mini-tbl"><thead><tr><th>Date</th><th>Catégorie</th><th>${esc(K.partyLabel)} / détail</th>${MULTI ? '<th>Ferme</th>' : ''}<th class="num">Montant</th></tr></thead><tbody>
      ${plan.items.slice(0, 30).map((x) => `<tr><td>${fmtDate(x.rec.date)}</td><td>${esc(pathOf(x.rec.catId))}${x.newCat ? ' <span class="badge ok">nouvelle</span>' : ''}</td><td>${esc([x.rec.supplier, x.rec.artisan && `artisan : ${x.rec.artisan}`, x.rec.note].filter(Boolean).join(' — '))}</td>${MULTI ? `<td>${esc(unitById(x.rec.unitId)?.name || '')}</td>` : ''}<td class="num">${money(x.rec.amount)}</td></tr>`).join('')}
      </tbody></table></div>${plan.items.length > 30 ? `<p class="hint">… et ${plan.items.length - 30} autre(s)</p>` : ''}`;
  }
  function impSummary(plan, b) {
    openModal({
      title: 'Import terminé', readOnly: true,
      body: `<div class="chips"><div class="chip">Dépenses importées<b>${b.exps.length}</b></div><div class="chip">Total<b>${money(sum(plan.items, (x) => x.rec.amount))}</b></div><div class="chip">Catégories créées<b>${b.cats.length}</b></div>${K.partyColl ? `<div class="chip">${esc(K.L.parties || 'Bénéficiaires')} créés<b>${b.parties.length}</b></div>` : ''}${K.artisanColl ? `<div class="chip">Artisans créés<b>${b.artisans.length}</b></div>` : ''}<div class="chip">Mouvements de trésorerie<b>${b.tx.length}</b></div></div>
        ${plan.errors.length ? `<p class="small neg">${plan.errors.length} ligne(s) ignorée(s) à cause d'erreurs.</p>` : ''}
        <p class="small">Les dépenses importées sont « non déclarées » : ajoutez-les à un relevé quand vous voulez les envoyer${K.payer ? ` à ${esc(farmPayer())}` : ''}. Elles restent modifiables normalement.</p>`,
      footExtra: `<button type="button" class="btn primary" data-action="${K.key}ImportSee">Voir les dépenses</button>
        <button type="button" class="btn danger" data-action="${K.key}ImportUndo">Annuler l'import</button>`,
    });
  }
  Object.assign(ACTIONS, {
    [`${K.key}Import`]: () => impWizard(),
    [`${K.key}ImportTemplate`]: () => impTemplate(),
    [`${K.key}ImportUndo`]: () => impUndo(),
    [`${K.key}ImportSee`]: () => { closeModal(); go(`#/${K.key}-exp`); },
  });

  /* ------------------------------ Export Excel complet ------------------------------ */
  // Classeur : dépenses, relevés, remboursements, totaux par catégorie et par mois
  // (+ bénéficiaires, artisans, chantiers et rénovations pour la zakat).
  function xlsExportForm() {
    openModal({
      title: `Exporter vers Excel — ${MULTI ? 'fermes' : farmName()}`,
      submitLabel: 'Télécharger le fichier Excel',
      body: `<div class="form-grid">
        ${MULTI ? field('Ferme', sel('unit', [[curUnit().id, `${curUnit().name} (ouverte)`], ['__all', 'Toutes les fermes'], ...units().filter((u) => u.id !== curUnit().id).map((u) => [u.id, u.name])], curUnit().id), 'full') : ''}
        ${field('Période', sel('period', [['all', 'Tout'], ['year', `Année ${today().slice(0, 4)}`], ['month', 'Un mois'], ['range', 'Du … au …']], 'all'))}
        <div class="xp-month">${field('Mois', inp('month', today().slice(0, 7), 'type="month"'))}</div>
        <div class="xp-range">${field('Du', inp('from', `${today().slice(0, 4)}-01-01`, 'type="date"'))}${field('Au', inp('to', today(), 'type="date"'))}</div>
      </div>
      <p class="hint">Feuilles : dépenses, relevés, remboursements, totaux par catégorie et par mois${K.partyColl ? `, ${K.L.parties.toLowerCase()}` : ''}${K.artisanColl ? ', artisans, chantiers, rénovations' : ''}. Montants et dates sont de vrais nombres et dates Excel (tri, filtres, sommes).</p>`,
      onMount(form) {
        const upd = () => { const p = form.elements.period.value; $('.xp-month', form).hidden = p !== 'month'; $('.xp-range', form).hidden = p !== 'range'; };
        form.addEventListener('change', upd); upd();
      },
      onSubmit(f) {
        const y = today().slice(0, 4);
        const inPeriod = (d) => f.period === 'all' || (f.period === 'year' ? (d || '').startsWith(y) : f.period === 'month' ? (d || '').startsWith(f.month) : (!f.from || d >= f.from) && (!f.to || d <= f.to));
        const unitOk = (x) => !MULTI || f.unit === '__all' || unitOf(x) === f.unit;
        const label = f.period === 'all' ? 'tout' : f.period === 'year' ? y : f.period === 'month' ? f.month : `${f.from}_${f.to}`;
        const who = MULTI ? (f.unit === '__all' ? 'toutes-fermes' : unitById(f.unit)?.name) : '';
        xlsExport({ inPeriod, unitOk, allUnits: MULTI && f.unit === '__all' }, [who, label].filter(Boolean).join(' '));
      },
    });
  }
  function xlsExport({ inPeriod, unitOk, allUnits }, fname) {
    if (ensureRefs()) save();
    const exps = db[K.exps].filter((e) => unitOk(e) && inPeriod(e.date)).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
    const reps = db[K.reps].filter((r) => unitOk(r) && (inPeriod(r.date) || repExpenses(r).some((e) => inPeriod(e.date))));
    const U = allUnits ? [{ h: 'Ferme', t: 's' }] : [];
    const uName = (x) => (allUnits ? [unitName(x)] : []);
    const A = !!K.artisanColl;
    const sheets = [];
    sheets.push({
      name: 'Dépenses',
      cols: [...(REFS ? [{ h: 'N°', t: 's' }] : []), { h: 'Date', t: 'd' }, ...U, { h: 'Catégorie', t: 's' }, { h: 'Sous-catégorie', t: 's' }, { h: 'Sous-sous-catégorie', t: 's' }, { h: K.partyLabel, t: 's' }, ...(A ? [{ h: 'Artisan', t: 's' }, { h: 'Chantier', t: 's' }] : []), { h: 'Description', t: 's' }, { h: 'Payé avec', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Relevé', t: 's' }, ...(REFS ? [{ h: 'Justificatifs', t: 'n' }] : []), { h: 'Montant', t: 'n' }],
      rows: exps.map((e) => { const ch = fcChain(e.catId).map((c) => c.name); return [...(REFS ? [e.ref || ''] : []), e.date, ...uName(e), ch[0] || '(sans catégorie)', ch[1] || '', ch[2] || '', e.supplier || '', ...(A ? [artName(e, true), jobLabel(e)] : []), e.note || '', e.walletId ? walletName(e.walletId) : 'Hors trésorerie', expState(e)[0], fRep(e)?.number || '', ...(REFS ? [rcCount(e)] : []), round2(num(e.amount))]; }),
      foot: [`${exps.length} dépense(s)`, ...(REFS ? [''] : []), ...U.map(() => ''), '', '', '', '', ...(A ? ['', ''] : []), '', '', '', ...(REFS ? [''] : []), 'Total', round2(sum(exps, (e) => num(e.amount)))],
    });
    sheets.push({
      name: 'Relevés',
      cols: [{ h: 'N°', t: 's' }, ...U, { h: 'Date', t: 'd' }, { h: 'Du', t: 'd' }, { h: 'Au', t: 'd' }, { h: 'Remboursé par', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Dépenses', t: 'n' }, { h: 'Total', t: 'n' }, { h: 'Remboursé', t: 'n' }, { h: 'Reste', t: 'n' }],
      rows: reps.map((r) => [r.number, ...uName(r), r.date, r.from || '', r.to || '', r.payer || farmPayer(), repStatus(r)[0], repExpenses(r).filter(fCounted).length, repTotal(r), repPaid(r), repRest(r)]),
      foot: ['Total', ...U.map(() => ''), '', '', '', '', '', '', round2(sum(reps, repTotal)), round2(sum(reps, repPaid)), round2(sum(reps, (r) => repRest(r)))],
    });
    const pays = reps.flatMap((r) => (r.payments || []).map((p) => ({ r, p })));
    sheets.push({
      name: 'Remboursements',
      cols: [{ h: 'Date', t: 'd' }, { h: 'Relevé', t: 's' }, ...U, { h: 'Encaissé dans', t: 's' }, { h: 'Note', t: 's' }, { h: 'Montant', t: 'n' }],
      rows: pays.sort((a, b) => (a.p.date || '').localeCompare(b.p.date || '')).map(({ r, p }) => [p.date, r.number, ...uName(r), p.walletId ? walletName(p.walletId) : 'Hors trésorerie', p.note || '', round2(num(p.amount))]),
      foot: ['Total', '', ...U.map(() => ''), '', '', round2(sum(pays, (x) => num(x.p.amount)))],
    });
    const { t, none } = catTotals(exps), catRows = [];
    const walk = (pid, lvl) => fcKids(pid).forEach((c) => { if (!t[c.id]) return; catRows.push([`${'    '.repeat(lvl)}${c.name}`, fcPath(c.id), ['Catégorie', 'Sous-catégorie', 'Sous-sous-catégorie'][lvl] || '', round2(t[c.id])]); walk(c.id, lvl + 1); });
    walk('', 0);
    if (none > 0) catRows.push(['(sans catégorie)', '', '', round2(none)]);
    sheets.push({ name: 'Par catégorie', cols: [{ h: 'Catégorie', t: 's' }, { h: 'Chemin complet', t: 's' }, { h: 'Niveau', t: 's' }, { h: 'Montant', t: 'n' }], rows: catRows, foot: ['Total', '', '', round2(sum(exps, (e) => num(e.amount)))] });
    const months = [...new Set(exps.map((e) => e.date.slice(0, 7)))].sort();
    const roots = fcKids('').filter((c) => t[c.id]);
    sheets.push({
      name: 'Par mois',
      cols: [{ h: 'Mois', t: 's' }, ...roots.map((c) => ({ h: c.name, t: 'n' })), { h: 'Total', t: 'n' }],
      rows: months.map((m) => { const l = exps.filter((e) => e.date.startsWith(m)), tt = catTotals(l).t; return [fmtMonth(m), ...roots.map((c) => round2(tt[c.id] || 0)), round2(sum(l, (e) => num(e.amount)))]; }),
      foot: ['Total', ...roots.map((c) => round2(t[c.id])), round2(sum(exps, (e) => num(e.amount)))],
    });
    for (const fn of EXTRA_SHEETS) sheets.push(...fn(exps));
    exportXlsx(`${K.key === 'zakat' ? 'zakat' : 'ferme'} ${fname}`, sheets);
  }
  Object.assign(ACTIONS, { [`${K.key}Export`]: () => xlsExportForm() });

  /* ------------------------------ Fermes (liste) ------------------------------ */
  if (MULTI) {
    const uStats = (u) => {
      const ex = db[K.exps].filter((e) => unitOf(e) === u.id), rp = db[K.reps].filter((r) => unitOf(r) === u.id);
      const m = today().slice(0, 7), y = today().slice(0, 4);
      const free = sum(ex.filter((e) => !e.reportId), (e) => num(e.amount)), wait = sum(rp, (r) => Math.max(0, repRest(r)));
      return { n: ex.length, month: sum(ex.filter((e) => e.date.startsWith(m)), (e) => num(e.amount)), year: sum(ex.filter((e) => e.date.startsWith(y)), (e) => num(e.amount)), free, wait, pending: free + wait, refunded: sum(rp, repPaid), reps: rp.length };
    };
    function viewUnits() {
      const all = units(), cur = curUnit();
      const rows = all.map((u) => ({ u, s: uStats(u) })).sort((a, b) => (a.u.active === false) - (b.u.active === false) || a.u.name.localeCompare(b.u.name, 'fr'));
      const act = rows.filter((x) => x.u.active !== false);
      const html = `
        <div class="chips"><div class="chip">Fermes<b>${act.length}</b></div><div class="chip">Dépenses ${today().slice(0, 4)}<b>${money(sum(act, (x) => x.s.year))}</b></div><div class="chip">À récupérer (total)<b class="neg">${money(sum(act, (x) => x.s.pending))}</b></div><div class="chip">Remboursé<b class="pos">${money(sum(act, (x) => x.s.refunded))}</b></div></div>
        <div class="unit-grid">${rows.map(({ u, s }) => `<div class="card unit-tile ${u.id === cur.id ? 'cur' : ''} ${u.active === false ? 'off' : ''}" style="--u:${unitColor(u)}">
          <div class="unit-tile-head"><h3>${esc(u.name)}</h3>${u.id === cur.id ? '<span class="badge info">ferme ouverte</span>' : u.active === false ? '<span class="badge bad">inactive</span>' : ''}</div>
          <div class="muted small">Remboursée par ${esc(u.payer || K.payer)}${u.note ? ` · ${esc(u.note)}` : ''}</div>
          <div class="unit-nums">
            <div><span>Ce mois</span><b>${money(s.month)}</b></div>
            <div><span>Année</span><b>${money(s.year)}</b></div>
            <div><span>À récupérer</span><b class="${s.pending > EPS ? 'neg' : ''}">${money(s.pending)}</b></div>
            <div><span>Hors relevé</span><b>${money(s.free)}</b></div>
          </div>
          <div class="actions-row" style="margin-top:10px">
            ${u.active !== false ? `<button class="btn sm primary" data-action="${K.key}UnitOpen" data-id="${u.id}">${icon('eye')} Ouvrir</button>` : ''}
            <button class="btn sm" data-action="${K.key}UnitEdit" data-id="${u.id}">${icon('edit')} Modifier</button>
          </div></div>`).join('')}</div>
        <p class="hint">Chaque ferme a sa propre comptabilité : ses dépenses, ses relevés, son caissier et ses remboursements. Les catégories de dépenses sont communes à toutes les fermes.</p>`;
      return { title: 'Fermes', html, actions: `${REFS ? `<button class="btn" data-action="${K.key}Printer" title="Imprimante d'étiquettes QR">${icon('qr')}<span class="lbl">Imprimante QR</span></button>` : ''}<button class="btn primary" data-action="${K.key}UnitEdit">${icon('plus')}<span class="lbl">Ferme</span></button>` };
    }
    function unitForm(id) {
      const u = id ? unitById(id) : null;
      const s = u ? uStats(u) : null, used = s && (s.n || s.reps);
      openModal({
        title: u ? `Modifier — ${u.name}` : 'Nouvelle ferme',
        body: `<div class="form-grid">
          ${field('Nom de la ferme *', inp('name', u?.name || '', 'required autocomplete="off" placeholder="ex. Ferme de Bouira"'), 'full')}
          ${field(`Remboursée par (${K.payerRole})`, inp('payer', u?.payer || K.payer), 'full')}
          ${field('Note', inp('note', u?.note || '', 'placeholder="ex. lieu, superficie, élevage…"'), 'full')}
          ${REFS ? field('Préfixe des numéros de dépenses', inp('prefix', u?.prefix || '', `maxlength="6" autocomplete="off" style="text-transform:uppercase" placeholder="${esc(u ? unitPrefix(u) : 'auto')}"`) + `<span class="hint">ex. ${esc(u ? unitPrefix(u) : 'FB')} → ${esc(u ? unitPrefix(u) : 'FB')}-${today().slice(0, 4)}-0001 (vide = automatique ; les numéros déjà donnés ne changent pas)</span>`, 'full') : ''}
          ${field('Couleur', `<div class="swatches">${(() => { const curC = u ? unitColor(u) : UNIT_COLORS.find((c) => !units().some((x) => unitColor(x) === c)) || UNIT_COLORS[units().length % UNIT_COLORS.length]; return [...new Set([...UNIT_COLORS, curC])].map((c) => `<label class="swatch" style="--u:${c}" title="${c}"><input type="radio" name="color" value="${c}" ${c === curC ? 'checked' : ''}><span></span></label>`).join(''); })()}</div>`, 'full')}
          ${u ? `<label class="check"><input type="checkbox" name="active" ${u.active !== false ? 'checked' : ''}> Active</label>` : ''}
        </div>`,
        footExtra: u ? `<button type="button" class="btn danger" data-action="${K.key}UnitDel" data-id="${u.id}" ${used || units().length < 2 ? `disabled title="${used ? 'Cette ferme a des dépenses ou des relevés : désactivez-la plutôt' : 'Il faut au moins une ferme'}"` : ''}>${icon('trash')} Supprimer</button>` : '',
        onSubmit(f) {
          const name = f.name.trim();
          if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
          if (units().some((x) => x.id !== id && norm(x.name) === norm(name))) { toast('Cette ferme existe déjà', 'bad'); return false; }
          const prefix = REFS ? String(f.prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
          if (prefix && units().some((x) => x.id !== id && unitPrefix(x) === prefix)) { toast(`Le préfixe ${prefix} est déjà utilisé par une autre ferme`, 'bad'); return false; }
          const rec = { name, payer: f.payer.trim() || K.payer, note: f.note.trim(), ...(REFS ? { prefix } : {}), color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '', active: u ? f.active === 'on' : true };
          if (u && !rec.active && units().filter((x) => x.active !== false && x.id !== u.id).length === 0) { toast('Il faut au moins une ferme active', 'bad'); return false; }
          if (u) { const renamed = u.name !== name; Object.assign(u, rec); if (renamed) for (const e of db[K.exps]) if (e.txId && unitOf(e) === u.id) syncFarmExpTx(e); }
          else { const nu = { id: uid(), createdAt: Date.now(), ...rec }; units().push(nu); setUnit(nu.id); }
          commit(); toast(u ? 'Ferme modifiée' : `Ferme « ${name} » créée et ouverte`);
        },
      });
    }
    ROUTES[`${K.key}-units`] = viewUnits;
    Object.assign(ACTIONS, {
      [`${K.key}Unit`]: (d) => { if (!unitById(d.id)) return; setUnit(d.id); render(); toast(`Ferme ouverte : ${unitById(d.id).name}`); },
      [`${K.key}UnitOpen`]: (d) => { if (!unitById(d.id)) return; setUnit(d.id); go(`#/${K.key}`); },
      [`${K.key}UnitEdit`]: (d) => unitForm(d.id),
      [`${K.key}UnitDel`]: (d) => {
        const u = unitById(d.id); if (!u || units().length < 2) return;
        const s = uStats(u); if (s.n || s.reps) return;
        if (!confirm(`Supprimer la ferme « ${u.name} » ?`)) return;
        db[K.unitColl] = units().filter((x) => x.id !== u.id); closeModal(); commit(); go(`#/${K.key}-units`);
      },
    });
  }

  /* ------------------------------ Bénéficiaires ------------------------------ */
  const EXTRA_SHEETS = []; // feuilles Excel ajoutées par les blocs bénéficiaires / artisans
  function partyPrintSummary() { return ''; }
  function partyAddType() {}
  function artName() { return ''; }
  function artTag() { return ''; }
  function artFieldHtml() { return ''; }
  function bindArtField() {}
  function artisanFor() { return null; }
  function artPrintSummary() { return ''; }
  function applyJob() { return true; }
  function bindJobSelect() {}
  function jobsCard() { return ''; }
  function renoCard() { return ''; }
  function artRest() { return 0; }
  function jobLabel() { return ''; }
  function partyFor() { return null; }
  function findParty() { return null; }
  function checkPartyType() { return true; }
  if (K.partyColl) {
    const PT = Object.fromEntries(K.partyTypes.map(([k, label, root]) => [k, { label, root }]));
    const ptLabel = (k) => PT[k]?.label || 'Autre';
    const AID_TYPES = K.partyTypes.filter(([, , root]) => root).map(([k]) => k);
    // Un bénéficiaire peut cumuler plusieurs types d'aide (ex. nécessiteux + rénovation) ;
    // le salaire des enseignants est réservé aux bénéficiaires de type « enseignant », qui peuvent aussi recevoir les autres aides.
    const ptTypes = (pt) => (Array.isArray(pt?.types) ? pt.types : pt?.type && pt.type !== 'other' ? [pt.type] : []);
    const ptHas = (pt, k) => ptTypes(pt).includes(k);
    const ptLabels = (pt) => ptTypes(pt).map(ptLabel).join(' + ') || 'Autre';
    const ptBadges = (pt) => (ptTypes(pt).length ? ptTypes(pt) : ['other']).map((k) => `<span class="badge ${k === 'teacher' ? 'info' : ''}">${esc(ptLabel(k))}</span>`).join(' ');
    const setTypes = (pt, types) => { pt.types = AID_TYPES.filter((k) => types.includes(k)); pt.type = pt.types[0] || 'other'; };
    const parties = () => db[K.partyColl];
    const pById = (id) => byId(parties(), id);
    // Identifiant stable à partir du nom (même bénéficiaire = même fiche sur tous les appareils)
    const partyKey = (name) => slugId(name) || Array.from(name.trim()).map((c) => c.codePointAt(0).toString(36)).join('').slice(0, 60);
    const typeFromCat = (catId) => K.partyTypes.find(([, , root]) => root && fcChain(catId)[0]?.name === root)?.[0] || '';
    findParty = (name) => parties().find((x) => norm(x.name) === norm(name)) || null;
    // Contrôle avant d'enregistrer une aide : renvoie false pour annuler
    checkPartyType = (name, catId) => {
      const pt = findParty(name), t = typeFromCat(catId);
      if (!pt || !t || ptHas(pt, t)) return true;
      if (t === 'teacher') {
        if (!confirm(`« ${pt.name} » n'est pas enseignant du Coran : cette catégorie est réservée aux enseignants.\n\nL'ajouter comme enseignant du Coran ?`)) return false;
      }
      setTypes(pt, [...ptTypes(pt), t]);
      setTimeout(() => toast(`${pt.name} : type « ${ptLabel(t)} » ajouté`), 1200);
      return true;
    };
    partyAddType = (pt, catId) => { const t = typeFromCat(catId); if (pt && t && !ptHas(pt, t)) setTypes(pt, [...ptTypes(pt), t]); };
    partyFor = (name, catId) => {
      const n = norm(name);
      let pt = parties().find((x) => norm(x.name) === n);
      if (!pt) {
        const id = `${K.key}p-${partyKey(name)}`;
        pt = pById(id) || { id, createdAt: Date.now(), name: name.trim(), types: typeFromCat(catId) ? [typeFromCat(catId)] : [], type: typeFromCat(catId) || 'other', phone: '', address: '', family: '', monthly: '', note: '', active: true };
        if (!pById(id)) parties().push(pt);
      }
      return pt;
    };
    // Dépenses déjà saisies avec un nom mais sans fiche : on crée les fiches
    const ensureParties = () => {
      let ch = false;
      for (const e of db[K.exps]) if (e.supplier && !(e.partyId && pById(e.partyId))) { e.partyId = partyFor(e.supplier, e.catId).id; ch = true; }
      return ch;
    };
    const pExps = (id) => db[K.exps].filter((e) => e.partyId === id);
    const pStats = (id) => {
      const ex = pExps(id).filter(fCounted), y = today().slice(0, 4);
      const last = ex.reduce((m, e) => (e.date > m ? e.date : m), '');
      return { total: sum(ex, (e) => num(e.amount)), year: sum(ex.filter((e) => e.date.startsWith(y)), (e) => num(e.amount)), count: ex.length, last };
    };
    const defaultCatFor = (pt, kind) => {
      const t = kind === 'salary' ? 'teacher' : ptTypes(pt).find((k) => k !== 'teacher') || '';
      const root = db[K.cats_coll].find((c) => !c.parentId && c.name === PT[t]?.root);
      if (!root) return '';
      const sal = t === 'teacher' && fcKids(root.id).find((c) => /salaire/i.test(c.name));
      return (sal || root).id;
    };
    partyPrintSummary = (list) => {
      const m = new Map();
      for (const e of list) { const k = e.partyId || ''; m.set(k, (m.get(k) || 0) + num(e.amount)); }
      if (m.size < 1) return '';
      const rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
      return `<h3 style="margin-top:18px">Récapitulatif par ${K.partyLabel.toLowerCase()}</h3>
        <table><thead><tr><th>${K.partyLabel}</th><th>Type</th><th class="num">Montant</th></tr></thead><tbody>
        ${rows.map(([id, v]) => { const pt = pById(id); return `<tr><td>${esc(pt?.name || '(non précisé)')}</td><td>${pt ? esc(ptLabels(pt)) : ''}</td><td class="num">${money(v)}</td></tr>`; }).join('')}</tbody></table>`;
    };

    let partyArtisansCard = () => '';
    EXTRA_SHEETS.push((exps) => {
      const inP = new Map(); for (const e of exps.filter(fCounted)) if (e.partyId) inP.set(e.partyId, [(inP.get(e.partyId)?.[0] || 0) + 1, (inP.get(e.partyId)?.[1] || 0) + num(e.amount)]);
      const list = parties().filter((p) => inP.has(p.id) || p.active !== false).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      return [{ name: K.L.parties, cols: [{ h: 'Nom', t: 's' }, { h: "Type(s) d'aide", t: 's' }, { h: 'Téléphone', t: 's' }, { h: 'Adresse', t: 's' }, { h: 'Personnes au foyer', t: 's' }, { h: 'Salaire mensuel', t: 'n' }, { h: 'Aides (période)', t: 'n' }, { h: 'Montant (période)', t: 'n' }, { h: 'Total reçu', t: 'n' }, { h: 'Dernière aide', t: 'd' }, { h: 'Statut', t: 's' }, { h: 'Note', t: 's' }],
        rows: list.map((p) => { const st = pStats(p.id), x = inP.get(p.id) || [0, 0]; return [p.name, ptLabels(p), p.phone || '', p.address || '', p.family || '', num(p.monthly) || '', x[0], round2(x[1]), round2(st.total), st.last || '', p.active === false ? 'Inactif' : 'Actif', p.note || '']; }),
        foot: [`${list.length} ${K.partyLabel.toLowerCase()}(s)`, '', '', '', '', '', sum(list, (p) => inP.get(p.id)?.[0] || 0), round2(sum(list, (p) => inP.get(p.id)?.[1] || 0)), round2(sum(list, (p) => pStats(p.id).total)), '', '', ''] }];
    });
    const partyRows = (list) => list.map(({ p: pt, st }) => `<tr class="clickable" data-action="go" data-href="#/${K.key}-party/${pt.id}">
      ${td('', `${esc(pt.name)} ${ptBadges(pt)}${pt.active === false ? ' <span class="badge bad">inactif</span>' : ''}`, 'td-main')}
      ${td('Téléphone', pt.phone ? `<a href="tel:${esc(pt.phone)}">${esc(pt.phone)}</a>` : '—')}
      ${td('Dernière aide', st.last ? fmtDate(st.last) : '—')}
      ${td('Cette année', money(st.year), 'num')}
      ${td('Total reçu', `<b>${money(st.total)}</b>`, 'num')}
      ${td('', btnI(`${K.key}PartyAid`, 'plus', 'Nouvelle aide', `data-id="${pt.id}"`) + btnI(`${K.key}Party`, 'edit', 'Modifier', `data-id="${pt.id}"`), 'td-actions')}</tr>`);

    function viewParties() {
      if (ensureFarmCats() | ensureParties()) save();
      const q0 = `${K.key}_pq`, t0 = `${K.key}_pt`, a0 = `${K.key}_pa`;
      ui[q0] ??= ''; ui[t0] ??= ''; ui[a0] ??= 'active';
      const html = `<div class="toolbar">
          <input class="search" type="search" placeholder="Nom, téléphone, adresse…" data-filter="${q0}" value="${esc(ui[q0])}">
          <select data-filter="${t0}">${opts([['', 'Tous les types'], ...K.partyTypes.map(([k, l]) => [k, l])], ui[t0])}</select>
          <select data-filter="${a0}">${opts([['active', 'Actifs'], ['inactive', 'Inactifs'], ['', 'Tous']], ui[a0])}</select>
        </div><div id="list"></div>`;
      const list = () => {
        if (!parties().length) return empty('users', `Aucun ${K.partyLabel.toLowerCase()} pour le moment.`, `<button class="btn primary" data-action="${K.key}Party">${icon('plus')} Ajouter un ${K.partyLabel.toLowerCase()}</button>`);
        const q = norm(ui[q0]);
        const rows = parties().filter((x) => (!ui[t0] || (ui[t0] === 'other' ? !ptTypes(x).length : ptHas(x, ui[t0]))) && (!ui[a0] || (ui[a0] === 'active') === (x.active !== false)) && (!q || norm(`${x.name} ${x.phone} ${x.address} ${x.note}`).includes(q)))
          .map((x) => ({ p: x, st: pStats(x.id) })).sort((a, b) => (b.st.last || '').localeCompare(a.st.last || '') || a.p.name.localeCompare(b.p.name, 'fr'));
        if (!rows.length) return empty('eye', 'Aucun résultat.');
        const chips = `<div class="chips">${K.partyTypes.map(([k, l]) => { const r = rows.filter((x) => (k === 'other' ? !ptTypes(x.p).length : ptHas(x.p, k))); return r.length ? `<div class="chip">${esc(l)} (${r.length})<b>${money(sum(r, (x) => x.st.year))}</b></div>` : ''; }).join('')}</div>`;
        const foot = `<tfoot><tr>${td('', `${rows.length} ${K.partyLabel.toLowerCase()}(s)`, 'td-main')}${td('', '')}${td('', '')}${td('Cette année', money(sum(rows, (x) => x.st.year)), 'num')}${td('Total', money(sum(rows, (x) => x.st.total)), 'num')}${td('', '')}</tr></tfoot>`;
        return chips + table([K.partyLabel, 'Téléphone', 'Dernière aide', 'Cette année#', 'Total reçu#', ''], partyRows(rows), foot);
      };
      return { title: K.L.parties, html, list, actions: `${K.artisanColl ? `<a class="btn" href="#/${K.key}-artisans">${icon('tool')}<span class="lbl">Artisans</span></a>` : ''}<button class="btn primary" data-action="${K.key}Party">${icon('plus')}<span class="lbl">${K.partyLabel}</span></button>` };
    }

    function viewParty(id) {
      if (ensureParties()) save();
      const pt = pById(id);
      if (!pt) return { title: K.partyLabel, html: empty('eye', 'Fiche introuvable.', `<a class="btn" href="#/${K.key}-parties">Retour</a>`) };
      const st = pStats(id), ex = pExps(id).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
      const { t } = catTotals(ex.filter(fCounted));
      const html = `
        <p><a href="#/${K.key}-parties" class="small">← ${K.L.parties}</a></p>
        <div class="grid kpis">
          <div class="card kpi accent"><div class="label">Total reçu</div><div class="value">${money(st.total)}</div><div class="sub">${st.count} aide(s)</div></div>
          <div class="card kpi"><div class="label">Cette année</div><div class="value">${money(st.year)}</div><div class="sub">${today().slice(0, 4)}</div></div>
          <div class="card kpi"><div class="label">Dernière aide</div><div class="value" style="font-size:20px">${st.last ? fmtDate(st.last) : '—'}</div><div class="sub">${esc(ptLabels(pt))}</div></div>
          <div class="card kpi"><div class="label">${ptHas(pt, 'teacher') ? 'Salaire mensuel' : ptHas(pt, 'needy') ? 'Personnes au foyer' : 'Statut'}</div><div class="value" style="font-size:20px">${ptHas(pt, 'teacher') ? money(pt.monthly) : ptHas(pt, 'needy') ? esc(pt.family || '—') : pt.active === false ? 'Inactif' : 'Actif'}</div><div class="sub">${pt.active === false ? 'inactif' : 'actif'}</div></div>
        </div>
        <div class="actions-row" style="margin-bottom:14px">
          ${ptHas(pt, 'teacher') ? `<button class="btn primary" data-action="${K.key}PartyAid" data-id="${id}" data-kind="salary">${icon('pay')} Payer le salaire</button>` : ''}
          <button class="btn ${ptHas(pt, 'teacher') ? '' : 'primary'}" data-action="${K.key}PartyAid" data-id="${id}" data-kind="aid">${icon('plus')} Nouvelle aide</button>
          <button class="btn" data-action="${K.key}Party" data-id="${id}">${icon('edit')} Modifier la fiche</button>
        </div>
        <div class="grid-2">
          <div class="card section"><h3>Fiche</h3>
            <dl class="info-list">
              <dt>Type(s) d'aide</dt><dd>${ptBadges(pt)}</dd>
              <dt>Téléphone</dt><dd>${pt.phone ? `<a href="tel:${esc(pt.phone)}">${esc(pt.phone)}</a>` : '—'}</dd>
              <dt>Adresse</dt><dd>${esc(pt.address || '—')}</dd>
              ${ptHas(pt, 'needy') ? `<dt>Personnes au foyer</dt><dd>${esc(pt.family || '—')}</dd>` : ''}
              ${ptHas(pt, 'teacher') ? `<dt>Salaire mensuel</dt><dd>${money(pt.monthly)}</dd>` : ''}
              ${pt.note ? `<dt>Situation / note</dt><dd>${esc(pt.note)}</dd>` : ''}
            </dl>
          </div>
          <div class="card section"><h3>Aides par catégorie</h3>${catTree(ex.filter(fCounted))}</div>
        </div>
        ${renoCard(pt)}
        ${partyArtisansCard(ex)}
        ${K.jobColl && (db[K.jobColl].some((j) => j.partyId === id) || ptHas(pt, 'renovation')) ? jobsCard((j) => j.partyId === id, { partyId: id }) : ''}
        <div class="card section"><h3>Historique des aides</h3>
          ${ex.length ? table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows(ex)) : '<p class="muted small">Aucune aide enregistrée.</p>'}
        </div>`;
      return { title: pt.name, html, actions: `<button class="btn primary" data-action="${K.key}PartyAid" data-id="${id}">${icon('plus')}<span class="lbl">Aide</span></button>` };
    }

    function partyForm(id) {
      const pt = id ? pById(id) : null;
      const d = pt || { name: '', types: [AID_TYPES[0]], phone: '', address: '', family: '', monthly: '', note: '', active: true };
      const used = pt && pExps(pt.id).length;
      openModal({
        title: pt ? `Modifier — ${pt.name}` : `Nouveau ${K.partyLabel.toLowerCase()}`,
        body: `<div class="form-grid">
          ${field('Nom complet *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
          <fieldset class="access-box full"><legend>Types d'aide (plusieurs possibles)</legend><div class="pt-checks">${AID_TYPES.map((k) => `<label class="check"><input type="checkbox" name="pt_${k}" ${ptHas(d, k) ? 'checked' : ''}> ${esc(ptLabel(k))}</label>`).join('')}</div>
            <p class="hint" style="margin:6px 0 0">Ex. une famille nécessiteuse dont la maison est à rénover. Le salaire des enseignants est réservé aux enseignants, qui peuvent aussi recevoir les autres aides. Aucune case = « Autre ».</p></fieldset>
          ${field('Téléphone', inp('phone', d.phone, 'type="tel"'))}
          ${field('Adresse', inp('address', d.address), 'full')}
          <div class="p-needy">${field('Personnes au foyer', numInp('family', d.family, 'min="0" step="1"'))}</div>
          <div class="p-teacher">${field('Salaire mensuel', numInp('monthly', d.monthly, 'min="0"'))}</div>
          ${field('Situation / note', inp('note', d.note, 'placeholder="ex. veuve avec 3 enfants, maison à rénover…"'), 'full')}
          ${pt ? `<label class="check"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}> Actif</label>` : ''}
        </div>`,
        footExtra: pt ? `<button type="button" class="btn danger" data-action="${K.key}PartyDel" data-id="${pt.id}" ${used ? 'disabled title="Ce bénéficiaire a des aides : désactivez-le plutôt"' : ''}>${icon('trash')} Supprimer</button>` : '',
        onMount(form) {
          const upd = () => { $('.p-needy', form).hidden = !form.elements.pt_needy?.checked; $('.p-teacher', form).hidden = !form.elements.pt_teacher?.checked; };
          form.addEventListener('change', upd); upd();
        },
        onSubmit(f) {
          const name = f.name.trim();
          if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
          if (parties().some((x) => x.id !== id && norm(x.name) === norm(name))) { toast('Ce nom existe déjà', 'bad'); return false; }
          const types = AID_TYPES.filter((k) => f[`pt_${k}`] === 'on');
          const rec = { name, phone: f.phone.trim(), address: f.address.trim(), family: f.family, monthly: num(f.monthly) || '', note: f.note.trim(), active: pt ? f.active === 'on' : true };
          if (pt) {
            Object.assign(pt, rec); setTypes(pt, types);
            for (const e of pExps(pt.id)) { e.supplier = name; if (e.txId) syncFarmExpTx(e); }
          } else { const np = { id: `${K.key}p-${partyKey(name)}-${uid().slice(-4)}`, createdAt: Date.now(), ...rec }; setTypes(np, types); parties().push(np); }
          commit(); toast(`${K.partyLabel} enregistré`);
        },
      });
    }

    Object.assign(ROUTES, { [`${K.key}-parties`]: viewParties, [`${K.key}-party`]: (id) => viewParty(id) });
    Object.assign(ACTIONS, {
      [`${K.key}Party`]: (d) => partyForm(d.id),
      [`${K.key}PartyAid`]: (d) => { const pt = pById(d.id); if (!pt) return; if (ensureFarmCats()) save(); const kind = d.kind || (ptHas(pt, 'teacher') ? 'salary' : 'aid'); farmExpForm(null, { party: pt.name, catId: defaultCatFor(pt, kind), amount: kind === 'salary' && pt.monthly ? pt.monthly : '' }); },
      [`${K.key}PartyDel`]: (d) => {
        const pt = pById(d.id); if (!pt || pExps(pt.id).length) return;
        if (!confirm(`Supprimer « ${pt.name} » ?`)) return;
        db[K.partyColl] = parties().filter((x) => x.id !== pt.id); closeModal(); commit(); go(`#/${K.key}-parties`);
      },
    });

    /* ------------------------------ Artisans ------------------------------ */
    // Les artisans (menuisier, plombier, maçon…) réalisent les travaux chez les bénéficiaires.
    // Une aide peut indiquer l'artisan payé ; le bénéficiaire reste celui qui reçoit l'aide.
    if (K.artisanColl) {
      const TRADES = ['Maçon', 'Menuisier', 'Plombier', 'Électricien', 'Peintre', 'Carreleur', 'Ferronnier / soudeur', 'Étancheur', 'Plâtrier', 'Vitrier', 'Manœuvre', 'Autre'];
      // Métier deviné depuis la sous-catégorie de rénovation
      const TRADE_FROM_CAT = [[/ma[cç]onn/i, 'Maçon'], [/plomb/i, 'Plombier'], [/[ée]lectri/i, 'Électricien'], [/peint|finition/i, 'Peintre'], [/porte|fen[eê]tre|menuis|bois/i, 'Menuisier'], [/toit|[ée]tanch/i, 'Étancheur'], [/carrel/i, 'Carreleur'], [/fer|soud/i, 'Ferronnier / soudeur'], [/pl[aâ]tr/i, 'Plâtrier'], [/vitr/i, 'Vitrier']];
      const CAT_FROM_TRADE = [[/ma[cç]on/i, /ma[cç]onn/i], [/plomb/i, /plomb/i], [/[ée]lectri/i, /[ée]lectri/i], [/peint/i, /peint/i], [/menuis|vitr/i, /porte|fen[eê]tre/i], [/[ée]tanch/i, /toit|[ée]tanch/i], [/.*/, /main/i]];
      const tradeFromCat = (catId) => { const n = fcChain(catId).map((c) => c.name).reverse(); for (const x of n) for (const [re, t] of TRADE_FROM_CAT) if (re.test(x)) return t; return ''; };
      const arts = () => db[K.artisanColl];
      const aById = (id) => byId(arts(), id);
      const isRenoCat = (catId) => fcChain(catId)[0]?.name === PT.renovation?.root;
      const aExps = (id) => db[K.exps].filter((e) => e.artisanId === id);
      const aStats = (id) => {
        const ex = aExps(id).filter(fCounted), y = today().slice(0, 4);
        return { total: sum(ex, (e) => num(e.amount)), year: sum(ex.filter((e) => e.date.startsWith(y)), (e) => num(e.amount)), count: ex.length, last: ex.reduce((m, e) => (e.date > m ? e.date : m), ''), houses: new Set(ex.map((e) => e.partyId).filter(Boolean)).size };
      };
      artName = (e, withTrade) => { const a = e?.artisanId ? aById(e.artisanId) : null; return a ? `${a.name}${withTrade && a.trade ? ` (${a.trade})` : ''}` : ''; };
      artTag = (e) => { const a = e?.artisanId ? aById(e.artisanId) : null; return a ? `<span class="badge art-tag" title="Artisan">${icon('tool')} ${esc(a.name)}${a.trade ? ` · ${esc(a.trade)}` : ''}${jobLabel(e) ? ` · ${esc(jobLabel(e))}` : ''}</span> ` : ''; };
      artisanFor = (name, catId) => {
        let a = arts().find((x) => norm(x.name) === norm(name));
        if (!a) { a = { id: `${K.key}a-${partyKey(name)}-${uid().slice(-4)}`, createdAt: Date.now(), name: name.trim(), trade: tradeFromCat(catId), phone: '', note: '', active: true }; arts().push(a); }
        return a;
      };
      artFieldHtml = (d) => {
        const names = arts().filter((x) => x.active !== false).sort(byName);
        const cur = d.artisanId ? aById(d.artisanId)?.name || '' : '';
        return `<div class="p-art full" ${cur || isRenoCat(d.catId) ? '' : 'hidden'}>${field('Artisan qui a fait les travaux', inp('artisan', cur, 'list="artList" autocomplete="off" placeholder="ex. menuisier, plombier… (facultatif)"') + `<datalist id="artList">${names.map((a) => `<option value="${esc(a.name)}">${esc(a.trade || '')}</option>`).join('')}</datalist>`)}${K.jobColl ? `<label class="field p-job" hidden><span>Chantier</span><select name="jobId" data-val="${esc(d.jobId || '')}"></select></label>` : ''}</div>`;
      };
      bindArtField = (form) => {
        const box = $('.p-art', form); if (!box) return;
        // Affiché pour la rénovation ; ailleurs, un lien permet quand même d'indiquer un artisan
        let forced = false;
        const link = document.createElement('a');
        link.href = '#'; link.className = 'small art-show'; link.textContent = '+ Indiquer un artisan';
        link.onclick = (ev) => { ev.preventDefault(); forced = true; upd(); form.elements.artisan.focus(); };
        box.after(link);
        const upd = () => { box.hidden = !(forced || isRenoCat(form.elements.catId.value) || form.elements.artisan.value.trim()); link.hidden = !box.hidden; };
        form.addEventListener('change', upd); upd();
      };
      artPrintSummary = (list) => {
        const m = new Map();
        for (const e of list) if (e.artisanId) m.set(e.artisanId, (m.get(e.artisanId) || 0) + num(e.amount));
        if (!m.size) return '';
        return `<h3 style="margin-top:18px">Récapitulatif par artisan</h3>
          <table><thead><tr><th>Artisan</th><th>Métier</th><th>Chez</th><th class="num">Montant</th></tr></thead><tbody>
          ${[...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => { const a = aById(id); const who = [...new Set(list.filter((e) => e.artisanId === id).map((e) => e.supplier).filter(Boolean))].join(', '); return `<tr><td>${esc(a?.name || '')}</td><td>${esc(a?.trade || '')}</td><td>${esc(who)}</td><td class="num">${money(v)}</td></tr>`; }).join('')}</tbody></table>`;
      };
      partyArtisansCard = (ex) => {
        const m = new Map();
        for (const e of ex.filter(fCounted)) if (e.artisanId) m.set(e.artisanId, (m.get(e.artisanId) || 0) + num(e.amount));
        if (!m.size) return '';
        return `<div class="card section"><h3>Artisans intervenus</h3><div class="list farm-list">${[...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => { const a = aById(id); return a ? `<a class="list-item" href="#/${K.key}-artisan/${id}"><span><b>${esc(a.name)}</b> <span class="muted small">${esc(a.trade || '')}</span></span><b>${money(v)}</b></a>` : ''; }).join('')}</div></div>`;
      };

      function viewArtisans() {
        if (ensureFarmCats()) save();
        const q0 = `${K.key}_aq`, t0 = `${K.key}_at`;
        ui[q0] ??= ''; ui[t0] ??= '';
        const trades = [...new Set([...TRADES, ...arts().map((a) => a.trade).filter(Boolean)])];
        const html = `<p><a href="#/${K.key}-parties" class="small">← ${K.L.parties}</a></p><div class="toolbar">
            <input class="search" type="search" placeholder="Nom, métier, téléphone…" data-filter="${q0}" value="${esc(ui[q0])}">
            <select data-filter="${t0}">${opts([['', 'Tous les métiers'], ...trades.map((t) => [t, t])], ui[t0])}</select>
          </div><div id="list"></div>`;
        const list = () => {
          if (!arts().length) return empty('tool', "Aucun artisan pour le moment. Ajoutez vos menuisiers, plombiers, maçons… ou indiquez l'artisan en saisissant une aide de rénovation.", `<button class="btn primary" data-action="${K.key}Artisan">${icon('plus')} Ajouter un artisan</button>`);
          const q = norm(ui[q0]);
          const rows = arts().filter((a) => (!ui[t0] || a.trade === ui[t0]) && (!q || norm(`${a.name} ${a.trade} ${a.phone} ${a.note}`).includes(q)))
            .map((a) => ({ a, st: aStats(a.id) })).sort((x, y) => (y.st.last || '').localeCompare(x.st.last || '') || x.a.name.localeCompare(y.a.name, 'fr'));
          if (!rows.length) return empty('eye', 'Aucun résultat.');
          const foot = `<tfoot><tr>${td('', `${rows.length} artisan(s)`, 'td-main')}${td('', '')}${td('', '')}${td('Reste à payer', money(sum(rows, (x) => artRest(x.a.id))), 'num')}${td('Total', money(sum(rows, (x) => x.st.total)), 'num')}${td('', '')}</tr></tfoot>`;
          const openJobs = db[K.jobColl].filter((j) => j.status !== 'done' || jRest(j) > EPS);
          const top = openJobs.length ? jobsCard((j) => j.status !== 'done' || jRest(j) > EPS) : '';
          return top + table(['Artisan', 'Téléphone', 'Travaux', 'Reste à payer#', 'Total payé#', ''], rows.map(({ a, st }) => `<tr class="clickable" data-action="go" data-href="#/${K.key}-artisan/${a.id}">
            ${td('', `${esc(a.name)} ${a.trade ? `<span class="badge">${esc(a.trade)}</span>` : ''}${a.active === false ? ' <span class="badge bad">inactif</span>' : ''}`, 'td-main')}
            ${td('Téléphone', a.phone ? `<a href="tel:${esc(a.phone)}">${esc(a.phone)}</a>` : '—')}
            ${td('Travaux', st.count ? `${st.count} paiement(s) · ${st.houses} bénéficiaire(s)` : '—')}
            ${td('Reste à payer', artRest(a.id) > EPS ? `<b class="neg">${money(artRest(a.id))}</b>` : money(0), 'num')}
            ${td('Total payé', `<b>${money(st.total)}</b>`, 'num')}
            ${td('', btnI(`${K.key}ArtisanJob`, 'plus', 'Nouveaux travaux', `data-id="${a.id}"`) + btnI(`${K.key}Artisan`, 'edit', 'Modifier', `data-id="${a.id}"`), 'td-actions')}</tr>`), foot);
        };
        return { title: 'Artisans', html, list, actions: `<button class="btn primary" data-action="${K.key}Artisan">${icon('plus')}<span class="lbl">Artisan</span></button>` };
      }

      function viewArtisan(id) {
        const a = aById(id);
        if (!a) return { title: 'Artisan', html: empty('eye', 'Fiche introuvable.', `<a class="btn" href="#/${K.key}-artisans">Retour</a>`) };
        const st = aStats(id), ex = aExps(id).sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || 0) - (x.createdAt || 0));
        const byP = new Map();
        for (const e of ex.filter(fCounted)) { const k = e.partyId || ''; byP.set(k, (byP.get(k) || 0) + num(e.amount)); }
        const html = `
          <p><a href="#/${K.key}-artisans" class="small">← Artisans</a></p>
          <div class="grid kpis">
            <div class="card kpi accent"><div class="label">Total payé</div><div class="value">${money(st.total)}</div><div class="sub">${st.count} paiement(s)</div></div>
            <div class="card kpi"><div class="label">Cette année</div><div class="value">${money(st.year)}</div><div class="sub">${today().slice(0, 4)}</div></div>
            <div class="card kpi"><div class="label">Reste à payer</div><div class="value ${artRest(id) > EPS ? 'neg' : ''}">${money(artRest(id))}</div><div class="sub">${st.houses} bénéficiaire(s)</div></div>
            <div class="card kpi"><div class="label">Dernier travail</div><div class="value" style="font-size:20px">${st.last ? fmtDate(st.last) : '—'}</div><div class="sub">${esc(a.trade || 'métier non précisé')}</div></div>
          </div>
          <div class="actions-row" style="margin-bottom:14px">
            <button class="btn primary" data-action="${K.key}Job" data-artisan="${id}">${icon('plus')} Nouveau chantier</button>
            <button class="btn" data-action="${K.key}ArtisanJob" data-id="${id}">${icon('pay')} Paiement hors chantier</button>
            <button class="btn" data-action="${K.key}Artisan" data-id="${id}">${icon('edit')} Modifier la fiche</button>
          </div>
          <div class="grid-2">
            <div class="card section"><h3>Fiche</h3>
              <dl class="info-list">
                <dt>Métier</dt><dd>${esc(a.trade || '—')}</dd>
                <dt>Téléphone</dt><dd>${a.phone ? `<a href="tel:${esc(a.phone)}">${esc(a.phone)}</a>` : '—'}</dd>
                ${a.note ? `<dt>Note</dt><dd>${esc(a.note)}</dd>` : ''}
              </dl>
            </div>
            <div class="card section"><h3>Travaux par bénéficiaire</h3>
              ${byP.size ? `<div class="list farm-list">${[...byP.entries()].sort((x, y) => y[1] - x[1]).map(([pid, v]) => { const pt = pById(pid); return pt ? `<a class="list-item" href="#/${K.key}-party/${pid}"><span><b>${esc(pt.name)}</b> <span class="muted small">${esc(pt.address || '')}</span></span><b>${money(v)}</b></a>` : `<div class="list-item"><span class="muted">(bénéficiaire non précisé)</span><b>${money(v)}</b></div>`; }).join('')}</div>` : '<p class="muted small">Aucun travail enregistré.</p>'}
            </div>
          </div>
          ${jobsCard((j) => j.artisanId === id, { artisanId: id })}
          <div class="card section"><h3>Historique des paiements</h3>
            ${ex.length ? table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows(ex)) : '<p class="muted small">Aucun paiement enregistré.</p>'}
          </div>`;
        return { title: a.name, html, actions: `<button class="btn primary" data-action="${K.key}ArtisanJob" data-id="${id}">${icon('plus')}<span class="lbl">Travaux</span></button>` };
      }

      function artisanForm(id) {
        const a = id ? aById(id) : null;
        const d = a || { name: '', trade: '', phone: '', note: '', active: true };
        const used = a && aExps(a.id).length;
        const trades = [...new Set([...TRADES, ...arts().map((x) => x.trade).filter(Boolean)])];
        openModal({
          title: a ? `Modifier — ${a.name}` : 'Nouvel artisan',
          body: `<div class="form-grid">
            ${field('Nom *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
            ${field('Métier', inp('trade', d.trade, 'list="tradeList" autocomplete="off" placeholder="ex. Menuisier"') + `<datalist id="tradeList">${trades.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`)}
            ${field('Téléphone', inp('phone', d.phone, 'type="tel"'))}
            ${field('Note', inp('note', d.note, 'placeholder="ex. prix à la journée, quartier…"'), 'full')}
            ${a ? `<label class="check"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}> Actif</label>` : ''}
          </div>`,
          footExtra: a ? `<button type="button" class="btn danger" data-action="${K.key}ArtisanDel" data-id="${a.id}" ${used ? 'disabled title="Cet artisan a des travaux : désactivez-le plutôt"' : ''}>${icon('trash')} Supprimer</button>` : '',
          onSubmit(f) {
            const name = f.name.trim();
            if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
            if (arts().some((x) => x.id !== id && norm(x.name) === norm(name))) { toast('Cet artisan existe déjà', 'bad'); return false; }
            const rec = { name, trade: f.trade.trim(), phone: f.phone.trim(), note: f.note.trim(), active: a ? f.active === 'on' : true };
            if (a) { Object.assign(a, rec); for (const e of aExps(a.id)) if (e.txId) syncFarmExpTx(e); } else arts().push({ id: `${K.key}a-${partyKey(name)}-${uid().slice(-4)}`, createdAt: Date.now(), ...rec });
            commit(); toast('Artisan enregistré');
          },
        });
      }
      // Catégorie de rénovation proposée selon le métier
      const catForTrade = (trade) => {
        const root = db[K.cats_coll].find((c) => !c.parentId && c.name === PT.renovation?.root);
        if (!root) return '';
        const pair = CAT_FROM_TRADE.find(([re]) => re.test(trade || ''));
        return (pair && fcKids(root.id).find((c) => pair[1].test(c.name)))?.id || root.id;
      };

      /* ------------------------------ Chantiers ------------------------------ */
      // Un chantier = des travaux d'un artisan chez un bénéficiaire, avec un devis (prix convenu).
      // Les paiements à l'artisan (avances, solde) sont des dépenses de zakat liées au chantier (jobId).
      const jobs = () => db[K.jobColl];
      const jById = (id) => byId(jobs(), id);
      const jExps = (id) => db[K.exps].filter((e) => e.jobId === id);
      const jPaid = (j, exceptId) => round2(sum(jExps(j.id).filter((e) => e.id !== exceptId), (e) => num(e.amount)));
      const jRest = (j) => round2(num(j.quote) - jPaid(j));
      const jTitle = (j) => j.title || 'Chantier';
      function jStatus(j) {
        if (j.status === 'done') return jRest(j) > EPS ? ['Terminé — reste à payer', 'warn'] : ['Terminé', 'ok'];
        if (num(j.quote) > 0 && jRest(j) <= EPS) return ['En cours — payé', 'info'];
        return ['En cours', 'info'];
      }
      const jProgress = (j) => { const q = num(j.quote); if (q <= 0) return ''; const pct = Math.min(100, Math.round((jPaid(j) / q) * 100)); return `<span class="job-prog" title="${pct} % payé"><i style="width:${pct}%"></i></span>`; };
      const jobItem = (j) => {
        const a = aById(j.artisanId), pt = pById(j.partyId), [l, c] = jStatus(j), rest = jRest(j);
        return `<a class="list-item job-item" href="#/${K.key}-job/${j.id}"><span><b>${esc(jTitle(j))}</b> <span class="badge ${c}">${l}</span><br><span class="muted small">${esc([a?.name, pt?.name].filter(Boolean).join(' chez '))} · avancement ${jProg(j)} % · devis ${money(j.quote || 0)} · payé ${money(jPaid(j))}</span>${jProgress(j)}</span>
          <span style="text-align:right"><span class="muted small">reste</span><br><b class="${rest > EPS ? 'neg' : rest < -EPS ? 'warn' : 'pos'}">${money(rest)}</b></span></a>`;
      };
      const sortJobs = (list) => [...list].sort((x, y) => (x.status === 'done') - (y.status === 'done') || (y.start || '').localeCompare(x.start || ''));
      jobsCard = (flt, preset = {}) => {
        const list = sortJobs(jobs().filter(flt));
        const open = list.filter((j) => j.status !== 'done');
        return `<div class="card section"><div class="section-head"><h3>Chantiers${open.length ? ` en cours (${open.length})` : ''}</h3>
          <button class="btn sm" data-action="${K.key}Job" ${preset.artisanId ? `data-artisan="${preset.artisanId}"` : ''} ${preset.partyId ? `data-party="${preset.partyId}"` : ''}>${icon('plus')} Nouveau chantier</button></div>
          ${list.length ? `<div class="list farm-list">${list.map(jobItem).join('')}</div>${open.length ? `<p class="small" style="margin:8px 0 0">Reste à payer sur les chantiers : <b class="neg">${money(sum(list, (j) => Math.max(0, jRest(j))))}</b></p>` : ''}` : '<p class="muted small">Aucun chantier. Créez-en un pour suivre le devis, les avances et le reste à payer.</p>'}</div>`;
      };
      artRest = (artisanId) => round2(sum(jobs().filter((j) => j.artisanId === artisanId), (j) => Math.max(0, jRest(j))));
      jobLabel = (e) => { const j = e?.jobId ? jById(e.jobId) : null; return j ? jTitle(j) : ''; };

      // Contrôles à l'enregistrement d'un paiement lié à un chantier
      applyJob = (rec, f, e) => {
        const j = f.jobId ? jById(f.jobId) : null;
        rec.jobId = j?.id || '';
        if (!j) return true;
        const pt = pById(j.partyId), a = aById(j.artisanId);
        if (pt && !rec.supplier) rec.supplier = pt.name;
        if (pt && norm(rec.supplier) !== norm(pt.name)) { toast(`Ce chantier est chez ${pt.name} : corrigez le bénéficiaire ou le chantier`, 'bad'); return false; }
        if (a) f.artisan = a.name;
        const rest = round2(num(j.quote) - jPaid(j, e?.id));
        if (num(j.quote) > 0 && rec.amount > rest + EPS && !confirm(`Ce paiement dépasse le reste du devis (${moneyTxt(Math.max(0, rest))}). Continuer ?`)) return false;
        if (num(j.quote) > 0 && Math.abs(rec.amount - rest) <= EPS) setTimeout(() => toast(`Chantier « ${jTitle(j)} » entièrement payé`), 2400);
        return true;
      };
      // Liste des chantiers proposés dans le formulaire de dépense
      bindJobSelect = (form) => {
        const s = form.elements.jobId; if (!s) return;
        const wrap = s.closest('.field');
        const fill = () => {
          const a = arts().find((x) => norm(x.name) === norm(form.elements.artisan.value || ''));
          const pt = findParty(form.elements.supplier.value || '');
          const cur = s.value || s.dataset.val || '';
          const list = a ? sortJobs(jobs().filter((j) => j.artisanId === a.id && (j.status !== 'done' || jRest(j) > EPS || j.id === cur) && (!pt || j.partyId === pt.id || j.id === cur))) : [];
          s.innerHTML = opts([['', '— Aucun (paiement hors chantier) —'], ...list.map((j) => [j.id, `${jTitle(j)} — ${pById(j.partyId)?.name || '?'} (reste ${moneyTxt(jRest(j))})`])], list.some((j) => j.id === cur) ? cur : '');
          wrap.hidden = !list.length;
        };
        s.addEventListener('change', () => {
          s.dataset.val = s.value;
          const j = jById(s.value); if (!j) return;
          const pt = pById(j.partyId);
          if (pt && !form.elements.supplier.value.trim()) form.elements.supplier.value = pt.name;
          if (!form.elements.amount.value && jRest(j) > EPS) form.elements.amount.value = jRest(j);
        });
        form.elements.artisan.addEventListener('input', fill);
        form.elements.supplier.addEventListener('input', fill);
        fill();
      };

      function viewJob(id) {
        const j = jById(id);
        if (!j) return { title: 'Chantier', html: empty('eye', 'Chantier introuvable.', `<a class="btn" href="#/${K.key}-artisans">Retour</a>`) };
        const a = aById(j.artisanId), pt = pById(j.partyId), [l, c] = jStatus(j), rest = jRest(j);
        const ex = jExps(id).sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || 0) - (x.createdAt || 0));
        const html = `
          <p>${a ? `<a href="#/${K.key}-artisan/${a.id}" class="small">← ${esc(a.name)}</a>` : `<a href="#/${K.key}-artisans" class="small">← Artisans</a>`}${pt ? ` · <a href="#/${K.key}-party/${pt.id}" class="small">${esc(pt.name)}</a>` : ''}</p>
          <div class="grid kpis">
            <div class="card kpi"><div class="label">Devis</div><div class="value">${money(j.quote || 0)}</div><div class="sub">prix convenu</div></div>
            <div class="card kpi"><div class="label">Déjà payé</div><div class="value pos">${money(jPaid(j))}</div><div class="sub">${ex.length} paiement(s)</div></div>
            <div class="card kpi"><div class="label">${rest < -EPS ? 'Dépassement' : 'Reste à payer'}</div><div class="value ${rest > EPS ? 'neg' : ''}">${money(Math.abs(rest))}</div><div class="sub">${jProgress(j) || '—'}</div></div>
            <div class="card kpi"><div class="label">Statut</div><div class="value" style="font-size:18px"><span class="badge ${c}">${l}</span></div><div class="sub">${j.start ? `début ${fmtDate(j.start)}` : ''}${j.end ? ` · fin ${fmtDate(j.end)}` : ''}</div></div>
          </div>
          <div class="card section"><div class="section-head"><h3>Avancement des travaux — ${jProg(j)} %</h3>
            <div class="seg sm">${[0, 25, 50, 75, 100].map((p) => `<button type="button" data-action="${K.key}JobProgress" data-id="${id}" data-p="${p}" class="${jProg(j) === p ? 'on' : ''}">${p} %</button>`).join('')}</div></div>
            <span class="reno-bar ${j.status === 'done' ? 'ok' : ''}"><i style="width:${jProg(j)}%"></i></span>
            <p class="muted small" style="margin:6px 0 0">L'avancement est indépendant des paiements : il dit où en sont les travaux. À 100 %, le chantier passe « terminé ».</p>
          </div>
          <div class="actions-row" style="margin-bottom:14px">
            <button class="btn primary" data-action="${K.key}JobPay" data-id="${id}">${icon('pay')} Payer l'artisan</button>
            <button class="btn" data-action="${K.key}JobDone" data-id="${id}">${icon(j.status === 'done' ? 'undo' : 'check')} ${j.status === 'done' ? 'Rouvrir le chantier' : 'Marquer terminé'}</button>
            <button class="btn" data-action="${K.key}Job" data-id="${id}">${icon('edit')} Modifier</button>
          </div>
          <div class="card section"><h3>Détail</h3>
            <dl class="info-list">
              <dt>Artisan</dt><dd>${a ? `<a href="#/${K.key}-artisan/${a.id}">${esc(a.name)}</a> ${a.trade ? `<span class="muted small">${esc(a.trade)}</span>` : ''}${a.phone ? ` · <a href="tel:${esc(a.phone)}">${esc(a.phone)}</a>` : ''}` : '—'}</dd>
              <dt>${K.partyLabel}</dt><dd>${pt ? `<a href="#/${K.key}-party/${pt.id}">${esc(pt.name)}</a>${pt.address ? ` <span class="muted small">${esc(pt.address)}</span>` : ''}` : '—'}</dd>
              <dt>Catégorie</dt><dd>${esc(fcPath(j.catId))}</dd>
              ${j.note ? `<dt>Travaux / note</dt><dd>${esc(j.note)}</dd>` : ''}
            </dl>
          </div>
          <div class="card section"><h3>Paiements à l'artisan</h3>
            ${ex.length ? table(['Date · catégorie', 'Description', 'Statut', 'Montant#', ''], expRows(ex)) : `<p class="muted small">Aucun paiement pour le moment.</p>`}
          </div>`;
        return { title: jTitle(j), html, actions: `<button class="btn primary" data-action="${K.key}JobPay" data-id="${id}">${icon('pay')}<span class="lbl">Payer</span></button>` };
      }

      function jobForm(id, preset = {}) {
        if (ensureFarmCats()) save();
        const j = id ? jById(id) : null;
        const pa = j ? null : aById(preset.artisanId), pp = j ? null : pById(preset.partyId);
        const d = j || { artisanId: pa?.id || '', partyId: pp?.id || '', title: '', catId: catForTrade(pa?.trade), quote: '', start: today(), end: '', status: 'open', progress: 0, note: '' };
        const artOpts = arts().filter((x) => x.active !== false || x.id === d.artisanId).sort(byName).map((x) => [x.id, `${x.name}${x.trade ? ` — ${x.trade}` : ''}`]);
        if (!artOpts.length) { toast("Ajoutez d'abord un artisan", 'warn'); return artisanForm(); }
        const pNames = parties().filter((x) => x.active !== false).map((x) => x.name).sort((x, y) => x.localeCompare(y, 'fr'));
        const used = j && jExps(j.id).length;
        openModal({
          title: j ? `Modifier — ${jTitle(j)}` : 'Nouveau chantier',
          body: `<div class="form-grid">
            ${field('Travaux *', inp('title', d.title, 'required placeholder="ex. Réfection de la toiture, portes de la cuisine…"'), 'full')}
            ${field('Artisan *', sel('artisanId', [['', '— Choisir —'], ...artOpts], d.artisanId))}
            ${field(`${K.partyLabel} *`, inp('party', pById(d.partyId)?.name || '', 'list="jobPt" autocomplete="off" required') + `<datalist id="jobPt">${pNames.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`)}
            ${catPickerHtml(d.catId)}
            ${field('Devis (prix convenu)', numInp('quote', d.quote, 'min="0"'))}
            ${field('Statut', sel('status', [['open', 'En cours'], ['done', 'Terminé']], d.status))}
            ${field('Avancement des travaux', sel('progress', [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100].map((p) => [String(p), `${p} %`]), String(d.status === 'done' ? 100 : num(d.progress))))}
            ${field('Début', inp('start', d.start, 'type="date"'))}
            ${field('Fin', inp('end', d.end, 'type="date"'))}
            ${field('Détail des travaux / note', inp('note', d.note, 'placeholder="ex. matériaux fournis par l\'artisan, 2 fenêtres…"'), 'full')}
          </div>`,
          footExtra: j ? `<button type="button" class="btn danger" data-action="${K.key}JobDel" data-id="${j.id}" ${used ? 'disabled title="Ce chantier a des paiements : supprimez-les d\'abord"' : ''}>${icon('trash')} Supprimer</button>` : '',
          onMount(form) {
            bindCatPicker(form);
            // Nouveau chantier : la catégorie suit le métier de l'artisan choisi
            if (!j) form.elements.artisanId.addEventListener('change', () => { const c = catForTrade(aById(form.elements.artisanId.value)?.trade); if (!c) return; const ch = fcChain(c).map((x) => x.id); $$('.cat-pick select', form).forEach((x, i) => (x.dataset.val = ch[i] || '')); bindCatPicker(form); });
          },
          onSubmit(f) {
            const title = f.title.trim(), pname = f.party.trim();
            if (!title || !f.artisanId || !pname) { toast('Travaux, artisan et bénéficiaire sont obligatoires', 'bad'); return false; }
            if (!f.catId) { toast('Choisissez une catégorie', 'bad'); return false; }
            if (!checkPartyType(pname, f.catId)) return false;
            const before = parties().length, pt = partyFor(pname, f.catId);
            if (parties().length > before) setTimeout(() => toast(`Nouveau bénéficiaire ajouté : ${pt.name}`), 1200);
            const rec = { title, artisanId: f.artisanId, partyId: pt.id, catId: f.catId, quote: num(f.quote) || '', start: f.start, end: f.status === 'done' ? f.end || today() : f.end, status: num(f.progress) >= 100 ? 'done' : f.status, progress: f.status === 'done' ? 100 : num(f.progress), note: f.note.trim() };
            if (rec.status === 'done') rec.end = rec.end || today();
            let x = j;
            if (x) {
              Object.assign(x, rec);
              // Les paiements suivent l'artisan et le bénéficiaire du chantier
              for (const e of jExps(x.id)) { e.artisanId = x.artisanId; e.partyId = pt.id; e.supplier = pt.name; if (e.txId) syncFarmExpTx(e); }
            } else { x = { id: uid(), createdAt: Date.now(), ...rec }; jobs().push(x); }
            commit(); toast(j ? 'Chantier modifié' : 'Chantier créé');
            if (!j) setTimeout(() => go(`#/${K.key}-job/${x.id}`), 0);
          },
        });
      }

      /* ------------------------------ Rénovation par maison ------------------------------ */
      // Chaque maison (bénéficiaire « rénovation ») a un budget et un avancement des travaux.
      // Avancement = moyenne de l'avancement de ses chantiers, pondérée par le devis (100 % si la rénovation est déclarée terminée).
      const jProg = (j) => (j.status === 'done' ? 100 : Math.max(0, Math.min(100, num(j.progress))));
      const pJobs = (pid) => jobs().filter((j) => j.partyId === pid);
      function renoStats(pt) {
        const js = pJobs(pt.id);
        const spent = round2(sum(db[K.exps].filter((e) => e.partyId === pt.id && isRenoCat(e.catId)), (e) => num(e.amount)));
        const toPay = round2(sum(js, (j) => Math.max(0, jRest(j))));
        const projected = round2(spent + toPay);
        const budget = num(pt.renoBudget);
        const useQuote = js.some((j) => num(j.quote) > 0);
        const w = (j) => (useQuote ? num(j.quote) : 1);
        const tw = sum(js, w);
        let progress = pt.renoDone ? 100 : tw > 0 ? Math.round(sum(js, (j) => w(j) * jProg(j)) / tw) : 0;
        if (!pt.renoDone && progress >= 100 && js.some((j) => j.status !== 'done')) progress = 99;
        const done = !!pt.renoDone;
        let state = done ? ['Terminée', 'ok'] : js.length ? ['En cours', 'info'] : ['À démarrer', ''];
        const over = budget > 0 && projected > budget + EPS;
        return { js, spent, toPay, projected, budget, left: round2(budget - projected), progress, done, state, over, openJobs: js.filter((j) => j.status !== 'done').length };
      }
      const bar = (pct, cls = '') => `<span class="reno-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;
      const isRenoParty = (pt) => ptHas(pt, 'renovation') || pJobs(pt.id).length || num(pt.renoBudget) > 0;

      renoCard = (pt) => {
        if (!isRenoParty(pt)) return '';
        const s = renoStats(pt), bp = s.budget > 0 ? Math.round((s.projected / s.budget) * 100) : 0;
        return `<div class="card section reno-card"><div class="section-head"><h3>${icon('house')} Rénovation de la maison <span class="badge ${s.state[1]}">${s.state[0]}</span></h3>
            <button class="btn sm" data-action="${K.key}Reno" data-id="${pt.id}">${icon('edit')} Budget & suivi</button></div>
          <div class="reno-line"><span>Avancement des travaux</span><b>${s.progress} %</b></div>${bar(s.progress, s.done ? 'ok' : '')}
          <p class="muted small" style="margin:4px 0 12px">${s.js.length ? `${s.js.length - s.openJobs}/${s.js.length} chantier(s) terminé(s)` : 'Aucun chantier : créez les chantiers (maçonnerie, plomberie, menuiserie…) pour suivre l\'avancement.'}${pt.renoTarget && !s.done ? ` · fin prévue le ${fmtDate(pt.renoTarget)}${pt.renoTarget < today() ? ' <span class="badge bad">en retard</span>' : ''}` : ''}${s.done ? ` · terminée le ${fmtDate(pt.renoDone)}` : ''}</p>
          ${s.budget > 0 ? `<div class="reno-line"><span>Budget utilisé (payé + reste à payer)</span><b class="${s.over ? 'neg' : ''}">${bp} %</b></div>${bar(bp, s.over ? 'bad' : bp > 85 ? 'warn' : '')}` : ''}
          <div class="reno-nums">
            <div><span>Budget</span><b>${s.budget > 0 ? money(s.budget) : '—'}</b></div>
            <div><span>Déjà payé</span><b class="pos">${money(s.spent)}</b></div>
            <div><span>Reste aux artisans</span><b>${money(s.toPay)}</b></div>
            <div><span>${s.left < -EPS ? 'Dépassement' : 'Budget restant'}</span><b class="${s.left < -EPS ? 'neg' : ''}">${s.budget > 0 ? money(Math.abs(s.left)) : '—'}</b></div>
          </div>
          ${s.over ? `<p class="banner warn" style="margin-top:10px">${icon('alert')}<span>Le coût prévu (${money(s.projected)}) dépasse le budget de ${money(-s.left)}.</span></p>` : ''}
          ${!s.budget ? `<p class="hint" style="margin-top:8px">Fixez un budget pour suivre la part utilisée.</p>` : ''}
        </div>`;
      };

      function viewRenos() {
        ui[`${K.key}_rs`] ??= 'open';
        const html = `<div class="toolbar"><select data-filter="${K.key}_rs">${opts([['open', 'En cours / à démarrer'], ['done', 'Terminées'], ['', 'Toutes']], ui[`${K.key}_rs`])}</select></div><div id="list"></div>`;
        const list = () => {
          const all = parties().filter((p) => p.active !== false && isRenoParty(p)).map((p) => ({ p, s: renoStats(p) }));
          if (!all.length) return empty('house', 'Aucune maison en rénovation. Cochez « Rénovation de maison » dans la fiche d\'un bénéficiaire.', `<a class="btn" href="#/${K.key}-parties">${K.L.parties}</a>`);
          const rows = all.filter((x) => !ui[`${K.key}_rs`] || (ui[`${K.key}_rs`] === 'done') === x.s.done).sort((a, b) => a.s.done - b.s.done || b.s.progress - a.s.progress || a.p.name.localeCompare(b.p.name, 'fr'));
          const chips = `<div class="chips"><div class="chip">Maisons<b>${rows.length}</b></div><div class="chip">Budget total<b>${money(sum(rows, (x) => x.s.budget))}</b></div><div class="chip">Déjà payé<b class="pos">${money(sum(rows, (x) => x.s.spent))}</b></div><div class="chip">Reste aux artisans<b class="neg">${money(sum(rows, (x) => x.s.toPay))}</b></div>${rows.some((x) => x.s.over) ? `<div class="chip">Budget dépassé<b class="neg">${rows.filter((x) => x.s.over).length}</b></div>` : ''}</div>`;
          if (!rows.length) return chips + empty('eye', 'Aucune maison pour ce filtre.');
          return chips + `<div class="reno-grid">${rows.map(({ p, s }) => {
            const bp = s.budget > 0 ? Math.round((s.projected / s.budget) * 100) : 0;
            return `<a class="card reno-tile" href="#/${K.key}-party/${p.id}">
              <div class="section-head"><b>${esc(p.name)}</b><span class="badge ${s.state[1]}">${s.state[0]}</span></div>
              ${p.address ? `<div class="muted small">${esc(p.address)}</div>` : ''}
              <div class="reno-line"><span>Avancement</span><b>${s.progress} %</b></div>${bar(s.progress, s.done ? 'ok' : '')}
              <div class="reno-line"><span>Budget ${s.budget > 0 ? money(s.budget) : 'non fixé'}</span><b class="${s.over ? 'neg' : ''}">${s.budget > 0 ? `${bp} %` : ''}</b></div>${s.budget > 0 ? bar(bp, s.over ? 'bad' : bp > 85 ? 'warn' : '') : ''}
              <div class="muted small" style="margin-top:6px">Payé ${money(s.spent)} · reste aux artisans ${money(s.toPay)} · ${s.js.length - s.openJobs}/${s.js.length} chantier(s)${p.renoTarget && !s.done ? ` · fin prévue ${fmtDate(p.renoTarget)}` : ''}</div>
            </a>`;
          }).join('')}</div>`;
        };
        return { title: 'Rénovations', html, list, noPageExport: true, actions: `<button class="btn" data-action="${K.key}Export" title="Exporter vers Excel">${icon('download')}<span class="lbl">Excel</span></button>` };
      }

      function renoForm(id) {
        const pt = pById(id); if (!pt) return;
        const s = renoStats(pt);
        openModal({
          title: `Rénovation — ${pt.name}`,
          body: `<div class="form-grid">
            ${field('Budget de la rénovation', numInp('renoBudget', pt.renoBudget || '', 'min="0"'))}
            ${field('Fin prévue', inp('renoTarget', pt.renoTarget || '', 'type="date"'))}
            ${field('Travaux prévus / note', inp('renoNote', pt.renoNote || '', 'placeholder="ex. toiture, 2 chambres, cuisine…"'), 'full')}
            <label class="check full"><input type="checkbox" name="renoDone" ${pt.renoDone ? 'checked' : ''}> Rénovation terminée (maison livrée)</label>
          </div>
          <p class="hint">Avancement calculé : <b>${s.progress} %</b> d'après les chantiers (pondéré par leurs devis). Réglez l'avancement de chaque chantier sur sa page.</p>`,
          onSubmit(f) {
            if (f.renoDone === 'on' && !pt.renoDone && s.openJobs && !confirm(`${s.openJobs} chantier(s) sont encore en cours. Déclarer la rénovation terminée quand même ?`)) return false;
            pt.renoBudget = num(f.renoBudget) || ''; pt.renoTarget = f.renoTarget || ''; pt.renoNote = f.renoNote.trim();
            pt.renoDone = f.renoDone === 'on' ? pt.renoDone || today() : '';
            if (!ptHas(pt, 'renovation')) setTypes(pt, [...ptTypes(pt), 'renovation']);
            commit(); toast('Rénovation enregistrée');
          },
        });
      }

      EXTRA_SHEETS.push((exps) => {
        const inP = new Map(); for (const e of exps) if (e.artisanId) inP.set(e.artisanId, (inP.get(e.artisanId) || 0) + num(e.amount));
        const al = arts().filter((a) => inP.has(a.id) || a.active !== false).sort(byName);
        const jl = sortJobs(jobs());
        const houses = parties().filter((p) => p.active !== false && isRenoParty(p)).map((p) => ({ p, s: renoStats(p) }));
        return [
          { name: 'Artisans', cols: [{ h: 'Nom', t: 's' }, { h: 'Métier', t: 's' }, { h: 'Téléphone', t: 's' }, { h: 'Payé (période)', t: 'n' }, { h: 'Total payé', t: 'n' }, { h: 'Reste à payer', t: 'n' }, { h: 'Chantiers', t: 'n' }, { h: 'Statut', t: 's' }, { h: 'Note', t: 's' }],
            rows: al.map((a) => [a.name, a.trade || '', a.phone || '', round2(inP.get(a.id) || 0), round2(aStats(a.id).total), artRest(a.id), jobs().filter((j) => j.artisanId === a.id).length, a.active === false ? 'Inactif' : 'Actif', a.note || '']),
            foot: [`${al.length} artisan(s)`, '', '', round2(sum(al, (a) => inP.get(a.id) || 0)), round2(sum(al, (a) => aStats(a.id).total)), round2(sum(al, (a) => artRest(a.id))), '', '', ''] },
          { name: 'Chantiers', cols: [{ h: 'Travaux', t: 's' }, { h: 'Artisan', t: 's' }, { h: K.partyLabel, t: 's' }, { h: 'Catégorie', t: 's' }, { h: 'Début', t: 'd' }, { h: 'Fin', t: 'd' }, { h: 'Statut', t: 's' }, { h: 'Avancement %', t: 'n' }, { h: 'Devis', t: 'n' }, { h: 'Payé', t: 'n' }, { h: 'Reste à payer', t: 'n' }],
            rows: jl.map((j) => [jTitle(j), aById(j.artisanId)?.name || '', pById(j.partyId)?.name || '', fcPath(j.catId), j.start || '', j.end || '', jStatus(j)[0], jProg(j), num(j.quote) || 0, jPaid(j), jRest(j)]),
            foot: [`${jl.length} chantier(s)`, '', '', '', '', '', '', '', round2(sum(jl, (j) => num(j.quote))), round2(sum(jl, (j) => jPaid(j))), round2(sum(jl, (j) => jRest(j)))] },
          { name: 'Rénovations', cols: [{ h: 'Maison', t: 's' }, { h: 'Adresse', t: 's' }, { h: 'Statut', t: 's' }, { h: 'Avancement %', t: 'n' }, { h: 'Budget', t: 'n' }, { h: 'Déjà payé', t: 'n' }, { h: 'Reste aux artisans', t: 'n' }, { h: 'Budget restant', t: 'n' }, { h: 'Chantiers terminés', t: 's' }, { h: 'Fin prévue', t: 'd' }],
            rows: houses.map(({ p, s }) => [p.name, p.address || '', s.state[0], s.progress, s.budget || '', s.spent, s.toPay, s.budget ? s.left : '', `${s.js.length - s.openJobs}/${s.js.length}`, p.renoTarget || '']),
            foot: [`${houses.length} maison(s)`, '', '', '', round2(sum(houses, (x) => x.s.budget)), round2(sum(houses, (x) => x.s.spent)), round2(sum(houses, (x) => x.s.toPay)), '', '', ''] },
        ];
      });
      Object.assign(ROUTES, { [`${K.key}-artisans`]: viewArtisans, [`${K.key}-artisan`]: (id) => viewArtisan(id), [`${K.key}-job`]: (id) => viewJob(id), [`${K.key}-renos`]: viewRenos });
      Object.assign(ACTIONS, {
        [`${K.key}Artisan`]: (d) => artisanForm(d.id),
        [`${K.key}Job`]: (d) => jobForm(d.id, { artisanId: d.artisan, partyId: d.party }),
        [`${K.key}JobPay`]: (d) => { const j = jById(d.id); if (!j) return; const pt = pById(j.partyId); farmExpForm(null, { jobId: j.id, artisanId: j.artisanId, party: pt?.name || '', catId: j.catId, amount: jRest(j) > EPS ? jRest(j) : '' }); },
        [`${K.key}Reno`]: (d) => renoForm(d.id),
        [`${K.key}JobProgress`]: (d) => {
          const j = jById(d.id); if (!j) return;
          j.progress = +d.p;
          if (j.progress >= 100 && j.status !== 'done') { j.status = 'done'; j.end = j.end || today(); }
          else if (j.progress < 100 && j.status === 'done') { j.status = 'open'; j.end = ''; }
          commit(); toast(`Avancement : ${j.progress} %${j.status === 'done' ? ' — chantier terminé' : ''}`);
        },
        [`${K.key}JobDone`]: (d) => {
          const j = jById(d.id); if (!j) return;
          if (j.status !== 'done' && jRest(j) > EPS && !confirm(`Il reste ${moneyTxt(jRest(j))} à payer à l'artisan. Marquer le chantier terminé quand même ?`)) return;
          j.status = j.status === 'done' ? 'open' : 'done'; j.end = j.status === 'done' ? j.end || today() : '';
          if (j.status === 'done') j.progress = 100; else if (num(j.progress) >= 100) j.progress = 90;
          commit(); toast(j.status === 'done' ? 'Chantier terminé' : 'Chantier rouvert');
        },
        [`${K.key}JobDel`]: (d) => {
          const j = jById(d.id); if (!j || jExps(j.id).length) return;
          if (!confirm(`Supprimer le chantier « ${jTitle(j)} » ?`)) return;
          const aid = j.artisanId; db[K.jobColl] = jobs().filter((x) => x.id !== j.id); closeModal(); commit(); go(`#/${K.key}-artisan/${aid}`);
        },
        [`${K.key}ArtisanJob`]: (d) => { const a = aById(d.id); if (!a) return; if (ensureFarmCats()) save(); farmExpForm(null, { artisanId: a.id, catId: catForTrade(a.trade) }); },
        [`${K.key}ArtisanDel`]: (d) => {
          const a = aById(d.id); if (!a || aExps(a.id).length) return;
          if (!confirm(`Supprimer l'artisan « ${a.name} » ?`)) return;
          db[K.artisanColl] = arts().filter((x) => x.id !== a.id); closeModal(); commit(); go(`#/${K.key}-artisans`);
        },
      });
    }
  }
}

makeRecoverSpace({
  key: 'farm', name: 'Ferme', payer: 'IBN AOUF', payerRole: "caissier de l'entreprise", who: 'le caissier', whoTo: 'au caissier',
  cats_coll: 'farmCats', exps: 'farmExpenses', reps: 'farmReports', catPrefix: 'fc', numPrefix: 'REL', unitColl: 'farms', refs: true,
  txPrefix: 'Ferme', refundLabel: 'Remboursement ferme', partyLabel: 'Fournisseur / bénéficiaire', notePh: "ex. 20 sacs d'orge, facture n°…",
  L: { exps: 'Dépenses de la ferme', newExp: 'Nouvelle dépense de la ferme', cats: 'Catégories de la ferme', settings: 'Réglages de la ferme', nameField: 'Nom de la ferme', printTitle: 'Relevé de dépenses', object: 'remboursement des dépenses de la ferme avancées' },
});

makeRecoverSpace({
  key: 'zakat', name: 'Zakat', payer: 'TAIBA JAMIA', payerRole: 'association', who: "l'association", whoTo: "l'association",
  cats_coll: 'zakatCats', exps: 'zakatExpenses', reps: 'zakatReports', catPrefix: 'zc', numPrefix: 'ZKT',
  txPrefix: 'Zakat', refundLabel: 'Remboursement zakat', partyLabel: 'Bénéficiaire', notePh: 'ex. aide pour loyer, facture de matériaux, salaire de novembre…',
  partyColl: 'zakatParties', artisanColl: 'zakatArtisans', jobColl: 'zakatJobs',
  partyTypes: [['needy', 'Nécessiteux / démuni', 'Nécessiteux et démunis'], ['renovation', 'Rénovation de maison', 'Rénovation de maison'], ['teacher', 'Enseignant du Coran', 'Enseignants du Coran'], ['other', 'Autre', '']],
  L: { parties: 'Bénéficiaires', exps: 'Dépenses de zakat', newExp: 'Nouvelle dépense de zakat', cats: 'Catégories de zakat', settings: 'Réglages de la zakat', nameField: "Nom de l'espace", printTitle: 'Relevé de zakat', object: 'remboursement de la zakat avancée' },
  cats: [
    ['Nécessiteux et démunis', [['Aide alimentaire', ['Couffin / denrées', 'Pain & lait']], ['Aide financière', []], ['Santé & médicaments', []], ['Vêtements', []], ['Loyer & factures', ['Loyer', 'Électricité / gaz', 'Eau']], ['Scolarité', []]]],
    ['Rénovation de maison', [['Maçonnerie', []], ['Toiture & étanchéité', []], ['Plomberie', []], ['Électricité', []], ['Peinture & finitions', []], ['Portes & fenêtres', []], ['Matériaux', []], ["Main-d'œuvre", []]]],
    ['Enseignants du Coran', [['Salaires', []], ['Primes', []]]],
    ['Divers', []],
  ],
});
