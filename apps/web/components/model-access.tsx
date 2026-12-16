import { useState } from "react";
import {
  forgetConnection,
  listModels,
  saveConnection,
  startOpenRouter,
} from "@/lib/agent/connection";
import {
  isProvider,
  mayTrain,
  providers,
  type Provider,
} from "@/lib/agent/providers";
import { Cpu, LockKeyhole } from "lucide-react";
import type { Agent } from "@/lib/agent/graph";
import { errorMessage } from "@/lib/statistics";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
async function auth() {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url!, anon!).auth;
}
// Only deployments that limit the model to approved accounts need a token.
export async function modelToken() {
  if (!url || !anon) return "";
  const { data } = await (await auth()).getSession();
  return data.session?.access_token ?? "";
}

// Says plainly what is doing the thinking and what leaves the browser.
export function ModelAccess({ agent }: { agent: Agent }) {
  const [open, show] = useState(false),
    [email, enter] = useState(""),
    [reply, respond] = useState(""),
    [local, choose] = useState(agent.local),
    [provider, pick] = useState<Provider>("openai"),
    [key, paste] = useState(""),
    [keep, remember] = useState(false),
    [checking, check] = useState(false),
    [models, list] = useState<string[]>([]);
  const { status, own } = agent,
    ready = !!(own || status?.ready),
    on = ready && !local;
  async function connect() {
    check(true);
    respond("");
    try {
      const found = await listModels({ provider, key: key.trim() }),
        next = { provider, key: key.trim(), model: found.model };
      saveConnection(next, keep);
      agent.useOwn(next);
      list(found.list);
      choose(false);
      paste("");
    } catch (e) {
      respond(errorMessage(e));
    }
    check(false);
  }
  async function browse() {
    if (!own || models.length) return;
    try {
      list((await listModels(own)).list);
    } catch (e) {
      respond(errorMessage(e));
    }
  }
  async function attempt(work: () => Promise<{ error: Error | null }>) {
    try {
      const { error } = await work();
      if (error) respond(error.message);
    } catch (e) {
      respond(errorMessage(e));
    }
  }
  return (
    <div className="access">
      <button
        className="quiet"
        aria-expanded={open}
        onClick={() => {
          show(!open);
          if (!open) browse();
        }}
      >
        {on ? <Cpu size={14} /> : <LockKeyhole size={14} />}
        {on
          ? agent.modelName
          : ready
            ? "Built-in rules"
            : "Connect an AI model"}
      </button>
      {open && (
        <section>
          <p>
            {on
              ? "An AI model plans each step. It receives your messages, column names, summaries and a few example rows. The full table stays in this browser."
              : ready
                ? "Simple rules plan each step, and nothing leaves this browser. They understand fewer requests than the AI model."
                : "Simple rules are planning each step, so Numa only understands common requests. Connect an AI model to ask for anything."}
          </p>
          {on && mayTrain(agent.modelName, own?.provider) && (
            <p>
              <b>Don’t send private data.</b> Free models may keep what they
              receive and train on it.
            </p>
          )}
          {on && status?.tracing && (
            <p>
              {status.content && !own
                ? "Your messages and the tool results are also recorded in Langfuse."
                : "Timings and token counts are also recorded in Langfuse."}
            </p>
          )}
          {ready && (
            <label>
              <input
                type="checkbox"
                checked={!local}
                disabled={agent.busy}
                onChange={(e) => {
                  agent.useRules(!e.target.checked);
                  choose(!e.target.checked);
                }}
              />{" "}
              Use the AI model
            </label>
          )}
          {on && !own && status!.access === "account" && (
            <>
              <p>The AI model needs an approved account.</p>
              <input
                type="email"
                aria-label="Email address"
                placeholder="Email address"
                value={email}
                onChange={(e) => enter(e.target.value)}
              />
              <button
                onClick={() =>
                  attempt(async () => {
                    const r = await (await auth()).signInWithOtp({ email });
                    if (!r.error)
                      respond("Check your email for a sign-in link.");
                    return r;
                  })
                }
              >
                Email me a sign-in link
              </button>
              <button
                onClick={() =>
                  attempt(async () =>
                    (await auth()).signInWithOAuth({ provider: "google" }),
                  )
                }
              >
                Continue with Google
              </button>
              <button
                onClick={() => attempt(async () => (await auth()).signOut())}
              >
                Sign out
              </button>
            </>
          )}
          {own ? (
            <>
              <label>
                {providers[own.provider].name} model
                <select
                  value={own.model}
                  disabled={agent.busy}
                  onChange={(e) => {
                    const next = { ...own, model: e.target.value };
                    saveConnection(next);
                    agent.useOwn(next);
                    choose(false);
                  }}
                >
                  {[...new Set([own.model, ...models])].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <button
                disabled={agent.busy}
                onClick={() => {
                  forgetConnection();
                  agent.useOwn(null);
                  list([]);
                }}
              >
                Disconnect {providers[own.provider].name}
              </button>
            </>
          ) : (
            <div className="own">
              <b>Use your own AI model</b>
              <button
                className="primary"
                disabled={agent.busy}
                onClick={() =>
                  startOpenRouter().catch((e) => respond(errorMessage(e)))
                }
              >
                Sign in with OpenRouter
              </button>
              <small>Has free models. You don’t need a card.</small>
              <details>
                <summary>Or paste an API key</summary>
                <label>
                  Service
                  <select
                    value={provider}
                    onChange={(e) =>
                      isProvider(e.target.value) && pick(e.target.value)
                    }
                  >
                    {Object.entries(providers).map(([id, p]) => (
                      <option key={id} value={id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  API key
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={key}
                    onChange={(e) => paste(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && key.trim() && !checking)
                        connect();
                    }}
                  />
                </label>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={keep}
                    onChange={(e) => remember(e.target.checked)}
                  />{" "}
                  Remember it on this device
                </label>
                <button
                  disabled={!key.trim() || checking || agent.busy}
                  onClick={connect}
                >
                  {checking ? "Checking…" : "Connect"}
                </button>
                <small>
                  Your key is saved only in this browser. It passes through
                  Numa’s server to reach {providers[provider].name} and isn’t
                  stored there. Their charges apply.{" "}
                  <a
                    href={providers[provider].keys}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Get a key
                  </a>
                </small>
              </details>
            </div>
          )}
          {reply && <p role="status">{reply}</p>}
        </section>
      )}
    </div>
  );
}
