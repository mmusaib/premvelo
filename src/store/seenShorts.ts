// Remembers Shorts already shown so the feed can skip them, across restarts.
// Lookups use an in-memory set; each new id is one SQLite insert.
import { db, onDataReplaced, write } from "./db";

const MAX = 5000;
const set = new Set<string>();
let added = 0;

const load = () =>
  db()
    .then((d) => d.getAllAsync<{ id: string }>("SELECT id FROM seen_shorts"))
    .then((rows) => rows.forEach((r) => set.add(r.id)))
    .catch(() => {});
export const seenShortsLoaded: Promise<void> = load();
onDataReplaced(() => void load());

export function markShortSeen(id: string) {
  if (set.has(id)) return;
  set.add(id);
  const prune = ++added % 200 === 0;
  write(async (d) => {
    await d.runAsync(
      "INSERT OR REPLACE INTO seen_shorts (id, seen_at) VALUES (?, ?)",
      id,
      Date.now(),
    );
    // Occasionally forget the oldest so the table stays small.
    if (prune)
      await d.runAsync(
        `DELETE FROM seen_shorts WHERE id NOT IN
           (SELECT id FROM seen_shorts ORDER BY seen_at DESC LIMIT ?)`,
        MAX,
      );
  });
}

export const hasSeenShort = (id: string) => set.has(id);
