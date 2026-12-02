import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { parse } from "csv-parse/sync";
import { consumeOwnerQuota, getCampaign, saveCampaign } from "@/lib/store";
import { emptySummary, preprocess } from "@/lib/qualification";
import type { Lead } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  const form = await request.formData();
  const csvEntry = form.get("csv");
  const pdfEntry = form.get("icp");
  if ((csvEntry && typeof csvEntry === "string") || (pdfEntry && typeof pdfEntry === "string")) {
    return NextResponse.json({ error: "Upload fields must contain files" }, { status: 400 });
  }
  const csvFile = typeof csvEntry === "string" ? null : csvEntry;
  const pdfFile = typeof pdfEntry === "string" ? null : pdfEntry;
  if (!csvFile && !pdfFile) return NextResponse.json({ error: "Upload a CSV or ICP PDF" }, { status: 400 });
  const csvSize = csvFile?.size || 0;
  const pdfSize = pdfFile?.size || 0;
  if (csvSize > 3 * 1024 * 1024 || pdfSize > 1024 * 1024 || csvSize + pdfSize > 4 * 1024 * 1024) {
    return NextResponse.json({ error: "Upload limit is 3 MB CSV, 1 MB PDF, 4 MB combined" }, { status: 413 });
  }
  if (csvFile && !csvFile.name.toLowerCase().endsWith(".csv")) {
    return NextResponse.json({ error: "Leads file must have a .csv extension" }, { status: 400 });
  }
  if (pdfFile && !pdfFile.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ error: "ICP file must have a .pdf extension" }, { status: 400 });
  }
  if (!owner || !await consumeOwnerQuota(owner, "uploads", 20)) {
    return NextResponse.json({ error: "Daily upload limit reached (20 per browser session)" }, { status: 429 });
  }

  if (csvFile) {
    const text = await csvFile.text();
    let rows: Lead[] = [];
    let parseErrors = 0;
    try {
      rows = parse(text, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true }) as Lead[];
    } catch {
      parseErrors = 1;
    }
    if (rows.length > 5000) return NextResponse.json({ error: "Campaign limit is 5,000 imported rows" }, { status: 413 });
    const result = preprocess(rows, emptySummary());
    result.summary.parseErrors = parseErrors;
    campaign.leads = result.results;
    campaign.summary = result.summary;
  }

  if (pdfFile) {
    const pdfBytes = Buffer.from(await pdfFile.arrayBuffer());
    if (pdfBytes.toString("ascii", 0, 5) !== "%PDF-") {
      return NextResponse.json({ error: "ICP upload is not a valid PDF" }, { status: 400 });
    }
    let extractedText: string;
    try {
      const pdfParse = (await import("pdf-parse")).default;
      const parsed = await pdfParse(pdfBytes);
      extractedText = parsed.text.replace(/\s+/g, " ").trim();
    } catch {
      return NextResponse.json({ error: "Could not extract text from the uploaded ICP PDF" }, { status: 400 });
    }
    if (!extractedText || extractedText.length > 30000) {
      return NextResponse.json({ error: "ICP PDF must contain readable text of at most 30,000 characters" }, { status: 400 });
    }
    campaign.icpText = extractedText;
    campaign.icpFileName = pdfFile.name;
    try {
      let prompts: { companyPrompt: string; titlePrompt: string };
      if (process.env.LLM_PROVIDER === "mock") {
        const { createPrompts } = await import("@/lib/qualification");
        prompts = createPrompts(campaign.icpText);
      } else {
        if (!await consumeOwnerQuota(owner, "llm_calls", 100)) {
          return NextResponse.json({ error: "Daily LLM request quota reached (100 per browser session)" }, { status: 429 });
        }
        const { generatePromptsFromIcp } = await import("@/lib/llm");
        prompts = await generatePromptsFromIcp(campaign.icpText, (tokens) => {
          campaign.metrics!.tokenUsage += tokens;
        });
      }
      campaign.companyPrompt = prompts.companyPrompt;
      campaign.titlePrompt = prompts.titlePrompt;
      campaign.promptVersion = (campaign.promptVersion || 1) + 1;
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Prompt generation failed" }, { status: 503 });
    }
  }

  campaign.status = "draft";
  campaign.currentStage = "Imported files";
  campaign.progress = 20;
  await saveCampaign(campaign);
  return NextResponse.json(campaign);
}
