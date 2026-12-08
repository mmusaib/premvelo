/** Pulls #hashtags out of a title so they can be styled separately. */
export function splitHashtags(raw: string): { text: string; tags: string[] } {
  const tags: string[] = [];
  const text = raw
    .replace(/#([\p{L}\p{N}_]+)/gu, (_, tag: string) => {
      if (!tags.includes(tag)) tags.push(tag);
      return "";
    })
    .replace(/\s*\|\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { text, tags: tags.slice(0, 6) };
}
