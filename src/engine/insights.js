// Report sections that inform the user but do not change the score:
// knockout requirements, how keyword search would see the resume, what an ATS extracts, recruiter notes.
import { hasTerm } from './text.js';

// Skills that are licences/certificates an employer can use as a yes/no filter.
export const LICENSES = new Set(['Registered Nurse', 'ACLS', 'BLS', 'PALS', 'CPR', 'CNA', 'LPN', 'CPA', 'CFA', 'PMP', 'CISSP', 'CISA',
  'CISM', 'CCNA', 'CompTIA Security+', 'CompTIA A+', 'CDL', 'OSHA', 'ServSafe', 'SHRM', 'Teaching Licence']);

const LANGS = 'English|Spanish|French|German|Mandarin|Cantonese|Japanese|Korean|Arabic|Hindi|Portuguese|Italian|Russian|Dutch|Polish|Turkish|Bengali|Tamil|Telugu|Marathi|Urdu';
const NICE = /(nice[- ]to[- ]have|a plus\b|bonus|preferred|desired|optional|not required)/i;

/**
 * Yes/no requirements employers commonly put in application forms.
 * status: met | below | missing (resume shows a problem) | ask (resumes rarely say; expect the question)
 */
export function knockouts(jd, resume, skillRows = []) {
  const out = [];
  const add = (label, status, detail) => out.push({ label, status, detail });
  if (jd.yearsRequired) {
    const have = resume.experienceYears;
    add(`${jd.yearsRequired}+ years of experience`, have >= jd.yearsRequired ? 'met' : 'below',
      have ? `Your dated roles add up to about ${have.toFixed(1)} years.` : 'No dated roles were found, so an ATS would calculate 0 years.');
  }
  if (jd.degree) {
    const have = jd.degreeHave;
    const ok = have && have.level >= jd.degree.level;
    add(`${jd.degree.label} degree`, ok ? 'met' : jd.degreeFlexible ? 'ask' : have ? 'below' : 'missing',
      `${have ? `Your resume shows: ${have.label}.` : 'No degree found on your resume.'}${!ok && jd.degreeFlexible ? ' The ad accepts equivalent experience, so be ready to explain yours.' : ''}`);
  }
  for (const s of skillRows) {
    if (!LICENSES.has(s.name) || s.w < 3) continue;
    const ok = s.match === 'exact' || s.match === 'synonym';
    add(s.name, ok ? 'met' : 'missing', ok ? 'Found on your resume.' : 'Asked for in the ad but not on your resume. Add it if you hold it.');
  }
  const lines = jd.text.split('\n').filter((l) => !NICE.test(l));
  const has = (re) => lines.find((l) => re.test(l));
  if (has(/(authori[sz]ed|eligible|eligibility|right|permit) to work|work (authori[sz]ation|permit|visa)|visa sponsorship|(not|unable to|cannot) (offer|provide)? ?sponsor/i))
    add('Right to work', 'ask', 'The form will probably ask about work permission or visa sponsorship.');
  if (has(/\b(security clearance|secret clearance|ts\/sci|active clearance)\b/i)) {
    const ok = /\b(clearance|ts\/sci)\b/i.test(resume.text);
    add('Security clearance', ok ? 'met' : 'missing', ok ? 'Mentioned on your resume.' : 'Not mentioned on your resume.');
  }
  if (has(/\b(driver'?s licen[sc]e|driving licen[sc]e)\b/i)) {
    const ok = /\bdriv(er'?s|ing) licen[sc]e\b/i.test(resume.text);
    add("Driver's licence", ok ? 'met' : 'ask', ok ? 'Mentioned on your resume.' : 'Not mentioned on your resume; expect a question.');
  }
  if (has(/\b(on-?site|in-office|in office|hybrid|relocat\w+|must (be located|live|reside))\b/i))
    add('Location / on-site work', 'ask', resume.contact.location ? 'Your resume shows a location. Expect a question about commuting or relocating.' : 'Your resume shows no location, so a recruiter filtering by location would miss you.');
  const seen = new Set();
  for (const l of lines) {
    const m = l.match(new RegExp(`\\b(?:fluen\\w+ in|native|bilingual[^.]{0,20}?)\\s*(${LANGS})\\b|\\b(${LANGS})\\b[^.]{0,20}(?:required|fluen\\w+)`, 'i'));
    const lang = m && (m[1] || m[2]);
    if (!lang || seen.has(lang.toLowerCase())) continue;
    seen.add(lang.toLowerCase());
    const ok = hasTerm(resume.text, lang);
    add(`${lang} language`, ok ? 'met' : 'ask', ok ? 'Mentioned on your resume.' : 'Not mentioned on your resume; expect a question.');
  }
  return out;
}

/** How two kinds of recruiter search see the resume: literal wording vs. synonym-aware. */
export function searchView(rows) {
  if (!rows?.length) return null;
  const exact = rows.filter((r) => r.match === 'exact');
  const wording = rows.filter((r) => r.match === 'synonym');
  return {
    total: rows.length, literal: exact.length, smart: exact.length + wording.length,
    hidden: wording.map((r) => ({ ad: r.jdWording, resume: r.via })),
  };
}

const idx = (d) => d.y * 12 + d.m;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const show = (d) => (d.current ? 'Present' : d.yearOnly ? `${d.y}` : `${MONTH[d.m - 1]} ${d.y}`);

/** The fields an ATS would store in the candidate profile. */
export function extractedProfile(resume) {
  const pick = (sec) => resume.entries.filter((e) => e.section === sec && e.start).map((e) => {
    let title = e.dateText ? e.title.replace(e.dateText, '') : e.title;
    title = title.replace(/[\s,|(-]+$/, '').trim();
    if (!title) { // date on its own line: use the lines just above it in the same entry
      const at = resume.lines.findIndex((l) => l.entryId === e.id && l.text === e.title);
      const above = [];
      for (let i = at - 1; i >= 0 && above.length < 2; i--) {
        const l = resume.lines[i];
        if (l.isHeading || l.isBullet || l.section !== e.section) break;
        above.unshift(l.text);
      }
      title = above.join(', ');
    }
    return { title: title || null, start: show(e.start), end: e.end && idx(e.end) !== idx(e.start) ? show(e.end) : null };
  });
  return { ...resume.contact, years: resume.experienceYears, experience: pick('experience'), education: pick('education') };
}

const PERSONAL = /\b(date of birth|d\.?o\.?b\b|marital status|religion|father'?s name|mother'?s name|passport (?:no|number))/i;

/** Things a recruiter may ask about. Advisory only. */
export function recruiterNotes(resume, now) {
  const notes = [];
  const roles = resume.entries.filter((e) => e.section === 'experience' && e.start && e.end).sort((a, b) => idx(a.start) - idx(b.start));
  let end = null;
  for (const r of roles) {
    const gap = end ? idx(r.start) - idx(end) - 1 : 0;
    // Year-only dates are too coarse to call a short gap.
    if (gap >= (r.start.yearOnly || end?.yearOnly ? 18 : 6)) notes.push(`About ${gap} months without a listed role between ${show(end)} and ${show(r.start)}. If you studied, freelanced or took leave, one short line answers the question.`);
    if (!end || idx(r.end) > idx(end)) end = r.end;
  }
  if (end && !end.current && now.getFullYear() * 12 + now.getMonth() + 1 - idx(end) >= (end.yearOnly ? 18 : 6))
    notes.push(`Your most recent role ended in ${show(end)}. Add anything since then, such as study, projects or freelance work.`);
  const p = resume.text.match(PERSONAL);
  if (p) notes.push(`Personal details found ("${p[0]}"). Employers in the US, UK and Canada advise leaving these out; norms differ elsewhere.`);
  const local = resume.contact.email?.split('@')[0] ?? '';
  if (/\d{5,}/.test(local) || /(gamer|cutie|babe|ninja|rockstar|lover)/i.test(local)) notes.push('Your email address looks informal. A simple first.last address reads better.');
  return notes;
}
