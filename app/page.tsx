"use client";

import { useEffect, useState } from "react";
import type { Campaign, LeadResult } from "@/lib/types";

type Tab = "campaigns" | "create" | "detail";

export default function Home() {
  const [tab, setTab] = useState<Tab>("campaigns");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [active, setActive] = useState<Campaign | null>(null);
  const [name, setName] = useState("");
  const [csv, setCsv] = useState<File | null>(null);
  const [icp, setIcp] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailTab, setDetailTab] = useState<"results" | "prompts" | "summary">("results");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  async function refresh() {
    const response = await fetch("/api/campaigns", { cache: "no-store" });
    const data = await response.json();
    setCampaigns(data.campaigns || []);
  }

  async function openCampaign(id: string) {
    const response = await fetch(`/api/campaigns/${id}`, { cache: "no-store" });
    if (response.ok) {
      setActive(await response.json());
      setTab("detail");
    }
  }

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (!active || active.status !== "processing") return;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/campaigns/${active.id}`, { cache: "no-store" });
      if (response.ok) setActive(await response.json());
    }, 1500);
    return () => window.clearInterval(timer);
  }, [active]);

  async function createCampaign() {
    if (!name.trim()) return;
    setBusy(true);
    const response = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    });
    if (response.ok) {
      const campaign = await response.json();
      setActive(campaign);
      setTab("detail");
      setName("");
      await refresh();
    }
    setBusy(false);
  }

  async function uploadFiles() {
    if (!active) return;
    if (!csv && !icp) return;
    setBusy(true);
    const form = new FormData();
    if (csv) form.set("csv", csv);
    if (icp) form.set("icp", icp);
    const response = await fetch(`/api/campaigns/${active.id}/upload`, { method: "POST", body: form });
    if (response.ok) setActive(await response.json());
    setBusy(false);
  }

  async function processCampaign() {
    if (!active) return;
    setBusy(true);
    setActive({ ...active, status: "processing", currentStage: "Starting qualification", processingError: undefined });
    try {
      const response = await fetch(`/api/campaigns/${active.id}/process`, { method: "POST" });
      if (response.ok) {
        setActive(await response.json());
      } else {
        const result = await response.json();
        setActive({
          ...active,
          status: response.status === 429 ? "failed" : active.status,
          processingError: result.error || "Qualification could not be started"
        });
      }
    } catch (error) {
      setActive({
        ...active,
        status: active.status,
        processingError: error instanceof Error ? error.message : "Qualification request failed"
      });
    } finally {
      setBusy(false);
    }
  }

  async function savePrompts(companyPrompt: string, titlePrompt: string) {
    if (!active) return;
    setBusy(true);
    const response = await fetch(`/api/campaigns/${active.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyPrompt, titlePrompt })
    });
    if (response.ok) setActive(await response.json());
    setBusy(false);
  }

  const qualifiedCount = active?.summary.finalQualified ?? 0;
  const filteredLeads = (active?.leads || []).filter((lead) => {
    if (!query) return true;
    const haystack = `${lead["Full Name"]} ${lead.Title} ${lead.Organization} ${lead.Email}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  });

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">r</span><span>roister</span></div>
        <nav>
          <button className={tab !== "create" ? "nav-item active" : "nav-item"} onClick={() => setTab("campaigns")}>
            <span>▦</span> Campaigns
          </button>
        </nav>
        <button className="sidebar-create" onClick={() => setTab("create")}>+ Create Campaign</button>
      </aside>

      <main>
        {tab === "campaigns" && (
          <section>
            <header className="page-header">
              <div><p className="eyebrow">Overview</p><h1>Campaigns</h1></div>
              <button className="primary" onClick={() => setTab("create")}>+ Create campaign</button>
            </header>
            <div className="table-card">
              <table>
                <thead><tr><th>Campaign</th><th>Leads</th><th>Status</th><th>Qualified</th><th>Updated</th></tr></thead>
                <tbody>
                  {campaigns.map((campaign) => (
                    <tr key={campaign.id} onClick={() => openCampaign(campaign.id)}>
                      <td><strong>{campaign.name}</strong></td>
                      <td>{campaign.summary.totalImported}</td>
                      <td><span className={`badge ${campaign.status}`}>{campaign.status}</span></td>
                      <td>{campaign.summary.finalQualified}</td>
                      <td>{new Date(campaign.updatedAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                  {!campaigns.length && <tr><td colSpan={5} className="empty">No campaigns yet</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "create" && (
          <section className="create-page">
            <header className="page-header"><div><p className="eyebrow">Create campaign</p><h1>New lead qualification campaign</h1></div></header>
            <div className="create-card">
              <div className="field">
                <label>Campaign name</label>
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter campaign name" />
              </div>
              <button className="primary" onClick={createCampaign} disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create Campaign"}</button>
            </div>
          </section>
        )}

        {tab === "detail" && active && (
          <section className="detail-page">
            <header className="detail-header">
              <div>
                <button className="back" onClick={() => { setTab("campaigns"); refresh(); }}>‹ Campaigns</button>
                <h1>{active.name}</h1>
              </div>
              <button className="primary" disabled={!qualifiedCount} onClick={() => window.location.assign(`/api/campaigns/${active.id}/export`)}>
                Export CSV
              </button>
            </header>

            <div className="workflow">
              <div className="workflow-head">
                <div><p className="eyebrow">Processing</p><h2>{active.currentStage}</h2></div>
                <span>{active.progress}%</span>
              </div>
              <div className="progress"><div style={{ width: `${active.progress}%` }} /></div>
              {active.processingError && <p role="alert">{active.processingError}</p>}
              <div className="workflow-actions">
                <label className="upload-box">
                  <span>Upload leads CSV</span>
                  <strong>{csv?.name || "Choose file"}</strong>
                  <input type="file" accept=".csv,text/csv" onChange={(event) => setCsv(event.target.files?.[0] || null)} />
                </label>
                <label className="upload-box">
                  <span>Upload ICP PDF</span>
                  <strong>{icp?.name || "Choose file"}</strong>
                  <input type="file" accept=".pdf,application/pdf" onChange={(event) => setIcp(event.target.files?.[0] || null)} />
                </label>
              </div>
              <div className="workflow-buttons">
                <button className="secondary" onClick={uploadFiles} disabled={busy || (!csv && !icp)}>{busy ? "Uploading…" : "Import Files"}</button>
                <button className="primary" onClick={processCampaign} disabled={busy || active.leads.length === 0}>{busy ? "Processing…" : "Run Qualification"}</button>
                {active.paused
                  ? <button className="secondary" onClick={async () => { const r = await fetch(`/api/campaigns/${active.id}/resume`, { method: "POST" }); if (r.ok) setActive(await r.json()); }}>Resume</button>
                  : <button className="secondary" onClick={async () => { const r = await fetch(`/api/campaigns/${active.id}/pause`, { method: "POST" }); if (r.ok) setActive(await r.json()); }}>Pause</button>}
              </div>
            </div>

            <div className="tabs">
              <button className={detailTab === "results" ? "active" : ""} onClick={() => setDetailTab("results")}>Leads</button>
              <button className={detailTab === "prompts" ? "active" : ""} onClick={() => setDetailTab("prompts")}>Fit prompts</button>
              <button className={detailTab === "summary" ? "active" : ""} onClick={() => setDetailTab("summary")}>Summary</button>
            </div>

            {detailTab === "results" && (
              <div className="table-card">
                <div className="table-toolbar"><input placeholder="Search leads…" value={query} onChange={(event) => setQuery(event.target.value)} /><span>{filteredLeads.length} leads</span></div>
                <div className="table-scroll">
                  <table>
                    <thead><tr><th>Name</th><th>Title</th><th>Company</th><th>Email</th><th>Company fit</th><th>Title fit</th><th>Status</th></tr></thead>
                    <tbody>
                      {filteredLeads.slice((page - 1) * pageSize, page * pageSize).map((lead: LeadResult) => (
                        <tr key={lead._id}>
                          <td><strong>{lead.cleanedFullName || lead["Full Name"] || "—"}</strong></td>
                          <td>{lead.Title || "—"}</td>
                          <td>{lead.cleanedCompanyName || lead.Organization || lead["Company Name"] || "—"}</td>
                          <td>{lead.Email || "—"}</td>
                          <td><span className={`fit ${lead.companyFit}`}>{lead.companyFit}</span></td>
                          <td><span className={`fit ${lead.titleFit}`}>{lead.titleFit}</span></td>
                          <td><span className={`status ${lead.status}`}>{lead.status.replaceAll("_", " ")}</span></td>
                        </tr>
                      ))}
                      {!filteredLeads.length && <tr><td colSpan={7} className="empty">No leads found</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div className="pagination">
                  <button className="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
                  <span>Page {page} of {Math.max(1, Math.ceil(filteredLeads.length / pageSize))}</span>
                  <button className="secondary" disabled={page * pageSize >= filteredLeads.length} onClick={() => setPage((value) => value + 1)}>Next</button>
                </div>
              </div>
            )}

            {detailTab === "prompts" && (
              <PromptEditor
                campaign={active}
                busy={busy}
                onSave={savePrompts}
              />
            )}

            {detailTab === "summary" && <Summary campaign={active} />}
          </section>
        )}
      </main>
    </div>
  );
}

function PromptEditor({ campaign, busy, onSave }: { campaign: Campaign; busy: boolean; onSave: (company: string, title: string) => void }) {
  const [company, setCompany] = useState(campaign.companyPrompt);
  const [title, setTitle] = useState(campaign.titlePrompt);
  useEffect(() => { setCompany(campaign.companyPrompt); setTitle(campaign.titlePrompt); }, [campaign.companyPrompt, campaign.titlePrompt]);
  return (
    <div className="prompt-grid">
      <div className="prompt-card"><label>Company-fit prompt</label><textarea value={company} onChange={(event) => setCompany(event.target.value)} /></div>
      <div className="prompt-card"><label>Title-fit prompt</label><textarea value={title} onChange={(event) => setTitle(event.target.value)} /></div>
      <button className="primary prompt-save" onClick={() => onSave(company, title)} disabled={busy}>Save prompts</button>
    </div>
  );
}

function Summary({ campaign }: { campaign: Campaign }) {
  const s = campaign.summary;
  const items = [
    ["Total imported", s.totalImported],
    ["Blank emails", s.blankEmails],
    ["Malformed emails", s.malformedEmails],
    ["Duplicate emails", s.duplicateEmails],
    ["Remaining after preprocessing", s.remainingAfterPreprocessing],
    ["Company fit", s.companyFit],
    ["Company no-fit", s.companyNoFit],
    ["Title fit", s.titleFit],
    ["Title no-fit", s.titleNoFit],
    ["Personal email addresses", s.personalEmails],
    ["Domain mismatches", s.domainMismatches],
    ["Final qualified leads", s.finalQualified]
  ];
  return (
    <div className="summary-grid">
      {items.map(([label, value]) => (
        <div className="metric" key={String(label)}><span>{label}</span><strong>{String(value)}</strong></div>
      ))}
    </div>
  );
}
