export type Layout = "single" | "sidebar-left" | "sidebar-right" | "band";

export interface Template {
  id: string;
  name: string;
  layout: Layout;
  /** Short note shown in the picker. */
  bestFor: string;
  /** Swatch colours for the picker thumbnail. */
  swatch: [string, string];
  /** Brand colours the user can switch to. The first is the design's own. */
  colors: string[];
}

const DARK = ["#1b2a4a", "#0e5e5d", "#2f6b4f", "#5b2a86", "#7a1f3d", "#333333"];

export const TEMPLATES: Template[] = [
  { id: "classic", name: "Classic", layout: "single", bestFor: "Any job, safest for ATS", swatch: ["#14213d", "#ffffff"], colors: ["#14213d", "#0e5e5d", "#2f6b4f", "#7a1f3d", "#5b2a86", "#333333"] },
  { id: "navy-sidebar", name: "Navy Sidebar", layout: "sidebar-left", bestFor: "Corporate and office roles", swatch: ["#1b2a4a", "#e7ecf5"], colors: DARK },
  { id: "minimal", name: "Clean Minimal", layout: "single", bestFor: "Design, research, consulting", swatch: ["#2d2d2d", "#f4f4f4"], colors: ["#2d2d2d", "#1b2a4a", "#0e5e5d", "#7a1f3d", "#5b4bdb", "#b45309"] },
  { id: "executive", name: "Executive", layout: "single", bestFor: "Senior and management roles", swatch: ["#a67c2e", "#1f1f1f"], colors: ["#a67c2e", "#1b2a4a", "#7a1f3d", "#2f6b4f", "#555555", "#8a5a44"] },
  { id: "coral", name: "Coral Creative", layout: "band", bestFor: "Marketing, media, creative", swatch: ["#e4572e", "#fff4f0"], colors: ["#e4572e", "#0e7c7b", "#5b4bdb", "#d63384", "#2563eb", "#15803d"] },
  { id: "timeline", name: "Timeline", layout: "single", bestFor: "Steady career progression", swatch: ["#5b4bdb", "#efedff"], colors: ["#5b4bdb", "#0e7c7b", "#e4572e", "#2563eb", "#be185d", "#15803d"] },
  { id: "sage", name: "Sage Split", layout: "sidebar-right", bestFor: "Education, health, NGOs", swatch: ["#2f6b4f", "#eef3ee"], colors: ["#2f6b4f", "#1b2a4a", "#7a1f3d", "#0e5e5d", "#8a5a44", "#5b2a86"] },
  { id: "tech", name: "Tech Dark", layout: "band", bestFor: "Software and data jobs", swatch: ["#0f172a", "#22c55e"], colors: ["#22c55e", "#38bdf8", "#f59e0b", "#a78bfa", "#f472b6", "#2dd4bf"] },
  { id: "elegant", name: "Burgundy Elegant", layout: "single", bestFor: "Law, finance, hospitality", swatch: ["#7a1f3d", "#fbf6f7"], colors: ["#7a1f3d", "#1b2a4a", "#2f6b4f", "#a67c2e", "#5b2a86", "#333333"] },
  { id: "bold", name: "Bold Statement", layout: "single", bestFor: "Sales and startups", swatch: ["#111111", "#facc15"], colors: ["#facc15", "#fb923c", "#4ade80", "#38bdf8", "#f472b6", "#c084fc"] },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
