import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCampaign, saveCampaign } from "@/lib/store";
import { createPrompts } from "@/lib/qualification";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  return campaign ? NextResponse.json(campaign) : NextResponse.json({ error: "Campaign not found" }, { status: 404 });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  const body = await request.json();
  if (
    (typeof body.companyPrompt === "string" && body.companyPrompt.length > 12000) ||
    (typeof body.titlePrompt === "string" && body.titlePrompt.length > 12000)
  ) {
    return NextResponse.json({ error: "Each qualification prompt must be 12,000 characters or fewer" }, { status: 413 });
  }
  if (typeof body.name === "string") campaign.name = body.name.trim();
  if (typeof body.companyPrompt === "string") campaign.companyPrompt = body.companyPrompt;
  if (typeof body.titlePrompt === "string") campaign.titlePrompt = body.titlePrompt;
  if (typeof body.companyPrompt === "string" || typeof body.titlePrompt === "string") {
    campaign.promptVersion = (campaign.promptVersion || 1) + 1;
  }
  if (body.regeneratePrompts) {
    const prompts = createPrompts(campaign.icpText);
    campaign.companyPrompt = prompts.companyPrompt;
    campaign.titlePrompt = prompts.titlePrompt;
    campaign.promptVersion = (campaign.promptVersion || 1) + 1;
  }
  await saveCampaign(campaign);
  return NextResponse.json(campaign);
}
