"use client";

import { FileUp, LogOut, Play, Send, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { getSession, logout, proposePlan, uploadDataset, type AuthenticatedUser, type Dataset, type PlanProposal } from "@/lib/api";

export function Workspace() {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [instruction, setInstruction] = useState("");
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<PlanProposal | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => {
        if (!active) return;
        setUser(session.user);
      })
      .catch(() => {
        if (active) router.replace("/");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await logout();
    router.replace("/");
  }


  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setDataset(null);
    setUploadError(null);
    setUploading(true);
    try {
      setDataset(await uploadDataset(selected));
    } catch {
      setUploadError("Upload could not be completed. Select the file again to retry.");
    } finally {
      setUploading(false);
    }
  }

  async function handleCreatePlan() {
    if (!dataset || !instruction.trim()) return;
    setPlanning(true);
    setPlanError(null);
    setProposal(null);
    try {
      setProposal(await proposePlan(dataset.id, instruction.trim()));
    } catch {
      setPlanError("The model could not create a safe plan. Refine the request and try again.");
    } finally {
      setPlanning(false);
    }
  }

  if (loading) {
    return <main className="loading-state">Preparing workspace</main>;
  }

  if (!user) {
    return null;
  }

  return (
    <main className="workspace-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-mark compact" aria-hidden="true">AD</span>
          <span>Agentic Data</span>
        </div>
        <div className="topbar-actions">
          <span className="model-chip" title="Current model">{user.default_model}</span>
          <button className="icon-button" type="button" onClick={handleLogout} title="Sign out" aria-label="Sign out">
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section className="workspace-grid" aria-label="Data workspace">
        <aside className="source-pane">
          <div className="pane-heading">
            <p className="eyebrow">Source</p>
            <h2>{file ? file.name : "No dataset selected"}</h2>
          </div>
          <input
            ref={inputRef}
            className="visually-hidden"
            type="file"
            accept=".csv,.tsv,.json,.ndjson,.parquet,.xlsx,.xls"
            onChange={handleFileChange}
          />
          <button className="source-select" type="button" onClick={() => inputRef.current?.click()}>
            <FileUp size={20} aria-hidden="true" />
            <span>{uploading ? "Uploading" : file ? "Choose another file" : "Choose a file"}</span>
          </button>
          {file ? <p className="file-meta">{formatBytes(file.size)} {dataset ? dataset.status.replace("_", " ") : "upload pending"}</p> : null}
          {uploadError ? <p className="form-error" role="alert">{uploadError}</p> : null}
          <p className="quiet-note">Files move directly to private object storage; the web app never proxies their contents.</p>
        </aside>

        <section className="canvas-pane">
          <div className="pane-heading">
            <p className="eyebrow">Pipeline</p>
            <h2>{dataset ? "Describe the outcome" : "Select a source to start"}</h2>
          </div>
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Example: standardize column names, remove duplicate customer records, and keep completed orders"
            disabled={!dataset || uploading}
            maxLength={2000}
          />
          <div className="composer-footer">
            <span>{instruction.length}/2000</span>
            <button className="primary-button" type="button" onClick={handleCreatePlan} disabled={!dataset || !instruction.trim() || planning}>
              <Send size={17} aria-hidden="true" />
              <span>{planning ? "Creating plan" : "Create plan"}</span>
            </button>
          </div>
        </section>

        <aside className="run-pane">
          <div className="pane-heading">
            <p className="eyebrow">Run</p>
            <h2>{proposal?.kind === "clarification" ? "Clarification needed" : proposal ? "Plan ready" : "Waiting for a plan"}</h2>
          </div>
          {proposal?.kind === "clarification" ? (
            <div className="empty-run">
              <Sparkles size={24} aria-hidden="true" />
              {proposal.questions.map((question) => <p key={question.id}>{question.question}</p>)}
            </div>
          ) : null}
          {proposal?.kind === "plan" ? (
            <div className="empty-run">
              <Sparkles size={24} aria-hidden="true" />
              <p>{proposal.summary}</p>
            </div>
          ) : null}
          {!proposal ? (
            <div className="empty-run">
              <Sparkles size={24} aria-hidden="true" />
              <p>Plans are reviewed before any full-data transformation runs.</p>
            </div>
          ) : null}
          {planError ? <p className="form-error" role="alert">{planError}</p> : null}
          <button className="run-button" type="button" disabled>
            <Play size={17} aria-hidden="true" />
            <span>Run approved plan</span>
          </button>
        </aside>
      </section>
    </main>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1_024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${Math.ceil(bytes / 1_024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}
