import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { scoreResume } from '../src/engine/scorer.js';
import { analyzeJD } from '../src/engine/jd.js';
import { inspectDocx } from '../src/engine/docxText.js';

const NOW = new Date('2026-12-18');
const RESUME = `Jane Doe
Austin, TX | jane@example.com | (512) 555-0100
EXPERIENCE
Developer, Acme   Jan 2023 - Mar 2024
- Built JS tools used by 40 people
Intern, Beta   Jan 2021 - Dec 2021
- Wrote JS tests
EDUCATION
B.S. in Computer Science   2017 - 2021
SKILLS
JS, React`;

test('optional degrees are not treated as required', () => {
  const deg = (s) => { const j = analyzeJD(`Engineer\nRequirements\n- ${s}`); return [j.degree?.level ?? null, j.degreePreferred?.level ?? null]; };
  assert.deepEqual(deg('MBA is a plus'), [null, 4]);
  assert.deepEqual(deg("Master's degree preferred"), [null, 4]);
  assert.deepEqual(deg("Bachelor's degree required, Master's preferred"), [3, 4]);
  assert.deepEqual(deg("Bachelor's or Master's degree in Computer Science"), [3, null]);
});

test('a short "X is a plus" bullet does not downgrade the skills after it', () => {
  for (const b of ['- ', '']) {
    const jd = analyzeJD(`Engineer\nRequirements\n${b}GraphQL is a plus\n${b}React\n${b}Docker`);
    assert.deepEqual(Object.fromEntries(jd.skills.map((s) => [s.name, s.weight])), { React: 3, Docker: 3, GraphQL: 1 });
  }
});

test('knockouts, exact-wording search, gaps and ignored skills', () => {
  const jd = `Frontend Developer
Requirements
- 5+ years of professional development experience building software
- JavaScript and React, plus CPA licence
- Must be authorized to work in the US. This role is on-site in Austin.
- Fluent in Spanish`;
  const r = scoreResume(RESUME, jd, { now: NOW });
  const k = Object.fromEntries(r.knockouts.map((x) => [x.label, x.status]));
  assert.equal(k['5+ years of experience'], 'below');
  assert.equal(k.CPA, 'missing');
  assert.equal(k['Right to work'], 'ask');
  assert.equal(k['Location / on-site work'], 'ask');
  assert.equal(k['Spanish language'], 'ask');
  assert.deepEqual(r.search.hidden, [{ ad: 'JavaScript', resume: 'JS' }]);
  assert.equal(r.notes.filter((n) => /12 months|role ended/.test(n)).length, 2);
  assert.equal(r.profile.experience[0].title, 'Developer, Acme');
  const without = scoreResume(RESUME, jd, { now: NOW, exclude: ['CPA'] });
  assert.ok(!without.skills.rows.some((x) => x.name === 'CPA'));
  assert.ok(without.skills.score > r.skills.score);
});

test('a skill mention counts once even when its names overlap', () => {
  const s = analyzeJD('Engineer\nResponsibilities\n- Design REST APIs with Node.js').skills.find((x) => x.name === 'REST APIs');
  assert.equal(s.count, 1);
  assert.equal(s.weight, 2);
});

test('keyword stuffing is flagged, normal use is not', () => {
  const status = (t) => scoreResume(t, '', { now: NOW }).categories.find((c) => c.id === 'content').checks.find((c) => c.id === 'stuffing').status;
  assert.equal(status(RESUME), 'pass');
  assert.equal(status(`${RESUME}\n${'React, '.repeat(15)}`), 'fail');
});

test('DOCX inspection finds header text, text boxes and columns', async () => {
  const zip = new JSZip();
  zip.file('word/header1.xml', '<w:hdr><w:p><w:t>jane@example.com</w:t></w:p></w:hdr>');
  zip.file('word/document.xml', '<w:p><mc:Choice><w:txbxContent><w:p><w:t>Skills</w:t></w:p></w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent><w:p><w:t>Skills</w:t></w:p></w:txbxContent></mc:Fallback></w:p><w:cols w:num="2"/>');
  const x = await inspectDocx(zip);
  assert.deepEqual(x, { marginText: 'jane@example.com', textBoxChars: 6, multiColumn: true });
  const r = scoreResume('Jane Doe\nEXPERIENCE\nDev   Jan 2024 - Present', '', { now: NOW, meta: { fileType: 'docx', ...x } });
  assert.match(r.categories.find((c) => c.id === 'searchability').checks.find((c) => c.id === 'email').detail, /header/);
});
