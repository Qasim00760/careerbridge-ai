import type { CoverLetter, Profile, Resume } from "../types";

export function contactLine(p: Profile): string {
  return [p.location, p.email, p.phone, p.links].filter(Boolean).join("  |  ");
}

export function resumeToPlainText(r: Resume, p: Profile): string {
  const out = [p.fullName.toUpperCase(), r.headline, contactLine(p), "", "SUMMARY", r.summary, "", "SKILLS", r.skills.join(", "), "", "EXPERIENCE"];
  for (const e of r.experience) {
    out.push(`${e.role}, ${e.company}${e.location ? `, ${e.location}` : ""}${e.dates ? `  (${e.dates})` : ""}`);
    for (const b of e.bullets) out.push(`- ${b}`);
    out.push("");
  }
  out.push("EDUCATION");
  for (const e of r.education) {
    out.push(`${e.degree}, ${e.institution}${e.dates ? `  (${e.dates})` : ""}`);
    if (e.details) out.push(e.details);
  }
  return out.join("\n").trim() + "\n";
}

export function coverLetterToPlainText(c: CoverLetter, p: Profile): string {
  return [contactLine(p), "", c.greeting, "", ...c.paragraphs.flatMap((x) => [x, ""]), c.closing, c.signature].join("\n").trim() + "\n";
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Split text into plain and keyword parts so matched keywords can be highlighted.
 * Longest keywords first, so "Power BI" wins over "BI".
 */
export function splitByKeywords(text: string, keywords: string[]): { text: string; hit: boolean }[] {
  const list = [...new Set(keywords.filter((k) => k.trim().length > 0))].sort((a, b) => b.length - a.length);
  if (!list.length) return [{ text, hit: false }];
  const re = new RegExp(`(?<![A-Za-z0-9])(${list.map(escapeRe).join("|")})(?![A-Za-z0-9#+])`, "gi");
  const parts: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), hit: false });
    parts.push({ text: m[0], hit: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts;
}
