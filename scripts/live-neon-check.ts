import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator > 0) process.env[line.slice(0, separator)] ||= line.slice(separator + 1);
}

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing");
async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const result = await sql("select 1 as ok, current_database() as db, current_user as usr");
  console.log(JSON.stringify({
    ok: Number(result[0].ok) === 1,
    database: result[0].db,
    user: result[0].usr
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
