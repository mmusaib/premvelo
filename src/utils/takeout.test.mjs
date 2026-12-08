import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSubscriptionExport } from "./takeout.ts";

const A = "UCXuqSBlHAE6Xw-yeJA0Tunw";
const B = "UCBJycsmduvYEL83R_U4JriQ";

test("Google Takeout CSV with BOM and quoted names", () => {
  const csv =
    "\uFEFFChannel Id,Channel Url,Channel Title\r\n" +
    `${A},http://www.youtube.com/channel/${A},Linus Tech Tips\r\n` +
    `${B},http://www.youtube.com/channel/${B},"Marques ""MKBHD"" Brownlee, Tech"\r\n` +
    `${A},http://www.youtube.com/channel/${A},Duplicate\r\n`;
  assert.deepEqual(parseSubscriptionExport(csv), [
    { id: A, name: "Linus Tech Tips" },
    { id: B, name: 'Marques "MKBHD" Brownlee, Tech' },
  ]);
});

test("NewPipe JSON export", () => {
  const json = JSON.stringify({
    app_version: "0.27.0",
    subscriptions: [
      { service_id: 0, url: `https://www.youtube.com/channel/${A}`, name: "LTT" },
      { service_id: 0, url: "https://www.youtube.com/@handle", name: "No id" },
    ],
  });
  assert.deepEqual(parseSubscriptionExport(json), [{ id: A, name: "LTT" }]);
});

test("OPML feed list", () => {
  const xml = `<?xml version="1.0"?><opml version="1.1"><body><outline text="YouTube Subscriptions">
    <outline text="Tom &amp; Jerry" title="Tom &amp; Jerry" type="rss" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${A}" />
    <outline title="Second" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${B}"/>
  </outline></body></opml>`;
  assert.deepEqual(parseSubscriptionExport(xml), [
    { id: A, name: "Tom & Jerry" },
    { id: B, name: "Second" },
  ]);
});

test("fallback finds bare ids; junk gives nothing", () => {
  assert.deepEqual(parseSubscriptionExport(`see ${A} and ${A}`), [{ id: A, name: "Channel" }]);
  assert.deepEqual(parseSubscriptionExport(""), []);
  assert.deepEqual(parseSubscriptionExport("hello, world\n1,2"), []);
  assert.deepEqual(parseSubscriptionExport("{not json"), []);
});
