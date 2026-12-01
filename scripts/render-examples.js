// Re-run the quality checks on saved example results and write a readable Markdown copy of each.
// Usage: node scripts/render-examples.js
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { coverLetterToText, runChecks } from "../server/checks.js";
import { profileSchema } from "../server/schemas.js";

const samples = JSON.parse(readFileSync("examples/samples.json", "utf8"));
const dir = "examples/results";

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const id = file.replace(".json", "");
  const ex = JSON.parse(readFileSync(`${dir}/${file}`, "utf8"));
  const profile = profileSchema.parse(samples.find((s) => s.id === id).profile);
  ex.checks = runChecks({ analysis: ex.analysis, resume: ex.resume, coverLetter: ex.coverLetter, profile });
  writeFileSync(`${dir}/${file}`, JSON.stringify(ex, null, 2) + "\n");

  const r = ex.resume;
  const md = [
    `# ${ex.label}: example result`,
    "",
    `Model: \`${ex.model}\`. Tone: ${ex.tone}. Job: ${ex.analysis.job_title} at ${ex.analysis.company}.`,
    "",
    `Keywords in the resume: ${ex.checks.resumeKeywords.score}% (${ex.checks.resumeKeywords.matched.join(", ")}). Missing: ${ex.checks.resumeKeywords.missing.join(", ") || "none"}.`,
    "",
    "Warnings from the app:",
    ...[...ex.checks.resumeWarnings, ...ex.checks.coverLetterWarnings].map((w) => `- ${w}`),
    ...(ex.checks.resumeWarnings.length + ex.checks.coverLetterWarnings.length ? [] : ["- None"]),
    "",
    "## Resume",
    "",
    `**${profile.fullName}**, ${r.headline}`,
    "",
    r.summary,
    "",
    `Skills: ${r.skills.join(", ")}`,
    "",
    ...r.experience.flatMap((e) => [`**${e.role}**, ${e.company}, ${e.location} (${e.dates})`, "", ...e.bullets.map((b) => `- ${b}`), ""]),
    ...r.education.flatMap((e) => [`**${e.degree}**, ${e.institution} (${e.dates})${e.details ? `. ${e.details}` : ""}`, ""]),
    "Gaps the app reported:",
    ...r.gaps.map((g) => `- ${g}`),
    "",
    "## Cover letter",
    "",
    coverLetterToText(ex.coverLetter),
    "",
  ].join("\n");
  writeFileSync(`${dir}/${id}.md`, md);
  console.log(id, ex.checks.resumeKeywords.score, ex.checks.resumeWarnings, ex.checks.coverLetterWarnings);
}
