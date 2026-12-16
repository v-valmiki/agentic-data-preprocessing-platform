import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";
import {
  isProvider,
  providers,
  validKey,
  validModel,
  type Provider,
} from "./providers";

export const refuse = (status: number, error: string) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export const fromElsewhere = (req: Request) => {
  const from = req.headers.get("origin");
  return !!from && URL.parse(from)?.host !== req.headers.get("host");
};
export const visitor = (req: Request) =>
  "ip:" + (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");

// Per server instance. The provider's own limit is the one that always holds.
const rates = new Map<string, { until: number; n: number }>();
export function limited(id: string, most = 30) {
  const now = Date.now();
  if (rates.size > 5000)
    for (const [k, v] of rates) if (v.until <= now) rates.delete(k);
  let r = rates.get(id);
  if (!r || r.until <= now) {
    r = { n: 0, until: now + 60000 };
    rates.set(id, r);
  }
  return ++r.n > most;
}

// A visitor's key is used for this request only. Never log or trace it.
export function ownKey(req: Request) {
  const provider = req.headers.get("x-numa-provider"),
    key = req.headers.get("x-numa-key") ?? "",
    model = req.headers.get("x-numa-model") ?? "";
  if (!provider && !key) return null;
  return isProvider(provider) && validKey(key)
    ? { provider, key, model }
    : "bad";
}

type Choice = { provider?: Provider; key: string; model: string; base: string };
export function chat({ provider, key, model, base }: Choice) {
  if (!validModel(model)) throw Error("Unknown model name");
  const common = { model, apiKey: key, maxRetries: 1, maxTokens: 3000 };
  return provider === "anthropic"
    ? new ChatAnthropic({
        ...common,
        anthropicApiUrl: base,
        clientOptions: { timeout: 50000 },
      })
    : new ChatOpenAI({
        ...common,
        timeout: 50000,
        streamUsage: true,
        // Always set, or the SDK would fall back to the owner's address.
        configuration: { baseURL: base },
      });
}

export async function modelIds(provider: Provider, key: string) {
  const { base } = providers[provider],
    get = async (path: string) => {
      const res = await fetch(base + path, {
        headers:
          provider === "anthropic"
            ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
            : { Authorization: "Bearer " + key },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      // Google reports a wrong key as a bad request.
      if (!res.ok)
        throw Object.assign(Error("refused"), {
          status: res.status === 400 ? 401 : res.status,
        });
      return res.json();
    };
  type Entry = { id: string; supported_parameters?: string[] };
  if (provider !== "openrouter")
    return (
      (await get(provider === "anthropic" ? "/v1/models?limit=100" : "/models"))
        .data as Entry[]
    ).map((m) => m.id);
  // This list is public, so the key needs its own check.
  await get("/key");
  return ((await get("/models")).data as Entry[])
    .filter((m) => m.supported_parameters?.includes("tools"))
    .map((m) => m.id);
}
