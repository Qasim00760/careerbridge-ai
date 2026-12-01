import type { ReactNode } from "react";
import { TEMPLATES, type Template } from "../templates";

const THUMB_SCALE = 0.16;

/** A row of real, scaled down previews so people pick a design by looking at it. */
export default function TemplatePicker({
  value,
  onChange,
  render,
}: {
  value: string;
  onChange: (id: string) => void;
  render: (t: Template) => ReactNode;
}) {
  return (
    <div className="picker" role="radiogroup" aria-label="Resume design">
      {TEMPLATES.map((t) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === t.id}
          key={t.id}
          className="thumb"
          onClick={() => onChange(t.id)}
          title={`${t.name}: ${t.bestFor}`}
        >
          <span className="thumb-frame" aria-hidden="true">
            <span className="thumb-inner" style={{ transform: `scale(${THUMB_SCALE})` }}>
              {render(t)}
            </span>
          </span>
          <span className="thumb-name">{t.name}</span>
        </button>
      ))}
    </div>
  );
}
