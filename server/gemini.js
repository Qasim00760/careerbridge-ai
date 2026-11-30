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

const versionOf = (name) => (name.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0").split(".").map(Number);
const newerFirst = (a, b) => {
  const [x, y] = [versionOf(a), versionOf(b)];
  return (y[0] - x[0]) || ((y[1] ?? 0) - (x[1] ?? 0));
};

/**
 * Pick the newest general purpose Flash model this key can use.
 * Model names change often, so this runs when the configured name is not found.
 */
export function pickFlashModel(names) {
  const usable = names.map((n) => n.replace(/^models\//, "")).filter((n) => n.startsWith("gemini-"));
  const plainFlash = usable.filter((n) => /^gemini-[\d.]+-flash$/.test(n)).sort(newerFirst);
  if (plainFlash.length) return plainFlash[0];
  const anyFlash = usable
    .filter((n) => n.includes("flash") && !/lite|image|tts|live|audio|embed|thinking|exp/.test(n))
    .sort(newerFirst);
  return anyFlash[0] ?? null;
}

/**
 * Build a function that sends one prompt to Gemini and returns parsed JSON.
 * Retries once on rate limit or overload, the two errors the free tier hits most.
 */
export function createGeminiGenerator({ apiKey = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || DEFAULT_MODEL } = {}) {
  let client;
  let activeModel = model;
  let resolved = false;

  async function resolveModel() {
    const names = [];
    for await (const m of await client.models.list({ config: { pageSize: 100 } })) {
      if (!m.supportedActions || m.supportedActions.includes("generateContent")) names.push(m.name);
    }
    const pick = pickFlashModel(names);
    if (!pick) throw new ModelError(`Gemini model "${model}" was not found and no Flash model is available for this key.`, 502);
    console.warn(`Model "${model}" not found, using "${pick}" instead.`);
    activeModel = pick;
    resolved = true;
  }

  async function generate({ system, prompt, schema, temperature }) {
    if (!apiKey) throw new ModelError("The server has no GEMINI_API_KEY. Add it to .env or to the hosting settings.", 500);
    client ??= new GoogleGenAI({ apiKey });
    for (let attempt = 0; ; attempt++) {
      const used = activeModel;
      try {
        const res = await client.models.generateContent({
          model: activeModel,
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
        if (status === 404 && used !== activeModel) continue; // another call already switched models
        if (status === 404 && !resolved) {
          await resolveModel();
          continue;
        }
        if (err instanceof ModelError) throw err;
        if (status === 429) throw new ModelError("The Gemini free tier limit was reached. Wait a minute and try again.", 429);
        if (status === 400 || status === 403) throw new ModelError(`Gemini rejected the request (${status}). Check the API key and model name.`, 502);
        if (status === 404) throw new ModelError(`Gemini model "${activeModel}" was not found. Set GEMINI_MODEL to an available model.`, 502);
        const detail = String(err?.message ?? "").replace(/key=[^&\s]+/g, "key=***").slice(0, 220);
        throw new ModelError(`Gemini is not available right now (${status ?? err?.name ?? "error"}, model ${activeModel}): ${detail}`);
      }
    }
  }
  generate.modelName = () => activeModel;
  return generate;
}
