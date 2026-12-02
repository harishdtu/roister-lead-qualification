import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { listCampaigns, saveCampaign } from "@/lib/store";
import { emptySummary } from "@/lib/qualification";
import type { Campaign } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const owner = cookies().get("roister_owner")?.value;
  return NextResponse.json({ campaigns: await listCampaigns(owner) });
}

export async function POST(request: Request) {
  const body = await request.json();
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Campaign name is required" }, { status: 400 });
  const now = new Date().toISOString();
  const campaign: Campaign = {
    id: crypto.randomUUID(),
    name,
    status: "draft",
    currentStage: "Create campaign",
    progress: 0,
    createdAt: now,
    updatedAt: now,
    leads: [],
    summary: emptySummary(),
    icpText: "",
    companyPrompt: "",
    titlePrompt: ""
    ,
    ownerToken: crypto.randomUUID(),
    paused: false,
    promptVersion: 1,
    checkpoint: "preprocessing",
    metrics: { uniqueCompanies: 0, llmRequests: 0, cacheHits: 0, retries: 0, processingDurationMs: 0, tokenUsage: 0 }
  };
  await saveCampaign(campaign);
  const response = NextResponse.json(campaign, { status: 201 });
  response.cookies.set("roister_owner", campaign.ownerToken!, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365
  });
  return response;
}
