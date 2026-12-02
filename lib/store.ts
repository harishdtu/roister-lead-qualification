import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import type { Campaign } from "./types";

const campaigns = new Map<string, Campaign>();
const dataFile = path.join(process.cwd(), "data", "campaigns.json");

async function readLocal(): Promise<Map<string, Campaign>> {
  try {
    const raw = await fs.readFile(dataFile, "utf8");
    const values = JSON.parse(raw) as Campaign[];
    return new Map(values.map((campaign) => [campaign.id, campaign]));
  } catch {
    return new Map();
  }
}

async function writeLocal(values: Map<string, Campaign>) {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  await fs.writeFile(dataFile, JSON.stringify([...values.values()], null, 2));
}

async function ensureSchema(sql: NonNullable<ReturnType<typeof db>>) {
  await sql`
    create table if not exists campaigns (
      id text primary key,
      owner_token text not null,
      data jsonb not null,
      status text not null default 'draft',
      current_stage text not null default 'Create campaign',
      progress integer not null default 0,
      checkpoint text,
      paused boolean not null default false,
      prompt_version integer not null default 1,
      metrics jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists campaign_leads (
      campaign_id text not null references campaigns(id) on delete cascade,
      lead_id text not null,
      data jsonb not null,
      status text not null,
      company_fit text not null default 'pending',
      title_fit text not null default 'pending',
      primary key (campaign_id, lead_id)
    )
  `;
  await sql`
    create index if not exists campaign_leads_status_idx on campaign_leads(campaign_id, status)
  `;
  await sql`
    create table if not exists qualification_cache (
      cache_key text primary key,
      kind text not null,
      result jsonb not null,
      created_at timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists processing_jobs (
      campaign_id text primary key references campaigns(id) on delete cascade,
      stage text not null,
      status text not null,
      checkpoint jsonb not null default '{}'::jsonb,
      retry_count integer not null default 0,
      failure text,
      updated_at timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists owner_usage (
      owner_token text not null,
      usage_day date not null default current_date,
      campaigns_created integer not null default 0,
      uploads integer not null default 0,
      llm_calls integer not null default 0,
      primary key (owner_token, usage_day)
    )
  `;
}

function db() {
  return process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
}

function requireDatabase() {
  const sql = db();
  if (!sql) {
    if (process.env.LOCAL_JSON_FALLBACK === "true") return null;
    throw new Error("DATABASE_URL is required. Configure Neon PostgreSQL in .env.local.");
  }
  return sql;
}

export async function listCampaigns(ownerToken?: string) {
  const sql = requireDatabase();
  if (sql) {
    await ensureSchema(sql);
    if (!ownerToken) return [];
    const rows = await sql`select data from campaigns where owner_token = ${ownerToken} order by updated_at desc`;
    return rows.map((row) => row.data as Campaign);
  }
  const local = campaigns.size ? campaigns : await readLocal();
  if (!ownerToken) return [];
  return [...local.values()]
    .filter((campaign) => campaign.ownerToken === ownerToken)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCampaign(id: string, ownerToken?: string) {
  const sql = requireDatabase();
  if (sql) {
    await ensureSchema(sql);
    if (!ownerToken) return undefined;
    const rows = await sql`select data from campaigns where id = ${id} and owner_token = ${ownerToken}`;
    return rows[0]?.data as Campaign | undefined;
  }
  const local = campaigns.size ? campaigns : await readLocal();
  const campaign = local.get(id);
  return campaign?.ownerToken === ownerToken ? campaign : undefined;
}

export async function saveCampaign(campaign: Campaign) {
  const sql = requireDatabase();
  campaign.updatedAt = new Date().toISOString();
  if (sql) {
    await ensureSchema(sql);
    await sql`
      insert into campaigns (id, owner_token, data, status, current_stage, progress, checkpoint, paused, prompt_version, metrics, updated_at)
      values (${campaign.id}, ${campaign.ownerToken || "anonymous"}, ${JSON.stringify(campaign)}, ${campaign.status}, ${campaign.currentStage}, ${campaign.progress}, ${campaign.checkpoint || null}, ${campaign.paused || false}, ${campaign.promptVersion || 1}, ${JSON.stringify(campaign.metrics || {})}, ${campaign.updatedAt})
      on conflict (id) do update set data = excluded.data, status = excluded.status, current_stage = excluded.current_stage,
        progress = excluded.progress, checkpoint = excluded.checkpoint, paused = excluded.paused,
        prompt_version = excluded.prompt_version, metrics = excluded.metrics, updated_at = excluded.updated_at
    `;
    await sql`insert into processing_jobs (campaign_id, stage, status, checkpoint, retry_count, updated_at)
      values (${campaign.id}, ${campaign.currentStage}, ${campaign.status}, ${JSON.stringify({ progress: campaign.progress })}, 0, ${campaign.updatedAt})
      on conflict (campaign_id) do update set stage = excluded.stage, status = excluded.status,
        checkpoint = excluded.checkpoint, updated_at = excluded.updated_at`;
    for (const lead of campaign.leads) {
      await sql`insert into campaign_leads (campaign_id, lead_id, data, status, company_fit, title_fit)
        values (${campaign.id}, ${lead._id}, ${JSON.stringify(lead)}, ${lead.status}, ${lead.companyFit}, ${lead.titleFit})
        on conflict (campaign_id, lead_id) do update set data = excluded.data, status = excluded.status,
          company_fit = excluded.company_fit, title_fit = excluded.title_fit`;
    }
  } else {
    const local = campaigns.size ? campaigns : await readLocal();
    local.set(campaign.id, campaign);
    await writeLocal(local);
  }
  return campaign;
}

export async function getCachedQualification(cacheKey: string) {
  const sql = requireDatabase();
  if (!sql) return undefined;
  await ensureSchema(sql);
  const rows = await sql`select result from qualification_cache where cache_key = ${cacheKey}`;
  return rows[0]?.result as "fit" | "no_fit" | undefined;
}

export async function saveCachedQualification(cacheKey: string, kind: "company" | "title", result: "fit" | "no_fit") {
  const sql = requireDatabase();
  if (!sql) return;
  await ensureSchema(sql);
  await sql`
    insert into qualification_cache (cache_key, kind, result)
    values (${cacheKey}, ${kind}, ${JSON.stringify(result)})
    on conflict (cache_key) do update set result = excluded.result
  `;
}

export async function consumeOwnerQuota(
  ownerToken: string,
  kind: "campaigns_created" | "uploads" | "llm_calls",
  limit: number
) {
  const sql = requireDatabase();
  if (!sql) return true;
  await ensureSchema(sql);
  const rows = kind === "campaigns_created"
    ? await sql`
      insert into owner_usage (owner_token, usage_day, campaigns_created)
      values (${ownerToken}, current_date, 1)
      on conflict (owner_token, usage_day) do update
      set campaigns_created = owner_usage.campaigns_created + 1
      where owner_usage.campaigns_created < ${limit}
      returning campaigns_created`
    : kind === "uploads"
      ? await sql`
        insert into owner_usage (owner_token, usage_day, uploads)
        values (${ownerToken}, current_date, 1)
        on conflict (owner_token, usage_day) do update
        set uploads = owner_usage.uploads + 1
        where owner_usage.uploads < ${limit}
        returning uploads`
      : await sql`
        insert into owner_usage (owner_token, usage_day, llm_calls)
        values (${ownerToken}, current_date, 1)
        on conflict (owner_token, usage_day) do update
        set llm_calls = owner_usage.llm_calls + 1
        where owner_usage.llm_calls < ${limit}
        returning llm_calls`;
  return rows.length > 0;
}
