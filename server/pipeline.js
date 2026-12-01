import { runChecks } from "./checks.js";
import { buildAnalysisPrompt, buildCoverLetterPrompt, buildResumePrompt, loadPrompt } from "./prompts.js";
import { CREATIVITY, analysisSchema, coverLetterSchema, jsonSchemas, resumeSchema } from "./schemas.js";
import { ModelError } from "./gemini.js";

function validate(schema, data, what) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ModelError(`The model's ${what} did not have the expected shape. Try again.`);
  return parsed.data;
}

export async function analyzeJob(jobAd, generate, opts = {}) {
  const system = loadPrompt("system.txt");
  return validate(
    analysisSchema,
    await generate({ system, prompt: buildAnalysisPrompt(jobAd), schema: jsonSchemas.analysis, temperature: 0.2, thinkingLevel: "MINIMAL" }, opts),
    "job analysis",
  );
}

/**
 * Facts the candidate typed (employers, titles, dates, places, education) are copied from the profile,
 * so the model can only change the wording of bullets and the summary, never the record itself.
 */
export function pinFacts(resume, profile) {
  const byCompany = new Map(profile.experience.map((e) => [e.company.trim().toLowerCase(), e]));
  return {
    ...resume,
    skills: resume.skills.map((s) => s.trim()).filter(Boolean),
    experience: resume.experience.map((e, i) => {
      const src = byCompany.get(e.company.trim().toLowerCase()) ?? profile.experience[i];
      return src ? { ...e, role: src.role, company: src.company, location: src.location, dates: src.dates } : e;
    }),
    education: profile.education.map((e) => ({ degree: e.degree, institution: e.institution, dates: e.dates, details: e.details })),
  };
}

/** Write one document from an existing job analysis. */
export async function writeDocument(part, req, generate, opts = {}) {
  const system = loadPrompt("system.txt");
  const started = Date.now();
  const temperature = CREATIVITY[req.creativity];
  const ctx = { profile: req.profile, analysis: req.analysis, tone: req.tone };
  let resume = null;
  let coverLetter = null;
  if (part === "resume") {
    resume = pinFacts(
      validate(resumeSchema, await generate({ system, prompt: buildResumePrompt(ctx), schema: jsonSchemas.resume, temperature }, opts), "resume"),
      req.profile,
    );
  } else {
    coverLetter = validate(
      coverLetterSchema,
      await generate({ system, prompt: buildCoverLetterPrompt(ctx), schema: jsonSchemas.coverLetter, temperature }, opts),
      "cover letter",
    );
  }
  return {
    resume,
    coverLetter,
    checks: runChecks({ analysis: req.analysis, resume, coverLetter, profile: req.profile }),
    meta: { model: generate.modelName?.() ?? "", tone: req.tone, creativity: req.creativity, temperature, ms: Date.now() - started },
  };
}

/**
 * Step 1 reads the job ad (low temperature, it is extraction).
 * Step 2 writes the resume and cover letter in parallel at the chosen temperature.
 */
export async function generateDocuments(req, generate) {
  const system = loadPrompt("system.txt");
  const started = Date.now();

  const analysis =
    req.analysis ??
    validate(
      analysisSchema,
      await generate({ system, prompt: buildAnalysisPrompt(req.jobAd), schema: jsonSchemas.analysis, temperature: 0.2 }),
      "job analysis",
    );

  const temperature = CREATIVITY[req.creativity];
  const ctx = { profile: req.profile, analysis, tone: req.tone };
  const want = new Set(req.parts);

  const [resume, coverLetter] = await Promise.all([
    want.has("resume")
      ? generate({ system, prompt: buildResumePrompt(ctx), schema: jsonSchemas.resume, temperature }).then((r) =>
          pinFacts(validate(resumeSchema, r, "resume"), req.profile),
        )
      : null,
    want.has("coverLetter")
      ? generate({ system, prompt: buildCoverLetterPrompt(ctx), schema: jsonSchemas.coverLetter, temperature }).then((r) =>
          validate(coverLetterSchema, r, "cover letter"),
        )
      : null,
  ]);

  return {
    analysis,
    resume,
    coverLetter,
    checks: runChecks({ analysis, resume, coverLetter, profile: req.profile }),
    meta: { model: generate.modelName?.() ?? "", tone: req.tone, creativity: req.creativity, temperature, ms: Date.now() - started },
  };
}
