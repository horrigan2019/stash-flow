import { NextResponse } from "next/server";
import { parseJsonObject, requireAiAccess, serverApiKey } from "@/lib/ai-access";
import { BUILT_IN_NUTRIENTS, KitchenAiError, askClaudeContent, cleanImage, cleanTags } from "@/lib/kitchen-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 4_000_000;

function errorJson(status: number, type: string, message: string) {
  return NextResponse.json({ error: { type, message } }, { status });
}

/**
 * Read a photo of a doctor's or nutritionist's diet sheet into suggested
 * avoid tags and daily limits (Pro). Nothing is stored here: the photo is
 * used for this one call, and the user confirms what to keep on the phone.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return errorJson(413, "invalid_request_error", "That photo is too large. Try again with a smaller one.");
  }
  let body: { image?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return errorJson(400, "invalid_request_error", "Request body must be JSON.");
  }
  const image = cleanImage(body.image);
  if (!image) return errorJson(400, "invalid_request_error", "Send one JPEG, WebP or PNG photo.");

  const access = await requireAiAccess();
  if ("error" in access) return errorJson(access.error.status, access.error.type, access.error.message);
  const apiKey = serverApiKey(request);
  if (!apiKey) {
    return errorJson(503, "configuration_error", "Photo AI isn't set up on the server yet (missing ANTHROPIC_API_KEY).");
  }

  const keys = Object.entries(BUILT_IN_NUTRIENTS)
    .map(([key, v]) => `"${key}" (${v.label}, ${v.unit})`)
    .join(", ");
  const prompt =
    "This is a photo of diet instructions from a doctor, dietitian or nutritionist (or a printed diet plan)." +
    " Read ONLY what it actually says. Do not add advice of your own." +
    '\n1. avoid: foods or ingredients it says to avoid (short names, e.g. "high fructose corn syrup", "shellfish").' +
    `\n2. limits: daily maximums or targets it states. Use these keys when they fit: ${keys}; convert to that unit.` +
    ' For anything else use key "other" with its own label and unit. "kind" is "max" for a limit or "target" for a goal to reach.' +
    "\n3. notes: up to 3 short reminders it gives that don't fit above." +
    '\nRespond with ONLY JSON like {"readable": true, "avoid": [string], "limits": [{"key": string, "label": string, "amount": number, "unit": string, "kind": "max"|"target"}], "notes": [string]}.' +
    ' If the photo isn\'t a diet sheet or can\'t be read, respond {"readable": false}.';

  let text: string;
  try {
    text = await askClaudeContent({
      apiKey,
      maxTokens: 2000,
      content: [
        { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
        { type: "text", text: prompt },
      ],
    });
  } catch (err) {
    const e = err instanceof KitchenAiError ? err : new KitchenAiError("api_error", "Couldn't read that sheet right now.");
    return errorJson(e.status, e.type, e.message);
  }

  const parsed = parseJsonObject(text);
  if (!parsed || parsed.readable === false) {
    return errorJson(422, "not_food", "We couldn't read diet instructions in that photo. Try again, flat and in good light.");
  }
  const limits = (Array.isArray(parsed.limits) ? parsed.limits : [])
    .map((l) => {
      const r = (l || {}) as Record<string, unknown>;
      const amount = Number(r.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return null;
      const key = String(r.key ?? "");
      const builtIn = BUILT_IN_NUTRIENTS[key];
      const label = builtIn ? builtIn.label : String(r.label ?? "").trim().slice(0, 30);
      if (!label) return null;
      return {
        key: builtIn ? key : "other",
        label,
        unit: builtIn ? builtIn.unit : String(r.unit ?? "").trim().slice(0, 8),
        amount: Math.round(amount * 10) / 10,
        kind: r.kind === "target" ? "target" : "max",
      };
    })
    .filter(Boolean)
    .slice(0, 12);
  return NextResponse.json({
    avoid: cleanTags(parsed.avoid, 25, 50),
    limits,
    notes: cleanTags(parsed.notes, 3, 160),
  });
}
