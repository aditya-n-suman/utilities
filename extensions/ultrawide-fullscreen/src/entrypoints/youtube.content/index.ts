import "./style.css";
import { defineContentScript } from "wxt/utils/define-content-script";
import { computeLayout, isUltrawide } from "../../engine/layout";
import { BarTracker } from "../../engine/tracker";
import { DEFAULTS, loadSettings, MODE_NAMES, saveSettings, watchSettings, type Settings } from "../../platform/settings";
import { Controls } from "./controls";
import { FrameSampler } from "./sampler";

// Everything here depends on these. If YouTube renames them, nothing matches and the player is left as it is.
const PLAYER = "#movie_player";
const FULLSCREEN = "ytp-fullscreen";
const VIDEO = "video.html5-main-video";

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  runAt: "document_idle",
  async main(ctx) {
    let settings: Settings = DEFAULTS;
    let player: HTMLElement | null = null;

    const tracker = new BarTracker();
    // Our size goes in a stylesheet, not on the element, so YouTube's inline size returns when the rule goes.
    const sheet = document.createElement("style");
    const controls = new Controls(toggle);
    const sampler = new FrameSampler((rows, now) => {
      tracker.update(rows, now);
      applyLayout();
    });

    const getVideo = () => player?.querySelector<HTMLVideoElement>(VIDEO) ?? null;
    const isActive = () =>
      !!player?.isConnected &&
      player.classList.contains(FULLSCREEN) &&
      isUltrawide({ width: player.clientWidth, height: player.clientHeight });

    function applyLayout() {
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
          `object-fit:${layout.objectFit}!important;clip-path:inset(${top} ${x} ${bottom} ${x})!important}`;
      }
      if (sheet.textContent !== css) sheet.textContent = css;
      if (!sheet.isConnected) document.head.append(sheet);
    }

    /** Brings everything in line with the page and settings. Safe to call at any time. */
    function refresh() {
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
      applyLayout();
    }

    let wasFullscreen = false;
    const observer = new MutationObserver(() => {
      // The player's class changes constantly (controls fading); only fullscreen matters.
      const fullscreen = !!player?.classList.contains(FULLSCREEN);
      if (fullscreen === wasFullscreen) return;
      wasFullscreen = fullscreen;
      refresh();
    });
    const resizes = new ResizeObserver(refresh);

    function toggle() {
      settings = { ...settings, enabled: !settings.enabled };
      refresh();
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
    document.addEventListener("fullscreenchange", refresh, { signal: ctx.signal });
    document.addEventListener("yt-navigate-finish", refresh, { signal: ctx.signal });

    const unwatch = watchSettings((next) => {
      const modeChanged = next.mode !== settings.mode;
      settings = next;
      refresh();
      if (modeChanged && settings.enabled && isActive()) controls.announce(`Ultrawide: ${MODE_NAMES[settings.mode]}`);
    });
    ctx.onInvalidated(() => {
      sampler.stop();
      observer.disconnect();
      resizes.disconnect();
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
