import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator > 0) process.env[line.slice(0, separator)] ||= line.slice(separator + 1);
}

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const tables = await sql`
    select table_name from information_schema.tables
    where table_schema = 'public'
      and table_name in ('campaigns','campaign_leads','qualification_cache','processing_jobs')
    order by table_name
  `;
  const campaign = await sql`select id, status, progress, checkpoint, prompt_version, updated_at from campaigns where id = ${"98a6d8ac-b39b-41d4-8766-398ef1fddb06"}`;
  const leadCount = await sql`select count(*)::int as count from campaign_leads where campaign_id = ${"98a6d8ac-b39b-41d4-8766-398ef1fddb06"}`;
  const qualifiedCount = await sql`select count(*)::int as count from campaign_leads where campaign_id = ${"98a6d8ac-b39b-41d4-8766-398ef1fddb06"} and status = 'qualified'`;
  const job = await sql`select campaign_id, stage, status, retry_count, updated_at from processing_jobs where campaign_id = ${"98a6d8ac-b39b-41d4-8766-398ef1fddb06"}`;
  console.log(JSON.stringify({
    tables: tables.map((row) => row.table_name),
    campaign: campaign[0],
    leadCount: leadCount[0].count,
    qualifiedCount: qualifiedCount[0].count,
    job: job[0]
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
