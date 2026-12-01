/** Simple, explainable quality checks run on every result. */

const normalise = (s) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\.(?![a-z0-9])/g, " ") // sentence full stops, but keep node.js and .net
    .replace(/\s+/g, " ")
    .trim()} `;

export function resumeToText(resume) {
  return [
    resume.headline,
    resume.summary,
    resume.skills.join(", "),
    ...resume.experience.flatMap((e) => [e.role, e.company, ...e.bullets]),
    ...resume.education.flatMap((e) => [e.degree, e.institution, e.details]),
  ].join("\n");
}

export function coverLetterToText(letter) {
  return [letter.greeting, ...letter.paragraphs, letter.closing, letter.signature].join("\n\n");
}

/** True if the term appears in the normalised text, allowing a plural or singular form ("dashboard" and "dashboards"). */
function hasTerm(hay, term) {
  const n = normalise(term);
  if (hay.includes(n)) return true;
  const core = n.trim();
  if (core.endsWith("s") && hay.includes(` ${core.slice(0, -1)} `)) return true;
  return hay.includes(` ${core}s `);
}

/** Which job keywords appear word for word in the text. */
export function keywordCoverage(keywords, text) {
  const hay = normalise(text);
  const unique = [...new Map(keywords.filter(Boolean).map((k) => [k.toLowerCase(), k])).values()];
  const matched = [];
  const missing = [];
  for (const k of unique) (hasTerm(hay, k) ? matched : missing).push(k);
  return { matched, missing, score: unique.length ? Math.round((matched.length / unique.length) * 100) : 0 };
}

/** Flag employers or schools in the output that the candidate never entered. */
export function inventedEntries(resume, profile) {
  const known = (list) => new Set(list.map((x) => normalise(x).trim()));
  const companies = known(profile.experience.map((e) => e.company));
  const schools = known(profile.education.map((e) => e.institution));
  const issues = [];
  for (const e of resume.experience)
    if (!companies.has(normalise(e.company).trim())) issues.push(`Employer "${e.company}" is not in your profile.`);
  for (const e of resume.education)
    if (!schools.has(normalise(e.institution).trim())) issues.push(`Institution "${e.institution}" is not in your profile.`);
  return issues;
}

/**
 * Numbers in the output that the candidate never wrote, such as "increased sales by 30%".
 * Years and small counting words are ignored.
 */
export function unsupportedNumbers(text, profileText) {
  const nums = (s) => new Set((s.match(/\d[\d,.]*%?/g) ?? []).map((n) => n.replace(/[,.]+$/, "").replace(/,/g, "")));
  const known = nums(profileText);
  return [...nums(text)].filter((n) => !known.has(n) && !known.has(n.replace("%", "")) && !/^(19|20)\d\d$/.test(n));
}

/** Tool names from the job keywords that appear in the output but nowhere in the profile. */
export function unsupportedKeywords(keywords, text, profileText) {
  const hay = normalise(profileText);
  return keywordCoverage(keywords, text).matched.filter((k) => !hasTerm(hay, k));
}

const PLACEHOLDER = /\[[^\]]{2,40}\]|\{\{|lorem ipsum|insert /i;

function profileText(p) {
  return [p.summary, p.skills, ...p.experience.flatMap((e) => [e.role, e.company, e.location, e.dates, e.description]), ...p.education.flatMap((e) => [e.degree, e.institution, e.dates, e.details])].join("\n");
}

function factWarnings(analysis, text, profile, label) {
  const src = profileText(profile);
  const out = [];
  const numbers = unsupportedNumbers(text, src);
  if (numbers.length) out.push(`The ${label} has numbers that are not in your profile: ${numbers.join(", ")}. Check them before sending.`);
  const terms = unsupportedKeywords(analysis.keywords, text, src);
  if (terms.length) out.push(`The ${label} mentions ${terms.join(", ")}, which your profile does not. Remove them unless you really have this experience.`);
  return out;
}

export function runChecks({ analysis, resume, coverLetter, profile }) {
  const out = { resumeWarnings: [], coverLetterWarnings: [] };
  if (resume) {
    out.resumeKeywords = keywordCoverage(analysis.keywords, resumeToText(resume));
    out.resumeWarnings.push(...inventedEntries(resume, profile));
    out.resumeWarnings.push(...factWarnings(analysis, resumeToText(resume), profile, "resume"));
    if (PLACEHOLDER.test(resumeToText(resume))) out.resumeWarnings.push("The resume contains placeholder text.");
  }
  if (coverLetter) {
    const text = coverLetterToText(coverLetter);
    out.coverLetterWords = text.split(/\s+/).filter(Boolean).length;
    out.coverLetterKeywords = keywordCoverage(analysis.keywords, text);
    out.coverLetterWarnings.push(...factWarnings(analysis, text, profile, "cover letter"));
    if (PLACEHOLDER.test(text)) out.coverLetterWarnings.push("The cover letter contains placeholder text.");
    if (out.coverLetterWords < 150) out.coverLetterWarnings.push("The cover letter is shorter than expected.");
    if (out.coverLetterWords > 450) out.coverLetterWarnings.push("The cover letter is longer than one page.");
  }
  return out;
}
