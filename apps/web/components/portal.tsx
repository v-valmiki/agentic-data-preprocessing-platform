"use client";
import {
  useState,
  useEffect,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  CircleHelp,
  ArrowRight,
  ArrowUpRight,
  LockKeyhole,
  UserRound,
  LogOut,
  Search,
  Plus,
  FlaskConical,
  Star,
  Copy,
  Trash2,
  Monitor,
  FileSpreadsheet,
  Eye,
  EyeOff,
} from "lucide-react";
import { forgetConnection } from "@/lib/agent/connection";
import { active, signIn, logout, guest, type Account } from "@/lib/accounts";
import { recent, persist } from "@/lib/files";
import { num, type Book } from "@/lib/lab";
import { a1c, cleanDemo, glucose, sites } from "@/lib/sample";
import { Importer } from "./importer";
import DigitField from "./digit-field";
import dynamic from "next/dynamic";
import Link from "next/link";
import "@/app/studio.css";
import "@/app/portal.css";

const Studio = dynamic(() => import("./studio"), { ssr: false });
const palette = ["#7aa9ff", "#59d9c6", "#ffb275"];
const observations = cleanDemo()
  .versions.at(-1)!
  .rows.filter((r) => Number.isFinite(num(r[a1c])));
function Brand() {
  return (
    <Link
      href="/"
      className="brand"
      aria-label="Numa home"
      style={{ color: "inherit", textDecoration: "none" }}
    >
      <span className="logo" />
      Numa
    </Link>
  );
}
function Plot({ lab = -1 }: { lab?: number }) {
  return (
    <svg viewBox="0 0 450 214" className="mini" aria-hidden="true">
      {[20, 62, 104, 146, 188].map((y) => (
        <path
          key={y}
          d={"M10 " + y + " H440"}
          stroke="currentColor"
          opacity=".16"
          strokeDasharray="4 5"
        />
      ))}
      {sites.map((name, i) =>
        lab === -1 || i === lab ? (
          <g key={name} fill={palette[i]}>
            {observations
              .filter((r) => r.Site === name)
              .map((r, j) => (
                <rect
                  key={j}
                  x={14 + ((num(r[glucose]) - 85) / 175) * 412}
                  y={190 - ((num(r[a1c]) - 4) / 7) * 178}
                  width={lab === -1 ? 8 : 10}
                  height={lab === -1 ? 8 : 10}
                />
              ))}
          </g>
        ) : null,
      )}
    </svg>
  );
}
function Motion({ moving, toggle }: { moving: boolean; toggle: () => void }) {
  return (
    <button onClick={toggle} aria-pressed={moving}>
      background motion [{moving ? "On" : "Off"}]
    </button>
  );
}
const reduced = "(prefers-reduced-motion: reduce)";
const prefersStill = () => matchMedia(reduced).matches;
function watchMotion(changed: () => void) {
  const query = matchMedia(reduced);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}
type Moving = Parameters<typeof Motion>[0];
function destination(path: string) {
  const doc = new URLSearchParams(location.search).get("document");
  return doc && /^[a-zA-Z0-9-]{1,64}$/.test(doc)
    ? path + "?document=" + encodeURIComponent(doc)
    : path;
}
function Login(motion: Moving) {
  const [create, mode] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [visible, reveal] = useState(false);
  return (
    <main className="entry">
      <section className="story">
        <Brand />
        <div className="intro">
          <h1>
            Three hospitals.
            <br />
            <span>One clear view.</span>
          </h1>
          <p>
            Bring measurements together, check what changed and explore the
            results with Numa.
          </p>
          <div className="specimen">
            <div className="pair">
              <b>A1C by average glucose</b>
              <small>{observations.length} results</small>
            </div>
            <Plot />
            <div className="legend">
              {sites.map((l, i) => (
                <small key={l}>
                  <i style={{ background: palette[i] }} />
                  {l}
                </small>
              ))}
            </div>
          </div>
        </div>
        <div className="motion">
          <small>Synthetic study, after cleaning</small>
          <Motion {...motion} />
        </div>
      </section>
      <section className="access">
        <div>
          <Brand />
          <h1>{create ? "Create an account" : "Sign in to Numa"}</h1>
          <p>
            {create
              ? "Keep workflows separate with a local account."
              : "Open your saved lab workflows in this browser."}
          </p>
          <form
            key={String(create)}
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              wait(true);
              fail("");
              try {
                await signIn(
                  String(data.get("username")),
                  String(data.get("password")),
                  create,
                );
                location.replace(destination("/dashboard"));
              } catch (e) {
                fail(e instanceof Error ? e.message : "Sign-in failed");
                wait(false);
              }
            }}
          >
            <label>
              Username
              <div className="field">
                <UserRound size={17} />
                <input
                  required
                  name="username"
                  autoComplete="username"
                  maxLength={40}
                  placeholder="Username"
                  aria-label="Username"
                />
              </div>
            </label>
            <label>
              Password
              <div className="field">
                <LockKeyhole size={17} />
                <input
                  required
                  name="password"
                  minLength={create ? 10 : 1}
                  type={visible ? "text" : "password"}
                  autoComplete={create ? "new-password" : "current-password"}
                  aria-label="Password"
                  placeholder={
                    create ? "At least 10 characters" : "Your password"
                  }
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => reveal(!visible)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            {create && (
              <small>
                There’s no password reset or cloud backup. Keep your password
                and export your work before clearing browser data.
              </small>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary cta" disabled={busy}>
              {busy ? "Opening…" : create ? "Create account" : "Sign in"}{" "}
              <ArrowRight size={17} />
            </button>
          </form>
          <button
            className="switch"
            disabled={busy}
            onClick={() => {
              mode(!create);
              reveal(false);
              fail("");
            }}
          >
            {create ? "Already registered? Sign in" : "Create a local account"}
          </button>
          <div className="or">or</div>
          <button
            className="cta guest"
            disabled={busy}
            onClick={() => {
              try {
                guest();
                location.replace(destination("/dashboard"));
              } catch {
                fail("Enable browser storage to continue.");
              }
            }}
          >
            <FlaskConical size={16} />
            Continue as guest
          </button>
          <small className="notice">
            Guest mode includes the sample study and any workflows saved here
            before sign-in was added.
          </small>
          <div className="motion">
            <Motion {...motion} />
          </div>
        </div>
      </section>
    </main>
  );
}
function Dashboard({ account, ...motion }: { account: Account } & Moving) {
  const [items, list] = useState<Book[]>([]),
    [query, search] = useState(""),
    [stars, star] = useState<string[]>([]),
    [only, filter] = useState(false),
    [error, fail] = useState(""),
    [loading, wait] = useState(true),
    [importing, open] = useState(false),
    [request, ask] = useState(""),
    [target, aim] = useState("example");
  const storage = "numa-favorites-" + account.id;
  useEffect(() => {
    recent(account)
      .then((books) => {
        list(books);
        star(JSON.parse(localStorage.getItem(storage) || "[]"));
      })
      .catch(() => fail("Could not open browser storage."))
      .finally(() => wait(false));
  }, [account, storage]);
  const visible = items.filter(
    (b) =>
      (!only || stars.includes(b.id)) &&
      b.title.toLowerCase().includes(query.toLowerCase()),
  );
  async function write(b: Book, remove = false, launch = false) {
    try {
      await persist(b, remove, account);
      if (launch) {
        location.href = "/workspace?document=" + b.id;
        return;
      }
      list(await recent(account));
    } catch {
      open(false);
      fail("Could not save this change. Check your browser storage.");
    }
  }
  return (
    <div className="hub">
      <header>
        <Brand />
        <span className="spacer" />
        <a href="/workspace?document=example&tour=1">
          <CircleHelp size={17} />
          Help
        </a>
        <span className="person">{account.name}</span>
        <button
          onClick={() => {
            logout();
            forgetConnection();
            location.replace("/");
          }}
        >
          <LogOut size={16} />
          Sign out
        </button>
      </header>
      <main>
        <div className="pair lead">
          <div>
            <h1>Your workflows</h1>
            <p>
              <Monitor size={15} />
              {account.key
                ? "Saved to your account, in this browser only"
                : "Anyone using this browser can open guest workflows"}
            </p>
          </div>
          <button className="primary" onClick={() => open(true)}>
            <Plus size={17} />
            New workflow
          </button>
        </div>
        <form
          className="askbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (!request.trim()) return;
            sessionStorage.setItem("numa-ask", request.trim());
            location.assign(
              "/workspace?document=" + encodeURIComponent(target),
            );
          }}
        >
          <h2>What do you want to do with your data?</h2>
          <textarea
            aria-label="What do you want to do with your data?"
            placeholder="Clean this up, then show me how A1C relates to glucose"
            maxLength={2000}
            rows={2}
            value={request}
            onChange={(e) => ask(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="pair">
            <label>
              Use
              <select value={target} onChange={(e) => aim(e.target.value)}>
                <option value="example">Sample: three hospitals</option>
                {items.slice(0, 20).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" disabled={!request.trim()}>
              Ask Numa <ArrowRight size={16} />
            </button>
          </div>
        </form>
        <section>
          <div className="pair">
            <h2>Clean up a sample study</h2>
            <a href="/workspace?practice=1">
              Practice joining files <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="templates">
            {["Three hospitals", "North", "West", "East"].map((name, i) => (
              <a
                key={name}
                style={
                  {
                    "--tone": i ? palette[i - 1] : "var(--ink)",
                  } as CSSProperties
                }
                href={
                  "/workspace?document=example" + (i ? "-" + sites[i - 1] : "")
                }
              >
                <Plot lab={i - 1} />
                <div>
                  <b>{name}</b>
                  <small>
                    {
                      [
                        "89 rows · 5 problems to fix",
                        "28 rows · CSV",
                        "28 rows · Excel",
                        "33 rows · TSV",
                      ][i]
                    }
                  </small>
                  <ArrowUpRight size={17} />
                </div>
              </a>
            ))}
          </div>
          <div className="shortcuts">
            <small>Or start from the cleaned study</small>
            {[
              ["Quality", "Check"],
              ["Model", "Predict"],
              ["Simulation", "Estimate"],
            ].map(([t, label]) => (
              <a key={t} href={"/workspace?document=example-clean&view=" + t}>
                {label}
                <ArrowRight size={13} />
              </a>
            ))}
          </div>
        </section>
        <section className="recents">
          <div className="pair">
            <h2>Recent workflows</h2>
            <span className="spacer" />
            <button aria-pressed={only} onClick={() => filter(!only)}>
              <Star size={16} fill={only ? "currentColor" : "none"} />
              Favorites
            </button>
            <div className="field">
              <Search size={16} />
              <input
                aria-label="Search workflows"
                placeholder="Search workflows"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          {!visible.length ? (
            <div className="zero">
              <FileSpreadsheet size={26} />
              <h3>
                {loading
                  ? "Opening workflows…"
                  : items.length
                    ? "No matching workflows"
                    : "Start your first workflow"}
              </h3>
              <p>
                {items.length
                  ? "Change your search or favorites filter."
                  : "Import files or edit a sample to save it here."}
              </p>
            </div>
          ) : (
            visible.map((b) => {
              const favorite = stars.includes(b.id);
              return (
                <div className="bookline" key={b.id}>
                  <button
                    title={favorite ? "Remove favorite" : "Add favorite"}
                    onClick={() => {
                      const next = favorite
                        ? stars.filter((id) => id !== b.id)
                        : [...stars, b.id];
                      localStorage.setItem(storage, JSON.stringify(next));
                      star(next);
                    }}
                  >
                    <Star size={16} fill={favorite ? "#ffb275" : "none"} />
                  </button>
                  <a href={"/workspace?document=" + b.id}>
                    <b>{b.title}</b>
                    <small>
                      {b.versions.at(-1)?.rows.length} rows · v
                      {b.versions.length}
                    </small>
                  </a>
                  <small>{new Date(b.updated).toLocaleString()}</small>
                  <button
                    title="Duplicate"
                    onClick={() =>
                      write({
                        ...b,
                        id: crypto.randomUUID(),
                        title: b.title + " copy",
                        updated: Date.now(),
                      })
                    }
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    title="Delete"
                    onClick={() => {
                      if (
                        confirm("Delete " + b.title + " and all its versions?")
                      )
                        write(b, true);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })
          )}
        </section>
      </main>
      <footer className="motion">
        <Motion {...motion} />
      </footer>
      {importing && (
        <Importer
          existing={[]}
          close={() => open(false)}
          commit={(sources, rows, recipe) => {
            open(false);
            const now = Date.now();
            write(
              {
                id: crypto.randomUUID(),
                title:
                  sources[0].name.split(".")[0] +
                  (sources.length > 1 ? " collection" : ""),
                sources,
                versions: [
                  {
                    title: "Imported " + sources.length + " sources",
                    at: now,
                    recipe,
                    rows,
                  },
                ],
                updated: now,
              },
              false,
              true,
            );
          }}
        />
      )}
    </div>
  );
}
export default function Portal({
  screen,
}: {
  screen: "entry" | "dashboard" | "workspace";
}) {
  const [account, set] = useState<Account | null | undefined>(),
    [choice, choose] = useState<boolean>();
  const still = useSyncExternalStore(watchMotion, prefersStill, () => true);
  const moving = choice ?? !still;
  const motion = { moving, toggle: () => choose(!moving) };
  useEffect(() => {
    let enabled = true,
      timeout: number | undefined;
    const verify = async () => {
      const params = new URLSearchParams(location.search);
      let a = await active();
      if (!enabled) return;
      if (
        !a &&
        screen === "workspace" &&
        params.get("sample") === "1" &&
        params.get("document") === "example"
      ) {
        try {
          guest();
          a = await active();
        } catch {
          // Fall through to the sign-in page when session storage is blocked.
        }
      }
      if (!enabled) return;
      if (!a && screen !== "entry") {
        location.replace(destination("/sign-in"));
        return;
      }
      if (a && screen === "entry") {
        location.replace(destination("/dashboard"));
        return;
      }
      if (
        a &&
        screen === "dashboard" &&
        new URLSearchParams(location.search).has("document")
      ) {
        location.replace(destination("/workspace"));
        return;
      }
      set(a);
      if (a) {
        clearTimeout(timeout);
        timeout = window.setTimeout(
          () => {
            logout();
            forgetConnection();
            location.replace("/");
          },
          Math.max(0, a.expires - Date.now()),
        );
      }
    };
    verify();
    const restore = (ev: PageTransitionEvent) => {
      if (ev.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      enabled = false;
      clearTimeout(timeout);
      window.removeEventListener("pageshow", restore);
    };
  }, [screen]);
  if (account && screen === "workspace") return <Studio account={account} />;
  return (
    <div className="studio portal">
      {screen !== "workspace" && <DigitField moving={moving} />}
      {account === undefined ? (
        <div className="opening">Opening Numa…</div>
      ) : account ? (
        <Dashboard account={account} {...motion} />
      ) : (
        <Login {...motion} />
      )}
    </div>
  );
}
