// Captures the real Oh Stuffing screens with sample data, for store-screenshots.html.
// Usage (from the repo root): node promo-assets/capture-screens.mjs
//
// It serves public/ on a local port and drives the real app in headless Chromium.
// Nothing in the app is changed. Only the browser session is faked:
//  - /api/auth/session says "signed in, Pro" so Pro screens open without a real account or payment
//  - /api/vision returns fixed sample answers instead of calling the AI
//  - the clock is fixed (Dec 3, 9:41) so countdowns and holiday dates read the same every run
//  - the signed-in email pill (#accountChip) is hidden so no account email appears
// Writes promo-assets/screens.js (JPEG data URLs) plus the raw PNGs in promo-assets/captures/.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, "..", "public");
const CAPS = join(here, "captures");

// Each device's viewport is the app area under the status bar drawn by the frame.
const DEVICES = {
  iphone: { width: 440, height: 895 },  // iPhone 16 Pro Max width
  android: { width: 412, height: 874 }, // common Android width (Pixel / Galaxy)
};
const DPR = 3;
const NOW = new Date("2026-12-03T09:41:00");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json" };
function serve() {
  const srv = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p === "/") p = "/index.html";
      const file = normalize(join(PUBLIC, p));
      if (!file.startsWith(PUBLIC)) throw new Error("outside");
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

const iso = (d) => { const x = new Date(NOW); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const item = (text, dept, quantity = 1, unit = "") => ({ id: "s" + Math.random().toString(16).slice(2), text, dept, done: false, meals: [], quantity, unit });

const FRIDGE = ["chicken thighs", "bell peppers", "onion", "rice", "salsa", "cheddar", "pasta", "marinara", "spinach", "parmesan",
  "garlic", "eggs", "frozen peas", "soy sauce", "tortillas", "black beans", "lemon", "broccoli"];
const IDEAS = { ideas: [
  { name: "Skillet Chicken Fajita Bowls", kind: "from_stock", uses: ["chicken thighs", "bell peppers", "onion", "rice", "salsa"], need: ["lime", "sour cream"],
    steps: ["Slice chicken, peppers and onion.", "Sear chicken with cumin and chili, 6–7 min.", "Add veg and cook until charred.", "Serve over rice with salsa and lime."], upgradeNote: "" },
  { name: "Creamy Tomato Spinach Pasta", kind: "from_stock", uses: ["pasta", "marinara", "spinach", "parmesan", "garlic"], need: ["heavy cream"],
    steps: ["Boil pasta.", "Warm garlic, marinara and a splash of cream.", "Stir in spinach and parmesan.", "Toss with pasta."], upgradeNote: "" },
  { name: "Sheet-Pan Lemon Chicken & Broccoli", kind: "from_stock", uses: ["chicken thighs", "broccoli", "lemon", "garlic"], need: [],
    steps: ["Toss chicken and broccoli with garlic and lemon.", "Roast at 425°F for 25 min.", "Finish with more lemon."], upgradeNote: "" },
  { name: "Leftover-Rice Veggie Fried Rice", kind: "upgrade", uses: ["rice", "eggs", "frozen peas", "soy sauce"], need: ["green onions"],
    steps: ["Scramble eggs and set aside.", "Fry cold rice until crisp.", "Add peas, soy sauce and eggs."], upgradeNote: "Turns plain leftover rice into a 15-minute dinner." },
]};

const meal = (title, calories, protein, carbs, ingredients = []) => ({ title, source: "idea", ingredients, nutrition: { calories, protein, carbs } });
const WEEKLY = { fullWeek: false, days: {
  mon: { breakfast: meal("Greek yogurt & berries", 280, 20, 32), lunch: meal("Turkey & avocado wrap", 520, 34, 41), dinner: meal("Skillet Chicken Fajita Bowls", 610, 42, 58), snack: meal("Apple & peanut butter", 210, 5, 28) },
  tue: { breakfast: meal("Veggie egg scramble", 310, 22, 9), lunch: meal("Leftover fajita bowl", 560, 36, 52), dinner: meal("Creamy Tomato Spinach Pasta", 640, 24, 82), snack: null },
  wed: { breakfast: meal("Overnight oats", 350, 14, 54), lunch: meal("Chicken Caesar salad", 480, 38, 18), dinner: meal("Sheet-Pan Lemon Chicken & Broccoli", 520, 46, 22), snack: null },
  thu: { breakfast: null, lunch: null, dinner: meal("Turkey Taco Lettuce Wraps", 450, 35, 16), snack: null },
  fri: { breakfast: null, lunch: null, dinner: meal("Homemade Margherita Pizza", 690, 28, 84), snack: null },
}};

async function capture(kind) {
  const vp = DEVICES[kind];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, serviceWorkers: "block", colorScheme: "light" });
  await ctx.route("**/api/**", (r) => {
    const url = r.request().url();
    if (url.includes("/api/auth/session")) return r.fulfill({ json: { authenticated: true, email: "", subscribed: true, isPro: true, plan: "yearly", isInTrial: false, trialDaysRemaining: 0 } });
    if (url.includes("/api/vision")) {
      const body = r.request().postData() || "";
      const answer = body.includes("Suggest 4 to 6") ? IDEAS : FRIDGE;
      return r.fulfill({ json: { content: [{ type: "text", text: JSON.stringify(answer) }] } });
    }
    return r.fulfill({ json: {} });
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  page.on("pageerror", (e) => console.error(`[${kind}] page error:`, e.message));
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style"); st.textContent = "#accountChip{display:none!important}"; document.head.appendChild(st);
    try { localStorage.setItem("ostuffing.v1", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("ostuffing.v1") || "{}"), { prefs: { textSize: "normal", contrast: "normal", theme: "light", accentColor: "green" } }))); } catch {}
  }));
  const shots = {};
  const shoot = async (name) => { await page.waitForTimeout(400); const buf = await page.screenshot(); shots[name] = buf; await writeFile(join(CAPS, `${kind}-${name}.png`), buf); };
  const seed = async (extra, kitchen = {}) => {
    await page.evaluate(([extra, kitchen]) => {
      const s = JSON.parse(localStorage.getItem("ostuffing.v1") || "{}"); Object.assign(s, extra);
      localStorage.setItem("ostuffing.v1", JSON.stringify(s));
      for (const [k, v] of Object.entries(kitchen)) localStorage.setItem(k, JSON.stringify(v));
    }, [extra, kitchen]);
    await page.reload(); await page.waitForTimeout(1200);
  };
  // Scroll the dialog so `sel` sits `pad` px below the dialog's top edge.
  const scrollInDialog = (sel, pad) => page.evaluate(([sel, pad]) => {
    const el = document.querySelector(sel); const d = el.closest("dialog");
    let sc = el.parentElement; while (sc && sc !== d && sc.scrollHeight <= sc.clientHeight + 1) sc = sc.parentElement;
    sc = sc || d; sc.scrollTop += el.getBoundingClientRect().top - d.getBoundingClientRect().top - pad;
  }, [sel, pad]);
  const closeAll = () => page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  const openMenu = async (id) => { await page.click("#moreFeaturesBtn"); await page.waitForTimeout(250); await page.evaluate((id) => document.getElementById(id).click(), id); await page.waitForTimeout(900); };

  await page.goto(`${base}/`); await page.waitForTimeout(1200);

  // 1. Aisle sort: List mode (the app's compact list view) fits Produce, Bakery and Dairy on one screen
  await seed({ lists: [{ id: "list-default", name: "Groceries", items: [
    item("bananas", "produce", 6), item("baby spinach", "produce"), item("roma tomatoes", "produce", 4),
    item("sourdough bread", "bakery"), item("everything bagels", "bakery", 6),
    item("greek yogurt", "dairy", 2), item("whole milk", "dairy"), item("sharp cheddar", "dairy"),
    item("frozen peas", "frozen"), item("coffee", "breakfast"),
  ] }], activeListId: "list-default" });
  await page.evaluate(() => document.getElementById("listModeBtn").click()); await page.waitForTimeout(600);
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  await page.mouse.move(1, 1); await page.waitForTimeout(1500);
  await shoot("1-aisle-sort");
  await page.reload(); await page.waitForTimeout(1000);

  // 2. What's For Dinner: three fridge/pantry photos -> ideas (sample AI answers)
  // The photos only go to the mocked /api/vision, so plain placeholder images are enough.
  const photo = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 320; c.height = 240;
    const g = c.getContext("2d"); g.fillStyle = "#dfe9ec"; g.fillRect(0, 0, 320, 240); return c.toDataURL("image/jpeg", 0.8); });
  await seed({ pantryPhotos: [1, 2, 3].map((n) => ({ id: "p" + n, dataUrl: photo, addedDate: iso(0) })) });
  await page.click("#dinnerScanBtn"); await page.waitForTimeout(700);
  await page.click("#runDinnerScanBtn"); await page.waitForTimeout(2000);
  await page.evaluate(() => { const d = document.getElementById("mealSuggestDialog"); d.scrollTop = 0; });
  await shoot("2-fridge-dinner");
  await closeAll();

  // 3. Weekly Menu with daily nutrition roll-ups
  await seed({}, { oh_stuffing_weekly_menu: WEEKLY });
  await openMenu("weeklyMenuBtn");
  await shoot("3-meal-plans");
  await closeAll();

  // 4. Countdown: opened jars and leftovers
  await seed({ tracked: [
    { id: "w3", text: "Sour cream", kind: "opened", addedDate: iso(-4), goodUntil: iso(0), remind: true },
    { id: "w1", text: "Taco night leftovers", kind: "leftover", addedDate: iso(-3), goodUntil: iso(1), remind: true },
    { id: "w4", text: "Rotisserie chicken", kind: "made", addedDate: iso(-1), goodUntil: iso(2), remind: true },
    { id: "w6", text: "Hummus", kind: "opened", addedDate: iso(-2), goodUntil: iso(3), remind: true },
    { id: "w7", text: "Chicken soup", kind: "leftover", addedDate: iso(-1), goodUntil: iso(3), remind: true },
    { id: "w2", text: "Marinara (opened jar)", kind: "opened", addedDate: iso(-1), goodUntil: iso(4), remind: true },
    { id: "w5", text: "Salsa (opened jar)", kind: "opened", addedDate: iso(-2), goodUntil: iso(8), remind: false },
  ], wasteStats: { eaten: 14, tossed: 2 } });
  await openMenu("wasteBtn");
  await scrollInDialog("#wasteSubmitBtn", 14);
  await shoot("4-countdown");
  await closeAll();

  // 5. Holiday plan: one event, items staggered by each department's shelf life
  await seed({ events: [] });
  await openMenu("eventBtn");
  await page.fill("#eventName", "Christmas dinner"); await page.waitForTimeout(600);
  await page.fill("#eventDate", "2026-12-24"); await page.dispatchEvent("#eventDate", "change"); await page.waitForTimeout(600);
  await page.fill("#eventItems", "stuffing mix, cranberry sauce, canned pumpkin, chicken stock, flour, frozen dinner rolls, frozen turkey, butter, heavy cream, eggs, green beans, celery, russet potatoes, fresh sage, fresh rolls, whipped cream");
  await page.click("#eventForm button[type=submit]"); await page.waitForTimeout(1000);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await scrollInDialog("#eventDialog .event-card", 14);
  await shoot("5-holiday");

  await browser.close();
  return shots;
}

await mkdir(CAPS, { recursive: true });
const srv = await serve();
const base = `http://127.0.0.1:${srv.address().port}`;
const out = {};
for (const kind of Object.keys(DEVICES)) {
  const shots = await capture(kind);
  for (const [name, buf] of Object.entries(shots)) out[`${kind}/${name}`] = buf;
}
srv.close();

// Re-encode as JPEG for a smaller screens.js (the frame draws them at about 2x, so q=92 is visually lossless).
const browser = await chromium.launch();
const page = await browser.newPage();
const lines = [];
for (const [key, buf] of Object.entries(out)) {
  const jpg = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0);
    return c.toDataURL("image/jpeg", 0.92);
  }, buf.toString("base64"));
  lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(jpg)},`);
}
await browser.close();
await writeFile(join(here, "screens.js"), `// Generated by capture-screens.mjs from the real app. Do not edit by hand.\nwindow.OH_STUFFING_SCREENS = {\n${lines.join("\n")}\n};\n`);
console.log("wrote", Object.keys(out).length, "screens");
