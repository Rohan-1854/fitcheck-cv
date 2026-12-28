// Browser-side extraction of resume text + layout signals. Nothing is uploaded anywhere.
import { layoutPdfText } from './engine/pdfLayout.js';
import { docxHtmlToText, inspectDocx } from './engine/docxText.js';

// The PDF and Word readers are large, so each loads only when a file needs it.
async function loadPdf() {
  const [pdfjsLib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
}
export const MAX_MB = 10;

export async function extractFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Unsupported file size: over ${MAX_MB} MB. Most job sites also refuse files this large.`);
  const buf = await file.arrayBuffer();

  if (ext === 'pdf') {
    const pdfjsLib = await loadPdf();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages = [];
    let hasImages = false;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      pages.push({ items: content.items, width: page.getViewport({ scale: 1 }).width });
      const ops = await page.getOperatorList();
      if (ops.fnArray.some((f) => f === pdfjsLib.OPS.paintImageXObject || f === pdfjsLib.OPS.paintInlineImageXObject)) hasImages = true;
    }
    const lay = layoutPdfText(pages);
    return { text: lay.text, meta: { fileType: 'pdf', pages: doc.numPages, multiColumn: lay.multiColumn, textItems: lay.textItems, hasImages } };
  }

  if (ext === 'docx') {
    const [{ default: mammoth }, { default: JSZip }] = await Promise.all([import('mammoth/mammoth.browser.js'), import('jszip')]);
    const extra = await inspectDocx(await JSZip.loadAsync(buf));
    const { value: html } = await mammoth.convertToHtml({ arrayBuffer: buf });
    return { text: docxHtmlToText(html), meta: { fileType: 'docx', ...extra, hasTables: /<table/i.test(html), hasImages: /<img/i.test(html) } };
  }

  if (ext === 'txt' || ext === 'md') return { text: new TextDecoder().decode(buf), meta: { fileType: 'txt' } };

  throw new Error(`Unsupported file type ".${ext}". Use PDF, DOCX or TXT. (Legacy .doc files often fail in ATS too: save as .docx.)`);
}
