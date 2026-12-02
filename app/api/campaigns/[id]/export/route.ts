import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { stringify } from "csv-stringify/sync";
import { getCampaign } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const owner = cookies().get("roister_owner")?.value;
  const campaign = await getCampaign(params.id, owner);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  const qualified = campaign.leads.filter((lead) => lead.status === "qualified");
  const columns = [
    "Full Name", "First Name", "Last Name", "Title", "Organization", "Email",
    "Company Website", "Company Description"
  ];
  const rows = qualified.map((lead) => ({
    "Full Name": lead.cleanedFullName || lead["Full Name"] || "",
    "First Name": lead.cleanedFirstName || lead["First Name"] || "",
    "Last Name": lead["Last Name"] || "",
    "Title": lead.Title || "",
    "Organization": lead.cleanedCompanyName || lead.Organization || lead["Company Name"] || "",
    "Email": lead.Email || "",
    "Company Website": lead["Company Website"] || "",
    "Company Description": lead["Company Description"] || ""
  }));
  const csvSafeRows = rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      const text = String(value ?? "");
      return [key, /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text];
    })
  ));
  const csv = stringify(csvSafeRows, { header: true, columns });
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${campaign.name.replace(/[^a-z0-9]+/gi, "-")}-qualified.csv"`
    }
  });
}
