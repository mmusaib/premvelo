import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { sha256Hex } from "./sha256.ts";

const node = (s) => createHash("sha256").update(s, "utf8").digest("hex");

test("sha256 matches node:crypto", () => {
  const inputs = [
    "", "abc", "9Kz-qwby4Ew", "dQw4w9WgXcQ",
    "a".repeat(55), "a".repeat(56), "a".repeat(64), "b".repeat(1000),
    "héllo wörld", "日本語のテキスト", "emoji 🎬🍿 mix", "\u0000\uffff",
  ];
  for (const s of inputs) assert.equal(sha256Hex(s), node(s), JSON.stringify(s));
});
