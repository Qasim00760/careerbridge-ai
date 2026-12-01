import { useEffect, useRef, useState } from "react";
import samples from "../examples/samples.json";
import { CoverLetterDoc, ResumeDoc } from "./components/Documents";
import MatchPanel from "./components/MatchPanel";
import ProfileForm from "./components/ProfileForm";
import ScaledPage from "./components/ScaledPage";
import TemplatePicker from "./components/TemplatePicker";
import { templateById } from "./templates";
import { buildExportCss } from "./lib/exportCss";
import { preparePhoto } from "./lib/photo";
import { coverLetterToPlainText, downloadText, resumeToPlainText, slug } from "./lib/text";
import { emptyProfile, type Creativity, type GenerateResult, type Profile, type Tone } from "./types";

type Tab = "resume" | "coverLetter";
const DRAFT_KEY = "careerbridge-draft-v1";

const TONES: { id: Tone; label: string; hint: string }[] = [
  { id: "formal", label: "Formal", hint: "Banks, government, large companies" },
  { id: "friendly", label: "Friendly", hint: "Startups, agencies, small teams" },
  { id: "confident", label: "Confident", hint: "Sales and senior roles" },
];
const CREATIVITY: { id: Creativity; label: string }[] = [
  { id: "focused", label: "Close to my words" },
  { id: "balanced", label: "Balanced" },
  { id: "creative", label: "More creative" },
];

function loadDraft(): { profile: Profile; jobAd: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage is optional */
  }
}

export default function App() {
  const draft = useRef(loadDraft()).current;
  const [profile, setProfile] = useState<Profile>(draft?.profile ?? emptyProfile());
  const [jobAd, setJobAd] = useState(draft?.jobAd ?? "");
  const [tone, setTone] = useState<Tone>("formal");
  const [creativity, setCreativity] = useState<Creativity>("balanced");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [usedProfile, setUsedProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("resume");
  const [busy, setBusy] = useState<null | "all" | Tab>(null);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [highlight, setHighlight] = useState(true);
  const [templateId, setTemplateId] = useState(() => {
    try {
      return localStorage.getItem("careerbridge-template") ?? "classic";
    } catch {
      return "classic";
    }
  });
  const [pdfBusy, setPdfBusy] = useState(false);
  const template = templateById(templateId);
  const [colors, setColors] = useState<Record<string, string>>(() => readStored("careerbridge-colors", {}));
  const [photo, setPhoto] = useState<string | undefined>(() => readStored("careerbridge-photo", undefined));
  const lookFor = (id: string) => ({ color: colors[id], photo });
  const look = lookFor(template.id);

  function chooseColor(color: string) {
    const next = { ...colors, [template.id]: color };
    if (color === template.colors[0]) delete next[template.id];
    setColors(next);
    writeStored("careerbridge-colors", next);
  }

  async function addPhoto(file: File) {
    try {
      const data = await preparePhoto(file);
      setPhoto(data);
      writeStored("careerbridge-photo", data);
    } catch (err) {
      setError({ message: (err as Error).message });
    }
  }

  function removePhoto() {
    setPhoto(undefined);
    writeStored("careerbridge-photo", undefined);
  }

  function chooseTemplate(id: string) {
    setTemplateId(id);
    try {
      localStorage.setItem("careerbridge-template", id);
    } catch {
      /* storage is optional */
    }
  }
  const [copied, setCopied] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ profile, jobAd }));
    } catch {
      /* private mode or storage full: drafts are a convenience only */
    }
  }, [profile, jobAd]);

  function loadSample(id: string) {
    const s = samples.find((x) => x.id === id);
    if (!s) return;
    setProfile(structuredClone(s.profile) as Profile);
    setJobAd(s.jobAd);
    setResult(null);
    setError(null);
  }

  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ error: res.status === 504 ? "The server took too long. Try again." : "The server sent an unexpected answer." }));
    if (!res.ok) throw Object.assign(new Error(data.error), { field: data.field });
    return data as T;
  }

  type WriteResult = Omit<GenerateResult, "analysis">;
  const modelRef = useRef("");

  async function generate(parts: Tab[]) {
    setBusy(parts.length === 2 ? "all" : parts[0]);
    setError(null);
    const reuse = result && parts.length === 1 ? result.analysis : undefined;
    try {
      let analysis = reuse;
      if (!analysis) {
        setStage("Reading the job ad");
        const a = await post<{ analysis: GenerateResult["analysis"]; model: string }>("/api/analyze", { jobAd, model: modelRef.current || undefined });
        analysis = a.analysis;
        modelRef.current = a.model;
      }
      setStage(parts.length === 2 ? "Writing your resume and cover letter" : "Rewriting");
      const written = await Promise.all(parts.map((part) => post<WriteResult>("/api/write", { part, profile, analysis, tone, creativity, model: modelRef.current || undefined })));
      const pick = (part: Tab) => written[parts.indexOf(part)];
      const r = pick("resume");
      const c = pick("coverLetter");
      setResult((prev) => {
        const base = reuse && prev ? prev : null;
        return {
          analysis: analysis!,
          resume: r ? r.resume : (base?.resume ?? null),
          coverLetter: c ? c.coverLetter : (base?.coverLetter ?? null),
          checks: {
            resumeWarnings: r ? r.checks.resumeWarnings : (base?.checks.resumeWarnings ?? []),
            coverLetterWarnings: c ? c.checks.coverLetterWarnings : (base?.checks.coverLetterWarnings ?? []),
            resumeKeywords: r ? r.checks.resumeKeywords : base?.checks.resumeKeywords,
            coverLetterKeywords: c ? c.checks.coverLetterKeywords : base?.checks.coverLetterKeywords,
            coverLetterWords: c ? c.checks.coverLetterWords : base?.checks.coverLetterWords,
          },
          meta: { ...written[written.length - 1].meta, ms: Math.max(...written.map((w) => w.meta.ms)) },
        };
      });
      setUsedProfile(profile);
      if (!reuse) setTab("resume");
      if (window.matchMedia("(max-width: 980px)").matches)
        requestAnimationFrame(() => workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      const e = err as Error & { field?: string };
      setError({ message: e.message || "Could not reach the server. Check your connection.", field: e.field });
    } finally {
      setBusy(null);
    }
  }

  const doc = result && usedProfile ? (tab === "resume" ? result.resume : result.coverLetter) : null;
  const keywords = highlight && result ? result.analysis.keywords : [];

  function plainText() {
    if (!result || !usedProfile) return "";
    return tab === "resume" && result.resume
      ? resumeToPlainText(result.resume, usedProfile)
      : result.coverLetter
        ? coverLetterToPlainText(result.coverLetter, usedProfile)
        : "";
  }

  function fileBase() {
    const what = tab === "resume" ? "resume" : "cover-letter";
    return `${slug(usedProfile?.fullName ?? "")}-${what}-${slug(result?.analysis.job_title ?? "")}`;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError({ message: "Your browser blocked copying. Use Download .txt instead." });
    }
  }

  /** Send the page as shown (without keyword marks) to the server, which returns a real text PDF. */
  async function downloadPdf() {
    const pageEl = document.querySelector("#doc-page .page");
    if (!pageEl) return;
    setPdfBusy(true);
    setError(null);
    try {
      const clone = pageEl.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("mark").forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? "")));
      const css = await buildExportCss(pageEl);
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html: clone.outerHTML, css, title: fileBase() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not create the PDF.");
      }
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: `${fileBase()}.pdf` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError({ message: (err as Error).message });
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span>
            CareerBridge <em>AI</em>
          </span>
        </div>
        <p className="tagline">A resume and cover letter written for the job you are applying to.</p>
      </header>

      <main className="layout">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            generate(["resume", "coverLetter"]);
          }}
        >
          <div className="samples">
            <span>Try a sample:</span>
            {samples.map((s) => (
              <button type="button" key={s.id} className="btn-chip" onClick={() => loadSample(s.id)}>
                {s.label}
              </button>
            ))}
          </div>

          <h2 className="step">
            <span>1</span> Your details
          </h2>
          <ProfileForm
            profile={profile}
            onChange={setProfile}
            invalidField={error?.field}
            photo={photo}
            onPhotoFile={addPhoto}
            onPhotoRemove={removePhoto}
          />

          <h2 className="step">
            <span>2</span> The job
          </h2>
          <div className="field">
            <label htmlFor="jobAd">
              Job advertisement<span className="req"> required</span>
            </label>
            <textarea
              id="jobAd"
              rows={10}
              value={jobAd}
              aria-invalid={error?.field === "jobAd" || undefined}
              onChange={(e) => setJobAd(e.target.value)}
              placeholder="Paste the full job ad: title, company, responsibilities and requirements."
            />
            <p className="hint">{jobAd.trim().length} characters. Paste the whole ad, not just the title.</p>
          </div>

          <h2 className="step">
            <span>3</span> Style
          </h2>
          <div className="field">
            <span className="label" id="tone-label">
              Tone
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="tone-label">
              {TONES.map((t) => (
                <button type="button" role="radio" aria-checked={tone === t.id} key={t.id} onClick={() => setTone(t.id)} title={t.hint}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="hint">{TONES.find((t) => t.id === tone)?.hint}</p>
          </div>
          <div className="field">
            <span className="label" id="cr-label">
              Wording
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="cr-label">
              {CREATIVITY.map((c) => (
                <button type="button" role="radio" aria-checked={creativity === c.id} key={c.id} onClick={() => setCreativity(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="submit-bar">
            <button className="btn-primary" type="submit" disabled={busy !== null}>
              {busy === "all" ? "Writing..." : result ? "Write both again" : "Write my resume and cover letter"}
            </button>
            {error && !result && (
              <p className="error" role="alert">
                {error.message}
              </p>
            )}
          </div>
        </form>

        <section className="workspace" ref={workspaceRef} aria-live="polite" aria-busy={busy !== null}>
          {!result && !busy && (
            <div className="empty">
              <div className="ghost" aria-hidden="true">
                <span className="g-name" />
                <span className="g-line short" />
                <span className="g-rule" />
                <span className="g-line">
                  Built <mark>Power BI</mark> dashboards and wrote <mark>SQL</mark> queries
                </span>
                <span className="g-line">
                  Led <mark>data cleaning</mark> for the sales team
                </span>
                <span className="g-line faint" />
                <span className="g-line faint short" />
              </div>
              <h2>Your documents appear here</h2>
              <p>
                Fill in your details, paste a job ad and press <strong>Write my resume and cover letter</strong>. The app reads the ad,
                picks the keywords the employer's software looks for, and writes both documents around your real experience.
              </p>
              <p className="muted small">Your details are sent to Google Gemini only to write the documents and are not stored by this app. Your draft stays in this browser.</p>
            </div>
          )}

          {busy === "all" && (
            <div className="empty loading">
              <div className="bar" aria-hidden="true" />
              <p>{stage}...</p>
              <p className="muted small">This usually takes under a minute. The free Gemini tier can be slower at busy times.</p>
            </div>
          )}

          {result && usedProfile && busy !== "all" && (
            <>
              <div className="toolbar">
                <div className="tabs" role="tablist">
                  <button role="tab" aria-selected={tab === "resume"} onClick={() => setTab("resume")}>
                    Resume
                  </button>
                  <button role="tab" aria-selected={tab === "coverLetter"} onClick={() => setTab("coverLetter")}>
                    Cover letter
                  </button>
                </div>
                <div className="actions">
                  <label className="toggle">
                    <input type="checkbox" checked={highlight} onChange={(e) => setHighlight(e.target.checked)} />
                    Mark keywords
                  </label>
                  <button className="btn-ghost" onClick={() => generate([tab])} disabled={busy !== null}>
                    {busy === tab ? "Rewriting..." : `Try again (${tone})`}
                  </button>
                  <button className="btn-ghost" onClick={copy}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <button className="btn-ghost" onClick={() => downloadText(`${fileBase()}.txt`, plainText())}>
                    Download .txt
                  </button>
                  <button className="btn-dark" onClick={downloadPdf} disabled={pdfBusy}>
                    {pdfBusy ? "Making PDF..." : "Download PDF"}
                  </button>
                </div>
              </div>

              <MatchPanel
                analysis={result.analysis}
                coverage={tab === "resume" ? result.checks.resumeKeywords : result.checks.coverLetterKeywords}
                gaps={tab === "resume" ? (result.resume?.gaps ?? []) : []}
                warnings={tab === "resume" ? result.checks.resumeWarnings : result.checks.coverLetterWarnings}
                label={tab === "resume" ? "resume" : "letter"}
              />

              {error && busy === null && (
                <p className="error inline" role="alert">
                  {error.message}
                </p>
              )}

              <div className="design-head">
                <p>
                  <strong>Design:</strong> {template.name} <span className="muted">({template.bestFor})</span>
                </p>
                <div className="swatches" role="radiogroup" aria-label="Colour">
                  <span className="muted small">Colour</span>
                  {template.colors.map((c, i) => (
                    <button
                      type="button"
                      role="radio"
                      key={c}
                      aria-checked={(colors[template.id] ?? template.colors[0]) === c}
                      aria-label={i === 0 ? `Original colour ${c}` : `Colour ${c}`}
                      className="swatch"
                      style={{ background: c }}
                      onClick={() => chooseColor(c)}
                    />
                  ))}
                </div>
              </div>
              <TemplatePicker
                value={template.id}
                onChange={chooseTemplate}
                render={(t) =>
                  tab === "resume" && result.resume ? (
                    <ResumeDoc resume={result.resume} profile={usedProfile} keywords={[]} template={t} look={lookFor(t.id)} />
                  ) : result.coverLetter ? (
                    <CoverLetterDoc
                      letter={result.coverLetter}
                      profile={usedProfile}
                      keywords={[]}
                      template={t}
                      look={lookFor(t.id)}
                      headline={result.resume?.headline ?? result.analysis.job_title}
                    />
                  ) : null
                }
              />

              <div className={`sheet ${busy === tab ? "dim" : ""}`}>
                <ScaledPage id="doc-page">
                  {doc && tab === "resume" && result.resume && (
                    <ResumeDoc resume={result.resume} profile={usedProfile} keywords={keywords} template={template} look={look} />
                  )}
                  {doc && tab === "coverLetter" && result.coverLetter && (
                    <CoverLetterDoc
                      letter={result.coverLetter}
                      profile={usedProfile}
                      keywords={keywords}
                      template={template}
                      look={look}
                      headline={result.resume?.headline ?? result.analysis.job_title}
                    />
                  )}
                </ScaledPage>
              </div>
              <p className="meta muted small">
                Written by {result.meta.model || "Gemini"}, tone {result.meta.tone}, temperature {result.meta.temperature}.
                {tab === "coverLetter" && result.checks.coverLetterWords ? ` ${result.checks.coverLetterWords} words.` : ""} Read it
                through before you send it.
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
