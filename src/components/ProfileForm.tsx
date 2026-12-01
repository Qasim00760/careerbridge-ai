import type { ReactNode } from "react";
import { emptyEducation, emptyExperience, type Education, type Experience, type Profile } from "../types";

interface Props {
  profile: Profile;
  onChange: (p: Profile) => void;
  invalidField?: string;
  photo?: string;
  onPhotoFile: (file: File) => void;
  onPhotoRemove: () => void;
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  name: string;
  invalid?: boolean;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  hint?: string;
  required?: boolean;
  type?: string;
}) {
  const id = `f-${props.name}`;
  const common = {
    id,
    value: props.value,
    placeholder: props.placeholder,
    "aria-invalid": props.invalid || undefined,
    onChange: (e: { target: { value: string } }) => props.onChange(e.target.value),
  };
  return (
    <div className="field">
      <label htmlFor={id}>
        {props.label}
        {props.required && <span className="req"> required</span>}
      </label>
      {props.multiline ? <textarea rows={props.rows ?? 4} {...common} /> : <input type={props.type ?? "text"} {...common} />}
      {props.hint && <p className="hint">{props.hint}</p>}
    </div>
  );
}

function Group({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <fieldset className="group">
      <legend>{title}</legend>
      {children}
      {action}
    </fieldset>
  );
}

export default function ProfileForm({ profile, onChange, invalidField, photo, onPhotoFile, onPhotoRemove }: Props) {
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => onChange({ ...profile, [k]: v });
  const bad = (f: string) => invalidField === `profile.${f}`;

  const setExp = (i: number, patch: Partial<Experience>) =>
    set("experience", profile.experience.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const setEdu = (i: number, patch: Partial<Education>) =>
    set("education", profile.education.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  return (
    <>
      <Group title="About you">
        <Field name="fullName" label="Full name" required value={profile.fullName} onChange={(v) => set("fullName", v)} invalid={bad("fullName")} />
        <div className="row2">
          <Field name="email" label="Email" type="email" value={profile.email} onChange={(v) => set("email", v)} />
          <Field name="phone" label="Phone" value={profile.phone} onChange={(v) => set("phone", v)} />
        </div>
        <div className="row2">
          <Field name="location" label="City, country" value={profile.location} onChange={(v) => set("location", v)} />
          <Field name="links" label="LinkedIn or portfolio" value={profile.links} onChange={(v) => set("links", v)} />
        </div>
        <div className="field photo-field">
          <span className="label">Photo</span>
          <div className="photo-row">
            {photo ? <img src={photo} alt="Your photo" className="photo-preview" /> : <span className="photo-empty" aria-hidden="true" />}
            <label className="btn-ghost file-btn">
              {photo ? "Change photo" : "Add a photo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onPhotoFile(file);
                  e.target.value = "";
                }}
              />
            </label>
            {photo && (
              <button type="button" className="btn-link danger" onClick={onPhotoRemove}>
                Remove
              </button>
            )}
          </div>
          <p className="hint">Optional. Common for jobs in Pakistan and the Gulf; leave it out for the UK, US and Canada. It stays in your browser.</p>
        </div>
        <Field
          name="skills"
          label="Skills"
          required
          multiline
          rows={2}
          value={profile.skills}
          onChange={(v) => set("skills", v)}
          invalid={bad("skills")}
          placeholder="Python, SQL, Power BI, communication"
          hint="Separate with commas. List everything you can honestly do."
        />
        <Field
          name="summary"
          label="A line about you"
          multiline
          rows={2}
          value={profile.summary}
          onChange={(v) => set("summary", v)}
          placeholder="Optional. What you are good at and what you want next."
        />
      </Group>

      <Group
        title="Experience"
        action={
          profile.experience.length < 8 && (
            <button type="button" className="btn-link" onClick={() => set("experience", [...profile.experience, emptyExperience()])}>
              Add another job
            </button>
          )
        }
      >
        {profile.experience.map((e, i) => (
          <div className="entry" key={i}>
            <div className="entry-head">
              <span>Job {i + 1}</span>
              {profile.experience.length > 1 && (
                <button type="button" className="btn-link danger" onClick={() => set("experience", profile.experience.filter((_, j) => j !== i))}>
                  Remove
                </button>
              )}
            </div>
            <div className="row2">
              <Field name={`exp-role-${i}`} label="Job title" value={e.role} onChange={(v) => setExp(i, { role: v })} invalid={bad(`experience.${i}.role`)} />
              <Field name={`exp-company-${i}`} label="Company" value={e.company} onChange={(v) => setExp(i, { company: v })} invalid={bad(`experience.${i}.company`)} />
            </div>
            <div className="row2">
              <Field name={`exp-loc-${i}`} label="Location" value={e.location} onChange={(v) => setExp(i, { location: v })} />
              <Field name={`exp-dates-${i}`} label="Dates" value={e.dates} onChange={(v) => setExp(i, { dates: v })} placeholder="Mar 2023 to Present" />
            </div>
            <Field
              name={`exp-desc-${i}`}
              label="What you did"
              multiline
              rows={4}
              value={e.description}
              onChange={(v) => setExp(i, { description: v })}
              placeholder="Plain words are fine. Include tools you used and any numbers you know."
            />
          </div>
        ))}
      </Group>

      <Group
        title="Education"
        action={
          profile.education.length < 5 && (
            <button type="button" className="btn-link" onClick={() => set("education", [...profile.education, emptyEducation()])}>
              Add another
            </button>
          )
        }
      >
        {profile.education.map((e, i) => (
          <div className="entry" key={i}>
            {profile.education.length > 1 && (
              <div className="entry-head">
                <span>Education {i + 1}</span>
                <button type="button" className="btn-link danger" onClick={() => set("education", profile.education.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            )}
            <div className="row2">
              <Field name={`edu-degree-${i}`} label="Degree" value={e.degree} onChange={(v) => setEdu(i, { degree: v })} invalid={bad(`education.${i}.degree`)} />
              <Field name={`edu-inst-${i}`} label="Institution" value={e.institution} onChange={(v) => setEdu(i, { institution: v })} invalid={bad(`education.${i}.institution`)} />
            </div>
            <div className="row2">
              <Field name={`edu-dates-${i}`} label="Dates" value={e.dates} onChange={(v) => setEdu(i, { dates: v })} />
              <Field name={`edu-details-${i}`} label="Details" value={e.details} onChange={(v) => setEdu(i, { details: v })} placeholder="Project, grade, award" />
            </div>
          </div>
        ))}
      </Group>
    </>
  );
}
