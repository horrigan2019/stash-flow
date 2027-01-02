# Oh Stuffing for iPhone (App Store)

This folder wraps https://www.ohstuffing.com into an iPhone app with
[Capacitor](https://capacitorjs.com). Like the Android app, it opens the live
site, so website changes reach the iPhone app without a new upload. A new
upload is only needed when something in this folder changes.

- Bundle ID: `com.ohstuffing.app` (permanent once the App Store record exists)
- iPhone only, portrait, iOS 16+
- Native pieces the site uses when it sees `OhStuffingApp/` in the user agent:
  share sheet (`Share`), a light tap when an item is checked off (`Haptics`),
  splash screen, and an offline screen (`www/offline.html`)

## Build and upload (no Mac needed)

GitHub builds it on one of its Macs: **Actions → "iPhone app → TestFlight" →
Run workflow**. The workflow is `.github/workflows/ios-testflight.yml` and it
needs four repository secrets: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`,
`ASC_PRIVATE_KEY` (an App Store Connect API key with **Admin** access, so
Xcode can create the distribution certificate in the cloud).

Each run uses the GitHub run number as the build number, so it always goes up.
Raise the "version" box (1.0 → 1.1) for each new App Store release.

## On a Mac (optional)

```
npm ci
npx cap sync ios
open ios/App/App.xcodeproj
```

## Payments

Pro is sold through Stripe on the website. Apple allows a link out to web
checkout on the **US** storefront only, so the app is set to launch in the US.
Selling in other countries needs Apple in-app purchase or hiding the buy buttons
there first.
