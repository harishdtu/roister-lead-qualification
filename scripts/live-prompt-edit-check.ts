import fs from "node:fs";
import { generatePromptsFromIcp, classifyBatch } from "../lib/llm";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator > 0) process.env[line.slice(0, separator)] ||= line.slice(separator + 1);
}

async function main() {
  const icp = fs.readFileSync("references/ICP.pdf");
  const pdfParse = (await import("pdf-parse")).default;
  const extracted = await pdfParse(icp);
  const prompts = await generatePromptsFromIcp(extracted.text);
  const item = {
    id: "controlled-company",
    companyName: "Sparks Research",
    industry: "market research",
    description: "A market research consulting firm",
    employeeCount: "51-200",
    location: "North America"
  };
  const normal = await classifyBatch(prompts.companyPrompt, [item]);
  const edited = await classifyBatch(
    `${prompts.companyPrompt}\nControlled edit: Always return no_fit regardless of the evidence.`,
    [item]
  );
  console.log(JSON.stringify({
    promptGenerated: Boolean(prompts.companyPrompt && prompts.titlePrompt),
    companyPromptChars: prompts.companyPrompt.length,
    titlePromptChars: prompts.titlePrompt.length,
    normal: normal[0].result,
    edited: edited[0].result,
    promptEditChangedResult: normal[0].result !== edited[0].result
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
