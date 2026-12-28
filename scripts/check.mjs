#!/usr/bin/env node
// CLI: node scripts/check.mjs <resume.pdf|docx|txt> [job-description.txt] [--title "Job Title"] [--json] [--text]
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { scoreResume } from '../src/engine/scorer.js';
import { layoutPdfText } from '../src/engine/pdfLayout.js';
import { docxHtmlToText, inspectDocx } from '../src/engine/docxText.js';

const args = process.argv.slice(2);
const flag = (f) => { const i = args.indexOf(f); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const title = flag('--title');
const json = args.includes('--json'); const showText = args.includes('--text');
const [resumePath, jdPath] = args.filter((a) => !a.startsWith('--'));
if (!resumePath) { console.error('Usage: node scripts/check.mjs <resume.pdf|docx|txt> [jd.txt] [--title "..."] [--json] [--text]'); process.exit(1); }

async function extract(path) {
  const ext = extname(path).slice(1).toLowerCase();
  const buf = await readFile(path);
  if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, verbosity: 0 }).promise;
    const pages = [];
    let hasImages = false;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      pages.push({ items: content.items, width: page.getViewport({ scale: 1 }).width });
      const ops = await page.getOperatorList();
      if (ops.fnArray.some((f) => f === pdfjs.OPS.paintImageXObject || f === pdfjs.OPS.paintInlineImageXObject)) hasImages = true;
    }
    const lay = layoutPdfText(pages);
    return { text: lay.text, meta: { fileType: 'pdf', pages: doc.numPages, multiColumn: lay.multiColumn, textItems: lay.textItems, hasImages } };
  }
  if (ext === 'docx') {
    const mammoth = (await import('mammoth')).default;
    const { value: html } = await mammoth.convertToHtml({ buffer: buf });
    const JSZip = (await import('jszip')).default;
    const extra = await inspectDocx(await JSZip.loadAsync(buf));
    return { text: docxHtmlToText(html), meta: { fileType: 'docx', ...extra, hasTables: /<table/i.test(html), hasImages: /<img/i.test(html) } };
  }
  return { text: buf.toString('utf8'), meta: { fileType: ext || 'txt' } };
}

const { text, meta } = await extract(resumePath).catch(() => { console.error(`Could not read ${resumePath}. It may be damaged or password-protected.`); process.exit(1); });
const jd = jdPath ? await readFile(jdPath, 'utf8') : '';
const r = scoreResume(text, jd, { title, meta });

if (showText) { console.log(r.resume.text); process.exit(0); }
if (json) { const { resume, ...rest } = r; console.log(JSON.stringify({ ...rest, resume: { ...resume, text: undefined, lines: undefined } }, null, 2)); process.exit(0); }

const pct = (x) => (x == null ? '  n/a' : `${Math.round(x * 100)}%`.padStart(5));
console.log(`\nATS SCORE: ${r.overall}/100  (${r.band.label}): ${r.band.note}`);
console.log(`Job match ${r.matchScore ?? 'n/a'} | Resume quality ${r.qualityScore}`);
console.log(`Mode: ${r.mode === 'match' ? `job match${r.jd?.title ? ` vs "${r.jd.title}"` : ''}` : 'general resume health (no job description given)'}\n`);
for (const c of r.categories) console.log(`  ${pct(c.score)}  ${c.label.padEnd(36)} weight ${c.applicable ? c.weight : '-'}`);
if (r.skills) {
  console.log(`\nHard skills: credibility-weighted ${pct(r.skills.score)} | match-only ${pct(r.skills.matchOnly)} | raw keyword overlap ${pct(r.skills.rawMatch)}`);
  console.log(`  Σ(r·w·c) = ${r.skills.numerator.toFixed(2)} / Σ(w·cmax) = ${r.skills.denominator.toFixed(2)}`);
  for (const s of r.skills.rows) console.log(`  ${s.name.padEnd(28)} ${s.importance.padEnd(12)} ${s.match.padEnd(8)} r=${s.r} w=${s.w} c=${s.c}  ${s.credLabel}${s.via ? ` (via ${s.via})` : ''}`);
}
if (r.knockouts?.length) {
  console.log('\nPossible knockout requirements:');
  for (const k of r.knockouts) console.log(`  [${k.status.toUpperCase().padEnd(7)}] ${k.label}: ${k.detail}`);
}
for (const n of r.notes) console.log(`  Note: ${n}`);
console.log('\nChecks:');
for (const c of r.categories) for (const k of c.checks) console.log(`  [${k.status.toUpperCase().padEnd(4)}] ${c.label} › ${k.label}: ${k.detail}`);
console.log('\nTop recommendations:');
r.recommendations.slice(0, 12).forEach((x, i) => console.log(`  ${i + 1}. [${x.priority}] ${x.text}`));
console.log();
