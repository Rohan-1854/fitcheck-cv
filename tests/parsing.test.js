import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degreeLevel } from '../src/engine/jd.js';
import { docxHtmlToText } from '../src/engine/docxText.js';
import { layoutPdfText } from '../src/engine/pdfLayout.js';
import { analyzeResume } from '../src/engine/resume.js';

test('degree abbreviations are recognised without matching lookalikes', () => {
  for (const s of ['B.S. in Computer Science', 'B.A. English', 'B.E. Mechanical', 'BS Computer Science', 'BCA', 'B.Com']) assert.equal(degreeLevel(s)?.level, 3, s);
  for (const s of ['M.S. in CS', 'MS Computer Science', 'MCA']) assert.equal(degreeLevel(s)?.level, 4, s);
  for (const s of ['MS Office', 'MS SQL Server', 'Boston, MA', 'Be a team player', '120 ms response']) assert.equal(degreeLevel(s), null, s);
});

test('DOCX list items stay bullets, including short and nested ones', () => {
  const text = docxHtmlToText('<p>EXPERIENCE</p><p>Developer\tJan 2022 - May 2023</p><ul><li>Wrote R&amp;D tools<ul><li>Fixed bugs</li></ul></li><li><p>Shipped <strong>v2</strong></p></li></ul>');
  const r = analyzeResume(text, { now: new Date('2026-12-18') });
  assert.deepEqual(r.bullets.map((b) => b.text), ['Wrote R&D tools', 'Fixed bugs', 'Shipped v2']);
});

const page = (rows) => ({ width: 600, items: rows.flatMap(([y, ...cells]) => cells.map(([x, str]) => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 5, height: 10 }))) });

test('uneven sidebar layouts count as columns; tab-aligned dates do not', () => {
  const sidebar = Array.from({ length: 24 }, (_, i) => [700 - i * 14, ...(i < 6 ? [[50, 'Sidebar skill text']] : []), [250, 'Main column text that wraps here']]);
  assert.equal(layoutPdfText([page(sidebar)]).multiColumn, true);
  const single = Array.from({ length: 24 }, (_, i) => [700 - i * 14, [50, 'Software Engineer, Some Company'], ...(i % 2 ? [[450, 'Jan 2020 - Present']] : [])]);
  assert.equal(layoutPdfText([page(single)]).multiColumn, false);
});
