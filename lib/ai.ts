import "server-only";

// Free-tier Gemini models get overloaded (503) or retired for new keys (404), so try a few, then fall back to Groq.
const MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];
const GROQ_MODEL = "openai/gpt-oss-120b";
const RETRY = [0, 404, 429, 500, 503];

type Reply = { ok: boolean; status: number; text: () => Promise<string>; json?: () => Promise<unknown> };
const post = (url: string, headers: Record<string, string>, body: object): Promise<Reply> =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) })
    .catch((e: Error) => ({ ok: false, status: 0, text: async () => e.message }));

// Gemini schemas use "OBJECT"/"STRING"; JSON Schema (Groq) wants lowercase.
const toJsonSchema = (s: unknown): unknown =>
  Array.isArray(s) ? s.map(toJsonSchema)
  : s && typeof s === "object" ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : toJsonSchema(v)]))
  : s;

export type AiUsage = { model: string; promptTokens: number; completionTokens: number };

export async function askAIWithUsage<T>(prompt: string, schema: object): Promise<{ data: T; usage: AiUsage }> {
  let last = "no AI key set";
  const gemini = process.env.GEMINI_API_KEY;
  if (gemini) {
    for (const model of MODELS) {
      const res = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": gemini }, {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2 },
      });
      if (res.ok) {
        const data = (await res.json!()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
          usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
        if (text) {
          return {
            data: JSON.parse(text) as T,
            usage: {
              model,
              promptTokens: data.usageMetadata?.promptTokenCount ?? 0,
              completionTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
            },
          };
        }
        last = `${model}: empty response`;
        continue;
      }
      last = `${model}: HTTP ${res.status}`;
      if (!RETRY.includes(res.status)) break;
    }
  }
  const groq = process.env.GROQ_API_KEY;
  if (groq) {
    const res = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${groq}` }, {
      model: GROQ_MODEL,
      temperature: 0.2,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_schema", json_schema: { name: "result", schema: toJsonSchema(schema) } },
    });
    if (res.ok) {
      const data = (await res.json!()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = data?.choices?.[0]?.message?.content;
      if (text) {
        return {
          data: JSON.parse(text) as T,
          usage: {
            model: GROQ_MODEL,
            promptTokens: data.usage?.prompt_tokens ?? 0,
            completionTokens: data.usage?.completion_tokens ?? 0,
          },
        };
      }
      last = "groq: empty response";
    } else last = `groq: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`;
  }
  throw new Error(`AI is busy right now, try again in a minute (${last}).`);
}

export async function askAI<T>(prompt: string, schema: object): Promise<T> {
  const { data } = await askAIWithUsage<T>(prompt, schema);
  return data;
}

const EMBED_MODELS = ["gemini-embedding-001", "text-embedding-004"];

// Returns a 768-dim vector from Gemini Embeddings, or null if unavailable.
export async function embedText(text: string): Promise<number[] | null> {
  const gemini = process.env.GEMINI_API_KEY;
  const input = text.trim().slice(0, 8000);
  if (!gemini || !input) return null;
  for (const model of EMBED_MODELS) {
    const res = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`, { "x-goog-api-key": gemini }, {
      content: { parts: [{ text: input }] },
      outputDimensionality: 768,
    });
    if (!res.ok) continue;
    const data = (await res.json!()) as { embedding?: { values?: number[] } };
    if (Array.isArray(data.embedding?.values) && data.embedding.values.length === 768) {
      return data.embedding.values;
    }
  }
  return null;
}
