import { writeFileSync } from "node:fs";
import { stringify } from "csv-stringify/sync";

export function generateSyntheticLeads(count: number) {
  const companies = ["Acme Inc", "Northwind LLC", "Smart SaaS", "CloudOps Ltd", "Example Consulting"];
  const titles = ["Director of Sales", "Chief Marketing Officer", "Sales Manager", "VP of Strategy", "Software Engineer"];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const company = companies[i % companies.length];
    const malformed = i % 997 === 0;
    const duplicate = i > 0 && i % 101 === 0;
    const personal = i % 29 === 0;
    const domain = company.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12) + ".com";
    rows.push({
      "First Name": `First${i}`,
      "Last Name": `Last${i}`,
      "Full Name": `First${i} Last${i}`,
      Title: titles[i % titles.length],
      Organization: company,
      Email: malformed ? "invalid-email" : duplicate ? `first${i - 101}@${domain}` : personal ? `person${i}@gmail.com` : `person${i}@${domain}`,
      "Company Name": company,
      "Company Employee Count": i % 7 === 0 ? "51-200" : "5000",
      "Company Industry": i % 5 === 0 ? "consulting" : "software",
      "Company Industry Tags": "software, consulting",
      "Company Description": "B2B software and consulting company",
      "Company Website": `https://${domain}/company`,
      "Company Location": "United States",
      "Company Country": "United States"
    });
  }
  return rows;
}

if (process.argv[1]?.endsWith("generate-dataset.ts")) {
  for (const count of [1000, 5000, 10000, 50000]) {
    writeFileSync(`synthetic-${count}.csv`, stringify(generateSyntheticLeads(count), { header: true }));
  }
}
