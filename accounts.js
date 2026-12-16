'use strict';
/* =====================================================================
   ReSale — comptes utilisateurs : connexion par identifiant + mot de passe,
   « Se souvenir de moi », rôles (administrateur / utilisateur).
   Les comptes sont synchronisés (mêmes identifiants sur tous les appareils) ;
   seule une empreinte PBKDF2 salée de chaque mot de passe est conservée.
   Chargé après extras.js ; démarre l'application à la fin.
   ===================================================================== */
const SESSION_KEY = 'resale-session';
const loginSection = () => (SECTIONS[prefs.lastSection] ? prefs.lastSection : 'resale');
const REMEMBER_DAYS = 30;
const ROLES = { admin: 'Administrateur', user: 'Utilisateur' };
let currentUser = null, sessionRemembered = false;

ICONS.user = 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z';
ICONS.logout = 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9';

if (!Array.isArray(db.users)) db.users = [];
const activeUsers = () => (db.users || []).filter((u) => u.active !== false);
const usersOn = () => activeUsers().length > 0;
const isAdmin = () => !usersOn() || currentUser?.role === 'admin';
const normUser = (s) => String(s || '').trim().toLowerCase();
const randId = () => b64(crypto.getRandomValues(new Uint8Array(9)));

/* ------------------------------- Session ------------------------------- */
function readSession() {
  for (const [store, rem] of [[localStorage, true], [sessionStorage, false]]) {
    try {
      const s = JSON.parse(store.getItem(SESSION_KEY));
      if (!s) continue;
      if (s.until && s.until < Date.now()) { store.removeItem(SESSION_KEY); continue; }
      const u = byId(db.users || [], s.uid);
      if (!u || u.active === false || u.pwv !== s.pwv) { store.removeItem(SESSION_KEY); continue; } // compte supprimé ou mot de passe changé
      return { user: u, remembered: rem };
    } catch { /* ignoré */ }
  }
  return null;
}
function writeSession(u, remember) {
  const s = { uid: u.id, pwv: u.pwv };
  clearSession();
  if (remember) localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, until: Date.now() + REMEMBER_DAYS * 864e5 }));
  else sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  currentUser = u; sessionRemembered = remember;
}
function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); } catch {}
  currentUser = null; sessionRemembered = false;
}
function authBlocked() {
  if (!usersOn()) { currentUser = null; return false; }
  const s = readSession();
  if (!s) { currentUser = null; return true; }
  currentUser = s.user; sessionRemembered = s.remembered;
  return false;
}

/* ---------------------------- Écran de connexion ---------------------------- */
function showLogin(msg = '') {
  locked = true;
  if (modal.open) closeModal(true);
  document.body.classList.add('locked'); document.body.classList.remove('menu-open');
  $('#view').innerHTML = '';
  const last = prefs.lastUser || '';
  const canGoogle = sync.mode === 'drive' && !!sync.user && driveAvailable();
  const box = $('#lock');
  box.innerHTML = `<div class="lock-box">
    <img src="icon.svg" alt="">
    <h2>${esc(db.settings.company || 'ReSale')}</h2>
    <p class="muted small">${esc(msg || 'Choisissez un espace et connectez-vous')}</p>
    ${sectionPickerHtml(loginSection())}
    <form id="loginForm" autocomplete="on">
      <input name="username" id="loginUser" placeholder="Nom d'utilisateur" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(last)}" required aria-label="Nom d'utilisateur">
      <input name="password" id="loginPass" type="password" placeholder="Mot de passe" autocomplete="current-password" required aria-label="Mot de passe">
      <label class="check remember"><input type="checkbox" name="remember" ${prefs.rememberMe ? 'checked' : ''}> Se souvenir de moi (${REMEMBER_DAYS} jours)</label>
      <div class="err" id="loginErr"></div>
      <button class="btn primary" type="submit">${icon('lock')} Se connecter</button>
    </form>
    <button type="button" class="linkish" data-action="forgotPassword">Mot de passe oublié ?</button>
    <div id="forgotBox" class="small muted" hidden style="margin-top:10px">
      Demandez à un administrateur de réinitialiser votre mot de passe (Paramètres → Utilisateurs).
      ${canGoogle ? `<br><br>Vous êtes le propriétaire ? Confirmez avec le compte Google de la synchronisation (<b>${esc(sync.user)}</b>) pour choisir un nouveau mot de passe administrateur.<br><button type="button" class="btn" style="margin-top:8px" data-action="googleRecover">Vérifier avec Google</button>` : ''}
    </div>
  </div>`;
  box.hidden = false;
  bindSectionPicker(box, (sec) => { prefs.lastSection = sec; savePrefs(); $('#loginErr').textContent = ''; (last ? $('#loginPass') : $('#loginUser'))?.focus(); });
  setTimeout(() => (last ? $('#loginPass') : $('#loginUser'))?.focus(), 50);
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, err = $('#loginErr'), btn = $('button[type=submit]', f);
    if (Date.now() < blockedUntil) { err.textContent = `Trop d'essais : patientez ${Math.ceil((blockedUntil - Date.now()) / 1000)} s`; return; }
    btn.disabled = true;
    try {
      const u = activeUsers().find((x) => normUser(x.username) === normUser(f.username.value));
      const ok = u ? (await hashSecret(f.password.value, u.salt, u.iter)) === u.hash : (await hashSecret(f.password.value, 'AAAAAAAAAAAAAAAAAAAAAA==', 210000), false);
      if (!ok) {
        failCount++; f.password.value = '';
        if (failCount >= 5) { blockedUntil = Date.now() + 30000 * 2 ** (failCount - 5); err.textContent = `Trop d'essais : patientez ${Math.round((blockedUntil - Date.now()) / 1000)} s`; }
        else err.textContent = "Nom d'utilisateur ou mot de passe incorrect";
        f.password.focus(); return;
      }
      failCount = 0;
      const sec = loginSection();
      if (!userCanUser(u, sec)) { err.textContent = `Ce compte n'a pas accès à l'espace ${SECTIONS[sec].name}`; f.password.value = ''; return; }
      prefs.lastUser = u.username; prefs.rememberMe = f.remember.checked; savePrefs();
      writeSession(u, f.remember.checked);
      enterSection(sec);
      unlock();
      toast(`Bonjour ${u.name || u.username} !`);
    } finally { btn.disabled = false; }
  };
}

/* ------------- Remplacement du verrouillage simple (code PIN) ------------- */
const legacyLockNow = lockNow, legacyLockExpired = lockExpired, legacyInitLock = initLock, baseRender = render;
lockExpired = function () {
  if (!usersOn()) return legacyLockExpired();
  return !!currentUser && !sessionRemembered && (prefs.idle || 0) > 0 && Date.now() - lastActive > prefs.idle * 60000;
};
lockNow = function () {
  if (!usersOn()) return legacyLockNow();
  const name = currentUser?.username;
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  currentUser = null;
  if (name) prefs.lastUser = name;
  showLogin('Session verrouillée après inactivité');
};
initLock = function () {
  if (!usersOn()) return legacyInitLock();
  if (prefs.lock) { delete prefs.lock; savePrefs(); } // les comptes remplacent l'ancien code PIN
  updateLockButton();
  if (authBlocked()) showLogin();
  else { document.documentElement.classList.remove('will-lock'); markActive(); }
};
render = function () {
  if (authBlocked()) { if (!locked) showLogin(); return; }
  if (locked) return; // rien n'est affiché derrière l'écran de connexion / verrouillage
  baseRender();
  updateLockButton();
};
updateLockButton = function () {
  $('#userBtn')?.remove();
  if (!usersOn()) {
    let b = $('#lockBtn');
    if (!prefs.lock) { b?.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.id = 'lockBtn'; b.type = 'button'; b.className = 'icon-btn'; b.dataset.action = 'lockNow';
      b.title = 'Verrouiller'; b.setAttribute('aria-label', 'Verrouiller'); b.innerHTML = icon('lock');
      $('#syncBadge').before(b);
    }
    return;
  }
  $('#lockBtn')?.remove();
  if (!currentUser) return;
  const b = document.createElement('button');
  b.id = 'userBtn'; b.type = 'button'; b.className = 'user-btn'; b.dataset.action = 'userMenu';
  b.title = `${currentUser.name || currentUser.username} — mon compte`;
  b.innerHTML = `<span class="avatar">${esc((currentUser.name || currentUser.username).trim().slice(0, 1).toUpperCase())}</span><span class="lbl">${esc(currentUser.name || currentUser.username)}</span>`;
  $('#syncBadge').before(b);
};

/* ------------------------------ Comptes ------------------------------ */
async function makePassword(pw) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 210000;
  return { salt, iter, hash: await hashSecret(pw, salt, iter), pwv: randId() };
}
function pwProblem(pw, confirmPw) {
  if (!pw || pw.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères';
  if (pw !== confirmPw) return 'Les deux mots de passe ne correspondent pas';
  return '';
}
const lastActiveAdmin = (u) => u.role === 'admin' && activeUsers().filter((x) => x.role === 'admin').length <= 1;

function userForm(id, { first = false } = {}) {
  const u = id ? byId(db.users, id) : null;
  const d = u || { name: '', username: '', role: first ? 'admin' : 'user', active: true };
  openModal({
    title: first ? 'Créer le compte administrateur' : u ? "Modifier l'utilisateur" : 'Nouvel utilisateur',
    submitLabel: first ? 'Créer et se connecter' : 'Enregistrer',
    body: `${first ? `<p class="hint" style="margin-top:0">Une fois ce compte créé, ReSale demandera un nom d'utilisateur et un mot de passe à l'ouverture, sur tous vos appareils synchronisés. Vous pourrez ensuite ajouter d'autres utilisateurs.</p>` : ''}
      <div class="form-grid">
      ${field('Nom affiché *', inp('name', d.name, 'required placeholder="ex. Karim"'))}
      ${field("Nom d'utilisateur *", inp('username', d.username, 'required autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="ex. karim"'))}
      ${first ? '' : field('Rôle', sel('role', Object.entries(ROLES), d.role))}
      ${first || !u ? '' : `<label class="check" style="align-self:end"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}> Compte actif</label>`}
      ${field(u ? 'Nouveau mot de passe' : 'Mot de passe *', `<input name="password" type="password" ${u ? 'placeholder="Laisser vide pour ne pas changer"' : 'required'} autocomplete="new-password">`)}
      ${field('Confirmer', '<input name="confirm" type="password" autocomplete="new-password">')}
      </div>
      ${first ? '' : `<fieldset class="access-box"><legend>Droits d'accès aux espaces</legend>
        <div class="access-list">${SECTION_KEYS.map((k) => `<label class="check"><input type="checkbox" name="acc_${k}" ${userCanUser({ ...d, role: 'user' }, k) ? 'checked' : ''}> ${icon(SECTIONS[k].icon)} <b>${SECTIONS[k].name}</b> <span class="muted small">— ${SECTIONS[k].sub}</span></label>`).join('')}</div>
        <p class="hint" style="margin:6px 0 0">Les administrateurs ont accès à tous les espaces.</p></fieldset>`}
      ${first ? '' : "<p class=\"hint\"><b>Administrateur</b> : accès complet (tous les espaces, utilisateurs, synchronisation, sauvegardes). <b>Utilisateur</b> : seulement les espaces cochés ci-dessous.</p>"}`,
    onSubmit(f) {
      (async () => {
        const username = normUser(f.username);
        if (!f.name || !username) return toast('Nom et nom d\'utilisateur obligatoires', 'bad');
        if (!/^[a-z0-9._@-]{2,40}$/.test(username)) return toast("Nom d'utilisateur : lettres, chiffres, . _ - @ (sans espace)", 'bad');
        if (db.users.some((x) => x.id !== u?.id && normUser(x.username) === username)) return toast("Ce nom d'utilisateur existe déjà", 'bad');
        const role = first ? 'admin' : f.role, active = first || !u ? true : f.active === 'on';
        const access = Object.fromEntries(SECTION_KEYS.map((k) => [k, first || f[`acc_${k}`] === 'on']));
        if (role !== 'admin' && !Object.values(access).some(Boolean)) return toast("Cochez au moins un espace (ou choisissez le rôle Administrateur)", 'bad');
        if (u && lastActiveAdmin(u) && (role !== 'admin' || !active)) return toast('Il doit rester au moins un administrateur actif', 'bad');
        let pw = null;
        if (!u || f.password) { const p = pwProblem(f.password, f.confirm); if (p) return toast(p, 'bad'); pw = await makePassword(f.password); }
        if (u) {
          Object.assign(u, { name: f.name, username, role, active, access }, pw || {});
          if (u.id === currentUser?.id && pw) writeSession(u, sessionRemembered);
        } else {
          const nu = { id: uid(), createdAt: Date.now(), name: f.name, username, role, active: true, access, ...pw };
          db.users.push(nu);
          if (first) { delete prefs.lock; prefs.lastUser = username; savePrefs(); writeSession(nu, false); }
        }
        save(); closeModal();
        if (first) { updateLockButton(); render(); toast('Compte administrateur créé : vous êtes connecté'); }
        else { render(); toast('Utilisateur enregistré'); if (!first) manageUsers(); }
      })();
      return false;
    },
  });
}
function manageUsers() {
  if (!isAdmin()) return;
  const list = [...db.users].sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr'));
  openModal({
    title: 'Utilisateurs', readOnly: true,
    body: `<div class="list">${list.map((u) => `<div class="list-item">
        <span class="avatar">${esc((u.name || u.username).slice(0, 1).toUpperCase())}</span>
        <span class="grow"><b>${esc(u.name)}</b> <span class="muted small">@${esc(u.username)}</span>${u.id === currentUser?.id ? ' <span class="badge info">vous</span>' : ''}<br>
          <span class="badge ${u.role === 'admin' ? 'ok' : ''}">${ROLES[u.role] || u.role}</span>${u.active === false ? ' <span class="badge bad">désactivé</span>' : ''}
          <span class="muted small">· ${u.role === 'admin' ? 'tous les espaces' : SECTION_KEYS.filter((k) => userCanUser(u, k)).map((k) => SECTIONS[k].name).join(', ') || 'aucun espace'}</span></span>
        ${btnI('editUser', 'edit', 'Modifier', `data-id="${u.id}"`)}${u.id !== currentUser?.id ? btnI('deleteUser', 'trash', 'Supprimer', `data-id="${u.id}"`, 'danger') : ''}</div>`).join('')}</div>
      <p class="hint">Les comptes sont les mêmes sur tous les appareils synchronisés. Désactiver ou changer le mot de passe d'un compte le déconnecte partout.</p>`,
    footExtra: `<button type="button" class="btn primary" data-action="newUser">${icon('plus')} Ajouter un utilisateur</button>`,
  });
}
function myPasswordForm() {
  const u = currentUser; if (!u) return;
  openModal({
    title: 'Changer mon mot de passe',
    body: `<div class="form-grid">
      ${field('Mot de passe actuel *', '<input name="current" type="password" required autocomplete="current-password">', 'full')}
      ${field('Nouveau mot de passe *', '<input name="password" type="password" required autocomplete="new-password">')}
      ${field('Confirmer *', '<input name="confirm" type="password" required autocomplete="new-password">')}</div>`,
    onSubmit(f) {
      (async () => {
        if ((await hashSecret(f.current, u.salt, u.iter)) !== u.hash) return toast('Mot de passe actuel incorrect', 'bad');
        const p = pwProblem(f.password, f.confirm); if (p) return toast(p, 'bad');
        Object.assign(u, await makePassword(f.password));
        writeSession(u, sessionRemembered);
        save(); closeModal(); toast('Mot de passe modifié (vos autres appareils devront se reconnecter)');
      })();
      return false;
    },
  });
}
function userMenu() {
  const u = currentUser; if (!u) return;
  openModal({
    title: 'Mon compte', readOnly: true,
    body: `<p><b>${esc(u.name)}</b> <span class="muted">@${esc(u.username)}</span><br><span class="badge ${u.role === 'admin' ? 'ok' : ''}">${ROLES[u.role]}</span></p>
      <p class="small muted">${sessionRemembered ? `Connexion mémorisée sur cet appareil (${REMEMBER_DAYS} jours).` : "Connexion non mémorisée : elle sera redemandée à la prochaine ouverture de l'application."}</p>
      <div class="actions-row">
        <button class="btn" data-action="myPassword">${icon('lock')} Changer mon mot de passe</button>
        ${u.role === 'admin' ? `<button class="btn" data-action="manageUsers">${icon('users')} Utilisateurs</button>` : ''}
      </div>`,
    footExtra: `<button type="button" class="btn danger" data-action="logout">${icon('logout')} Se déconnecter</button>`,
  });
}
function logout() {
  const name = currentUser?.username;
  clearSession();
  if (name) { prefs.lastUser = name; savePrefs(); }
  showLogin('Vous êtes déconnecté');
}
function deleteUser(id) {
  const u = byId(db.users, id); if (!u || u.id === currentUser?.id) return;
  if (lastActiveAdmin(u)) return toast('Il doit rester au moins un administrateur actif', 'bad');
  if (!confirm(`Supprimer le compte « ${u.name} » (@${u.username}) ?`)) return;
  db.users = db.users.filter((x) => x.id !== id);
  save(); manageUsers(); toast('Utilisateur supprimé');
}
// Propriétaire ayant perdu son mot de passe : preuve par le compte Google de la synchronisation
async function googleRecover() {
  try {
    const tok = await requestDriveToken('select_account');
    const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tok.access}` } })).json();
    if (normUser(info.email) !== normUser(sync.user)) return toast(`Ce compte Google (${info.email || '?'}) n'est pas celui de la synchronisation`, 'bad');
    const admins = db.users.filter((u) => u.role === 'admin');
    openModal({
      title: 'Nouveau mot de passe administrateur', submitLabel: 'Enregistrer et se connecter',
      body: `<p class="hint" style="margin-top:0">Identité confirmée par Google (${esc(info.email)}).</p><div class="form-grid">
        ${field('Compte', sel('uid', admins.map((u) => [u.id, `${u.name} (@${u.username})`]), admins[0]?.id), 'full')}
        ${field('Nouveau mot de passe *', '<input name="password" type="password" required autocomplete="new-password">')}
        ${field('Confirmer *', '<input name="confirm" type="password" required autocomplete="new-password">')}</div>`,
      onSubmit(f) {
        (async () => {
          const u = byId(db.users, f.uid); if (!u) return;
          const p = pwProblem(f.password, f.confirm); if (p) return toast(p, 'bad');
          Object.assign(u, await makePassword(f.password), { active: true });
          save(); writeSession(u, false); prefs.lastUser = u.username; savePrefs();
          closeModal(); unlock(); toast('Mot de passe réinitialisé');
        })();
        return false;
      },
    });
  } catch (e) { toast(e.message, 'bad'); }
}

/* ------------------------------ Paramètres ------------------------------ */
const IDLE_OPTS = [[0, 'Jamais'], [5, 'Après 5 min'], [15, 'Après 15 min'], [30, 'Après 30 min'], [60, 'Après 1 heure']];
const legacySecurityCard = securityCard;
securityCard = function () {
  if (!cryptoOk()) return legacySecurityCard();
  if (!usersOn()) {
    return `<div class="card"><h3>Utilisateurs et connexion</h3>
      <p class="small muted">Protégez ReSale par un <b>nom d'utilisateur et un mot de passe</b>, demandés à l'ouverture sur tous vos appareils. Vous pourrez ajouter des comptes pour vos employés.</p>
      <button class="btn primary" data-action="createAdmin">${icon('user')} Créer le compte administrateur</button>
      ${prefs.lock ? `<p class="small" style="margin-top:14px">Code de verrouillage actuel sur cet appareil : <b>${secretLabel(prefs.lock.kind)}</b> (sera remplacé par les comptes).</p>
        <div class="actions-row"><button class="btn" data-action="lockSetup">Modifier</button><button class="btn danger" data-action="lockDisable">Désactiver</button></div>` : ''}
    </div>`;
  }
  const u = currentUser;
  return `<div class="card"><h3>Utilisateurs et connexion</h3>
    <p class="small">Connecté : <b>${esc(u?.name || '')}</b> <span class="muted">@${esc(u?.username || '')}</span> · <span class="badge ${u?.role === 'admin' ? 'ok' : ''}">${ROLES[u?.role] || ''}</span></p>
    <p class="small muted">${activeUsers().length} compte(s) actif(s). ${sessionRemembered ? `Connexion mémorisée sur cet appareil (${REMEMBER_DAYS} jours).` : 'Connexion non mémorisée sur cet appareil.'}</p>
    <div class="set-row"><span>Verrouiller après inactivité</span>${sel('idle', IDLE_OPTS, prefs.idle || 0, 'data-pref="idle"')}</div>
    <p class="hint" style="margin-top:0">Ne s'applique pas si « Se souvenir de moi » a été coché. Réglage propre à cet appareil.</p>
    <div class="actions-row">
      ${u?.role === 'admin' ? `<button class="btn primary" data-action="manageUsers">${icon('users')} Gérer les utilisateurs</button>` : ''}
      <button class="btn" data-action="myPassword">${icon('lock')} Changer mon mot de passe</button>
      <button class="btn danger" data-action="logout">${icon('logout')} Se déconnecter</button>
    </div>
  </div>`;
};
document.addEventListener('change', (e) => {
  if (e.target.matches('select[data-pref="idle"]')) { prefs.idle = Number(e.target.value); savePrefs(); markActive(); toast('Réglage enregistré'); }
});
// Rôle « Utilisateur » : Paramètres limités à l'apparence et au compte
const fullSettings = ROUTES.settings;
ROUTES.settings = () => {
  if (isAdmin()) return fullSettings();
  return { title: 'Paramètres', html: appearanceCard() + securityCard() + expenseCatsCard() + '<p class="hint">Les autres réglages (synchronisation, sauvegardes, entreprise) sont réservés aux administrateurs.</p>' };
};
// Imprimantes d'étiquettes : carte dans les Paramètres (réglage propre à cet appareil, pour tous les rôles)
{
  const base = ROUTES.settings;
  ROUTES.settings = () => {
    const r = base(), card = printersCard(), mark = '<p class="muted small" style="margin-top:16px">ReSale';
    r.html = r.html.includes(mark) ? r.html.replace(mark, card + mark) : r.html + card;
    return r;
  };
}
// Langue de l'interface (propre à cet appareil) : en tête des Paramètres
{
  const base = ROUTES.settings;
  ROUTES.settings = () => {
    const r = base();
    r.html = `<div class="card lang-card" data-noi18n><h3>${icon('settings')} Langue · اللغة</h3>
      <div class="seg lang-seg">${LANGS.map(([v, l]) => `<button type="button" class="btn${LANG === v ? ' primary' : ''}" data-action="setLang" data-lang="${v}" lang="${v}">${l}</button>`).join('')}</div>
      <p class="muted small">${LANG === 'ar' ? 'لغة الواجهة على هذا الجهاز. البيانات المدخلة لا تتغير.' : 'Langue de l\'interface sur cet appareil. Les données saisies ne changent pas.'}</p></div>` + r.html;
    return r;
  };
}
ACTIONS.setLang = (d) => { if (d.lang !== LANG) setLang(d.lang); };
const adminOnly = (fn) => (...a) => (isAdmin() ? fn(...a) : toast('Action réservée aux administrateurs', 'warn'));
for (const k of ['resetData', 'loadDemo', 'restoreBackup', 'restoreDriveBackup', 'syncLogout', 'driveConnect', 'manageUsers', 'backupNow']) if (ACTIONS[k]) ACTIONS[k] = adminOnly(ACTIONS[k]);
const baseImportData = importData;
importData = (file) => (isAdmin() ? baseImportData(file) : toast('Action réservée aux administrateurs', 'warn'));

// « Charger la démo » et « Tout effacer » gardent les comptes (sinon la protection disparaîtrait)
const keepUsers = (fn) => async (...a) => { const users = db.users; await fn(...a); if (users?.length && !db.users?.length) { db.users = users; save(); render(); } };
ACTIONS.loadDemo = adminOnly(keepUsers(ACTIONS.loadDemo));
ACTIONS.resetData = adminOnly(keepUsers(ACTIONS.resetData));

Object.assign(ACTIONS, {
  createAdmin: () => userForm(null, { first: true }),
  manageUsers: adminOnly(manageUsers),
  newUser: adminOnly(() => userForm()),
  editUser: adminOnly((d) => userForm(d.id)),
  deleteUser: adminOnly((d) => deleteUser(d.id)),
  userMenu, logout, googleRecover,
  myPassword: () => myPasswordForm(),
  lockNow: () => lockNow(),
  forgotPassword: () => { const b = $('#forgotBox'); if (b) b.hidden = !b.hidden; },
});

/* --------------------- Déverrouillage rapide (téléphone) ---------------------
   Sur téléphone, après une première connexion par mot de passe, l'utilisateur peut
   activer sur CET appareil : empreinte / Face ID (WebAuthn, capteur du téléphone)
   et/ou un code PIN. Sur PC, seule la connexion par mot de passe est proposée.
   prefs.quick = { uid, pwv, pin: { salt, iter, hash, len }, bio: { id }, fails } */
ICONS.finger = 'M12 11v3a8 8 0 01-1.5 4.7M8.5 9.5A4 4 0 0116 11v1.5M16 16a14 14 0 01-1 4M5 15.5V11a7 7 0 0112.6-4.2M19 11v1.5M9 13v1a5 5 0 01-1.6 3.7';
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches);
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function bioAvailable() {
  try { return !!window.PublicKeyCredential && window.isSecureContext && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
// Valide seulement pour le même compte et le même mot de passe (un changement de mot de passe l'annule)
const quickFor = (u) => { const q = prefs.quick; return q && u && u.active !== false && q.uid === u.id && q.pwv === u.pwv && (q.pin || q.bio) ? q : null; };
const QUICK_MAX_FAILS = 5;

// Après une connexion par mot de passe, le déverrouillage rapide du même compte est réactivé
const baseWriteSession = writeSession;
writeSession = function (u, remember) {
  baseWriteSession(u, remember);
  if (prefs.quick?.uid === u.id && prefs.quick.pwv !== u.pwv) { prefs.quick.pwv = u.pwv; prefs.quick.fails = 0; savePrefs(); }
};

const showPasswordLogin = showLogin;
showLogin = function (msg = '', { password = false } = {}) {
  const u = activeUsers().find((x) => normUser(x.username) === normUser(prefs.lastUser));
  const q = !password && isPhone() && quickFor(u);
  if (!q) return showPasswordLogin(msg);
  locked = true;
  if (modal.open) closeModal(true);
  document.body.classList.add('locked'); document.body.classList.remove('menu-open');
  $('#view').innerHTML = '';
  const box = $('#lock');
  box.innerHTML = `<div class="lock-box quick-box">
    <img src="icon.svg" alt="">
    <h2>${esc(db.settings.company || 'ReSale')}</h2>
    <div class="avatar big">${esc((u.name || u.username).trim().slice(0, 1).toUpperCase())}</div>
    <p style="margin:6px 0 0"><b>${esc(u.name || u.username)}</b> <span class="muted small">@${esc(u.username)}</span></p>
    <p class="muted small">${esc(msg || 'Choisissez un espace et déverrouillez')}</p>
    ${sectionPickerHtml(loginSection())}
    ${q.bio ? `<button type="button" class="btn primary" id="bioBtn">${icon('finger')} Empreinte / Face ID</button>` : ''}
    ${q.pin ? `<form id="pinForm"><input id="pinIn" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="${q.pin.len}" autocomplete="off" placeholder="Code PIN (${q.pin.len} chiffres)" aria-label="Code PIN"></form>` : ''}
    <div class="err" id="loginErr"></div>
    <button type="button" class="linkish" id="usePw">Utiliser le mot de passe</button>
  </div>`;
  box.hidden = false;
  const err = $('#loginErr');
  bindSectionPicker(box, (sec) => { prefs.lastSection = sec; savePrefs(); err.textContent = ''; });
  const done = () => {
    const sec = loginSection();
    if (!userCanUser(u, sec)) { err.textContent = `Ce compte n'a pas accès à l'espace ${SECTIONS[sec].name}`; return; }
    q.fails = 0; savePrefs();
    writeSession(u, !!prefs.rememberMe);
    enterSection(sec);
    unlock();
    toast(`Bonjour ${u.name || u.username} !`);
  };
  $('#usePw').onclick = () => showLogin(msg, { password: true });
  if (q.pin) {
    const inp = $('#pinIn');
    let busy = false;
    inp.addEventListener('input', async () => {
      inp.value = inp.value.replace(/\D/g, '');
      if (busy || inp.value.length < q.pin.len) return;
      busy = true;
      const ok = (await hashSecret(inp.value, q.pin.salt, q.pin.iter)) === q.pin.hash;
      busy = false;
      if (ok) return done();
      q.fails = (q.fails || 0) + 1; inp.value = '';
      if (q.fails >= QUICK_MAX_FAILS) {
        delete q.pin; if (!q.bio) delete prefs.quick; savePrefs();
        return showLogin('Trop d\'essais : code PIN désactivé, connectez-vous avec votre mot de passe', { password: true });
      }
      savePrefs();
      err.textContent = `Code PIN incorrect (${QUICK_MAX_FAILS - q.fails} essai${QUICK_MAX_FAILS - q.fails > 1 ? 's' : ''} restant${QUICK_MAX_FAILS - q.fails > 1 ? 's' : ''})`;
      inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake');
    });
    $('#pinForm').onsubmit = (e) => e.preventDefault();
  }
  const bio = async (auto) => {
    try {
      await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: fromB64(q.bio.id), transports: ['internal'] }],
        userVerification: 'required', timeout: 60000,
      } });
      done();
    } catch (e) {
      if (!auto) err.textContent = e?.name === 'NotAllowedError' ? 'Vérification annulée' : `Empreinte / Face ID indisponible${e?.message ? ` : ${e.message}` : ''}`;
      if (!q.pin) $('#bioBtn')?.focus(); else if (auto) $('#pinIn')?.focus();
    }
  };
  if (q.bio) { $('#bioBtn').onclick = () => bio(false); setTimeout(() => bio(true), 300); }
  else setTimeout(() => $('#pinIn')?.focus(), 50);
};

// Confirmation par mot de passe avant d'activer un déverrouillage rapide
function askPassword(title, intro, then, extra = '') {
  const u = currentUser; if (!u) return;
  openModal({
    title, submitLabel: 'Activer',
    body: `<p class="hint" style="margin-top:0">${intro}</p><div class="form-grid">
      ${field('Mot de passe du compte *', '<input name="current" type="password" required autocomplete="current-password">', 'full')}${extra}</div>`,
    onSubmit(f) {
      (async () => {
        if ((await hashSecret(f.current, u.salt, u.iter)) !== u.hash) return toast('Mot de passe incorrect', 'bad');
        await then(f);
      })();
      return false;
    },
  });
}
const quickBase = () => (prefs.quick?.uid === currentUser.id ? prefs.quick : { uid: currentUser.id });
function setupPin() {
  askPassword('Code PIN sur ce téléphone', 'Le code PIN (4 à 6 chiffres) remplace le mot de passe pour déverrouiller ReSale <b>sur ce téléphone uniquement</b>. Après 5 erreurs, il est désactivé.', async (f) => {
    if (!/^\d{4,6}$/.test(f.pin)) return toast('Le code PIN doit contenir 4 à 6 chiffres', 'bad');
    if (f.pin !== f.pin2) return toast('Les deux codes ne correspondent pas', 'bad');
    if (/^(\d)\1+$/.test(f.pin) || '0123456789'.includes(f.pin) || '9876543210'.includes(f.pin)) return toast('Code trop simple (ex. 1111 ou 1234) : choisissez-en un autre', 'bad');
    const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 100000;
    prefs.quick = { ...quickBase(), pwv: currentUser.pwv, fails: 0, pin: { salt, iter, hash: await hashSecret(f.pin, salt, iter), len: f.pin.length } };
    savePrefs(); closeModal(); render(); toast('Code PIN activé sur ce téléphone');
  }, `${field('Nouveau code PIN *', '<input name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" required autocomplete="off">')}
     ${field('Confirmer le code *', '<input name="pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" required autocomplete="off">')}`);
}
async function setupBio() {
  if (!(await bioAvailable())) return toast("Ce téléphone ou ce navigateur ne propose pas l'empreinte / Face ID pour ReSale", 'warn');
  askPassword('Empreinte / Face ID', "Vous pourrez déverrouiller ReSale avec l'empreinte ou le visage enregistrés <b>sur ce téléphone</b>. Aucune donnée biométrique n'est transmise à ReSale : la vérification est faite par le téléphone.", async () => {
    try {
      const u = currentUser;
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'ReSale', id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: u.username, displayName: u.name || u.username },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000, attestation: 'none',
      } });
      prefs.quick = { ...quickBase(), pwv: u.pwv, fails: 0, bio: { id: b64(new Uint8Array(cred.rawId)) } };
      savePrefs(); closeModal(); render(); toast('Empreinte / Face ID activé sur ce téléphone');
    } catch (e) { toast(e?.name === 'NotAllowedError' ? 'Activation annulée' : `Impossible d'activer : ${e?.message || e}`, 'bad'); }
  });
}
function disableQuick(kind) {
  const q = prefs.quick; if (!q) return;
  delete q[kind]; if (!q.pin && !q.bio) delete prefs.quick;
  savePrefs(); render(); if (modal.open) userMenu();
  toast(kind === 'pin' ? 'Code PIN désactivé' : 'Empreinte / Face ID désactivé');
}
function quickUnlockHtml() {
  if (!currentUser || !isPhone()) return '';
  const q = quickFor(currentUser);
  return `<div class="quick-unlock"><b>Déverrouillage rapide sur ce téléphone</b>
    <p class="small muted" style="margin:4px 0 8px">Au lieu du mot de passe : ${q ? [q.bio && 'empreinte / Face ID', q.pin && `code PIN (${q.pin.len} chiffres)`].filter(Boolean).join(' + ') + ' activé(s).' : 'aucun pour le moment.'}</p>
    <div class="actions-row">
      ${q?.bio ? `<button class="btn" data-action="disableQuick" data-kind="bio">${icon('finger')} Désactiver l'empreinte</button>` : `<button class="btn" data-action="setupBio">${icon('finger')} Empreinte / Face ID</button>`}
      ${q?.pin ? `<button class="btn" data-action="setupPin">${icon('lock')} Changer le code PIN</button><button class="btn" data-action="disableQuick" data-kind="pin">Supprimer le PIN</button>` : `<button class="btn" data-action="setupPin">${icon('lock')} Code PIN</button>`}
    </div></div>`;
}
// Ajout dans « Mon compte » et dans Paramètres → Utilisateurs et connexion
const baseUserMenu = userMenu;
userMenu = function () {
  baseUserMenu();
  const h = quickUnlockHtml();
  if (h) $('.modal-body', modal)?.insertAdjacentHTML('beforeend', h);
};
const baseSecurityCard = securityCard;
securityCard = function () {
  const html = baseSecurityCard();
  const h = usersOn() ? quickUnlockHtml() : '';
  return h ? html.replace(/<\/div>\s*$/, `${h}</div>`) : html;
};
Object.assign(ACTIONS, {
  userMenu: () => userMenu(),
  setupPin: () => setupPin(),
  setupBio: () => setupBio(),
  disableQuick: (d) => disableQuick(d.kind),
});

/* ------------- Compte ReSale obligatoire quand la synchronisation est active -------------
   Être connecté à Google (ou au serveur) ne suffit pas pour ouvrir ReSale : il faut un compte
   ReSale (nom d'utilisateur + mot de passe). Avant de proposer d'en créer un, on attend la
   première synchronisation pour récupérer les comptes déjà créés sur un autre appareil. */
const needsSetup = () => !usersOn() && syncOn();
let syncCheckedOnce = false, setupScreen = '';
const syncChecking = () => needsSetup() && !syncCheckedOnce && navigator.onLine && (syncState === 'syncing' || syncState === 'pending');

const baseAuthBlocked = authBlocked;
authBlocked = function () {
  if (needsSetup()) { currentUser = null; return true; }
  return baseAuthBlocked();
};
const loginScreen = showLogin;
showLogin = function (msg = '', opts) {
  if (needsSetup()) return showSetup();
  setupScreen = '';
  return loginScreen(msg, opts);
};
function showSetup() {
  locked = true;
  if (modal.open) closeModal(true);
  document.body.classList.add('locked'); document.body.classList.remove('menu-open');
  $('#view').innerHTML = '';
  const box = $('#lock'), who = sync.mode === 'drive' ? `Google (${esc(sync.user)})` : `serveur (${esc(sync.user)})`;
  if (syncChecking()) {
    setupScreen = 'checking';
    box.innerHTML = `<div class="lock-box"><img src="icon.svg" alt=""><h2>${esc(db.settings.company || 'ReSale')}</h2>
      <p class="muted small"><span class="spinner"></span> Recherche de vos comptes ReSale sur ${who}…</p></div>`;
    box.hidden = false;
    return;
  }
  setupScreen = 'form';
  const cantCheck = !syncCheckedOnce || syncState === 'auth' || syncState === 'offline' || syncState === 'error';
  box.innerHTML = `<div class="lock-box setup-box">
    <img src="icon.svg" alt="">
    <h2>${esc(db.settings.company || 'ReSale')}</h2>
    <p class="small" style="margin:4px 0 2px">Connecté à ${who}, mais <b>aucun compte ReSale</b> n'existe encore.</p>
    <p class="muted small" style="margin-top:0">La connexion Google sert à synchroniser vos données ; pour ouvrir ReSale, créez votre compte (nom d'utilisateur + mot de passe). Il sera valable sur tous vos appareils.</p>
    ${cantCheck ? `<div class="setup-warn small">Vos comptes n'ont pas pu être vérifiés${syncState === 'offline' ? ' (hors ligne)' : syncState === 'auth' ? " (autorisation Google expirée)" : ''}. Si vous avez déjà créé un compte sur un autre appareil, récupérez-le d'abord :
      <button type="button" class="btn" id="setupSync">${icon('download')} Récupérer mes comptes</button></div>` : ''}
    <form id="setupForm" autocomplete="on">
      <input name="name" placeholder="Votre nom (ex. Karim)" required aria-label="Nom affiché">
      <input name="username" placeholder="Nom d'utilisateur" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required aria-label="Nom d'utilisateur">
      <input name="password" type="password" placeholder="Mot de passe (6 caractères min.)" autocomplete="new-password" required aria-label="Mot de passe">
      <input name="confirm" type="password" placeholder="Confirmer le mot de passe" autocomplete="new-password" required aria-label="Confirmer le mot de passe">
      <label class="check remember"><input type="checkbox" name="remember"> Se souvenir de moi (${REMEMBER_DAYS} jours)</label>
      <div class="err" id="loginErr"></div>
      <button class="btn primary" type="submit">${icon('user')} Créer mon compte administrateur</button>
    </form>
  </div>`;
  box.hidden = false;
  $('#setupSync') && ($('#setupSync').onclick = () => { syncCheckedOnce = false; ACTIONS.syncNow(); });
  setTimeout(() => $('#setupForm input')?.focus(), 50);
  $('#setupForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, err = $('#loginErr'), username = normUser(f.username.value);
    if (!f.name.value.trim() || !username) return (err.textContent = 'Nom et nom d\'utilisateur obligatoires');
    if (!/^[a-z0-9._@-]{2,40}$/.test(username)) return (err.textContent = "Nom d'utilisateur : lettres, chiffres, . _ - @ (sans espace)");
    const p = pwProblem(f.password.value, f.confirm.value); if (p) return (err.textContent = p);
    if (usersOn()) return showLogin('Un compte existe déjà : connectez-vous');
    $('button[type=submit]', f).disabled = true;
    const nu = { id: uid(), createdAt: Date.now(), name: f.name.value.trim(), username, role: 'admin', active: true, ...(await makePassword(f.password.value)) };
    db.users.push(nu);
    delete prefs.lock; prefs.lastUser = username; prefs.rememberMe = f.remember.checked; savePrefs();
    writeSession(nu, f.remember.checked);
    history.replaceState(null, '', '#/home');
    save(); setupScreen = ''; unlock();
    toast('Compte créé : il sera demandé à chaque ouverture, sur tous vos appareils');
  };
}
// Suit la synchronisation : passe de « recherche » au formulaire, ou à la connexion si des comptes arrivent
const baseSetSyncState = setSyncState;
setSyncState = function (s) {
  baseSetSyncState(s);
  if (s === 'syncing' && needsSetup() && !setupScreen) syncCheckedOnce = false; // synchro qui démarre : attendre ses comptes
  if (['ok', 'error', 'offline', 'auth'].includes(s)) syncCheckedOnce = true;
  if (!setupScreen) {
    // ReSale ouvert sans compte et la synchronisation vient d'être activée : verrouiller
    if (!locked && needsSetup()) showSetup();
    return;
  }
  if (usersOn()) { setupScreen = ''; showLogin('Compte récupéré : connectez-vous'); }
  else if (!needsSetup()) { setupScreen = ''; unlock(); }
  else if ((setupScreen === 'checking') !== syncChecking()) showSetup();
};
const baseInitLock = initLock;
initLock = function () {
  if (needsSetup()) { updateLockButton(); return showSetup(); }
  return baseInitLock();
};

/* -------------------------------- Démarrage -------------------------------- */
applyTheme();
migrateExpenses();
startApp();
initLock();
setTimeout(autoBackup, 5000);
setInterval(autoBackup, 30 * 60000);
setInterval(autoDriveBackup, 2 * 60000); // rapide : ne fait rien si la copie du jour existe déjà
