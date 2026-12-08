import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ShortItem, VideoItem } from "./api/normalize";

export type Tab = "home" | "shorts" | "subscriptions" | "you";

export type Route =
  | { name: "search"; query?: string }
  | { name: "channel"; id: string; title?: string; avatar?: string }
  | { name: "shorts"; items: ShortItem[]; index: number }
  | { name: "history" }
  | { name: "playlist"; id: string }
  | { name: "settings" };

/** A list being played in order (e.g. "Play all" on a playlist). */
export type Queue = { title: string; items: VideoItem[]; index: number };

/** The video in the player layer. It sits above every screen, full or mini. */
export type PlayerState = {
  id: string;
  start?: number;
  preview?: Partial<VideoItem>;
  queue?: Queue;
  /** Changes on every open, so reopening the same video restarts the page. */
  key: number;
};

type Nav = {
  tab: Tab;
  setTab: (tab: Tab) => void;
  stack: Route[];
  push: (route: Route) => void;
  pop: () => void;
  player: PlayerState | null;
  /** Mini player docked at the bottom instead of the full watch page. */
  minimized: boolean;
  openVideo: (id: string, preview?: Partial<VideoItem>, start?: number, queue?: Queue) => void;
  minimizePlayer: () => void;
  expandPlayer: () => void;
  closePlayer: () => void;
  openChannel: (id: string, title?: string, avatar?: string) => void;
  openShorts: (items: ShortItem[], index: number) => void;
  openSearch: (query?: string) => void;
};

const NavContext = createContext<Nav | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [minimized, setMinimized] = useState(false);

  // Going anywhere else docks the player, like YouTube's mini player.
  const push = useCallback((route: Route) => {
    setMinimized(true);
    setStack((s) => [...s, route]);
  }, []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const setTab = useCallback((t: Tab) => {
    setMinimized(true);
    setStack([]);
    setTabState(t);
  }, []);
  const openVideo = useCallback(
    (id: string, preview?: Partial<VideoItem>, start?: number, queue?: Queue) => {
      setPlayer({ id, preview, start, queue, key: Date.now() });
      setMinimized(false);
    },
    [],
  );
  const minimizePlayer = useCallback(() => setMinimized(true), []);
  const expandPlayer = useCallback(() => setMinimized(false), []);
  const closePlayer = useCallback(() => {
    setPlayer(null);
    setMinimized(false);
  }, []);

  const value = useMemo<Nav>(
    () => ({
      tab,
      setTab,
      stack,
      push,
      pop,
      player,
      minimized: !!player && minimized,
      openVideo,
      minimizePlayer,
      expandPlayer,
      closePlayer,
      openChannel: (id, title, avatar) => push({ name: "channel", id, title, avatar }),
      openShorts: (items, index) => push({ name: "shorts", items, index }),
      openSearch: (query) => push({ name: "search", query }),
    }),
    [tab, setTab, stack, push, pop, player, minimized, openVideo, minimizePlayer, expandPlayer, closePlayer],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error("useNav must be used inside NavigationProvider");
  return ctx;
}
