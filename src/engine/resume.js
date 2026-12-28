// Turns raw resume text into a structure the scorer can reason about:
// sections, lines (with section + role/entry + dates), bullets, contact details.
import { cleanText, wordCount } from './text.js';

const SECTION_ALIASES = {
  summary: ['summary', 'professional summary', 'profile', 'professional profile', 'objective', 'career objective',
    'about', 'about me', 'executive summary', 'summary of qualifications', 'career summary', 'personal statement', 'overview'],
  experience: ['experience', 'work experience', 'professional experience', 'relevant experience', 'employment',
    'employment history', 'work history', 'career history', 'professional background', 'internship', 'internships',
    'internship experience', 'industry experience', 'experience and internships', 'work and internship experience',
    'leadership experience', 'research experience', 'teaching experience', 'freelance experience'],
  projects: ['projects', 'project', 'personal projects', 'academic projects', 'key projects', 'selected projects',
    'side projects', 'technical projects', 'relevant projects', 'project experience', 'open source', 'portfolio'],
  education: ['education', 'academic background', 'education and training', 'academics', 'academic qualifications',
    'educational background', 'academic details', 'education details', 'qualifications'],
  skills: ['skills', 'technical skills', 'core competencies', 'competencies', 'key skills', 'areas of expertise',
    'expertise', 'technologies', 'tools', 'skills and tools', 'technical proficiencies', 'skills and abilities',
    'skills summary', 'tech stack', 'technical expertise', 'core skills', 'skill set', 'skillset', 'tools and technologies',
    'professional skills', 'hard skills', 'soft skills', 'languages and tools'],
  certifications: ['certifications', 'certification', 'certificates', 'certificate', 'licenses', 'licenses and certifications',
    'certifications and licenses', 'training', 'courses and certifications', 'professional development',
    'certifications and training'],
  coursework: ['relevant coursework', 'coursework', 'courses'],
  awards: ['awards', 'honors', 'achievements', 'achievement', 'awards and honors', 'honors and awards', 'accomplishments',
    'awards and achievements', 'key achievements'],
  other: ['publications', 'volunteer', 'volunteering', 'volunteer experience', 'languages', 'interests', 'hobbies',
    'activities', 'extracurricular activities', 'extracurriculars', 'leadership', 'leadership and activities',
    'references', 'affiliations', 'memberships', 'additional information', 'positions of responsibility'],
};

const normHeading = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const HEADING_LOOKUP = new Map();
for (const [sec, list] of Object.entries(SECTION_ALIASES)) for (const h of list) HEADING_LOOKUP.set(normHeading(h), sec);

const BULLET_RE = /^\s*([\u2022\u25CF\u25AA\u25A0\u25E6\u2023\u2043\u2219\u00B7\u27A2\u2794\u279C\u2713\u2714\u2756\u25BA\u25B8\u2605\u2606\u2192\uF0B7\uF0A7\uF076\uF0D8\uF0FC\uE000-\uF8FF*>o]|-(?=\s))\s*/;
// "Tech Stack: ...", "Tools: ..." -- label lines listing technologies, not achievements.
export const STACK_LINE_RE = /^(tech(nical)?\s*stack|technologies(\s+used)?|tech|tools(\s+used)?|stack|environment|skills\s+used|built\s+with|languages|frameworks)\s*[:\-|]/i;

export function detectHeading(line) {
  const raw = line.replace(BULLET_RE, '').trim().replace(/[:\-|]+$/, '').trim();
  if (!raw || raw.length > 48 || /\d/.test(raw)) return null;
  const n = normHeading(raw);
  if (!n || n.split(' ').length > 5) return null;
  if (HEADING_LOOKUP.has(n)) return HEADING_LOOKUP.get(n);
  const singular = n.replace(/s$/, '');
  if (HEADING_LOOKUP.has(singular)) return HEADING_LOOKUP.get(singular);
  // Looser: an ALL-CAPS short line containing a known heading phrase ("EXPERIENCE & PROJECTS").
  if (raw === raw.toUpperCase() && /[A-Z]/.test(raw) && n.split(' ').length <= 4) {
    for (const [h, sec] of HEADING_LOOKUP) if (h.length > 4 && n.includes(h)) return sec;
  }
  return null;
}

// ---------- dates ----------
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const SEASON = '(?:spring|summer|fall|autumn|winter)';
const DATE = `(?:${MON}\\s*'?\\d{4}|${MON}\\s*'\\d{2}|${SEASON}\\s+\\d{4}|\\d{1,2}\\s*[/.-]\\s*\\d{4}|(?:19|20)\\d{2})`;
const END = `(?:${DATE}|present|current|now|today|ongoing|till date|to date)`;
export const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|to|until|through|~)\\s*(${END})`, 'gi');
const SINGLE_DATE_RE = new RegExp(`\\b(${MON}\\s*'?\\d{4}|\\d{1,2}\\s*/\\s*\\d{4}|(?:19|20)\\d{2})\\b`, 'gi');

function parseDate(s, now) {
  s = s.toLowerCase().trim();
  if (/present|current|now|today|ongoing|date/.test(s)) return { y: now.getFullYear(), m: now.getMonth() + 1, current: true };
  let m = s.match(/^([a-z]+)\.?\s*'?(\d{2,4})$/);
  if (m) {
    let y = +m[2]; if (y < 100) y += 2000;
    const season = { spring: 3, summer: 6, fall: 9, autumn: 9, winter: 12 }[m[1]];
    return { y, m: season ?? MONTHS[m[1].slice(0, 3)] ?? 1 };
  }
  m = s.match(/^(\d{1,2})\s*[/.-]\s*(\d{4})$/);
  if (m) return { y: +m[2], m: Math.min(12, Math.max(1, +m[1])) };
  m = s.match(/(\d{4})/);
  if (m) return { y: +m[1], m: 6, yearOnly: true };
  return null;
}

export function findDateRanges(line, now = new Date()) {
  const out = [];
  RANGE_RE.lastIndex = 0;
  let m;
  while ((m = RANGE_RE.exec(line))) {
    const start = parseDate(m[1], now), end = parseDate(m[2], now);
    if (start && end && start.y >= 1960 && end.y <= now.getFullYear() + 6) out.push({ start, end, text: m[0] });
  }
  return out;
}

function dateFormatOf(text) {
  if (/^[a-z]{3}\.?\s/i.test(text) && !/^[a-z]{4,}/i.test(text.split(/\s/)[0].replace('.', ''))) return 'Mon YYYY';
  if (/^[a-z]+\s/i.test(text)) return 'Month YYYY';
  if (/^\d{1,2}\s*[/.-]/.test(text)) return 'MM/YYYY';
  return 'YYYY';
}

// ---------- metrics ----------
// A "metric" is a number that measures something: 35%, $2M, 3x, 10k users, 129 tests, 16+ tools.
// Version numbers / algorithm names (SHA-256, Python 3, Next.js 14) and dates are not metrics.
export function hasMetric(line) {
  const s = line.replace(RANGE_RE, ' ').replace(SINGLE_DATE_RE, ' ');
  if (/\d+(\.\d+)?\s*%|[$\u20AC\u00A3\u20B9]\s?\d|\d+(\.\d+)?\s*(k|m|mm|bn)\b(?!\w)|\b\d+(\.\d+)?x\b|\b\d+\s*\+|\b(one|two|three|four|five|six|seven|eight|nine|ten|twice|doubled|tripled|halved)\b\s+(times|fold|percent)/i.test(s)) return true;
  const re = /(?<![A-Za-z][-.]?|\d[.,]?|v)(\d[\d,]*(?:\.\d+)?)\s+(?:of\s+)?([A-Za-z][a-z-]+)/g;
  let m;
  while ((m = re.exec(s))) {
    const word = m[2].toLowerCase();
    if (['am', 'pm', 'hrs', 'and', 'or', 'to', 'in', 'on', 'the', 'b'].includes(word)) continue;
    return true;
  }
  return false;
}

// ---------- contact ----------
function contactInfo(text, headerText) {
  const head = headerText || text.split('\n').slice(0, 4).join('\n');
  const email = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0] ?? null;
  const phone = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,5})[\s.-]?\d{3,5}[\s.-]?\d{3,5}/)?.[0] ?? null;
  const linkedin = /linkedin\.com\/in\/|linkedin/i.test(text);
  const portfolio = /github\.com|gitlab\.com|behance\.net|dribbble\.com|portfolio|https?:\/\/(?!.*linkedin)/i.test(text);
  const location =
    /\b[A-Z][a-zA-Z.]+(?:\s[A-Z][a-zA-Z.]+)*,\s*(?:[A-Z]{2}\b|[A-Z][a-z]+)/.test(head.replace(/\S+@\S+/g, '')) ||
    /\b(remote|open to relocation|willing to relocate)\b/i.test(head);
  const name = text.split('\n').map((l) => l.trim()).find((l) => l && !/@|http|\d{3}/.test(l)) ?? null;
  return { email, phone, linkedin, portfolio, location, name };
}

/** Main entry: analyze plain resume text. */
export function analyzeResume(rawText, { now = new Date() } = {}) {
  const text = cleanText(rawText);
  const rawLines = [];
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const prev = rawLines[rawLines.length - 1];
    // Re-join a wrapped bullet: previous line is a bullet and this one continues it ("across 73 locations...").
    if (prev && BULLET_RE.test(prev) && !BULLET_RE.test(l) && /^[a-z0-9(]/.test(l) && !detectHeading(l) && !/[.!?]$/.test(prev)) {
      rawLines[rawLines.length - 1] = `${prev} ${l}`;
    } else rawLines.push(l);
  }

  const lines = [];
  const sectionsFound = new Map(); // section -> heading text
  const headingOrder = [];
  let section = 'header';
  let entryId = -1;
  const entries = []; // dated entries (roles, projects, degrees)

  for (const raw of rawLines) {
    const heading = detectHeading(raw);
    if (heading) {
      section = heading;
      if (!sectionsFound.has(heading)) sectionsFound.set(heading, raw);
      headingOrder.push({ section: heading, text: raw });
      entryId = -1;
      lines.push({ text: raw, section, isHeading: true });
      continue;
    }
    const isBullet = BULLET_RE.test(raw);
    const content = raw.replace(BULLET_RE, '').trim();
    const ranges = findDateRanges(content, now);
    let singleDate = null;
    if (!ranges.length && ['experience', 'projects', 'education', 'certifications', 'awards'].includes(section)) {
      SINGLE_DATE_RE.lastIndex = 0;
      const sm = [...content.matchAll(SINGLE_DATE_RE)].pop();
      // A trailing date on a short line (e.g. "Ledger - AI Agent | GITHUB   Dec 2026") starts an entry.
      if (sm && content.length - (sm.index + sm[0].length) < 4 && wordCount(content) <= 16) singleDate = parseDate(sm[1], now);
    }
    if ((ranges.length || singleDate) && !isBullet) {
      const r = ranges[0];
      entries.push({
        id: entries.length, section, title: content,
        start: r ? r.start : singleDate, end: r ? r.end : singleDate,
        dateText: r ? r.text : null, format: r ? dateFormatOf(r.text) : null,
      });
      entryId = entries.length - 1;
    }
    lines.push({
      text: content, raw, section, isBullet, entryId,
      isStackLine: STACK_LINE_RE.test(content),
      metric: hasMetric(content),
    });
  }

  // Lines that appear before the first dated entry of a section inherit that entry (title above date).
  for (let i = lines.length - 1, next = -1, sec = null; i >= 0; i--) {
    const l = lines[i];
    if (l.isHeading) { next = -1; sec = null; continue; }
    if (l.section !== sec) { sec = l.section; next = -1; }
    if (l.entryId >= 0) next = l.entryId;
    else if (next >= 0) l.entryId = next;
  }

  const bullets = lines.filter((l) =>
    !l.isHeading && !l.isStackLine && ['experience', 'projects', 'other'].includes(l.section) &&
    (l.isBullet || wordCount(l.text) >= 8) && !(l.entryId >= 0 && entries[l.entryId].title === l.text));

  // Years of professional experience: merge month ranges of experience entries.
  const months = new Set();
  for (const e of entries) {
    if (e.section !== 'experience' || !e.start || !e.end) continue;
    let y = e.start.y, m = e.start.m;
    const endIdx = e.end.y * 12 + e.end.m;
    for (let k = 0; k < 600 && y * 12 + m <= endIdx; k++) { months.add(y * 12 + m); m++; if (m > 12) { m = 1; y++; } }
  }

  return {
    text,
    lines,
    entries,
    bullets,
    sections: Object.fromEntries(sectionsFound),
    headingOrder,
    contact: contactInfo(text, lines.filter((l) => l.section === 'header').slice(0, 8).map((l) => l.text).join('\n')),
    wordCount: wordCount(text),
    experienceYears: months.size / 12,
    // Only roles are compared: "2017 - 2021" under Education next to "Jun 2023" under Experience is normal.
    dateFormats: [...new Set(entries.filter((e) => e.section === 'experience').map((e) => e.format).filter(Boolean))],
  };
}
