// Converts youtubei.js parser nodes into small, stable shapes for the UI.
// YouTube changes its renderers often (Video -> LockupView, ReelItem ->
// ShortsLockupView, ...), so this walks nodes defensively by `type`.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type VideoItem = {
  id: string;
  title: string;
  thumbnail: string;
  duration?: string;
  live?: boolean;
  channel?: string;
  channelId?: string;
  channelAvatar?: string;
  views?: string;
  published?: string;
};

export type ShortItem = {
  id: string;
  title: string;
  thumbnail: string;
  views?: string;
};

export type FeedEntry =
  | { kind: "video"; video: VideoItem }
  | { kind: "shorts"; shorts: ShortItem[] };

type Img = { url?: string; width?: number };

export function text(value: any): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value.text === "string") return value.text.trim() || undefined;
  const s = typeof value.toString === "function" ? value.toString() : "";
  return s && s !== "[object Object]" ? s.trim() || undefined : undefined;
}

export function bestImage(images: Img[] | undefined | null): string | undefined {
  if (!Array.isArray(images) || !images.length) return undefined;
  const top = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  const url = top?.url;
  return url?.startsWith("//") ? `https:${url}` : url;
}

const VIEWS_ONLY = /^\d[\d.,]*\s*[KMB]?$/i;
const IS_VIEWS = /\b(views?|watching|waiting)\b/i;
const IS_AGO = /\b(ago|streamed|premiered?|scheduled)\b/i;

function withViews(value?: string) {
  if (!value) return undefined;
  return VIEWS_ONLY.test(value) ? `${value} views` : value;
}

const fallbackThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

function fromVideo(n: any): VideoItem | null {
  const id: string | undefined = n.video_id ?? n.id;
  if (!id || typeof id !== "string") return null;
  const views = text(n.short_view_count) ?? text(n.view_count);
  const live = Boolean(n.is_live) || /watching/i.test(views ?? "");
  return {
    id,
    title: text(n.title) ?? "",
    thumbnail: bestImage(n.thumbnails) ?? fallbackThumb(id),
    duration: live ? undefined : n.duration?.text || text(n.length_text),
    live,
    channel: n.author?.name && n.author.name !== "N/A" ? n.author.name : undefined,
    channelId: n.author?.id && n.author.id !== "N/A" ? n.author.id : undefined,
    channelAvatar: bestImage(n.author?.thumbnails),
    views: withViews(views),
    published: text(n.published),
  };
}

function fromLockup(n: any): VideoItem | null {
  if (n.content_type !== "VIDEO" || !n.content_id) return null;
  const id: string = n.content_id;
  const md = n.metadata;
  const parts: string[] = [];
  for (const row of md?.metadata?.metadata_rows ?? [])
    for (const part of row?.metadata_parts ?? []) {
      const t = text(part?.text);
      if (t) parts.push(t);
    }
  // The avatar's label is the most reliable channel name ("Go to channel X").
  const a11y: string | undefined = md?.image?.a11y_label;
  let channel: string | undefined =
    typeof a11y === "string" && /^Go to channel /i.test(a11y)
      ? a11y.replace(/^Go to channel /i, "").trim() || undefined
      : undefined;
  let views: string | undefined;
  let published: string | undefined;
  for (const p of parts) {
    if (!views && (IS_VIEWS.test(p) || VIEWS_ONLY.test(p))) views = p;
    else if (!published && (IS_AGO.test(p) || /\d+\s*(y|mo|w|d|h|min)\b/.test(p)))
      published = p;
    // Some results also list a description snippet here; skip long or
    // truncated lines so they aren't mistaken for the channel name.
    else if (!channel && p.length <= 60 && !/(\.\.\.|…)$/.test(p)) channel = p;
  }
  const live = /watching/i.test(views ?? "");
  const avatarNode = md?.image?.avatar ?? md?.image;
  return {
    id,
    title: text(md?.title) ?? "",
    thumbnail:
      bestImage(n.content_image?.image) ??
      bestImage(n.content_image?.primary_thumbnail?.image) ??
      fallbackThumb(id),
    duration: live ? undefined : n.duration?.text || undefined,
    live,
    channel,
    channelId:
      md?.image?.renderer_context?.command_context?.on_tap?.payload?.browseId,
    channelAvatar: bestImage(avatarNode?.image),
    views: withViews(views),
    published,
  };
}

function fromShort(n: any): ShortItem | null {
  if (n.type === "ReelItem") {
    if (!n.id) return null;
    return {
      id: n.id,
      title: text(n.title) ?? "",
      thumbnail: bestImage(n.thumbnails) ?? fallbackThumb(n.id),
      views: text(n.views),
    };
  }
  const id: string | undefined =
    n.on_tap_endpoint?.payload?.videoId ??
    (typeof n.entity_id === "string"
      ? n.entity_id.replace(/^shorts-shelf-item-/, "")
      : undefined);
  if (!id) return null;
  return {
    id,
    title:
      text(n.overlay_metadata?.primary_text) ??
      (typeof n.accessibility_text === "string"
        ? n.accessibility_text.split(",")[0]
        : ""),
    thumbnail:
      bestImage(n.thumbnail_view_model?.image) ??
      bestImage(n.thumbnail) ??
      fallbackThumb(id),
    views: text(n.overlay_metadata?.secondary_text),
  };
}

const VIDEO_TYPES = new Set(["Video", "CompactVideo", "GridVideo"]);
const SHORT_TYPES = new Set(["ShortsLockupView", "ReelItem"]);

function children(n: any): any[] {
  const out: any[] = [];
  for (const key of ["contents", "items", "content"]) {
    const v = n?.[key];
    if (Array.isArray(v)) out.push(...v);
    else if (v && typeof v === "object" && typeof v.type === "string") out.push(v);
  }
  return out;
}

function walk(nodes: any[], out: FeedEntry[], depth: number) {
  if (depth > 8) return;
  for (const n of nodes) {
    if (!n || typeof n !== "object") continue;
    const type: string = n.type ?? "";
    let video: VideoItem | null = null;
    if (VIDEO_TYPES.has(type)) video = fromVideo(n);
    else if (type === "LockupView") video = fromLockup(n);
    if (video) {
      out.push({ kind: "video", video });
      continue;
    }
    if (SHORT_TYPES.has(type)) {
      const short = fromShort(n);
      if (!short) continue;
      const last = out[out.length - 1];
      if (last?.kind === "shorts") last.shorts.push(short);
      else out.push({ kind: "shorts", shorts: [short] });
      continue;
    }
    const kids = children(n);
    if (kids.length) walk(kids, out, depth + 1);
  }
}

/** Flattens any youtubei.js node list into videos and grouped Shorts shelves. */
export function normalizeNodes(nodes: any): FeedEntry[] {
  const out: FeedEntry[] = [];
  walk(Array.isArray(nodes) ? nodes : nodes ? [nodes] : [], out, 0);
  return out;
}

/** Removes entries already seen (by video id), mutating `seen`. */
export function dedupe(entries: FeedEntry[], seen: Set<string>): FeedEntry[] {
  const out: FeedEntry[] = [];
  for (const e of entries) {
    if (e.kind === "video") {
      if (seen.has(e.video.id)) continue;
      seen.add(e.video.id);
      out.push(e);
    } else {
      const shorts = e.shorts.filter((s) => !seen.has(`s:${s.id}`));
      shorts.forEach((s) => seen.add(`s:${s.id}`));
      if (shorts.length) out.push({ kind: "shorts", shorts });
    }
  }
  return out;
}

const UNIT_SECONDS: [RegExp, number][] = [
  [/(\d+)\s*(years?|yrs?|y)\b/i, 31536000],
  [/(\d+)\s*(months?|mo)\b/i, 2592000],
  [/(\d+)\s*(weeks?|wks?|w)\b/i, 604800],
  [/(\d+)\s*(days?|d)\b/i, 86400],
  [/(\d+)\s*(hours?|hrs?|h)\b/i, 3600],
  [/(\d+)\s*(minutes?|mins?|m)\b/i, 60],
  [/(\d+)\s*(seconds?|secs?|s)\b/i, 1],
];

/** "3 days ago" / "2mo ago" -> approximate age in seconds (Infinity if unknown). */
export function ageInSeconds(published?: string): number {
  if (!published) return Infinity;
  for (const [re, mult] of UNIT_SECONDS) {
    const m = published.match(re);
    if (m) return Number(m[1]) * mult;
  }
  return Infinity;
}
