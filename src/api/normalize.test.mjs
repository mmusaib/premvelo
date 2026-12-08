import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dedupe, normalizeNodes } from "./normalize.ts";

// Real youtubei.js parser output, trimmed (see __fixtures__).
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`./__fixtures__/${name}.json`, import.meta.url), "utf8"));
const ID = /^[\w-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;

function checkVideos(entries, { durations = true } = {}) {
  const videos = entries.filter((e) => e.kind === "video").map((e) => e.video);
  assert.ok(videos.length >= 3, "has videos");
  for (const v of videos) {
    assert.match(v.id, ID);
    assert.ok(v.title.length > 0, `title for ${v.id}`);
    assert.match(v.thumbnail, /^https:\/\//);
    assert.ok(v.channel, `channel for ${v.id}`);
    // Not a description snippet mistaken for the channel.
    assert.ok(v.channel.length <= 60 && !/(\.\.\.|…)$/.test(v.channel), v.channel);
    assert.match(v.channelId ?? "", CHANNEL_ID);
    assert.match(v.views ?? "", /view|watching/i);
    if (durations && !v.live) assert.match(v.duration ?? "", /^\d+(:\d\d)+$/);
  }
  return videos;
}

test("search results: videos and a grouped Shorts shelf", () => {
  const entries = normalizeNodes(fixture("search"));
  checkVideos(entries);
  const shelves = entries.filter((e) => e.kind === "shorts");
  assert.equal(shelves.length, 1);
  for (const s of shelves[0].shorts) {
    assert.match(s.id, ID);
    assert.ok(s.title);
  }
});

test("Shorts search: shelf items grouped together", () => {
  const entries = normalizeNodes(fixture("shorts-search"));
  const shelf = entries.find((e) => e.kind === "shorts");
  assert.ok(shelf && shelf.shorts.length >= 3);
  assert.equal(new Set(shelf.shorts.map((s) => s.id)).size, shelf.shorts.length);
});

test("watch-next (LockupView) related videos", () => {
  const videos = checkVideos(normalizeNodes(fixture("watch-next")));
  assert.ok(videos.every((v) => v.published));
});

test("dedupe drops repeats across pages", () => {
  const entries = normalizeNodes(fixture("watch-next"));
  const seen = new Set();
  const first = dedupe(entries, seen);
  assert.equal(first.length, entries.length);
  assert.equal(dedupe(entries, seen).length, 0);
});

test("ignores junk", () => {
  assert.deepEqual(normalizeNodes(null), []);
  assert.deepEqual(normalizeNodes([{ type: "Video" }, 3, null, { type: "LockupView", content_type: "PLAYLIST" }]), []);
});
