// The services a visitor can connect. Addresses are fixed here so a request can
// never send a key anywhere else.
export const providers = {
  openrouter: {
    name: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    keys: "https://openrouter.ai/settings/keys",
    first: /^openrouter\/free$/,
  },
  openai: {
    name: "OpenAI",
    base: "https://api.openai.com/v1",
    keys: "https://platform.openai.com/api-keys",
    first: /^gpt-[\d.]+-mini$/,
  },
  anthropic: {
    name: "Claude",
    base: "https://api.anthropic.com",
    keys: "https://platform.claude.com/settings/keys",
    first: /^claude-haiku/,
  },
  google: {
    name: "Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    keys: "https://aistudio.google.com/apikey",
    first: /^gemini-[\d.]+-flash$/,
  },
  groq: {
    name: "Groq",
    base: "https://api.groq.com/openai/v1",
    keys: "https://console.groq.com/keys",
    first: /^openai\/gpt-oss-120b$/,
  },
} as const;
export type Provider = keyof typeof providers;
export type Connection = { provider: Provider; key: string; model: string };

export const isProvider = (x: unknown): x is Provider =>
  typeof x === "string" && Object.hasOwn(providers, x);
export const validKey = (x: string) => /^[\x21-\x7e]{10,400}$/.test(x);
export const validModel = (x: string) => /^[\w.:/~@-]{1,120}$/.test(x);

// Free models are usually paid for with data.
export const mayTrain = (model: string, provider?: Provider) =>
  /:free$|^openrouter\/free$/.test(model) || provider === "google";

// Newest first, with models that can't hold a conversation left out.
export function chatModels(provider: Provider, ids: string[]) {
  const list = ids
    .map((id) => id.replace(/^models\//, ""))
    .filter(
      (id) =>
        validModel(id) &&
        !/embed|whisper|tts|image|audio|realtime|moderation|dall-e|transcribe|guard|safeguard|orpheus|veo|imagen|aqa|sora|davinci|babbage|live/i.test(
          id,
        ),
    )
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return {
    list,
    model:
      list.find((id) => providers[provider].first.test(id)) ?? list[0] ?? "",
  };
}

// Says what went wrong without repeating the provider's text, which can
// include part of the key.
export function explainFailure(status: number | undefined, own?: Provider) {
  const name = own ? providers[own].name : "";
  if (own && (status === 401 || status === 403))
    return `${name} didn’t accept that key. Connect it again.`;
  if (own && status === 402) return `Your ${name} account is out of credit.`;
  if (own && (status === 400 || status === 404))
    return `${name} can’t run this model for Numa. Choose another one.`;
  if (status === 429 || status === 402)
    return own
      ? `You’ve reached your ${name} limit. Wait a little, or choose another model.`
      : "The shared AI model has reached its limit. Connect your own below, or turn it off to use built-in rules.";
  return "The AI model didn’t answer. Try again.";
}
