// Last loaded first page of a feed, so screens can show something instantly
// on launch while fresh results load in the background.
import type { FeedEntry } from "../api/normalize";
import { db, write } from "./db";

const MAX_ENTRIES = 30;
const MAX_AGE_MS = 7 * 86400000;

export async function readFeedCache(key: string): Promise<FeedEntry[] | null> {
  try {
    const d = await db();
    const row = await d.getFirstAsync<{ data: string; saved_at: number }>(
      "SELECT data, saved_at FROM feed_cache WHERE key = ?",
      key,
    );
    if (!row || Date.now() - row.saved_at > MAX_AGE_MS) return null;
    const entries = JSON.parse(row.data);
    return Array.isArray(entries) && entries.length ? (entries as FeedEntry[]) : null;
  } catch {
    return null;
  }
}

export function writeFeedCache(key: string, entries: FeedEntry[]) {
  if (!entries.length) return;
  const data = JSON.stringify(entries.slice(0, MAX_ENTRIES));
  write((d) =>
    d.runAsync(
      "INSERT OR REPLACE INTO feed_cache (key, data, saved_at) VALUES (?, ?, ?)",
      key, data, Date.now(),
    ),
  );
}

export function clearFeedCache() {
  write((d) => d.runAsync("DELETE FROM feed_cache"));
}
