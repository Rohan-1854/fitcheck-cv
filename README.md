# FitCheck CV

**Live app: https://fitcheck-cv-omega.vercel.app**

A credibility-weighted ATS resume checker that runs **entirely in the browser**. Resumes are never uploaded.
Upload a PDF/DOCX (or paste text) plus a job description to get a 0–100 match score, a per-skill breakdown,
and prioritized fixes. Without a job description it gives a general "resume health" score.

## Run it

**Windows, no commands:** install [Node.js](https://nodejs.org), then double-click `Start FitCheck CV.cmd`.

```bash
npm install
npm run dev        # open the printed localhost URL
npm test           # engine unit tests
npm run build      # static site in dist/ (host anywhere)

# CLI, same engine:
node scripts/check.mjs resume.pdf samples/jd-fullstack-ai.txt [--title "Job Title"] [--json] [--text]
```

## How the score works

| Category | Weight | What it measures |
|---|---|---|
| Hard skills (credibility-weighted) | 35 | Skills from the JD, weighted by importance and by how well the resume proves them |
| Job title match | 10 | Exact / core title present (recruiters search by title) |
| Experience & education | 10 | Years of dated experience vs. "N+ years"; degree level vs. requirement |
| Job-ad keywords | 5 | Other terms the JD repeats |
| Soft skills | 5 | JD soft skills, with more credit when shown in bullets than when only listed |
| Searchability & parsing | 15 | Contact info, standard section headings, dated roles, consistent dates, readable text |
| Content quality | 15 | Quantified bullets (≥50%), action verbs (≥80%), weak phrases, clichés, pronouns, length |
| ATS-safe formatting | 5 | File type, single column, no tables/images/icon glyphs, page count |

Categories that don't apply (e.g. no JD) are dropped and the rest re-normalized.
Bands: 80+ strong · 65–79 good · 50–64 needs work · <50 low (most recruiters target 75+).

### Credibility-weighted skill match

```
score = Σ (r_i · w_i · c_i) / Σ (w_i · c_max) × 100
```

- **r** (match): exact JD wording 1.0 · synonym/abbreviation 0.75 · related skill (e.g. MySQL for PostgreSQL) 0.5 · missing 0
- **w** (importance): must-have 3 · preferred 2 · nice-to-have 1, from JD section headings ("Requirements", "Nice to have"), inline cues ("required", "a plus") and repetition
- **c** (credibility, best occurrence): quantified bullet 1.0 · role/project bullet 0.8 · role "Tech Stack:" line 0.7 · certification 0.7 · summary 0.6 · skills list/coursework 0.5 · only in a role that ended 6+ years ago 0.3

The results also show separate **job match** and **resume quality** scores, and how many skills an exact-wording search would find.
All constants are in `src/engine/scorer.js` (`MATCH`, `CRED`, `CATEGORY_WEIGHTS`).

## Shown but not scored

- **Knockout requirements** (years, degree, licences, right to work, on-site, clearance, languages): employers often ask these as yes/no questions, so a high score cannot make up for them.
- **What an ATS extracts**: contact fields, roles with dates, education.
- **Recruiter questions**: gaps of 6+ months, personal details, informal email address.

History stores the job title, file name, score and date in the browser's local storage. Resume and job-ad text are not saved.
The production build has a Content Security Policy that blocks connections to any other site.

## What this is based on

| Source | What was used |
|---|---|
| [Jobscan tutorial](https://www.jobscan.co/jobscan-tutorial) | Hard skills weigh most; mention counts; ignoring a skill; scan history; 75% target |
| [Resume Worded score guide](https://resumeworded.com/score-guide) | Resume quality scored separately from job relevance |
| [Enhancv checker](https://enhancv.com/resources/resume-checker/) and [recruiter interviews](https://enhancv.com/blog/does-ats-reject-resumes/) | Parsed-text view, employment gaps, knockout questions as the main automatic filter |
| [Resume-Matcher](https://github.com/srbhr/Resume-Matcher) (Apache-2.0) | Ideas for header/footer, text box and unreadable-character checks |
| [ats-screener](https://github.com/sunnypatell/ats-screener) (MIT) | Research notes on how each ATS searches and parses |
| [resume-job-matcher](https://github.com/sliday/resume-job-matcher) | Idea of keeping hard requirements apart from the score |

Ideas only: no code was copied. There are no per-vendor scores ("your Workday score") because vendors do not publish the formulas.

## Publishing

`npm run build` writes a static site to `dist/` that works on any static host, including in a subfolder.

### Vercel

`vercel.json` holds all the settings (Vite, tests before build, security headers, caching), so there is nothing to fill in and there are no environment variables.

- **From this folder:** run `npx vercel login` once, then `npx vercel` for a preview or `npx vercel --prod` for the live site.
- **From GitHub:** push this folder to a repository, then import it at https://vercel.com/new. Each push then deploys itself.

If the tests fail, the build stops and the live site stays as it was.

## Layout

```
src/engine/   pure JS scoring engine (no DOM): text.js, skills.js (taxonomy ~400 skills + families),
              resume.js (sections, roles, dates, bullets, metrics), jd.js, scorer.js, insights.js, pdfLayout.js, docxText.js
src/          browser UI: main.js, film.js (scroll-driven opening film, CSS 3D), scan.js (scan of the visitor's resume), fileParser.js (pdf.js + mammoth), styles.css
scripts/      check.mjs CLI
tests/        node:test suite
```

No vendor publishes its real ranking formula, so treat the score as a well-founded guide, not a guarantee.
