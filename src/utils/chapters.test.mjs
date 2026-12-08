import assert from "node:assert/strict";
import { test } from "node:test";
import { chapterAt, parseDescriptionChapters } from "./chapters.ts";

test("parses common chapter layouts", () => {
  const desc = [
    "Thanks for watching!",
    "",
    "0:00 Intro",
    "1:15 - Setting up",
    "• 12:30 The build",
    "Results (1:02:03)",
    "1:10:00 Outro",
  ].join("\n");
  assert.deepEqual(parseDescriptionChapters(desc), [
    { title: "Intro", start: 0 },
    { title: "Setting up", start: 75 },
    { title: "The build", start: 750 },
    { title: "Results", start: 3723 },
    { title: "Outro", start: 4200 },
  ]);
});

test("title before the timestamp", () => {
  const desc = "Intro - 0:00\nPart one - 2:00\nPart two - 4:30";
  assert.deepEqual(
    parseDescriptionChapters(desc).map((c) => [c.title, c.start]),
    [["Intro", 0], ["Part one", 120], ["Part two", 270]],
  );
});

test("rejects lists that YouTube would not treat as chapters", () => {
  assert.deepEqual(parseDescriptionChapters(undefined), []);
  assert.deepEqual(parseDescriptionChapters("no stamps here"), []);
  // Must start at 0:00.
  assert.deepEqual(parseDescriptionChapters("0:30 A\n1:00 B\n2:00 C"), []);
  // Needs at least three.
  assert.deepEqual(parseDescriptionChapters("0:00 A\n1:00 B"), []);
  // Stops at the first timestamp that goes backwards.
  assert.equal(parseDescriptionChapters("0:00 A\n1:00 B\n2:00 C\n0:30 D").length, 3);
});

test("chapterAt finds the playing chapter", () => {
  const ch = [{ title: "a", start: 0 }, { title: "b", start: 60 }, { title: "c", start: 120 }];
  assert.equal(chapterAt(ch, 0), 0);
  assert.equal(chapterAt(ch, 59.9), 0);
  assert.equal(chapterAt(ch, 60), 1);
  assert.equal(chapterAt(ch, 500), 2);
  assert.equal(chapterAt([], 10), -1);
});
