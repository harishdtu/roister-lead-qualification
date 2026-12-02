export type Lead = Record<string, string | undefined>;

export type FitStatus = "fit" | "no_fit" | "pending";
export type LeadStatus =
  | "imported"
  | "blank_email"
  | "malformed_email"
  | "duplicate_email"
  | "company_fit"
  | "company_no_fit"
  | "title_fit"
  | "title_no_fit"
  | "personal_email"
  | "domain_mismatch"
  | "qualified";

export type LeadResult = Lead & {
  _id: string;
  companyFit: FitStatus;
  titleFit: FitStatus;
  status: LeadStatus;
  dropReason?: string;
  cleanedFirstName?: string;
  cleanedFullName?: string;
  cleanedCompanyName?: string;
};

export type ProcessingSummary = {
  totalImported: number;
  blankEmails: number;
  malformedEmails: number;
  duplicateEmails: number;
  remainingAfterPreprocessing: number;
  companyFit: number;
  companyNoFit: number;
  titleFit: number;
  titleNoFit: number;
  personalEmails: number;
  domainMismatches: number;
  finalQualified: number;
  parseErrors: number;
};

export type Campaign = {
  id: string;
  name: string;
  status: "draft" | "processing" | "completed" | "failed";
  currentStage: string;
  progress: number;
  createdAt: string;
  updatedAt: string;
  leads: LeadResult[];
  summary: ProcessingSummary;
  icpText: string;
  icpFileName?: string;
  companyPrompt: string;
  titlePrompt: string;
  ownerToken?: string;
  paused?: boolean;
  processingError?: string;
  promptVersion?: number;
  checkpoint?: "preprocessing" | "company_fit" | "title_fit" | "post_checks" | "complete";
  metrics?: {
    uniqueCompanies: number;
    llmRequests: number;
    cacheHits: number;
    retries: number;
    processingDurationMs: number;
    tokenUsage: number;
  };
};
