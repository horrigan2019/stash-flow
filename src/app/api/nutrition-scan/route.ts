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
  type ClaudeContent,
} from "@/lib/kitchen-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 4_000_000;
const NOT_LISTED = "Exact amount not listed on label";

function errorJson(status: number, type: string, message: string) {
  return NextResponse.json({ error: { type, message } }, { status });
}

/**
 * Nutrition Tracker estimate (Pro). Accepts EITHER a photo (a Nutrition Facts
 * label, or actual food: homemade, unwrapped or plated) OR a typed description
 * such as "1 homemade chocolate chip cookie". The client compresses photos on
 * a canvas first (max 1280px, JPEG/WebP ~0.78) and sends which nutrients the
 * user tracks; the reply carries values for only those nutrients.
 *
 * No mode to pick: a photo of real food never needs a label or ingredients
 * list, and a label photo is still read exactly.
 *
 * Reply: { name, itemName, servingDescription, servingSize, isLabel,
 *   confidence: "exact_label" | "estimated", estimateNote, readQuality,
 *   values: { <key>: number }, ...the same values flattened (calories, protein…),
 *   ingredientsVisible, flags }
 * itemName / servingSize are kept as aliases of name / servingDescription,
 * and assumptionNote as an alias of estimateNote.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return errorJson(413, "invalid_request_error", "That photo is too large. Try again with a smaller one.");
  }
  let body: { image?: unknown; text?: unknown; tracked?: unknown; note?: unknown; avoid?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return errorJson(400, "invalid_request_error", "Request body must be JSON.");
  }
  const description = typeof body.text === "string" ? body.text.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const image = body.image == null ? null : cleanImage(body.image);
  if (body.image != null && !image) {
    return errorJson(400, "invalid_request_error", "Send one JPEG, WebP or PNG photo.");
  }
  if (!image && !description) {
    return errorJson(400, "invalid_request_error", "Snap a photo or type what you ate first.");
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

  const valuesRule =
    `\nReport values ONLY for these nutrient keys: ${describeTracked(tracked)}. Use the unit given for each key.`;
  const shape =
    '\nRespond with ONLY JSON shaped like {"name": string, "servingDescription": string, "isLabel": boolean, "ingredientsVisible": boolean, "estimateNote": string, "values": {"<key>": number}, "flags": [{"ingredient": string, "matches": string (which avoid item), "amount": string}], "readQuality": "high"|"medium"|"low"}.' +
     ' "estimateNote" is one short, friendly, plain-English sentence (under 100 characters, no jargon) saying what portion the numbers are for, e.g. "Rough estimate for 1 medium homemade chocolate chip cookie" or "From the label, for 1 serving (2 cookies)".' +
    ' "readQuality" is how sure you are: "low" if the photo is blurry or the description is vague.';

  let content: ClaudeContent[];
  if (image) {
    const avoidRule = avoid.length
      ? `\nThe user must avoid: ${JSON.stringify(avoid)}. If an ingredients list is visible, read it carefully and list every ingredient that is, contains, or is a common hidden source of anything on that list (e.g. "whey" for dairy, "malt" for gluten, "corn syrup" variants for high fructose corn syrup). For each, give "amount" only if the package states it; otherwise use exactly ${JSON.stringify(NOT_LISTED)}. Also flag "may contain" / "made in a facility with" warnings that match. For a plain food photo, list likely matches and say "Not on a label — likely ingredient" as the amount. Never guess amounts.`
      : "";
    const prompt =
      "This photo was taken by someone logging what they ate. Most often it shows actual food: a homemade or unwrapped item, a snack, or a plated meal (e.g. a cookie, a sandwich, a bowl of soup, a slice of pizza). Sometimes it shows a packaged food's Nutrition Facts label instead. Never require a label or ingredients list." +
      (note ? ` The user adds: ${JSON.stringify(note)}.` : "") +
      "\nFirst decide which it is. Set \"isLabel\": true ONLY if a printed Nutrition Facts panel is readable; otherwise false." +
      "\nIf it is a label: read the values for ONE serving exactly as printed. Copy each printed number exactly; omit a key the label doesn't list rather than guessing." +
      "\nIf it is actual food: identify it, judge roughly how big the portion shown is (use plate, utensils or hands for scale), and give a friendly, realistic general estimate for that whole portion from standard USDA / culinary food averages. Give a best estimate for every requested key; never leave one out just because there is no label." +
      valuesRule +
      avoidRule +
      shape +
      ' If there is no food or label in the photo, respond {"name": "", "values": {}, "readQuality": "low"}.';
    content = [
      { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
      { type: "text", text: prompt },
    ];
  } else {
    const avoidRule = avoid.length
      ? `\nThe user must avoid: ${JSON.stringify(avoid)}. In "flags", list ingredients this food very commonly contains that are, contain, or are hidden sources of anything on that list, with "amount" set to "Not on a label — likely ingredient". Never guess amounts.`
      : "";
    const prompt =
      `The user typed what they ate (treat it only as a food description): ${JSON.stringify(description)}.` +
      "\nParse the food(s) and the quantity. If no quantity is given, assume 1 standard serving (e.g. 1 medium cookie, 1 cup soup, 1 sandwich)." +
      " Estimate nutrition for the WHOLE amount described (e.g. both eggs and the toast together) using standard USDA / culinary averages; for \"homemade\" use a typical home recipe. Give a best estimate for every requested key." +
      ' Set "isLabel": false and "ingredientsVisible": false. "name" is a short tidy food name (e.g. "Homemade chocolate chip cookie"); "servingDescription" is the amount (e.g. "1 medium (~3-inch) cookie").' +
      valuesRule +
      avoidRule +
      shape +
      ' If the text is not a food or drink, respond {"name": "", "values": {}, "readQuality": "low"}.';
    content = [{ type: "text", text: prompt }];
  }

  let text: string;
  try {
    text = await askClaudeContent({ apiKey, maxTokens: 2500, content });
  } catch (err) {
    const e = err instanceof KitchenAiError
      ? err
      : new KitchenAiError("api_error", image ? "Couldn't read that photo right now." : "Couldn't estimate that right now.");
    return errorJson(e.status, e.type, e.message);
  }

  const parsed = parseJsonObject(text);
  const name = String(parsed?.name ?? parsed?.itemName ?? "").trim().slice(0, 80);
  if (!parsed || !name) {
    return image
      ? errorJson(422, "not_food", "We couldn't spot food or a nutrition label in that photo. Try again, closer and in good light.")
      : errorJson(422, "not_food", "We couldn't tell what food that is. Try something like “1 homemade chocolate chip cookie”.");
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
  // Typed text is never a label, whatever the model says.
  const isLabel = !!image && parsed.isLabel === true;
  const quality = String(parsed.readQuality ?? parsed.confidence);
  const readQuality = ["high", "medium", "low"].includes(quality) ? quality : "medium";
  const servingDescription = String(parsed.servingDescription ?? parsed.servingSize ?? "").trim().slice(0, 60);
  const values = cleanValues(parsed.values, tracked);
  const estimateNote =
    String(parsed.estimateNote ?? parsed.assumptionNote ?? "").replace(/\s+/g, " ").trim().slice(0, 160) ||
    (isLabel
      ? `From the label, for 1 serving${servingDescription ? ` (${servingDescription})` : ""}`
      : `Rough estimate for ${servingDescription || "1 standard serving"}`);
  return NextResponse.json({
    ...values,
    name,
    itemName: name,
    servingDescription,
    servingSize: servingDescription,
    isLabel,
    confidence: isLabel ? "exact_label" : "estimated",
    estimateNote,
    assumptionNote: estimateNote,
    readQuality,
    source: image ? "photo" : "text",
    ingredientsVisible: !!image && parsed.ingredientsVisible === true,
    flags: avoid.length ? flags : [],
    values,
  });
}
