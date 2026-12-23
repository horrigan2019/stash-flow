import { NextResponse } from "next/server";
import { getSessionUser, setSessionCookie, toPublicSession } from "@/lib/auth";
import {
  BETA_MAX_FAILURES_PER_DAY,
  betaCodes,
  betaProUntilIso,
  matchesBetaCode,
} from "@/lib/beta";
import { hasBetaPro, hasPaidPlan, saveUser, storeBackend } from "@/lib/store";
import { stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";

function sessionJson(user: Parameters<typeof toPublicSession>[0]) {
  return toPublicSession(user, {
    mockPayments: !stripeConfigured(),
    storeBackend: storeBackend(),
  });
}

/**
 * Redeem a beta tester code: a free year of Pro on this account, with no card
 * and no charge at the end. The code is checked here, never in the browser.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.passwordHash) {
    return NextResponse.json(
      { error: "Create your account or log in first, then enter your tester code." },
      { status: 401 }
    );
  }

  if (betaCodes().length === 0) {
    return NextResponse.json(
      { error: "Tester codes aren't turned on yet. Please try again later." },
      { status: 503 }
    );
  }

  let body: { code?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code.slice(0, 200) : "";

  const today = new Date().toISOString().slice(0, 10);
  const failures = user.betaCodeFailures?.day === today ? user.betaCodeFailures.count : 0;
  if (failures >= BETA_MAX_FAILURES_PER_DAY) {
    return NextResponse.json(
      { error: "Too many wrong codes today. Try again tomorrow." },
      { status: 429 }
    );
  }

  if (!matchesBetaCode(code)) {
    user.betaCodeFailures = { day: today, count: failures + 1 };
    await saveUser(user);
    return NextResponse.json(
      { error: "That code didn't match. Check it and try again." },
      { status: 400 }
    );
  }

  if (hasBetaPro(user)) {
    return NextResponse.json({ ok: true, alreadyRedeemed: true, session: sessionJson(user) });
  }
  if (user.betaProUntil) {
    return NextResponse.json(
      { error: "This account's free tester year has already ended." },
      { status: 400 }
    );
  }
  if (hasPaidPlan(user)) {
    return NextResponse.json(
      {
        error:
          "This account already has a Pro plan or trial. Cancel it under Manage subscription first, then enter the code.",
      },
      { status: 400 }
    );
  }

  user.betaProUntil = betaProUntilIso();
  user.betaCodeFailures = null;
  await saveUser(user);
  await setSessionCookie(user);
  return NextResponse.json({ ok: true, session: sessionJson(user) });
}
