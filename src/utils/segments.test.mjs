import assert from "node:assert/strict";
import { test } from "node:test";
import { segmentAt } from "./segments.ts";

test("segmentAt returns the segment being played", () => {
  const segs = [
    { start: 10, end: 20, category: "sponsor" },
    { start: 30, end: 31, category: "interaction" },
  ];
  assert.equal(segmentAt(segs, 5), undefined);
  assert.equal(segmentAt(segs, 10)?.category, "sponsor");
  assert.equal(segmentAt(segs, 19.4)?.category, "sponsor");
  // The last half second isn't worth a seek.
  assert.equal(segmentAt(segs, 19.6), undefined);
  assert.equal(segmentAt(segs, 30.2)?.category, "interaction");
  assert.equal(segmentAt(segs, 40), undefined);
  assert.equal(segmentAt([], 1), undefined);
});
