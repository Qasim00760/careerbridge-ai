# Example Results

Three runs of the live app on 1 December 2026, one for each sample in `samples.json`. Each folder entry has the raw JSON the API returned (with the app's checks re-run by `node scripts/render-examples.js`) and a readable Markdown copy.

The profiles and companies are fictional. The job ads are written in the style of real Pakistani job postings.

| Sample | Tone | Model | Resume keywords | App warnings |
|---|---|---|---|---|
| [Junior Data Analyst](results/data-analyst.md) | Formal | gemini-3.6-flash | 57% | 1 |
| [Frontend Developer](results/frontend-dev.md) | Friendly | gemini-3.6-flash | 47% | 0 |
| [Digital Marketing Executive](results/marketing.md) | Confident | Groq gpt-oss-120b (Gemini was busy) | 58% | 2 |

## Manual review

I read every line against the candidate's profile.

**Junior Data Analyst.** Employers, dates and education match the profile. All bullets restate facts the candidate gave, including the numbers (5 cities, 60 students). The cover letter says presenting weekly "strengthened my verbal and written communication skills", which the profile does not say; the app flagged "written communication". Missing keywords (Tableau, DAX, Git) were correctly left out and listed as gaps.

**Frontend Developer.** No invented employers, tools or numbers; the 40% load time figure comes from the profile. "Accessible" and WCAG were not claimed, and the gaps list names them. The friendly tone is only slightly warmer than formal; tone control is weaker than the prompt asks for.

**Digital Marketing Executive.** This run fell back to Groq because Gemini was overloaded. It is the weakest result: the bullet "Managed daily community interaction on Instagram and Facebook" and the phrases "handling keyword selection", "shared insights with the marketing team" and "through organic content strategy" are not in the profile. The app flagged ROAS and "paid campaigns" but cannot detect a whole invented sentence. Employers, dates and education were still correct because the server copies them from the profile.

## What this shows

- Copying employers, dates and education from the profile in code stopped the model from changing them. An earlier run had invented an education detail before that guard existed.
- Keyword and number checks catch invented tools and figures, but not invented activities written in plain words. A human must read the result before sending it, and the app says so under every document.
- Low keyword scores are honest: they mean the candidate lacks those skills, not that the writing is weak.
