// Backup and restore of everything the app stores, as one JSON file, plus
// importing subscriptions from Google Takeout / NewPipe exports.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { parseSubscriptionExport } from "../utils/takeout";
import { db, flushWrites, notifyDataReplaced } from "./db";

const TABLES = [
  "history",
  "subscriptions",
  "searches",
  "positions",
  "seen_shorts",
  "prefs",
  "playlists",
  "playlist_items",
  "hidden",
] as const;
const FORMAT = "yt-prem-backup";

type Backup = { format: typeof FORMAT; version: 1; exportedAt: number; tables: Record<string, Record<string, unknown>[]> };

/** Writes a backup file and opens the share sheet to save or send it. */
export async function exportBackup(): Promise<void> {
  await flushWrites();
  const d = await db();
  const tables: Backup["tables"] = {};
  for (const t of TABLES) tables[t] = await d.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  // Internal bookkeeping isn't user data.
  tables.prefs = tables.prefs.filter((r) => r.key !== "migrated_async_storage");
  const backup: Backup = { format: FORMAT, version: 1, exportedAt: Date.now(), tables };
  const date = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `yt-prem-backup-${date}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(backup));
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Save YT Prem backup",
    UTI: "public.json",
  });
}

async function pickText(mimeTypes: string[]): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes });
  if (picked.canceled || !picked.result) return null;
  return picked.result.text();
}

export type RestoreResult = { rows: number } | null;

/**
 * Lets the user pick a backup file and merges it into the current data
 * (existing rows with the same id are replaced). Returns null if cancelled.
 */
export async function importBackup(): Promise<RestoreResult> {
  const text = await pickText(["application/json", "text/plain", "*/*"]);
  if (text == null) return null;
  let backup: Backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a YT Prem backup.");
  }
  if (backup?.format !== FORMAT || typeof backup.tables !== "object")
    throw new Error("That file isn't a YT Prem backup.");

  await flushWrites();
  const d = await db();
  let rows = 0;
  await d.withExclusiveTransactionAsync(async (tx) => {
    for (const t of TABLES) {
      const list = backup.tables[t];
      if (!Array.isArray(list) || !list.length) continue;
      // Only accept columns that exist in this version of the table.
      const cols = (await tx.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
      for (const row of list) {
        if (!row || typeof row !== "object") continue;
        const keys = Object.keys(row).filter((k) => cols.includes(k));
        if (!keys.length) continue;
        const values = keys.map((k) => {
          const v = (row as Record<string, unknown>)[k];
          return typeof v === "string" || typeof v === "number" || v === null ? v : JSON.stringify(v);
        });
        await tx.runAsync(
          `INSERT OR REPLACE INTO ${t} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`,
          values as (string | number | null)[],
        );
        rows++;
      }
    }
  });
  notifyDataReplaced();
  return { rows };
}

/** Lets the user pick a subscriptions export; returns the channels found. */
export async function pickSubscriptionExport(): Promise<{ id: string; name: string }[] | null> {
  const text = await pickText(["text/csv", "text/comma-separated-values", "application/json", "text/xml", "application/xml", "text/plain", "*/*"]);
  if (text == null) return null;
  return parseSubscriptionExport(text);
}
