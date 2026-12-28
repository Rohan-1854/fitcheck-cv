// Rebuild reading-order text lines from pdf.js text items and detect multi-column layouts.
// Shared by the browser parser and the Node test script (no DOM / pdf.js import here).

const DATEISH = /^(?:[A-Za-z]{3,9}\.?\s*'?\d{2,4}|\d{1,2}\/\d{4}|\d{4}|present|current)(\s*[-\u2013\u2014to]+\s*(?:[A-Za-z]{3,9}\.?\s*'?\d{2,4}|\d{1,2}\/\d{4}|\d{4}|present|current))?$/i;

// Uneven columns (narrow sidebar + main text): many text blocks share one left edge well inside the page,
// while others start at the page's left margin. Tab-aligned dates and centered lines do not line up like this.
function hasSideColumn(rows, width) {
  const starts = [];
  for (const row of rows) {
    let end = null;
    for (const it of row.items) {
      if ((end === null || it.x - end > it.h * 0.5) && it.str.trim().length > 12 && !DATEISH.test(it.str.trim())) starts.push(it.x);
      end = Math.max(end ?? 0, it.x + it.w);
    }
  }
  const left = Math.min(...starts);
  const atLeft = starts.filter((x) => x - left < width * 0.06).length;
  return atLeft >= 4 && starts.some((x) => {
    if (x - left < width * 0.2) return false;
    const n = starts.filter((o) => Math.abs(o - x) < 2).length;
    return n >= 8 && n / rows.length >= 0.25;
  });
}

/**
 * @param {Array<{items: Array<{str:string, transform:number[], width:number, height:number, hasEOL?:boolean}>, width:number}>} pages
 */
export function layoutPdfText(pages) {
  const out = [];
  let rowsTotal = 0, splitRows = 0, textItems = 0, sideColumn = false;

  for (const page of pages) {
    const rows = [];
    for (const it of page.items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      textItems++;
      const x = it.transform[4], y = it.transform[5];
      const h = Math.abs(it.transform[3]) || it.height || 10;
      let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, Math.min(r.h, h) * 0.45));
      if (!row) { row = { y, h, items: [] }; rows.push(row); }
      row.items.push({ x, w: it.width || it.str.length * h * 0.5, str: it.str, h });
    }
    rows.sort((a, b) => b.y - a.y);

    for (const row of rows) row.items.sort((a, b) => a.x - b.x);
    if (hasSideColumn(rows, page.width)) sideColumn = true;

    for (const row of rows) {
      // Split a row into segments wherever there is a wide horizontal gap.
      const segments = [];
      let cur = null;
      for (const it of row.items) {
        const gap = cur ? it.x - cur.end : 0;
        if (!cur || gap > Math.max(page.width * 0.06, it.h * 3)) {
          cur = { x: it.x, end: it.x + it.w, text: it.str };
          segments.push(cur);
        } else {
          const needSpace = gap > it.h * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.str);
          cur.text += (needSpace ? ' ' : '') + it.str;
          cur.end = Math.max(cur.end, it.x + it.w);
        }
      }
      const parts = segments.map((s) => s.text.replace(/\s+/g, ' ').trim()).filter(Boolean);
      rowsTotal++;
      // Two substantial side-by-side text blocks (not "Title .... Jan 2020 - Present") suggest columns.
      if (parts.length >= 2) {
        const substantial = parts.filter((p) => p.split(/\s+/).length >= 3 && !DATEISH.test(p) && p.length > 18);
        if (substantial.length >= 2) splitRows++;
      }
      out.push(parts.join('   '));
    }
    out.push('');
  }

  return {
    text: out.join('\n'),
    textItems,
    multiColumn: sideColumn || (rowsTotal >= 10 && splitRows / rowsTotal >= 0.25),
    splitRowRatio: rowsTotal ? splitRows / rowsTotal : 0,
  };
}
