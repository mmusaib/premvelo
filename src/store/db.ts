// Local SQLite database for everything the app remembers: history,
// subscriptions, recent searches, playback positions, seen Shorts and
// preferences. Changes are written row by row, so saving never rewrites a
// whole list.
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


let opening: Promise<DB> | null = null;

/** The shared database, opened and set up on first use. */
export function db(): Promise<DB> {
  if (!opening) {
    opening = (async () => {
      const database = await SQLite.openDatabaseAsync("premvelo.db");
      await database.execAsync(SCHEMA);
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
