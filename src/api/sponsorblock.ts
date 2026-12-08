// SponsorBlock (sponsor.ajay.app): community-submitted segments to skip.
// Uses the hash-prefix endpoint, so the server never learns which video is
// being watched (it only sees the first 4 hex digits of its SHA-256).
import { segmentAt, type Segment } from "../utils/segments";
import { sha256Hex } from "../utils/sha256";

export { segmentAt, type Segment };

export const SPONSOR_CATEGORIES = [
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "preview",
  "music_offtopic",
  "filler",
] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  sponsor: "Sponsor",
  selfpromo: "Self-promotion",
  interaction: "Subscribe reminder",
  intro: "Intro",
  outro: "End cards",
  preview: "Preview / recap",
  music_offtopic: "Non-music section",
  filler: "Filler",
};

const API = "https://sponsor.ajay.app/api/skipSegments";
const MAX_CACHE = 30;
const cache = new Map<string, Segment[]>();

type ApiVideo = {
  videoID?: string;
  segments?: { segment?: [number, number]; category?: string; actionType?: string }[];
};

export async function sponsorSegments(videoId: string, categories: string[]): Promise<Segment[]> {
  if (!categories.length) return [];
  const key = `${videoId}|${[...categories].sort().join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let result: Segment[] = [];
  try {
    const prefix = sha256Hex(videoId).slice(0, 4);
    const url = `${API}/${prefix}?categories=${encodeURIComponent(JSON.stringify(categories))}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const data = (await res.json()) as ApiVideo[];
      const video = Array.isArray(data) ? data.find((v) => v.videoID === videoId) : undefined;
      result = (video?.segments ?? [])
        .filter(
          (s) =>
            (s.actionType ?? "skip") === "skip" &&
            Array.isArray(s.segment) &&
            s.segment[1] > s.segment[0] &&
            categories.includes(s.category ?? ""),
        )
        .map((s) => ({ start: s.segment![0], end: s.segment![1], category: s.category! }))
        .sort((a, b) => a.start - b.start);
    } else if (res.status !== 404) {
      return []; // server trouble: don't cache, try again next time
    }
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
  cache.set(key, result);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return result;
}
