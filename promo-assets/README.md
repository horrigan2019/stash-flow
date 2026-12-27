# Oh Stuffing: store promo assets

A standalone tool for store listings. Nothing in this folder is served by the app or touches its routes, storage or billing. It lives outside `public/` and `src/`, so Next.js never builds or deploys it.

- **`store-screenshots.html`**: open it in Chrome, Edge or Safari. Pick a size tab, then **Download** one image or **Download all (.zip)**. It draws 5 slides for iPhone 6.9" (1320 × 2868), iPhone 6.7" (1290 × 2796) and Google Play phone (1080 × 1920), plus the Play feature graphic (1024 × 500). Every PNG is written as 24-bit RGB with no alpha channel.
- **`capture-screens.mjs`**: captures the real app screens shown inside the phones: `node promo-assets/capture-screens.mjs`. It serves `public/` locally and fills the app with sample data in a headless browser. Only the browser session is faked: it signs in as Pro, returns fixed AI answers, fixes the clock and hides the account email pill. It writes `screens.js`, which the HTML loads. Re-run it whenever the app's screens change.
- **`export.mjs`**: the same export from the command line: `node promo-assets/export.mjs [outDir]` (needs Playwright with Chromium).
- **`VIDEO-PREVIEW-SCRIPT.md`**: the 25-second App Preview / Play promo shot list, specs and ffmpeg export commands.

Headlines and subtitles are in `SLIDES` at the top of the HTML file's script. Sample data for the phone screens is in `capture-screens.mjs`. Every phone screen is a real capture of the app, so it shows only what the app shows.
