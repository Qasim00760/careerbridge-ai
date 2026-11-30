export interface Experience {
  role: string;
  company: string;
  location: string;
  dates: string;
  description: string;
}

export interface Education {
  degree: string;
  institution: string;
  dates: string;
  details: string;
}

export interface Profile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  links: string;
  summary: string;
  skills: string;
  experience: Experience[];
  education: Education[];
}

export type Tone = "formal" | "friendly" | "confident";
export type Creativity = "focused" | "balanced" | "creative";

export interface Analysis {
  job_title: string;
  company: string;
  seniority: string;
  must_have: string[];
  nice_to_have: string[];
  keywords: string[];
  responsibilities: string[];
}

export interface Resume {
  headline: string;
  summary: string;
  skills: string[];
  experience: { role: string; company: string; location: string; dates: string; bullets: string[] }[];
  education: { degree: string; institution: string; dates: string; details: string }[];
  keywords_used: string[];
  gaps: string[];
}

export interface CoverLetter {
  greeting: string;
  paragraphs: string[];
  closing: string;
  signature: string;
}

export interface Coverage {
  matched: string[];
  missing: string[];
  score: number;
}

export interface GenerateResult {
  analysis: Analysis;
  resume: Resume | null;
  coverLetter: CoverLetter | null;
  checks: {
    resumeWarnings: string[];
    coverLetterWarnings: string[];
    resumeKeywords?: Coverage;
    coverLetterKeywords?: Coverage;
    coverLetterWords?: number;
  };
  meta: { model: string; tone: Tone; creativity: Creativity; temperature: number; ms: number };
}

export const emptyExperience = (): Experience => ({ role: "", company: "", location: "", dates: "", description: "" });
export const emptyEducation = (): Education => ({ degree: "", institution: "", dates: "", details: "" });
export const emptyProfile = (): Profile => ({
  fullName: "",
  email: "",
  phone: "",
  location: "",
  links: "",
  summary: "",
  skills: "",
  experience: [emptyExperience()],
  education: [emptyEducation()],
});
