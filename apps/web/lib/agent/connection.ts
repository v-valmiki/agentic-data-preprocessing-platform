import { isProvider, validKey, validModel, type Connection } from "./providers";

// A visitor's own key stays in this tab unless they ask to keep it longer.
const place = "numa-model",
  trip = "numa-connect";
export function readConnection(): Connection | null {
  try {
    const c = JSON.parse(
      sessionStorage.getItem(place) ?? localStorage.getItem(place) ?? "null",
    );
    return c && isProvider(c.provider) && validKey(c.key) && validModel(c.model)
      ? { provider: c.provider, key: c.key, model: c.model }
      : null;
  } catch {
    return null;
  }
}
export function saveConnection(c: Connection, keep?: boolean) {
  const lasting = keep ?? localStorage.getItem(place) !== null;
  forgetConnection();
  (lasting ? localStorage : sessionStorage).setItem(place, JSON.stringify(c));
}
export function forgetConnection() {
  sessionStorage.removeItem(place);
  localStorage.removeItem(place);
}

const base64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const random = () => base64(crypto.getRandomValues(new Uint8Array(32)));

// Sign in with OpenRouter. PKCE means the returned code is useless elsewhere.
export async function startOpenRouter() {
  const verifier = random(),
    state = random(),
    hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(verifier),
    );
  sessionStorage.setItem(
    trip,
    JSON.stringify({
      verifier,
      state,
      back: location.pathname + location.search,
    }),
  );
  location.assign(
    "https://openrouter.ai/auth?" +
      new URLSearchParams({
        callback_url: location.origin + "/connect",
        code_challenge: base64(new Uint8Array(hash)),
        code_challenge_method: "S256",
        key_label: "Numa",
        // Suggestions the person can change on OpenRouter's page.
        limit: "1",
        expiration: "90-days",
        state,
      }),
  );
}
// Returns the page to go back to.
export async function finishOpenRouter(query: string) {
  const saved = JSON.parse(sessionStorage.getItem(trip) ?? "null"),
    params = new URLSearchParams(query),
    code = params.get("code");
  sessionStorage.removeItem(trip);
  const back: string =
    typeof saved?.back === "string" && /^\/(?!\/)/.test(saved.back)
      ? saved.back
      : "/workspace";
  if (!code) return { back, error: "You didn’t connect OpenRouter." };
  if (!saved || params.get("state") !== saved.state)
    return { back, error: "That sign-in didn’t start in this tab. Try again." };
  const res = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        code_verifier: saved.verifier,
        code_challenge_method: "S256",
      }),
    }).catch(() => null),
    key = res?.ok ? (await res.json().catch(() => null))?.key : "";
  if (typeof key !== "string" || !validKey(key))
    return { back, error: "OpenRouter didn’t finish the sign-in. Try again." };
  saveConnection({ provider: "openrouter", key, model: "openrouter/free" });
  return { back, error: "" };
}

export const ownHeaders = (c: Pick<Connection, "provider" | "key">) => ({
  "X-Numa-Provider": c.provider,
  "X-Numa-Key": c.key,
});
// Checks the key with its provider and lists the models it can use.
export async function listModels(c: Pick<Connection, "provider" | "key">) {
  const res = await fetch("/api/agent/models", {
      method: "POST",
      headers: ownHeaders(c),
    }),
    data = await res.json().catch(() => null);
  if (!res.ok || !data?.model)
    throw Error(data?.error ?? "Numa couldn’t check that key. Try again.");
  return data as { list: string[]; model: string };
}
