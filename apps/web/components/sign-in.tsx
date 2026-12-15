"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { beginOpenRouterAuth } from "@/lib/api";

export function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleContinue() {
    setPending(true);
    setError(null);
    try {
      const authorizationUrl = await beginOpenRouterAuth("/legacy/workspace");
      window.location.assign(authorizationUrl);
    } catch {
      setPending(false);
      setError("The sign-in service is unavailable. Please try again shortly.");
    }
  }

  return (
    <main className="sign-in-shell">
      <section className="sign-in-panel" aria-labelledby="sign-in-title">
        <div className="brand-mark" aria-hidden="true">
          AD
        </div>
        <p className="eyebrow">Agentic Data Preprocessing Platform</p>
        <h1 id="sign-in-title">A safer way to prepare data.</h1>
        <p className="sign-in-copy">
          Sign in through OpenRouter to choose a model with your own provider account.
        </p>
        <button className="primary-button" type="button" onClick={handleContinue} disabled={pending}>
          <span>{pending ? "Opening sign-in" : "Continue with OpenRouter"}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="security-note">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>Provider credentials stay in an encrypted, short-lived server-side session.</span>
        </div>
      </section>
    </main>
  );
}
