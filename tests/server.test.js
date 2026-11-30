import { readFileSync } from "node:fs";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp, rateLimit } from "../server/app.js";
import { inventedEntries, keywordCoverage, runChecks } from "../server/checks.js";
import { cleanSchema, pickFlashModel } from "../server/gemini.js";
import { buildCoverLetterPrompt, buildResumePrompt, fillTemplate, profileToText } from "../server/prompts.js";
import { jsonSchemas, profileSchema } from "../server/schemas.js";

const samples = JSON.parse(readFileSync(new URL("../examples/samples.json", import.meta.url), "utf8"));
const sample = samples[0];
const profile = profileSchema.parse(sample.profile);

const analysis = {
  job_title: "Junior Data Analyst",
  company: "TechNova Solutions",
  seniority: "Junior",
  must_have: ["Strong SQL skills"],
  nice_to_have: ["DAX"],
  keywords: ["SQL", "Power BI", "pandas", "DAX"],
  responsibilities: ["Build dashboards"],
};
const resume = {
  headline: "Junior Data Analyst",
  summary: "Computer science graduate who builds Power BI dashboards and writes SQL.",
  skills: ["SQL", "Power BI", "Python (pandas)"],
  experience: [
    { role: "Data Analysis Intern", company: "UrbanPlot Analytics", location: "Islamabad", dates: "Jun 2025 to Sep 2025", bullets: ["Wrote SQL queries"] },
  ],
  education: [{ degree: "BS Computer Science", institution: "Northern Valley University", dates: "2021 to 2025", details: "" }],
  keywords_used: ["SQL", "Power BI", "pandas"],
  gaps: ["Learn DAX basics"],
};
const coverLetter = {
  greeting: "Dear Hiring Manager,",
  paragraphs: ["I am applying for the Junior Data Analyst role. ".repeat(12), "My SQL and Power BI work fits your team. ".repeat(10)],
  closing: "Kind regards,",
  signature: "Ayesha Khan",
};

function fakeGenerate() {
  return vi.fn(async ({ schema }) => {
    if (schema === jsonSchemas.analysis) return analysis;
    if (schema === jsonSchemas.resume) return resume;
    return coverLetter;
  });
}

const body = { profile: sample.profile, jobAd: sample.jobAd, tone: "formal", creativity: "balanced" };
const noLimit = (_q, _s, next) => next();

describe("prompts", () => {
  it("fills every placeholder and refuses unknown ones", () => {
    expect(fillTemplate("Hi {{name}}", { name: "A" })).toBe("Hi A");
    expect(() => fillTemplate("Hi {{nope}}", {})).toThrow(/nope/);
  });

  it("puts the profile, analysis, tone and few shot example in the resume prompt", () => {
    const p = buildResumePrompt({ profile, analysis, tone: "friendly" });
    expect(p).toContain("Ayesha Khan");
    expect(p).toContain("TechNova Solutions");
    expect(p).toContain("Contractions are fine");
    expect(p).toContain("Metro Foods");
    expect(p).not.toMatch(/\{\{\w+\}\}/);
  });

  it("builds a cover letter prompt with the chosen tone", () => {
    const p = buildCoverLetterPrompt({ profile, analysis, tone: "confident" });
    expect(p).toContain("no hedging");
    expect(p).not.toMatch(/\{\{\w+\}\}/);
  });

  it("renders the profile as text without empty fields", () => {
    const t = profileToText({ ...profile, links: "", summary: "" });
    expect(t).not.toContain("Links:");
    expect(t).toContain("Data Analysis Intern at UrbanPlot Analytics");
  });
});

describe("checks", () => {
  it("matches keywords as whole words, case insensitive", () => {
    const c = keywordCoverage(["SQL", "Power BI", "R", "C#"], "Built power bi dashboards with SQL and C#. Read reports.");
    expect(c.matched).toEqual(["SQL", "Power BI", "C#"]);
    expect(c.missing).toEqual(["R"]);
    expect(c.score).toBe(75);
  });

  it("flags employers the candidate never entered", () => {
    const fake = { ...resume, experience: [...resume.experience, { ...resume.experience[0], company: "Google" }] };
    expect(inventedEntries(fake, profile)).toEqual(['Employer "Google" is not in your profile.']);
    expect(inventedEntries(resume, profile)).toEqual([]);
  });

  it("warns about placeholders in the cover letter", () => {
    const bad = { ...coverLetter, paragraphs: ["I would love to join [Company Name]. ".repeat(20)] };
    const out = runChecks({ analysis, resume: null, coverLetter: bad, profile });
    expect(out.coverLetterWarnings).toContain("The cover letter contains placeholder text.");
  });
});

describe("gemini schema", () => {
  it("removes keys Gemini does not accept", () => {
    const s = JSON.stringify(cleanSchema(jsonSchemas.resume));
    expect(s).not.toContain("$schema");
    expect(s).not.toContain("additionalProperties");
    expect(s).toContain("keywords_used");
  });
});

describe("model fallback", () => {
  it("picks the newest plain Flash model", () => {
    const names = ["models/gemini-2.5-flash", "models/gemini-3.6-flash", "models/gemini-3.6-flash-lite", "models/gemini-3.6-pro", "models/gemini-3.10-flash-image"];
    expect(pickFlashModel(names)).toBe("gemini-3.6-flash");
  });

  it("falls back to a preview Flash model when no plain one exists", () => {
    expect(pickFlashModel(["models/gemini-4-flash-preview", "models/gemini-4-flash-lite-preview", "models/embedding-001"])).toBe("gemini-4-flash-preview");
    expect(pickFlashModel(["models/embedding-001"])).toBeNull();
  });
});

describe("POST /api/generate", () => {
  it("returns analysis, resume, cover letter and checks", async () => {
    const generate = fakeGenerate();
    const res = await request(createApp({ generate, limiter: noLimit })).post("/api/generate").send(body);
    expect(res.status).toBe(200);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(res.body.resume.headline).toBe("Junior Data Analyst");
    expect(res.body.coverLetter.signature).toBe("Ayesha Khan");
    expect(res.body.checks.resumeKeywords.missing).toEqual(["DAX"]);
    expect(res.body.meta.temperature).toBe(0.7);
  });

  it("uses a low temperature for reading the job ad", async () => {
    const generate = fakeGenerate();
    await request(createApp({ generate, limiter: noLimit })).post("/api/generate").send({ ...body, creativity: "creative" });
    const temps = generate.mock.calls.map(([c]) => c.temperature);
    expect(temps).toEqual([0.2, 1.0, 1.0]);
  });

  it("skips the analysis step when the client sends it back", async () => {
    const generate = fakeGenerate();
    const res = await request(createApp({ generate, limiter: noLimit }))
      .post("/api/generate")
      .send({ ...body, analysis, parts: ["coverLetter"] });
    expect(res.status).toBe(200);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(res.body.resume).toBeNull();
  });

  it("rejects a short job ad with a clear message", async () => {
    const res = await request(createApp({ generate: fakeGenerate(), limiter: noLimit }))
      .post("/api/generate")
      .send({ ...body, jobAd: "Need dev" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("jobAd");
  });

  it("returns 502 when the model answer has the wrong shape", async () => {
    const generate = vi.fn(async () => ({ nope: true }));
    const res = await request(createApp({ generate, limiter: noLimit })).post("/api/generate").send(body);
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/expected shape/);
  });

  it("rate limits repeated requests", async () => {
    const app = createApp({ generate: fakeGenerate(), limiter: rateLimit({ max: 1 }) });
    expect((await request(app).post("/api/generate").send(body)).status).toBe(200);
    expect((await request(app).post("/api/generate").send(body)).status).toBe(429);
  });
});
