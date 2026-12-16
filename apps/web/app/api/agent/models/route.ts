import { chatModels, explainFailure } from "@/lib/agent/providers";
import {
  fromElsewhere,
  limited,
  modelIds,
  ownKey,
  refuse,
  visitor,
} from "@/lib/agent/server";

// Checks a visitor's key and lists what it can use. Nothing is stored.
export async function POST(req: Request) {
  if (fromElsewhere(req)) return refuse(403, "Open Numa to connect a model.");
  if (limited("models:" + visitor(req), 10))
    return refuse(429, "That’s a lot at once. Try again in a minute.");
  const own = ownKey(req);
  if (!own || own === "bad")
    return refuse(400, "That doesn’t look like an API key.");
  try {
    const found = chatModels(
      own.provider,
      await modelIds(own.provider, own.key),
    );
    if (!found.model) return refuse(404, "That key has no chat models.");
    return Response.json(found, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return refuse(
      400,
      explainFailure((e as { status?: number }).status, own.provider),
    );
  }
}
