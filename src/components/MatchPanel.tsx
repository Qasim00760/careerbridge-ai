import type { Analysis, Coverage } from "../types";

interface Props {
  analysis: Analysis;
  coverage?: Coverage;
  gaps: string[];
  warnings: string[];
  label: string;
}

export default function MatchPanel({ analysis, coverage, gaps, warnings, label }: Props) {
  return (
    <section className="match" aria-label="Job match">
      <div className="match-top">
        <div>
          <p className="match-role">
            {analysis.job_title || "Job"}
            {analysis.company && <span> at {analysis.company}</span>}
          </p>
          <p className="muted small">
            {analysis.seniority && `${analysis.seniority} level. `}
            {analysis.must_have.length} must have requirements found in the ad.
          </p>
        </div>
        {coverage && (
          <div className="score" aria-label={`${coverage.score} percent of job keywords used in the ${label}`}>
            <span className="score-num">{coverage.score}%</span>
            <span className="score-label">
              keywords in
              <br />
              the {label}
            </span>
          </div>
        )}
      </div>

      {coverage && (
        <div className="chips">
          {coverage.matched.map((k) => (
            <span className="chip hit" key={k} title="Used word for word">
              {k}
            </span>
          ))}
          {coverage.missing.map((k) => (
            <span className="chip miss" key={k} title="Not used">
              {k}
            </span>
          ))}
        </div>
      )}

      {(gaps.length > 0 || warnings.length > 0) && (
        <div className="notes">
          {warnings.map((w) => (
            <p className="note warn" key={w}>
              {w}
            </p>
          ))}
          {gaps.length > 0 && (
            <>
              <p className="notes-title">The job asks for things your profile does not show</p>
              <ul>
                {gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
