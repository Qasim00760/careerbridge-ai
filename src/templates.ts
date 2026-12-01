export type Layout = "single" | "sidebar-left" | "sidebar-right" | "band";

export interface Template {
  id: string;
  name: string;
  layout: Layout;
  /** Short note shown in the picker. */
  bestFor: string;
  /** Swatch colours for the picker thumbnail. */
  swatch: [string, string];
}

export const TEMPLATES: Template[] = [
  { id: "classic", name: "Classic", layout: "single", bestFor: "Any job, safest for ATS", swatch: ["#14213d", "#ffffff"] },
  { id: "navy-sidebar", name: "Navy Sidebar", layout: "sidebar-left", bestFor: "Corporate and office roles", swatch: ["#1b2a4a", "#e7ecf5"] },
  { id: "minimal", name: "Clean Minimal", layout: "single", bestFor: "Design, research, consulting", swatch: ["#2d2d2d", "#f4f4f4"] },
  { id: "executive", name: "Executive", layout: "single", bestFor: "Senior and management roles", swatch: ["#a67c2e", "#1f1f1f"] },
  { id: "coral", name: "Coral Creative", layout: "band", bestFor: "Marketing, media, creative", swatch: ["#e4572e", "#fff4f0"] },
  { id: "timeline", name: "Timeline", layout: "single", bestFor: "Steady career progression", swatch: ["#5b4bdb", "#efedff"] },
  { id: "sage", name: "Sage Split", layout: "sidebar-right", bestFor: "Education, health, NGOs", swatch: ["#2f6b4f", "#eef3ee"] },
  { id: "tech", name: "Tech Dark", layout: "band", bestFor: "Software and data jobs", swatch: ["#0f172a", "#22c55e"] },
  { id: "elegant", name: "Burgundy Elegant", layout: "single", bestFor: "Law, finance, hospitality", swatch: ["#7a1f3d", "#fbf6f7"] },
  { id: "bold", name: "Bold Statement", layout: "single", bestFor: "Sales and startups", swatch: ["#111111", "#facc15"] },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
