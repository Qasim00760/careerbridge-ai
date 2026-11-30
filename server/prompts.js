import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROMPT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts");
const cache = new Map();

export function loadPrompt(name) {
  if (!cache.has(name)) cache.set(name, readFileSync(join(PROMPT_DIR, name), "utf8"));
  return cache.get(name);
}

/** Replace {{key}} placeholders. Unknown keys throw so a typo never reaches the model. */
export function fillTemplate(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`Missing prompt value: ${key}`);
    return String(values[key]);
  });
}

export const TONE_GUIDES = {
  formal: "Formal and professional. Complete sentences, no contractions, no exclamation marks.",
  friendly: "Warm and approachable but still professional. Contractions are fine. Sound like a real person, not a template.",
  confident: "Direct and assured. Lead with results and strengths, short sentences, no hedging words such as 'I believe' or 'I think'.",
};

/** Render the profile as readable text for the model. */
export function profileToText(p) {
  const lines = [
    `Name: ${p.fullName}`,
    ...(p.location ? [`Location: ${p.location}`] : []),
    ...(p.email ? [`Email: ${p.email}`] : []),
    ...(p.phone ? [`Phone: ${p.phone}`] : []),
    ...(p.links ? [`Links: ${p.links}`] : []),
    ...(p.summary ? [`About: ${p.summary}`] : []),
    `Skills: ${p.skills}`,
    "",
    "Experience:",
    ...(p.experience.length
      ? p.experience.map(
          (e, i) =>
            `${i + 1}. ${e.role} at ${e.company}${e.location ? `, ${e.location}` : ""}${e.dates ? ` (${e.dates})` : ""}\n   ${e.description || "No description given."}`,
        )
      : ["None given."]),
    "",
    "Education:",
    ...(p.education.length
      ? p.education.map(
          (e) => `- ${e.degree}, ${e.institution}${e.dates ? ` (${e.dates})` : ""}${e.details ? `. ${e.details}` : ""}`,
        )
      : ["None given."]),
  ];
  return lines.join("\n");
}

export function buildAnalysisPrompt(jobAd) {
  return fillTemplate(loadPrompt("analyze_job_prompt.txt"), { jobAd });
}

export function buildResumePrompt({ profile, analysis, tone }) {
  return fillTemplate(loadPrompt("resume_prompt.txt"), {
    toneGuide: TONE_GUIDES[tone],
    fewShot: loadPrompt("few_shot_resume.txt").trim(),
    analysis: JSON.stringify(analysis, null, 2),
    profile: profileToText(profile),
  });
}

export function buildCoverLetterPrompt({ profile, analysis, tone }) {
  return fillTemplate(loadPrompt("cover_letter_prompt.txt"), {
    toneGuide: TONE_GUIDES[tone],
    analysis: JSON.stringify(analysis, null, 2),
    profile: profileToText(profile),
  });
}
