import * as z from "zod";

const text = (max) => z.string().trim().max(max);

export const experienceSchema = z.object({
  role: text(120).min(1, "Job title is required"),
  company: text(120).min(1, "Company is required"),
  location: text(120).default(""),
  dates: text(80).default(""),
  description: text(2500).default(""),
});

export const educationSchema = z.object({
  degree: text(160).min(1, "Degree is required"),
  institution: text(160).min(1, "Institution is required"),
  dates: text(80).default(""),
  details: text(600).default(""),
});

export const profileSchema = z.object({
  fullName: text(100).min(2, "Full name is required"),
  email: text(120).default(""),
  phone: text(40).default(""),
  location: text(120).default(""),
  links: text(300).default(""),
  summary: text(1200).default(""),
  skills: text(1500).min(2, "Add at least one skill"),
  experience: z.array(experienceSchema).max(8).default([]),
  education: z.array(educationSchema).max(5).default([]),
});

export const TONES = ["formal", "friendly", "confident"];
export const CREATIVITY = { focused: 0.3, balanced: 0.7, creative: 1.0 };

/** Job analysis as returned by the model, also accepted back from the client to skip step 1. */
export const analysisSchema = z.object({
  job_title: z.string(),
  company: z.string(),
  seniority: z.string(),
  must_have: z.array(z.string()),
  nice_to_have: z.array(z.string()),
  keywords: z.array(z.string()),
  responsibilities: z.array(z.string()),
});

export const generateRequestSchema = z.object({
  profile: profileSchema,
  jobAd: text(12000).min(150, "Paste the full job advertisement (at least 150 characters)"),
  tone: z.enum(TONES).default("formal"),
  creativity: z.enum(Object.keys(CREATIVITY)).default("balanced"),
  parts: z.array(z.enum(["resume", "coverLetter"])).min(1).default(["resume", "coverLetter"]),
  analysis: analysisSchema.optional(),
});

const modelHint = z.string().max(80).optional();

export const analyzeRequestSchema = z.object({
  jobAd: generateRequestSchema.shape.jobAd,
  model: modelHint,
});

export const writeRequestSchema = z.object({
  part: z.enum(["resume", "coverLetter"]),
  profile: profileSchema,
  analysis: analysisSchema,
  tone: z.enum(TONES).default("formal"),
  creativity: z.enum(Object.keys(CREATIVITY)).default("balanced"),
  model: modelHint,
});

export const resumeSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  skills: z.array(z.string()),
  experience: z.array(
    z.object({
      role: z.string(),
      company: z.string(),
      location: z.string(),
      dates: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      degree: z.string(),
      institution: z.string(),
      dates: z.string(),
      details: z.string(),
    }),
  ),
  keywords_used: z.array(z.string()),
  gaps: z.array(z.string()),
});

export const coverLetterSchema = z.object({
  greeting: z.string(),
  paragraphs: z.array(z.string()),
  closing: z.string(),
  signature: z.string(),
});

/** JSON Schema sent to Gemini so every answer has the same shape. */
export const jsonSchemas = {
  analysis: z.toJSONSchema(analysisSchema),
  resume: z.toJSONSchema(resumeSchema),
  coverLetter: z.toJSONSchema(coverLetterSchema),
};
