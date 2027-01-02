# Oh Stuffing for Android (Google Play)

This folder wraps https://www.ohstuffing.com into an Android app as a
Trusted Web Activity. The app has no code of its own: it opens the live
site full screen, so every change pushed to Vercel shows up in the
Android app too, with no new upload needed.

- Package name: `com.ohstuffing.app` (permanent once uploaded to Play)
- Target SDK 36 (Android 16), min SDK 24
- Opens `www.ohstuffing.com`: Vercel redirects the bare domain to www, and the
  app must open the exact origin that serves `/.well-known/assetlinks.json`
- Appears in the Android Share menu (same share target as the web manifest)

## Build a new .aab

1. Raise `versionCode` in `app/build.gradle` by 1 (Play rejects a repeat).
2. Put `keystore.properties` next to this file (never commit it):

   ```
   storeFile=/path/to/oh-stuffing-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```

3. Run `./gradlew bundleRelease` (needs JDK 17+ and the Android SDK,
   with `sdk.dir` in `local.properties`).
4. Upload `app/build/outputs/bundle/release/app-release.aab`.

## Digital Asset Links

`public/.well-known/assetlinks.json` proves ohstuffing.com and the app
belong together, which hides the browser address bar. It must list:

- the **upload key** SHA-256 (already there), and
- the **app signing key** SHA-256 from Play Console →
  Test and release → App integrity → App signing (add after first upload).

If the address bar still shows in the installed app, a fingerprint is
missing from that file.

## Selling Pro

The Android app does not sell Pro: Google requires Google Play Billing, or
its US alternative billing program, for subscriptions sold inside an app.
The website detects the Play app (referrer `android-app://com.ohstuffing.app`,
or `?android-app=1` for testing), hides checkout, trial and billing buttons,
and says to upgrade at ohstuffing.com, with no link. People who already have
Pro log in and it works. To sell in the app again later, set
`ANDROID_APP_SELLS_PRO = true` in `public/index.html` after setting up
Google's billing. No new .aab is needed for that switch itself.
