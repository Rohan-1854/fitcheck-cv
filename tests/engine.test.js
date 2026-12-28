import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreResume } from '../src/engine/scorer.js';
import { analyzeResume, hasMetric, findDateRanges, detectHeading } from '../src/engine/resume.js';
import { analyzeJD, extractYearsRequired } from '../src/engine/jd.js';
import { hasTerm } from '../src/engine/text.js';

const NOW = new Date('2026-12-18');

test('credibility-weighted formula reproduces the reference example (64.3%)', () => {
  const jd = `Data Analyst
Requirements
- Must have hands-on Python experience for analysis work at our company.
- Must have SQL experience with large reporting datasets.
Nice to have
- Docker is a plus.`;
  const resume = `Jane Doe
jane@example.com | 555-123-4567
Experience
Data Intern, Acme   Jan 2025 - Present
- Automated weekly reporting in Python, cutting prep time by 40%.
Skills
SQL, Tableau`;
  const r = scoreResume(resume, jd, { now: NOW });
  const by = Object.fromEntries(r.skills.rows.map((s) => [s.name, s]));
  assert.deepEqual([by.Python.w, by.Python.r, by.Python.c], [3, 1, 1]);
  assert.deepEqual([by.SQL.w, by.SQL.r, by.SQL.c], [3, 1, 0.5]);
  assert.deepEqual([by.Docker.w, by.Docker.r], [1, 0]);
  assert.equal(r.skills.numerator, 4.5);
  assert.equal(r.skills.denominator, 7);
  assert.equal(Math.round(r.skills.score * 1000) / 10, 64.3);
  assert.equal(Math.round(r.skills.rawMatch * 1000) / 10, 66.7);
});

test('synonyms and related skills get partial credit', () => {
  const jd = 'Requirements: must have JavaScript and PostgreSQL. ' + 'We build modern web software for customers worldwide. '.repeat(3);
  const resume = 'Experience\nDev, Co  Jan 2024 - Present\n- Built a JS dashboard on MySQL used by 300 analysts.';
  const r = scoreResume(resume, jd, { now: NOW });
  const by = Object.fromEntries(r.skills.rows.map((s) => [s.name, s]));
  assert.equal(by.JavaScript.match, 'synonym');
  assert.equal(by.PostgreSQL.match, 'related');
  assert.equal(by.PostgreSQL.via, 'MySQL');
});

test('outdated roles get low credibility', () => {
  const jd = 'Requirements: Java required. ' + 'We build enterprise software platforms for global customers. '.repeat(3);
  const resume = 'Experience\nDev, Old Co  Jan 2010 - Dec 2014\n- Built Java services for billing.';
  const r = scoreResume(resume, jd, { now: NOW });
  assert.equal(r.skills.rows[0].cred, 'outdated');
  assert.equal(r.skills.rows[0].c, 0.3);
});

test('term matching respects token boundaries and ambiguous words', () => {
  assert.ok(hasTerm('Skilled in C++ and C#', 'C++'));
  assert.ok(!hasTerm('JavaScript developer', 'Java'));
  assert.ok(hasTerm('Built ASP.NET apps', 'ASP.NET'));
  assert.ok(!hasTerm('Built ASP.NET apps', '.NET'));
  assert.ok(!hasTerm('I excel at planning', '=Excel'));
  assert.ok(!hasTerm('Reported to the C-suite', '=C'));
  assert.ok(!hasTerm('Worked in R&D', '=R'));
  assert.ok(hasTerm('machine-learning models', 'Machine Learning'));
  assert.ok(hasTerm('Designed REST APIs', 'REST API'));
});

test('metric detection ignores versions, algorithms and dates', () => {
  assert.ok(hasMetric('Cut latency by 35%'));
  assert.ok(hasMetric('Integrated 16+ OSINT tools'));
  assert.ok(hasMetric('verified by 129 automated tests'));
  assert.ok(hasMetric('Grew revenue $2M'));
  assert.ok(!hasMetric('Used SHA-256 and AES-256-GCM encryption'));
  assert.ok(!hasMetric('Grounded Llama 3.3 70B outputs'));
  assert.ok(!hasMetric('Software Engineer Jan 2020 - Present'));
});

test('dates, headings and years required', () => {
  const [r] = findDateRanges('AI Trainer | Outlier Mar 2025 - Apr 2025', NOW);
  assert.deepEqual([r.start.y, r.start.m, r.end.y, r.end.m], [2025, 3, 2025, 4]);
  assert.ok(findDateRanges('Aug 2023 - Present', NOW)[0].end.current);
  assert.equal(detectHeading('SKILLs'), 'skills');
  assert.equal(detectHeading('Internship'), 'experience');
  assert.equal(detectHeading('ACHIEVEMENT'), 'awards');
  assert.equal(detectHeading('Built 5 apps'), null);
  assert.equal(extractYearsRequired('3+ years of professional experience; 5+ years of software engineering experience'), 5);
});

test('years of experience merges overlapping roles', () => {
  const res = analyzeResume('Experience\nA  Jan 2020 - Dec 2021\n- Did things\nB  Jan 2021 - Dec 2022\n- More things', { now: NOW });
  assert.equal(res.experienceYears, 3);
});

test('JD importance weights from headings and inline cues', () => {
  const jd = analyzeJD(`Requirements
- React
Preferred qualifications
- GraphQL
Nice to have
- Docker`);
  const w = Object.fromEntries(jd.skills.map((s) => [s.name, s.weight]));
  assert.deepEqual(w, { React: 3, GraphQL: 2, Docker: 1 });
});

test('health mode works without a job description', () => {
  const r = scoreResume('Jane Doe\njane@x.com\nExperience\nDev  Jan 2024 - Present\n- Built things', '', { now: NOW });
  assert.equal(r.mode, 'health');
  assert.equal(r.skills, null);
  assert.ok(r.overall >= 0 && r.overall <= 100);
});
