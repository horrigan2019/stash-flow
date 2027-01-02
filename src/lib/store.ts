/**
 * Lightweight user store for Oh Stuffing paid accounts.
 * Production: Upstash Redis REST (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).
 * Local/dev: in-memory Map so the app boots without credentials.
 */

export type SubscriptionStatus =
  | "none"
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete";

export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  subscriptionStatus: SubscriptionStatus;
  /** weekly ($1.99) or yearly ($39.99); legacy "monthly" treated as weekly */
  plan?: "weekly" | "yearly" | "monthly" | null;
  /** ISO timestamp when free trial ends (subscriptionStatus may be trialing) */
  trialEndsAt?: string | null;
  /** ISO timestamp when a redeemed beta tester code stops giving Pro. No card, no charge. */
  betaProUntil?: string | null;
  /** Wrong tester codes tried today (UTC), to slow down guessing. */
  betaCodeFailures?: { day: string; count: number } | null;
};

const USER_PREFIX = "ohstuffing:user:";
const EMAIL_PREFIX = "ohstuffing:email:";

type MemoryBag = Map<string, string>;

function memoryStore(): MemoryBag {
  const g = globalThis as typeof globalThis & { __ohStuffingStore?: MemoryBag };
  if (!g.__ohStuffingStore) g.__ohStuffingStore = new Map();
  return g.__ohStuffingStore;
}

function redisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

async function redisCommand<T>(...args: (string | number)[]): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL!.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!.trim();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Redis error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as { result: T };
  return data.result ?? null;
}

async function kvGet(key: string): Promise<string | null> {
  if (redisConfigured()) {
    const result = await redisCommand<string | null>("GET", key);
    return result ?? null;
  }
  return memoryStore().get(key) ?? null;
}

async function kvSet(key: string, value: string): Promise<void> {
  if (redisConfigured()) {
    await redisCommand("SET", key, value);
    return;
  }
  memoryStore().set(key, value);
}

async function kvDel(...keys: string[]): Promise<void> {
  if (!keys.length) return;
  if (redisConfigured()) {
    await redisCommand("DEL", ...keys);
    return;
  }
  const bag = memoryStore();
  for (const key of keys) bag.delete(key);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A beta tester code is redeemed and its free Pro year hasn't ended. */
export function hasBetaPro(user: UserRecord | null | undefined): boolean {
  if (!user?.betaProUntil) return false;
  const until = Date.parse(user.betaProUntil);
  return Number.isFinite(until) && until > Date.now();
}

/** Stripe (or mock) subscription or trial, ignoring beta tester access. */
export function hasPaidPlan(user: UserRecord | null | undefined): boolean {
  if (!user) return false;
  if (user.subscriptionStatus === "active") return true;
  if (user.subscriptionStatus !== "trialing") return false;
  // Stripe ends real trials via webhook; mock trials have nothing to end them.
  if (user.stripeSubscriptionId?.startsWith("mock_") && user.trialEndsAt) {
    return Date.parse(user.trialEndsAt) > Date.now();
  }
  return true;
}

export function isSubscribed(user: UserRecord | null | undefined): boolean {
  return hasBetaPro(user) || hasPaidPlan(user);
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  const raw = await kvGet(USER_PREFIX + id);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserRecord;
  } catch {
    return null;
  }
}

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const id = await kvGet(EMAIL_PREFIX + normalizeEmail(email));
  if (!id) return null;
  return getUserById(id);
}

export async function saveUser(user: UserRecord): Promise<void> {
  await kvSet(USER_PREFIX + user.id, JSON.stringify(user));
  await kvSet(EMAIL_PREFIX + normalizeEmail(user.email), user.id);
}

export async function createUser(input: {
  email: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const email = normalizeEmail(input.email);
  const existing = await getUserByEmail(email);
  if (existing) {
    throw new Error("An account with that email already exists.");
  }
  const user: UserRecord = {
    id: crypto.randomUUID(),
    email,
    passwordHash: input.passwordHash,
    createdAt: new Date().toISOString(),
    subscriptionStatus: "none",
    plan: null,
  };
  await saveUser(user);
  return user;
}

const USAGE_PREFIX = "ohstuffing:usage:";

/** Count one AI call for today (UTC) and return the new total. */
export async function bumpDailyUsage(userId: string): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${USAGE_PREFIX}${userId}:${day}`;
  if (redisConfigured()) {
    const count = Number(await redisCommand<number>("INCR", key)) || 0;
    if (count === 1) await redisCommand("EXPIRE", key, 2 * 24 * 60 * 60);
    return count;
  }
  const bag = memoryStore();
  const count = (Number(bag.get(key)) || 0) + 1;
  bag.set(key, String(count));
  return count;
}

export function storeBackend(): "upstash" | "memory" {
  return redisConfigured() ? "upstash" : "memory";
}

const STASH_PREFIX = "ohstuffing:stash:";
const STASH_MAX_BYTES = 450_000;

export type UserStash = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function countArray(state: UserStash, key: string): number {
  const value = state[key];
  return Array.isArray(value) ? value.length : 0;
}

function countObject(state: UserStash, key: string): number {
  const value = state[key];
  return isRecord(value) ? Object.keys(value).length : 0;
}

/** True when the stash has lists or plans worth keeping. Photos do not count. */
export function stashHasContent(state: UserStash | null | undefined): boolean {
  if (!state) return false;
  const lists = Array.isArray(state.lists) ? state.lists : [];
  let items = 0;
  if (lists.length) {
    for (const list of lists) {
      if (isRecord(list) && Array.isArray(list.items)) items += list.items.length;
    }
  } else if (Array.isArray(state.items)) {
    items = state.items.length;
  }
  return (
    items > 0 ||
    countArray(state, "meals") > 0 ||
    countArray(state, "recipes") > 0 ||
    countArray(state, "tracked") > 0 ||
    countArray(state, "events") > 0 ||
    countArray(state, "myStores") > 0 ||
    countArray(state, "customDepts") > 0 ||
    countObject(state, "regulars") > 0 ||
    countObject(state, "learned") > 0 ||
    countObject(state, "learnedMeals") > 0 ||
    countObject(state, "learnedEvents") > 0 ||
    countObject(state, "pantryItems") > 0 ||
    countObject(state, "priceEntries") > 0
  );
}

function stripPhotos(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripPhotos);
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "pantryPhotos" || key === "dataUrl") continue;
    if (typeof child === "string" && child.startsWith("data:image/")) continue;
    out[key] = stripPhotos(child);
  }
  return out;
}

export function sanitizeStash(value: unknown): UserStash | null {
  if (!isRecord(value)) return null;
  return stripPhotos(value) as UserStash;
}

export async function getUserStash(userId: string): Promise<UserStash | null> {
  const raw = await kvGet(STASH_PREFIX + userId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeStash(parsed);
  } catch {
    return null;
  }
}

export async function saveUserStash(userId: string, incoming: UserStash): Promise<void> {
  const cleaned = sanitizeStash(incoming);
  if (!cleaned) throw new Error("List data was empty.");
  const existing = await getUserStash(userId);
  // A blank phone must not wipe lists already saved on the account.
  if (stashHasContent(existing) && !stashHasContent(cleaned)) return;
  const json = JSON.stringify(cleaned);
  if (json.length > STASH_MAX_BYTES) {
    throw new Error("List data is too large to save on the account.");
  }
  await kvSet(STASH_PREFIX + userId, json);
}

// ---------- Kitchen & Nutrition Suite settings (no photos, ever) ----------
const KITCHEN_PREFIX = "ohstuffing:kitchen:";
const KITCHEN_MAX_BYTES = 200_000;

export type KitchenPrefs = Record<string, unknown>;

export async function getKitchenPrefs(userId: string): Promise<KitchenPrefs | null> {
  const raw = await kvGet(KITCHEN_PREFIX + userId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveKitchenPrefs(userId: string, prefs: KitchenPrefs): Promise<void> {
  const json = JSON.stringify(prefs);
  if (json.length > KITCHEN_MAX_BYTES) {
    throw new Error("Nutrition data is too large to save on the account.");
  }
  await kvSet(KITCHEN_PREFIX + userId, json);
}

/**
 * Permanently remove an account and everything saved with it (App Store 5.1.1(v)).
 * Daily AI usage counters expire on their own within two days.
 */
export async function deleteUserAndData(user: UserRecord): Promise<void> {
  await kvDel(
    USER_PREFIX + user.id,
    EMAIL_PREFIX + normalizeEmail(user.email),
    STASH_PREFIX + user.id,
    KITCHEN_PREFIX + user.id
  );
}
