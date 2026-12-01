# CareerBridge AI

A web app that reads a job advertisement and writes a resume and cover letter matched to that job, using only the facts the candidate enters. Built for job seekers who apply to many roles and for job boards, recruitment agencies and career coaches who prepare applications at volume.

## Live Demo

https://careerbridge-ai-delta.vercel.app

## Tech Stack

- Node.js and Express for the API
- Google Gemini through the `@google/genai` SDK, with JSON schema output
- Groq (`openai/gpt-oss-120b`) as the backup model when Gemini is out of quota or overloaded
- React, TypeScript and Vite for the web app
- Zod for request and response validation
- Vitest and Supertest for tests
- Puppeteer with serverless Chromium for PDF export
- Vercel for hosting (static site plus two serverless functions)

## Getting Started

```bash
git clone https://github.com/Qasim00760/careerbridge-ai.git
cd careerbridge-ai
npm install
cp .env.example .env        # then put your Gemini key in .env
npm run dev                 # web app on http://localhost:5173, API on port 3001
```

Other commands:

```bash
npm test                    # unit and API tests, no API key needed
npm run build && npm start  # production build served by Express on port 3001
```

## Environment Variables

| Key | Example | Required |
|---|---|---|
| `GEMINI_API_KEY` | `AIza...` from [Google AI Studio](https://aistudio.google.com/apikey) | At least one of the two keys |
| `GROQ_API_KEY` | `gsk_...` from [Groq Console](https://console.groq.com/keys) | At least one of the two keys |
| `GEMINI_MODEL` | `gemini-3.6-flash` (empty picks the newest Flash model) | No |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | No |
| `PORT` | `3001` | No |
| `CHROME_PATH` | `C:\Program Files\Google\Chrome\Application\chrome.exe` | Only for local PDF export outside Linux |

## Screenshots

![Resume tailored to a Junior Data Analyst job in the Navy Sidebar design, with matched keywords marked](docs/screenshots/app.png)

## How It Works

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

There are 10 resume designs, each with its own layout, colours and fonts: Classic, Navy Sidebar, Clean Minimal, Executive, Coral Creative, Timeline, Sage Split, Tech Dark, Burgundy Elegant and Bold Statement. The picker shows each design with the user's own content, and the cover letter follows the chosen design.

**Download PDF** sends the page as shown to `/api/pdf`, where headless Chromium (`puppeteer-core` with `@sparticuz/chromium`) prints it to an A4 PDF with real, selectable text that applicant tracking systems can read. The fonts the page uses are embedded in the request, so the renderer loads nothing from the network, and JavaScript is turned off while it renders. For local PDF export on Windows or macOS, set `CHROME_PATH` to your Chrome or Edge executable. Copy and plain text download are also available.

## Project Structure

```
api/index.js           Vercel serverless entry for the Express app
server/app.js          routes, validation, rate limit
server/pipeline.js     the three step generation flow
server/gemini.js       Gemini client, model fallback, error messages
server/groq.js         Groq client used as the backup
server/providers.js    tries Gemini, then Groq
server/checks.js       keyword coverage and fact checks
server/prompts.js      loads and fills the prompt templates
server/pdf.js          PDF export with headless Chromium
api/pdf.js             Vercel serverless entry for PDF export
src/templates.ts       the 10 resume designs
src/templates.css      design styles shared by the preview and the PDF
prompts/               system, job analysis, resume, cover letter and few shot prompts
src/                   React app
examples/              sample profiles and job ads, and example results with a review
scripts/               re-runs checks on saved examples
tests/                 Vitest tests
```
