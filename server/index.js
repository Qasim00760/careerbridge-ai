import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app.js";
import { pdfRoute } from "./pdf.js";

const app = createApp({ before: [pdfRoute()] });
const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");

// After `npm run build`, the same server also serves the web app.
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(join(dist, "index.html")));
}

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`CareerBridge API on http://localhost:${port}`);
  if (!process.env.GEMINI_API_KEY) console.warn("GEMINI_API_KEY is not set. Copy .env.example to .env and add your key.");
});
