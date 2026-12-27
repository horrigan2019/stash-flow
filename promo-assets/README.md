# Oh Stuffing: store promo assets

A standalone tool for store listings. Nothing in this folder is served by the app or touches its routes, storage or billing. It lives outside `public/` and `src/`, so Next.js never builds or deploys it.

- **`store-screenshots.html`**: open it in Chrome, Edge or Safari. Pick a size tab, then **Download** one image or **Download all (.zip)**. It draws 5 slides for iPhone 6.9" (1320 × 2868), iPhone 6.7" (1290 × 2796) and Google Play phone (1080 × 1920), plus the Play feature graphic (1024 × 500). Every PNG is written as 24-bit RGB with no alpha channel.
- **`export.mjs`**: the same export from the command line: `node promo-assets/export.mjs [outDir]` (needs Playwright with Chromium).
- **`VIDEO-PREVIEW-SCRIPT.md`**: the 25-second App Preview / Play promo shot list, specs and ffmpeg export commands.

The headlines, subtitles and sample data are at the top of the HTML file's script (`SLIDES`, and the `draw…` functions for each phone screen). The phone screens are drawn with the app's own light-theme colours and fonts (Fraunces and Nunito Sans) and sample data only, so no account email, Upgrade button or developer banner can appear.
