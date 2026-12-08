export type VideoLink = { id: string; url: string; start: number };
// Embed URLs are iframe loads, not requests to switch videos.
export function parsePlayerVideoLink(input: string): VideoLink | null {
  try {
    const url = new URL(input);
    if (url.pathname.startsWith("/embed/")) return null;
    return parseYouTubeUrl(input);
  } catch {
    return null;
  }
}
const hosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
function seconds(value: string | null): number {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Math.min(Number(value), 2147483647);
  const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return match
    ? Math.min(
        Number(match[1] || 0) * 3600 +
          Number(match[2] || 0) * 60 +
          Number(match[3] || 0),
        2147483647,
      )
    : 0;
}
export function parseYouTubeUrl(input: string): VideoLink | null {
  try {
    const text = input.trim();
    if (!text || /\s/.test(text)) return null;
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    const path = url.pathname.split("/").filter(Boolean);
    let id: string | null = null;
    if (url.hostname === "youtu.be" || url.hostname === "www.youtu.be") {
      if (path.length === 1) id = path[0];
    } else if (hosts.has(url.hostname)) {
      if (path.length === 1 && path[0] === "watch")
        id = url.searchParams.get("v");
      else if (
        path.length === 2 &&
        ["shorts", "embed", "live"].includes(path[0])
      )
        id = path[1];
    }
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
    const start = seconds(
      url.searchParams.get("t") ||
        url.searchParams.get("start") ||
        new URLSearchParams(url.hash.slice(1)).get("t"),
    );
    return {
      id,
      start,
      url: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`,
    };
  } catch {
    return null;
  }
}
