// Job-description analysis: which skills it asks for, how important each one is,
// and the experience / education / title requirements.
import { cleanText, countForms, countTerm, hasTerm, termRegex, STOPWORDS, JOB_AD_NOISE } from './text.js';
import { SKILLS, SOFT_SKILLS } from './skills.js';

// Importance weights (w_i in the formula).
export const WEIGHT = { must: 3, preferred: 2, nice: 1 };

const CTX_RULES = [
  // order matters: more specific first
  { ctx: 'nice', re: /(nice[- ]to[- ]have|bonus|a plus|plus if|good to have|extra credit|not required|optional)/i },
  { ctx: 'preferred', re: /(preferred|desired|desirable|ideal(ly)?|preference|we'?d love|it would be great)/i },
  { ctx: 'must', re: /(requirement|required|qualification|must[- ]have|must|what you('ll)? (need|bring)|who you are|what we('re| are)? looking for|you (have|bring|should have)|minimum|basic|essential|mandatory|skills (and|&) experience|about you|key skills|competencies)/i },
  { ctx: 'resp', re: /(responsibilit|what you('ll)? do|the role|duties|day[- ]to[- ]day|your impact|in this role|you will|key tasks|the job)/i },
  { ctx: 'about', re: /(about (us|the company|the team)|who we are|benefits|perks|compensation|why join|equal opportunity|\beeo\b|our values|salary)/i },
];

const BASE_WEIGHT = { must: 3, preferred: 2, nice: 1, resp: 2, neutral: 2, about: 1 };

// A bullet, or a short line naming a skill or degree ("MBA is a plus", "SQL required"), is content, not a heading.
const namesRequirement = (line) => !!lowestDegree(line) || SKILLS.some((s) => s.forms.some((f) => hasTerm(line, f)));
const isHeadingLike = (line) =>
  !/^[-*\u2022\u25CF\u25AA\u00B7]\s/.test(line) && (/:$/.test(line) || !namesRequirement(line)) &&
  line.length <= 70 && line.split(/\s+/).length <= 9 && (/:$/.test(line) || !/[.,;]/.test(line));

function lineOverride(line) {
  if (/(nice[- ]to[- ]have|is a plus|a plus\b|bonus|good to have|not required|optional)/i.test(line)) return 1;
  if (/\b(preferred|desired|ideally|familiarity)\b/i.test(line)) return 2;
  if (/\b(required|must|mandatory|essential|minimum|strong|proficien|expert|deep|solid|proven|hands-on)\b/i.test(line)) return 3;
  return null;
}

export function weightLabel(w) {
  return w >= 3 ? 'Must-have' : w >= 2 ? 'Preferred' : 'Nice-to-have';
}

// Undotted "BS"/"MS"/"BA" are ambiguous ("MS Office", "Boston, MA"), so they only count before a field of study.
const FIELD = '(?=\\s+(?:in\\s|(?:Computer|Information|Software|Electrical|Electronics|Mechanical|Civil|Data|Math|Physics|Chemi|Bio|Econ|Business|Account|Finance|English|History|Psych|Nursing|Marketing|Communication|Engineering|Statistics|Political|Sociology)))';
// Case-sensitive abbreviations, checked alongside each level's main pattern.
const DEGREE_ABBR = {
  4: new RegExp(`\\bM\\.[SAE]\\.?(?![A-Za-z])|\\b(?:MCA|M\\.?Com)\\b|\\b(?:MS|MA|ME)${FIELD}`),
  3: new RegExp(`\\bB\\.[SAE]\\.?(?![A-Za-z])|\\b(?:BCA|BBA|B\\.?Com)\\b|\\b(?:BS|BA|BE)${FIELD}`),
};

const DEGREE_LEVELS = [
  { level: 5, label: 'PhD', re: /\b(ph\.?\s?d|doctorate|doctoral)\b/i },
  { level: 4, label: "Master's", re: /\b(master'?s?|m\.\s?s\.|m\.?\s?sc|msc|mba|m\.?\s?tech|m\.?\s?eng|m\.\s?a\.|graduate degree)\b/i },
  { level: 3, label: "Bachelor's", re: /\b(bachelor'?s?|b\.\s?s\.|b\.?\s?sc|bsc|b\.\s?a\.|b\.?\s?tech|b\.\s?e\.|btech|bs\/ms|bs or|ba or|bs in|ba in|bs degree|ba degree|undergraduate degree|4[- ]year degree|college degree|university degree)\b/i },
  { level: 2, label: 'Associate', re: /\b(associate'?s? degree|associate of)\b/i },
  { level: 1, label: 'High school', re: /\b(high school|ged|secondary school|diploma)\b/i },
];

export function degreeLevel(text) {
  for (const d of DEGREE_LEVELS) if (d.re.test(text) || DEGREE_ABBR[d.level]?.test(text)) return d;
  return null;
}

/** Lowest degree a phrase accepts ("Bachelor's or Master's" -> Bachelor's). */
function lowestDegree(text) {
  return DEGREE_LEVELS.filter((d) => d.re.test(text) || DEGREE_ABBR[d.level]?.test(text)).pop() ?? null;
}

/** Split degree mentions into required and optional ("MBA is a plus", "Master's preferred"). */
function degreeRequirements(lineInfo) {
  let required = null, preferred = null;
  for (const { line, ctx, heading } of lineInfo) {
    if (heading || !lowestDegree(line)) continue;
    const mentions = DEGREE_LEVELS.filter((d) => d.re.test(line) || DEGREE_ABBR[d.level]?.test(line)).length;
    // Several degrees on one line can carry different importance: judge each clause separately.
    const parts = mentions > 1 && lineOverride(line) ? line.split(/[;,(]|\.\s/) : [line];
    for (const p of parts) {
      const d = lowestDegree(p);
      if (!d) continue;
      const w = lineOverride(p) ?? BASE_WEIGHT[ctx];
      const optional = w === 1 || ctx === 'nice' || ctx === 'preferred' || /\b(preferred|desired|ideally)\b/i.test(p);
      if (optional) preferred = !preferred || d.level > preferred.level ? d : preferred;
      else required = !required || d.level > required.level ? d : required;
    }
  }
  return { required, preferred };
}

export function extractYearsRequired(text) {
  const re = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|to)\s*\d{1,2}\s*)?\+?\s*(?:years?|yrs?)(?:'|\u2019)?\s*(?:of\s+)?(?:[\w/+#.-]+\s+){0,5}?(?:experience|exp\b)/gi;
  let max = 0, m;
  while ((m = re.exec(text))) { const n = +m[1]; if (n > 0 && n <= 20) max = Math.max(max, n); }
  return max || null;
}

function guessTitle(lines) {
  for (const l of lines.slice(0, 15)) {
    const m = l.match(/^(?:job\s*title|position|role|title)\s*[:\-]\s*(.+)$/i);
    if (m) return m[1].trim();
  }
  for (const l of lines.slice(0, 5)) {
    if (l.split(/\s+/).length <= 7 && !/[.:]$/.test(l) && !/(about|description|overview|company|we are)/i.test(l)) return l;
  }
  return null;
}

/** Find skills from the taxonomy that the JD mentions, with an importance weight. */
export function analyzeJD(rawText, { title: titleOverride } = {}) {
  const text = cleanText(rawText);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // Context per line from the nearest heading.
  let ctx = 'neutral';
  const lineInfo = lines.map((line) => {
    if (isHeadingLike(line)) {
      const rule = CTX_RULES.find((r) => r.re.test(line));
      if (rule) { ctx = rule.ctx; return { line, ctx, heading: true }; }
    }
    return { line, ctx, heading: false };
  });

  const skills = [];
  for (const skill of SKILLS) {
    let count = 0, weight = 0;
    const formsUsed = new Set();
    for (const { line, ctx: c } of lineInfo) {
      let hit = false;
      for (const f of skill.forms) {
        if (hasTerm(line, f)) { formsUsed.add(f); hit = true; }
      }
      if (hit) count += countForms(line, skill.forms);
      if (hit) weight = Math.max(weight, lineOverride(line) ?? BASE_WEIGHT[c]);
    }
    if (!count) continue;
    if (count >= 3) weight = Math.min(3, weight + 1); // repeated = important
    skills.push({ name: skill.name, category: skill.category, weight, count, formsUsed: [...formsUsed], skill });
  }
  // Drop a skill whose only JD mention is inside a longer matched skill ("React" inside "React Native").
  const filtered = skills.filter((s) => !skills.some((o) => o !== s &&
    o.formsUsed.some((of) => s.formsUsed.every((sf) => sf.length < of.length && hasTerm(of.replace(/^=/, ''), sf))) &&
    countLonger(text, s, o) === 0));

  const soft = SOFT_SKILLS.filter((s) => s.forms.some((f) => hasTerm(text, f))).map((s) => s.name);

  const degrees = degreeRequirements(lineInfo);
  const firmLines = lineInfo.filter((l) => l.ctx !== 'nice' && l.ctx !== 'preferred' && !/(a plus\b|preferred|bonus|nice[- ]to[- ]have)/i.test(l.line)).map((l) => l.line).join('\n');
  const title = (titleOverride && titleOverride.trim()) || guessTitle(lines);
  return {
    text,
    title,
    skills: filtered.sort((a, b) => b.weight - a.weight || b.count - a.count),
    softSkills: soft,
    keywords: extractKeywords(text, filtered, title),
    yearsRequired: extractYearsRequired(firmLines),
    degree: degrees.required,
    degreePreferred: degrees.preferred,
    degreeFlexible: /(or equivalent|equivalent (practical |work )?experience|or related experience)/i.test(text),
  };
}

// Occurrences of s that are NOT inside an occurrence of the longer skill o.
function countLonger(text, s, o) {
  let stripped = text;
  for (const f of o.formsUsed) stripped = stripped.replace(termRegex(f), ' ');
  return s.formsUsed.reduce((n, f) => n + countTerm(stripped, f), 0);
}

/** Repeated non-skill terms ("payments", "onboarding flow"): what a literal ATS search would also look for. */
const singular = (w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);

function extractKeywords(text, skills, title) {
  let t = text;
  for (const s of skills) for (const f of s.formsUsed) t = t.replace(termRegex(f), ' | ');
  t = t.toLowerCase();
  // Title words are scored by the job-title check, so leave them out here.
  const titleWords = new Set((title || '').toLowerCase().split(/[^a-z0-9+#]+/).map(singular));
  const toks = t.split(/[^a-z0-9+#]+/).filter(Boolean).map(singular);
  const counts = new Map();
  const ok = (w) => w.length > 2 && !STOPWORDS.has(w) && !JOB_AD_NOISE.has(w) && !/^\d+$/.test(w) && !titleWords.has(w);
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i];
    if (!ok(a)) continue;
    counts.set(a, (counts.get(a) || 0) + 1);
    const b = toks[i + 1];
    if (b && ok(b)) counts.set(`${a} ${b}`, (counts.get(`${a} ${b}`) || 0) + 1);
  }
  const phrases = [...counts].filter(([k, n]) => n >= 2 && k.includes(' '));
  const singles = [...counts].filter(([k, n]) => n >= 2 && !k.includes(' ') &&
    !phrases.some(([p, pn]) => pn >= n && p.split(' ').includes(k)));
  return [...phrases, ...singles]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 12)
    .map(([term, count]) => ({ term, count }));
}
