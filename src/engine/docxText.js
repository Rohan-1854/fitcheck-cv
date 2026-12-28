const EMPTY = /^\s*$/;
const xmlText = (xml) => xml.replace(/<\/w:p>|<w:br[^>]*>|<w:tab[^>]*>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Layout signals mammoth does not report. `zip` is a loaded JSZip archive. */
export async function inspectDocx(zip) {
  const read = (n) => zip.file(n).async('string');
  const names = Object.keys(zip.files);
  const margins = await Promise.all(names.filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n)).map(read));
  const body = zip.file('word/document.xml') ? await read('word/document.xml') : '';
  // Word stores each text box twice (modern + fallback); drop the fallback copy.
  const boxes = body.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').match(/<w:txbxContent>[\s\S]*?<\/w:txbxContent>/g) || [];
  return {
    marginText: margins.map(xmlText).filter((t) => !EMPTY.test(t)).join('\n'),
    textBoxChars: boxes.map(xmlText).join('').length,
    multiColumn: /<w:cols\b[^>]*w:num="[2-9]"/.test(body),
  };
}

// Turns mammoth's HTML into plain text, keeping list bullets as "- " lines.
// (mammoth.extractRawText drops them, because Word stores bullets as formatting, not characters.)
// Shared by the browser parser and the CLI (no DOM).
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };

export function docxHtmlToText(html) {
  return html
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>|<\/?(?:p|li|ul|ol|h[1-6]|table|tr|td|th)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENTITIES[e])
    .replace(/\n- \s*\n+(?=[^\n])/g, '\n- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
