import { readFileSync } from "node:fs";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp, rateLimit } from "../server/app.js";
import { inventedEntries, keywordCoverage, runChecks, unsupportedKeywords, unsupportedNumbers } from "../server/checks.js";
import { pinFacts } from "../server/pipeline.js";
import { cleanSchema, createGeminiGenerator, pickFlashModel, rankFlashModels } from "../server/gemini.js";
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

  it("ranks plain Flash, then Flash Lite", () => {
    expect(rankFlashModels(["models/gemini-3.6-flash-lite", "models/gemini-3.5-flash", "models/gemini-3.8-flash"])).toEqual([
      "gemini-3.8-flash",
      "gemini-3.5-flash",
      "gemini-3.6-flash-lite",
    ]);
  });

  it("moves to the next model when one is missing or overloaded, then sticks with it", async () => {
    const err = (status) => Object.assign(new Error(`e${status}`), { status });
    const tried = [];
    const client = {
      models: {
        list: async () => ["gemini-3.8-flash", "gemini-3.6-flash"].map((name) => ({ name: `models/${name}`, supportedActions: ["generateContent"] })),
        generateContent: async ({ model }) => {
          tried.push(model);
          if (model === "gemini-flash-latest") throw err(404);
          if (model === "gemini-3.8-flash") throw err(503);
          return { text: '{"ok":true}' };
        },
      },
    };
    const generate = createGeminiGenerator({ client, model: "gemini-flash-latest", retryDelayMs: 0 });
    expect(await generate({ system: "", prompt: "", schema: {}, temperature: 0 })).toEqual({ ok: true });
    expect(tried).toEqual(["gemini-flash-latest", "gemini-3.8-flash", "gemini-3.6-flash"]);
    expect(generate.modelName()).toBe("gemini-3.6-flash");
    tried.length = 0;
    await generate({ system: "", prompt: "", schema: {}, temperature: 0 });
    expect(tried).toEqual(["gemini-3.6-flash"]);
  });

  it("lists models first when none is configured, and honours a hint", async () => {
    const tried = [];
    const client = {
      models: {
        list: async () => [{ name: "models/gemini-3.6-flash" }, { name: "models/gemini-3.5-flash" }],
        generateContent: async ({ model }) => (tried.push(model), { text: "{}" }),
      },
    };
    const generate = createGeminiGenerator({ client, model: "", retryDelayMs: 0 });
    await generate({ system: "", prompt: "", schema: {}, temperature: 0 });
    await generate({ system: "", prompt: "", schema: {}, temperature: 0 }, { prefer: "gemini-3.5-flash" });
    expect(tried).toEqual(["gemini-3.6-flash", "gemini-3.5-flash"]);
  });

  it("gives up on a stuck model in time and reports it as busy", async () => {
    const client = {
      models: {
        list: async () => [],
        generateContent: ({ config }) =>
          new Promise((_, reject) => config.abortSignal.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" })))),
      },
    };
    const generate = createGeminiGenerator({ client, model: "gemini-3.6-flash", retryDelayMs: 0, timeoutMs: 20 });
    const started = Date.now();
    await expect(generate({ system: "", prompt: "", schema: {}, temperature: 0 })).rejects.toMatchObject({ status: 503 });
    expect(Date.now() - started).toBeLessThan(500); // one timeout, no retries
  });

  it("stops at once on a bad API key", async () => {
    const client = { models: { generateContent: async () => { throw Object.assign(new Error("bad"), { status: 403 }); } } };
    const generate = createGeminiGenerator({ client, retryDelayMs: 0 });
    await expect(generate({ system: "", prompt: "", schema: {}, temperature: 0 })).rejects.toThrow(/API key/);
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

  it("analyze and write work as separate short requests", async () => {
    const generate = fakeGenerate();
    const app = createApp({ generate, limiter: noLimit });
    const a = await request(app).post("/api/analyze").send({ jobAd: sample.jobAd });
    expect(a.status).toBe(200);
    expect(a.body.analysis.company).toBe("TechNova Solutions");
    const w = await request(app)
      .post("/api/write")
      .send({ part: "resume", profile: sample.profile, analysis: a.body.analysis, tone: "friendly", creativity: "focused" });
    expect(w.status).toBe(200);
    expect(w.body.resume.headline).toBe("Junior Data Analyst");
    expect(w.body.coverLetter).toBeNull();
    expect(w.body.meta.temperature).toBe(0.3);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("write needs a job analysis", async () => {
    const res = await request(createApp({ generate: fakeGenerate(), limiter: noLimit }))
      .post("/api/write")
      .send({ part: "resume", profile: sample.profile });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("analysis");
  });

  it("rate limits repeated requests", async () => {
    const app = createApp({ generate: fakeGenerate(), limiter: rateLimit({ max: 1 }) });
    expect((await request(app).post("/api/generate").send(body)).status).toBe(200);
    expect((await request(app).post("/api/generate").send(body)).status).toBe(429);
  });
});

describe("POST /api/pdf", () => {
  it("returns a PDF built from the page and blocks script and outside requests", async () => {
    const { pdfRoute, buildPdfDocument } = await import("../server/pdf.js");
    let seen;
    const app = createApp({ generate: fakeGenerate(), limiter: noLimit, before: [pdfRoute({ limiter: noLimit, render: async (doc) => ((seen = doc), Buffer.from("%PDF-1.7 test")) })] });
    const res = await request(app)
      .post("/api/pdf")
      .send({ html: '<article class="page resume tpl-classic">Ayesha Khan resume body text</article>', css: ".page{color:red}</style><script>x</script>", title: "ayesha-khan-resume" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toContain("ayesha-khan-resume.pdf");
    expect(seen).toContain("Ayesha Khan resume body text");
    expect(seen).not.toMatch(/<\/style><script>/);
    expect(buildPdfDocument({ html: "<p>x</p>", css: "", title: "<b>", origin: "http://x" })).toContain("<title>b</title>");
  });

  it("rejects an empty export", async () => {
    const { pdfRoute } = await import("../server/pdf.js");
    const app = createApp({ generate: fakeGenerate(), limiter: noLimit, before: [pdfRoute({ limiter: noLimit, render: async () => Buffer.from("") })] });
    expect((await request(app).post("/api/pdf").send({ html: "", css: "" })).status).toBe(400);
  });
});

describe("Groq backup", () => {
  it("sends a strict JSON schema request and parses the answer", async () => {
    const { createGroqGenerator } = await import("../server/groq.js");
    let sent;
    const fetchImpl = async (url, init) => {
      sent = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
    };
    const generate = createGroqGenerator({ apiKey: "k", fetchImpl });
    expect(await generate({ system: "s", prompt: "p", schema: jsonSchemas.resume, temperature: 0.7 })).toEqual({ ok: true });
    expect(sent.url).toContain("api.groq.com");
    expect(sent.auth).toBe("Bearer k");
    expect(sent.body.model).toBe("openai/gpt-oss-120b");
    expect(sent.body.response_format.json_schema.strict).toBe(true);
    expect(sent.body.response_format.json_schema.schema.$schema).toBeUndefined();
    expect(sent.body.messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(generate.modelName()).toBe("groq/openai/gpt-oss-120b");
  });

  it("turns a Groq rate limit into a clear error", async () => {
    const { createGroqGenerator } = await import("../server/groq.js");
    const generate = createGroqGenerator({ apiKey: "k", fetchImpl: async () => new Response("slow down", { status: 429 }) });
    await expect(generate({ system: "", prompt: "", schema: {}, temperature: 0 })).rejects.toMatchObject({ status: 429 });
  });

  it("falls back to Groq when Gemini is out of quota, then rests Gemini for a minute", async () => {
    const { createFallbackGenerator } = await import("../server/providers.js");
    const { ModelError } = await import("../server/gemini.js");
    let t = 0;
    const gemini = vi.fn(async () => {
      throw new ModelError("quota", 429);
    });
    gemini.modelName = () => "gemini-3.6-flash";
    const groq = vi.fn(async () => ({ from: "groq" }));
    groq.modelName = () => "groq/openai/gpt-oss-120b";
    const generate = createFallbackGenerator([gemini, groq], { now: () => t });
    expect(await generate({})).toEqual({ from: "groq" });
    expect(generate.modelName()).toBe("groq/openai/gpt-oss-120b");
    await generate({});
    expect(gemini).toHaveBeenCalledTimes(1); // resting
    t = 61_000;
    await generate({});
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it("does not hide a bad request behind the backup", async () => {
    const { createFallbackGenerator } = await import("../server/providers.js");
    const { ModelError } = await import("../server/gemini.js");
    const groq = vi.fn();
    const generate = createFallbackGenerator([async () => { throw new ModelError("bad", 400); }, groq]);
    await expect(generate({})).rejects.toThrow("bad");
    expect(groq).not.toHaveBeenCalled();
  });
});

describe("fact guards", () => {
  const marketing = profileSchema.parse(samples[2].profile);

  it("copies employers, dates and education from the profile, whatever the model wrote", () => {
    const fromModel = {
      ...resume,
      skills: [" Facebook", "Canva"],
      experience: [{ role: "Head of Social", company: "Chai Shai Cafe", location: "Lahore", dates: "2019 to now", bullets: ["Ran ads"] }],
      education: [{ degree: "BBA Marketing", institution: "Karachi School of Business", dates: "2017 to 2021", details: "Graduated with a focus on marketing strategy." }],
    };
    const pinned = pinFacts(fromModel, marketing);
    expect(pinned.experience[0]).toMatchObject({ role: "Social Media Executive", location: "Karachi", dates: "Jan 2023 to Present", bullets: ["Ran ads"] });
    expect(pinned.education[0].details).toBe("");
    expect(pinned.skills).toEqual(["Facebook", "Canva"]);
  });

  it("finds numbers the candidate never wrote", () => {
    const src = "Grew followers from 8,000 to 31,000. Budget 150,000 PKR. 3 branches.";
    expect(unsupportedNumbers("Grew followers from 8,000 to 31,000 across 3 branches since 2023", src)).toEqual([]);
    expect(unsupportedNumbers("Raised sales by 30% for 3 branches", src)).toEqual(["30%"]);
  });

  it("finds job keywords used in the output that the profile does not support", () => {
    expect(unsupportedKeywords(["Google Analytics 4", "Google Ads", "ROAS"], "Tracked results in Google Analytics 4 and Google Ads", "Google Analytics, Google Ads")).toEqual([
      "Google Analytics 4",
    ]);
    expect(unsupportedKeywords(["dashboards"], "Built dashboards", "Made a dashboard in power bi")).toEqual([]);
  });
});
