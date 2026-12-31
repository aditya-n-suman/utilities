import "./style.css";
import { defineContentScript } from "wxt/utils/define-content-script";
import { computeLayout, isUltrawide, transformBetween } from "../../engine/layout";
import { BarTracker } from "../../engine/tracker";
import { DEFAULTS, loadSettings, MODE_NAMES, saveSettings, watchSettings, type Settings } from "../../platform/settings";
import { Controls } from "./controls";
import { FrameSampler } from "./sampler";

// Everything here depends on these. If YouTube renames them, nothing matches and the player is left as it is.
const PLAYER = "#movie_player";
const FULLSCREEN = "ytp-fullscreen";
const VIDEO = "video.html5-main-video";

const ZOOM_MS = 180;
/** How a size change is shown: at once, eased, or eased only when the video gets bigger. */
type Motion = "none" | "ease" | "ease-in-only";

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  runAt: "document_idle",
  async main(ctx) {
    let settings: Settings = DEFAULTS;
    let player: HTMLElement | null = null;
    let zoom: Animation[] = [];

    const tracker = new BarTracker();
    // Our size goes in a stylesheet, not on the element, so YouTube's inline size returns when the rule goes.
    const sheet = document.createElement("style");
    const controls = new Controls(toggle);
    const sampler = new FrameSampler((rows, now) => {
      tracker.update(rows, now);
      // Zooming out follows a cut to a full-height shot; easing it would show that shot cropped.
      applyLayout("ease-in-only");
    });

    const getVideo = () => player?.querySelector<HTMLVideoElement>(VIDEO) ?? null;
    const isActive = () =>
      !!player?.isConnected &&
      player.classList.contains(FULLSCREEN) &&
      isUltrawide({ width: player.clientWidth, height: player.clientHeight });

    function applyLayout(motion: Motion = "none") {
      const video = getVideo();
      const layout =
        settings.enabled && video && isActive()
          ? computeLayout({
              player: { width: player!.clientWidth, height: player!.clientHeight },
              source: { width: video.videoWidth, height: video.videoHeight },
              mode: settings.mode,
              position: settings.position,
              bar: settings.steady && tracker.mixed ? 0 : tracker.bar,
            })
          : null;
      let css = "";
      if (layout) {
        const px = (n: number) => `${Math.round(n * 100) / 100}px`;
        // Clip to the player, so the oversized video can't cover what YouTube shows below it on scroll.
        const x = px(Math.max(0, -layout.left));
        const top = px(Math.max(0, -layout.top));
        const bottom = px(Math.max(0, layout.top + layout.height - player!.clientHeight));
        css =
          `${PLAYER}.${FULLSCREEN} ${VIDEO}{left:${px(layout.left)}!important;top:${px(layout.top)}!important;` +
          `width:${px(layout.width)}!important;height:${px(layout.height)}!important;` +
          `object-fit:${layout.objectFit}!important;clip-path:inset(${top} ${x} ${bottom} ${x})}`;
      }
      if (!sheet.isConnected) document.head.append(sheet);
      if (sheet.textContent === css) return;
      const before = motion !== "none" && video && isActive() ? video.getBoundingClientRect() : null;
      for (const animation of zoom) animation.cancel();
      zoom = [];
      sheet.textContent = css;
      if (before) easeFrom(video!, before, motion);
    }

    /** The video already has its final size. Animating only a transform back from the old box needs no re-layout. */
    function easeFrom(video: HTMLVideoElement, before: DOMRect, motion: Motion) {
      const after = video.getBoundingClientRect();
      if (!before.width || !after.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (motion === "ease-in-only" && after.width <= before.width) return;
      const timing = { duration: ZOOM_MS, easing: "ease-out" };
      zoom = [
        video.animate({ transform: [transformBetween(before, after), "none"] }, timing),
        // The clip is sized for the final box. Kept separate so the transform can run on the compositor.
        video.animate({ clipPath: ["none", "none"] }, timing),
      ];
    }

    /** Brings everything in line with the page and settings. Safe to call at any time. */
    function refresh(motion: Motion = "none") {
      const found = document.querySelector<HTMLElement>(PLAYER);
      if (found !== player) {
        observer.disconnect();
        resizes.disconnect();
        player = found;
        if (player) {
          observer.observe(player, { attributes: true, attributeFilter: ["class"] });
          resizes.observe(player);
        }
      }
      const active = isActive();
      if (active) controls.show(player!, settings.enabled);
      else controls.hide();

      const video = getVideo();
      if (active && video && settings.enabled && settings.mode === "smart") sampler.start(video);
      else sampler.stop();
      applyLayout(motion);
    }

    let wasFullscreen = false;
    const observer = new MutationObserver(() => {
      // The player's class changes constantly (controls fading); only fullscreen matters.
      const fullscreen = !!player?.classList.contains(FULLSCREEN);
      if (fullscreen === wasFullscreen) return;
      wasFullscreen = fullscreen;
      refresh();
    });
    const resizes = new ResizeObserver(() => refresh());

    function toggle() {
      settings = { ...settings, enabled: !settings.enabled };
      refresh("ease");
      controls.announce(settings.enabled ? `Ultrawide: ${MODE_NAMES[settings.mode]}` : "Ultrawide: Off");
      void saveSettings(settings);
    }

    ctx.addEventListener(
      window,
      "keydown",
      (event) => {
        if (event.key.toLowerCase() !== "u" || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        const target = event.composedPath()[0];
        if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))) return;
        if (!isActive()) return;
        event.preventDefault();
        event.stopPropagation();
        toggle();
      },
      { capture: true },
    );

    // Media events don't bubble, but they can be captured. A new source means a new video or an ad.
    const onMedia = (event: Event) => {
      if (!(event.target instanceof HTMLVideoElement) || !event.target.matches(VIDEO)) return;
      if (event.type === "emptied") tracker.reset();
      refresh();
    };
    for (const type of ["emptied", "loadedmetadata", "resize"]) {
      document.addEventListener(type, onMedia, { capture: true, signal: ctx.signal });
    }
    document.addEventListener("fullscreenchange", () => refresh(), { signal: ctx.signal });
    document.addEventListener("yt-navigate-finish", () => refresh(), { signal: ctx.signal });

    const unwatch = watchSettings((next) => {
      const modeChanged = next.mode !== settings.mode;
      settings = next;
      refresh("ease");
      if (modeChanged && settings.enabled && isActive()) controls.announce(`Ultrawide: ${MODE_NAMES[settings.mode]}`);
    });
    ctx.onInvalidated(() => {
      sampler.stop();
      observer.disconnect();
      resizes.disconnect();
      for (const animation of zoom) animation.cancel();
      controls.hide();
      sheet.remove();
      try {
        unwatch();
      } catch {
        // the extension was reloaded or removed; its APIs are gone
      }
    });

    settings = await loadSettings();
    refresh();
  },
});
