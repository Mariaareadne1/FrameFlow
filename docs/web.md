# FrameFlow on the web

The same studio, camera engine, renderer and exporter as the macOS app, running in a browser
tab with no install. The landing page is at `/` and the app at `/app/`.

## What's different from the macOS app

| | macOS app | Browser |
|---|---|---|
| Recording | ScreenCaptureKit: a display or a window | `getDisplayMedia`: a tab, a window or a screen |
| Pointer and clicks | Sampled at 60 Hz with every click | Not available. The browser shares pixels only |
| Moments come from | Clicks ("Click at 0:08") | On-screen changes ("Change at 0:08") |
| Cursor in the video | Redrawn, smooth and styled | None in a tab recording; the system pointer as it was in a window or screen recording |
| Sound | System audio and microphone | Tab or system audio (where the browser offers it) and microphone |
| Projects | `.frameflow` files on disk | IndexedDB in this browser |
| Export | Written to a chosen folder | Downloaded |

Tested in Chrome on macOS. Chrome and Edge can record a tab, a window or a screen. Safari
and Firefox offer only windows and screens, and are not tested yet. Phones can't record
their screen from a web page; there, the app can still import a video.

## How Moments are found without a pointer

`src/renderer/src/media/activity.ts` decodes the recording at 6 frames a second, 240 px wide,
in grey, and passes the frames to `detectActivity` in `src/shared/engine/activity.ts`:

1. Each pixel keeps a running measure of how often it changes. Pixels that keep changing (a
   video, an animation, a spinner) are learned as busy and ignored.
2. The frame is cut into a 16 × 16 grid. A cell is active when at least 3 fresh pixels
   changed in it.
3. Neighbouring active cells form regions. A region becomes a change event when it is large
   enough (0.12 % of the frame), not most of the frame (a scroll or a page switch), and nothing
   happened in or next to it in the previous half second.
4. The event is timed from the first frame of that burst of change, which is the moment of the
   click as closely as pixels can tell.

The result is stored as a normal cursor track with no samples, `source: "activity"`, and
events of `kind: "change"`. Camera feels that follow the pointer fall back to fixed framing
on each Moment. Everything stays editable in the studio.

## Code

| Path | What it is |
|---|---|
| `src/web/webApi.ts` | The browser implementation of `window.frameflow` (the same interface the Electron preload exposes) |
| `src/web/recorder.ts` | `getDisplayMedia` + Mediabunny: records straight to an MP4 in memory |
| `src/web/idb.ts` | IndexedDB stores for files and projects |
| `src/web/app/` | The app entry (`/app/`) |
| `src/web/index.html`, `src/web/landing/` | The landing page |
| `src/web/public/media/` | The demo film and stills on the landing page |
| `vite.web.config.ts` | The web build (`npm run build:web` → `dist/web`) |
| `vercel.json` | Hosting: build command, output, `/app` rewrite, CSP and permissions headers |

`IS_WEB` (`src/renderer/src/lib/runtime.ts`) switches the few screens that differ: Record,
the export destination, Settings, and Mac-only copy.

## Run and test

```bash
npm run dev:web
```

Open http://localhost:5199. End to end, in a headed Chromium that picks the test tab on its
own:

```bash
npx playwright test -c playwright.web.config.ts
```

The same tests against the production build, served with the headers from `vercel.json`:

```bash
FRAMEFLOW_DIST=1 npx playwright test -c playwright.web.config.ts
```

## The demo film

`scripts/demo/` records the landing film for real: it opens the web app, records a tab of a
real site through it, then picks a Moment, switches to Signal and exports. Each site is a
module in `scripts/demo/sites/` with what to do in the take, the edit points and the still
times. The landing film is SafeScan (`--site safescan`): a lookalike PayPal link checked as
Dangerous, then github.com as Safe. Meadow (three drawn sheep) is the default.

```bash
npm run dev:web
node scripts/demo/film.mjs test-results/film --site safescan         # capture (about 2 minutes)
node scripts/demo/cfr.mjs test-results/film                          # screencast frames → constant-rate clips
node scripts/demo/studio-still.mjs test-results/film --site safescan # the studio still, playhead on a frame that reads
node scripts/demo/cut.mjs test-results/film out --site safescan      # frameflow-demo.mp4 and the 13 s frameflow.mp4
node scripts/demo/stills.mjs test-results/film out --site safescan   # posters, before/after, the framed studio still
```

The pointer in the studio part of the film is drawn by the script so you can see what is
being clicked. It is not drawn into the recorded site.
