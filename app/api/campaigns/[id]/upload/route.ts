import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { parse } from "csv-parse/sync";
import { getCampaign, saveCampaign } from "@/lib/store";
import { emptySummary, preprocess } from "@/lib/qualification";
import type { Lead } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  const form = await request.formData();
  const csvFile = form.get("csv") as File | null;
  const pdfFile = form.get("icp") as File | null;
  if (!csvFile && !pdfFile) return NextResponse.json({ error: "Upload a CSV or ICP PDF" }, { status: 400 });

  if (csvFile) {
    const text = await csvFile.text();
    let rows: Lead[] = [];
    let parseErrors = 0;
    try {
      rows = parse(text, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true }) as Lead[];
    } catch {
      parseErrors = 1;
    }
    const result = preprocess(rows, emptySummary());
    result.summary.parseErrors = parseErrors;
    campaign.leads = result.results;
    campaign.summary = result.summary;
  }

  if (pdfFile) {
    const pdfParse = (await import("pdf-parse")).default;
    const buffer = Buffer.from(await pdfFile.arrayBuffer());
    const parsed = await pdfParse(buffer);
    campaign.icpText = parsed.text.replace(/\s+/g, " ").trim();
    campaign.icpFileName = pdfFile.name;
    try {
      let prompts: { companyPrompt: string; titlePrompt: string };
      if (process.env.LLM_PROVIDER === "mock") {
        const { createPrompts } = await import("@/lib/qualification");
        prompts = createPrompts(campaign.icpText);
      } else {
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
