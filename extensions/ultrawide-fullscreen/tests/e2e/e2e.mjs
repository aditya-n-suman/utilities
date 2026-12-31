// Live test: loads the built extension in Chrome (temporary profile, headless) and drives real YouTube in fullscreen. Needs network.
//   npm run build && npm run e2e [scenario ...]        screenshots go to tests/e2e/out/
// Scenarios run side by side. Chrome ignores --load-extension, so the extension is loaded over DevTools.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = fileURLToPath(new URL(".", import.meta.url));
const extension = join(here, "../../.output/chrome-mv3");
const out = join(here, "out");
mkdirSync(out, { recursive: true });

const PLAIN = "aqz-KE-bpKQ"; // Big Buck Bunny, 16:9 throughout
const LETTERBOXED = "n9xhJrPXop4"; // Dune trailer, 2.35:1 inside 16:9
const MIXED = "8AdwBmNcj6Y"; // cuts between 16:9 and 2.39:1

async function open(name, id, [width, height], start = 0) {
  const profile = mkdtempSync(join(tmpdir(), "uwf-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging", "--autoplay-policy=no-user-gesture-required", "--mute-audio"],
    viewport: { width, height },
    screen: { width, height },
  });
  const devtools = await context.browser().newBrowserCDPSession();
  const { id: extensionId } = await devtools.send("Extensions.loadUnpacked", { path: extension });
  const page = context.pages()[0] ?? (await context.newPage());
  const errors = [];
  page.on("console", (m) => m.type() === "error" && /chrome-extension|uwf/i.test(m.text() + m.location().url) && errors.push(m.text()));
  const failures = [];
  const t = {
    context, page, errors, extensionId,
    check(label, ok, detail = "") {
      console.log(`${ok ? "ok  " : "FAIL"} [${name}] ${label}${detail === "" ? "" : `  (${detail})`}`);
      if (!ok) failures.push(label);
    },
    shot: (label) => page.screenshot({ path: join(out, `${name}-${label}.png`) }),
    rect: () => page.evaluate(() => {
      const r = document.querySelector("#movie_player video").getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round);
    }),
    /** Waits until the video's box satisfies the test; returns the last box seen. */
    async until(test, ms = 6000) {
      const end = Date.now() + ms;
      let r;
      do { r = await t.rect(); if (test(r)) return [true, r]; await page.waitForTimeout(100); } while (Date.now() < end);
      return [false, r];
    },
    async fullscreen(on) {
      await page.evaluate(() => document.querySelector("#movie_player").focus());
      await page.keyboard.press("f");
      await page.waitForFunction((on) => document.querySelector("#movie_player").classList.contains("ytp-fullscreen") === on, on, { timeout: 8000 });
      await page.waitForTimeout(700);
    },
    seek: (s) => page.evaluate((s) => { const v = document.querySelector("#movie_player video"); v.currentTime = s; return v.play(); }, s),
    async close() {
      t.check("no errors from the extension", errors.length === 0, errors.join(" | "));
      await context.close();
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
      return failures;
    },
  };
  await page.goto(`https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("#movie_player video")?.currentTime > 0 && document.querySelector("ytd-watch-flexy[video-id]"), null, { timeout: 25000 });
  await page.waitForTimeout(4000); // YouTube ignores "f" until it has finished starting up
  await page.waitForFunction(() => !document.querySelector("#movie_player").classList.contains("ad-showing"), null, { timeout: 20000 });
  await t.fullscreen(true);
  return t;
}

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
const BUTTON = ".ytp-right-controls .uwf-button";

const scenarios = {
  async controls() {
    const t = await open("controls", PLAIN, [3440, 1440]);
    const { page } = t;
    const youtube = [440, 0, 2560, 1440];
    await page.waitForTimeout(1500);
    t.check("Smart leaves a 16:9 video whole", near(await t.rect(), youtube), await t.rect());
    await page.mouse.move(1500, 700);
    await page.mouse.move(1510, 710);
    t.check("button sits before YouTube's fullscreen button", await page.evaluate((s) => !!document.querySelector(s)?.nextElementSibling?.matches(".ytp-fullscreen-button"), BUTTON));
    await t.shot("smart");

    // The popup, opened as a page.
    const popup = await t.context.newPage();
    await popup.setViewportSize({ width: 320, height: 460 });
    await popup.goto(`chrome-extension://${t.extensionId}/popup.html`);
    t.check("popup starts on Smart", await popup.locator("[name=mode][value=smart]").isChecked());
    await popup.screenshot({ path: join(out, "popup-smart.png") });
    const pick = (name, value) => popup.locator(`input[name=${name}][value=${value}]`).check({ force: true });

    await pick("mode", "fill");
    await popup.screenshot({ path: join(out, "popup-fill.png") });
    let [ok, r] = await t.until((r) => near(r, [0, -247, 3440, 1935]));
    t.check("Fill covers the screen", ok, r);
    await pick("position", "top");
    [ok, r] = await t.until((r) => near(r, [0, 0, 3440, 1935]));
    t.check("Fill can keep the top", ok, r);
    await pick("mode", "stretch");
    [ok, r] = await t.until((r) => near(r, [0, 0, 3440, 1440]));
    t.check("Stretch covers the screen", ok, r);
    await popup.close();
    await page.bringToFront();

    // Per-frame widths while turning it off and on again: it should ease, end quickly and not stall the page.
    for (const [label, target] of [["out", 2560], ["in", 3440]]) {
      const m = await page.evaluate(() => new Promise((resolve) => {
        const v = document.querySelector("#movie_player video"), log = [];
        const tick = (t) => {
          log.push([t, v.getBoundingClientRect().width]);
          if (t - log[0][0] > 600) return resolve(log);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        setTimeout(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "u", bubbles: true })), 100);
      }));
      const widths = m.map((f) => f[1]);
      const moving = m.filter((f) => f[1] > 2562 && f[1] < 3438);
      const span = moving.length ? moving.at(-1)[0] - moving[0][0] : 0;
      const steady = widths.every((w, i) => !i || (label === "in" ? w >= widths[i - 1] - 1 : w <= widths[i - 1] + 1));
      const gap = Math.max(...m.slice(1).map((f, i) => f[0] - m[i][0]));
      t.check(`zoom ${label} is smooth and quick`, moving.length >= 4 && steady && span < 250 && Math.abs(widths.at(-1) - target) < 2,
        `${moving.length} steps in ${Math.round(span)} ms, longest frame ${Math.round(gap)} ms`);
    }

    await page.keyboard.press("u");
    [ok, r] = await t.until((r) => near(r, youtube));
    t.check("U turns it off", ok, r);
    t.check("label says so", (await page.locator(".uwf-label").textContent()) === "Ultrawide: Off");
    await t.shot("off");
    await page.mouse.move(1500, 700);
    await page.mouse.move(1520, 720);
    await page.click(BUTTON);
    [ok, r] = await t.until((r) => near(r, [0, 0, 3440, 1440]));
    t.check("button turns it back on", ok, r);

    await page.setViewportSize({ width: 2560, height: 1440 });
    [ok, r] = await t.until((r) => near(r, [0, 0, 2560, 1440]));
    t.check("16:9 screen: YouTube's own layout, no button", ok && (await page.locator(BUTTON).count()) === 0, r);
    await page.setViewportSize({ width: 3440, height: 1440 });
    await t.until((r) => near(r, [0, 0, 3440, 1440]));
    await t.fullscreen(false);
    t.check("leaving fullscreen restores the page", (await page.locator(BUTTON).count()) === 0 && (await t.rect())[2] < 2000, await t.rect());
    return t.close();
  },

  async letterboxed() {
    const t = await open("letterboxed", LETTERBOXED, [3440, 1440], 45);
    let [ok, r] = await t.until((r) => r[2] >= 3438, 12000);
    t.check("21:9: bars removed, screen filled", ok, r);
    await t.shot("21x9");
    await t.page.setViewportSize({ width: 5120, height: 1440 });
    [ok, r] = await t.until((r) => r[3] > 1800 && r[2] < 5120 && r[2] > 3200);
    t.check("32:9: bars removed, picture whole", ok, r);
    await t.shot("32x9");

    // Captions stay inside the screen.
    await t.page.setViewportSize({ width: 3440, height: 1440 });
    const box = await t.page.evaluate(() => {
      const r = document.querySelector(".ytp-caption-window-container")?.getBoundingClientRect();
      return r && [r.x, r.y, r.width, r.height].map(Math.round);
    });
    t.check("caption area is still the whole screen", !!box && near(box, [0, 0, 3440, 1440]), box);

    // In-app navigation to another video while still in fullscreen.
    await t.page.evaluate((id) => document.querySelector("#movie_player").loadVideoById(id), PLAIN);
    [ok, r] = await t.until((r) => near(r, [440, 0, 2560, 1440]), 10000);
    t.check("next video starts fresh: 16:9 shown whole", ok, r);
    return t.close();
  },

  async mixed() {
    const t = await open("mixed", MIXED, [3440, 1440]);
    await t.seek(0);
    // An independent look at each frame, compared with what the extension did for it.
    const frames = await t.page.evaluate(() => new Promise((resolve) => {
      const v = document.querySelector("#movie_player video"), W = 64, H = 90, log = [];
      const x = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
      const stop = Date.now() + 32000;
      const peak = (y, h) => x.getImageData(0, y, W, h).data.reduce((m, c, i) => (i % 4 === 3 ? m : Math.max(m, c)), 0);
      const tick = (_, meta) => {
        x.drawImage(v, 0, 0, W, H);
        const edge = Math.max(peak(0, 9), peak(H - 9, 9)), middle = peak(12, H - 24);
        const kind = edge > 60 ? "full" : edge <= 16 && middle > 90 ? "bars" : "unclear";
        setTimeout(() => log.push([meta.mediaTime, kind, v.offsetWidth > 3000, meta.presentedFrames]));
        if (meta.mediaTime > 30 || Date.now() > stop) resolve(log); else v.requestVideoFrameCallback(tick);
      };
      v.requestVideoFrameCallback(tick);
    }));
    const full = frames.filter((f) => f[1] === "full" && f[0] < 30), bars = frames.filter((f) => f[1] === "bars");
    const cropped = full.filter((f) => f[2]), missed = bars.filter((f) => !f[2]);
    const firstZoom = frames.find((f) => f[2])?.[0];
    const later = missed.filter((f) => f[0] > firstZoom);
    const s = (list) => list.map((f) => f[0].toFixed(2)).slice(0, 12).join(" ");
    const switches = frames.filter((f, i) => i && f[2] !== frames[i - 1][2]);
    console.log(`     [mixed] ${frames.length} frames to ${frames.at(-1)[0].toFixed(1)}s: ${full.length} full-height, ${bars.length} with bars; first zoom at ${firstZoom?.toFixed(2)}s; switches at ${s(switches)}`);
    t.check("saw both kinds of shot", full.length > 100 && bars.length > 100);
    t.check("full-height shots are not cropped", cropped.length <= full.length * 0.01, `${cropped.length} of ${full.length}: ${s(cropped)}`);
    t.check("letterboxed shots fill the screen once known", !!firstZoom && later.length <= bars.length * 0.03, `${later.length} of ${bars.length}: ${s(later)}`);
    return t.close();
  },
};

const chosen = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenarios);
const results = await Promise.all(chosen.map((name) => scenarios[name]().catch((e) => {
  console.log(`FAIL [${name}] ${e.message}`);
  return [e.message];
})));
const failed = results.flat().length;
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
