import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser, verifyPassword } from "@/lib/auth";
import { deleteUserAndData } from "@/lib/store";
import { getStripe, stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";

/**
 * Deletes the signed-in account and its saved lists. Required by Apple for any
 * app that lets people create an account. The password is asked again so a
 * borrowed, unlocked phone can't wipe someone's account by accident.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.passwordHash) {
    return NextResponse.json(
      { error: "Please log in again, then try deleting your account." },
      { status: 401 }
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    // fall through to the password check
  }
  if (!password || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: "That password doesn't match this account." }, { status: 403 });
  }

  // Stop any Stripe billing first, so nobody is charged for an account that no longer exists.
  const subId = user.stripeSubscriptionId;
  if (subId && !subId.startsWith("mock_") && stripeConfigured()) {
    const stripe = getStripe();
    if (stripe) {
      try {
        const sub = await stripe.subscriptions.retrieve(subId);
        if (sub.status !== "canceled" && sub.status !== "incomplete_expired") {
          await stripe.subscriptions.cancel(subId);
        }
      } catch (err) {
        console.error("[delete-account] could not cancel Stripe subscription", err);
        return NextResponse.json(
          {
            error:
              "We couldn't stop your subscription just now, so your account was not deleted. Please try again in a minute.",
          },
          { status: 502 }
        );
      }
    }
  }

  await deleteUserAndData(user);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
