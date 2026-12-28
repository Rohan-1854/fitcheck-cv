import '@fontsource-variable/funnel-display';
import '@fontsource-variable/funnel-sans';
import './styles.css';
import { scoreResume, MATCH, CRED } from './engine/scorer.js';
import { extractFile } from './fileParser.js';
import { SAMPLE_RESUME, SAMPLE_JD } from './samples.js';
import { startFilm } from './film.js';
import { playScan } from './scan.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

startFilm();

const state = { file: null, extracted: null, editMeta: null, exclude: new Set(), jdText: '', scanned: '', reading: null };

// ---------- score history: scores only, never resume or job text ----------
const HISTORY_KEY = 'ats-history';
const loadHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; } };
function saveHistory(entry) {
  const all = loadHistory();
  const last = all[0];
  if (last && last.job === entry.job && last.score === entry.score && last.name === entry.name) return;
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...all].slice(0, 20))); } catch { /* storage blocked: skip history */ }
}

// ---------- input ----------
const drop = $('#drop'), fileInput = $('#file');
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) state.reading = setFile(e.dataTransfer.files[0]); });
fileInput.addEventListener('change', () => { const f = fileInput.files[0]; if (f) state.reading = setFile(f).finally(() => { fileInput.value = ''; }); });

async function setFile(file) {
  state.file = file;
  state.extracted = null;
  state.editMeta = null;
  $('#status').textContent = '';
  $('#file-name').textContent = 'Reading…';
  drop.classList.add('has-file', 'reading');
  try {
    state.extracted = await extractFile(file);
    $('#file-name').innerHTML = `<strong>${esc(file.name)}</strong> · ${state.extracted.meta.pages ? `${state.extracted.meta.pages} page(s) · ` : ''}ready`;
    $('#resume-text').value = '';
  } catch (err) {
    state.file = null;
    drop.classList.remove('has-file');
    console.warn(err);
    $('#file-name').textContent = /^Unsupported file/.test(err.message) ? err.message
      : 'Could not read that file. It may be damaged or password-protected.';
  } finally {
    drop.classList.remove('reading');
  }
}

$('#sample').addEventListener('click', () => {
  state.file = null; state.extracted = null; state.editMeta = null;
  drop.classList.remove('has-file');
  $('#file-name').textContent = 'TXT also works';
  $('#resume-text').value = SAMPLE_RESUME;
  $('.paste').open = true;
  $('#jd').value = SAMPLE_JD;
  $('#title').value = '';
  analyze();
});

$('#analyze').addEventListener('click', async () => {
  if (drop.classList.contains('reading')) { $('#status').textContent = 'Reading your file…'; await state.reading; }
  analyze();
});
$('#resume-text').addEventListener('input', () => { if (!$('#resume-text').value.trim()) state.editMeta = null; });

function analyze({ scroll = true } = {}) {
  const pasted = $('#resume-text').value.trim();
  const source = pasted ? { text: pasted, meta: state.editMeta } : state.extracted;
  if (source && !source.text.trim()) { $('#status').textContent = 'No text could be read from this file. It may be empty or a scanned image, which an ATS cannot read either. Export a text-based PDF or DOCX.'; return; }
  if (!source) { $('#status').textContent = 'Add a resume first: upload a file or paste text.'; return; }
  $('#status').textContent = '';
  const jdText = $('#jd').value;
  if (jdText !== state.jdText) { state.exclude.clear(); state.jdText = jdText; }
  const result = scoreResume(source.text, jdText, { title: $('#title').value, meta: source.meta, exclude: [...state.exclude] });
  const job = result.mode === 'match' ? result.jd.title || 'Untitled job' : 'General check';
  const name = pasted ? 'Pasted text' : state.file.name;
  const previous = loadHistory().find((h) => h.job === job);
  if (!state.exclude.size) saveHistory({ job, name, score: result.overall, at: Date.now() });
  render(result, previous, { source, name });
  const results = $('#results');
  results.classList.remove('play');
  if (!scroll) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { results.scrollIntoView(); return; }
  const reveal = () => { results.classList.add('play'); countUp($('#results .g-num'), result.overall); };
  if (state.scanned === name + (pasted ? '' : source.text.length)) {
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    reveal();
    return;
  }
  // First look at this resume: scan it on screen, with the results waiting behind.
  state.scanned = name + (pasted ? '' : source.text.length);
  const found = (result.skills?.rows ?? []).filter((x) => x.match !== 'missing').map((x) => x.via || x.name);
  const done = playScan(result.resume.lines, [...new Set(found)]);
  setTimeout(() => results.scrollIntoView({ behavior: 'instant', block: 'start' }), 240);
  done.then(() => { results.scrollIntoView({ behavior: 'instant', block: 'start' }); reveal(); });
}

function countUp(el, to) {
  const start = performance.now() + 350;
  const step = (now) => {
    if (!el.isConnected) return;
    const p = Math.min(1, Math.max(0, (now - start) / 1300));
    el.textContent = Math.round(to * (1 - (1 - p) ** 4));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- results ----------
function gauge(score, tone) {
  const r = 52, c = 2 * Math.PI * r;
  return `<svg class="gauge tone-${tone}" viewBox="0 0 120 120" role="img" aria-label="Score ${score} out of 100">
    <circle cx="60" cy="60" r="${r}" class="g-track"/>
    <circle cx="60" cy="60" r="${r}" class="g-fill" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - score / 100)}" style="--c:${c}"/>
    <text x="60" y="74" class="g-num">${score}</text><text x="60" y="91" class="g-sub">/ 100</text></svg>`;
}

const toneOf = (x) => (x == null ? 'na' : x >= 0.8 ? 'good' : x >= 0.65 ? 'ok' : x >= 0.5 ? 'warn' : 'bad');

function render(r, previous, { source, name }) {
  const diff = previous ? r.overall - previous.score : 0;
  const el = $('#results');
  el.hidden = false;
  const s = r.skills;
  el.innerHTML = `
  <div class="card hero">
    <div class="hero-gauge">${gauge(r.overall, r.band.tone)}</div>
    <div class="hero-text">
      <div class="band tone-${r.band.tone}">${esc(r.band.label)}</div>
      <p>${esc(r.band.note)}</p>
      ${diff ? `<p class="small"><strong class="tone-text-${diff > 0 ? 'good' : 'bad'}">${diff > 0 ? '+' : ''}${diff} points</strong> since your last check for this job (${previous.score}).</p>` : ''}
      <p class="muted small">${r.mode === 'match'
        ? `Matched against <strong>${esc(r.jd.title || 'the job description')}</strong> · ${r.jd.skillCount} hard skills detected${r.jd.yearsRequired ? ` · ${r.jd.yearsRequired}+ yrs` : ''}${r.jd.degree ? ` · ${esc(r.jd.degree)}` : ''}`
        : 'General resume-health score. Paste a job description for a match score.'}</p>
      <div class="stats">
        ${r.matchScore != null ? `<div class="stat"><div class="stat-num">${r.matchScore}</div><div class="stat-label">Job match: skills, title, experience, keywords</div></div>` : ''}
        <div class="stat"><div class="stat-num">${r.qualityScore}</div><div class="stat-label">Resume quality: parsing, content, format</div></div>
        ${r.search ? `<div class="stat"><div class="stat-num">${r.search.literal}<span class="muted">/${r.search.total}</span></div><div class="stat-label">Skills found by an exact-wording search</div></div>` : ''}
      </div>
      <div class="hero-actions no-print">
        <button class="btn ghost" id="edit">Edit text and re-check</button>
        <button class="btn ghost" id="print">Print or save PDF</button>
      </div>
    </div>
  </div>
  ${renderKnockouts(r)}

  <div class="card">
    <h2>Score breakdown</h2>
    <div class="cats">${r.categories.map((c) => `
      <div class="cat ${c.applicable ? '' : 'na'}">
        <div class="cat-label">${esc(c.label)}</div>
        <div class="bar"><div class="bar-fill tone-${toneOf(c.score)}" style="width:${c.applicable ? Math.round(c.score * 100) : 0}%"></div></div>
        <div class="cat-pct">${c.applicable ? pct(c.score) : 'n/a'}</div>
        <div class="cat-w muted small">${c.applicable ? `${c.weight} pts` : ''}</div>
      </div>`).join('')}
    </div>
  </div>

  <div class="card">
    <div class="tabs" role="tablist">
      ${[['recs', `Fixes (${r.recommendations.length})`], ...(s ? [['skills', 'Skills match']] : []), ['profile', 'What an ATS extracts'], ['checks', 'All checks'], ['text', 'Text view'], ['history', 'History']]
        .map(([id, label], i) => `<button role="tab" aria-selected="${i === 0}" class="tab ${i === 0 ? 'active' : ''}" data-tab="${id}">${label}</button>`).join('')}
    </div>
    <div class="tab-panel" data-panel="recs">${renderRecs(r)}</div>
    ${s ? `<div class="tab-panel" data-panel="skills" hidden>${renderSkills(r)}</div>` : ''}
    <div class="tab-panel" data-panel="profile" hidden>${renderProfile(r)}</div>
    <div class="tab-panel" data-panel="checks" hidden>${renderChecks(r)}</div>
    <div class="tab-panel" data-panel="text" hidden>${renderText(r)}</div>
    <div class="tab-panel no-print" data-panel="history" hidden>${renderHistory()}</div>
  </div>`;

  el.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    el.querySelectorAll('.tab').forEach((x) => { x.classList.toggle('active', x === t); x.setAttribute('aria-selected', x === t); });
    el.querySelectorAll('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== t.dataset.tab; });
  }));
  el.querySelectorAll('[data-ignore]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.ignore;
    if (state.exclude.has(k)) state.exclude.delete(k); else state.exclude.add(k);
    analyze({ scroll: false });
    el.querySelector('[data-tab="skills"]')?.click();
  }));
  $('#print').addEventListener('click', () => window.print());
  $('#edit').addEventListener('click', () => {
    if (!$('#resume-text').value.trim()) {
      // Keep the file's layout findings: editing the text does not fix columns or text boxes.
      state.editMeta = source.meta;
      $('#resume-text').value = r.resume.lines.map((l) => (l.isBullet ? `- ${l.text}` : l.text)).join('\n');
    }
    $('.paste').open = true;
    $('#status').textContent = `Editing the text of ${name}. Change it, then press Analyze. Copy your final wording back into your own file.`;
    $('#resume-text').focus();
  });
  $('#clear-history')?.addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    el.querySelector('[data-panel="history"]').innerHTML = renderHistory();
  });
}

const KO = { met: ['✓', 'pass', 'Met'], below: ['!', 'fail', 'Below'], missing: ['✗', 'fail', 'Not found'], ask: ['?', 'warn', 'Expect a question'] };

function renderKnockouts(r) {
  if (!r.knockouts.length && !r.notes.length) return '';
  return `<div class="card">
    ${r.knockouts.length ? `<h2>Check these before you apply</h2>
    <p class="muted small">Employers often ask yes/no questions about these on the application form. A wrong answer can rule you out whatever your score is, so they are listed separately.</p>
    <ul class="checks">${r.knockouts.map((k) => `<li class="st-${KO[k.status][1]}"><span class="st-icon" aria-hidden="true">${KO[k.status][0]}</span>
      <div><strong>${esc(k.label)}</strong> · ${KO[k.status][2]} <span class="muted">${esc(k.detail)}</span></div></li>`).join('')}</ul>` : ''}
    ${r.notes.length ? `<h3>Questions a recruiter may have</h3><ul class="notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
  </div>`;
}

function renderProfile(r) {
  const p = r.profile;
  const row = (label, v) => `<tr><th scope="row">${label}</th><td>${v ? esc(v) : '<span class="tone-text-bad">Not found</span>'}</td></tr>`;
  const list = (title, items) => `<h3>${title}</h3>${items.length ? `<ul class="notes">${items.map((e) => `<li><strong>${esc(e.title || 'Title not found')}</strong> <span class="muted">${esc(e.start)}${e.end ? ` – ${esc(e.end)}` : ''}</span></li>`).join('')}</ul>` : '<p class="empty">No dated entries found.</p>'}`;
  return `<p class="muted small">An ATS turns your file into a form like this one. If something is wrong or missing here, change how it is written in your resume.</p>
    <div class="table-wrap"><table class="skills profile"><tbody>${row('Name', p.name)}${row('Email', p.email)}${row('Phone', p.phone)}${row('Location', p.location ? 'Found near the top' : '')}${row('LinkedIn', p.linkedin ? 'Found' : '')}${row('Experience', p.years ? `${p.years.toFixed(1)} years` : '')}</tbody></table></div>
    ${list('Work history', p.experience)}${list('Education', p.education)}`;
}

function renderHistory() {
  const h = loadHistory();
  if (!h.length) return '<p class="empty">No earlier checks saved in this browser.</p>';
  return `<p class="muted small">Saved only in this browser: job title, file name, score and date. Your resume and the job ad are not saved.</p>
    <div class="table-wrap"><table class="skills"><thead><tr><th>Date</th><th>Job</th><th>Resume</th><th class="num">Score</th></tr></thead>
    <tbody>${h.map((x) => `<tr><td>${new Date(x.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${esc(x.job)}</td><td>${esc(x.name)}</td><td class="num"><strong>${x.score}</strong></td></tr>`).join('')}</tbody></table></div>
    <p><button class="btn ghost" id="clear-history">Clear history</button></p>`;
}

function renderRecs(r) {
  if (!r.recommendations.length) return '<p class="empty">Nothing major to fix. Nice work.</p>';
  return `<ol class="recs">${r.recommendations.map((x) => `
    <li><span class="pill p-${x.priority}">${x.priority}</span><span class="rec-area muted small">${esc(x.area)}</span>
    <div>${esc(x.text)}</div></li>`).join('')}</ol>`;
}

const MATCH_LABEL = { exact: 'Exact', synonym: 'Synonym', related: 'Related', missing: 'Missing' };

function renderSkills(r) {
  const s = r.skills;
  const chips = (rows, ok) => rows.map((x) => `<span class="chip ${ok(x) ? 'ok' : 'miss'}">${ok(x) ? '✓' : '✗'} ${esc(x.name ?? x.term)}</span>`).join('');
  return `
  <div class="formula">
    <div><strong>Credibility-weighted match</strong> = Σ(r·w·c) / Σ(w·c<sub>max</sub>) = ${s.numerator.toFixed(2)} / ${s.denominator.toFixed(2)} = <strong>${pct(s.score)}</strong></div>
    <div class="muted small">r = match (exact ${MATCH.exact}, synonym ${MATCH.synonym}, related ${MATCH.related}) ·
      w = importance (must-have 3, preferred 2, nice-to-have 1) ·
      c = credibility (quantified bullet ${CRED.quantified}, bullet ${CRED.bullet}, tech-stack line ${CRED.stack}, certification ${CRED.certification}, summary ${CRED.summary}, skills list ${CRED.listed}, outdated ${CRED.outdated})</div>
  </div>
  ${r.search?.hidden.length ? `<div class="callout"><strong>Wording to change.</strong> Some recruiter searches only find the exact words, so they would miss: ${r.search.hidden.map((h) => `"${esc(h.ad)}" (you wrote "${esc(h.resume)}")`).join(', ')}.</div>` : ''}
  ${state.exclude.size ? `<p class="small no-print">Ignored: ${[...state.exclude].map((k) => `<button class="link" data-ignore="${esc(k)}">${esc(k)} (undo)</button>`).join(' ')}</p>` : ''}
  <div class="table-wrap"><table class="skills">
    <thead><tr><th>Skill</th><th>Importance <span class="muted">w</span></th><th>Match <span class="muted">r</span></th><th>Evidence <span class="muted">c</span></th><th class="num">Mentions: ad / you</th><th class="num">Points</th></tr></thead>
    <tbody>${s.rows.map((x) => `
      <tr class="m-${x.match}">
        <td><strong>${esc(x.name)}</strong>${x.jdWording !== x.name ? `<div class="muted small">JD says "${esc(x.jdWording)}"</div>` : ''}
          <div class="no-print"><button class="link small" data-ignore="${esc(x.name)}" aria-label="Ignore ${esc(x.name)}">Ignore</button></div></td>
        <td>${esc(x.importance)} <span class="muted">${x.w}</span></td>
        <td><span class="tag t-${x.match}">${MATCH_LABEL[x.match]}</span> <span class="muted">${x.r}</span>${x.via ? `<div class="muted small">via "${esc(x.via)}"</div>` : ''}</td>
        <td>${x.cred ? `${esc(x.credLabel)} <span class="muted">${x.c}</span>` : '<span class="muted">—</span>'}
          ${x.evidence ? `<div class="evidence small" title="${esc(x.evidence)}">“${esc(x.evidence.length > 110 ? x.evidence.slice(0, 110) + '…' : x.evidence)}”</div>` : ''}</td>
        <td class="num">${x.jdCount} / ${x.resumeCount}</td>
        <td class="num">${x.points.toFixed(2)} <span class="muted">/ ${x.maxPoints}</span></td>
      </tr>`).join('')}
    </tbody></table></div>
  ${r.softSkills.length ? `<h3>Soft skills in the job ad</h3><div class="chips">${chips(r.softSkills, (x) => x.found)}</div>` : ''}
  ${r.keywords.length ? `<h3>Other repeated job-ad terms</h3><div class="chips">${chips(r.keywords, (x) => x.found)}</div>` : ''}`;
}

const ICON = { pass: '✓', warn: '!', fail: '✗' };

function renderChecks(r) {
  return r.categories.filter((c) => c.checks.length).map((c) => `
    <div class="check-group">
      <h3>${esc(c.label)} <span class="muted small">${pct(c.score)}</span></h3>
      <ul class="checks">${c.checks.map((k) => `
        <li class="st-${k.status}"><span class="st-icon" aria-label="${k.status}">${ICON[k.status]}</span>
          <div><strong>${esc(k.label)}</strong> <span class="muted">${esc(k.detail)}</span>
          ${k.fix && k.score < 1 ? `<div class="fix small">${esc(k.fix)}</div>` : ''}</div></li>`).join('')}
      </ul>
    </div>`).join('');
}

function renderText(r) {
  const lines = r.resume.lines;
  let last = null;
  return `<p class="muted small">This is the plain text an ATS extracts from your file, tagged with the section each line was filed under.
    If something is out of order, missing or in the wrong section, an ATS will get it wrong too.</p>
    <div class="ats-text">${lines.map((l) => {
      const tag = l.section !== last ? `<span class="sec-tag s-${l.section}">${l.section}</span>` : '<span class="sec-tag blank"></span>';
      last = l.section;
      return `<div class="tl ${l.isHeading ? 'h' : ''} ${l.isBullet ? 'b' : ''}">${tag}<span>${l.isBullet ? '• ' : ''}${esc(l.text)}</span></div>`;
    }).join('')}</div>`;
}
