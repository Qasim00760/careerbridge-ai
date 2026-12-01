# How CareerBridge AI Works

Each request makes three model calls. The prompts are plain text files in `prompts/`, so they can be read and changed without touching code.

1. **Read the job ad** (`analyze_job_prompt.txt`, temperature 0.2). The model extracts the title, company, must have and nice to have requirements, and the keywords an applicant tracking system would scan for, copied exactly as written in the ad.
2. **Write the resume** (`resume_prompt.txt`) and **the cover letter** (`cover_letter_prompt.txt`) in parallel, at the temperature the user picks: 0.3, 0.7 or 1.0.

Gemini answers first. If it is out of free quota or overloaded, the same request goes to Groq, and Gemini is skipped for a minute so the next requests do not wait on it. The page shows which model wrote the documents.

Prompting techniques used:

| Technique | Where |
|---|---|
| System prompt kept separate from user input | `system.txt` holds the rules; profile and job ad are wrapped in `<profile>` and `<job_ad>` tags and treated as data |
| Role prompting | The model acts as a senior career coach and ATS specialist |
| Few shot prompting | `few_shot_resume.txt` shows one rewritten job with keywords used word for word |
| Step by step planning | Each prompt asks the model to map requirements to evidence before writing |
| Fixed output shape | Gemini returns JSON that matches a schema; Zod validates it again on the server |
| Temperature control | Low for extraction, user chosen for writing |

After writing, the server checks every result without another model call:

- **Keyword coverage**: which job keywords appear word for word in the resume and in the letter. Matched keywords are marked in the document.
- **Placeholders and length**: text such as `[Company]`, and letters under 150 or over 450 words.
- **Unsupported numbers and tools**: figures, and job keywords such as "Google Analytics 4", that appear in the output but not in the profile.
- **Gaps**: requirements the profile does not support are listed as advice, not written into the resume.

Employers, job titles, dates, locations and education are copied from the profile by the server after the model answers, so the model can reword bullets but cannot change the record.

The user can switch tone (formal, friendly, confident) and rewrite one document without reading the job ad again.

## Example Results

[`examples/`](examples/README.md) has three real runs (data analyst, frontend developer, digital marketing) with the raw output, the app's checks, and a line by line review against each profile. In short: Gemini kept to the facts in two of three cases; the Groq fallback run added activities the candidate never mentioned, which is why the app copies employers, dates and education from the profile in code and asks the user to read every document before sending it.

## Designs and PDF Export

There are 10 resume designs, each with its own layout, colours and fonts: Classic, Navy Sidebar, Clean Minimal, Executive, Coral Creative, Timeline, Sage Split, Tech Dark, Burgundy Elegant and Bold Statement. The picker shows each design with the user's own content, and the cover letter follows the chosen design. Each design has six colours, built from one CSS variable (`--brand`) with tints mixed by `color-mix`, so every colour is tested with the same layout. An optional photo is cropped to a square and shrunk to 320 px in the browser before it is placed on the page, which keeps the PDF small; it is stored only in the browser and never sent to the AI.

**Download PDF** sends the page as shown to `/api/pdf`, where headless Chromium (`puppeteer-core` with `@sparticuz/chromium`) prints it to an A4 PDF with real, selectable text that applicant tracking systems can read. The fonts the page uses are embedded in the request, so the renderer loads nothing from the network, and JavaScript is turned off while it renders. For local PDF export on Windows or macOS, set `CHROME_PATH` to your Chrome or Edge executable. Copy and plain text download are also available.
