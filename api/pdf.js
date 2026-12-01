// Vercel serverless entry for PDF export. Kept apart from the main API because it bundles Chromium.
import express from "express";
import { pdfRoute } from "../server/pdf.js";

const app = express();
app.set("trust proxy", true);
app.use(pdfRoute());

export default app;
