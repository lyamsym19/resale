'use strict';
/* =====================================================================
   ReSale — export vers Excel (.xlsx), sans bibliothèque
   - exportXlsx(nomFichier, feuilles) : écrit un vrai classeur Excel
     (nombres, dates, en-têtes en gras, totaux, largeurs de colonnes).
   - Bouton « Excel » sur toutes les pages qui affichent un tableau :
     exporte le tableau tel qu'il est affiché (filtres compris).
   ===================================================================== */

/* ---------------------------- Écriture ZIP ----------------------------- */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) { // files : [{ name, data: Uint8Array }] — sans compression (« store »)
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------------------------- Classeur Excel --------------------------- */
// sheets : [{ name, cols: [{ h, t: 's'|'n'|'d', w }], rows: [[...]], foot?: [...] }]
// t : 's' texte, 'n' nombre (2 décimales), 'd' date (AAAA-MM-JJ)
const xmlEsc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const excelDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null; };
function sheetXml(sh) {
  const cols = sh.cols, rowsXml = [];
  const cell = (ref, v, t, bold) => {
    if (v === '' || v == null) return bold ? `<c r="${ref}" s="1"/>` : '';
    if (t === 'n' && typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${bold ? 4 : 2}"><v>${Math.round(v * 100) / 100}</v></c>`;
    if (t === 'd') { const x = excelDate(v); if (x != null) return `<c r="${ref}" s="3"><v>${x}</v></c>`; }
    return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  };
  rowsXml.push(`<row r="1">${cols.map((c, i) => cell(`${colName(i)}1`, c.h, 's', true)).join('')}</row>`);
  sh.rows.forEach((r, ri) => rowsXml.push(`<row r="${ri + 2}">${cols.map((c, i) => cell(`${colName(i)}${ri + 2}`, r[i], c.t)).join('')}</row>`));
  if (sh.foot) { const n = sh.rows.length + 2; rowsXml.push(`<row r="${n}">${cols.map((c, i) => cell(`${colName(i)}${n}`, sh.foot[i], c.t, true)).join('')}</row>`); }
  const widths = cols.map((c, i) => c.w || Math.min(60, Math.max(8, String(c.h).length + 2, ...sh.rows.slice(0, 300).map((r) => (c.t === 'n' ? 14 : c.t === 'd' ? 11 : String(r[i] ?? '').length + 2)))));
  const last = `${colName(Math.max(0, cols.length - 1))}${Math.max(1, sh.rows.length + 1)}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"${sh.rtl ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml.join('')}</sheetData>${sh.rows.length ? `<autoFilter ref="A1:${last}"/>` : ''}</worksheet>`;
}
function exportXlsx(filename, sheets) {
  sheets = sheets.filter((s) => s && s.cols?.length);
  if (!sheets.length) return toast('Rien à exporter', 'warn');
  const used = new Set();
  sheets.forEach((s) => { let n = String(s.name || 'Feuille').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Feuille', base = n, k = 2; while (used.has(n.toLowerCase())) n = `${base.slice(0, 27)} (${k++})`; used.add(n.toLowerCase()); s.name = n; });
  const enc = new TextEncoder(), f = (name, s) => ({ name, data: enc.encode(s) });
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files = [
    f('[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    f('_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    f('xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${sheets.some((s) => s.rows.length) ? `<definedNames>${sheets.map((s, i) => (s.rows.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlEsc(s.name).replace(/'/g, "''")}'!$A$1:$${colName(s.cols.length - 1)}$${s.rows.length + 1}</definedName>` : '')).join('')}</definedNames>` : ''}</workbook>`),
    f('xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    f('xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F1EE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
    ...sheets.map((s, i) => f(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s))),
  ];
  const name = `${String(filename).replace(/[\\/:*?"<>|]+/g, '-').trim() || 'export'}.xlsx`;
  downloadFile(new File([zipStore(files)], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  toast(`Fichier Excel téléchargé : ${name}`);
}

/* ------------------- Export du tableau affiché à l'écran ------------------- */
// Lit les tableaux de la page (filtres compris) et les convertit : montants → nombres, dates → dates.
function textNum(s) {
  let t = String(s).replace(/[\s  ]/g, '').replace(/DA|DZD|€|\$|%/gi, '');
  if (!/^[-−+]?[\d.,]+$/.test(t)) return null;
  t = t.replace('−', '-');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}
const textDate = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s).trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
function cellText(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('button, svg, input, select, .td-actions').forEach((x) => x.remove());
  return c.textContent.replace(/\s+/g, ' ').trim();
}
function tableToSheet(tbl, name) {
  const heads = [...tbl.querySelectorAll('thead th')];
  const body = [...tbl.querySelectorAll('tbody tr')].map((tr) => [...tr.children]);
  const foot = [...tbl.querySelectorAll('tfoot tr')].map((tr) => [...tr.children])[0];
  // Colonnes gardées : celles qui ont un titre ou du texte (pas les boutons d'action)
  const keep = heads.map((th, i) => th.textContent.trim() || body.some((r) => r[i] && !r[i].classList.contains('td-actions') && cellText(r[i]))).map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  const cols = keep.map((i) => {
    const vals = body.map((r) => (r[i] ? cellText(r[i]) : '')).filter(Boolean);
    // Nombre : colonne marquée numérique, ou montants « … DA » (pas les téléphones)
    const isNum = heads[i].classList.contains('num') || (vals.length && vals.every((v) => /DA$/.test(v) && textNum(v) != null));
    const isDate = !isNum && vals.length && vals.every((v) => textDate(v));
    return { i, h: heads[i].textContent.trim() || 'Détail', t: isNum ? 'n' : isDate ? 'd' : 's' };
  });
  const conv = (c, txt) => (c.t === 'n' ? textNum(txt) ?? txt : c.t === 'd' ? textDate(txt) || txt : txt);
  const rows = body.map((r) => cols.map((c) => conv(c, r[c.i] ? cellText(r[c.i]) : '')));
  const footRow = foot ? cols.map((c) => { const el = foot[c.i]; const txt = el ? cellText(el) : ''; return c.t === 'n' ? textNum(txt) ?? txt : txt; }) : null;
  return { name, cols, rows, foot: footRow };
}
function exportPage() {
  const tbls = [...document.querySelectorAll('#view table.tbl')];
  if (!tbls.length) return toast('Aucun tableau à exporter sur cette page', 'warn');
  const title = ($('#pageTitle')?.textContent || 'export').trim();
  const sheets = tbls.map((t, k) => {
    const h = t.closest('.card, .section')?.querySelector('h3')?.textContent.trim();
    return tableToSheet(t, h || (tbls.length > 1 ? `${title} ${k + 1}` : title));
  });
  exportXlsx(`${title} ${today()}`, sheets);
}

// Bouton « Excel » ajouté aux pages qui affichent (ou peuvent afficher) un tableau
const exportBaseRender = render;
function addExportButton() {
  const top = $('#topActions');
  if (!top || top.querySelector('[data-action="exportPage"]')) return;
  if (current?.noPageExport || !(current?.list || $('#view table.tbl'))) return;
  top.insertAdjacentHTML('afterbegin', `<button class="btn" data-action="exportPage" title="Exporter ce tableau vers Excel">${icon('download')}<span class="lbl">Excel</span></button>`);
}
render = function () { exportBaseRender(); addExportButton(); };
addExportButton(); // la première page a pu s'afficher avant le chargement de ce fichier
ACTIONS.exportPage = () => exportPage();
