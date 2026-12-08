// Remembers where each video was left off, for "resume where you left off".
// Kept in memory for instant reads (progress bars); each change is a single
// SQLite row write, so saving every few seconds stays cheap.
import { db, onDataReplaced, write } from "./db";

type Position = { t: number; d: number };

const MAX = 2000;
const map = new Map<string, Position>();
let writes = 0;

const load = (): Promise<void> =>
  db()
    .then((d) =>
      d.getAllAsync<{ id: string; time: number; duration: number }>(
        "SELECT id, time, duration FROM positions",
      ),
    )
    .then((rows) => {
      for (const r of rows) if (!map.has(r.id)) map.set(r.id, { t: r.time, d: r.duration });
    })
    .catch(() => {});
let loaded = load();
onDataReplaced(() => {
  map.clear();
  loaded = load();
});

/** Seconds to resume from, or 0 when the video wasn't left part-way. */
export async function resumePosition(id: string): Promise<number> {
  await loaded;
  return map.get(id)?.t ?? 0;
}

/** Records progress. Near the start or the end clears it instead. */
export function savePosition(id: string, time: number, duration: number) {
  if (!(duration > 0)) return;
  if (time < 10 || time > duration - 15 || duration < 60) {
    if (!map.has(id)) return;
    map.delete(id);
    write((d) => d.runAsync("DELETE FROM positions WHERE id = ?", id));
    return;
  }
  if (Math.abs((map.get(id)?.t ?? -99) - time) < 4) return; // nothing new
  const p = { t: Math.floor(time), d: Math.floor(duration) };
  map.set(id, p);
  const prune = ++writes % 100 === 0;
  write(async (d) => {
    await d.runAsync(
      "INSERT OR REPLACE INTO positions (id, time, duration, updated_at) VALUES (?, ?, ?, ?)",
      id,
      p.t,
      p.d,
      Date.now(),
    );
    if (prune)
      await d.runAsync(
        `DELETE FROM positions WHERE id NOT IN
           (SELECT id FROM positions ORDER BY updated_at DESC LIMIT ?)`,
        MAX,
      );
  });
}

/** Watched fraction (0–1) for a partly watched video, if known. */
export function watchedFraction(id: string): number | undefined {
  const p = map.get(id);
  return p && p.d > 0 ? Math.min(1, p.t / p.d) : undefined;
}

export function forgetPosition(id: string) {
  if (!map.delete(id)) return;
  write((d) => d.runAsync("DELETE FROM positions WHERE id = ?", id));
}

export function clearPositions() {
  map.clear();
  write((d) => d.runAsync("DELETE FROM positions"));
}
