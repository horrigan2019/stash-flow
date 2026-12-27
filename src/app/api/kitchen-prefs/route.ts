import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getKitchenPrefs, saveKitchenPrefs } from "@/lib/store";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 220_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

/** Drop anything that looks like an image so photos never reach the account store. */
function noImages(value: unknown): unknown {
  if (typeof value === "string") return /^data:/i.test(value) || value.length > 2000 ? "" : value;
  if (Array.isArray(value)) return value.slice(0, 400).map(noImages);
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = noImages(v);
    return out;
  }
  return value;
}

/**
 * Saved diet rules, daily limits and nutrition logs for the signed-in account
 * (Kitchen & Nutrition Suite). Only confirmed settings and logged numbers —
 * label photos and diet sheets are never sent here.
 */
function clean(raw: unknown) {
  if (!isRecord(raw)) return null;
  const logs: Record<string, unknown> = {};
  if (isRecord(raw.logs)) {
    // Keep the most recent 60 days.
    const days = Object.keys(raw.logs).filter((d) => DAY_RE.test(d)).sort().slice(-60);
    for (const d of days) {
      const list = raw.logs[d];
      if (Array.isArray(list)) logs[d] = noImages(list.slice(0, 60));
    }
  }
  return {
    updatedAt: Number(raw.updatedAt) || Date.now(),
    goals: isRecord(raw.goals) ? noImages(raw.goals) : null,
    profile: isRecord(raw.profile) ? noImages(raw.profile) : null,
    logs,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json({ prefs: await getKitchenPrefs(user.id) });
  } catch {
    return NextResponse.json({ error: "Could not load saved nutrition settings." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Nutrition data is too large to save." }, { status: 413 });
  }
  let body: { prefs?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  const prefs = clean(body.prefs);
  if (!prefs) return NextResponse.json({ error: "Missing settings." }, { status: 400 });
  try {
    await saveKitchenPrefs(user.id, prefs);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save.";
    return NextResponse.json({ error: message }, { status: message.includes("too large") ? 413 : 500 });
  }
}
