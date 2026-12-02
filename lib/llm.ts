import OpenAI from "openai";
import crypto from "node:crypto";

export type FitDecision = { id: string; result: "fit" | "no_fit"; reason: string };
export type MockLlmOptions = {
  companyPromptContains?: string;
  titlePromptContains?: string;
};

function openaiClient() {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: Number(process.env.LLM_TIMEOUT_MS || 30000) });
}

function providerName() {
  const key = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || "";
  if (process.env.LLM_PROVIDER === "mock") return "mock";
  if (process.env.LLM_PROVIDER === "gemini" || key.startsWith("AQ.") || process.env.GEMINI_API_KEY) return "gemini";
  return process.env.LLM_PROVIDER === "mock" ? "mock" : "openai";
}

async function geminiGenerate(prompt: string, expectJson: boolean) {
  const key = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY or OPENAI_API_KEY is not configured");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        generationConfig: { temperature: 0, ...(expectJson ? { responseMimeType: "application/json" } : {}) },
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      }),
      signal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS || 30000))
    }
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Gemini API error ${response.status}: ${detail.slice(0, 300)}`);
  }
  const data = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  const content = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
  if (!content) throw new Error("Gemini returned no content");
  return {
    content,
    usage: (data.usageMetadata?.promptTokenCount || 0) + (data.usageMetadata?.candidatesTokenCount || 0)
  };
}

export function validateFitDecision(value: unknown, expectedIds: Set<string>): FitDecision[] {
  if (!Array.isArray(value)) throw new Error("LLM response is not an array");
  const seen = new Set<string>();
  const decisions: FitDecision[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") throw new Error("Invalid LLM item");
    const record = item as Record<string, unknown>;
    if (typeof record.id !== "string" || !expectedIds.has(record.id)) throw new Error("Missing or unknown LLM item ID");
    if (seen.has(record.id)) throw new Error("Duplicate LLM item ID");
    if (record.result !== "fit" && record.result !== "no_fit") throw new Error("Invalid LLM result");
    seen.add(record.id);
    decisions.push({
      id: record.id,
      result: record.result,
      reason: typeof record.reason === "string" ? record.reason.slice(0, 500) : ""
    });
  }
  for (const id of expectedIds) if (!seen.has(id)) throw new Error(`Missing LLM result for ${id}`);
  return decisions;
}

export function cacheKey(kind: "company" | "title", prompt: string, payload: unknown, model: string) {
  const hash = crypto.createHash("sha256");
  hash.update(JSON.stringify({ kind, prompt, payload, model }));
  return hash.digest("hex");
}

export async function generatePromptsFromIcp(
  icpText: string,
  onUsage?: (tokens: number) => void
): Promise<{ companyPrompt: string; titlePrompt: string }> {
  if (!icpText.trim()) throw new Error("Uploaded ICP contains no readable text");
  if (providerName() === "gemini") {
    const generated = await geminiGenerate(
      `Generate precise B2B qualification prompts from this ICP. Return JSON with exactly two string fields: companyPrompt and titlePrompt. Include fit/no_fit labels and evidence fields.\n\nICP:\n${icpText}`,
      true
    );
    onUsage?.(generated.usage);
    const parsed = JSON.parse(generated.content) as Record<string, unknown>;
    if (typeof parsed.companyPrompt !== "string" || typeof parsed.titlePrompt !== "string") throw new Error("Gemini returned invalid prompt JSON");
    return { companyPrompt: parsed.companyPrompt, titlePrompt: parsed.titlePrompt };
  }
  const client = openaiClient();
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: "Generate precise B2B qualification prompts from the supplied ICP. Return JSON with companyPrompt and titlePrompt only. Include fit/no_fit labels and evidence fields." },
      { role: "user", content: icpText }
    ]
  });
  onUsage?.(response.usage?.total_tokens || 0);
  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("LLM returned no prompt content");
  const parsed = JSON.parse(content) as Record<string, unknown>;
  if (typeof parsed.companyPrompt !== "string" || typeof parsed.titlePrompt !== "string") {
    throw new Error("LLM returned invalid prompt JSON");
  }
  return { companyPrompt: parsed.companyPrompt, titlePrompt: parsed.titlePrompt };
}

export async function classifyBatch(
  prompt: string,
  items: Array<{ id: string; [key: string]: unknown }>,
  onUsage?: (tokens: number) => void
): Promise<FitDecision[]> {
  if (providerName() === "gemini") {
    const generated = await geminiGenerate(
      `${prompt}\nReturn JSON object {\"decisions\":[{\"id\":\"stable-id\",\"result\":\"fit|no_fit\",\"reason\":\"concise reason\"}]}. Never reorder or merge items.\nItems:\n${JSON.stringify(items)}`,
      true
    );
    onUsage?.(generated.usage);
    const parsed = JSON.parse(generated.content) as Record<string, unknown>;
    return validateFitDecision(parsed.decisions, new Set(items.map((item) => item.id)));
  }
  const client = openaiClient();
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const response = await client.chat.completions.create({
    model,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: `${prompt}\nReturn JSON object {\"decisions\":[{\"id\":\"stable-id\",\"result\":\"fit|no_fit\",\"reason\":\"concise reason\"}]}. Never reorder or merge items.` },
      { role: "user", content: JSON.stringify(items) }
    ]
  });
  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("LLM returned no classification content");
  const parsed = JSON.parse(content) as Record<string, unknown>;
  return validateFitDecision(parsed.decisions, new Set(items.map((item) => item.id)));
}

export async function classifyMockBatch(prompt: string, items: Array<{ id: string; [key: string]: unknown }>, options: MockLlmOptions = {}) {
  return items.map((item) => {
    const text = JSON.stringify(item).toLowerCase();
    const positiveCompany = !options.companyPromptContains || text.includes(options.companyPromptContains.toLowerCase());
    const positiveTitle = !options.titlePromptContains || text.includes(options.titlePromptContains.toLowerCase());
    const hasCompanyField = "industry" in item || "companyName" in item || "description" in item;
    const result = (hasCompanyField ? positiveCompany : positiveTitle) ? "fit" : "no_fit";
    return { id: item.id, result: result as "fit" | "no_fit", reason: "Mock deterministic classification" };
  });
}
