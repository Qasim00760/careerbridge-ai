import { GoogleGenAI } from "@google/genai";

export const DEFAULT_MODEL = "gemini-flash-latest";

export class ModelError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

/** Gemini rejects a few JSON Schema keywords that zod adds. */
export function cleanSchema(schema) {
  if (Array.isArray(schema)) return schema.map(cleanSchema);
  if (schema && typeof schema === "object") {
    const out = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k === "$schema" || k === "additionalProperties") continue;
      out[k] = cleanSchema(v);
    }
    return out;
  }
  return schema;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Build a function that sends one prompt to Gemini and returns parsed JSON.
 * Retries once on rate limit or overload, the two errors the free tier hits most.
 */
export function createGeminiGenerator({ apiKey = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || DEFAULT_MODEL } = {}) {
  let client;
  return async function generate({ system, prompt, schema, temperature }) {
    if (!apiKey) throw new ModelError("The server has no GEMINI_API_KEY. Add it to .env or to the hosting settings.", 500);
    client ??= new GoogleGenAI({ apiKey });
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await client.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: system,
            temperature,
            responseMimeType: "application/json",
            responseJsonSchema: cleanSchema(schema),
          },
        });
        const raw = res.text;
        if (!raw) throw new ModelError("The model returned an empty answer. Try again.");
        try {
          return JSON.parse(raw);
        } catch {
          throw new ModelError("The model returned malformed JSON. Try again.");
        }
      } catch (err) {
        const status = err?.status ?? err?.code;
        console.error("Gemini call failed", { status, name: err?.name, message: String(err?.message).slice(0, 500) });
        if ((status === 429 || status === 503) && attempt === 0) {
          await sleep(2000);
          continue;
        }
        if (err instanceof ModelError) throw err;
        if (status === 429) throw new ModelError("The Gemini free tier limit was reached. Wait a minute and try again.", 429);
        if (status === 400 || status === 403) throw new ModelError(`Gemini rejected the request (${status}). Check the API key and model name.`, 502);
        if (status === 404) throw new ModelError(`Gemini model "${model}" was not found. Set GEMINI_MODEL to an available model.`, 502);
        throw new ModelError(`Could not reach Gemini (${status ?? err?.name ?? "error"}). Try again in a moment.`);
      }
    }
  };
}
