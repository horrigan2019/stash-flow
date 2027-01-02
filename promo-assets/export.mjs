// Batch export: renders every store image from store-screenshots.html with headless Chromium.
// Usage (from the repo root): node promo-assets/export.mjs [outDir]   (default: promo-assets/out)
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.argv[2] || join(here, "out"));

const browser = await chromium.launch();
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(pathToFileURL(join(here, "store-screenshots.html")).href);
await page.waitForFunction(() => window.__promoReady === true, null, { timeout: 60000 });
const files = await page.evaluate(async () =>
  (await window.OhStuffingPromo.exportAll()).map((f) => ({ name: f.name, b64: btoa(Array.from(f.data, (b) => String.fromCharCode(b)).join("")) })));
for (const f of files) {
  const p = join(outDir, f.name);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, Buffer.from(f.b64, "base64"));
  console.log("wrote", p);
}
await browser.close();
