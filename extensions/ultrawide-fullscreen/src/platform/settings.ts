import { browser } from "wxt/browser";
import type { Mode, Position } from "../engine/layout";

export interface Settings {
  enabled: boolean;
  mode: Mode;
  /** Which part of the picture Fill keeps. */
  position: Position;
  /** Smart: stop zooming once a video turns out to mix full-height and letterboxed shots. */
  steady: boolean;
}

export const DEFAULTS: Settings = { enabled: true, mode: "smart", position: "center", steady: false };

export const MODE_NAMES: Record<Mode, string> = { smart: "Smart", fill: "Fill", stretch: "Stretch" };

const KEY = "settings";

/** Fills gaps and drops anything unexpected in stored settings. */
export function normalise(raw: unknown): Settings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T) =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : DEFAULTS.enabled,
    mode: oneOf(s.mode, ["smart", "fill", "stretch"], DEFAULTS.mode),
    position: oneOf(s.position, ["top", "center", "bottom"], DEFAULTS.position),
    steady: typeof s.steady === "boolean" ? s.steady : DEFAULTS.steady,
  };
}

export async function loadSettings(): Promise<Settings> {
  return normalise((await browser.storage.local.get(KEY))[KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [KEY]: settings });
}

/** Calls back when settings change in any tab or the popup. Returns an unsubscribe function. */
export function watchSettings(onChange: (settings: Settings) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === "local" && changes[KEY]) onChange(normalise(changes[KEY].newValue));
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
