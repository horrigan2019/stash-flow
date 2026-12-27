import { NextResponse } from "next/server";
import { parseJsonObject, requireAiAccess, serverApiKey } from "@/lib/ai-access";
import {
  KitchenAiError,
  askClaudeContent,
  cleanImage,
  cleanTags,
  cleanTracked,
  cleanValues,
  describeTracked,
} from "@/lib/kitchen-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 4_000_000;
const NOT_LISTED = "Exact amount not listed on label";

function errorJson(status: number, type: string, message: string) {
  return NextResponse.json({ error: { type, message } }, { status });
}

/**
 * Nutrition Tracker photo scan (Pro). The client compresses the photo on a
 * canvas first (max 1280px, JPEG/WebP ~0.78) and sends which nutrients the
 * user tracks; the reply carries values for only those nutrients.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return errorJson(413, "invalid_request_error", "That photo is too large. Try again with a smaller one.");
  }
  let body: { image?: unknown; tracked?: unknown; note?: unknown; avoid?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return errorJson(400, "invalid_request_error", "Request body must be JSON.");
  }
  const image = cleanImage(body.image);
  if (!image) {
    return errorJson(400, "invalid_request_error", "Send one JPEG, WebP or PNG photo.");
  }
  const tracked = cleanTracked(body.tracked);
  if (!tracked.length) {
    return errorJson(400, "invalid_request_error", "Turn on at least one nutrient to track first.");
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 140) : "";
  const avoid = cleanTags(body.avoid);

  const access = await requireAiAccess();
  if ("error" in access) {
    return errorJson(access.error.status, access.error.type, access.error.message);
  }
  const apiKey = serverApiKey(request);
  if (!apiKey) {
    return errorJson(
      503,
      "configuration_error",
      "Photo AI isn't set up on the server yet (missing ANTHROPIC_API_KEY). Add it in Vercel → Settings → Environment Variables, then Redeploy."
    );
  }

  const avoidRule = avoid.length
    ? `\nThe user must avoid: ${JSON.stringify(avoid)}. If an ingredients list is visible, read it carefully and list every ingredient that is, contains, or is a common hidden source of anything on that list (e.g. "whey" for dairy, "malt" for gluten, "corn syrup" variants for high fructose corn syrup). For each, give "amount" only if the package states it; otherwise use exactly ${JSON.stringify(NOT_LISTED)}. Also flag "may contain" / "made in a facility with" warnings that match. For a plain food photo, list likely matches and say "Not on a label — likely ingredient" as the amount. Never guess amounts.`
    : "";
  const prompt =
    "This photo shows a plate/serving of food, a packaged food's Nutrition Facts panel, and/or its Ingredients list." +
    (note ? ` The user adds: ${JSON.stringify(note)}.` : "") +
    "\nIf it is a label, read the values for ONE serving exactly as printed. If it is food, identify it and estimate a typical single portion as shown." +
    `\nReport values ONLY for these nutrient keys: ${describeTracked(tracked)}. Use the unit given for each key. On a label, copy the printed number exactly; omit a key the label doesn't list rather than guessing.` +
    avoidRule +
    '\nRespond with ONLY JSON shaped like {"itemName": string, "servingSize": string, "isLabel": boolean, "ingredientsVisible": boolean, "values": {"<key>": number}, "flags": [{"ingredient": string, "matches": string (which avoid item), "amount": string}], "confidence": "high"|"medium"|"low"}.' +
    ' If there is no food or label in the photo, respond {"itemName": "", "values": {}, "confidence": "low"}.';

  let text: string;
  try {
    text = await askClaudeContent({
      apiKey,
      maxTokens: 2500,
      content: [
        { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
        { type: "text", text: prompt },
      ],
    });
  } catch (err) {
    const e = err instanceof KitchenAiError ? err : new KitchenAiError("api_error", "Couldn't read that photo right now.");
    return errorJson(e.status, e.type, e.message);
  }

  const parsed = parseJsonObject(text);
  const itemName = String(parsed?.itemName ?? "").trim().slice(0, 80);
  if (!parsed || !itemName) {
    return errorJson(422, "not_food", "We couldn't spot food or a nutrition label in that photo. Try again, closer and in good light.");
  }
  const flags = Array.isArray(parsed.flags)
    ? parsed.flags
        .map((f) => {
          const r = (f || {}) as Record<string, unknown>;
          const ingredient = String(r.ingredient ?? "").trim().slice(0, 80);
          if (!ingredient) return null;
          return {
            ingredient,
            matches: String(r.matches ?? "").trim().slice(0, 60),
            amount: String(r.amount ?? "").trim().slice(0, 60) || NOT_LISTED,
          };
        })
        .filter(Boolean)
        .slice(0, 15)
    : [];
  const confidence = ["high", "medium", "low"].includes(String(parsed.confidence)) ? String(parsed.confidence) : "medium";
  return NextResponse.json({
    itemName,
    servingSize: String(parsed.servingSize ?? "").trim().slice(0, 60),
    isLabel: parsed.isLabel === true,
    ingredientsVisible: parsed.ingredientsVisible === true,
    flags: avoid.length ? flags : [],
    values: cleanValues(parsed.values, tracked),
    confidence,
  });
}
