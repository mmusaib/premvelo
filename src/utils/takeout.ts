// Reads subscription exports: Google Takeout's subscriptions.csv, NewPipe's
// JSON export, OPML/XML feed lists, or (fallback) any text with channel ids.

export type ExportedChannel = { id: string; name: string };

const CHANNEL_ID = /^UC[\w-]{22}$/;
const ANY_ID = /UC[\w-]{22}/g;

function idFrom(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const m = value.match(/UC[\w-]{22}/);
  return m && CHANNEL_ID.test(m[0]) ? m[0] : undefined;
}

/** Splits CSV text into rows of fields (RFC 4180 quotes). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

const decodeXml = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

function fromJson(text: string): ExportedChannel[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { subscriptions?: unknown }).subscriptions)
      ? (data as { subscriptions: unknown[] }).subscriptions
      : null;
  if (!list) return null;
  const out: ExportedChannel[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const id =
      idFrom(typeof o.url === "string" ? o.url : undefined) ??
      idFrom(typeof o.id === "string" ? o.id : undefined) ??
      idFrom(typeof o.channelId === "string" ? o.channelId : undefined);
    if (id) out.push({ id, name: (typeof o.name === "string" && o.name.trim()) || (typeof o.title === "string" && o.title.trim()) || "Channel" });
  }
  return out;
}

function fromCsv(text: string): ExportedChannel[] | null {
  const rows = csvRows(text);
  if (!rows.length) return null;
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idCol = header.findIndex((h) => h.includes("channel id") || h === "id");
  if (idCol < 0) return null;
  const urlCol = header.findIndex((h) => h.includes("url"));
  const nameCol = header.findIndex((h) => h.includes("title") || h.includes("name"));
  const out: ExportedChannel[] = [];
  for (const r of rows.slice(1)) {
    const id = idFrom(r[idCol]) ?? (urlCol >= 0 ? idFrom(r[urlCol]) : undefined);
    if (id) out.push({ id, name: (nameCol >= 0 && r[nameCol]?.trim()) || "Channel" });
  }
  return out;
}

function fromXml(text: string): ExportedChannel[] | null {
  if (!/<outline\b/i.test(text)) return null;
  const out: ExportedChannel[] = [];
  for (const m of text.matchAll(/<outline\b[^>]*>/gi)) {
    const tag = m[0];
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1];
    const id = idFrom(attr("xmlUrl")) ?? idFrom(attr("htmlUrl"));
    if (!id) continue;
    const name = attr("title") ?? attr("text");
    out.push({ id, name: (name && decodeXml(name).trim()) || "Channel" });
  }
  return out;
}

export function parseSubscriptionExport(text: string): ExportedChannel[] {
  const body = text.replace(/^﻿/, "").trim();
  if (!body) return [];
  const parsed =
    (body.startsWith("{") || body.startsWith("[") ? fromJson(body) : null) ??
    fromXml(body) ??
    fromCsv(body) ??
    [...body.matchAll(ANY_ID)].map((m) => ({ id: m[0], name: "Channel" }));
  const seen = new Set<string>();
  return parsed.filter((c) => CHANNEL_ID.test(c.id) && !seen.has(c.id) && !!seen.add(c.id));
}
