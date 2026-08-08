"use client";

import { FileUp, LogOut, Play, Send, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { getSession, logout, type AuthenticatedUser } from "@/lib/api";

export function Workspace() {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [instruction, setInstruction] = useState("");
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
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <button className="source-select" type="button" onClick={() => inputRef.current?.click()}>
            <FileUp size={20} aria-hidden="true" />
            <span>{file ? "Choose another file" : "Choose a file"}</span>
          </button>
          {file ? <p className="file-meta">{formatBytes(file.size)} selected locally</p> : null}
          <p className="quiet-note">Files are uploaded directly to private object storage when a run begins.</p>
        </aside>

        <section className="canvas-pane">
          <div className="pane-heading">
            <p className="eyebrow">Pipeline</p>
            <h2>{file ? "Describe the outcome" : "Select a source to start"}</h2>
          </div>
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Example: standardize column names, remove duplicate customer records, and keep completed orders"
            disabled={!file}
            maxLength={2000}
          />
          <div className="composer-footer">
            <span>{instruction.length}/2000</span>
            <button className="primary-button" type="button" disabled={!file || !instruction.trim()}>
              <Send size={17} aria-hidden="true" />
              <span>Create plan</span>
            </button>
          </div>
        </section>

        <aside className="run-pane">
          <div className="pane-heading">
            <p className="eyebrow">Run</p>
            <h2>Waiting for a plan</h2>
          </div>
          <div className="empty-run">
            <Sparkles size={24} aria-hidden="true" />
            <p>Plans are reviewed before any full-data transformation runs.</p>
          </div>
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
