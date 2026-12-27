import { createHash, timingSafeEqual } from "crypto";

/** How long a redeemed tester code gives Pro. */
export const BETA_PRO_DAYS = 365;

/** Wrong codes one account may try per day (UTC) before it has to wait. */
export const BETA_MAX_FAILURES_PER_DAY = 10;

function normalizeCode(code: string): string {
  return code.replace(/\s+/g, "").toUpperCase();
}

function digest(code: string): Buffer {
  return createHash("sha256").update(code).digest();
}

/**
 * Tester codes live only on the server, in BETA_TESTER_CODES (comma-separated),
 * so they never appear in the page source.
 */
export function betaCodes(): string[] {
  return (process.env.BETA_TESTER_CODES || "")
    .split(",")
    .map(normalizeCode)
    .filter(Boolean);
}

export function matchesBetaCode(input: string): boolean {
  const attempt = normalizeCode(input || "");
  if (!attempt) return false;
  const attemptDigest = digest(attempt);
  let match = false;
  for (const code of betaCodes()) {
    // Compare every code in constant time so timing doesn't hint at a match.
    if (timingSafeEqual(attemptDigest, digest(code))) match = true;
  }
  return match;
}

export function betaProUntilIso(from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + BETA_PRO_DAYS);
  return d.toISOString();
}
