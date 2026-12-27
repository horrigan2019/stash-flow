# Oh Stuffing: App Preview & Promo Video Script

One 25-second recording serves both stores. Apple gets the 25-second cut as is. Google Play gets the same footage plus a 5-second end card (30 seconds total), because Google recommends 30 seconds to 2 minutes.

## Store specs

| | Apple App Preview | Google Play promo video |
|---|---|---|
| Length | 15–30 s (this cut: **0:25**) | No hard limit; 30 s–2 min recommended (this cut: **0:30**) |
| Size | Portrait **886 × 1920** (6.9" and 6.5" slots). Apple scales it for smaller iPhones. | Landscape **1920 × 1080** recommended. Portrait is allowed. |
| Format | .mp4 / .mov / .m4v, H.264 (or ProRes 422 HQ), **30 fps**, up to 500 MB | Any YouTube-supported format |
| How it's added | Upload in App Store Connect, up to 3 per device size. Set the poster frame. | Paste an **unlisted** (or public) YouTube URL. Turn off ads on the video and don't age-restrict it. |
| Content rules | Footage captured from the app itself. No hands, devices or people. Text captions are allowed but must not cover the app UI. Audio optional; keep it clear of copyrighted music. | More freedom. A branded end card is fine. |

## Before you record

1. **Presentation Mode is no longer in the app.** `?present=1` was added in October and then removed (commit `5098996`), so today the URL does nothing. Record the live app instead:
   - Sign in to a **Pro test account** so What's For Dinner, Weekly Menu and Countdown open without the paywall.
   - Turn on light theme, and turn off notifications and Do Not Disturb pop-ups.
   - If the account email or the Upgrade pill appears in the header, scroll a little so the header is off screen, or trim it in the edit. Never cover it with an overlay.
2. **Seed the data** (about 3 minutes):
   - Clear the list. Pre-add *Roma tomatoes ×4, Baby spinach, Sourdough loaf, Whole milk* so Produce, Bakery and Dairy already exist.
   - Have 3 fridge/pantry photos ready in the camera roll (fridge shelves, crisper, pantry). The app takes up to 6.
   - Weekly Menu: fill Mon–Thu with dinners; leave Fri empty so you can add one on camera. Save one or two recipes (for example a margherita pizza) to the Recipe Vault first.
   - Countdown: start the clock on *Sour cream (opened)*, *Taco night leftovers*, *Rotisserie chicken*, *Marinara (opened jar)* and *Salsa (opened jar)* a few days ahead so they show "Use today", "Use very soon", "Good 2 more days" and so on.
3. **Record:** iPhone 15/16 Pro Max or the iOS Simulator (`xcrun simctl io booted recordVideo preview.mov`). On Android, use the built-in screen recorder or `adb shell screenrecord`. Do two or three takes and keep the cleanest.

## Shot list (0:00–0:25)

Caption text is optional and goes in the empty space above or below the app, never on top of it. Taps should be slow and deliberate, with one second of stillness after every result.

| Time | On screen / what to tap | Caption (optional) |
|---|---|---|
| **0:00–0:01** | List screen, still. The seeded Produce, Bakery and Dairy cards are visible. | Your list, sorted by aisle |
| **0:01–0:04** | Tap the input. Type `bananas, bagels, greek yogurt` and tap **+**. | |
| **0:04–0:06** | Hold while *Bananas* lands in **Produce**, *Everything bagels* in **Bakery** and *Greek yogurt* in **Dairy**. Scroll down slightly so all three aisles show. | Auto-sorts as you type |
| **0:06–0:07** | Scroll back to the top. Tap **What's For Dinner**. | |
| **0:07–0:09** | Add the 3 fridge/pantry photos and tap **🍳 Get dinner ideas**. | Snap your fridge |
| **0:09–0:11** | Hold on **What can I make?** as the ideas appear. The app suggests 4 to 6, each with *Uses*, *Still need* and the steps. Scroll slowly past the first two. | Easy dinners from your fridge |
| **0:11–0:13** | On the first card, tap **🛒 Add 2 missing to list** and hold on the confirmation. | Missing items go to your list |
| **0:13–0:14** | Close the sheet. Tap **📅 Weekly Menu**. | |
| **0:14–0:16** | Weekdays view: Mon–Thu are filled. Under Friday tap **+ Add dinner**, open **📖 Pick from my Recipe Vault** and choose a saved recipe. | Plan the week |
| **0:16–0:19** | Tap **🛒 Generate Shopping List for the Week**, then **🛒 Add N items to my list**, and hold on "Added N items to your list, sorted by aisle." | 1 tap to your list |
| **0:19–0:20** | Close. Tap **⏳ Countdown**. | |
| **0:20–0:23** | Hold on the timers. "Use today" on top, then "Use very soon" and "Good 2 more days". Slowly scroll once. | Use it before it spoils |
| **0:23–0:25** | Tap **✅ Ate it** on *Sour cream* and hold as the row clears. End on the list. | Waste less |

**Apple poster frame:** 0:10 (meal ideas on screen). It's the still people see before the video plays.

## Google Play cut (0:00–0:30)

- **0:00–0:25:** the same footage.
- **0:25–0:30:** end card on Soft Warm Cream `#FDFBF7`: the grocery-bag logo, "Oh Stuffing" in Deep Forest Green `#1E3A2F`, and the tagline "Shop once. Waste less." in Warm Amber `#D97706`. The Play feature graphic from `store-screenshots.html` works as a still.
- **Landscape 1920 × 1080:** put the portrait footage in the centre at full height (about 608 px wide) on the cream background, with each caption in large Fraunces type on the left and the logo on the right. Or upload the portrait file; YouTube accepts it.
- Upload to YouTube as **Unlisted**, turn off monetization, and paste the URL into Play Console → Store presence → Main store listing → Video.

## Export settings

**Apple (from a 1290 × 2796 or 1320 × 2868 recording):**

```sh
ffmpeg -i take.mov -t 25 -vf "scale=886:1920:force_original_aspect_ratio=increase,crop=886:1920,fps=30" \
  -c:v libx264 -profile:v high -pix_fmt yuv420p -b:v 10M -c:a aac -b:a 256k -ar 48000 -ac 2 \
  oh-stuffing-preview-886x1920.mp4
```

Apple expects an audio track. If there's no music, add silence with `-f lavfi -i anullsrc=r=48000:cl=stereo -shortest`.

**Google Play landscape (footage centred on cream, then the end card):**

```sh
ffmpeg -i oh-stuffing-preview-886x1920.mp4 -loop 1 -t 5 -i endcard-1920x1080.png -filter_complex \
  "[0:v]scale=-2:1080,pad=1920:1080:(ow-iw)/2:0:color=0xFDFBF7,setsar=1[a];[1:v]scale=1920:1080,setsar=1,fps=30[b];[a][b]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -c:v libx264 -pix_fmt yuv420p -r 30 oh-stuffing-promo-1920x1080.mp4
```
