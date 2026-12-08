// Runs the app's real schema (from db.ts) and key queries against SQLite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const source = readFileSync(new URL("./db.ts", import.meta.url), "utf8");
const SCHEMA = source.match(/const SCHEMA = `([\s\S]*?)`;/)[1].replace("PRAGMA journal_mode = WAL;", "");

function open() {
  const d = new DatabaseSync(":memory:");
  d.exec(SCHEMA);
  return d;
}

test("schema applies twice (upgrade-safe) and seeds system playlists", () => {
  const d = open();
  d.exec(SCHEMA);
  const ids = d.prepare("SELECT id FROM playlists ORDER BY id").all().map((r) => r.id);
  assert.deepEqual(ids, ["liked", "wl"]);
});

test("playlist summary counts items and picks the newest cover", () => {
  const d = open();
  const add = d.prepare(
    "INSERT OR REPLACE INTO playlist_items (playlist_id, video_id, title, thumbnail, added_at) VALUES (?, ?, ?, ?, ?)",
  );
  add.run("wl", "aaaaaaaaaaa", "A", "thumb-a", 1);
  add.run("wl", "bbbbbbbbbbb", "B", "thumb-b", 2);
  add.run("wl", "aaaaaaaaaaa", "A", "thumb-a", 3); // re-adding moves it to the top
  const row = d
    .prepare(
      `SELECT p.id,
         (SELECT COUNT(*) FROM playlist_items i WHERE i.playlist_id = p.id) AS count,
         (SELECT thumbnail FROM playlist_items i WHERE i.playlist_id = p.id ORDER BY added_at DESC LIMIT 1) AS cover
       FROM playlists p WHERE p.id = 'wl'`,
    )
    .get();
  assert.equal(row.count, 2);
  assert.equal(row.cover, "thumb-a");
});

test("history trim keeps only the newest rows", () => {
  const d = open();
  const ins = d.prepare("INSERT INTO history (id, watched_at) VALUES (?, ?)");
  for (let i = 0; i < 30; i++) ins.run(`v${i}`, i);
  d.prepare(
    "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY watched_at DESC LIMIT ?)",
  ).run(10);
  const rows = d.prepare("SELECT id FROM history ORDER BY watched_at DESC").all();
  assert.equal(rows.length, 10);
  assert.equal(rows[0].id, "v29");
  assert.equal(rows[9].id, "v20");
});

test("hidden entries are unique per kind", () => {
  const d = open();
  const ins = d.prepare("INSERT OR REPLACE INTO hidden (kind, id, label, hidden_at) VALUES (?, ?, ?, ?)");
  ins.run("video", "x", "X", 1);
  ins.run("video", "x", "X", 2);
  ins.run("channel", "x", "Chan", 3);
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM hidden").get().n, 2);
});

test("backup restore only uses known columns", () => {
  const d = open();
  const cols = d.prepare("PRAGMA table_info(subscriptions)").all().map((c) => c.name);
  const row = { id: "UCxxxxxxxxxxxxxxxxxxxxxx", name: "Chan", avatar: null, added_at: 5, bogus: "ignored" };
  const keys = Object.keys(row).filter((k) => cols.includes(k));
  d.prepare(`INSERT OR REPLACE INTO subscriptions (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`).run(
    ...keys.map((k) => row[k]),
  );
  assert.deepEqual(keys, ["id", "name", "avatar", "added_at"]);
  assert.equal(d.prepare("SELECT name FROM subscriptions").get().name, "Chan");
});
