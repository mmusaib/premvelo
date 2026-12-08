// Playlists: "Watch later" (id "wl"), "Liked videos" (id "liked") and the
// user's own. Which video is in which playlist is kept in memory for instant
// Save/Like buttons; the videos themselves are read from SQLite on demand.
import { useSyncExternalStore } from "react";
import type { VideoItem } from "../api/normalize";
import { db, onDataReplaced, write } from "./db";

export const WATCH_LATER = "wl";
export const LIKED = "liked";
export const isSystemPlaylist = (id: string) => id === WATCH_LATER || id === LIKED;

export type Playlist = { id: string; name: string; count: number; cover?: string; updatedAt: number };

let playlists: Playlist[] = [];
/** videoId -> playlist ids containing it. */
let membership = new Map<string, Set<string>>();
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

type SummaryRow = { id: string; name: string; updated_at: number; count: number; cover: string | null };

async function refreshSummary() {
  const d = await db();
  const rows = await d.getAllAsync<SummaryRow>(
    `SELECT p.id, p.name, p.updated_at,
       (SELECT COUNT(*) FROM playlist_items i WHERE i.playlist_id = p.id) AS count,
       (SELECT thumbnail FROM playlist_items i WHERE i.playlist_id = p.id ORDER BY added_at DESC LIMIT 1) AS cover
     FROM playlists p`,
  );
  const order = (p: SummaryRow) => (p.id === WATCH_LATER ? 0 : p.id === LIKED ? 1 : 2);
  playlists = rows
    .sort((a, b) => order(a) - order(b) || b.updated_at - a.updated_at)
    .map((r) => ({ id: r.id, name: r.name, count: r.count, cover: r.cover ?? undefined, updatedAt: r.updated_at }));
  emit();
}

async function load() {
  try {
    const d = await db();
    const pairs = await d.getAllAsync<{ playlist_id: string; video_id: string }>(
      "SELECT playlist_id, video_id FROM playlist_items",
    );
    const next = new Map<string, Set<string>>();
    for (const p of pairs) {
      let s = next.get(p.video_id);
      if (!s) next.set(p.video_id, (s = new Set()));
      s.add(p.playlist_id);
    }
    membership = next;
    await refreshSummary();
  } catch {
    // start empty
  }
}
void load();
onDataReplaced(() => void load());

export const inPlaylist = (playlistId: string, videoId: string) =>
  !!membership.get(videoId)?.has(playlistId);

/** In any playlist other than Liked (drives the "Saved" state). */
export function isSaved(videoId: string) {
  const s = membership.get(videoId);
  if (!s) return false;
  for (const id of s) if (id !== LIKED) return true;
  return false;
}

export function addToPlaylist(playlistId: string, v: VideoItem) {
  if (inPlaylist(playlistId, v.id)) return;
  let s = membership.get(v.id);
  if (!s) membership.set(v.id, (s = new Set()));
  s.add(playlistId);
  const now = Date.now();
  playlists = playlists.map((p) =>
    p.id === playlistId ? { ...p, count: p.count + 1, cover: v.thumbnail || p.cover, updatedAt: now } : p,
  );
  emit();
  write(async (d) => {
    await d.runAsync(
      `INSERT OR REPLACE INTO playlist_items
         (playlist_id, video_id, title, thumbnail, duration, live, channel, channel_id, channel_avatar, views, published, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      playlistId, v.id, v.title ?? "", v.thumbnail ?? "", v.duration ?? null, v.live ? 1 : 0,
      v.channel ?? null, v.channelId ?? null, v.channelAvatar ?? null, v.views ?? null,
      v.published ?? null, now,
    );
    await d.runAsync("UPDATE playlists SET updated_at = ? WHERE id = ?", now, playlistId);
  });
}

export function removeFromPlaylist(playlistId: string, videoId: string) {
  const s = membership.get(videoId);
  if (!s?.delete(playlistId)) return;
  if (!s.size) membership.delete(videoId);
  playlists = playlists.map((p) => (p.id === playlistId ? { ...p, count: Math.max(0, p.count - 1) } : p));
  emit();
  write(async (d) => {
    await d.runAsync("DELETE FROM playlist_items WHERE playlist_id = ? AND video_id = ?", playlistId, videoId);
    await refreshSummary(); // the cover may have changed
  });
}

export function togglePlaylist(playlistId: string, v: VideoItem): boolean {
  if (inPlaylist(playlistId, v.id)) {
    removeFromPlaylist(playlistId, v.id);
    return false;
  }
  addToPlaylist(playlistId, v);
  return true;
}

export function createPlaylist(name: string, first?: VideoItem): string {
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  playlists = [
    ...playlists.filter((p) => isSystemPlaylist(p.id)),
    { id, name, count: 0, updatedAt: now },
    ...playlists.filter((p) => !isSystemPlaylist(p.id)),
  ];
  emit();
  write((d) =>
    d.runAsync("INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)", id, name, now, now),
  );
  if (first) addToPlaylist(id, first);
  return id;
}

export function renamePlaylist(id: string, name: string) {
  if (isSystemPlaylist(id)) return;
  playlists = playlists.map((p) => (p.id === id ? { ...p, name } : p));
  emit();
  write((d) => d.runAsync("UPDATE playlists SET name = ? WHERE id = ?", name, id));
}

export function deletePlaylist(id: string) {
  if (isSystemPlaylist(id)) return;
  playlists = playlists.filter((p) => p.id !== id);
  for (const [vid, s] of membership) if (s.delete(id) && !s.size) membership.delete(vid);
  emit();
  write(async (d) => {
    await d.runAsync("DELETE FROM playlist_items WHERE playlist_id = ?", id);
    await d.runAsync("DELETE FROM playlists WHERE id = ?", id);
  });
}

type ItemRow = {
  video_id: string;
  title: string;
  thumbnail: string;
  duration: string | null;
  live: number;
  channel: string | null;
  channel_id: string | null;
  channel_avatar: string | null;
  views: string | null;
  published: string | null;
};

/** Videos in a playlist, most recently added first. */
export async function playlistItems(id: string): Promise<VideoItem[]> {
  const d = await db();
  const rows = await d.getAllAsync<ItemRow>(
    "SELECT * FROM playlist_items WHERE playlist_id = ? ORDER BY added_at DESC",
    id,
  );
  const u = <T,>(v: T | null) => (v === null ? undefined : v);
  return rows.map((r) => ({
    id: r.video_id,
    title: r.title,
    thumbnail: r.thumbnail,
    duration: u(r.duration),
    live: !!r.live,
    channel: u(r.channel),
    channelId: u(r.channel_id),
    channelAvatar: u(r.channel_avatar),
    views: u(r.views),
    published: u(r.published),
  }));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getVersion = () => version;

/** Re-renders when playlists or their contents change. */
export const usePlaylistsVersion = () => useSyncExternalStore(subscribe, getVersion, getVersion);

export function usePlaylists(): Playlist[] {
  usePlaylistsVersion();
  return playlists;
}
