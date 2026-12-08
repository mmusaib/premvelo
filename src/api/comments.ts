// Video comments via youtubei.js. Thread objects are kept only for the most
// recently opened video, so replies can be fetched without leaking memory.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { bestImage, text } from "./normalize";
import { client } from "./youtube";

export type Comment = {
  id: string;
  author: string;
  authorAvatar?: string;
  authorChannelId?: string;
  text: string;
  published?: string;
  likes?: string;
  replyCount: number;
  pinned?: boolean;
  byCreator?: boolean;
  hearted?: boolean;
};

export type CommentPage = {
  items: Comment[];
  /** e.g. "1.1K" (comments on the video). */
  total?: string;
  next?: () => Promise<CommentPage>;
};

let currentVideo: string | null = null;
const threads = new Map<string, any>();

function toComment(node: any): Comment | null {
  const c = node?.comment ?? node;
  if (!c || !c.comment_id) return null;
  const replies = Number(String(c.reply_count ?? "0").replace(/[^\d]/g, "")) || 0;
  const likes = text(c.like_count);
  return {
    id: String(c.comment_id),
    author: c.author?.name ?? "",
    authorAvatar: bestImage(c.author?.thumbnails),
    authorChannelId: c.author?.id && c.author.id !== "N/A" ? c.author.id : undefined,
    text: text(c.content) ?? "",
    published: text(c.published_time),
    likes: likes && likes !== "0" ? likes : undefined,
    replyCount: replies,
    pinned: !!c.is_pinned || undefined,
    byCreator: !!c.author_is_channel_owner || undefined,
    hearted: !!c.is_hearted || undefined,
  };
}

function page(res: any, videoId: string): CommentPage {
  const items: Comment[] = [];
  for (const thread of res?.contents ?? []) {
    const c = toComment(thread);
    if (!c) continue;
    items.push(c);
    if (thread.has_replies && videoId === currentVideo) threads.set(c.id, thread);
  }
  return {
    items,
    total: text(res?.header?.comments_count),
    next: res?.has_continuation
      ? async () => page(await res.getContinuation(), videoId)
      : undefined,
  };
}

export async function comments(
  videoId: string,
  sort: "top" | "newest" = "top",
): Promise<CommentPage> {
  if (videoId !== currentVideo) {
    threads.clear();
    currentVideo = videoId;
  }
  const yt = await client();
  let res: any;
  try {
    res = await yt.getComments(videoId, sort === "newest" ? "NEWEST_FIRST" : "TOP_COMMENTS");
  } catch (error) {
    // Comments turned off: the comments panel simply isn't there.
    if (/did not have any content|disabled|turned off/i.test(String((error as Error)?.message)))
      return { items: [] };
    throw error;
  }
  return page(res, videoId);
}

function replyPage(thread: any): CommentPage {
  return {
    items: (thread.replies ?? []).map(toComment).filter(Boolean) as Comment[],
    next: thread.has_continuation
      ? async () => replyPage(await thread.getContinuation())
      : undefined,
  };
}

/** Replies to a comment loaded by comments() for the current video. */
export async function replies(commentId: string): Promise<CommentPage> {
  const thread = threads.get(commentId);
  if (!thread) return { items: [] };
  return replyPage(await thread.getReplies());
}
