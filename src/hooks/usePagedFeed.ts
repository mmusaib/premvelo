import { useCallback, useEffect, useRef, useState } from "react";
import { dedupe, type FeedEntry } from "../api/normalize";
import type { Page } from "../api/youtube";
import { readFeedCache, writeFeedCache } from "../store/feedCache";

type State = {
  entries: FeedEntry[];
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string;
  hasMore: boolean;
  /** Fresh results arrived while cached ones are shown; call applyPending(). */
  pending: boolean;
};

const initial: State = {
  entries: [],
  loading: true,
  refreshing: false,
  loadingMore: false,
  error: "",
  hasMore: false,
  pending: false,
};

const ERROR = "Couldn’t load videos. Check your connection and try again.";

/**
 * Loads a paginated feed. `key` identifies the feed; changing it reloads.
 * `load` may change identity freely; only `key` triggers a reload.
 *
 * With `cacheKey`, the last first page is shown instantly from storage while
 * fresh results load. Fresh results are then offered via `pending` (so the
 * list doesn't jump under the reader) and appended when scrolling reaches
 * the end of the cached part.
 */
export function usePagedFeed(key: string, load: () => Promise<Page>, cacheKey?: string) {
  const [state, setState] = useState<State>(initial);
  const next = useRef<Page["next"]>(undefined);
  const seen = useRef(new Set<string>());
  const request = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const cacheRef = useRef(cacheKey);
  cacheRef.current = cacheKey;
  /** Cache key whose entries are currently on screen (null when live). */
  const showingCache = useRef<string | null>(null);
  const pendingPage = useRef<Page | null>(null);

  const apply = useCallback((page: Page) => {
    seen.current = new Set();
    next.current = page.next;
    showingCache.current = null;
    pendingPage.current = null;
    setState({
      ...initial,
      loading: false,
      entries: dedupe(page.entries, seen.current),
      hasMore: !!page.next,
    });
  }, []);

  const run = useCallback(
    (mode: "initial" | "refresh") => {
      const id = ++request.current;
      const ck = cacheRef.current;
      pendingPage.current = null;
      const keepCache = mode === "initial" && !!ck && showingCache.current === ck;
      if (mode === "refresh") setState((s) => ({ ...s, refreshing: true, error: "", pending: false }));
      else if (!keepCache) {
        showingCache.current = null;
        setState({ ...initial });
        if (ck)
          void readFeedCache(ck).then((cached) => {
            // Only if fresh results haven't arrived yet.
            if (!cached || id !== request.current || showingCache.current !== null) return;
            setState((s) => {
              if (!s.loading) return s;
              showingCache.current = ck;
              seen.current = new Set();
              return { ...initial, loading: false, entries: dedupe(cached, seen.current) };
            });
          });
      }
      loadRef
        .current()
        .then((page) => {
          if (id !== request.current) return;
          if (ck) writeFeedCache(ck, page.entries);
          if (mode === "initial" && showingCache.current === ck && ck) {
            pendingPage.current = page;
            setState((s) => ({ ...s, pending: true, refreshing: false }));
          } else apply(page);
        })
        .catch(() => {
          if (id !== request.current) return;
          setState((s) =>
            showingCache.current
              ? { ...s, refreshing: false } // keep showing the cached feed
              : { ...s, loading: false, refreshing: false, error: ERROR },
          );
        });
    },
    [apply],
  );

  useEffect(() => {
    run("initial");
  }, [key, run]);

  /** Replaces cached entries with the fresh ones waiting in `pending`. */
  const applyPending = useCallback(() => {
    if (pendingPage.current) apply(pendingPage.current);
  }, [apply]);

  const loadMore = useCallback(() => {
    // End of the cached part: continue with the fresh results.
    const waiting = pendingPage.current;
    if (waiting) {
      pendingPage.current = null;
      showingCache.current = null;
      next.current = waiting.next;
      setState((s) => ({
        ...s,
        pending: false,
        entries: [...s.entries, ...dedupe(waiting.entries, seen.current)],
        hasMore: !!waiting.next,
      }));
      return;
    }
    const more = next.current;
    if (!more) return;
    next.current = undefined;
    const id = request.current;
    setState((s) => ({ ...s, loadingMore: true }));
    more()
      .then((page) => {
        if (id !== request.current) return;
        next.current = page.next;
        setState((s) => ({
          ...s,
          loadingMore: false,
          entries: [...s.entries, ...dedupe(page.entries, seen.current)],
          hasMore: !!page.next,
        }));
      })
      .catch(() => {
        if (id !== request.current) return;
        next.current = more; // allow retry on next scroll
        setState((s) => ({ ...s, loadingMore: false }));
      });
  }, []);

  // Drop pending pages and callbacks when the screen goes away.
  useEffect(
    () => () => {
      request.current++;
      pendingPage.current = null;
      next.current = undefined;
    },
    [],
  );

  return {
    ...state,
    refresh: useCallback(() => run("refresh"), [run]),
    retry: useCallback(() => run("initial"), [run]),
    loadMore,
    applyPending,
  };
}
