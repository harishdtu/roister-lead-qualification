import type { Campaign, Lead, LeadResult, ProcessingSummary } from "./types";
import { parse as parseDomain, getDomain } from "tldts";

const personalDomains = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "hotmail.com",
  "outlook.com", "live.com", "msn.com", "icloud.com", "me.com", "aol.com",
  "protonmail.com", "proton.me"
]);

export function emptySummary(): ProcessingSummary {
  return {
    totalImported: 0, blankEmails: 0, malformedEmails: 0, duplicateEmails: 0,
    remainingAfterPreprocessing: 0, companyFit: 0, companyNoFit: 0,
    titleFit: 0, titleNoFit: 0, personalEmails: 0, domainMismatches: 0,
    finalQualified: 0, parseErrors: 0
  };
}

export function createPrompts(icpText: string) {
  const companyPrompt = [
    "Evaluate whether the lead's company is a fit for this ICP.",
    "Return exactly one label: fit or no_fit.",
    "Target segments: Market Research & Consulting Firms, SaaS Companies, Cloud Infrastructure & DevOps, E-commerce & Shipping, Franchise-Focused Accounting, Manufacturing And Wholesale, Marketing Agencies.",
    "Target headcount: 51-200 and 101-200; target locations: North America and Europe.",
    "Use company industry, tags, description, employee count, location and website.",
    "Disqualify unrelated industries and companies outside the target headcount/location.",
    "",
    "ICP:",
    icpText
  ].join("\n");

  const titlePrompt = [
    "Evaluate whether the person's job title is held by a target decision-maker.",
    "Return exactly one label: fit or no_fit.",
    "Primary buyer titles: Chief Marketing Officer, Director of Sales.",
    "Secondary buyer titles: VP of Strategy, Sales Manager.",
    "Use title, seniority and department.",
    "A clear equivalent or closely related title may be fit.",
    "",
    "ICP:",
    icpText
  ].join("\n");

  return { companyPrompt, titlePrompt };
}

export function cleanPersonName(fullName: string, firstName: string) {
  let value = (fullName || firstName || "").normalize("NFKC");
  const original = value;
  value = value
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}' .,-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const prefixMatch = value.match(/^(dr|prof|professor|mr|mrs|ms|miss|sir)\.?\s+/i);
  if (prefixMatch) {
    value = value.slice(prefixMatch[0].length).trim();
    const words = value.split(/\s+/).filter(Boolean);
    if (words.length > 1) value = words[0];
  }
  return value.trim();
}

export function cleanCompanyName(raw: string) {
  let value = (raw || "").normalize("NFKC").trim();
  value = value.replace(/\s*[-|]\s*(?:powered\s+by|powered\s+with|a\s+company\s+of).*$/i, "").trim();
  const parenthetical = [...value.matchAll(/\(([^()]*)\)/g)].map((match) => match[1].trim());
  for (const candidate of parenthetical.reverse()) {
    if (!/(?:inc|llc|ltd|limited|corp|co\.?|llp|pte|gmbh|pvt)/i.test(candidate)) {
      value = candidate;
      break;
    }
  }
  value = value
    .replace(/\bPte\.?\s*Ltd\.?/gi, "")
    .replace(/,\s*(?:incorporated|inc|llc|ltd|limited|pte\s+ltd|plc|corp(?:oration)?|co(?:mpany)?|llp|lp|gmbh|bv|sa|ag)\b\.?/gi, "")
    .replace(/\s+(?:incorporated|inc|llc|ltd|limited|pte\s+ltd|plc|corp(?:oration)?|co(?:mpany)?|llp|lp|gmbh|bv|sa|ag)\b\.?/gi, "")
    .replace(/[.,]+\s*$/g, "")
    .replace(/\s*\([^)]*\)\s*$/g, "");
  value = value.replace(/^(tfww)(?:,\s*inc)?$/i, "TForce Worldwide");
  value = value.replace(/\s{2,}/g, " ").trim();
  return value || raw.trim();
}

export function isValidEmail(email: string) {
  const value = email.trim().toLowerCase();
  if (/\s/.test(value) || !/^[^\s@]+@[^\s@]+$/.test(value)) return false;
  const [local, domain] = value.split("@");
  if (!local || !domain || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  const parsed = parseDomain(domain, { allowPrivateDomains: true });
  return Boolean(parsed.domain && parsed.publicSuffix && parsed.isIcann);
}

export function preprocess(rawLeads: Lead[], existingSummary = emptySummary()) {
  const seen = new Set<string>();
  const results: LeadResult[] = [];
  const summary = { ...existingSummary };
  summary.totalImported = rawLeads.length;

  for (const lead of rawLeads) {
    const id = `${lead.Email || "lead"}-${results.length}-${Math.random().toString(36).slice(2)}`;
    const email = (lead.Email || "").trim();
    let status: LeadResult["status"] = "imported";
    let dropReason: string | undefined;

    if (!email) {
      status = "blank_email"; dropReason = "Blank email"; summary.blankEmails++;
    } else if (!isValidEmail(email)) {
      status = "malformed_email"; dropReason = "Malformed email"; summary.malformedEmails++;
    } else {
      const normalized = email.toLowerCase();
      if (seen.has(normalized)) {
        status = "duplicate_email"; dropReason = "Duplicate email"; summary.duplicateEmails++;
      } else {
        seen.add(normalized);
      }
    }

    results.push({
      ...lead,
      _id: id,
      companyFit: "pending",
      titleFit: "pending",
      status,
      dropReason,
      cleanedFullName: cleanPersonName(lead["Full Name"] || "", lead["First Name"] || ""),
      cleanedFirstName: cleanPersonName(lead["First Name"] || "", lead["First Name"] || ""),
      cleanedCompanyName: cleanCompanyName(lead["Organization"] || lead["Company Name"] || "")
    });
  }
  summary.remainingAfterPreprocessing = results.filter((lead) => lead.status === "imported").length;
  return { results, summary };
}

function employeeCountFits(value: string) {
  const count = (value || "").toLowerCase();
  if (!count) return true;
  if (/^(1-10|11-50|5000|1001-\d+|501-\d+)/.test(count)) return false;
  return /\b(51-100|51-200|101-200|201-500)\b/.test(count) ||
    /^(64|139|[1-4]\d{2})$/.test(count);
}

function locationFits(value: string) {
  if (!value) return true;
  const lower = value.toLowerCase();
  return ["united states", "usa", "canada", "north america", "europe", "united kingdom",
    "germany", "france", "spain", "italy", "netherlands", "ireland"].some((part) => lower.includes(part));
}

export function companyFit(lead: LeadResult) {
  const text = [
    lead["Organization"], lead["Company Name"], lead["Company Industry"],
    lead["Company Industry Tags"], lead["Company Description"], lead["Company Location"],
    lead["Company Country"], lead["Company State"], lead["Company City"]
  ].filter(Boolean).join(" ").toLowerCase();
  if (!text.trim()) return "no_fit" as const;

  const strongFit =
    /market research|consulting|saas|software|cloud|devops|e-?commerce|shipping|logistics|accounting|manufacturing|wholesale|marketing/.test(text);
  const unrelated =
    /truck transportation|automotive|robot|machinery|industrial|hospital|healthcare|real estate|banking|insurance|biotech|pharmaceutical|construction/.test(text);
  const count = employeeCountFits(lead["Company Employee Count"] || lead["Company Size"] || "");
  const location = locationFits([
    lead["Company Location"], lead["Company Country"], lead["Company State"], lead["Company City"]
  ].filter(Boolean).join(" "));
  return strongFit && !unrelated && count && location ? "fit" as const : "no_fit" as const;
}

export function titleFit(lead: LeadResult) {
  const title = (lead.Title || "").toLowerCase();
  if (!title) return "no_fit" as const;
  const fit =
    /\b(chief marketing officer|cmo)\b/.test(title) ||
    /\b(director)(?: of)? (sales|marketing|revenue|growth)\b/.test(title) ||
    /\b(vp|vice president)(?: of)? (strategy|sales|marketing|growth)\b/.test(title) ||
    /\bsales manager\b/.test(title);
  return fit ? "fit" as const : "no_fit" as const;
}

function companyDomain(company: string, website: string) {
  for (const candidate of [website, company]) {
    if (!candidate) continue;
    const cleaned = candidate.trim();
    const urlValue = cleaned.includes("://") ? cleaned : `https://${cleaned.split(/[/?#]/)[0]}`;
    try {
      const host = new URL(urlValue).hostname.toLowerCase().replace(/^www\./, "");
      if (host.includes(".")) return host;
    } catch {}
  }
  return "";
}

function normalizeRoot(domain: string) {
  const host = domain.toLowerCase().replace(/^www\./, "").split(/[/?#]/)[0];
  const parsed = parseDomain(host, { allowPrivateDomains: true });
  return parsed.domainWithoutSuffix || getDomain(host, { allowPrivateDomains: true }) || host;
}

export function runPostChecks(lead: LeadResult) {
  const email = (lead.Email || "").toLowerCase().trim();
  const emailDomain = email.split("@")[1] || "";
  const company = lead["Company Name"] || lead.Organization || "";
  const domain = companyDomain(company, lead["Company Website"] || "");
  const companyRoot = normalizeRoot(domain);
  const emailRoot = normalizeRoot(emailDomain);

  if (personalDomains.has(emailDomain) && emailDomain !== domain) {
    return { status: "personal_email" as const, reason: "Personal email address" };
  }
  if (domain && companyRoot && emailRoot && emailDomain !== domain && emailRoot !== companyRoot) {
    return { status: "domain_mismatch" as const, reason: "Email domain mismatch" };
  }
  return { status: "qualified" as const, reason: undefined };
}
