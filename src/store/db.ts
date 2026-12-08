// Local SQLite database for everything the app remembers: history,
// subscriptions, recent searches, playback positions, seen Shorts and
// preferences. Changes are written row by row, so saving never rewrites a
// whole list. Data that was previously in AsyncStorage is moved here once.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SQLite from "expo-sqlite";

export type DB = SQLite.SQLiteDatabase;

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  thumbnail TEXT NOT NULL DEFAULT '',
  duration TEXT,
  live INTEGER NOT NULL DEFAULT 0,
  channel TEXT,
  channel_id TEXT,
  channel_avatar TEXT,
  views TEXT,
  published TEXT,
  watched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS history_watched_at ON history (watched_at DESC);
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  avatar TEXT,
  added_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS searches (
  query TEXT PRIMARY KEY NOT NULL,
  searched_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS positions (
  id TEXT PRIMARY KEY NOT NULL,
  time REAL NOT NULL,
  duration REAL NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seen_shorts (
  id TEXT PRIMARY KEY NOT NULL,
  seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS seen_shorts_seen_at ON seen_shorts (seen_at);
CREATE TABLE IF NOT EXISTS prefs (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS playlist_items (
  playlist_id TEXT NOT NULL,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  thumbnail TEXT NOT NULL DEFAULT '',
  duration TEXT,
  live INTEGER NOT NULL DEFAULT 0,
  channel TEXT,
  channel_id TEXT,
  channel_avatar TEXT,
  views TEXT,
  published TEXT,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (playlist_id, video_id)
);
CREATE INDEX IF NOT EXISTS playlist_items_order ON playlist_items (playlist_id, added_at DESC);
CREATE TABLE IF NOT EXISTS hidden (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  label TEXT,
  hidden_at INTEGER NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS feed_cache (
  key TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO playlists (id, name, created_at, updated_at) VALUES ('wl', 'Watch later', 0, 0);
INSERT OR IGNORE INTO playlists (id, name, created_at, updated_at) VALUES ('liked', 'Liked videos', 0, 0);
`;

const LEGACY = {
  history: "yt-prem.history.v1",
  subs: "yt-prem.subscriptions.v1",
  searches: "yt-prem.searches.v1",
  positions: "yt-prem.positions.v1",
  seenShorts: "yt-prem.seen-shorts.v1",
  prefs: "yt-prem.preferences.v1",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
async function migrateFromAsyncStorage(db: DB) {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM prefs WHERE key = 'migrated_async_storage'",
  );
  if (done) return;
  let entries: readonly [string, string | null][] = [];
  try {
    entries = await AsyncStorage.multiGet(Object.values(LEGACY));
  } catch {
    // Nothing readable to migrate.
  }
  const data = Object.fromEntries(
    entries.map(([k, v]) => {
      try {
        return [k, v ? JSON.parse(v) : null];
      } catch {
        return [k, null];
      }
    }),
  ) as Record<string, any>;

  await db.withExclusiveTransactionAsync(async (tx) => {
    const now = Date.now();
    for (const h of (data[LEGACY.history] ?? []) as any[]) {
      if (!h?.id) continue;
      await tx.runAsync(
        `INSERT OR IGNORE INTO history
          (id, title, thumbnail, duration, live, channel, channel_id, channel_avatar, views, published, watched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        h.id, h.title ?? "", h.thumbnail ?? "", h.duration ?? null, h.live ? 1 : 0,
        h.channel ?? null, h.channelId ?? null, h.channelAvatar ?? null, h.views ?? null,
        h.published ?? null, h.watchedAt ?? now,
      );
    }
    const subs = (data[LEGACY.subs] ?? []) as any[];
    for (const [i, c] of subs.entries()) {
      if (!c?.id) continue;
      // Stored newest first; keep that order.
      await tx.runAsync(
        "INSERT OR IGNORE INTO subscriptions (id, name, avatar, added_at) VALUES (?, ?, ?, ?)",
        c.id, c.name ?? "", c.avatar ?? null, now - i,
      );
    }
    const searches = (data[LEGACY.searches] ?? []) as any[];
    for (const [i, q] of searches.entries()) {
      if (typeof q !== "string") continue;
      await tx.runAsync(
        "INSERT OR IGNORE INTO searches (query, searched_at) VALUES (?, ?)",
        q, now - i,
      );
    }
    for (const [id, p] of Object.entries((data[LEGACY.positions] ?? {}) as Record<string, any>)) {
      if (typeof p?.t !== "number") continue;
      await tx.runAsync(
        "INSERT OR IGNORE INTO positions (id, time, duration, updated_at) VALUES (?, ?, ?, ?)",
        id, p.t, p.d ?? 0, p.at ?? now,
      );
    }
    const seen = (data[LEGACY.seenShorts] ?? []) as any[];
    for (const [i, id] of seen.entries()) {
      if (typeof id !== "string") continue;
      await tx.runAsync("INSERT OR IGNORE INTO seen_shorts (id, seen_at) VALUES (?, ?)", id, now - seen.length + i);
    }
    for (const [k, v] of Object.entries((data[LEGACY.prefs] ?? {}) as Record<string, any>)) {
      await tx.runAsync("INSERT OR IGNORE INTO prefs (key, value) VALUES (?, ?)", k, JSON.stringify(v));
    }
    await tx.runAsync(
      "INSERT OR REPLACE INTO prefs (key, value) VALUES ('migrated_async_storage', ?)",
      String(now),
    );
  });
  // Only remove the old copies once they're safely in SQLite.
  await AsyncStorage.multiRemove(Object.values(LEGACY)).catch(() => {});
}
/* eslint-enable @typescript-eslint/no-explicit-any */

let opening: Promise<DB> | null = null;

/** The shared database, opened, set up and migrated on first use. */
export function db(): Promise<DB> {
  if (!opening) {
    opening = (async () => {
      const database = await SQLite.openDatabaseAsync("ytprem.db");
      await database.execAsync(SCHEMA);
      try {
        await migrateFromAsyncStorage(database);
      } catch {
        // Migration problems shouldn't block the app; it retries next launch.
      }
      return database;
    })().catch((error) => {
      opening = null;
      throw error;
    });
  }
  return opening;
}

/** Runs a write in the background; failures are ignored (best effort). */
// Writes are chained so they apply in the order they were made.
let queue: Promise<unknown> = Promise.resolve();
export function write(task: (database: DB) => Promise<unknown>) {
  queue = queue
    .then(() => db())
    .then(task)
    .catch(() => {});
}

/** Resolves once every write queued so far has finished. */
export const flushWrites = () => queue;

// Stores re-read their data when it changes underneath them (restore/import).
const listeners = new Set<() => void>();
export function onDataReplaced(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function notifyDataReplaced() {
  listeners.forEach((l) => l());
}
