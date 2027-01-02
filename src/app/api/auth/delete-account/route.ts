import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser, verifyPassword } from "@/lib/auth";
import { deleteUser } from "@/lib/store";
import { getStripe, stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";

/**
 * Permanently delete the signed-in account (Google Play and App Store both
 * require in-app deletion). Asks for the password again, stops billing in
 * Stripe first so nobody is charged for an account that no longer exists,
 * then removes the account, its saved lists and kitchen/nutrition settings.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to delete your account." }, { status: 401 });
  }

  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  if (!body.password || !verifyPassword(body.password, user.passwordHash)) {
    return NextResponse.json({ error: "That password isn't right." }, { status: 403 });
  }

  const realBilling =
    stripeConfigured() &&
    (Boolean(user.stripeCustomerId) ||
      Boolean(user.stripeSubscriptionId && !user.stripeSubscriptionId.startsWith("mock_")));
  if (realBilling) {
    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json(
        { error: "Couldn't reach billing to cancel your subscription. Please try again." },
        { status: 503 }
      );
    }
    try {
      if (user.stripeCustomerId) {
        // Deleting the customer cancels every subscription on it right away.
        await stripe.customers.del(user.stripeCustomerId);
      } else if (user.stripeSubscriptionId) {
        await stripe.subscriptions.cancel(user.stripeSubscriptionId);
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "resource_missing") {
        return NextResponse.json(
          { error: "Couldn't cancel your subscription, so your account was not deleted. Please try again." },
          { status: 502 }
        );
      }
    }
  }

  try {
    await deleteUser(user);
  } catch {
    return NextResponse.json(
      { error: "Couldn't delete your account right now. Please try again." },
      { status: 500 }
    );
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
