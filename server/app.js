import express from "express";
import { createGeminiGenerator, ModelError } from "./gemini.js";
import { generateDocuments } from "./pipeline.js";
import { generateRequestSchema } from "./schemas.js";

/** Small fixed-window limiter. Per instance only, enough to stop one user draining the free quota. */
export function rateLimit({ windowMs = 10 * 60 * 1000, max = 12 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.ip;
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) hits.set(key, { start: now, count: 1 });
    else if (++entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.start + windowMs - now) / 1000)));
      return res.status(429).json({ error: "Too many requests. Please wait a few minutes and try again." });
    }
    next();
  };
}

export function createApp({ generate = createGeminiGenerator(), limiter = rateLimit() } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.post("/api/generate", limiter, async (req, res) => {
    const parsed = generateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return res.status(400).json({ error: first.message, field: first.path.join(".") });
    }
    try {
      res.json(await generateDocuments(parsed.data, generate));
    } catch (err) {
      if (err instanceof ModelError) return res.status(err.status).json({ error: err.message });
      console.error(err);
      res.status(500).json({ error: "Something went wrong on the server. Try again." });
    }
  });

  app.use((err, _req, res, _next) => {
    if (err.type === "entity.too.large") return res.status(413).json({ error: "The request is too large." });
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "The request body is not valid JSON." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server." });
  });

  return app;
}
