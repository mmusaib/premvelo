// Video chapters. YouTube builds chapters from timestamps in the description
// when the first one is 0:00, there are at least three, and they ascend.

export type Chapter = { title: string; start: number; thumbnail?: string };

const STAMP = /(?:^|[\s([])((?:\d{1,2}:)?\d{1,2}:\d{2})(?=$|[\s)\]:,.-])/;

function seconds(stamp: string): number {
  return stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

function cleanTitle(s: string): string {
  return s
    .replace(/^[\s\-–—:|•·*>)\]]+/, "")
    .replace(/[\s\-–—:|•·*<([]+$/, "")
    .trim();
}

/** Chapters from timestamp lines in a description, or [] if it has none. */
export function parseDescriptionChapters(description?: string): Chapter[] {
  if (!description) return [];
  const chapters: Chapter[] = [];
  for (const raw of description.split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(STAMP);
    if (!m || m.index === undefined) continue;
    const stampStart = line.indexOf(m[1], m.index);
    const before = line.slice(0, stampStart).replace(/[([]$/, "");
    const after = line.slice(stampStart + m[1].length).replace(/^[)\]]/, "");
    // The title is whatever text sits next to the timestamp.
    const title = cleanTitle(after) || cleanTitle(before);
    if (!title) continue;
    const start = seconds(m[1]);
    if (!chapters.length) {
      if (start !== 0) continue; // the list starts at 0:00
    } else if (start <= chapters[chapters.length - 1].start) {
      break; // timestamps must ascend; anything after is something else
    }
    chapters.push({ title, start });
  }
  return chapters.length >= 3 ? chapters : [];
}

/** Index of the chapter playing at `t` seconds, or -1. */
export function chapterAt(chapters: Chapter[], t: number): number {
  let index = -1;
  for (let i = 0; i < chapters.length; i++) {
    if (chapters[i].start <= t) index = i;
    else break;
  }
  return index;
}
