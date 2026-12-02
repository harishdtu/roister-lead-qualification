import fs from "node:fs";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator > 0) process.env[line.slice(0, separator)] ||= line.slice(separator + 1);
}

async function main() {
  const key = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) throw new Error("No Gemini API key configured");
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
  const data = await response.json() as { models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>; error?: unknown };
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${JSON.stringify(data.error).slice(0, 300)}`);
  console.log(JSON.stringify((data.models || [])
    .filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
    .map((model) => model.name)
    .filter((name) => name?.includes("flash"))
    .slice(0, 30)));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
