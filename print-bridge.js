// Relais d'impression ReSale (Windows) : node print-bridge.js
// Permet à ReSale (dans le navigateur) de lister les imprimantes de ce PC et d'imprimer les étiquettes QR
// directement dessus, sans fenêtre d'impression. N'écoute que sur cet ordinateur (127.0.0.1).
const http = require('http');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 5181;
const ALLOWED = [/^https:\/\/lyamsym19\.github\.io$/, /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/];
const PS = path.join(__dirname, 'print-bridge.ps1');

function ps(args, cb) {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS, ...args],
    { windowsHide: true, timeout: 60000, maxBuffer: 1 << 20 }, cb);
}

http.createServer((req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED.some((r) => r.test(origin))) { res.writeHead(403); return res.end(); }
  const h = { 'Content-Type': 'application/json; charset=utf-8' };
  if (origin) { h['Access-Control-Allow-Origin'] = origin; h.Vary = 'Origin'; }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...h, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' });
    return res.end();
  }
  const send = (code, obj) => { res.writeHead(code, h); res.end(JSON.stringify(obj)); };
  const url = req.url.split('?')[0];

  if (req.method === 'GET' && url === '/') return send(200, { ok: true, app: 'resale-print-bridge', version: 1 });
  if (req.method === 'GET' && url === '/printers') {
    return ps(['-List'], (err, out, se) => {
      if (err) return send(500, { error: String(se || err.message).trim() });
      try { send(200, { ok: true, printers: JSON.parse(out.trim() || '[]') }); } catch { send(500, { error: 'liste des imprimantes illisible' }); }
    });
  }
  if (req.method === 'POST' && url === '/print') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { body += c; if (body.length > 8e6) req.destroy(); });
    req.on('end', () => {
      let j;
      try { j = JSON.parse(body); } catch { return send(400, { error: 'requête illisible' }); }
      const { printer, w, h: hh, copies = 1, png, raw } = j || {};
      if (!printer || !(w >= 10 && w <= 300) || !(hh >= 10 && hh <= 300) || typeof (raw || png) !== 'string') return send(400, { error: 'paramètres invalides' });
      // raw : commandes TSPL / ESC/POS déjà prêtes (envoi direct) ; png : image imprimée par le pilote Windows
      const file = path.join(os.tmpdir(), `resale-label-${Date.now()}-${Math.random().toString(36).slice(2)}.${raw ? 'prn' : 'png'}`);
      fs.writeFileSync(file, Buffer.from(String(raw || png).replace(/^data:[^,]*,/, ''), 'base64'));
      const args = raw ? ['-Raw', file, '-Printer', String(printer)]
        : ['-Print', '-Png', file, '-Printer', String(printer), '-W', String(+w), '-H', String(+hh), '-Copies', String(Math.min(5, Math.max(1, copies | 0)))];
      ps(args, (err, out, se) => {
        fs.unlink(file, () => {});
        if (err) { console.error(`Échec sur « ${printer} » :`, String(se || err.message).trim()); return send(500, { error: String(se || err.message).trim().split('\n')[0] }); }
        console.log(`${new Date().toLocaleTimeString()}  étiquette ${w}×${hh} mm → ${printer}`);
        send(200, { ok: true });
      });
    });
    return;
  }
  send(404, { error: 'inconnu' });
}).on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Le relais tourne déjà (port ${PORT}).` : e.message);
  process.exit(1);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Relais d'impression ReSale prêt (http://127.0.0.1:${PORT}).`);
  console.log('Laissez cette fenêtre ouverte (vous pouvez la réduire). Ctrl+C pour arrêter.');
});
