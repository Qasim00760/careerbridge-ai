import { contactLine } from "../lib/text";
import type { CoverLetter, Profile, Resume } from "../types";
import Marked from "./Marked";

export function ResumeDoc({ resume, profile, keywords }: { resume: Resume; profile: Profile; keywords: string[] }) {
  return (
    <article className="page resume" aria-label="Resume">
      <header className="r-head">
        <h1>{profile.fullName}</h1>
        <p className="r-headline">{resume.headline}</p>
        <p className="r-contact">{contactLine(profile)}</p>
      </header>

      <section>
        <h2>Summary</h2>
        <p>
          <Marked text={resume.summary} keywords={keywords} />
        </p>
      </section>

      <section>
        <h2>Skills</h2>
        <p className="r-skills">
          {resume.skills.map((s, i) => (
            <span key={i}>
              <Marked text={s} keywords={keywords} />
              {i < resume.skills.length - 1 && <span className="sep"> / </span>}
            </span>
          ))}
        </p>
      </section>

      <section>
        <h2>Experience</h2>
        {resume.experience.map((e, i) => (
          <div className="r-job" key={i}>
            <div className="r-job-head">
              <p>
                <strong>{e.role}</strong>, {e.company}
                {e.location && <span className="muted">, {e.location}</span>}
              </p>
              <p className="r-dates">{e.dates}</p>
            </div>
            <ul>
              {e.bullets.map((b, j) => (
                <li key={j}>
                  <Marked text={b} keywords={keywords} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section>
        <h2>Education</h2>
        {resume.education.map((e, i) => (
          <div className="r-job" key={i}>
            <div className="r-job-head">
              <p>
                <strong>{e.degree}</strong>, {e.institution}
              </p>
              <p className="r-dates">{e.dates}</p>
            </div>
            {e.details && <p className="r-detail">{e.details}</p>}
          </div>
        ))}
      </section>
    </article>
  );
}

export function CoverLetterDoc({ letter, profile, keywords }: { letter: CoverLetter; profile: Profile; keywords: string[] }) {
  return (
    <article className="page letter" aria-label="Cover letter">
      <header className="l-head">
        <p className="l-name">{profile.fullName}</p>
        <p className="r-contact">{contactLine(profile)}</p>
        <p className="l-date">{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      </header>
      <p>{letter.greeting}</p>
      {letter.paragraphs.map((p, i) => (
        <p key={i}>
          <Marked text={p} keywords={keywords} />
        </p>
      ))}
      <p className="l-close">
        {letter.closing}
        <br />
        {letter.signature}
      </p>
    </article>
  );
}
