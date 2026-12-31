# STATUS: Ultrawide Fullscreen for YouTube

_1.0.0 · Chrome + Firefox (MV3) · WXT + TypeScript, no UI framework_

## State
Built and tested live in Chrome 159 (headless, 2026-12-29) at 21:9, 32:9 and 16:9. The Firefox build passes `web-ext lint`
but hasn't been run in Firefox. Not yet tried on a physical ultrawide monitor, or through a real ad break.

## How YouTube lays out fullscreen (measured at 3440×1440)
- `#movie_player.ytp-fullscreen` already covers the screen. Only `video.html5-main-video` is limited, by inline
  `width: 2560px; height: 1440px; left: 440px`, which YouTube rewrites on every resize.
- We override it with an `!important` rule in our own `<style>`. Removing the rule restores YouTube's layout.
- Zoom easing sets the final size once, then animates only `transform` from the old box (`easeFrom` in `index.ts`), so
  there is no layout work per frame. Smart's automatic zoom-out, resizes and entering fullscreen are not eased.
- Captions and controls are positioned against the player, not the video, so they don't move.
- YouTube ignores `f` for the first seconds after load; tests must wait for the `ytp-fullscreen` class.
- `U` is not a YouTube shortcut (checked 2026-12-29).

## Code map
```
src/engine/layout.ts     mode + player size + bar size → video box (pure)
src/engine/bars.ts       one 80×360 frame → bar heights, edge and picture checks (pure)
src/engine/tracker.ts    frame by frame: when to zoom in and out (pure; timings at the top)
src/platform/settings.ts storage.local, defaults, validation
src/entrypoints/youtube.content/  index.ts (wiring), sampler.ts (reads frames), controls.ts (button, label)
src/entrypoints/popup/   mode and options
```

## Smart mode rules
- A new bar size needs even, sharp-edged bars that hold still for 0.4 s. A size already seen in the video needs 2 frames.
- Picture inside the bar area zooms out at once. Black frames and murky scenes change nothing.
- Everything resets on the video's `emptied` event (next video, ad).
- Sampling runs on every new frame, but slows itself to stay under about 15% of the time.
- Test video `8AdwBmNcj6Y` cuts between 16:9 and 2.39:1. Over its first 30 s, 1 of 305 full-height frames was cropped,
  and after the first zoom 6 of 387 letterboxed frames were shown unzoomed.

## Test
```bash
npm test                 # engine and settings, offline
npm run typecheck
npm run lint:firefox     # after npm run build:firefox
npm run build && npm run e2e [controls|letterboxed|mixed]   # real YouTube, about a minute; needs Chrome installed
```
The e2e run uses a temporary Chrome profile and saves screenshots to `tests/e2e/out/` (ignored by git).

## Next steps
1. Try it on the real monitor and in Firefox.
2. If Smart zooms wrongly on a video, add its case to `tests/unit/tracker.test.ts`, then adjust the constants in `tracker.ts`.
3. Not built: store listings, embedded players, a new-version notice for copies installed from GitHub.

Releasing: [extensions/RELEASING.md](../RELEASING.md).
