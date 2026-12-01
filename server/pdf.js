import express from "express";
import * as z from "zod";
import { rateLimit } from "./rate-limit.js";

const pdfRequestSchema = z.object({
  html: z.string().min(50).max(400_000),
  css: z.string().max(3_000_000),
  title: z.string().max(120).default("document"),
});

/** Start a headless Chromium. On Vercel and Linux it uses the bundled build; elsewhere set CHROME_PATH. */
async function launchBrowser() {
  const { default: puppeteer } = await import("puppeteer-core");
  if (process.env.CHROME_PATH) {
    return puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ["--no-sandbox"] });
  }
  if (process.platform !== "linux") {
    throw new Error("PDF export needs Chromium. Set CHROME_PATH to your Chrome or Edge executable for local use.");
  }
  const { default: chromium } = await import("@sparticuz/chromium");
  return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

let browserPromise;
async function getBrowser() {
  browserPromise ??= launchBrowser().catch((err) => {
    browserPromise = undefined;
    throw err;
  });
  const browser = await browserPromise;
  if (!browser.connected) {
    browserPromise = undefined;
    return getBrowser();
  }
  return browser;
}

export function buildPdfDocument({ html, css, title, origin }) {
  const safeTitle = title.replace(/[<>&"]/g, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${origin}/"><title>${safeTitle}</title>
<style>${css.replace(/<\/style/gi, "")}</style>
<style>@page { size: A4; margin: 0; } html, body { margin: 0; padding: 0; background: #fff; } .page { box-shadow: none !important; } .page mark { background: none !important; }</style>
</head><body>${html}</body></html>`;
}

/**
 * Render the page the user sees into a real, selectable text PDF.
 * The page can only load files from this site (the fonts), never other hosts.
 */
export function pdfRoute({ render, limiter = rateLimit({ max: 40 }) } = {}) {
  const router = express.Router();
  router.post("/api/pdf", limiter, express.json({ limit: "4mb" }), async (req, res) => {
    const parsed = pdfRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "The document to export is missing or too large." });
    const origin = `${req.protocol}://${req.get("host")}`;
    const doc = buildPdfDocument({ ...parsed.data, origin });
    try {
      const timings = {};
      const pdf = await (render ?? renderPdf)(doc, origin, timings);
      res.set("Server-Timing", Object.entries(timings).map(([k, v]) => `${k};dur=${v}`).join(", "));
      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${parsed.data.title.replace(/[^a-z0-9-]+/gi, "-")}.pdf"`,
        "Cache-Control": "no-store",
      });
      res.send(Buffer.from(pdf));
    } catch (err) {
      console.error("PDF export failed", err);
      res.status(500).json({ error: "Could not create the PDF. Try again, or use Print and choose Save as PDF." });
    }
  });
  return router;
}

export async function renderPdf(doc, origin, timings = {}) {
  let t = Date.now();
  const lap = (name) => {
    timings[name] = Date.now() - t;
    t = Date.now();
  };
  const browser = await getBrowser();
  lap("browser");
  const page = await browser.newPage();
  try {
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const url = r.url();
      // Fonts arrive embedded as data URLs, so nothing else may load.
      if (url.startsWith("data:") || url === "about:blank") r.continue();
      else r.abort();
    });
    // Fonts are inline data URLs, so the page is complete once it has loaded.
    await page.setContent(doc, { waitUntil: "load", timeout: 25_000 });
    lap("content");
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    lap("pdf");
    return pdf;
  } finally {
    await page.close().catch(() => {});
  }
}
