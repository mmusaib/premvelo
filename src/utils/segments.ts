// Pure helpers for SponsorBlock segments (kept import-free for unit tests).

export type Segment = { start: number; end: number; category: string };

/** The skippable segment playing at `t`, if any (ignores the last half second). */
export function segmentAt(segments: Segment[], t: number): Segment | undefined {
  for (const s of segments) {
    if (s.start > t) break; // sorted by start
    if (t >= s.start && t < s.end - 0.5) return s;
  }
  return undefined;
}
