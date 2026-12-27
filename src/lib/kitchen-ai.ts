/**
 * Shared helpers for the Kitchen & Nutrition Suite routes
 * (/api/nutrition-scan and /api/meal-ideas). Kept separate from ai-access.ts
 * so the existing Photo AI routes are untouched.
 */
import { DEFAULT_MODEL, modelExtras } from "@/lib/ai-access";

/** Every nutrient the tracker knows about. Custom fields use "custom_<id>". */
export const BUILT_IN_NUTRIENTS: Record<string, { label: string; unit: string }> = {
  calories: { label: "Calories", unit: "kcal" },
  protein: { label: "Protein", unit: "g" },
  carbs: { label: "Carbs", unit: "g" },
  sugars: { label: "Sugars", unit: "g" },
  fat: { label: "Fat", unit: "g" },
  satfat: { label: "Saturated Fat", unit: "g" },
  fiber: { label: "Fiber", unit: "g" },
  sodium: { label: "Sodium", unit: "mg" },
};

export type TrackedNutrient = { key: string; label: string; unit: string };

const KEY_RE = /^(calories|protein|carbs|sugars|fat|satfat|fiber|sodium|custom_[a-z0-9]{1,30})$/;

/** Clean the client's list of tracked nutrients (max 12, known shapes only). */
export function cleanTracked(raw: unknown): TrackedNutrient[] {
  if (!Array.isArray(raw)) return [];
  const out: TrackedNutrient[] = [];
  for (const entry of raw.slice(0, 12)) {
    const e = entry as { key?: unknown; label?: unknown; unit?: unknown };
    const key = String(e?.key ?? "").trim();
    if (!KEY_RE.test(key) || out.some((t) => t.key === key)) continue;
    const builtIn = BUILT_IN_NUTRIENTS[key];
    const label = builtIn ? builtIn.label : String(e?.label ?? "").replace(/[^\p{L}\p{N} ()%-]/gu, "").trim().slice(0, 30);
    const unit = builtIn ? builtIn.unit : String(e?.unit ?? "").replace(/[^\p{L}%]/gu, "").trim().slice(0, 8);
    if (!label) continue;
    out.push({ key, label, unit });
  }
  return out;
}

export function describeTracked(tracked: TrackedNutrient[]): string {
  return tracked.map((t) => `"${t.key}" (${t.label}${t.unit ? ", " + t.unit : ""})`).join(", ");
}

/** Keep only finite, non-negative numbers for the tracked keys. */
export function cleanValues(raw: unknown, tracked: TrackedNutrient[]): Record<string, number> {
  const out: Record<string, number> = {};
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  for (const t of tracked) {
    const n = Number(obj[t.key]);
    if (Number.isFinite(n) && n >= 0 && n < 100000) out[t.key] = Math.round(n * 10) / 10;
  }
  return out;
}

export type ClaudeContent =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } };

export class KitchenAiError extends Error {
  constructor(public type: string, message: string, public status = 502) {
    super(message);
  }
}

/**
 * One Claude call (text, or image + text) on the app's default model, using
 * the same fallbacks/effort settings as /api/vision. Returns the reply text.
 */
export async function askClaudeContent(input: {
  apiKey: string;
  content: ClaudeContent[];
  maxTokens: number;
}): Promise<string> {
  const model = DEFAULT_MODEL;
  const extras = modelExtras(model);
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": input.apiKey,
        "anthropic-version": "2023-06-01",
        ...(extras.betas.length ? { "anthropic-beta": extras.betas.join(",") } : {}),
      },
      body: JSON.stringify({
        model,
        max_tokens: input.maxTokens,
        messages: [{ role: "user", content: input.content }],
        ...extras.body,
      }),
    });
  } catch {
    throw new KitchenAiError("api_error", "Couldn't reach the AI helper just now. Please try again.");
  }
  if (res.status === 401 || res.status === 403) {
    console.error("[kitchen-ai] Anthropic rejected API key", { status: res.status });
    throw new KitchenAiError(
      "configuration_error",
      "AI could not authenticate with the AI provider. The site owner should check ANTHROPIC_API_KEY in Vercel.",
      503
    );
  }
  if (res.status === 429) {
    throw new KitchenAiError("rate_limit_error", "The AI helper is busy. Wait a moment and try again.", 429);
  }
  const data = (await res.json().catch(() => null)) as {
    stop_reason?: string;
    content?: { type: string; text?: string }[];
  } | null;
  if (!res.ok || !data) {
    throw new KitchenAiError("api_error", "The AI helper is busy right now. Please try again.");
  }
  if (data.stop_reason === "refusal") {
    throw new KitchenAiError("api_error", "The AI helper couldn't help with that one. Try a different photo or request.");
  }
  return (data.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text || "")
    .join("");
}

/** Clean a list of short user-entered tags (avoid list, dislikes). */
export function cleanTags(raw: unknown, maxItems = 30, maxLen = 40): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    const tag = String(entry ?? "").replace(/[\u0000-\u001f"]/g, "").replace(/\s+/g, " ").trim().slice(0, maxLen);
    if (tag && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag);
    if (out.length >= maxItems) break;
  }
  return out;
}

export const IMAGE_MEDIA_TYPES = ["image/jpeg", "image/webp", "image/png"];

/** Validate a base64 image the client already compressed on a canvas. */
export function cleanImage(raw: unknown): { media_type: string; data: string } | null {
  const img = (raw || {}) as { media_type?: unknown; data?: unknown };
  const media = String(img.media_type || "");
  const data = typeof img.data === "string" ? img.data : "";
  if (!IMAGE_MEDIA_TYPES.includes(media) || !data || !/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  return { media_type: media, data };
}
