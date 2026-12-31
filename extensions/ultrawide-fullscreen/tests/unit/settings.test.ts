import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULTS, loadSettings, normalise, saveSettings, watchSettings } from "../../src/platform/settings";

beforeEach(() => fakeBrowser.reset());

describe("settings", () => {
  it("defaults to Smart, switched on", async () => {
    expect(await loadSettings()).toEqual({ enabled: true, mode: "smart", position: "center", steady: false });
  });
  it("replaces bad stored values", () => {
    expect(normalise({ enabled: "yes", mode: "zoom", position: 3, steady: true })).toEqual({ ...DEFAULTS, steady: true });
    expect(normalise(null)).toEqual(DEFAULTS);
  });
  it("saves, loads and notifies", async () => {
    const seen = vi.fn();
    watchSettings(seen);
    const next = { ...DEFAULTS, enabled: false, mode: "fill" as const };
    await saveSettings(next);
    expect(await loadSettings()).toEqual(next);
    expect(seen).toHaveBeenCalledWith(next);
  });
});
