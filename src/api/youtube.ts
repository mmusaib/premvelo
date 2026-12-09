// Keyless YouTube data via youtubei.js (YouTube's own InnerTube API).
// Playback still goes through the official embedded player; this module only
// fetches metadata, search results, feeds and channels.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Innertube, Log } from "youtubei.js";
import { parseDescriptionChapters, type Chapter } from "../utils/chapters";
import {
  ageInSeconds,
  bestImage,
  normalizeNodes,
  text,
  type FeedEntry,
  type ShortItem,
  type VideoItem,
} from "./normalize";

export type { Chapter, FeedEntry, ShortItem, VideoItem };

export type Page = { entries: FeedEntry[]; next?: () => Promise<Page> };

// YouTube ships new renderer types often; the parser warns loudly about them.
Log.setLevel(Log.Level.ERROR);

let session: Promise<Innertube> | null = null;

/** The shared youtubei.js session (created on first use). */
export function client(): Promise<Innertube> {
  if (!session) {
    session = Innertube.create({ retrieve_player: false, lang: "en" })
      .catch(() =>
        // Fall back to a locally generated visitor session.
        Innertube.create({
          retrieve_player: false,
          lang: "en",
          generate_session_locally: true,
        }),
      )
      .catch((error) => {
        session = null;
        throw error;
      });
  }
  return session;
}
const yt = client;

function pageFrom(res: any, pick: (r: any) => any): Page {
  return {
    entries: normalizeNodes(pick(res)),
    next: res?.has_continuation
      ? async () => pageFrom(await res.getContinuation(), pick)
      : undefined,
  };
}

export type SearchOptions = {
  /** Same as `type: "shorts"` (kept for older callers). */
  shorts?: boolean;
  type?: "video" | "shorts";
  /** Only live streams. */
  live?: boolean;
  upload_date?: "today" | "week" | "month" | "year";
  prioritize?: "relevance" | "popularity";
  duration?: "under_three_mins" | "three_to_twenty_mins" | "over_twenty_mins";
};

export async function search(query: string, options: SearchOptions = {}): Promise<Page> {
  const { shorts, type, live, ...filters } = options;
  const kind = shorts ? "shorts" : type;
  const res = await (await yt()).search(query, {
    ...filters,
    ...(kind ? { type: kind } : {}),
    ...(live ? { features: ["live" as const] } : {}),
  });
  return pageFrom(res, (r) => r.results);
}

export async function suggestions(query: string): Promise<string[]> {
  if (!query.trim()) return [];
  try {
    return (await (await yt()).getSearchSuggestions(query)).slice(0, 10);
  } catch {
    return [];
  }
}

export type VideoDetails = {
  id: string;
  title: string;
  views?: string;
  published?: string;
  date?: string;
  likes?: number;
  live?: boolean;
  channel?: string;
  channelId?: string;
  channelAvatar?: string;
  subscribers?: string;
  description?: string;
  /** Structured chapters when YouTube has them, else parsed from the description. */
  chapters: Chapter[];
  related: FeedEntry[];
  relatedNext?: () => Promise<Page>;
};

async function oEmbed(id: string): Promise<VideoDetails> {
  const res = await fetch(
    `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`,
  );
  if (!res.ok) throw new Error(`oEmbed ${res.status}`);
  const m = await res.json();
  return { id, title: m.title ?? "", channel: m.author_name, chapters: [], related: [] };
}

/** YouTube sends "N/A" for some missing values; treat it as missing. */
const known = (s?: string) => (s && s !== "N/A" ? s : undefined);

export async function videoDetails(id: string): Promise<VideoDetails> {
  let info: any;
  try {
    info = await (await yt()).getInfo(id);
  } catch {
    return oEmbed(id);
  }
  const b = info.basic_info ?? {};
  const p = info.primary_info;
  const owner = info.secondary_info?.owner;
  const relatedFeed = (r: any): Page => ({
    entries: normalizeNodes(r?.watch_next_feed ?? []),
    next: r?.wn_has_continuation
      ? async () => relatedFeed(await r.getWatchNextContinuation())
      : undefined,
  });
  const related = relatedFeed(info);
  const description = text(info.secondary_info?.description) ?? b.short_description;
  return {
    id,
    title: b.title ?? text(p?.title) ?? "",
    views:
      text(p?.view_count?.short_view_count) ??
      text(p?.view_count?.view_count) ??
      (typeof b.view_count === "number"
        ? `${formatCount(b.view_count)} views`
        : undefined),
    published: known(text(p?.relative_date)),
    date: known(text(p?.published)),
    likes: typeof b.like_count === "number" ? b.like_count : undefined,
    live: Boolean(b.is_live),
    channel: known(owner?.author?.name) ?? known(b.author),
    channelId: owner?.author?.id ?? b.channel_id,
    channelAvatar: bestImage(owner?.author?.thumbnails),
    subscribers: known(text(owner?.subscriber_count)),
    description,
    chapters: structuredChapters(info) ?? parseDescriptionChapters(description),
    related: related.entries,
    relatedNext: related.next,
  };
}

/** Chapters from the player's progress-bar markers (description or auto chapters). */
function structuredChapters(info: any): Chapter[] | undefined {
  try {
    const markers: any[] =
      info.player_overlays?.decorated_player_bar?.player_bar?.markers_map ?? [];
    const entry =
      markers.find((m) => m?.marker_key === "DESCRIPTION_CHAPTERS") ??
      markers.find((m) => Array.isArray(m?.value?.chapters) && m.value.chapters.length);
    const list: any[] = entry?.value?.chapters ?? [];
    const chapters = list
      .map((c) => ({
        title: text(c.title) ?? "",
        start: Math.max(0, Number(c.time_range_start_millis) || 0) / 1000,
        thumbnail: bestImage(c.thumbnail),
      }))
      .filter((c) => c.title)
      .sort((a, b) => a.start - b.start);
    return chapters.length >= 2 ? chapters : undefined;
  } catch {
    return undefined;
  }
}

export type ChannelInfo = {
  id: string;
  name: string;
  avatar?: string;
  banner?: string;
  subscribers?: string;
  handle?: string;
  description?: string;
  videos: Page;
};

function findTexts(node: any, depth = 0, out: string[] = []): string[] {
  if (!node || typeof node !== "object" || depth > 7) return out;
  if (Array.isArray(node)) {
    node.forEach((n) => findTexts(n, depth + 1, out));
    return out;
  }
  if (typeof node.text === "string" && !node.type) out.push(node.text);
  for (const key of Object.keys(node))
    if (key !== "renderer_context" && key !== "endpoint")
      findTexts(node[key], depth + 1, out);
  return out;
}

export async function channel(id: string): Promise<ChannelInfo> {
  const ch: any = await (await yt()).getChannel(id);
  const md = ch.metadata ?? {};
  const name: string = md.title ?? text(ch.header?.content?.title?.text) ?? "";
  const headerTexts = findTexts(ch.header);
  let videos: Page = { entries: [] };
  try {
    const res = await ch.getVideos();
    const pick = (r: any) => r.videos ?? r.contents ?? [];
    videos = pageFrom(res, pick);
  } catch {
    videos = { entries: normalizeNodes(ch.videos ?? []) };
  }
  const fill = (page: Page): Page => ({
    entries: page.entries.map((e) =>
      e.kind === "video"
        ? {
            kind: "video",
            video: {
              ...e.video,
              channel: e.video.channel ?? name,
              channelId: e.video.channelId ?? id,
            },
          }
        : e,
    ),
    next: page.next ? async () => fill(await page.next!()) : undefined,
  });
  return {
    id,
    name,
    avatar: bestImage(md.avatar) ?? bestImage(md.thumbnail),
    banner:
      bestImage(ch.header?.content?.banner?.image) ??
      bestImage(ch.header?.banner),
    subscribers: headerTexts.find((t) => /subscriber/i.test(t)),
    handle: headerTexts.find((t) => /^@/.test(t)),
    description: md.description,
    videos: fill(videos),
  };
}

/** Latest uploads from several channels, newest first. */
export async function subscriptionFeed(channelIds: string[]): Promise<VideoItem[]> {
  const ids = channelIds.slice(0, 30);
  const results: VideoItem[][] = [];
  let index = 0;
  const worker = async () => {
    while (index < ids.length) {
      const id = ids[index++];
      try {
        const c = await channel(id);
        results.push(
          c.videos.entries
            .flatMap((e) => (e.kind === "video" ? [e.video] : []))
            .slice(0, 10)
            .map((v) => ({ ...v, channelAvatar: v.channelAvatar ?? c.avatar })),
        );
      } catch {
        // Skip channels that fail to load.
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return results
    .flat()
    .sort((a, b) => ageInSeconds(a.published) - ageInSeconds(b.published))
    .slice(0, 100);
}

export function formatCount(n: number): string {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return String(n);
}
