// "Not interested" videos and "Don't recommend channel" channels. Kept in
// memory as sets for cheap filtering of every feed; one SQLite row each.
import { useSyncExternalStore } from "react";
import { db, onDataReplaced, write } from "./db";

export type HiddenKind = "video" | "channel";
export type HiddenEntry = { kind: HiddenKind; id: string; label?: string };

let videos = new Set<string>();
let channels = new Set<string>();
let entries: HiddenEntry[] = [];
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

async function load() {
  try {
    const d = await db();
    const rows = await d.getAllAsync<{ kind: HiddenKind; id: string; label: string | null }>(
      "SELECT kind, id, label FROM hidden ORDER BY hidden_at DESC",
    );
    entries = rows.map((r) => ({ kind: r.kind, id: r.id, label: r.label ?? undefined }));
    videos = new Set(rows.filter((r) => r.kind === "video").map((r) => r.id));
    channels = new Set(rows.filter((r) => r.kind === "channel").map((r) => r.id));
    emit();
  } catch {
    // nothing hidden
  }
}
void load();
onDataReplaced(() => void load());

export const isHiddenVideo = (id: string) => videos.has(id);
export const isHiddenChannel = (id?: string) => !!id && channels.has(id);

export function hide(kind: HiddenKind, id: string, label?: string) {
  if ((kind === "video" ? videos : channels).has(id)) return;
  (kind === "video" ? videos : channels).add(id);
  entries = [{ kind, id, label }, ...entries];
  emit();
  write((d) =>
    d.runAsync(
      "INSERT OR REPLACE INTO hidden (kind, id, label, hidden_at) VALUES (?, ?, ?, ?)",
      kind, id, label ?? null, Date.now(),
    ),
  );
}

export function unhide(kind: HiddenKind, id: string) {
  if (!(kind === "video" ? videos : channels).delete(id)) return;
  entries = entries.filter((e) => !(e.kind === kind && e.id === id));
  emit();
  write((d) => d.runAsync("DELETE FROM hidden WHERE kind = ? AND id = ?", kind, id));
}

export function clearHidden() {
  videos = new Set();
  channels = new Set();
  entries = [];
  emit();
  write((d) => d.runAsync("DELETE FROM hidden"));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Changes whenever anything is hidden or unhidden (use as a memo dependency). */
export const useHiddenVersion = () => useSyncExternalStore(subscribe, () => version, () => version);

export function useHiddenEntries(): HiddenEntry[] {
  useHiddenVersion();
  return entries;
}
