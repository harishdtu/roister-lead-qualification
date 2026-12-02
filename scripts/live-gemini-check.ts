import fs from "node:fs";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator > 0) process.env[line.slice(0, separator)] ||= line.slice(separator + 1);
}

async function main() {
  const key = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) throw new Error("No Gemini API key configured");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        generationConfig: { temperature: 0, maxOutputTokens: 32 },
        contents: [{ role: "user", parts: [{ text: "Reply with exactly: CONNECTED" }] }]
      }),
      signal: AbortSignal.timeout(30000)
    }
  );
  const detail = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${detail.slice(0, 300)}`);
  const data = JSON.parse(detail) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  console.log(JSON.stringify({
    http: response.status,
    text: data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim(),
    promptTokens: data.usageMetadata?.promptTokenCount,
    outputTokens: data.usageMetadata?.candidatesTokenCount,
    totalTokens: data.usageMetadata?.totalTokenCount
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
