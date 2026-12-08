// Watch history, subscriptions and recent searches. Loaded once from SQLite
// into React state; every change updates state immediately and writes just
// the affected row in the background.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { VideoItem } from "../api/normalize";
import { db, onDataReplaced, write, type DB } from "./db";
import { clearPositions, forgetPosition } from "./positions";

export type HistoryItem = VideoItem & { watchedAt: number };
export type Subscription = { id: string; name: string; avatar?: string };

const MAX_HISTORY = 5000;
const MAX_SEARCHES = 20;

type Library = {
  ready: boolean;
  history: HistoryItem[];
  addToHistory: (video: VideoItem) => void;
  removeFromHistory: (id: string) => void;
  clearHistory: () => void;
  subscriptions: Subscription[];
  isSubscribed: (id?: string) => boolean;
  toggleSubscription: (sub: Subscription) => void;
  /** Adds many subscriptions at once (import); returns how many were new. */
  importSubscriptions: (subs: Subscription[]) => number;
  /** Fills in missing channel pictures (e.g. after an import). */
  updateAvatars: (avatars: Record<string, string>) => void;
  searches: string[];
  addSearch: (query: string) => void;
  removeSearch: (query: string) => void;
};

const LibraryContext = createContext<Library | null>(null);

type HistoryRow = {
  id: string;
  title: string;
  thumbnail: string;
  duration: string | null;
  live: number;
  channel: string | null;
  channel_id: string | null;
  channel_avatar: string | null;
  views: string | null;
  published: string | null;
  watched_at: number;
};

const orUndef = <T,>(v: T | null) => (v === null ? undefined : v);

function fromRow(r: HistoryRow): HistoryItem {
  return {
    id: r.id,
    title: r.title,
    thumbnail: r.thumbnail,
    duration: orUndef(r.duration),
    live: !!r.live,
    channel: orUndef(r.channel),
    channelId: orUndef(r.channel_id),
    channelAvatar: orUndef(r.channel_avatar),
    views: orUndef(r.views),
    published: orUndef(r.published),
    watchedAt: r.watched_at,
  };
}

function saveHistoryItem(d: DB, h: HistoryItem) {
  return d.runAsync(
    `INSERT OR REPLACE INTO history
       (id, title, thumbnail, duration, live, channel, channel_id, channel_avatar, views, published, watched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    h.id, h.title ?? "", h.thumbnail ?? "", h.duration ?? null, h.live ? 1 : 0,
    h.channel ?? null, h.channelId ?? null, h.channelAvatar ?? null, h.views ?? null,
    h.published ?? null, h.watchedAt,
  );
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [subscriptions, setSubs] = useState<Subscription[]>([]);
  const [searches, setSearches] = useState<string[]>([]);
  const historyRef = useRef(history);
  historyRef.current = history;
  const subsRef = useRef(subscriptions);
  subsRef.current = subscriptions;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await db();
        const [h, s, q] = await Promise.all([
          d.getAllAsync<HistoryRow>(
            "SELECT * FROM history ORDER BY watched_at DESC LIMIT ?",
            MAX_HISTORY,
          ),
          d.getAllAsync<{ id: string; name: string; avatar: string | null }>(
            "SELECT id, name, avatar FROM subscriptions ORDER BY added_at DESC",
          ),
          d.getAllAsync<{ query: string }>(
            "SELECT query FROM searches ORDER BY searched_at DESC LIMIT ?",
            MAX_SEARCHES,
          ),
        ]);
        if (!alive) return;
        setHistory(h.map(fromRow));
        setSubs(s.map((r) => ({ id: r.id, name: r.name, avatar: orUndef(r.avatar) })));
        setSearches(q.map((r) => r.query));
      } catch {
        // Start empty if the database can't be read.
      } finally {
        if (alive) setReady(true);
      }
    };
    void load();
    const off = onDataReplaced(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, []);

  const addToHistory = useCallback((video: VideoItem) => {
    const prev = historyRef.current.find((v) => v.id === video.id);
    // Keep richer metadata from an earlier entry if this one is sparse.
    const merged = {
      ...(prev ?? video),
      ...strip(video),
      id: video.id,
      watchedAt: Date.now(),
    } as HistoryItem;
    const next = [merged, ...historyRef.current.filter((v) => v.id !== video.id)];
    const trimmed = next.length > MAX_HISTORY;
    historyRef.current = trimmed ? next.slice(0, MAX_HISTORY) : next;
    setHistory(historyRef.current);
    write(async (d) => {
      await saveHistoryItem(d, merged);
      if (trimmed)
        await d.runAsync(
          `DELETE FROM history WHERE id NOT IN
             (SELECT id FROM history ORDER BY watched_at DESC LIMIT ?)`,
          MAX_HISTORY,
        );
    });
  }, []);

  const removeFromHistory = useCallback((id: string) => {
    setHistory((list) => list.filter((v) => v.id !== id));
    forgetPosition(id);
    write((d) => d.runAsync("DELETE FROM history WHERE id = ?", id));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    clearPositions();
    write((d) => d.runAsync("DELETE FROM history"));
  }, []);

  const toggleSubscription = useCallback((sub: Subscription) => {
    const subscribed = subsRef.current.some((c) => c.id === sub.id);
    const next = subscribed
      ? subsRef.current.filter((c) => c.id !== sub.id)
      : [sub, ...subsRef.current];
    subsRef.current = next;
    setSubs(next);
    write((d) =>
      subscribed
        ? d.runAsync("DELETE FROM subscriptions WHERE id = ?", sub.id)
        : d.runAsync(
            "INSERT OR REPLACE INTO subscriptions (id, name, avatar, added_at) VALUES (?, ?, ?, ?)",
            sub.id, sub.name, sub.avatar ?? null, Date.now(),
          ),
    );
  }, []);

  const importSubscriptions = useCallback((subs: Subscription[]) => {
    const known = new Set(subsRef.current.map((c) => c.id));
    const fresh = subs.filter((c) => !known.has(c.id) && !!known.add(c.id));
    if (!fresh.length) return 0;
    const next = [...fresh, ...subsRef.current];
    subsRef.current = next;
    setSubs(next);
    const now = Date.now();
    write((d) =>
      d.withExclusiveTransactionAsync(async (tx) => {
        for (const [i, c] of fresh.entries())
          await tx.runAsync(
            "INSERT OR IGNORE INTO subscriptions (id, name, avatar, added_at) VALUES (?, ?, ?, ?)",
            c.id, c.name, c.avatar ?? null, now - i,
          );
      }),
    );
    return fresh.length;
  }, []);

  const updateAvatars = useCallback((avatars: Record<string, string>) => {
    const missing = subsRef.current.filter((c) => !c.avatar && avatars[c.id]);
    if (!missing.length) return;
    const next = subsRef.current.map((c) => (!c.avatar && avatars[c.id] ? { ...c, avatar: avatars[c.id] } : c));
    subsRef.current = next;
    setSubs(next);
    write(async (d) => {
      for (const c of missing)
        await d.runAsync("UPDATE subscriptions SET avatar = ? WHERE id = ?", avatars[c.id], c.id);
    });
  }, []);

  const addSearch = useCallback((query: string) => {
    setSearches((list) => [query, ...list.filter((x) => x !== query)].slice(0, MAX_SEARCHES));
    write(async (d) => {
      await d.runAsync(
        "INSERT OR REPLACE INTO searches (query, searched_at) VALUES (?, ?)",
        query, Date.now(),
      );
      await d.runAsync(
        `DELETE FROM searches WHERE query NOT IN
           (SELECT query FROM searches ORDER BY searched_at DESC LIMIT ?)`,
        MAX_SEARCHES,
      );
    });
  }, []);

  const removeSearch = useCallback((query: string) => {
    setSearches((list) => list.filter((x) => x !== query));
    write((d) => d.runAsync("DELETE FROM searches WHERE query = ?", query));
  }, []);

  const value = useMemo<Library>(
    () => ({
      ready,
      history,
      addToHistory,
      removeFromHistory,
      clearHistory,
      subscriptions,
      isSubscribed: (id) => !!id && subscriptions.some((c) => c.id === id),
      toggleSubscription,
      importSubscriptions,
      updateAvatars,
      searches,
      addSearch,
      removeSearch,
    }),
    [ready, history, addToHistory, removeFromHistory, clearHistory, subscriptions,
      toggleSubscription, importSubscriptions, updateAvatars, searches, addSearch, removeSearch],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

/** Drops undefined/empty fields so they don't overwrite known values. */
function strip(video: VideoItem): Partial<VideoItem> {
  return Object.fromEntries(
    Object.entries(video).filter(([, v]) => v !== undefined && v !== ""),
  ) as Partial<VideoItem>;
}

export function useLibrary(): Library {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
