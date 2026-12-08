import assert from "node:assert/strict";
import { test } from "node:test";
import { parseYouTubeUrl, parsePlayerVideoLink } from "./youtubeUrl.ts";
// IDs contain exactly eleven characters.
const validId = "M7lc1UVf-VE";
test("player links switch videos without intercepting iframe initialization", () => {
  assert.equal(
    parsePlayerVideoLink(`https://www.youtube.com/watch?v=${validId}&t=12`)
      ?.start,
    12,
  );
  assert.equal(
    parsePlayerVideoLink(`https://youtu.be/${validId}`)?.id,
    validId,
  );
  assert.equal(
    parsePlayerVideoLink(`https://www.youtube.com/shorts/${validId}`)?.id,
    validId,
  );
  assert.equal(
    parsePlayerVideoLink(
      `https://www.youtube.com/embed/${validId}?enablejsapi=1`,
    ),
    null,
  );
  assert.equal(parsePlayerVideoLink("about:blank"), null);
  assert.equal(
    parsePlayerVideoLink(`https://youtube.com.evil.com/watch?v=${validId}`),
    null,
  );
});
test("supports watch, short, Shorts, live, and embed links", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${validId}&list=abc`,
    `youtu.be/${validId}?si=tracking`,
    `https://m.youtube.com/shorts/${validId}`,
    `https://youtube.com/live/${validId}`,
    `https://www.youtube-nocookie.com/embed/${validId}`,
    `  https://music.youtube.com/watch?v=${validId}  `,
  ]) {
    assert.equal(parseYouTubeUrl(url)?.id, validId, url);
    assert.equal(
      parseYouTubeUrl(url)?.url,
      `https://www.youtube.com/watch?v=${validId}`,
    );
  }
});
test("preserves timestamps and removes tracking parameters", () => {
  assert.equal(
    parseYouTubeUrl(`https://youtu.be/${validId}?t=1h2m3s&si=abc`)?.start,
    3723,
  );
  assert.equal(
    parseYouTubeUrl(`https://youtube.com/watch?v=${validId}&start=90`)?.start,
    90,
  );
  assert.equal(parseYouTubeUrl(`https://youtu.be/${validId}#t=30s`)?.start, 30);
  assert.equal(parseYouTubeUrl(`https://youtu.be/${validId}?t=-1`)?.start, 0);
});
test("rejects unrelated sites, credentials, invalid IDs, and non-video links", () => {
  for (const url of [
    "",
    validId,
    `https://youtube.com.evil.com/watch?v=${validId}`,
    `https://evil.com/?v=${validId}`,
    `https://youtube.com@evil.com/watch?v=${validId}`,
    `https://user@youtube.com/watch?v=${validId}`,
    "javascript:alert(1)",
    "https://youtube.com/playlist?list=abc",
    "https://youtube.com/@creator",
    "https://youtu.be/short",
    `https://youtu.be/${validId}/extra`,
    "https://youtube.com/watch?v=aaaaaaaaaaa%22",
    `some text https://youtu.be/${validId}`,
  ])
    assert.equal(parseYouTubeUrl(url), null, url);
});
