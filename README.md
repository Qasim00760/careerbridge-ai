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
cp .env.example .env        # then add your Gemini and Groq keys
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

1. Gemini reads the job ad and lists the requirements and the keywords screening software looks for. If Gemini is out of quota or busy, Groq answers instead.
2. The resume and cover letter are written in parallel from the profile, using prompts kept as text files in `prompts/` (role, few shot example, step by step planning, JSON schema output).
3. The server copies employers, dates and education from the profile, then checks keyword coverage, unsupported numbers and tools, and placeholders.
4. The user picks one of 10 designs, a colour (6 per design) and an optional photo, then downloads a text based PDF rendered by headless Chromium.

Details: [docs/how-it-works.md](docs/how-it-works.md). Reviewed example results: [examples/](examples/README.md).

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
