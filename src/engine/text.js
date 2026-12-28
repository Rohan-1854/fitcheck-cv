// Text utilities shared by the resume and job-description analyzers.

export function cleanText(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const reCache = new Map();

/**
 * Regex that finds `term` as a whole token. Handles terms with symbols
 * (C++, C#, .NET, Node.js, CI/CD) and lets whitespace/hyphens vary
 * ("machine-learning" == "machine learning"). A leading "=" makes the term
 * case-sensitive (used for ambiguous words such as "Go", "R", "Excel").
 */
export function termRegex(rawTerm) {
  if (reCache.has(rawTerm)) return reCache.get(rawTerm);
  const cs = rawTerm.startsWith('=');
  const term = cs ? rawTerm.slice(1) : rawTerm;
  let body = term.split(/[\s-]+/).map(escapeRe).join('[\\s-]+');
  // Allow simple plurals for normal words ("API" -> "APIs", "dashboard" -> "dashboards").
  if (!cs && /[a-z]$/i.test(term) && term.length > 2) body += '(?:e?s)?';
  // Very short case-sensitive terms (C, R, Go) must not be part of "C-suite", "R&D", "Go-to-market".
  const tail = cs && term.length <= 2 ? "(?![-&'])" : '';
  const re = new RegExp(`(?<![A-Za-z0-9+#])${body}(?![A-Za-z0-9+#])${tail}`, cs ? 'g' : 'gi');
  reCache.set(rawTerm, re);
  return re;
}

export function countTerm(text, rawTerm) {
  const re = termRegex(rawTerm);
  re.lastIndex = 0;
  let n = 0;
  while (re.exec(text)) n++;
  return n;
}

/** Mentions of a skill under any of its names, counting "REST APIs" once even though it contains "REST". */
export function countForms(text, forms) {
  let rest = text, n = 0;
  for (const f of [...forms].sort((a, b) => b.length - a.length)) {
    if (!hasTerm(rest, f)) continue;
    rest = rest.replace(termRegex(f), () => { n++; return ' | '; });
  }
  return n;
}

export function hasTerm(text, rawTerm) {
  const re = termRegex(rawTerm);
  re.lastIndex = 0;
  return re.test(text);
}

export const words = (s) => (String(s).match(/[A-Za-z][A-Za-z0-9+#.'/-]*/g) || []);

export const wordCount = (s) => words(s).length;

export const STOPWORDS = new Set(`a about above after again against all also am an and any are as at be because been
before being below between both but by can could did do does doing down during each few for from further had has have
having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not
now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs
them themselves then there these they this those through to too under until up very was we were what when where which
while who whom why will with would you your yours yourself yourselves etc via per within across including include
includes using use used able well new strong excellent good great plus must may might shall need needs needed`.split(/\s+/));

// Words that show up in nearly every job ad and should never count as "keywords".
export const JOB_AD_NOISE = new Set(`experience experiences year years work working team teams role roles job jobs company
companies candidate candidates position positions opportunity opportunities responsibilities responsibility requirements
requirement qualifications qualification skills skill ability abilities knowledge understanding environment business
across help helping ensure ensuring including related relevant preferred required degree bachelor bachelors master
masters equivalent field minimum least ideal ideally looking join joining us our we you your will benefits salary
pay paid time full part day days week weeks month months based location remote hybrid office employer employees
employee equal applicants applicant apply status regard race color religion gender sex national origin disability
veteran mission culture world best support supporting strong excellent great high highly level levels per various
multiple other others new including within plus bonus nice have has more what who how why want wants make makes
making build building get gets getting like etc e.g i.e`.split(/\s+/));
