'use strict';
/* =====================================================================
   ReSale — Apparence (thème), verrouillage, dépenses, sauvegardes.
   Chargé après app.js et import.js ; démarre l'application à la fin.
   ===================================================================== */

/* ---------------- Préférences de l'appareil (non synchronisées) ---------------- */
const PREFS_KEY = 'resale-prefs';
let prefs = (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } })();
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { toast('Stockage plein', 'bad'); } }

/* -------------------------------- Apparence -------------------------------- */
const ACCENTS = [['teal', 'Turquoise', '#0f766e'], ['blue', 'Bleu', '#1d4ed8'], ['indigo', 'Indigo', '#4f46e5'], ['violet', 'Violet', '#7c3aed'],
  ['rose', 'Rose', '#e11d48'], ['orange', 'Orange', '#c2410c'], ['green', 'Vert', '#15803d'], ['slate', 'Ardoise', '#334155']];
const THEMES = [['auto', 'Automatique', 'auto'], ['light', 'Clair', 'sun'], ['dark', 'Sombre', 'moon']];
// Thèmes « design » : toujours sombres, avec leur propre couleur. [id, nom, fond, carte, couleur, 2e couleur]
const DESIGN_THEMES = [
  ['forge', 'Graphite', '#1b2126', '#2c353d', '#ff7a1a', '#ffa149'],
  ['neon', 'Néon', '#060a12', '#12202f', '#22d3ee', '#fb923c'],
  ['plum', 'Prune', '#241f2c', '#3a3445', '#f2704e', '#a79fb3'],
];
const isDesignTheme = (t = prefs.theme) => DESIGN_THEMES.some((x) => x[0] === t);
const darkMq = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => prefs.theme === 'dark' || isDesignTheme() || ((prefs.theme || 'auto') === 'auto' && darkMq.matches);
function applyTheme() {
  const r = document.documentElement;
  if (prefs.theme && prefs.theme !== 'auto') r.dataset.theme = prefs.theme; else delete r.dataset.theme;
  if (prefs.accent && prefs.accent !== 'teal' && !isDesignTheme()) r.dataset.accent = prefs.accent; else delete r.dataset.accent;
  // couleur de la barre d'état Android
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = isDesignTheme() ? DESIGN_THEMES.find((x) => x[0] === prefs.theme)[2] : getComputedStyle(r).getPropertyValue(isDark() ? '--surface' : '--primary').trim() || '#0f766e';
}
darkMq.addEventListener?.('change', applyTheme);

function appearanceCard() {
  const th = prefs.theme || 'auto', ac = prefs.accent || 'teal', design = isDesignTheme(th);
  const tile = ([v, l, bg, card, c1, c2]) => `<button type="button" class="theme-tile ${th === v ? 'on' : ''}" data-action="setTheme" data-v="${v}" aria-pressed="${th === v}">
      <span class="tt-prev" style="background:${bg}"><i style="background:${card}"></i><i style="background:linear-gradient(135deg,${c1},${c2})"></i><i style="background:${c1};height:8px;align-self:end"></i><i style="background:${card}"></i></span>
      <span class="tt-name">${l}</span></button>`;
  return `<div class="card"><h3>Apparence</h3>
    <div class="set-row"><span>Thème</span><div class="seg">${THEMES.map(([v, l, ic]) => `<button type="button" class="${th === v ? 'on' : ''}" data-action="setTheme" data-v="${v}">${icon(ic)} ${l}</button>`).join('')}</div></div>
    <div class="set-row theme-row"><span>Thèmes design</span><div class="theme-tiles">${DESIGN_THEMES.map(tile).join('')}</div></div>
    ${design ? '<p class="hint">Ce thème a sa propre couleur. Choisissez Clair, Sombre ou Automatique pour changer de couleur.</p>'
      : `<div class="set-row"><span>Couleur</span><div class="swatches">${ACCENTS.map(([v, l, c]) => `<button type="button" class="${ac === v ? 'on' : ''}" style="background:${c}" data-action="setAccent" data-v="${v}" title="${l}" aria-label="${l}"></button>`).join('')}</div></div>`}
    <p class="hint">« Automatique » suit le réglage clair / sombre du téléphone ou de l'ordinateur. Réglage propre à cet appareil.</p>
  </div>`;
}

/* ------------------------------- Verrouillage ------------------------------- */
/* Code PIN ou mot de passe demandé à l'ouverture et après inactivité.
   Seule une empreinte (PBKDF2-SHA-256 salée) est conservée, jamais le code. */
const ACTIVE_KEY = 'resale-active';
const LOCK_DELAYS = [[0, "À l'ouverture seulement"], [1, 'Après 1 min d\'inactivité'], [5, 'Après 5 min'], [15, 'Après 15 min'], [30, 'Après 30 min'], [60, 'Après 1 heure']];
let locked = false, lastActive = Date.now(), failCount = 0, blockedUntil = 0;
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cryptoOk = () => !!(window.crypto && crypto.subtle);
async function hashSecret(secret, salt, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256' }, key, 256);
  return b64(new Uint8Array(bits));
}
async function checkSecret(secret) {
  const L = prefs.lock; if (!L) return true;
  return (await hashSecret(secret, L.salt, L.iter)) === L.hash;
}
const secretLabel = (kind) => (kind === 'pin' ? 'code PIN' : 'mot de passe');
function markActive() {
  lastActive = Date.now();
  try { sessionStorage.setItem(ACTIVE_KEY, String(lastActive)); } catch {}
}
let activeThrottle = 0;
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if (!locked && Date.now() - activeThrottle > 5000) { activeThrottle = Date.now(); markActive(); } }, { passive: true }));
function lockExpired() {
  const L = prefs.lock; if (!L) return false;
  return L.delay > 0 && Date.now() - lastActive > L.delay * 60000;
}
function lockNow() {
  if (!prefs.lock) return;
  locked = true;
  try { sessionStorage.removeItem(ACTIVE_KEY); } catch {}
  if (modal.open) closeModal(true);
  document.body.classList.add('locked'); document.body.classList.remove('menu-open');
  $('#view').innerHTML = ''; // rien ne reste affiché derrière l'écran de verrouillage
  const L = prefs.lock, pin = L.kind === 'pin';
  const box = $('#lock');
  box.innerHTML = `<div class="lock-box">
    <img src="icon.svg" alt="">
    <h2>${esc(db.settings.company || 'ReSale')}</h2>
    <p class="muted small">Application verrouillée</p>
    <form id="unlockForm" autocomplete="off">
      <input id="unlockInput" type="password" ${pin ? 'inputmode="numeric" pattern="[0-9]*"' : ''} placeholder="${pin ? 'Code PIN' : 'Mot de passe'}" autocomplete="current-password" aria-label="${pin ? 'Code PIN' : 'Mot de passe'}">
      <div class="err" id="unlockErr"></div>
      <button class="btn primary" type="submit">${icon('lock')} Déverrouiller</button>
    </form>
    <button type="button" class="linkish" data-action="forgotLock">${pin ? 'Code PIN oublié ?' : 'Mot de passe oublié ?'}</button>
  </div>`;
  box.hidden = false;
  const input = $('#unlockInput');
  setTimeout(() => input.focus(), 50);
  $('#unlockForm').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#unlockErr');
    if (Date.now() < blockedUntil) { err.textContent = `Trop d'essais : patientez ${Math.ceil((blockedUntil - Date.now()) / 1000)} s`; return; }
    if (!input.value) return;
    if (await checkSecret(input.value)) { failCount = 0; unlock(); return; }
    failCount++; input.value = '';
    if (failCount >= 5) { blockedUntil = Date.now() + 30000 * 2 ** (failCount - 5); err.textContent = `Trop d'essais : patientez ${Math.round((blockedUntil - Date.now()) / 1000)} s`; }
    else err.textContent = `${pin ? 'Code PIN' : 'Mot de passe'} incorrect`;
    input.focus();
  };
}
function unlock() {
  locked = false;
  const box = $('#lock'); box.hidden = true; box.innerHTML = '';
  document.body.classList.remove('locked');
  document.documentElement.classList.remove('will-lock');
  markActive();
  render();
}
function initLock() {
  updateLockButton();
  if (!prefs.lock) { document.documentElement.classList.remove('will-lock'); return; }
  // Rechargement de la page dans la même session, encore actif : pas besoin de redemander
  const last = Number(sessionStorage.getItem(ACTIVE_KEY) || 0);
  if (last) { lastActive = last; if (!lockExpired()) { document.documentElement.classList.remove('will-lock'); return; } }
  lockNow();
}
setInterval(() => { if (!locked && lockExpired()) lockNow(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !locked && lockExpired()) lockNow(); });
function updateLockButton() {
  let b = $('#lockBtn');
  if (!prefs.lock) { b?.remove(); return; }
  if (!b) {
    b = document.createElement('button');
    b.id = 'lockBtn'; b.type = 'button'; b.className = 'icon-btn'; b.dataset.action = 'lockNow';
    b.title = 'Verrouiller'; b.setAttribute('aria-label', 'Verrouiller'); b.innerHTML = icon('lock');
    $('#syncBadge').before(b);
  }
}

function securityCard() {
  const L = prefs.lock;
  if (!cryptoOk()) return `<div class="card"><h3>Sécurité</h3><p class="small muted">Le verrouillage n'est disponible que sur la version en ligne (HTTPS) ou sur localhost.</p></div>`;
  return `<div class="card"><h3>Sécurité</h3>
    ${L ? `<p class="small">${icon('lock')} Verrouillage activé par <b>${secretLabel(L.kind)}</b> · ${esc(LOCK_DELAYS.find(([v]) => v === L.delay)?.[1] || '')}</p>
      <div class="actions-row">
        <button class="btn primary" data-action="lockNow">${icon('lock')} Verrouiller maintenant</button>
        <button class="btn" data-action="lockSetup">Modifier</button>
        <button class="btn danger" data-action="lockDisable">Désactiver</button>
      </div>`
    : `<p class="small muted">Protégez l'accès à ReSale par un code PIN ou un mot de passe, demandé à l'ouverture et après une période d'inactivité.</p>
      <button class="btn primary" data-action="lockSetup">${icon('lock')} Activer le verrouillage</button>`}
    <p class="hint">Réglage propre à cet appareil : activez-le sur chaque téléphone / PC.</p>
  </div>`;
}
function lockSetup() {
  const L = prefs.lock;
  openModal({
    title: L ? 'Modifier le verrouillage' : 'Activer le verrouillage',
    submitLabel: 'Enregistrer',
    body: `<div class="form-grid">
      ${L ? field(`${secretLabel(L.kind)[0].toUpperCase() + secretLabel(L.kind).slice(1)} actuel *`, `<input name="current" type="password" ${L.kind === 'pin' ? 'inputmode="numeric"' : ''} required autocomplete="current-password">`, 'full') : ''}
      ${field('Type', sel('kind', [['pin', 'Code PIN (chiffres)'], ['password', 'Mot de passe']], L?.kind || 'pin'), 'full')}
      ${field('Nouveau code *', '<input name="secret" type="password" required autocomplete="new-password" inputmode="numeric">')}
      ${field('Confirmer *', '<input name="confirm" type="password" required autocomplete="new-password" inputmode="numeric">')}
      ${field('Verrouillage automatique', sel('delay', LOCK_DELAYS, L?.delay ?? 5), 'full')}
    </div>
    <p class="hint" id="lockHint"></p>
    <p class="hint">En cas d'oubli, il faudra effacer les données de cet appareil (elles restent récupérables depuis Google Drive si la synchronisation est active, ou depuis une sauvegarde téléchargée).</p>`,
    onMount(form) {
      const upd = () => {
        const pin = form.elements.kind.value === 'pin';
        ['secret', 'confirm'].forEach((n) => form.elements[n].setAttribute('inputmode', pin ? 'numeric' : 'text'));
        $('#lockHint', form).textContent = pin ? 'Code PIN : 4 à 8 chiffres.' : 'Mot de passe : au moins 6 caractères.';
      };
      form.elements.kind.addEventListener('change', upd); upd();
    },
    onSubmit(f, form) {
      (async () => {
        if (L && !(await checkSecret(f.current))) return toast(`${secretLabel(L.kind)} actuel incorrect`, 'bad');
        const pin = f.kind === 'pin';
        if (pin && !/^\d{4,8}$/.test(f.secret)) return toast('Le code PIN doit contenir 4 à 8 chiffres', 'bad');
        if (!pin && f.secret.length < 6) return toast('Le mot de passe doit contenir au moins 6 caractères', 'bad');
        if (f.secret !== f.confirm) return toast('Les deux codes ne correspondent pas', 'bad');
        const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 210000;
        prefs.lock = { kind: f.kind, salt, iter, hash: await hashSecret(f.secret, salt, iter), delay: Number(f.delay) };
        savePrefs(); markActive(); updateLockButton();
        closeModal(); render(); toast('Verrouillage activé');
      })();
      return false;
    },
  });
}
function lockDisable() {
  const L = prefs.lock; if (!L) return;
  openModal({
    title: 'Désactiver le verrouillage', submitLabel: 'Désactiver',
    body: field(`${secretLabel(L.kind)[0].toUpperCase() + secretLabel(L.kind).slice(1)} actuel *`, `<input name="current" type="password" ${L.kind === 'pin' ? 'inputmode="numeric"' : ''} required autocomplete="current-password">`),
    onSubmit(f) {
      (async () => {
        if (!(await checkSecret(f.current))) return toast(`${secretLabel(L.kind)} incorrect`, 'bad');
        delete prefs.lock; savePrefs(); updateLockButton(); closeModal(); render(); toast('Verrouillage désactivé');
      })();
      return false;
    },
  });
}
async function forgotLock() {
  const synced = syncOn(), pend = synced ? pendingCount() : 0;
  const msg = `Pour retirer le verrouillage sans le code, toutes les données de CET appareil seront effacées (ainsi que ses copies automatiques).\n\n`
    + (synced ? `Vos données synchronisées restent sur ${sync.mode === 'drive' ? 'Google Drive' : 'le serveur'} : reconnectez-vous ensuite pour les récupérer.${pend ? `\n⚠ ${pend} modification(s) pas encore synchronisée(s) seront perdues.` : ''}`
      : 'La synchronisation n\'est pas active : seules les données d\'une sauvegarde téléchargée pourront être restaurées.');
  if (!confirm(msg)) return;
  if (prompt('Tapez EFFACER pour confirmer.') !== 'EFFACER') return;
  try { indexedDB.deleteDatabase(BK_DB); } catch {}
  for (const k of [KEY, SYNC_KEY, GKEY]) localStorage.removeItem(k);
  delete prefs.lock; savePrefs();
  location.reload();
}

/* --------------------------------- Dépenses --------------------------------- */
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name), 'fr');
const expenseTopCats = () => db.expenseCats.filter((c) => !c.parentId).sort(byOrder);
const expenseSubs = (id) => db.expenseCats.filter((c) => c.parentId === id).sort(byOrder);
const isExpense = (t) => t.type === 'out' && !!t.expCat;
// Anciens libellés de catégories de décaissement → catégories de dépenses
const EXP_ALIASES = { 'ec-energie': ['electricite / eau', 'electricite', 'eau', 'energie'], 'ec-taxes': ['taxes', 'impots', 'taxe'], 'ec-divers': ['autre depense', 'autres depenses', 'divers', 'autre'], 'ec-salaires': ['salaire', 'salaires'], 'ec-loyer': ['loyer'], 'ec-transport': ['transport', 'carburant'] };
function matchExpenseCat(name) {
  const k = norm(name).trim().replace(/\s+/g, ' ');
  if (!k) return null;
  const top = expenseTopCats();
  return top.find((c) => norm(c.name).trim() === k)
    || top.find((c) => (EXP_ALIASES[c.id] || []).includes(k))
    || null;
}
function expenseLabel(catId, subId) {
  const c = byId(db.expenseCats, catId), s = subId ? byId(db.expenseCats, subId) : null;
  return c ? (s ? `${c.name} › ${s.name}` : c.name) : '';
}
function migrateExpenses() {
  if (!Array.isArray(db.expenseCats)) db.expenseCats = structuredClone(DEFAULT_EXPENSE_CATS);
  let changed = false;
  for (const t of db.transactions) {
    if (t.type !== 'out' || t.docType || t.expCat !== undefined) continue;
    const ec = matchExpenseCat(t.category);
    if (ec) { t.expCat = ec.id; t.expSub = ''; t.category = ec.name; changed = true; }
  }
  if (changed) save();
}

function expPeriods() {
  const now = new Date(), y = now.getFullYear(), list = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(y, now.getMonth() - i, 1), v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    list.push([`m:${v}`, d.toLocaleDateString(UI_LOCALE, { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())]);
  }
  list.push([`y:${y}`, `Année ${y}`], [`y:${y - 1}`, `Année ${y - 1}`], ['all', 'Toute la période']);
  return list;
}
const inPeriod = (date, p) => (!p || p === 'all' ? true : p.startsWith('m:') ? date.startsWith(p.slice(2)) : date.startsWith(p.slice(2)));
function viewExpenses() {
  ui.ep ??= `m:${today().slice(0, 7)}`;
  const html = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="Rechercher (libellé, catégorie…)" data-filter="eq" value="${esc(ui.eq || '')}">
      <select data-filter="ep">${opts(expPeriods(), ui.ep)}</select>
      <select data-filter="ec"><option value="">Toutes catégories</option>${opts(expenseTopCats().map((c) => [c.id, c.name]), ui.ec)}</select>
      <select data-filter="ew"><option value="">Tous portefeuilles</option>${opts(walletOpts(), ui.ew)}</select>
    </div>
    <div id="list"></div>`;
  const list = () => {
    const q = norm(ui.eq || '');
    const subOk = ui.es && byId(db.expenseCats, ui.es)?.parentId === ui.ec;
    const all = db.transactions.filter(isExpense);
    const rows = all.filter((t) => inPeriod(t.date, ui.ep)
      && (!ui.ec || t.expCat === ui.ec) && (!subOk || t.expSub === ui.es) && (!ui.ew || t.walletId === ui.ew)
      && (!q || norm(`${expenseLabel(t.expCat, t.expSub)} ${t.note} ${txWalletLabel(t)}`).includes(q))).sort(sortDesc);
    if (!all.length) return empty('receipt', 'Aucune dépense enregistrée.', `<button class="btn primary" data-action="newExpense">${icon('plus')} Ajouter une dépense</button>`);
    const total = sum(rows, (t) => num(t.amount));
    // Répartition par catégorie (ou par sous-catégorie si une catégorie est choisie)
    const groups = new Map();
    for (const t of rows) {
      const k = ui.ec ? (t.expSub || '') : t.expCat;
      groups.set(k, (groups.get(k) || 0) + num(t.amount));
    }
    const bars = [...groups.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => {
      const name = ui.ec ? (k ? byId(db.expenseCats, k)?.name || '(supprimée)' : 'Sans sous-catégorie') : byId(db.expenseCats, k)?.name || '(supprimée)';
      const on = ui.ec ? subOk && ui.es === k : false;
      return `<div class="cat-bar ${on ? 'on' : ''}" data-action="${ui.ec ? 'expFilterSub' : 'expFilterCat'}" data-id="${esc(k)}">
        <span class="nm">${esc(name)} <span class="muted small">${total ? Math.round((v / total) * 100) : 0} %</span></span><span class="amt">${money(v)}</span>
        <span class="track"><i style="width:${total ? Math.max(2, (v / total) * 100) : 0}%"></i></span></div>`;
    }).join('');
    const catName = ui.ec ? byId(db.expenseCats, ui.ec)?.name : '';
    const chips = `<div class="chips"><div class="chip">Total<b class="neg">${money(total)}</b></div><div class="chip">Dépenses<b>${rows.length}</b></div>${ui.ec ? `<div class="chip">Catégorie<b>${esc(catName)}${subOk ? ` › ${esc(byId(db.expenseCats, ui.es).name)}` : ''}</b></div>` : ''}</div>`;
    const breakdown = rows.length ? `<div class="card" style="margin-bottom:14px">
      <div class="section-head"><h3>${ui.ec ? `Par sous-catégorie — ${esc(catName)}` : 'Par catégorie'}</h3>${ui.ec ? `<a href="#" class="small" data-action="expFilterCat" data-id="">← Toutes les catégories</a>` : ''}</div>
      <div class="cat-bars">${bars}</div></div>` : '';
    if (!rows.length) return chips + empty('eye', 'Aucune dépense pour ces filtres.');
    return chips + breakdown + table(['Date', 'Catégorie', 'Libellé', 'Portefeuille', 'Montant#', ''], rows.map((t) => `<tr class="clickable" data-action="editTx" data-id="${t.id}">
      ${td('', `${fmtDate(t.date)}`, 'td-main')}${td('Catégorie', esc(expenseLabel(t.expCat, t.expSub) || t.category || '—'))}
      ${td('Libellé', esc(t.note || '—'))}${td('Portefeuille', esc(txWalletLabel(t)))}
      ${td('Montant', `<b class="num neg">−${money(t.amount)}</b>`, 'num')}
      ${td('', btnI('editTx', 'edit', 'Modifier', `data-id="${t.id}"`) + btnI('deleteTx', 'trash', 'Supprimer', `data-id="${t.id}"`, 'danger'), 'td-actions')}</tr>`));
  };
  return {
    title: 'Dépenses', html, list,
    actions: `<button class="btn" data-action="manageExpenseCats" title="Catégories de dépenses">${icon('settings')}<span class="lbl">Catégories</span></button>
      <button class="btn primary" data-action="newExpense">${icon('plus')}<span class="lbl">Dépense</span></button>`,
  };
}

function expenseForm(id, preset = {}) {
  const t = id ? byId(db.transactions, id) : null;
  const d = t || { date: today(), walletId: db.wallets[0]?.id, amount: '', expCat: ui.ec || '', expSub: '', note: '', ...preset };
  const subOpts = (cat) => [['', '— Aucune —'], ...expenseSubs(cat).map((s) => [s.id, s.name])];
  openModal({
    title: t ? 'Modifier la dépense' : 'Nouvelle dépense',
    body: `<div class="form-grid">
      ${field('Montant *', numInp('amount', d.amount, 'min="0.01" required'))}
      ${field('Date', inp('date', d.date, 'type="date" required'))}
      ${field('Catégorie *', sel('expCat', [['', 'Choisir…'], ...expenseTopCats().map((c) => [c.id, c.name])], d.expCat, 'required'))}
      ${field('Sous-catégorie', sel('expSub', subOpts(d.expCat), d.expSub))}
      ${field('Payé depuis *', sel('walletId', walletOpts(), d.walletId))}
      ${field('Libellé / bénéficiaire', inp('note', d.note, 'placeholder="ex. Loyer décembre, facture Sonelgaz…"'))}
    </div>
    <p class="hint">La dépense est enregistrée comme un décaissement dans la trésorerie. <a href="#" data-action="manageExpenseCats">Gérer les catégories</a></p>`,
    footExtra: t ? `<button type="button" class="btn danger" data-action="deleteExpense" data-id="${t.id}">${icon('trash')} Supprimer</button>` : '',
    onMount(form) {
      form.elements.expCat.addEventListener('change', () => { form.elements.expSub.innerHTML = opts(subOpts(form.elements.expCat.value), ''); });
    },
    onSubmit(f) {
      const amount = num(f.amount);
      if (amount <= 0) { toast('Montant invalide', 'bad'); return false; }
      if (!f.expCat) { toast('Choisissez une catégorie', 'bad'); return false; }
      if (!f.walletId) { toast('Choisissez un portefeuille', 'bad'); return false; }
      if (periodLocked(f.date || today())) return false;
      const rec = { date: f.date || today(), walletId: f.walletId, amount: round2(amount), note: f.note, expCat: f.expCat, expSub: f.expSub || '', category: expenseLabel(f.expCat, f.expSub) };
      if (t) Object.assign(t, rec); else addTx({ type: 'out', ...rec });
      commit(); toast('Dépense enregistrée');
    },
  });
}

function manageExpenseCats() {
  const used = (id) => db.transactions.filter((t) => t.expCat === id || t.expSub === id).length;
  const usedTxt = (id) => { const n = used(id); return n ? `<span class="used">${n} dépense${n > 1 ? 's' : ''}</span>` : ''; };
  const tops = expenseTopCats();
  openModal({
    title: 'Catégories de dépenses', readOnly: true, wide: true,
    body: `<p class="hint" style="margin-top:0">${tops.length} catégorie(s). Les dépenses existantes suivent les changements de nom.</p>
      <div class="cat-tree">${tops.map((c) => `<div class="cat-node">
        <div class="row top"><span class="grow"><b>${esc(c.name)}</b> ${usedTxt(c.id)}</span>
          ${btnI('addExpCat', 'plus', 'Ajouter une sous-catégorie', `data-parent="${c.id}"`)}
          ${btnI('editExpCat', 'edit', 'Modifier', `data-id="${c.id}"`)}
          ${btnI('delExpCat', 'trash', 'Supprimer la catégorie', `data-id="${c.id}"`, 'danger')}</div>
        ${expenseSubs(c.id).length ? `<div class="subs">${expenseSubs(c.id).map((x) => `<div class="row"><span class="grow">${esc(x.name)} ${usedTxt(x.id)}</span>
          ${btnI('editExpCat', 'edit', 'Modifier', `data-id="${x.id}"`)}
          ${btnI('delExpCat', 'trash', 'Supprimer la sous-catégorie', `data-id="${x.id}"`, 'danger')}</div>`).join('')}</div>` : ''}
      </div>`).join('')}</div>`,
    footExtra: `<button type="button" class="btn primary" data-action="addExpCat">${icon('plus')} Nouvelle catégorie</button>`,
  });
}
// Ajout ou modification : nom + catégorie parente (vide = catégorie principale)
function expCatForm(id, parentId = '') {
  const c = id ? byId(db.expenseCats, id) : null;
  const d = c || { name: '', parentId };
  const hasSubs = c && !c.parentId && expenseSubs(c.id).length > 0;
  const parents = [['', '— Catégorie principale —'], ...expenseTopCats().filter((x) => x.id !== id).map((x) => [x.id, x.name])];
  openModal({
    title: c ? (c.parentId ? 'Modifier la sous-catégorie' : 'Modifier la catégorie') : d.parentId ? 'Nouvelle sous-catégorie' : 'Nouvelle catégorie',
    body: `<div class="form-grid">
      ${field('Nom *', inp('name', d.name, 'required autocomplete="off"'), 'full')}
      ${hasSubs ? '' : field('Placer dans', sel('parentId', parents, d.parentId || ''), 'full')}
    </div>
    ${hasSubs ? '<p class="hint">Cette catégorie a des sous-catégories : elle reste une catégorie principale.</p>' : '<p class="hint">Choisissez une catégorie pour en faire une sous-catégorie, ou « Catégorie principale ».</p>'}`,
    onSubmit(f) {
      const name = f.name.trim(), parent = hasSubs ? '' : f.parentId || '';
      if (!name) { toast('Le nom est obligatoire', 'bad'); return false; }
      const siblings = db.expenseCats.filter((x) => x.parentId === parent && x.id !== id);
      if (siblings.some((x) => norm(x.name).trim() === norm(name))) { toast('Ce nom existe déjà à cet endroit', 'warn'); return false; }
      if (c) {
        const moved = (c.parentId || '') !== parent;
        c.name = name;
        if (moved) { c.parentId = parent; c.order = Math.max(-1, ...siblings.map((x) => x.order ?? 0)) + 1; }
        for (const t of db.transactions) {
          if (!t.expCat) continue;
          if (moved && !parent && t.expSub === c.id) { t.expCat = c.id; t.expSub = ''; }               // sous-catégorie → catégorie
          else if (moved && parent && t.expCat === c.id) { t.expCat = parent; t.expSub = c.id; }        // catégorie → sous-catégorie
          else if (moved && parent && t.expSub === c.id) t.expCat = parent;                              // changement de catégorie parente
          if (t.expCat === c.id || t.expSub === c.id) t.category = expenseLabel(t.expCat, t.expSub);
        }
      } else db.expenseCats.push({ id: uid(), name, parentId: parent, order: Math.max(-1, ...siblings.map((x) => x.order ?? 0)) + 1 });
      save(); toast(c ? 'Catégorie modifiée' : 'Catégorie ajoutée');
      manageExpenseCats(); return false;
    },
  });
}
function delExpCat(id) {
  const c = byId(db.expenseCats, id); if (!c) return;
  const isTop = !c.parentId, subs = isTop ? expenseSubs(id) : [];
  const affected = db.transactions.filter((t) => t.expCat === id || t.expSub === id);
  let target = null;
  if (affected.length) {
    if (isTop) {
      target = expenseTopCats().find((x) => x.id === 'ec-divers' && x.id !== id) || expenseTopCats().find((x) => x.id !== id);
      if (!target) return toast('Impossible : gardez au moins une catégorie', 'bad');
      if (!confirm(`${affected.length} dépense(s) utilisent « ${c.name} ». Elles seront déplacées vers « ${target.name} ». Continuer ?`)) return;
    } else if (!confirm(`${affected.length} dépense(s) utilisent « ${c.name} ». Elles resteront dans « ${byId(db.expenseCats, c.parentId)?.name} » sans sous-catégorie. Continuer ?`)) return;
  } else if (!confirm(`Supprimer « ${c.name} »${subs.length ? ' et ses sous-catégories' : ''} ?`)) return;
  for (const t of affected) {
    if (isTop) { t.expCat = target.id; t.expSub = ''; } else t.expSub = '';
    t.category = expenseLabel(t.expCat, t.expSub);
  }
  const gone = new Set([id, ...subs.map((s) => s.id)]);
  db.expenseCats = db.expenseCats.filter((x) => !gone.has(x.id));
  if (gone.has(ui.ec)) ui.ec = '';
  if (gone.has(ui.es)) ui.es = '';
  save(); toast('Supprimé'); if (current?.list) render(); manageExpenseCats();
}

/* -------------------------------- Sauvegardes -------------------------------- */
const BK_DB = 'resale-backups';
const BK_KEEP_AUTO = 14, BK_KEEP_OTHER = 10;
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(BK_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('snaps', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function bkTx(mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => {
    const tx = d.transaction('snaps', mode), st = tx.objectStore('snaps');
    const out = fn(st);
    tx.oncomplete = () => { d.close(); res(out?.result ?? out); };
    tx.onerror = () => { d.close(); rej(tx.error); };
  });
}
const bkAll = () => bkTx('readonly', (st) => st.getAll());
const bkGet = (id) => bkTx('readonly', (st) => st.get(id));
const recordCount = (d = db) => COLLS.reduce((n, c) => n + (c === 'expenseCats' ? 0 : (d[c]?.length || 0)), 0);
const dbCounts = (d = db) => ({ products: d.products.length, clients: d.clients.length, suppliers: d.suppliers.length, sales: d.sales.length, purchases: d.purchases.length, transactions: d.transactions.length });
async function snapshotNow(reason) {
  if (!recordCount()) return;
  const data = JSON.stringify(db);
  if (reason !== 'auto' && reason !== 'manual' && driveBkState() === 'ok') await driveBackup(reason, data).catch((e) => console.warn(e));
  if (!window.indexedDB) return;
  try {
    await bkTx('readwrite', (st) => st.put({ id: Date.now(), date: today(), reason, size: data.length, counts: dbCounts(), data }));
    const all = (await bkAll()).sort((a, b) => b.id - a.id);
    const autos = all.filter((b) => b.reason === 'auto'), others = all.filter((b) => b.reason !== 'auto');
    const drop = [...autos.slice(BK_KEEP_AUTO), ...others.slice(BK_KEEP_OTHER)];
    if (drop.length) await bkTx('readwrite', (st) => drop.forEach((b) => st.delete(b.id)));
  } catch (e) { console.warn('Sauvegarde automatique impossible', e); }
}
async function autoBackup() {
  if (locked || !recordCount()) return;
  if (!window.indexedDB) return autoDriveBackup();
  try {
    const all = await bkAll();
    if (!all.some((b) => b.reason === 'auto' && b.date === today())) await snapshotNow('auto');
  } catch (e) { console.warn(e); }
  autoDriveBackup();
}
const BK_REASONS = { auto: 'Copie quotidienne', restore: 'Avant restauration', reset: 'Avant effacement', demo: 'Avant chargement de la démo', manual: 'Copie manuelle' };
const fmtSize = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1e3))} Ko`);
const fmtWhen = (ms) => new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function backupCard(counts) {
  const last = prefs.lastExport;
  setTimeout(() => { fillBackupList(); fillDriveBackupList(); }, 0);
  return `<div class="card"><h3>Sauvegardes</h3>
    <p class="small">${counts}</p>
    <p class="small">Dernière sauvegarde téléchargée : <b>${last ? fmtWhen(last) : 'jamais'}</b></p>
    <div class="actions-row">
      <button class="btn primary" data-action="exportData">${icon('download')} Télécharger une sauvegarde</button>
      ${navigator.canShare ? `<button class="btn" data-action="shareBackup">${icon('upload')} Envoyer (Drive, WhatsApp, e-mail…)</button>` : ''}
      <label class="btn">${icon('archive')} Restaurer un fichier<input type="file" accept="application/json,.json" id="importFile" hidden></label>
    </div>
    <h4 style="margin:18px 0 4px">Copies automatiques sur cet appareil</h4>
    <p class="hint" style="margin-top:0">Une copie par jour (${BK_KEEP_AUTO} derniers jours), plus une copie avant chaque restauration ou effacement.${syncOn() ? ` Vos données sont aussi synchronisées sur ${sync.mode === 'drive' ? 'Google Drive' : 'le serveur'}.` : ''}</p>
    <div id="bkList" class="list backup-list"><p class="muted small">Chargement…</p></div>
    <div class="actions-row">
      <button class="btn" data-action="backupNow">${icon('archive')} Créer une copie maintenant</button>
    </div>
    <h4 style="margin:18px 0 4px">Copies sur Google Drive</h4>
    <p class="hint" style="margin-top:0">Une copie par jour dans le dossier « ${BK_FOLDER} » de votre Drive (${BK_DRIVE_KEEP} derniers jours), plus une copie avant chaque restauration ou effacement. Récupérables même si l'appareil est perdu.</p>
    <div id="bkDrive"></div>
  </div>
  <div class="card"><h3>Données</h3>
    <div class="actions-row">
      <button class="btn" data-action="loadDemo">Charger la démo</button>
      <button class="btn danger" data-action="resetData">${icon('trash')} Tout effacer${syncOn() ? ' (tous les appareils)' : ''}</button>
    </div>
  </div>`;
}
async function fillBackupList() {
  const el = $('#bkList'); if (!el) return;
  if (!window.indexedDB) { el.innerHTML = '<p class="muted small">Non disponible sur ce navigateur.</p>'; return; }
  try {
    const all = (await bkAll()).sort((a, b) => b.id - a.id);
    if (!$('#bkList')) return;
    el.innerHTML = all.length ? all.map((b) => `<div class="list-item">
      <span class="grow"><b>${fmtWhen(b.id)}</b> <span class="muted small">· ${BK_REASONS[b.reason] || esc(b.reason)}</span><br>
        <span class="muted small">${b.counts.products} produits · ${b.counts.sales} ventes · ${b.counts.purchases} achats · ${b.counts.transactions} mouvements · ${fmtSize(b.size)}</span></span>
      ${btnI('downloadBackup', 'download', 'Télécharger cette copie', `data-id="${b.id}"`)}
      <button class="btn" data-action="restoreBackup" data-id="${b.id}">Restaurer</button></div>`).join('')
      : '<p class="muted small">Aucune copie pour le moment (la première est créée automatiquement quand il y a des données).</p>';
  } catch { el.innerHTML = '<p class="muted small">Copies indisponibles (navigation privée ?).</p>'; }
}
function backupFile(dataStr, when = Date.now()) {
  const d = new Date(when), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
  const name = `resale-sauvegarde-${stamp}.json`;
  return new File([dataStr], name, { type: 'application/json' });
}
function downloadFile(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
exportData = function () {
  downloadFile(backupFile(JSON.stringify(db, null, 1)));
  prefs.lastExport = Date.now(); savePrefs();
  toast('Sauvegarde téléchargée (dossier Téléchargements)');
  if (location.hash.startsWith('#/settings') || location.hash.startsWith('#/dashboard')) render();
};
async function shareBackup() {
  const file = backupFile(JSON.stringify(db));
  if (!navigator.canShare?.({ files: [file] })) return exportData();
  try {
    await navigator.share({ files: [file], title: 'Sauvegarde ReSale' });
    prefs.lastExport = Date.now(); savePrefs(); render();
  } catch (e) { if (e.name !== 'AbortError') exportData(); }
}
function normDb(d) {
  if (!d || !Array.isArray(d.products) || !Array.isArray(d.transactions)) throw new Error('format');
  const base = emptyDb();
  return { ...base, ...d, settings: { ...base.settings, ...d.settings }, seq: { ...base.seq, ...d.seq } };
}
async function restoreData(d, label) {
  const next = normDb(d);
  if (!Array.isArray(d.users)) next.users = db.users || []; // ancienne sauvegarde sans comptes : on garde les comptes actuels
  const c = dbCounts(next);
  if (!confirm(`Restaurer ${label} ?\n\n${c.products} produits · ${c.clients} clients · ${c.sales} ventes · ${c.purchases} achats · ${c.transactions} mouvements\n\nToutes les données actuelles seront remplacées${syncOn() ? ' (sur tous les appareils synchronisés)' : ''}. Une copie de l'état actuel est gardée dans « Copies automatiques ».`)) return;
  await snapshotNow('restore');
  db = next; migrateExpenses();
  commit(); toast('Données restaurées');
}
importData = function (file) {
  const r = new FileReader();
  r.onload = () => {
    let d; try { d = JSON.parse(r.result); normDb(d); } catch { return toast("Ce fichier n'est pas une sauvegarde ReSale", 'bad'); }
    restoreData(d, `le fichier « ${file.name} »`);
  };
  r.readAsText(file);
};
function backupBanner() {
  if (syncOn() || recordCount() < 15) return '';
  const now = Date.now(), last = prefs.lastExport || 0;
  if (now - last < 14 * 864e5 || now < (prefs.bannerSnooze || 0)) return '';
  return `<div class="banner">${icon('archive')}<span class="grow"><b>${last ? `Dernière sauvegarde il y a ${Math.floor((now - last) / 864e5)} jours.` : 'Aucune sauvegarde téléchargée.'}</b> Vos données ne sont que sur cet appareil.</span>
    <button class="btn primary" data-action="exportData">Télécharger</button><button class="btn ghost" data-action="snoozeBackup">Plus tard</button></div>`;
}

/* ------------------- Copies de sauvegarde dans Google Drive ------------------- */
/* Dossier visible « ReSale - Sauvegardes » dans « Mon Drive ». Avec l'autorisation
   drive.file, ReSale ne voit que les fichiers qu'il a lui-même créés. */
const BK_FOLDER = 'ReSale - Sauvegardes', BK_DRIVE_KEEP = 30, FOLDER_MIME = 'application/vnd.google-apps.folder';
const driveBkScope = () => (gToken?.scope || '').includes('auth/drive.file');
function driveBkState() {
  if (sync.mode !== 'drive') return 'off';
  if (!tokenValid()) return 'auth';
  if (!driveBkScope()) return 'scope';
  return 'ok';
}
let bkFolderId = null;
async function driveBkFolder() {
  if (bkFolderId) return bkFolderId;
  const q = encodeURIComponent(`name='${BK_FOLDER}' and mimeType='${FOLDER_MIME}' and trashed=false`);
  const j = await (await gfetch(`${DRIVE}/files?q=${q}&orderBy=createdTime&pageSize=5&fields=files(id)`)).json();
  if (j.files?.length) return (bkFolderId = j.files[0].id);
  const r = await (await gfetch(`${DRIVE}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: BK_FOLDER, mimeType: FOLDER_MIME }) })).json();
  return (bkFolderId = r.id);
}
async function driveBkList() {
  const folder = await driveBkFolder();
  const q = encodeURIComponent(`'${folder}' in parents and trashed=false`);
  const j = await (await gfetch(`${DRIVE}/files?q=${q}&orderBy=createdTime desc&pageSize=200&fields=files(id,name,size,createdTime,appProperties)`)).json();
  return j.files || [];
}
async function driveBackup(reason, dataStr = JSON.stringify(db)) {
  const folder = await driveBkFolder();
  const now = Date.now(), file = backupFile(dataStr, now);
  const meta = { name: file.name, parents: [folder], mimeType: 'application/json', appProperties: { app: 'ReSale', reason, date: today(), counts: JSON.stringify(dbCounts(JSON.parse(dataStr))) } };
  const b = `resalebk${now}`;
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${dataStr}\r\n--${b}--`;
  await gfetch(`${DRIVE_UP}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body });
  prefs.lastDriveBk = now; savePrefs();
  // On garde les 30 dernières copies quotidiennes (les copies « avant restauration » etc. restent)
  const autos = (await driveBkList()).filter((f) => f.appProperties?.reason === 'auto');
  for (const f of autos.slice(BK_DRIVE_KEEP)) await gfetch(`${DRIVE}/files/${f.id}`, { method: 'DELETE' }).catch(() => {});
}
let driveBkBusy = false;
async function autoDriveBackup() {
  if (driveBkBusy || locked || driveBkState() !== 'ok' || !recordCount() || prefs.lastDriveBkDate === today()) return;
  driveBkBusy = true;
  try {
    const folder = await driveBkFolder();
    // Une seule copie par jour, quel que soit l'appareil qui la fait
    const q = encodeURIComponent(`'${folder}' in parents and trashed=false and appProperties has { key='date' and value='${today()}' } and appProperties has { key='reason' and value='auto' }`);
    const j = await (await gfetch(`${DRIVE}/files?q=${q}&pageSize=1&fields=files(id)`)).json();
    if (!j.files?.length) await driveBackup('auto');
    prefs.lastDriveBkDate = today(); savePrefs();
  } catch (e) {
    if (e.status === 403) { gToken.scope = (gToken.scope || '').replace(/\S*auth\/drive\.file/, ''); }
    console.warn('Copie Drive impossible', e);
  } finally { driveBkBusy = false; }
}
async function fillDriveBackupList() {
  const el = $('#bkDrive'); if (!el) return;
  const st = driveBkState();
  if (st === 'off') { el.innerHTML = `<p class="muted small">Connectez Google Drive (carte « Synchronisation » ci-dessus) pour garder aussi des copies dans votre Drive.</p>`; return; }
  if (st === 'auth') { el.innerHTML = `<p class="small">Autorisation Google expirée : <button class="btn" data-action="driveBkAuth">Renouveler</button></p>`; return; }
  if (st === 'scope') { el.innerHTML = `<p class="small">Autorisez ReSale à créer ses sauvegardes dans votre Drive (il ne verra aucun autre fichier).</p><button class="btn primary" data-action="driveBkAuth">Autoriser les sauvegardes Drive</button>`; return; }
  el.innerHTML = '<p class="muted small">Chargement…</p>';
  try {
    const files = await driveBkList();
    if (!$('#bkDrive')) return;
    const REASONS = { ...BK_REASONS, auto: 'Copie quotidienne' };
    el.innerHTML = `${files.length ? `<div class="list backup-list">${files.slice(0, 40).map((f) => { let c = {}; try { c = JSON.parse(f.appProperties?.counts || '{}'); } catch {}
      return `<div class="list-item"><span class="grow"><b>${fmtWhen(Date.parse(f.createdTime))}</b> <span class="muted small">· ${REASONS[f.appProperties?.reason] || 'Copie'}</span><br>
        <span class="muted small">${c.products ?? '?'} produits · ${c.sales ?? '?'} ventes · ${c.transactions ?? '?'} mouvements · ${fmtSize(Number(f.size) || 0)}</span></span>
        <button class="btn" data-action="restoreDriveBackup" data-id="${f.id}" data-when="${Date.parse(f.createdTime)}">Restaurer</button></div>`; }).join('')}</div>`
      : '<p class="muted small">Aucune copie dans Drive pour le moment.</p>'}
      <div class="actions-row"><button class="btn" data-action="driveBackupNow">${icon('upload')} Copier dans Drive maintenant</button>
      ${bkFolderId ? `<a class="btn ghost" href="https://drive.google.com/drive/folders/${bkFolderId}" target="_blank" rel="noopener">Ouvrir le dossier dans Drive</a>` : ''}</div>`;
  } catch (e) { el.innerHTML = `<p class="small neg">${esc(e.message)}</p>`; }
}

/* ------------------------------ Paramètres ------------------------------ */
function expenseCatsCard() {
  return `<div class="card"><h3>Catégories de dépenses</h3>
    <p class="small muted">${expenseTopCats().length} catégories, ${db.expenseCats.filter((c) => c.parentId).length} sous-catégories.</p>
    <div class="actions-row"><button class="btn" data-action="manageExpenseCats">${icon('receipt')} Gérer les catégories</button><button class="btn" data-action="addExpCat">${icon('plus')} Nouvelle catégorie</button></div></div>`;
}
function settingsExtras(counts) { return appearanceCard() + securityCard() + expenseCatsCard() + backupCard(counts); }

/* -------------------------------- Actions -------------------------------- */
const origLoadDemo = ACTIONS.loadDemo, origReset = ACTIONS.resetData;
Object.assign(ACTIONS, {
  setTheme: (d) => { prefs.theme = d.v; savePrefs(); applyTheme(); render(); },
  setAccent: (d) => { prefs.accent = d.v; savePrefs(); applyTheme(); render(); },
  lockNow, lockSetup, lockDisable, forgotLock,
  newExpense: () => expenseForm(),
  deleteExpense: (d) => { if (!confirmDelete('cette dépense')) return; db.transactions = db.transactions.filter((t) => t.id !== d.id); closeModal(); commit(); toast('Dépense supprimée'); },
  manageExpenseCats,
  addExpCat: (d) => expCatForm(null, d.parent || ''),
  editExpCat: (d) => expCatForm(d.id),
  delExpCat: (d) => delExpCat(d.id),
  expFilterCat: (d) => { ui.ec = d.id; ui.es = ''; render(); },
  expFilterSub: (d) => { ui.es = ui.es === d.id ? '' : d.id; refreshList(); },
  exportData: () => exportData(),
  shareBackup,
  backupNow: async () => { await snapshotNow('manual'); toast('Copie créée'); fillBackupList(); },
  downloadBackup: async (d) => { const b = await bkGet(Number(d.id)); if (b) downloadFile(backupFile(b.data, b.id)); },
  restoreBackup: async (d) => { const b = await bkGet(Number(d.id)); if (b) restoreData(JSON.parse(b.data), `la copie du ${fmtWhen(b.id)}`); },
  driveBkAuth: async () => {
    try { await requestDriveToken(''); setSyncState('ok'); scheduleSync(100); await autoDriveBackup(); fillDriveBackupList(); }
    catch (e) { toast(e.message, 'bad'); }
  },
  driveBackupNow: async (d, el) => {
    try { toast('Copie vers Google Drive…'); await driveBackup('manual'); toast('Copie enregistrée dans Google Drive'); fillDriveBackupList(); }
    catch (e) { toast(e.message, 'bad'); }
  },
  restoreDriveBackup: async (d) => {
    try { const data = await (await gfetch(`${DRIVE}/files/${d.id}?alt=media`)).json(); restoreData(data, `la copie Drive du ${fmtWhen(Number(d.when))}`); }
    catch (e) { toast(e.message, 'bad'); }
  },
  snoozeBackup: () => { prefs.bannerSnooze = Date.now() + 7 * 864e5; savePrefs(); render(); },
  loadDemo: async () => { await snapshotNow('demo'); origLoadDemo(); migrateExpenses(); },
  resetData: async () => { await snapshotNow('reset'); origReset(); },
});

/* Démarrage : voir la fin de accounts.js */
