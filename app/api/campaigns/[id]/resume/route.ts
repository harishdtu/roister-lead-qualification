import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCampaign, saveCampaign } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  campaign.paused = false;
  campaign.status = campaign.status === "completed" ? "completed" : "processing";
  campaign.currentStage = "Resuming from checkpoint";
  await saveCampaign(campaign);
  return NextResponse.json(campaign);
}
