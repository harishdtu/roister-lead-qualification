import { performance } from "node:perf_hooks";
import { generateSyntheticLeads } from "./generate-dataset";
import { preprocess, runPostChecks, emptySummary } from "../lib/qualification";
import { classifyMockBatch, cacheKey } from "../lib/llm";

async function benchmark(count: number) {
  const parseStart = performance.now();
  const rows = generateSyntheticLeads(count);
  const parseMs = performance.now() - parseStart;
  const preStart = performance.now();
  const { results, summary } = preprocess(rows as any, emptySummary());
  const preMs = performance.now() - preStart;
  const qualStart = performance.now();
  const cache = new Set<string>();
  let requests = 0;
  let cacheHits = 0;
  for (const lead of results) {
    if (lead.status !== "imported") continue;
    const key = cacheKey("company", "benchmark prompt", { companyName: lead["Organization"] }, "mock");
    if (cache.has(key)) cacheHits++;
    else {
      cache.add(key);
      requests++;
    }
  }
  await classifyMockBatch("benchmark", results.slice(0, 20).map((lead, index) => ({ id: String(index), title: String(lead.Title || "") })));
  const qualMs = performance.now() - qualStart;
  let qualified = 0;
  for (const lead of results) if (runPostChecks(lead).status === "qualified") qualified++;
  return { count, parseMs, preMs, qualMs, rowsPerSecond: Math.round(count / ((parseMs + preMs + qualMs) / 1000)), remaining: summary.remainingAfterPreprocessing, uniqueCompanies: cache.size, llmRequests: requests, cacheHits, mockQualifiedPostCheck: qualified };
}

for (const count of [1000, 5000, 10000]) {
  benchmark(count).then((result) => console.log(JSON.stringify(result)));
}
