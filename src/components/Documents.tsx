import type { CSSProperties, ReactNode } from "react";
import type { Template } from "../templates";
import type { CoverLetter, Profile, Resume } from "../types";
import Marked from "./Marked";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

function Contact({ profile, stacked }: { profile: Profile; stacked?: boolean }) {
  const items = [profile.location, profile.email, profile.phone, profile.links].filter(Boolean);
  if (stacked)
    return (
      <ul className="d-contact stacked">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    );
  return (
    <p className="d-contact">
      {items.map((x, i) => (
        <span key={x}>
          {x}
          {i < items.length - 1 && <span className="d-dot"> | </span>}
        </span>
      ))}
    </p>
  );
}

function Section({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`d-section ${className}`}>
      <h2>
        <span>{title}</span>
      </h2>
      <div className="d-body">{children}</div>
    </section>
  );
}

export interface Look {
  /** Brand colour override, or undefined for the design's own colour. */
  color?: string;
  /** Photo as a data URL, or undefined for none. */
  photo?: string;
}

const lookStyle = (look?: Look) => (look?.color ? ({ "--brand": look.color } as CSSProperties) : undefined);

function Header({ profile, headline, inSidebar, photo }: { profile: Profile; headline: string; inSidebar?: boolean; photo?: string }) {
  return (
    <header className={`d-head${photo ? " has-photo" : ""}`}>
      {photo && <img className="d-photo" src={photo} alt="" />}
      <div className="d-avatar" aria-hidden="true">
        {initials(profile.fullName)}
      </div>
      <div className="d-id">
        <h1>{profile.fullName}</h1>
        <p className="d-headline">{headline}</p>
        {!inSidebar && <Contact profile={profile} />}
      </div>
    </header>
  );
}

export function ResumeDoc({
  resume,
  profile,
  keywords,
  template,
  look,
}: {
  resume: Resume;
  profile: Profile;
  keywords: string[];
  template: Template;
  look?: Look;
}) {
  const M = ({ t }: { t: string }) => <Marked text={t} keywords={keywords} />;

  const summary = (
    <Section title="Profile" className="s-summary">
      <p>
        <M t={resume.summary} />
      </p>
    </Section>
  );
  const skills = (
    <Section title="Skills" className="s-skills">
      <ul className="d-skills">
        {resume.skills.map((s) => (
          <li key={s}>
            <M t={s} />
          </li>
        ))}
      </ul>
    </Section>
  );
  const experience = (
    <Section title="Experience" className="s-exp">
      {resume.experience.map((e, i) => (
        <div className="d-item" key={i}>
          <div className="d-item-head">
            <p className="d-role">{e.role}</p>
            <p className="d-dates">{e.dates}</p>
          </div>
          <p className="d-org">
            {e.company}
            {e.location && <span className="d-loc">, {e.location}</span>}
          </p>
          <ul className="d-bullets">
            {e.bullets.map((b, j) => (
              <li key={j}>
                <M t={b} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
  const education = (
    <Section title="Education" className="s-edu">
      {resume.education.map((e, i) => (
        <div className="d-item" key={i}>
          <div className="d-item-head">
            <p className="d-role">{e.degree}</p>
            <p className="d-dates">{e.dates}</p>
          </div>
          <p className="d-org">{e.institution}</p>
          {e.details && <p className="d-detail">{e.details}</p>}
        </div>
      ))}
    </Section>
  );
  const contactBlock = (
    <Section title="Contact" className="s-contact">
      <Contact profile={profile} stacked />
    </Section>
  );

  const cls = `page resume tpl-${template.id} layout-${template.layout}`;

  if (template.layout === "sidebar-left" || template.layout === "sidebar-right") {
    const side = (
      <aside className="d-side">
        {template.layout === "sidebar-left" && <Header profile={profile} headline={resume.headline} inSidebar photo={look?.photo} />}
        {contactBlock}
        {skills}
        {education}
      </aside>
    );
    return (
      <article className={cls} aria-label="Resume" style={lookStyle(look)}>
        {template.layout === "sidebar-left" && side}
        <div className="d-main">
          {template.layout === "sidebar-right" && <Header profile={profile} headline={resume.headline} photo={look?.photo} />}
          {summary}
          {experience}
        </div>
        {template.layout === "sidebar-right" && side}
      </article>
    );
  }

  return (
    <article className={cls} aria-label="Resume" style={lookStyle(look)}>
      <Header profile={profile} headline={resume.headline} photo={look?.photo} />
      <div className="d-main">
        {summary}
        {skills}
        {experience}
        {education}
      </div>
    </article>
  );
}

export function CoverLetterDoc({
  letter,
  profile,
  keywords,
  template,
  headline,
  look,
}: {
  letter: CoverLetter;
  profile: Profile;
  keywords: string[];
  template: Template;
  headline: string;
  look?: Look;
}) {
  return (
    <article className={`page letter tpl-${template.id} layout-letter`} aria-label="Cover letter" style={lookStyle(look)}>
      <Header profile={profile} headline={headline} photo={look?.photo} />
      <div className="d-main d-letter">
        <p className="d-date">{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
        <p>{letter.greeting}</p>
        {letter.paragraphs.map((p, i) => (
          <p key={i}>
            <Marked text={p} keywords={keywords} />
          </p>
        ))}
        <p className="d-close">
          {letter.closing}
          <br />
          <strong>{letter.signature}</strong>
        </p>
      </div>
    </article>
  );
}
