'use strict';
/* QR code (ISO 18004, mode octet, niveau de correction M) — sans bibliothèque externe.
   qrMatrix(texte) → tableau de lignes de booléens ; qrSvg(texte, taille) → <svg>.
   + fileStore : justificatifs (photos, PDF) gardés dans IndexedDB sur l'appareil. */

const QR = (() => {
  const ECC = { // codes de correction par bloc / nombre de blocs, par version (index 1..40)
    L: [[-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25], 1],
    M: [[-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
      [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49], 0],
  };
  const getBit = (x, i) => ((x >>> i) & 1) !== 0;
  const rawModules = (v) => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  };
  const dataCodewords = (v, e) => Math.floor(rawModules(v) / 8) - ECC[e][0][v] * ECC[e][1][v];
  const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = gfMul(root, 0x02); }
    return r;
  }
  function rsRemainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
    return r;
  }
  function alignPos(v, size) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    const r = [6]; for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p);
    return r;
  }

  function encode(text, ecl = 'M') {
    const bytes = [...new TextEncoder().encode(String(text))];
    let v = 1;
    for (; v <= 40; v++) if (4 + (v <= 9 ? 8 : 16) + bytes.length * 8 <= dataCodewords(v, ecl) * 8) break;
    if (v > 40) throw new Error('Texte trop long pour un QR code');
    // Flux de bits
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v <= 9 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    const cap = dataCodewords(v, ecl) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    // Blocs + correction Reed-Solomon, entrelacés
    const nb = ECC[ecl][1][v], eccLen = ECC[ecl][0][v], raw = Math.floor(rawModules(v) / 8);
    const nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1)); k += dat.length;
      const ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) all.push(b[i]); });

    // Matrice
    const size = v * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, d) => { mod[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const ap = alignPos(v, size), na = ap.length;
    for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const formatBits = (mask) => {
      const d = (ECC[ecl][2] << 3) | mask; let r = d;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setF(8, i, getBit(b, i));
      setF(8, 7, getBit(b, 6)); setF(8, 8, getBit(b, 7)); setF(7, 8, getBit(b, 8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, getBit(b, i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, getBit(b, i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, getBit(b, i));
      setF(8, size - 8, true);
    };
    formatBits(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const bit = getBit(b, i), a = size - 11 + (i % 3), c = Math.floor(i / 3); setF(a, c, bit); setF(c, a, bit); }
    }
    // Placement en zigzag
    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && bi < all.length * 8) { mod[y][x] = getBit(all[bi >>> 3], 7 - (bi & 7)); bi++; }
      }
    }
    // Masque : on garde celui qui a la plus petite pénalité
    const maskFn = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
    const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFn[m](x, y)) mod[y][x] = !mod[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      const lines = [];
      for (let i = 0; i < size; i++) { lines.push(mod[i].map((b) => (b ? 1 : 0)).join('')); lines.push(mod.map((r) => (r[i] ? 1 : 0)).join('')); }
      for (const l of lines) {
        for (const m of l.match(/0{5,}|1{5,}/g) || []) p += m.length - 2;
        for (const pat of ['00001011101', '10111010000']) { let k = l.indexOf(pat); while (k >= 0) { p += 40; k = l.indexOf(pat, k + 1); } }
      }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (mod[y][x]) dark++;
        if (x < size - 1 && y < size - 1 && mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) p += 3;
      }
      const total = size * size;
      p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return p;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) { applyMask(m); formatBits(m); const p = penalty(); if (p < bestP) { bestP = p; best = m; } applyMask(m); }
    applyMask(best); formatBits(best);
    return mod;
  }
  return { encode };
})();

const qrMatrix = (text) => QR.encode(text, 'M');
function qrSvg(text, px = 160, { color = '#000' } = {}) {
  const m = qrMatrix(text), n = m.length, q = 4, s = n + q * 2;
  let d = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + q} ${y + q}h1v1h-1z`; }));
  return `<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="${color}"/></svg>`;
}

/* ------------------- Justificatifs (IndexedDB, sur l'appareil) ------------------- */
const fileStore = (() => {
  let dbp = null;
  const open = () => (dbp ??= new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('Stockage de fichiers indisponible'));
    const r = indexedDB.open('resale-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction('files', mode), st = t.objectStore('files');
      let out; const q = fn(st); if (q) q.onsuccess = () => { out = q.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Stockage plein ?'));
    });
  };
  return {
    put: (rec) => tx('readwrite', (s) => s.put(rec)),
    get: (id) => tx('readonly', (s) => s.get(id)),
    del: (id) => tx('readwrite', (s) => s.delete(id)),
    keys: () => tx('readonly', (s) => s.getAllKeys()),
    all: () => tx('readonly', (s) => s.getAll()),
  };
})();

// Photo → JPEG réduit (1600 px max) pour économiser la place
async function compressImage(file, max = 1600, quality = 0.72) {
  if (!/^image\//.test(file.type) || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}

/* ------------------- Imprimante d'étiquettes ------------------- */
// Réglage propre à chaque appareil : type 'system' (fenêtre d'impression, format exact) ou 'bt' (thermique Bluetooth ESC/POS, impression directe)
const LabelPrinter = (() => {
  const PREF = 'resale-label-printer';
  const SIZES = { a4: null, '50x30': [50, 30], '40x30': [40, 30], '60x40': [60, 40], '62x29': [62, 29], '100x50': [100, 50], '58roll': [58, 34], '80roll': [80, 45] };
  const BT_SVCS = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '0000ffe0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000fee7-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb', '0000af30-0000-1000-8000-00805f9b34fb'];
  const DEF = { type: 'system', size: 'a4', dots: 384, copies: 1, auto: false, btId: '', btName: '', profiles: null, active: '' };
  const cfg = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch { return { ...DEF }; } };
  const setCfg = (c) => localStorage.setItem(PREF, JSON.stringify({ ...cfg(), ...c }));

  // Profils : nom + taille en mm + sortie (fenêtre d'impression, Bluetooth direct, planche A4)
  const OUTS = [['system', '— Fenêtre d\'impression du navigateur —'], ['pc', 'Imprimante de ce PC (USB / Windows) — impression directe'], ['bt', 'Imprimante thermique Bluetooth (impression directe)'], ['a4', 'Planche A4 (24 étiquettes, imprimante normale)']];
  function profiles(c = cfg()) {
    if (Array.isArray(c.profiles) && c.profiles.length) return c.profiles;
    let p; // reprise de l'ancien réglage
    if (c.type === 'bt') { const w = c.dots >= 576 ? 72 : 48; p = { name: `Ticket ${c.dots >= 576 ? 80 : 58} mm`, w, h: Math.round(w / 2), out: 'bt' }; }
    else if (SIZES[c.size]) { const [w, h] = SIZES[c.size]; p = { name: `Étiquette ${w}×${h}`, w, h, out: 'system' }; }
    else p = { name: 'Planche A4', w: 210, h: 297, out: 'a4' };
    return [{ id: 'p1', ...p }];
  }
  const profile = (c = cfg()) => { const l = profiles(c); return l.find((p) => p.id === c.active) || l[0]; };
  const size = (p = profile()) => (p.out === 'a4' ? null : [p.w, p.h]);
  const layout = (w, h) => (w > h * 1.1 ? 'row' : 'col'); // large → QR à gauche, haut ou carré → QR en haut
  const orient = (w, h) => (w > h ? 'paysage' : w < h ? 'portrait' : 'carré');
  // Taille en points pour l'imprimante thermique (8 points / mm, 203 dpi ; 576 points max = 72 mm)
  function dotsOf(p = profile()) {
    const W = Math.max(64, Math.min(576, Math.round((p.w * 8) / 8) * 8));
    return [W, Math.max(48, Math.round((p.h * W) / p.w))];
  }

  // Étiquette dessinée (imprimante thermique et aperçu) : s'adapte à la forme du ticket
  function canvas(d, W = 384, H = Math.round(W * 0.5)) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#000';
    const row = layout(W, H) === 'row', pad = Math.max(4, Math.round(Math.min(W, H) * 0.04));
    const room = row ? Math.min(H - 2 * pad, Math.round(W * 0.5)) : Math.min(W - 2 * pad, Math.round(H * 0.6));
    let m = qrMatrix(d.url), sc = Math.floor(room / m.length);
    if (sc < 3) { m = qrMatrix(d.ref || '-'); sc = Math.floor(room / m.length); }
    sc = Math.max(1, sc);
    const qs = m.length * sc, qx = row ? pad : Math.round((W - qs) / 2), qy = row ? Math.round((H - qs) / 2) : pad;
    m.forEach((r, y) => r.forEach((on, x) => { if (on) g.fillRect(qx + x * sc, qy + y * sc, sc, sc); }));
    const tx = row ? pad * 2 + qs : pad, maxW = row ? W - tx - pad : W - 2 * pad;
    const base = row ? Math.min(H, maxW * 1.4) : Math.min(W * 0.7, (H - qs - 2 * pad) / 0.62);
    const fit = (txt, font, sz, min = 9) => { let s = sz; g.font = `${font} ${s}px sans-serif`; while (s > min && g.measureText(txt).width > maxW) { s--; g.font = `${font} ${s}px sans-serif`; } let t = txt; while (t.length > 1 && g.measureText(t).width > maxW) t = `${t.slice(0, -2)}…`; return [t, s]; };
    const lines = [[d.farm, '700', 0.11], [d.ref, '800', 0.18], [d.line, '600', 0.1], [d.cat, '400', 0.085], ...(d.sup ? [[d.sup, '400', 0.085]] : [])];
    let y = row ? Math.round(H * 0.08) : qy + qs + Math.round(pad * 0.75);
    g.textBaseline = 'top'; g.textAlign = row ? 'left' : 'center';
    const x0 = row ? tx : W / 2;
    for (const [t, w, k] of lines) {
      const [tt, fs] = fit(String(t || ''), w, Math.max(9, Math.round(base * k)));
      if (y + fs > H - 2) break;
      g.fillText(tt, x0, y); y += Math.round(fs * 1.22);
    }
    return c;
  }
  // Image → commandes ESC/POS (raster GS v 0, par bandes de 24 lignes)
  function escpos(cv, feed = 3) {
    const w = cv.width, h = cv.height, bw = Math.ceil(w / 8), px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const out = [0x1b, 0x40, 0x1b, 0x61, 0x01];
    for (let y0 = 0; y0 < h; y0 += 24) {
      const bh = Math.min(24, h - y0);
      out.push(0x1d, 0x76, 0x30, 0x00, bw & 255, bw >> 8, bh & 255, bh >> 8);
      for (let y = y0; y < y0 + bh; y++) for (let bx = 0; bx < bw; bx++) {
        let b = 0;
        for (let k = 0; k < 8; k++) { const x = bx * 8 + k; if (x < w) { const i = (y * w + x) * 4; if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 140) b |= 0x80 >> k; } }
        out.push(b);
      }
    }
    out.push(0x1b, 0x64, feed);
    return new Uint8Array(out);
  }

  let bt = { dev: null, ch: null };
  async function btConnect(pick = true) {
    if (!navigator.bluetooth) throw new Error('le Bluetooth web n\'est pas disponible ici (utilisez Chrome ou Edge, sur Android ou PC)');
    let dev = bt.dev;
    if (!dev && navigator.bluetooth.getDevices) { try { dev = (await navigator.bluetooth.getDevices()).find((x) => x.id === cfg().btId) || null; } catch {} }
    if (!dev) { if (!pick) throw new Error('aucune imprimante connectée'); dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BT_SVCS }); }
    const gatt = dev.gatt.connected ? dev.gatt : await dev.gatt.connect();
    let ch = null;
    for (const s of await gatt.getPrimaryServices()) {
      for (const c of await s.getCharacteristics()) if (c.properties.writeWithoutResponse || c.properties.write) { ch = c; break; }
      if (ch) break;
    }
    if (!ch) throw new Error('imprimante non reconnue (pas de sortie d\'impression ESC/POS)');
    if (bt.dev !== dev) dev.addEventListener('gattserverdisconnected', () => { bt.ch = null; });
    bt = { dev, ch };
    setCfg({ btId: dev.id, btName: dev.name || 'Imprimante Bluetooth' });
    return dev.name || 'Imprimante Bluetooth';
  }
  async function btSend(bytes) {
    if (!bt.ch || !bt.dev?.gatt.connected) await btConnect(true);
    const c = bt.ch, nr = c.properties.writeWithoutResponse;
    for (let i = 0; i < bytes.length; i += 100) {
      const part = bytes.slice(i, i + 100);
      if (nr) { await c.writeValueWithoutResponse(part); await new Promise((r) => setTimeout(r, 10)); } else await c.writeValue(part);
    }
  }
  // Ticket avec le décalage du profil (mm, + = vers la droite / le bas) : le contenu reste entier sur l'étiquette
  function shifted(d, p, W, H) {
    const k = W / p.w, ox = Math.round((p.ox || 0) * k), oy = Math.round((p.oy || 0) * k);
    if (!ox && !oy) return canvas(d, W, H);
    const inner = canvas(d, Math.max(32, W - Math.abs(ox)), Math.max(32, H - Math.abs(oy)));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(inner, Math.max(0, ox), Math.max(0, oy));
    return c;
  }
  const btPrint = (d) => { const p = profile(); return btSend(escpos(shifted(d, p, ...dotsOf(p)))); };

  // Imprimante branchée sur le PC : passe par le relais local (print-bridge.js, lancé avec imprimante-relais.cmd)
  const BRIDGE = 'http://127.0.0.1:5181';
  async function bridge(path, body) {
    let r;
    try { r = await fetch(BRIDGE + path, { targetAddressSpace: 'loopback', ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); }
    catch {
      const blocked = (await lnaState()) === 'denied';
      const e = new Error(blocked ? 'Chrome bloque l\'accès au relais : autorisez « Accès au réseau local » pour ce site (icône à gauche de l\'adresse → Paramètres du site), puis rechargez la page'
        : 'le relais d\'impression ne répond pas : lancez « imprimante-relais.cmd » sur ce PC');
      e.code = blocked ? 'LNA' : 'NOBRIDGE'; throw e;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `erreur ${r.status}`);
    return j;
  }
  // Chrome : permission « Accès au réseau local » (site en ligne → relais sur 127.0.0.1)
  async function lnaState() {
    for (const name of ['loopback-network', 'local-network-access', 'local-network']) {
      try { return (await navigator.permissions.query({ name })).state; } catch {}
    }
    return 'unknown';
  }
  const pcPrinters = async () => (await bridge('/printers')).printers || [];
  const guessLang = (name) => (/xprinter|xp-\d|tsc|label|étiquette|etiquette|godex|munbyn|rollo|hprt|gprinter/i.test(name || '') ? 'tspl' : /pos|receipt|ticket|caisse|80mm|58mm/i.test(name || '') ? 'escpos' : 'driver');
  // Image → commandes TSPL (imprimantes d'étiquettes Xprinter, TSC…) : taille exacte, 1 = blanc
  function tspl(cv, p, copies = 1) {
    const w = cv.width, h = cv.height, bw = Math.ceil(w / 8), px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const enc = new TextEncoder();
    const head = enc.encode(`SIZE ${p.w} mm,${p.h} mm\r\nGAP ${p.gap ?? 2} mm,0 mm\r\nDIRECTION 0,0\r\nREFERENCE 0,0\r\nOFFSET 0 mm\r\nSET TEAR ON\r\nCLS\r\nBITMAP 0,0,${bw},${h},0,`);
    const data = new Uint8Array(bw * h).fill(0xff);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 140) data[y * bw + (x >> 3)] &= ~(0x80 >> (x & 7)); }
    const tail = enc.encode(`\r\nPRINT 1,${copies}\r\n`);
    const out = new Uint8Array(head.length + data.length + tail.length);
    out.set(head); out.set(data, head.length); out.set(tail, head.length + data.length);
    return out;
  }
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  async function pcPrint(d, p = profile(), copies = 1) {
    if (!p.printer) throw new Error('choisissez l\'imprimante dans le profil');
    const lang = p.lang || guessLang(p.printer);
    if (lang === 'driver') { const cv = shifted(d, p, Math.round(p.w * 8), Math.round(p.h * 8)); return bridge('/print', { printer: p.printer, w: p.w, h: p.h, copies, png: cv.toDataURL('image/png') }); }
    let bytes;
    if (lang === 'escpos') { const one = escpos(shifted(d, p, ...dotsOf(p))); bytes = new Uint8Array(one.length * copies); for (let k = 0; k < copies; k++) bytes.set(one, k * one.length); }
    else bytes = tspl(shifted(d, p, Math.round(p.w * 8), Math.round(p.h * 8)), p, copies);
    return bridge('/print', { printer: p.printer, w: p.w, h: p.h, copies, raw: b64(bytes) });
  }
  const isConnected = () => !!(bt.ch && bt.dev?.gatt.connected);
  return { cfg, setCfg, OUTS, profiles, profile, size, layout, orient, dotsOf, canvas, escpos, tspl, btConnect, btPrint, isConnected, pcPrinters, pcPrint, guessLang, lnaState, shifted };
})();

// Ce qui imprime un profil : ⚡ = directement sur l'imprimante, sans fenêtre
function lpOutTxt(p) {
  if (p.out === 'pc') return `⚡ ${p.printer || '?'}`;
  if (p.out === 'bt') { const n = LabelPrinter.cfg().btName; return `⚡ Bluetooth${n ? ` : ${n}` : ''}`; }
  return p.out === 'a4' ? '📄 Planche A4' : '— Fenêtre d\'impression du navigateur —';
}
const lpSize = (p) => (p.out === 'a4' ? 'A4' : `${p.w} × ${p.h} mm`);
// À côté des boutons d'impression : le profil utilisé (liste) + ⚙ pour gérer les profils
function printerPick(action) {
  const c = LabelPrinter.cfg(), cur = LabelPrinter.profile(c).id;
  return `<span class="lp-pick"><select class="lp-pick-sel" title="Taille du papier de l'étiquette QR">${LabelPrinter.profiles(c).map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${['pc', 'bt'].includes(p.out) ? '⚡' : '🖨'} ${esc(p.name)} · ${lpSize(p)}</option>`).join('')}</select><button type="button" class="btn" data-action="${action}" title="Profils d'imprimante">${icon('settings')}</button></span>`;
}
document.addEventListener('change', (e) => {
  if (!e.target.matches?.('.lp-pick-sel')) return;
  LabelPrinter.setCfg({ active: e.target.value }); toast(`Imprimante : ${LabelPrinter.profile().name}`);
});

// Carte « Imprimantes d'étiquettes » des Paramètres
function printersCard() {
  const c = LabelPrinter.cfg(), l = LabelPrinter.profiles(c), act = LabelPrinter.profile(c).id;
  const rows = l.map((p) => `<div class="lp-item${p.id === act ? ' on' : ''}">
      ${p.id === act ? `<span class="badge ok">Utilisé</span>` : `<button type="button" class="btn sm" data-action="printerUse" data-id="${esc(p.id)}">Utiliser</button>`}
      <div class="lp-name"><b>${esc(p.name)}</b><small>${esc(lpOutTxt(p))}</small></div>
      <span class="lp-dim">${lpSize(p)}</span>
      <button type="button" class="icon-btn" data-action="farmPrinter" data-id="${esc(p.id)}" title="Modifier / tester">${icon('edit')}</button></div>`).join('');
  if (l.some((p) => p.out === 'pc')) setTimeout(async () => {
    const el = document.getElementById('lpRelay'); if (!el) return;
    try { const n = (await LabelPrinter.pcPrinters()).length; el.innerHTML = `<span class="badge ok">Relais actif</span> ${n} imprimante(s) Windows trouvée(s)`; }
    catch (err) {
      el.innerHTML = err.code === 'LNA' ? `<span class="badge bad">Bloqué par Chrome</span> ${lnaHelp()}`
        : '<span class="badge bad">Relais arrêté</span> lancez <b>imprimante-relais.cmd</b> sur ce PC pour imprimer sur les imprimantes USB / Windows';
    }
  }, 0);
  return `<div class="card" id="printersCard">
    <h3>${icon('qr')} Imprimantes d'étiquettes</h3>
    <p class="muted small">Imprimantes des étiquettes QR des dépenses, réglées sur cet appareil. L'imprimante « utilisée » sert à tous les boutons d'impression d'étiquette.</p>
    <div class="lp-list">${rows}</div>
    ${l.some((p) => p.out === 'pc') ? '<p class="small" id="lpRelay" style="margin-top:10px">Vérification du relais d\'impression…</p>' : ''}
    <div class="actions-row" style="margin-top:12px">
      <button type="button" class="btn primary" data-action="farmPrinter" data-new="1">${icon('plus')} Ajouter une imprimante</button>
      <button type="button" class="btn" data-action="farmPrinter">${icon('settings')} Gérer et tester</button>
    </div></div>`;
}
ACTIONS.printerUse = (d) => { LabelPrinter.setCfg({ active: d.id }); toast(`Imprimante utilisée : ${LabelPrinter.profile().name}`); render(); };

// Aide : autoriser l'accès au réseau local (relais d'impression sur ce PC)
function lnaHelp() {
  const url = `chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}`;
  return `Chrome empêche ce site de joindre le relais d'impression de ce PC. Pour l'autoriser :
    <ol class="lp-steps"><li>cliquez sur l'icône à gauche de l'adresse (ou ⋮ → Informations sur l'application si ReSale est installé) → <b>Paramètres du site</b> ;</li>
    <li>à la ligne <b>Accès au réseau local</b> (ou « Appareils du réseau local »), choisissez <b>Autoriser</b> ;</li>
    <li>rechargez la page.</li></ol>
    <span class="hint">Ou collez cette adresse dans un nouvel onglet : <code class="lp-code">${esc(url)}</code></span>`;
}
