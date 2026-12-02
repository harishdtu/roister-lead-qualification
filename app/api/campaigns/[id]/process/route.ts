import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { consumeOwnerQuota, getCampaign, saveCampaign, getCachedQualification, saveCachedQualification } from "@/lib/store";
import { runPostChecks, emptySummary } from "@/lib/qualification";
import { cacheKey, classifyBatch, classifyMockBatch } from "@/lib/llm";
import type { LeadResult } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  if (campaign.paused) return NextResponse.json(campaign);
  if (!campaign.companyPrompt.trim() || !campaign.titlePrompt.trim()) {
    return NextResponse.json({ error: "Generate or edit both qualification prompts before processing" }, { status: 400 });
  }
  if (
    process.env.LLM_PROVIDER !== "mock" &&
    !process.env.OPENAI_API_KEY &&
    !process.env.GEMINI_API_KEY
  ) {
    return NextResponse.json({ error: "A real LLM API key is not configured." }, { status: 503 });
  }

  campaign.status = "processing";
  campaign.currentStage = "Running company fit";
  campaign.progress = 40;
  campaign.checkpoint = "company_fit";
  campaign.metrics!.uniqueCompanies = 0;
  campaign.metrics!.llmRequests = 0;
  campaign.metrics!.cacheHits = 0;
  campaign.metrics!.retries = 0;
  campaign.metrics!.processingDurationMs = Date.now();
  await saveCampaign(campaign);

  const summary = campaign.summary;
  summary.companyFit = 0;
  summary.companyNoFit = 0;
  summary.titleFit = 0;
  summary.titleNoFit = 0;
  summary.personalEmails = 0;
  summary.domainMismatches = 0;
  summary.finalQualified = 0;

  const companyCache = new Map<string, "fit" | "no_fit">();
  const companyById = new Map<string, { id: string; companyName: string; industry: string; description: string; employeeCount: string; location: string }>();
  for (const lead of campaign.leads) {
    if (!["imported", "company_fit", "company_no_fit", "title_fit", "title_no_fit", "personal_email", "domain_mismatch", "qualified"].includes(lead.status)) continue;
    const payload = {
      id: "",
      companyName: String(lead["Organization"] || lead["Company Name"] || ""),
      industry: String(lead["Company Industry"] || lead["Company Industry Tags"] || ""),
      description: String(lead["Company Description"] || ""),
      employeeCount: String(lead["Company Employee Count"] || lead["Company Size"] || ""),
      location: [lead["Company Location"], lead["Company Country"], lead["Company State"], lead["Company City"]].filter(Boolean).join(", ")
    };
    const key = cacheKey("company", campaign.companyPrompt, payload, process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini");
    payload.id = key;
    companyById.set(key, payload);
  }
  const batchSize = Math.max(1, Math.min(50, Number(process.env.LLM_BATCH_SIZE) || 20));
  const companyItems = [...companyById.values()];
  campaign.metrics!.uniqueCompanies = companyItems.length;
  const unresolvedCompanyItems = [];
  for (const item of companyItems) {
    const cached = await getCachedQualification(item.id);
    if (cached) {
      companyCache.set(item.id, cached);
      campaign.metrics!.cacheHits++;
    } else {
      unresolvedCompanyItems.push(item);
    }
  }
  for (let start = 0; start < unresolvedCompanyItems.length; start += batchSize) {
    const batch = unresolvedCompanyItems.slice(start, start + batchSize);
    let decisions: Awaited<ReturnType<typeof classifyBatch>>;
    let retries = 0;
    while (true) {
      try {
        if (process.env.LLM_PROVIDER !== "mock" && (!owner || !await consumeOwnerQuota(owner, "llm_calls", 100))) {
          campaign.status = "failed";
          campaign.currentStage = "Daily LLM request limit reached";
          await saveCampaign(campaign);
          return NextResponse.json({ error: "Daily LLM request quota reached (100 per browser session)" }, { status: 429 });
        }
        campaign.metrics!.llmRequests++;
        decisions = process.env.LLM_PROVIDER === "mock"
          ? await classifyMockBatch(campaign.companyPrompt, batch)
          : await classifyBatch(campaign.companyPrompt, batch, (tokens) => {
              campaign.metrics!.tokenUsage += tokens;
            });
        break;
      } catch (error) {
        retries++;
        if (retries >= 3) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** retries));
      }
    }
    for (const decision of decisions) {
      companyCache.set(decision.id, decision.result);
      await saveCachedQualification(decision.id, "company", decision.result);
    }
    campaign.metrics!.retries += retries;
  }
  for (const lead of campaign.leads) {
    if (!["imported", "company_fit", "company_no_fit", "title_fit", "title_no_fit", "personal_email", "domain_mismatch", "qualified"].includes(lead.status)) continue;
    const payload = {
      id: "",
      companyName: String(lead["Organization"] || lead["Company Name"] || ""),
      industry: String(lead["Company Industry"] || lead["Company Industry Tags"] || ""),
      description: String(lead["Company Description"] || ""),
      employeeCount: String(lead["Company Employee Count"] || lead["Company Size"] || ""),
      location: [lead["Company Location"], lead["Company Country"], lead["Company State"], lead["Company City"]].filter(Boolean).join(", ")
    };
    const key = cacheKey("company", campaign.companyPrompt, payload, process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini");
    lead.companyFit = companyCache.get(key) || "no_fit";
    (lead as LeadResult & { companyReason?: string }).companyReason = lead.companyFit === "fit" ? "LLM company-fit match" : "LLM company-fit no match";
    if (lead.companyFit === "fit") {
      summary.companyFit++;
      lead.status = "company_fit";
    } else {
      summary.companyNoFit++;
      lead.status = "company_no_fit";
      lead.dropReason = "Company is not a fit";
    }
  }

  await saveCampaign(campaign);
  campaign.currentStage = "Running title fit";
  campaign.progress = 65;
  campaign.checkpoint = "title_fit";
  const titleById = new Map<string, { id: string; title: string; seniority: string; department: string }>();
  for (const lead of campaign.leads) {
    if (lead.companyFit !== "fit") continue;
    const payload = {
      id: "",
      title: String(lead.Title || ""),
      seniority: String(lead.Seniority || ""),
      department: String(lead.Department || "")
    };
    const key = cacheKey("title", campaign.titlePrompt, payload, process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini");
    payload.id = key;
    titleById.set(key, payload);
  }
  const titleCache = new Map<string, "fit" | "no_fit">();
  const titleItems = [...titleById.values()];
  const unresolvedTitleItems = [];
  for (const item of titleItems) {
    const cached = await getCachedQualification(item.id);
    if (cached) {
      titleCache.set(item.id, cached);
      campaign.metrics!.cacheHits++;
    } else {
      unresolvedTitleItems.push(item);
    }
  }
  for (let start = 0; start < unresolvedTitleItems.length; start += batchSize) {
    const batch = unresolvedTitleItems.slice(start, start + batchSize);
    let decisions: Awaited<ReturnType<typeof classifyBatch>>;
    let retries = 0;
    while (true) {
      try {
        if (process.env.LLM_PROVIDER !== "mock" && (!owner || !await consumeOwnerQuota(owner, "llm_calls", 100))) {
          campaign.status = "failed";
          campaign.currentStage = "Daily LLM request limit reached";
          await saveCampaign(campaign);
          return NextResponse.json({ error: "Daily LLM request quota reached (100 per browser session)" }, { status: 429 });
        }
        campaign.metrics!.llmRequests++;
        decisions = process.env.LLM_PROVIDER === "mock"
          ? await classifyMockBatch(campaign.titlePrompt, batch)
          : await classifyBatch(campaign.titlePrompt, batch, (tokens) => {
              campaign.metrics!.tokenUsage += tokens;
            });
        break;
      } catch (error) {
        retries++;
        if (retries >= 3) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** retries));
      }
    }
    for (const decision of decisions) {
      titleCache.set(decision.id, decision.result);
      await saveCachedQualification(decision.id, "title", decision.result);
    }
    campaign.metrics!.retries += retries;
  }
  for (const lead of campaign.leads) {
    if (lead.companyFit !== "fit") continue;
    const payload = {
      id: "",
      title: String(lead.Title || ""),
      seniority: String(lead.Seniority || ""),
      department: String(lead.Department || "")
    };
    const key = cacheKey("title", campaign.titlePrompt, payload, process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini");
    lead.titleFit = titleCache.get(key) || "no_fit";
    if (lead.titleFit === "fit") {
      summary.titleFit++;
      lead.status = "title_fit";
    } else {
      summary.titleNoFit++;
      lead.status = "title_no_fit";
      lead.dropReason = "Title is not a fit";
    }
  }

  await saveCampaign(campaign);
  campaign.currentStage = "Running post-fit checks";
  campaign.progress = 85;
  campaign.checkpoint = "post_checks";

  for (const lead of campaign.leads) {
    if (lead.companyFit !== "fit" || lead.titleFit !== "fit") continue;
    const check = runPostChecks(lead);
    if (check.status === "qualified") {
      lead.status = "qualified";
      lead.dropReason = undefined;
      summary.finalQualified++;
    } else if (check.status === "personal_email") {
      lead.status = "personal_email";
      lead.dropReason = check.reason;
      summary.personalEmails++;
    } else {
      lead.status = "domain_mismatch";
      lead.dropReason = check.reason;
      summary.domainMismatches++;
    }
  }

  campaign.status = "completed";
  campaign.currentStage = "Complete";
  campaign.progress = 100;
  campaign.checkpoint = "complete";
  campaign.metrics!.processingDurationMs = Date.now() - campaign.metrics!.processingDurationMs;
  await saveCampaign(campaign);
  return NextResponse.json(campaign);
}
