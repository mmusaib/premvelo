// Home feed builder. Logged-out YouTube has no personalised home feed, so the
// app assembles one: videos related to what you watched, new uploads from
// your subscriptions, searches built from your interests, and a little
// exploration. Every load picks different seeds, so refreshing gives a
// different feed instead of the same search results each time.
import type { FeedEntry, ShortItem, VideoItem } from "./normalize";
import { channel, search, videoDetails, type Page, type SearchOptions } from "./youtube";

export type Seeds = {
  /** Most recent first. */
  history: { id: string; title: string; channel?: string }[];
  subscriptions: { id: string }[];
};

// Several queries per topic; each load samples from these.
export const TOPIC_QUERIES: Record<string, string[]> = {
  explore: [
    "trending today", "viral videos", "documentary", "science explained", "travel vlog",
    "movie trailer", "tech news", "funny moments", "street food", "space news",
    "history explained", "satisfying video", "music video", "football highlights", "diy project",
  ],
  music: ["new music video", "live performance", "acoustic cover", "music festival set", "new album songs", "lofi mix"],
  gaming: ["gaming highlights", "new game trailer", "speedrun", "minecraft build", "game review", "esports highlights"],
  live: ["live now", "live stream", "live news", "live music", "live gameplay", "24/7 live"],
  news: ["news today", "world news", "breaking news", "tech news today", "business news", "science news"],
  podcasts: ["podcast full episode", "interview podcast", "comedy podcast", "tech podcast", "true crime podcast", "business podcast"],
  sports: ["sports highlights", "football highlights", "basketball highlights", "cricket highlights", "f1 highlights", "tennis highlights"],
  tech: ["tech review", "smartphone review", "unboxing", "pc build", "ai news", "gadget review"],
  comedy: ["stand up comedy", "comedy sketch", "funny moments", "prank video", "comedy podcast clips", "improv comedy"],
  cooking: ["cooking recipes", "easy dinner recipe", "street food", "baking recipe", "chef cooking", "quick meals"],
  learning: ["explained documentary", "how it works", "science explained", "history documentary", "learn something new", "math explained"],
};

const FRESHNESS: SearchOptions[] = [
  { upload_date: "week" },
  { upload_date: "month" },
  { upload_date: "month", prioritize: "popularity" },
  { upload_date: "today" },
  { upload_date: "year", prioritize: "popularity" },
  {},
];

const STOP = new Set(
  (
    "the a an and or of to in on for with from by at is are was be this that it its i you my your " +
    "our we how what why when who official video music lyrics lyric full hd 4k new vs part episode ep " +
    "live shorts short feat ft audio remix version trailer reaction review best top day days"
  ).split(" "),
);

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = <T>(list: T[], n: number) => shuffle(list).slice(0, n);
const anyOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Significant words from a title, for "more like this" searches. */
export function keywords(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/#[\p{L}\p{N}_]+/gu, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

const videosOf = (entries: FeedEntry[]) =>
  entries.flatMap((e) => (e.kind === "video" ? [e.video] : []));
const shortsOf = (entries: FeedEntry[]) =>
  entries.flatMap((e) => (e.kind === "shorts" ? e.shorts : []));

/** "1:02" -> 62 seconds (NaN if not a duration). */
function seconds(duration?: string): number {
  if (!duration || !/^\d+(:\d{2}){1,2}$/.test(duration)) return NaN;
  return duration.split(":").reduce((t, part) => t * 60 + Number(part), 0);
}

/**
 * Shorts from a Shorts-type search. YouTube often returns these as plain
 * short videos (especially with an upload-date filter), so videos up to
 * three minutes long count too.
 */
const shortsFromSearch = (entries: FeedEntry[]): ShortItem[] =>
  entries.flatMap((e) => {
    if (e.kind === "shorts") return e.shorts;
    const v = e.video;
    if (v.live || !(seconds(v.duration) <= 180)) return [];
    return [{ id: v.id, title: v.title, thumbnail: v.thumbnail, views: [v.views, v.published].filter(Boolean).join(" · ") || undefined }];
  });

/** Takes one item from each source in turn so the feed is mixed. */
function interleave<T>(sources: T[][]): T[] {
  const out: T[] = [];
  const max = Math.max(0, ...sources.map((s) => s.length));
  for (let i = 0; i < max; i++) for (const s of sources) if (s[i]) out.push(s[i]);
  return out;
}

function assemble(videos: VideoItem[], shorts: ShortItem[], exclude: Set<string>): FeedEntry[] {
  const seen = new Set<string>();
  const fresh = videos.filter((v) => {
    if (exclude.has(v.id) || seen.has(v.id)) return false;
    seen.add(v.id);
    return true;
  });
  const entries: FeedEntry[] = fresh.map((video) => ({ kind: "video", video }));
  if (shorts.length >= 3) {
    entries.splice(Math.min(3, entries.length), 0, { kind: "shorts", shorts: shorts.slice(0, 12) });
  }
  return entries;
}

const settle = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    return await p;
  } catch {
    return fallback;
  }
};

/** A topic chip's feed: a random sample of its queries with varied freshness. */
export async function topicFeed(topic: string, round = 0): Promise<Page> {
  const pool = TOPIC_QUERIES[topic] ?? TOPIC_QUERIES.explore;
  const queries = pick(pool, 2);
  const pages = await Promise.all(
    queries.map((q) => settle(search(q, anyOf(FRESHNESS)), { entries: [] } as Page)),
  );
  const videos = interleave(pages.map((p) => shuffle(videosOf(p.entries))));
  const shorts = round === 0 ? shortsOf(pages.flatMap((p) => p.entries)) : [];
  if (!videos.length && round === 0) throw new Error("No results");
  return {
    entries: assemble(videos, shorts, new Set()),
    next: round < 20 ? () => topicFeed(topic, round + 1) : undefined,
  };
}

/** Personalised mix; falls back to exploration for brand-new users. */
export async function forYouFeed(seeds: Seeds, round = 0): Promise<Page> {
  const watched = new Set(seeds.history.map((h) => h.id));
  const recent = seeds.history.slice(0, 30);
  if (!recent.length && !seeds.subscriptions.length) return topicFeed("explore", round);

  // 1. Related videos — what YouTube itself suggests next for things you watched.
  const relatedSeeds = pick(recent.slice(0, 15), 3);
  const related = relatedSeeds.map((h) =>
    settle(
      videoDetails(h.id).then((d) => pick(videosOf(d.related), 8)),
      [] as VideoItem[],
    ),
  );

  // 2. New uploads from a few subscribed channels.
  const subs = pick(seeds.subscriptions, round === 0 ? 3 : 2).map((c) =>
    settle(
      channel(c.id).then((ch) => pick(videosOf(ch.videos.entries).slice(0, 12), 4)),
      [] as VideoItem[],
    ),
  );

  // 3. "More like this": searches from keywords in titles you watched.
  const interestQueries = pick(recent, 2)
    .map((h) => pick(keywords(h.title), 3).join(" "))
    .filter(Boolean);
  const interests = interestQueries.map((q) =>
    settle(
      search(q, anyOf(FRESHNESS)).then((p) => p),
      { entries: [] } as Page,
    ),
  );

  // 4. A little exploration so the feed doesn't narrow too much.
  const explore = settle(
    search(anyOf(TOPIC_QUERIES.explore), { upload_date: "week" }),
    { entries: [] } as Page,
  );

  const [relatedLists, subLists, interestPages, explorePage] = await Promise.all([
    Promise.all(related),
    Promise.all(subs),
    Promise.all(interests),
    explore,
  ]);

  const sources = [
    ...relatedLists,
    ...subLists,
    ...interestPages.map((p) => pick(videosOf(p.entries), 8)),
    pick(videosOf(explorePage.entries), 5),
  ].filter((s) => s.length);

  const videos = interleave(sources);
  if (!videos.length) {
    if (round === 0) return topicFeed("explore", round);
    return { entries: [], next: () => forYouFeed(seeds, round + 1) };
  }
  const shorts = round === 0 ? shuffle(shortsOf(interestPages.flatMap((p) => p.entries))) : [];
  return {
    entries: assemble(videos, shorts, watched),
    next: round < 20 ? () => forYouFeed(seeds, round + 1) : undefined,
  };
}

// ---------------------------------------------------------------- Shorts

const SHORTS_QUERIES = [
  "funny", "satisfying", "life hacks", "cooking", "street food", "dance", "football skills",
  "basketball", "cats", "dogs", "magic trick", "science experiment", "art drawing", "diy",
  "travel", "nature", "gaming clips", "minecraft", "comedy skit", "prank", "fitness workout",
  "cars", "tech gadgets", "music cover", "asmr", "fails", "motivation", "animals", "baking",
  "skateboarding", "parkour", "fashion", "makeup tutorial", "movie clips", "f1", "cricket",
];

// Popularity sorting returns nothing for Shorts searches, so only upload date varies.
const SHORTS_FRESHNESS: SearchOptions[] = [
  {},
  {},
  { upload_date: "today" },
  { upload_date: "week" },
  { upload_date: "month" },
];

export type ShortsBatch = { items: ShortItem[]; next?: () => Promise<ShortsBatch> };

/**
 * An endless, varied Shorts feed: each batch mixes a few random topic
 * searches (plus one from your interests) with random freshness, shuffled,
 * skipping Shorts you've already seen.
 */
export async function shortsMix(
  seeds: Seeds,
  isSeen: (id: string) => boolean,
  round = 0,
  attempt = 0,
): Promise<ShortsBatch> {
  const queries = pick(SHORTS_QUERIES, 2);
  const interest = pick(seeds.history.slice(0, 30), 1)
    .map((h) => pick(keywords(h.title), 2).join(" "))
    .filter(Boolean);
  queries.push(...interest);

  const pages = await Promise.all(
    queries.map((q) =>
      settle(search(q, { shorts: true, ...anyOf(SHORTS_FRESHNESS) }), { entries: [] } as Page),
    ),
  );
  const all = interleave(pages.map((p) => shuffle(shortsFromSearch(p.entries))));
  const seen = new Set<string>();
  const unique = all.filter((s) => !seen.has(s.id) && !!seen.add(s.id));
  const fresh = unique.filter((s) => !isSeen(s.id));
  // If everything here was seen before, show it anyway rather than nothing.
  const items = fresh.length >= 4 ? fresh : unique;

  if (!items.length && round === 0) {
    // Searches occasionally fail together (network or YouTube hiccup):
    // retry once with different queries before showing an error.
    if (attempt === 0) return shortsMix(seeds, isSeen, round, 1);
    throw new Error("No Shorts found");
  }
  return {
    items,
    next: round < 50 ? () => shortsMix(seeds, isSeen, round + 1) : undefined,
  };
}
