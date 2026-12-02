import { describe, expect, it } from "vitest";
import {
  cleanPersonName, cleanCompanyName, isValidEmail, preprocess,
  runPostChecks, emptySummary
} from "@/lib/qualification";
import type { LeadResult } from "@/lib/types";

describe("email preprocessing", () => {
  it("removes blank, malformed, and duplicate emails consistently", () => {
    const { results, summary } = preprocess([
      { Email: " " },
      { Email: "not-an-email" },
      { Email: "Jane@Acme.com" },
      { Email: "jane@acme.com" }
    ]);
    expect(summary.blankEmails).toBe(1);
    expect(summary.malformedEmails).toBe(1);
    expect(summary.duplicateEmails).toBe(1);
    expect(results[2].status).toBe("imported");
    expect(results[3].status).toBe("duplicate_email");
  });

  it("accepts a valid public-suffix-aware email", () => {
    expect(isValidEmail("person@company.co.uk")).toBe(true);
  });
});

describe("person name cleaning", () => {
  it.each([
    ["Dr. Mary Ann", "Mary"],
    ["Jane Smith", "Jane Smith"],
    ["Dr. Jane", "Jane"],
    ["Prof. John", "John"],
    ["Professor Jane Doe", "Jane"],
    ["Mr. John Smith", "John"],
    ["Mrs Jane Smith", "Jane"],
    ["Ms. Jane Smith", "Jane"],
    ["Miss Jane Smith", "Jane"],
    ["Sir Jane Smith", "Jane"]
  ])("cleans %s", (input, expected) => {
    expect(cleanPersonName(input, "")).toBe(expected);
  });

  it("removes emoji and symbols", () => {
    expect(cleanPersonName("Jane ✨ Smith", "")).toBe("Jane Smith");
  });
});

describe("company name cleaning", () => {
  it.each([
    ["Forceget Supply Chain Logistics - Powered by AI", "Forceget Supply Chain Logistics"],
    ["TFWW, Inc (TForce Worldwide)", "TForce Worldwide"],
    ["Acme Inc", "Acme"],
    ["Northwind LLC", "Northwind"],
    ["Example Ltd.", "Example"]
  ])("cleans %s", (input, expected) => {
    expect(cleanCompanyName(input)).toBe(expected);
  });

  it("supports punctuation inside suffixes", () => {
    expect(cleanCompanyName("Example Pte. Ltd.")).toBe("Example");
  });
});

const lead = (email: string, website = "", name = "Acme") => ({
  _id: "x", Email: email, "Company Website": website, "Company Name": name,
  Organization: name, companyFit: "fit", titleFit: "fit", status: "title_fit"
}) as LeadResult;

describe("domain and personal email checks", () => {
  it.each([
    ["jane@gmail.com", "https://acme.com", "personal_email"],
    ["jane@gmail.com", "https://gmail.com", "qualified"],
    ["lee@otherco.com", "https://acme.com", "domain_mismatch"],
    ["pat@acme.io", "https://acme.com", "qualified"],
    ["john@acme.com", "https://acme.com", "qualified"],
    ["lee@acme.com.evil.org", "https://acme.com", "domain_mismatch"],
    ["lee@notacme.com", "https://acme.com", "domain_mismatch"],
    ["lee@acme-fake.com", "https://acme.com", "domain_mismatch"]
  ])("checks %s against %s", (email, website, expected) => {
    expect(runPostChecks(lead(email, website)).status).toBe(expected);
  });

  it.each([
    "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "hotmail.com",
    "outlook.com", "live.com", "msn.com", "icloud.com", "me.com", "aol.com",
    "protonmail.com", "proton.me"
  ])("rejects %s unless the company domain matches", (domain) => {
    expect(runPostChecks(lead(`jane@${domain}`, "https://acme.com")).status).toBe("personal_email");
    expect(runPostChecks(lead(`jane@${domain}`, `https://${domain}`)).status).toBe("qualified");
  });
});

describe("summary reconciliation", () => {
  it("starts at a consistent zero state", () => {
    expect(emptySummary()).toEqual({
      totalImported: 0, blankEmails: 0, malformedEmails: 0, duplicateEmails: 0,
      remainingAfterPreprocessing: 0, companyFit: 0, companyNoFit: 0,
      titleFit: 0, titleNoFit: 0, personalEmails: 0, domainMismatches: 0,
      finalQualified: 0, parseErrors: 0
    });
  });
});
