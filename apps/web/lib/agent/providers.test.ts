import { afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/agent/route";
import { POST as check } from "@/app/api/agent/models/route";
import { finishOpenRouter } from "./connection";
import { chatModels, explainFailure, mayTrain } from "./providers";
import { chat } from "./server";

const key = "sk-visitor-secret-123456";
const ask = (headers: Record<string, string>) =>
  POST(
    new Request("http://numa.test/api/agent", {
      method: "POST",
      headers: { host: "numa.test", ...headers },
      body: JSON.stringify({
        session: crypto.randomUUID(),
        rows: 1,
        columns: [{ name: "A", type: "number" }],
        messages: [{ role: "user", text: "hello" }],
        spans: [],
      }),
    }),
  );
const own = {
  "x-numa-provider": "openai",
  "x-numa-key": key,
  "x-numa-model": "gpt-9-mini",
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("picks a current chat model from a provider's list", () => {
  expect(
    chatModels("openai", [
      "gpt-4.1-mini",
      "gpt-10-mini",
      "gpt-9-mini",
      "text-embedding-3-small",
      "gpt-4o-mini-tts",
    ]),
  ).toEqual({
    list: ["gpt-10-mini", "gpt-9-mini", "gpt-4.1-mini"],
    model: "gpt-10-mini",
  });
  expect(chatModels("google", ["models/gemini-3-flash"]).model).toBe(
    "gemini-3-flash",
  );
});
it("warns about models that may train on what they receive", () => {
  expect(mayTrain("openrouter/free")).toBe(true);
  expect(mayTrain("z/glm:free", "openrouter")).toBe(true);
  expect(mayTrain("gpt-9-mini", "openai")).toBe(false);
});
it("explains the shared limit and a visitor's own limit differently", () => {
  expect(explainFailure(429)).toMatch(/shared/);
  expect(explainFailure(429, "groq")).toMatch(/your Groq limit/);
});
it("never sends a visitor's key to the owner's server address", async () => {
  vi.stubEnv("OPENAI_BASE_URL", "http://owner.test/v1");
  vi.stubEnv("OPENAI_API_KEY", "owner-key-123456");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const sent: string[] = [];
  vi.stubGlobal(
    "fetch",
    async (url: string | URL | Request, o?: RequestInit) => {
      sent.push(String(url instanceof Request ? url.url : url));
      expect(new Headers(o?.headers).get("authorization")).toBe(
        "Bearer " + key,
      );
      return Response.json(
        { error: { message: `Incorrect API key provided: ${key}` } },
        { status: 401 },
      );
    },
  );
  const answer = await (await ask(own)).text();
  expect(sent.length).toBeGreaterThan(0);
  for (const url of sent) expect(url).toMatch(/^https:\/\/api\.openai\.com\//);
  expect(answer).toMatch(/didn’t accept that key/);
  expect(answer + JSON.stringify(log.mock.calls)).not.toContain(key);
});
it("uses a visitor's key even when the site has none, and nothing else does", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  expect((await GET().json()).ready).toBe(false);
  expect((await ask({})).status).toBe(503);
  expect((await ask({ ...own, "x-numa-provider": "evil" })).status).toBe(400);
  expect((await ask({ ...own, origin: "https://evil.example" })).status).toBe(
    403,
  );
});
it("reports a key the provider refuses", async () => {
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 401 }));
  const res = await check(
    new Request("http://numa.test/api/agent/models", {
      method: "POST",
      headers: { host: "numa.test", ...own },
    }),
  );
  expect(res.status).toBe(400);
  expect((await res.json()).error).toMatch(/OpenAI didn’t accept/);
});
it("rejects odd model names", () => {
  expect(() => chat({ key, model: "a b\n", base: "https://x.test" })).toThrow();
});
it("finishes an OpenRouter sign-in only for the tab that started it", async () => {
  const store = new Map<string, string>(),
    storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  });
  const sent = vi.fn(async (..._: unknown[]) => Response.json({ key }));
  vi.stubGlobal("fetch", sent);
  const begin = (back: string) =>
    store.set(
      "numa-connect",
      JSON.stringify({ verifier: "v", state: "s", back }),
    );
  begin("/workspace?document=1");
  expect((await finishOpenRouter("?code=c&state=other")).error).toBeTruthy();
  expect((await finishOpenRouter("?code=c&state=s")).error).toBeTruthy();
  expect(sent).not.toHaveBeenCalled();
  begin("//evil.example");
  expect(await finishOpenRouter("?code=c&state=s")).toEqual({
    back: "/workspace",
    error: "",
  });
  expect(store.get("numa-model")).toContain(key);
});
