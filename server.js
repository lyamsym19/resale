'use strict';
/* =====================================================================
   ReSale — serveur de synchronisation (aucune dépendance, Node >= 22.13)
   - sert l'application (fichiers statiques en liste blanche)
   - comptes utilisateurs (mot de passe scrypt, jetons de session)
   - synchronisation par enregistrement : « le plus récent gagne »
   Variables : PORT (5180), HOST (0.0.0.0), DATA_DIR (./data), ALLOW_SIGNUP (1 = inscriptions ouvertes)
   ===================================================================== */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 5180;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ALLOW_SIGNUP = process.env.ALLOW_SIGNUP === '1';
const SESSION_DAYS = 180;
const MAX_BODY = 25 * 1024 * 1024;
const COLLS = new Set(['products', 'suppliers', 'clients', 'wallets', 'purchases', 'sales', 'transactions', 'adjustments', 'expenseCats', 'users', 'employees', 'staffOps', 'farms', 'farmCats', 'farmExpenses', 'farmReports', 'zakatCats', 'zakatExpenses', 'zakatReports', 'zakatParties', 'zakatArtisans', 'zakatJobs', 'meta']);

/* ------------------------------ Base de données ------------------------------ */
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'resale.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS records (
    user_id INTEGER NOT NULL, coll TEXT NOT NULL, id TEXT NOT NULL,
    data TEXT, t INTEGER NOT NULL, rev INTEGER NOT NULL,
    PRIMARY KEY (user_id, coll, id));
  CREATE INDEX IF NOT EXISTS records_rev ON records (user_id, rev);
`);
let dbId = db.prepare('SELECT v FROM meta WHERE k = ?').get('dbId')?.v;
if (!dbId) { dbId = crypto.randomUUID(); db.prepare('INSERT INTO meta (k, v) VALUES (?, ?)').run('dbId', dbId); }

const q = {
  userCount: db.prepare('SELECT COUNT(*) AS n FROM users'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users (username, pass, created) VALUES (?, ?, ?)'),
  setRev: db.prepare('UPDATE users SET rev = ? WHERE id = ?'),
  addSession: db.prepare('INSERT INTO sessions (token, user_id, created, last_seen) VALUES (?, ?, ?, ?)'),
  session: db.prepare('SELECT * FROM sessions WHERE token = ?'),
  touchSession: db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE last_seen < ?'),
  getRec: db.prepare('SELECT t FROM records WHERE user_id = ? AND coll = ? AND id = ?'),
  putRec: db.prepare(`INSERT INTO records (user_id, coll, id, data, t, rev) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, coll, id) DO UPDATE SET data = excluded.data, t = excluded.t, rev = excluded.rev`),
  since: db.prepare('SELECT coll, id, data, t FROM records WHERE user_id = ? AND rev > ? ORDER BY rev'),
};

/* --------------------------------- Sécurité --------------------------------- */
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex'), now = Date.now();
  q.addSession.run(sha256(token), userId, now, now);
  return token;
}
// Limitation des tentatives de connexion : 10 échecs / 15 min par IP
const failures = new Map();
const blocked = (ip) => { const f = failures.get(ip); return f && f.n >= 10 && f.until > Date.now(); };
function fail(ip) {
  const f = failures.get(ip);
  if (!f || f.until < Date.now()) failures.set(ip, { n: 1, until: Date.now() + 15 * 60e3 });
  else f.n++;
}

/* ---------------------------------- HTTP ---------------------------------- */
function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Requête trop volumineuse'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('JSON invalide'), { status: 400 })); } });
    req.on('error', reject);
  });
}
function auth(req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const tok = sha256(m[1]), s = q.session.get(tok);
  if (!s || s.last_seen < Date.now() - SESSION_DAYS * 864e5) return null;
  if (Date.now() - s.last_seen > 3600e3) q.touchSession.run(Date.now(), tok);
  return { user: q.userById.get(s.user_id), tok };
}

async function api(req, res, route) {
  // CORS : permet d'héberger l'interface ailleurs (jeton Bearer, pas de cookies)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const ip = req.socket.remoteAddress || '';

  if (route === 'status' && req.method === 'GET') {
    return send(res, 200, { ok: true, signup: ALLOW_SIGNUP || q.userCount.get().n === 0 });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
  const body = await readJson(req);

  if (route === 'register') {
    if (!ALLOW_SIGNUP && q.userCount.get().n > 0) return send(res, 403, { error: 'Les inscriptions sont fermées sur ce serveur. Connectez-vous avec le compte existant.' });
    const username = String(body.username || '').trim(), password = String(body.password || '');
    if (!/^[\w.@-]{3,40}$/.test(username)) return send(res, 400, { error: "Nom d'utilisateur : 3 à 40 caractères (lettres, chiffres, . _ - @)" });
    if (password.length < 6) return send(res, 400, { error: 'Mot de passe : 6 caractères minimum' });
    if (q.userByName.get(username)) return send(res, 409, { error: "Ce nom d'utilisateur existe déjà" });
    const { lastInsertRowid } = q.addUser.run(username, hashPassword(password), Date.now());
    return send(res, 200, { token: newSession(Number(lastInsertRowid)), username });
  }

  if (route === 'login') {
    if (blocked(ip)) return send(res, 429, { error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
    const u = q.userByName.get(String(body.username || '').trim());
    if (!u || !checkPassword(String(body.password || ''), u.pass)) { fail(ip); return send(res, 401, { error: 'Identifiants incorrects' }); }
    failures.delete(ip);
    q.purgeSessions.run(Date.now() - SESSION_DAYS * 864e5);
    return send(res, 200, { token: newSession(u.id), username: u.username });
  }

  const a = auth(req);
  if (!a || !a.user) return send(res, 401, { error: 'Session invalide ou expirée' });

  if (route === 'logout') { q.delSession.run(a.tok); return send(res, 200, { ok: true }); }

  if (route === 'sync') {
    const changes = Array.isArray(body.changes) ? body.changes : [];
    const since = Number.isInteger(body.since) && body.since >= 0 ? body.since : 0;
    const uid = a.user.id;
    let rev = a.user.rev, applied = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const c of changes) {
        if (!c || !COLLS.has(c.coll) || typeof c.id !== 'string' || !c.id || c.id.length > 100) continue;
        if (!(c.data === null || typeof c.data === 'string') || (c.data && c.data.length > 2e6) || !Number.isFinite(c.t)) continue;
        const ex = q.getRec.get(uid, c.coll, c.id);
        if (ex && ex.t >= c.t) continue; // version serveur plus récente (ou égale) : gardée
        q.putRec.run(uid, c.coll, c.id, c.data, Math.trunc(c.t), ++rev);
        applied++;
      }
      q.setRev.run(rev, uid);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return send(res, 200, { rev, dbId, applied, records: q.since.all(uid, since) });
  }
  return send(res, 404, { error: 'Introuvable' });
}

/* ------------------------------ Fichiers statiques ------------------------------ */
const STATIC = {
  '/index.html': 'text/html; charset=utf-8',
  '/styles.css': 'text/css; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/import.js': 'text/javascript; charset=utf-8',
  '/extras.js': 'text/javascript; charset=utf-8',
  '/returns.js': 'text/javascript; charset=utf-8',
  '/bulk.js': 'text/javascript; charset=utf-8',
  '/sections.js': 'text/javascript; charset=utf-8',
  '/recover.js': 'text/javascript; charset=utf-8',
  '/accounts.js': 'text/javascript; charset=utf-8',
  '/export.js': 'text/javascript; charset=utf-8',
  '/expio.js': 'text/javascript; charset=utf-8',
  '/logistique.js': 'text/javascript; charset=utf-8',
  '/outils.js': 'text/javascript; charset=utf-8',
  '/tresorerie.js': 'text/javascript; charset=utf-8',
  '/scooters.js': 'text/javascript; charset=utf-8',
  '/devis.js': 'text/javascript; charset=utf-8',
  '/resale2.js': 'text/javascript; charset=utf-8',
  '/qr.js': 'text/javascript; charset=utf-8',
  '/config.js': 'text/javascript; charset=utf-8',
  '/i18n.js': 'text/javascript; charset=utf-8',
  '/i18n-ar.js': 'text/javascript; charset=utf-8',
  '/sw.js': 'text/javascript; charset=utf-8',
  '/manifest.webmanifest': 'application/manifest+json',
  '/icon.svg': 'image/svg+xml',
};
function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  const type = STATIC[pathname];
  if (!type || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, pathname), (err, buf) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname.startsWith('/api/')) return await api(req, res, pathname.slice(5));
    serveStatic(req, res, pathname);
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erreur serveur' });
  }
});

// Par défaut « :: » = IPv6 + IPv4 (pour que « localhost » réponde même s'il pointe vers ::1),
// avec repli sur IPv4 seul si IPv6 est désactivé sur la machine.
let listenHost = process.env.HOST || '::';
server.on('error', (e) => {
  if (!process.env.HOST && listenHost === '::' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL'].includes(e.code)) {
    listenHost = '0.0.0.0'; server.listen(PORT, listenHost); return;
  }
  console.error(e.code === 'EADDRINUSE' ? `Le port ${PORT} est déjà utilisé (ReSale tourne peut-être déjà).` : e);
  process.exit(1);
});
server.listen(PORT, listenHost);
server.on('listening', () => {
  const ips = Object.values(require('node:os').networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`ReSale démarré : http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  sur le réseau local : http://${ip}:${PORT}`);
  console.log(`Données : ${path.join(DATA_DIR, 'resale.db')} · inscriptions ${ALLOW_SIGNUP ? 'ouvertes' : 'limitées au premier compte'}`);
});
