// ATS scoring engine.
//
// Hard-skill match uses the credibility-weighted formula:
//   score = Î£ (r_i Â· w_i Â· c_i) / Î£ (w_i Â· c_max) Ã— 100
//   r_i  match level        exact 1.0 Â· synonym 0.75 Â· related skill 0.5 Â· missing 0
//   w_i  importance (JD)    must-have 3 Â· preferred 2 Â· nice-to-have 1
//   c_i  credibility        quantified bullet 1.0 Â· bullet 0.8 Â· tech-stack line 0.7 Â· certification 0.7
//                           summary 0.6 Â· skills list / coursework 0.5 Â· outdated role 0.3
//
// The overall score blends that with the other checks common ATS tools run
// (title, requirements, searchability, content quality, parse-safe formatting).
import { analyzeResume } from './resume.js';
import { analyzeJD, weightLabel, degreeLevel } from './jd.js';
import { countForms, hasTerm, termRegex } from './text.js';
import { knockouts, searchView, extractedProfile, recruiterNotes } from './insights.js';
import { SKILLS, getSkill, SOFT_SKILLS, ACTION_VERBS, WEAK_PHRASES, CLICHES } from './skills.js';

export const MATCH = { exact: 1, synonym: 0.75, related: 0.5, missing: 0 };
export const CRED = { quantified: 1, bullet: 0.8, stack: 0.7, certification: 0.7, summary: 0.6, listed: 0.5, outdated: 0.3 };
export const C_MAX = 1;
export const OUTDATED_YEARS = 6;

export const CATEGORY_WEIGHTS = {
  hardSkills: 35, keywords: 5, softSkills: 5, jobTitle: 10, requirements: 10,
  searchability: 15, content: 15, formatting: 5,
};

const CRED_LABEL = {
  quantified: 'Quantified achievement', bullet: 'Used in a role/project bullet', stack: "Listed in a role's tech stack",
  certification: 'Certification', summary: 'Summary only', listed: 'Skills list only', outdated: 'Only in an old role (6+ yrs)',
};

function credibilityOf(line, resume, now) {
  const sec = line.section;
  if (['experience', 'projects', 'other'].includes(sec)) {
    const entry = line.entryId >= 0 ? resume.entries[line.entryId] : null;
    if (entry?.end && !entry.end.current && now.getFullYear() - entry.end.y > OUTDATED_YEARS) return 'outdated';
    if (line.isStackLine) return 'stack';
    if (line.metric) return 'quantified';
    return 'bullet';
  }
  if (sec === 'certifications') return 'certification';
  if (sec === 'summary') return 'summary';
  return 'listed';
}

function findOccurrences(resume, forms, now) {
  const occ = [];
  for (const line of resume.lines) {
    if (line.isHeading) continue;
    for (const f of forms) {
      if (hasTerm(line.text, f)) { occ.push({ line, form: f, cred: credibilityOf(line, resume, now) }); break; }
    }
  }
  return occ;
}

const best = (occ) => occ.reduce((a, o) => (!a || CRED[o.cred] > CRED[a.cred] ? o : a), null);

function scoreSkills(jd, resume, now, exclude) {
  const rows = jd.skills.filter((s) => !exclude.has(s.name)).map((js) => {
    const skill = js.skill;
    const occ = findOccurrences(resume, skill.forms, now);
    let match = 'missing', via = null, evidence = null;
    if (occ.length) {
      match = occ.some((o) => js.formsUsed.includes(o.form)) ? 'exact' : 'synonym';
      evidence = best(occ);
      via = match === 'synonym' ? evidence.form.replace(/^=/, '') : null;
    } else {
      for (const rel of skill.related) {
        const rs = getSkill(rel);
        const rocc = findOccurrences(resume, rs.forms, now);
        if (rocc.length) {
          const b = best(rocc);
          if (!evidence || CRED[b.cred] > CRED[evidence.cred]) { evidence = b; via = rel; match = 'related'; }
        }
      }
    }
    const r = MATCH[match];
    const c = evidence ? CRED[evidence.cred] : 0;
    return {
      name: js.name, category: js.category, w: js.weight, importance: weightLabel(js.weight), jdCount: js.count,
      jdWording: js.formsUsed[0].replace(/^=/, ''),
      match, r, via, cred: evidence?.cred ?? null, credLabel: evidence ? CRED_LABEL[evidence.cred] : 'â€”', c,
      evidence: evidence?.line.text ?? null, occurrences: occ.length,
      resumeCount: countForms(resume.text, skill.forms),
      points: r * js.weight * c, maxPoints: js.weight * C_MAX,
    };
  });
  const num = rows.reduce((s, x) => s + x.points, 0);
  const den = rows.reduce((s, x) => s + x.maxPoints, 0);
  const matchedRaw = rows.filter((x) => x.match === 'exact' || x.match === 'synonym').length;
  return {
    rows, numerator: num, denominator: den,
    score: den ? num / den : null,
    rawMatch: rows.length ? matchedRaw / rows.length : null,
    // what the score would be if every matched skill had perfect evidence (isolates the credibility penalty)
    matchOnly: den ? rows.reduce((s, x) => s + x.r * x.w, 0) / den : null,
  };
}

const check = (id, label, score, weight, detail, fix = null) => ({
  id, label, score: Math.max(0, Math.min(1, score)), weight, detail, fix,
  status: score >= 0.85 ? 'pass' : score >= 0.5 ? 'warn' : 'fail',
});

const aggregate = (checks) => {
  const w = checks.reduce((s, c) => s + c.weight, 0);
  return w ? checks.reduce((s, c) => s + c.score * c.weight, 0) / w : null;
};

// ---------- categories ----------
const SENIORITY = /\b(senior|sr|junior|jr|lead|principal|staff|head of|chief|intern|trainee|entry[- ]level|mid[- ]level|ii|iii|iv)\b\.?/gi;

function titleCheck(jd, resume) {
  const title = jd.title;
  if (!title) return [];
  const clean = title.replace(/\(.*?\)/g, ' ').split(/\s[-|,/]\s|\s@\s|\sat\s/)[0].trim();
  const core = clean.replace(SENIORITY, ' ').replace(/\s+/g, ' ').trim();
  if (hasTerm(resume.text, clean)) return [check('title', `Job title "${clean}"`, 1, 10, 'The exact job title appears in your resume.')];
  if (core && hasTerm(resume.text, core))
    return [check('title', `Job title "${clean}"`, 0.85, 10, `The core title "${core}" appears in your resume.`,
      `Recruiters search by title. If accurate, mirror "${clean}" in your summary or headline.`)];
  const toks = core.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
  const hit = toks.filter((t) => hasTerm(resume.text, t)).length;
  const ratio = toks.length ? hit / toks.length : 0;
  return [check('title', `Job title "${clean}"`, ratio * 0.6, 10,
    ratio ? `Only ${hit} of ${toks.length} title words found; the title itself is not on your resume.` : 'The job title is not on your resume.',
    `Add the target title "${clean}" to a headline under your name or the first line of your summary (only if it reflects your experience).`)];
}

function requirementChecks(jd, resume) {
  const out = [];
  if (jd.yearsRequired) {
    const have = resume.experienceYears;
    const ratio = have / jd.yearsRequired;
    out.push(check('years', `${jd.yearsRequired}+ years of experience`, ratio, 6,
      have ? `About ${have.toFixed(1)} years of dated work experience detected.` : 'No dated work experience detected.',
      ratio >= 1 ? null : have
        ? `You show ~${have.toFixed(1)} of ${jd.yearsRequired} required years. Include every relevant internship, freelance or part-time role (with dates) under Experience, and let strong project bullets carry the gap. Year requirements are often flexible.`
        : 'Put a start and end date on every role (e.g. "Jan 2022 - Present") so the ATS can calculate your years of experience.'));
  }
  if (jd.degree) {
    const eduText = resume.lines.filter((l) => l.section === 'education').map((l) => l.text).join('\n') || resume.text;
    const have = jd.degreeHave = degreeLevel(eduText);
    const need = jd.degree.level;
    let s = have ? (have.level >= need ? 1 : have.level === need - 1 ? 0.5 : 0.2) : 0;
    if (jd.degreeFlexible && s < 1) s = Math.max(s, 0.6);
    out.push(check('degree', `${jd.degree.label} degree`, s, 4,
      have ? `Detected: ${have.label}.` : 'No degree detected in an Education section.',
      s < 1 ? `Spell out your degree in standard words (e.g. "Bachelor of Technology (B.Tech) in Computer Science").` : null));
  }
  return out;
}

function keywordChecks(jd, resume) {
  if (!jd.keywords.length) return { checks: [], rows: [] };
  const rows = jd.keywords.map((k) => ({ ...k, found: hasTerm(resume.text, k.term) }));
  const found = rows.filter((r) => r.found).length;
  const missing = rows.filter((r) => !r.found).map((r) => r.term);
  return {
    rows,
    checks: [check('keywords', 'Other repeated job-ad terms', found / rows.length, 5,
      `${found} of ${rows.length} repeated job-ad terms appear in your resume.`,
      missing.length ? `Where truthful, work in: ${missing.slice(0, 6).join(', ')}.` : null)],
  };
}

function softSkillChecks(jd, resume) {
  if (!jd.softSkills.length) return { checks: [], rows: [] };
  const bulletText = resume.bullets.map((b) => b.text).join('\n');
  const rows = jd.softSkills.map((name) => {
    const s = SOFT_SKILLS.find((x) => x.name === name);
    const inBullets = s.forms.some((f) => hasTerm(bulletText, f));
    const anywhere = inBullets || s.forms.some((f) => hasTerm(resume.text, f));
    return { name, found: anywhere, demonstrated: inBullets, score: inBullets ? 1 : anywhere ? 0.6 : 0 };
  });
  const avg = rows.reduce((a, r) => a + r.score, 0) / rows.length;
  const missing = rows.filter((r) => !r.found).map((r) => r.name);
  const listedOnly = rows.filter((r) => r.found && !r.demonstrated).map((r) => r.name);
  return {
    rows,
    checks: [check('soft', 'Soft skills from the job ad', avg, 5,
      `${rows.filter((r) => r.found).length} of ${rows.length} found; ${rows.filter((r) => r.demonstrated).length} shown in bullets.`,
      missing.length ? `Show ${missing.slice(0, 4).join(', ')} through an example in a bullet.` :
        listedOnly.length ? `Prove ${listedOnly.slice(0, 3).join(', ')} in a bullet ("Led a team of 4...") instead of only listing them.` : null)],
  };
}

function searchabilityChecks(resume, meta) {
  const c = resume.contact;
  const s = resume.sections;
  const out = [];
  const inMargin = (re) => re.test(meta?.marginText ?? '');
  const MARGIN_FIX = 'Move your contact details from the Word page header into the main body. Some ATS skip headers and footers completely.';
  out.push(check('parse', 'Text is machine-readable', resume.wordCount >= 150 ? 1 : resume.wordCount / 150, 3,
    `${resume.wordCount} words extracted.`, resume.wordCount < 150 ? 'Very little text could be read. Scanned or image-based resumes are invisible to ATS: export a text-based PDF or DOCX.' : null));
  out.push(check('email', 'Email address', c.email ? 1 : 0, 2, c.email ? c.email : inMargin(/\S+@\S+\.\w+/) ? 'Only in the page header/footer.' : 'No email found.', c.email ? null : inMargin(/\S+@\S+\.\w+/) ? MARGIN_FIX : 'Add a professional email in plain text at the top.'));
  out.push(check('phone', 'Phone number', c.phone ? 1 : 0, 2, c.phone ? c.phone : inMargin(/\d{3}[\s).-]*\d{3,}/) ? 'Only in the page header/footer.' : 'No phone number found.', c.phone ? null : inMargin(/\d{3}[\s).-]*\d{3,}/) ? MARGIN_FIX : 'Add a phone number in plain text at the top.'));
  out.push(check('linkedin', 'LinkedIn profile', c.linkedin ? 1 : 0.5, 1, c.linkedin ? 'Found.' : 'Not found.', c.linkedin ? null : 'Add your LinkedIn URL (linkedin.com/in/yourname).'));
  out.push(check('location', 'Location (city, region)', c.location ? 1 : 0.5, 1, c.location ? 'Found near the top.' : 'No city/region in the header.',
    c.location ? null : 'Add "City, State/Country" to your header: many recruiters filter candidates by location.'));
  const hasExp = !!s.experience, hasProj = !!s.projects;
  const nonStdExp = hasExp && /^internships?$/i.test(s.experience.replace(/[:\s]+$/, ''));
  out.push(check('sec-exp', 'Experience section', hasExp ? (nonStdExp ? 0.9 : 1) : hasProj ? 0.5 : 0, 3,
    hasExp ? `Heading: "${s.experience}".` : 'No standard experience heading found.',
    hasExp ? (nonStdExp ? 'Consider "Experience" or "Work Experience": the most widely recognized heading. "Internship" still parses in most systems.' : null)
      : 'Use a standard heading such as "Experience" or "Work Experience" so the ATS files your roles correctly.'));
  out.push(check('sec-edu', 'Education section', s.education ? 1 : 0, 2, s.education ? `Heading: "${s.education}".` : 'No Education heading found.', s.education ? null : 'Add an "Education" section with a standard heading.'));
  out.push(check('sec-skills', 'Skills section', s.skills ? 1 : 0.3, 2, s.skills ? `Heading: "${s.skills}".` : 'No Skills heading found.', s.skills ? null : 'Add a "Skills" section: many ATS extract skills from it into searchable fields.'));
  out.push(check('sec-summary', 'Summary / headline', s.summary ? 1 : 0.5, 1, s.summary ? 'Found.' : 'No summary section.',
    s.summary ? null : 'Add a 2â€“3 line summary that names your target title and your top 3â€“5 job-relevant skills.'));
  const roles = resume.entries.filter((e) => e.section === 'experience');
  const expLines = resume.lines.filter((l) => l.section === 'experience' && !l.isHeading);
  const datesOk = roles.length > 0 || expLines.length === 0;
  out.push(check('dates', 'Dates on roles', datesOk ? 1 : 0.2, 2,
    roles.length ? `${roles.length} dated role(s) found.` : 'No dates found for your roles.',
    datesOk ? null : 'Put a date range on every role ("Mar 2023 - Present"). ATS use them to calculate years of experience.'));
  const fmts = resume.dateFormats;
  out.push(check('date-format', 'Consistent date format', fmts.length <= 1 ? 1 : 0.6, 1,
    fmts.length ? `Formats used: ${fmts.join(', ')}.` : 'No date ranges found.',
    fmts.length > 1 ? 'Use one date format throughout (e.g. "Jan 2024 - Mar 2025").' : null));
  return out;
}

function contentChecks(resume) {
  const out = [];
  const bullets = resume.bullets;
  const n = bullets.length;
  if (n) {
    const q = bullets.filter((b) => b.metric).length;
    out.push(check('metrics', 'Quantified achievements', (q / n) / 0.5, 4, `${q} of ${n} bullets (${Math.round((q / n) * 100)}%) contain a number or metric. Benchmark: 50%+.`,
      q / n < 0.5 ? 'Add numbers: scale (users, $, records), speed (ms, % faster), quality (errors cut by X%), or volume (N features shipped).' : null));
    const firstWord = (t) => (t.match(/^[A-Za-z]+/)?.[0] ?? '').toLowerCase();
    const verbs = bullets.map((b) => firstWord(b.text));
    const strong = verbs.filter((v) => ACTION_VERBS.has(v)).length;
    const weakStarts = bullets.filter((b) => !ACTION_VERBS.has(firstWord(b.text))).slice(0, 3).map((b) => `"${b.text.slice(0, 50)}..."`);
    out.push(check('verbs', 'Bullets start with action verbs', (strong / n) / 0.8, 3, `${strong} of ${n} bullets start with a strong action verb. Benchmark: 80%+.`,
      strong / n < 0.8 ? `Start each bullet with a past-tense action verb (Built, Led, Reduced...). E.g. ${weakStarts.join(' ')}` : null));
    const counts = {};
    for (const v of verbs) if (v) counts[v] = (counts[v] || 0) + 1;
    const rep = Object.entries(counts).filter(([, k]) => k >= 3).map(([v, k]) => `${v} (${k}x)`);
    out.push(check('repeat', 'Varied verbs', rep.length ? 0.6 : 1, 1, rep.length ? `Repeated: ${rep.join(', ')}.` : 'Good variety.',
      rep.length ? 'Vary your opening verbs so bullets do not read as templated.' : null));
    const long = bullets.filter((b) => b.text.split(/\s+/).length > 35).length;
    out.push(check('bullet-length', 'Concise bullets', long ? Math.max(0.3, 1 - long / n * 2) : 1, 1,
      long ? `${long} bullet(s) over 35 words.` : 'Bullets are a scannable length.', long ? 'Keep bullets to 1â€“2 lines (15â€“30 words).' : null));
  } else {
    out.push(check('metrics', 'Achievement bullets', 0, 6, 'No bullet points detected under Experience or Projects.',
      'Describe each role with 3â€“6 bullets: action verb + what you did + measurable result.'));
  }
  // Same skill repeated far beyond normal use reads as keyword stuffing.
  const stuffed = SKILLS.map((s) => ({ name: s.name, n: countForms(resume.text, s.forms) }))
    .filter((s) => s.n >= 12 || (s.n >= 7 && s.n / resume.wordCount > 0.04)).map((s) => `${s.name} (${s.n}x)`);
  out.push(check('stuffing', 'No keyword stuffing', stuffed.length ? 0.4 : 1, 1, stuffed.length ? `Repeated too often: ${stuffed.join(', ')}.` : 'Keywords are used naturally.',
    stuffed.length ? 'Mention each skill where you used it, not over and over. Recruiters read the resume too.' : null));
  const lower = resume.text.toLowerCase();
  const weak = WEAK_PHRASES.filter((p) => lower.includes(p));
  out.push(check('weak', 'No weak/passive phrases', 1 - weak.length * 0.25, 2, weak.length ? `Found: ${weak.map((w) => `"${w}"`).join(', ')}.` : 'None found.',
    weak.length ? 'Replace "responsible for / worked on / helped with" with what you actually did and the result.' : null));
  const cl = CLICHES.filter((p) => hasTerm(resume.text, p));
  out.push(check('cliches', 'No buzzword clichÃ©s', 1 - cl.length * 0.2, 1, cl.length ? `Found: ${cl.map((w) => `"${w}"`).join(', ')}.` : 'None found.',
    cl.length ? 'Swap clichÃ©s for evidence: show the trait with an outcome.' : null));
  const pron = (resume.text.match(/\b(I|me|my|myself)\b/g) || []).length;
  out.push(check('pronouns', 'No first-person pronouns', pron === 0 ? 1 : pron <= 2 ? 0.6 : 0.2, 1, pron ? `${pron} found (I, me, my).` : 'None found.',
    pron ? 'Drop "I/my": "Built X" instead of "I built X".' : null));
  const wc = resume.wordCount;
  const lenScore = wc >= 400 && wc <= 1000 ? 1 : (wc >= 300 && wc < 400) || (wc > 1000 && wc <= 1300) ? 0.6 : 0.3;
  out.push(check('length', 'Resume length', lenScore, 2, `${wc} words. Benchmark: 400â€“1,000 (1â€“2 pages).`,
    lenScore < 1 ? (wc < 400 ? 'Add depth: more results-focused bullets for your most relevant roles/projects.' : 'Trim older or less relevant content; aim for 1â€“2 pages.') : null));
  return out;
}

const ICON_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{E000}-\u{F8FF}]/gu;

function formattingChecks(resume, meta) {
  const out = [];
  if (meta?.fileType) {
    const ok = ['pdf', 'docx', 'txt'].includes(meta.fileType);
    out.push(check('filetype', 'File type', ok ? 1 : 0.4, 2, `.${meta.fileType}`, ok ? null : 'Submit a .docx or text-based .pdf.'));
  }
  if (meta?.fileType === 'pdf' && meta.textItems === 0) {
    out.push(check('scanned', 'Text-based PDF', 0, 4, 'No text layer: this looks like a scanned image.', 'Export the resume from Word/Docs as PDF instead of scanning or printing to image.'));
  }
  if (meta?.multiColumn != null) out.push(check('columns', 'Single-column layout', meta.multiColumn ? 0.3 : 1, 3,
    meta.multiColumn ? 'Text appears side-by-side in two columns.' : 'Reads top-to-bottom in one column.',
    meta.multiColumn ? 'Many ATS (e.g. Taleo, older Workday) read left-to-right across columns and scramble content. Use a single column.' : null));
  if (meta?.textBoxChars) out.push(check('textboxes', 'No text boxes', meta.textBoxChars >= 50 ? 0.3 : 0.6, 2, `${meta.textBoxChars} characters sit inside text boxes.`, 'Move text out of text boxes into normal paragraphs: many ATS skip them.'));
  if (meta?.marginText) out.push(check('margins', 'Nothing important in header/footer', 0.6, 1, 'The page header or footer contains text.', 'Keep only page numbers in the header/footer. Some ATS ignore that area.'));
  const visible = resume.text.replace(/\s/g, '').length;
  const garbled = (resume.text.match(/\(cid:\d+\)|\uFFFD/g) || []).length;
  if (garbled) out.push(check('garbled', 'Readable characters', garbled / visible > 0.005 ? 0 : 0.6, 3, `${garbled} unreadable character(s) in the extracted text.`, 'Your font does not export real text. Re-export with a standard font (Arial, Calibri, Georgia).'));
  if (meta?.hasTables) out.push(check('tables', 'No tables', 0.4, 2, 'Tables detected.', 'Move content out of tables: they often parse out of order or get dropped.'));
  if (meta?.hasImages) out.push(check('images', 'No images/graphics', 0.6, 1, 'Images or graphics detected.', 'Remove photos, logos, skill bars and icons: ATS cannot read them.'));
  if (meta?.pages) out.push(check('pages', 'Page count', meta.pages <= 2 ? 1 : 0.5, 1, `${meta.pages} page(s).`, meta.pages > 2 ? 'Keep to 1â€“2 pages unless academic/federal.' : null));
  // Icon glyphs inside text (not at the start of a bullet line).
  const inline = resume.lines.flatMap((l) => (l.raw ?? l.text).replace(/^\s*\S\s*/, '').match(ICON_RE) || []);
  out.push(check('glyphs', 'No icon/emoji characters', inline.length ? 0.6 : 1, 1,
    inline.length ? `${inline.length} icon/emoji character(s) inside text.` : 'Clean characters.', inline.length ? 'Replace icon glyphs (phone, mail, â˜…) with plain words like "Email:".' : null));
  return out;
}

// ---------- recommendations ----------
function buildRecommendations(categories, skills) {
  const recs = [];
  if (skills) {
    for (const s of skills.rows) {
      const gap = s.maxPoints - s.points;
      if (gap <= 0.05) continue;
      if (s.match === 'missing') recs.push({ impact: gap * 1.2, area: 'Hard skills', text: `Add ${s.importance.toLowerCase()} skill "${s.jdWording}". It is not on your resume. If you have it, show it in a bullet with a result.` });
      else if (s.match === 'related') recs.push({ impact: gap, area: 'Hard skills', text: `"${s.jdWording}" is missing; you have related "${s.via}". If you know ${s.jdWording}, name it explicitly.` });
      else if (s.match === 'synonym') recs.push({ impact: gap, area: 'Hard skills', text: `Use the job ad's exact wording "${s.jdWording}" (you wrote "${s.via}"). Literal-match ATS may miss it.` });
      else if (s.c <= CRED.summary) recs.push({ impact: gap, area: 'Credibility', text: `"${s.name}" is ${s.importance.toLowerCase()} but only appears in your ${s.cred === 'summary' ? 'summary' : 'skills list'}. Add a bullet that shows where you used it, ideally with a number.` });
      else if (s.c < CRED.quantified) recs.push({ impact: gap * 0.8, area: 'Credibility', text: `Strengthen "${s.name}": add a metric to the bullet where you used it (${s.credLabel.toLowerCase()}).` });
    }
  }
  for (const cat of categories) {
    if (!cat.applicable) continue;
    for (const c of cat.checks) {
      if (c.fix && c.score < 1) recs.push({ impact: (1 - c.score) * c.weight * (cat.weight / 15), area: cat.label, text: c.fix });
    }
  }
  return recs.sort((a, b) => b.impact - a.impact).map((r) => ({ ...r, priority: r.impact >= 2 ? 'high' : r.impact >= 0.8 ? 'medium' : 'low' }));
}

export function band(score) {
  if (score >= 80) return { label: 'Strong match', tone: 'good', note: 'Likely to rank well. Fine-tune the remaining items.' };
  if (score >= 65) return { label: 'Good match', tone: 'ok', note: 'Competitive. Popular checkers suggest aiming for 75 or more, so close the top gaps.' };
  if (score >= 50) return { label: 'Needs work', tone: 'warn', note: 'Stronger matches will probably be seen first. Start with the high-priority fixes.' };
  return { label: 'Low match', tone: 'bad', note: 'Recruiter searches for this role would probably miss this resume as it is.' };
}

/**
 * @param {string} resumeText
 * @param {string} jdText  may be empty -> general resume-health mode
 * @param {{title?: string, meta?: object, now?: Date}} opts
 */
export function scoreResume(resumeText, jdText = '', opts = {}) {
  const now = opts.now ?? new Date();
  const resume = analyzeResume(resumeText, { now });
  const hasJD = jdText.trim().split(/\s+/).length >= 20;
  const jd = hasJD ? analyzeJD(jdText, { title: opts.title }) : null;

  const skills = jd && jd.skills.length ? scoreSkills(jd, resume, now, new Set(opts.exclude ?? [])) : null;
  const kw = jd ? keywordChecks(jd, resume) : { checks: [], rows: [] };
  const soft = jd ? softSkillChecks(jd, resume) : { checks: [], rows: [] };

  const categories = [
    { id: 'hardSkills', label: 'Hard skills (credibility-weighted)', checks: [], score: skills?.score ?? null },
    { id: 'keywords', label: 'Job-ad keywords', checks: kw.checks },
    { id: 'softSkills', label: 'Soft skills', checks: soft.checks },
    { id: 'jobTitle', label: 'Job title match', checks: jd ? titleCheck(jd, resume) : [] },
    { id: 'requirements', label: 'Experience & education', checks: jd ? requirementChecks(jd, resume) : [] },
    { id: 'searchability', label: 'Searchability & parsing', checks: searchabilityChecks(resume, opts.meta) },
    { id: 'content', label: 'Content quality', checks: contentChecks(resume) },
    { id: 'formatting', label: 'ATS-safe formatting', checks: formattingChecks(resume, opts.meta) },
  ].map((c) => {
    const score = c.id === 'hardSkills' ? c.score : aggregate(c.checks);
    return { ...c, weight: CATEGORY_WEIGHTS[c.id], score, applicable: score !== null };
  });

  const applicable = categories.filter((c) => c.applicable);
  const totalW = applicable.reduce((s, c) => s + c.weight, 0);
  const overall = Math.round((applicable.reduce((s, c) => s + c.score * c.weight, 0) / totalW) * 100);

  const part = (ids) => {
    const cs = applicable.filter((c) => ids.includes(c.id));
    const w = cs.reduce((s, c) => s + c.weight, 0);
    return w ? Math.round((cs.reduce((s, c) => s + c.score * c.weight, 0) / w) * 100) : null;
  };

  return {
    matchScore: part(['hardSkills', 'keywords', 'softSkills', 'jobTitle', 'requirements']),
    qualityScore: part(['searchability', 'content', 'formatting']),
    knockouts: jd ? knockouts(jd, resume, skills?.rows) : [],
    search: searchView(skills?.rows),
    profile: extractedProfile(resume),
    notes: recruiterNotes(resume, now),
    mode: hasJD ? 'match' : 'health',
    overall,
    band: band(overall),
    categories,
    skills,
    keywords: kw.rows,
    softSkills: soft.rows,
    jd: jd && { title: jd.title, yearsRequired: jd.yearsRequired, degree: jd.degree?.label ?? null, degreePreferred: jd.degreePreferred?.label ?? null, skillCount: jd.skills.length },
    resume: {
      wordCount: resume.wordCount, sections: resume.sections, contact: resume.contact,
      experienceYears: resume.experienceYears, bulletCount: resume.bullets.length, entries: resume.entries.length,
      text: resume.text, lines: resume.lines,
    },
    recommendations: buildRecommendations(categories, skills),
  };
}

export { termRegex };
