# AB Entertainment

A single Android APK that combines three video sources behind one mobile UI:

| Mode | What it does |
|---|---|
| **Sports** | Live/upcoming matches from FanCode, SonyLIV and Willow, plus live sports channels. |
| **TV** | Thousands of Live TV Channels from Around the Globe, with country/category filters and search. |
| **MadCineAma** | Movies & Series from Around the Globe, using TMDB and multiple embedded player sources. |

The app does **not** host any videos. Playback depends on the original providers being online and reachable from your network/region.

## Android APKs

Ready-to-install files are in the workspace root:

- `AB-Entertainment-v1.0.apk` — signed release build (recommended)
- `AB-Entertainment-v1.0-debug.apk` — debug build

Install with:

```bash
adb install -r ../AB-Entertainment-v1.0.apk
```

Package id: `com.abentertainment.app`

The release APK is universal (no ABI split) and supports Android 7.0+ (API 24). Playback stays in portrait and opens windowed, with an optional fullscreen button in the player header. The layout adapts down to 320 px-wide phone screens without overlapping cards, channel tiles, source options, or player controls.

## macOS app

Ready-to-run files are in the workspace root:

- `AB-Entertainment-1.0.0-arm64.dmg` — installer image (recommended for Apple Silicon)
- `AB-Entertainment-1.0.0-arm64-mac.zip` — zipped `.app`

Open the DMG and drag **AB Entertainment** to Applications. The build is ad-hoc/unsigned, so if Gatekeeper blocks first launch, right-click the app → **Open**, or run:

```bash
xattr -d com.apple.quarantine "/Applications/AB Entertainment.app"
```

The macOS shell is Electron (`main.cjs`). It strips frame-busting headers so embedded players can load, disables WebView security only for this local media app so cross-origin feeds/streams work, and sends “Open link” requests to the default browser. The player opens in-window instead of forcing fullscreen/orientation lock, which avoids renderer crashes when opening Sports streams; fullscreen is available from the player header. Renderer errors and crashes are logged to `~/Library/Application Support/ab-entertainment/ab-entertainment.log` for diagnosis.

Build it with:

```bash
npm run mac:dist     # DMG + ZIP
npm run mac:dir      # .app only
npm run mac:dev      # rebuild web UI and launch Electron directly
```

## Build from source

Requirements: Node 20+, JDK 17+ (JDK 21 works), Android SDK with platform 36 and build-tools 35.

```bash
cd ab-entertainment
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleRelease
```

The release signing config reads `android/keystore.properties`. The included keystore is for local convenience only; replace it with your own before publishing.

Regenerate the launcher/splash art with:

```bash
python3 scripts/generate_icons.py
```

## Settings

The Settings screen allows:

- **Data proxy endpoint** — prefix used for metadata requests (useful on restricted networks).
- **TMDB API key** — overrides the built-in key used by the MadCineAma mode.

MadCineAma playback defaults to the Vidrift player with Hindi audio when a Hindi dub is available; English subtitles stay on.

MadCineAma keeps the last 20 watched movies and series in **Recent watches** and resumes from the saved position. Resume works with Vidrift and direct HLS/video playback; other embed sources do not expose a playback-control API, so they restart from the beginning.

TV search matches channel names, categories, and countries — type a name (`India`, `USA`) or a code (`IN`), or prefix with `country:` for an explicit country filter.

## Known limitations

- Some third-party embed sites block mobile WebViews. The player includes **Open link** to hand the stream to the system browser, and **Try native player** for HLS streams that fail through `hls.js` because of CORS restrictions.
- DASH/DRM streams (`.mpd`) cannot be played in the app; live Willow events are mapped to a browser-playable stream feed.
- The first TV load downloads a roughly 2.6 MB playlist; subsequent visits within the same app session reuse the parsed list.
