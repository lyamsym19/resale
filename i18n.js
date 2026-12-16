'use strict';
/* Langue de l'interface : français (d'origine) ou arabe.
   L'application est écrite en français ; en arabe, tout texte affiché (pages, fenêtres, messages,
   confirmations, titres, infobulles) est traduit au vol avec le dictionnaire AR_DICT (i18n-ar.js),
   et la page passe de droite à gauche. Les données saisies (noms, notes…) ne sont pas touchées,
   sauf si elles sont identiques à un texte de l'application (ex. catégories par défaut). */
const LANG = (() => { try { const l = localStorage.getItem('resale-lang'); return l === 'ar' ? 'ar' : 'fr'; } catch { return 'fr'; } })();
const UI_LOCALE = LANG === 'ar' ? 'ar-DZ-u-nu-latn' : 'fr-FR';
const LANGS = [['fr', 'Français'], ['ar', 'العربية']];
function setLang(l) { try { localStorage.setItem('resale-lang', l === 'ar' ? 'ar' : 'fr'); } catch {} location.reload(); }

const I18N = (() => {
  const id = (s) => s;
  if (LANG !== 'ar' || typeof AR_DICT !== 'object') return { on: false, tr: id };
  const root = document.documentElement;
  root.lang = 'ar'; root.dir = 'rtl';

  // Dictionnaire : textes fixes + modèles avec {1}, {2}… (valeurs variables)
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const exact = new Map(), pats = [];
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [fr, ar] of Object.entries(AR_DICT)) {
    if (!ar) continue;
    if (!/\{\d\}/.test(fr)) { exact.set(norm(fr), ar); continue; }
    const order = [];
    const src = norm(fr).split(/(\{\d\})/).map((x) => { const m = x.match(/^\{(\d)\}$/); if (m) { order.push(+m[1]); return '([\\s\\S]*?)'; } return reEsc(x); }).join('');
    const lit = norm(fr).replace(/\{\d\}/g, '').length;
    if (lit < 2) continue;
    pats.push({ re: new RegExp(`^${src}$`), order, ar, lit });
  }
  pats.sort((a, b) => b.lit - a.lit); // le modèle le plus précis d'abord

  const cache = new Map();
  const LETTERS = /[A-Za-zÀ-ÿ]{2}/;
  function core(t, depth = 0) {
    if (!t || !LETTERS.test(t)) return null;
    const e = exact.get(t); if (e !== undefined) return e;
    if (depth > 2) return null;
    if (cache.has(t)) return cache.get(t);
    let r = null;
    for (const p of pats) {
      const m = t.match(p.re); if (!m) continue;
      const vals = {}; p.order.forEach((n, i) => { const v = m[i + 1]; vals[n] = core(norm(v), depth + 1) ?? v; });
      r = p.ar.replace(/\{(\d)\}/g, (_, n) => vals[n] ?? ''); break;
    }
    if (r == null) r = pieces(t, depth);
    if (cache.size > 5000) cache.clear();
    cache.set(t, r);
    return r;
  }
  // Textes composés à l'affichage : « └ Bovins », « · Copie », « (association) », « 3 vente(s) »,
  // « 14/12/2026 · Caisse principale », « Caisse → Banque » : chaque morceau est traduit à part
  function pieces(t, depth) {
    let m = t.match(/^\(([\s\S]+)\)$/), r;
    if (m && (r = core(m[1], depth + 1)) != null) return `(${r})`;
    m = t.match(/^([^\p{L}\p{N}(]+)(\p{L}[\s\S]*)$/u);
    if (m && (r = core(m[2], depth + 1)) != null) return m[1] + r;
    m = t.match(/^([\d\s.,+−-]+) (\p{L}[\s\S]*)$/u);
    if (m && (r = core(m[2], depth + 1)) != null) return `${m[1]} ${r}`;
    const parts = t.split(/( · | → | ← | — | \/ |, )/);
    if (parts.length > 1) {
      let any = false;
      const out = parts.map((x, i) => { if (i % 2) return x === ', ' ? '، ' : x; const r = core(x.trim(), depth + 1); if (r != null) { any = true; return r; } return x; });
      return any ? out.join('') : null;
    }
    return null;
  }
  // Traduit une chaîne en gardant les espaces autour ; ligne par ligne si plusieurs lignes
  function tr(s) {
    if (typeof s !== 'string' || !s) return s;
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const whole = core(norm(m[2]));
    if (whole != null) return m[1] + whole + m[3];
    if (s.includes('\n')) return s.split('\n').map((l) => { const r = core(norm(l)); return r == null ? l : r; }).join('\n');
    return s;
  }

  // Traduction de la page, et de tout ce qui y est ajouté ensuite
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'svg']);
  const skipEl = (el) => !el || SKIP.has(el.nodeName) || el.closest?.('[data-noi18n],code,pre,textarea,svg');
  // Montants « 1 234,50 DA » : gardés de gauche à droite au milieu du texte arabe (isolats Unicode)
  const MONEY = /(?:[+−-]\s?)?\d[\d   .,]*\s?(?:DA|دج|€|\$|MAD|TND|EUR|USD|DZD)(?![\p{L}])/gu;
  const iso = (s) => (s.includes('⁦') ? s : s.replace(MONEY, (x) => `⁦${x}⁩`));
  function text(n) {
    const v = n.nodeValue; if (!/[\p{L}\d]/u.test(v) || skipEl(n.parentElement)) return;
    const t = iso(LETTERS.test(v) ? tr(v) : v); if (t !== v) n.nodeValue = t;
  }
  function attrs(el) {
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && LETTERS.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/.test(el.type) && el.value) { const t = tr(el.value); if (t !== el.value) el.value = t; }
  }
  function walk(node) {
    if (node.nodeType === 3) return text(node);
    if (node.nodeType !== 1) return;
    if (node.nodeName === 'TEXTAREA') return attrs(node);
    if (skipEl(node)) return;
    attrs(node);
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => (n.nodeType === 1 && SKIP.has(n.nodeName) && n.nodeName !== 'TEXTAREA' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) text(n); else attrs(n); }
  }
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes' && m.target.nodeType === 1) attrs(m.target);
    }
  });
  const start = () => { walk(document.documentElement); obs.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // Fenêtres du navigateur
  const _c = window.confirm.bind(window), _a = window.alert.bind(window), _p = window.prompt.bind(window);
  window.confirm = (m) => _c(tr(String(m ?? '')));
  window.alert = (m) => _a(tr(String(m ?? '')));
  window.prompt = (m, d) => _p(tr(String(m ?? '')), d);
  return { on: true, tr };
})();

