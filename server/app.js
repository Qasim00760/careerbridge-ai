import express from "express";
import { rateLimit } from "./rate-limit.js";
export { rateLimit };
import { ModelError } from "./gemini.js";
import { createDefaultGenerator } from "./providers.js";
import { analyzeJob, generateDocuments, writeDocument } from "./pipeline.js";
import { analyzeRequestSchema, generateRequestSchema, writeRequestSchema } from "./schemas.js";

export function createApp({ generate = createDefaultGenerator(), limiter = rateLimit(), writeLimiter = rateLimit({ max: 36 }), before = [] } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  for (const r of before) app.use(r); // routes with their own body limits, such as PDF export
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  /** Validate the body, run the handler, and turn errors into clear JSON messages. */
  const route = (schema, handler) => async (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return res.status(400).json({ error: first.message, field: first.path.join(".") });
    }
    try {
      res.json(await handler(parsed.data));
    } catch (err) {
      if (err instanceof ModelError) return res.status(err.status).json({ error: err.message });
      console.error(err);
      res.status(500).json({ error: "Something went wrong on the server. Try again." });
    }
  };

  // The web app calls analyze, then write twice in parallel, so each request stays short.
  app.post("/api/analyze", limiter, route(analyzeRequestSchema, async ({ jobAd, model }) => ({
      analysis: await analyzeJob(jobAd, generate, { prefer: model }),
      model: generate.modelName?.() ?? "",
    })),
  );
  app.post("/api/write", writeLimiter, route(writeRequestSchema, (body) => writeDocument(body.part, body, generate, { prefer: body.model })));

  // One call that does all three steps, for scripts and tests.
  app.post("/api/generate", limiter, route(generateRequestSchema, (body) => generateDocuments(body, generate)));

  app.use((err, _req, res, _next) => {
    if (err.type === "entity.too.large") return res.status(413).json({ error: "The request is too large." });
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "The request body is not valid JSON." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server." });
  });

  return app;
}
