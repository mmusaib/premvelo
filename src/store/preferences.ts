// App settings kept across restarts (SQLite `prefs` table, one row per key).
// Read synchronously anywhere; React components subscribe with usePrefs().
import { useSyncExternalStore } from "react";
import { db, onDataReplaced, write } from "./db";

export type Prefs = {
  /** YouTube quality name (hd1080, hd720, large…) or "auto". */
  quality: string;
  /** Skip sponsor segments using SponsorBlock's crowd-sourced data. */
  sponsorBlock: boolean;
  /** SponsorBlock categories that are skipped automatically. */
  sponsorCategories: string[];
  /** Low-data / low-end mode: caps quality at 480p and skips prefetching. */
  dataSaver: boolean;
};

const DEFAULTS: Prefs = {
  quality: "auto",
  sponsorBlock: true,
  sponsorCategories: ["sponsor", "selfpromo", "interaction"],
  dataSaver: false,
};

let prefs: Prefs = { ...DEFAULTS };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function load() {
  try {
    const d = await db();
    const rows = await d.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM prefs");
    const next: Prefs = { ...DEFAULTS };
    for (const { key, value } of rows) {
      if (!(key in DEFAULTS)) continue;
      try {
        (next as Record<string, unknown>)[key] = JSON.parse(value);
      } catch {
        // ignore a malformed value
      }
    }
    prefs = next;
    emit();
  } catch {
    // keep defaults
  }
}
void load();
onDataReplaced(() => void load());

export const getPrefs = () => prefs;

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  prefs = { ...prefs, [key]: value };
  emit();
  write((d) =>
    d.runAsync("INSERT OR REPLACE INTO prefs (key, value) VALUES (?, ?)", key, JSON.stringify(value)),
  );
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs);
}

/** Quality to request: the user's choice, capped at 480p in data saver. */
export function preferredQuality(): string {
  if (!prefs.dataSaver) return prefs.quality;
  const order = ["tiny", "small", "medium", "large"];
  return order.includes(prefs.quality) ? prefs.quality : "large";
}

export const setPreferredQuality = (quality: string) => setPref("quality", quality);
