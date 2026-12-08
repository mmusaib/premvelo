import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Ionicons } from "@expo/vector-icons";
import { comments, replies, type Comment, type CommentPage } from "../api/comments";
import { colors, radius } from "../theme";
import { Sheet } from "./Sheet";
import { Avatar, ChipBar, Spinner, StateView } from "./ui";

type Sort = "top" | "newest";
const SORTS = [
  { key: "top", label: "Top" },
  { key: "newest", label: "Newest" },
] as const;

/** Paged comment loading with cancellation when the video/sort changes. */
function useCommentPages(videoId: string, sort: Sort, enabled: boolean) {
  const [items, setItems] = useState<Comment[]>([]);
  const [total, setTotal] = useState<string>();
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "done">("idle");
  const [loadingMore, setLoadingMore] = useState(false);
  const next = useRef<CommentPage["next"]>(undefined);
  const request = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const id = ++request.current;
    setStatus("loading");
    setItems([]);
    next.current = undefined;
    comments(videoId, sort)
      .then((page) => {
        if (id !== request.current) return;
        setItems(page.items);
        setTotal(page.total);
        next.current = page.next;
        setStatus("done");
      })
      .catch(() => id === request.current && setStatus("error"));
    return () => {
      request.current++;
      next.current = undefined;
    };
  }, [videoId, sort, enabled]);

  const loadMore = useCallback(() => {
    const more = next.current;
    if (!more) return;
    next.current = undefined;
    const id = request.current;
    setLoadingMore(true);
    more()
      .then((page) => {
        if (id !== request.current) return;
        next.current = page.next;
        setItems((cur) => {
          const ids = new Set(cur.map((c) => c.id));
          return [...cur, ...page.items.filter((c) => !ids.has(c.id))];
        });
      })
      .catch(() => {
        next.current = more;
      })
      .finally(() => id === request.current && setLoadingMore(false));
  }, []);

  return { items, total, status, loadingMore, loadMore };
}

const CommentRow = memo(function CommentRow({ c, reply = false }: { c: Comment; reply?: boolean }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Comment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const toggleReplies = () => {
    setOpen((o) => !o);
    if (list || open) return;
    setFailed(false);
    replies(c.id)
      .then((p) => setList(p.items))
      .catch(() => setFailed(true));
  };

  return (
    <View style={[s.comment, reply && s.reply]}>
      <Avatar uri={c.authorAvatar} name={c.author} size={reply ? 24 : 32} />
      <View style={s.body}>
        {c.pinned && (
          <Text style={s.pinned}>
            <Ionicons name="pin" size={11} color={colors.muted} /> Pinned
          </Text>
        )}
        <Text style={s.author} numberOfLines={1}>
          <Text style={c.byCreator ? s.creator : undefined}>{c.author}</Text>
          {!!c.published && <Text style={s.meta}>{`  ·  ${c.published}`}</Text>}
        </Text>
        <Text style={s.text} numberOfLines={expanded ? undefined : 6} onPress={() => setExpanded((e) => !e)}>
          {c.text}
        </Text>
        <View style={s.actions}>
          <Ionicons name="thumbs-up-outline" size={14} color={colors.muted} />
          {!!c.likes && c.likes !== "0" && <Text style={s.meta}>{c.likes}</Text>}
          {c.hearted && <Ionicons name="heart" size={14} color={colors.accent} />}
        </View>
        {!reply && c.replyCount > 0 && (
          <Pressable accessibilityRole="button" onPress={toggleReplies} hitSlop={6} style={s.repliesToggle}>
            <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color="#3ea6ff" />
            <Text style={s.repliesText}>
              {c.replyCount} {c.replyCount === 1 ? "reply" : "replies"}
            </Text>
          </Pressable>
        )}
        {open &&
          (failed ? (
            <Text style={s.meta}>Couldn’t load replies.</Text>
          ) : !list ? (
            <Spinner />
          ) : (
            list.map((r) => <CommentRow key={r.id} c={r} reply />)
          ))}
      </View>
    </View>
  );
});

/** Comments sheet (top/newest, endless scroll, replies on demand). */
export function CommentsSheet({
  videoId,
  visible,
  onClose,
}: {
  videoId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const [sort, setSort] = useState<Sort>("top");
  const data = useCommentPages(videoId, sort, visible);
  return (
    <Sheet visible={visible} onClose={onClose} title={data.total ? `Comments  ${data.total}` : "Comments"} maxHeight="85%">
      <View style={s.sheetBody}>
        <ChipBar chips={SORTS} value={sort} onChange={setSort} />
        {data.status === "loading" ? (
          <Spinner />
        ) : data.status === "error" ? (
          <StateView icon="chatbubbles-outline" title="Couldn’t load comments" message="Check your connection and try again." />
        ) : !data.items.length ? (
          <StateView icon="chatbubbles-outline" title="No comments" message="Comments are turned off or there aren’t any yet." />
        ) : (
          <FlashList
            data={data.items}
            keyExtractor={(c) => c.id}
            renderItem={({ item }) => <CommentRow c={item} />}
            onEndReached={data.loadMore}
            onEndReachedThreshold={1}
            ListFooterComponent={data.loadingMore ? <Spinner /> : <View style={{ height: 16 }} />}
          />
        )}
      </View>
    </Sheet>
  );
}

/** "Comments" teaser card on the watch page; loads only the first page. */
export function CommentsTeaser({ videoId, onOpen, autoLoad }: { videoId: string; onOpen: () => void; autoLoad: boolean }) {
  const data = useCommentPages(videoId, "top", autoLoad);
  if (data.status === "done" && !data.items.length) return null;
  const first = data.items[0];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open comments" onPress={onOpen} style={s.teaser}>
      <Text style={s.teaserTitle}>
        Comments <Text style={s.meta}>{data.total ?? ""}</Text>
      </Text>
      {first ? (
        <View style={s.teaserRow}>
          <Avatar uri={first.authorAvatar} name={first.author} size={24} />
          <Text style={s.teaserText} numberOfLines={2}>
            {first.text}
          </Text>
        </View>
      ) : (
        <Text style={s.meta}>{data.status === "error" ? "Tap to try again" : autoLoad ? "Loading…" : "Tap to view comments"}</Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  sheetBody: { height: 560, maxHeight: "100%" },
  comment: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  reply: { paddingHorizontal: 0, paddingVertical: 8 },
  body: { flex: 1, gap: 4 },
  pinned: { color: colors.muted, fontSize: 11 },
  author: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  creator: {
    color: colors.text,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
  },
  meta: { color: colors.muted, fontSize: 12, fontWeight: "400" },
  text: { color: colors.text, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  repliesToggle: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, alignSelf: "flex-start" },
  repliesText: { color: "#3ea6ff", fontSize: 13, fontWeight: "700" },
  teaser: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, gap: 8 },
  teaserTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  teaserRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  teaserText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 18 },
});
