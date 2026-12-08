import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { VideoItem } from "../api/normalize";
import { sponsorSegments, type Segment } from "../api/sponsorblock";
import { formatCount, videoDetails, type VideoDetails } from "../api/youtube";
import { CommentsSheet, CommentsTeaser } from "../components/Comments";
import { FeedList } from "../components/FeedList";
import { shareVideo, useOverlays } from "../components/overlays";
import { WatchPlayer, type WatchPlayerHandle } from "../components/player/WatchPlayer";
import { Avatar, IconButton, Pill } from "../components/ui";
import { useFullscreen } from "../hooks/useFullscreen";
import { usePagedFeed } from "../hooks/usePagedFeed";
import { useNav, type Queue } from "../navigation";
import { useLibrary } from "../store/library";
import { LIKED, inPlaylist, isSaved, togglePlaylist, usePlaylistsVersion } from "../store/playlists";
import { resumePosition, savePosition } from "../store/positions";
import { usePrefs } from "../store/preferences";
import { colors, dot, formatTime, radius } from "../theme";
import type { Chapter } from "../utils/chapters";
import type { VideoLink } from "../utils/youtubeUrl";

export const MINI_HEIGHT = 64;
const MINI_PLAYER_WIDTH = Math.round((MINI_HEIGHT * 16) / 9);

const Info = memo(function Info({
  video,
  item,
  details,
  loading,
  onFullscreen,
  onSeek,
  onComments,
  notice,
  queue,
  onQueueNext,
}: {
  video: VideoLink;
  item: VideoItem;
  details: Partial<VideoDetails>;
  loading: boolean;
  onFullscreen: () => void;
  onSeek: (t: number) => void;
  onComments: () => void;
  notice?: string;
  queue?: Queue;
  onQueueNext?: () => void;
}) {
  const nav = useNav();
  const lib = useLibrary();
  const prefs = usePrefs();
  const { saveTo } = useOverlays();
  usePlaylistsVersion();
  const [expanded, setExpanded] = useState(false);
  const channelId = details.channelId;
  const subscribed = lib.isSubscribed(channelId);
  const liked = inPlaylist(LIKED, video.id);
  const saved = isSaved(video.id);
  const chapters = details.chapters ?? [];

  return (
    <View style={s.info}>
      {queue && (
        <View style={s.queue}>
          <Ionicons name="list" size={18} color={colors.text} />
          <Text style={s.queueText} numberOfLines={1}>
            {queue.title} · {queue.index + 1}/{queue.items.length}
          </Text>
          {queue.index + 1 < queue.items.length && onQueueNext && (
            <Pill icon="play-skip-forward" label="Next" onPress={onQueueNext} />
          )}
        </View>
      )}
      {details.title ? (
        <Pressable onPress={() => setExpanded((e) => !e)}>
          <Text style={s.title} numberOfLines={expanded ? undefined : 2}>
            {details.title}
          </Text>
          <Text style={s.meta}>
            {dot(details.views, details.published, video.start > 0 && `from ${formatTime(video.start)}`)}
            <Text style={s.more}>{expanded ? "  less" : "  ...more"}</Text>
          </Text>
        </Pressable>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={[s.skel, { width: "92%", height: 18 }]} />
          <View style={[s.skel, { width: "45%", height: 12 }]} />
        </View>
      )}

      <View style={s.channelRow}>
        <Pressable
          accessibilityRole="button"
          disabled={!channelId}
          onPress={() => channelId && nav.openChannel(channelId, details.channel, details.channelAvatar)}
          style={s.channelTap}
        >
          <Avatar uri={details.channelAvatar} name={details.channel} size={38} />
          <View style={{ flex: 1 }}>
            <Text style={s.channelName} numberOfLines={1}>
              {details.channel ?? (loading ? " " : "YouTube")}
            </Text>
            {!!details.subscribers && (
              <Text style={s.subs} numberOfLines={1}>
                {details.subscribers}
              </Text>
            )}
          </View>
        </Pressable>
        {!!channelId && (
          <Pill
            label={subscribed ? "Subscribed" : "Subscribe"}
            icon={subscribed ? "notifications-outline" : undefined}
            variant={subscribed ? "default" : "inverse"}
            onPress={() =>
              lib.toggleSubscription({
                id: channelId,
                name: details.channel ?? "Channel",
                avatar: details.channelAvatar,
              })
            }
          />
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.actions}
        style={s.actionsScroll}
      >
        <Pill
          icon={liked ? "thumbs-up" : "thumbs-up-outline"}
          label={details.likes != null ? formatCount(details.likes + (liked ? 1 : 0)) : liked ? "Liked" : "Like"}
          onPress={() => togglePlaylist(LIKED, item)}
        />
        <Pill icon={saved ? "bookmark" : "bookmark-outline"} label={saved ? "Saved" : "Save"} onPress={() => saveTo(item)} />
        <Pill icon="share-social-outline" label="Share" onPress={() => shareVideo(video.id, details.title)} />
        <Pill icon="expand" label="Full screen" onPress={onFullscreen} />
        <Pill
          icon="logo-youtube"
          label="Open in YouTube"
          onPress={() => void Linking.openURL(video.url).catch(() => {})}
        />
      </ScrollView>

      {!!notice && (
        <View style={s.notice} accessibilityRole="alert">
          <Ionicons name="phone-landscape-outline" size={16} color={colors.muted} />
          <Text style={s.noticeText}>{notice}</Text>
        </View>
      )}

      {!!details.description && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Collapse description" : "Expand description"}
          onPress={() => setExpanded((e) => !e)}
          style={s.description}
        >
          {expanded && (
            <View style={s.stats}>
              {details.likes != null && <Stat value={formatCount(details.likes)} label="Likes" />}
              {!!details.views && <Stat value={details.views.replace(/ views?$/, "")} label="Views" />}
              {!!details.date && <Stat value={details.date.replace(/^(Premiered|Streamed live on|Published on) /, "")} label={details.date.split(" ")[0] === "Premiered" ? "Premiered" : "Published"} />}
            </View>
          )}
          <Text style={s.descriptionText} numberOfLines={expanded ? undefined : 3} selectable={expanded}>
            {details.description}
          </Text>
          <Text style={s.more}>{expanded ? "Show less" : "...more"}</Text>
        </Pressable>
      )}

      {chapters.length > 0 && <Chapters chapters={chapters} onSeek={onSeek} />}

      {!loading && (
        <CommentsTeaser videoId={video.id} onOpen={onComments} autoLoad={!prefs.dataSaver} />
      )}
      <Text style={s.upNext}>Up next</Text>
    </View>
  );
});

function Chapters({ chapters, onSeek }: { chapters: Chapter[]; onSeek: (t: number) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.sectionTitle}>Chapters</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chapters} style={s.actionsScroll}>
        {chapters.map((c) => (
          <Pressable
            key={c.start}
            accessibilityRole="button"
            accessibilityLabel={`Chapter ${c.title} at ${formatTime(Math.floor(c.start))}`}
            onPress={() => onSeek(c.start)}
            style={({ pressed }) => [s.chapter, pressed && { opacity: 0.7 }]}
          >
            <Text style={s.chapterTitle} numberOfLines={2}>
              {c.title}
            </Text>
            <Text style={s.chapterTime}>{formatTime(Math.floor(c.start))}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

/**
 * The watch page. Lives in the player layer above all screens: full page, or
 * docked as a mini player (`minimized`). The player element keeps the same
 * position in the tree in every layout, so switching never restarts playback.
 */
export function WatchScreen({
  id,
  start = 0,
  preview,
  queue,
  minimized,
  suspended,
}: {
  id: string;
  start?: number;
  preview?: Partial<VideoItem>;
  queue?: Queue;
  minimized: boolean;
  /** Hidden and paused (e.g. while Shorts are on screen). */
  suspended: boolean;
}) {
  const nav = useNav();
  const lib = useLibrary();
  const prefs = usePrefs();
  const player = useRef<WatchPlayerHandle>(null);
  const [playing, setPlaying] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  // A timestamp in the link wins; otherwise resume where the user left off.
  const [startAt, setStartAt] = useState<number | null>(start > 0 ? start : null);
  useEffect(() => {
    if (start > 0) return;
    let cancelled = false;
    void resumePosition(id).then((t) => !cancelled && setStartAt(t));
    return () => {
      cancelled = true;
    };
  }, [id, start]);
  const video: VideoLink = useMemo(
    () => ({
      id,
      start: startAt ?? 0,
      url: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`,
    }),
    [id, start, startAt],
  );
  const [details, setDetails] = useState<VideoDetails | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [body, setBody] = useState({ width: 0, height: 0 });
  const { fullscreen, enter, exit, orientationError } = useFullscreen(!minimized);

  const feed = usePagedFeed(`related:${id}`, async () => {
    const d = await videoDetails(id);
    setDetails(d);
    return { entries: d.related, next: d.relatedNext };
  });

  // SponsorBlock segments (skipped automatically by the player).
  const categories = prefs.sponsorBlock ? prefs.sponsorCategories.join(",") : "";
  useEffect(() => {
    setSegments([]);
    if (!categories) return;
    let cancelled = false;
    void sponsorSegments(id, categories.split(",")).then((list) => !cancelled && setSegments(list));
    return () => {
      cancelled = true;
    };
  }, [id, categories]);

  // Record in history as soon as possible, then enrich with full details.
  useEffect(() => {
    lib.addToHistory({
      id,
      title: preview?.title ?? "",
      thumbnail: preview?.thumbnail ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      ...preview,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (!details || details.id !== id) return;
    lib.addToHistory({
      id,
      title: details.title,
      thumbnail: preview?.thumbnail ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      channel: details.channel,
      channelId: details.channelId,
      channelAvatar: details.channelAvatar,
      views: details.views,
      published: details.published,
      duration: preview?.duration,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details]);

  // Back: leave full screen, then dock to the mini player. When docked, let
  // the app handle it (pop a screen / switch tab).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (minimized) return false;
      if (fullscreen) exit();
      else nav.minimizePlayer();
      return true;
    });
    return () => sub.remove();
  }, [fullscreen, exit, nav, minimized]);

  useEffect(() => {
    if (suspended) player.current?.pause();
  }, [suspended]);

  const merged: Partial<VideoDetails> = useMemo(
    () => ({
      title: preview?.title,
      channel: preview?.channel,
      channelId: preview?.channelId,
      channelAvatar: preview?.channelAvatar,
      views: preview?.views,
      published: preview?.published,
      ...(details?.id === id ? stripEmpty(details) : {}),
    }),
    [preview, details, id],
  );
  const item: VideoItem = useMemo(
    () => ({
      id,
      title: merged.title ?? "",
      thumbnail: preview?.thumbnail ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: preview?.duration,
      channel: merged.channel,
      channelId: merged.channelId,
      channelAvatar: merged.channelAvatar,
      views: merged.views,
      published: merged.published,
    }),
    [id, merged, preview],
  );

  // Side-by-side layout when there is room (phone landscape, tablets).
  const wide = !minimized && !fullscreen && body.width >= 720 && body.width > body.height;
  const panelWidth = Math.round(Math.min(420, Math.max(320, body.width * 0.36)));
  let playerWidth = body.width;
  let playerHeight = body.height;
  if (minimized) {
    playerWidth = MINI_PLAYER_WIDTH;
    playerHeight = MINI_HEIGHT;
  } else if (!fullscreen) {
    if (wide) playerWidth = body.width - panelWidth;
    playerHeight = Math.max(
      200,
      Math.round(Math.min((playerWidth * 9) / 16, wide ? body.height : body.height * 0.45)),
    );
  }

  const queueNext = queue && queue.index + 1 < queue.items.length ? queue.items[queue.index + 1] : undefined;
  const next = queueNext ?? feed.entries.find((e) => e.kind === "video")?.video;
  const playNext = useCallback(
    (v: VideoItem) => {
      if (queueNext && v.id === queueNext.id && queue)
        nav.openVideo(v.id, v, undefined, { ...queue, index: queue.index + 1 });
      else nav.openVideo(v.id, v);
    },
    [nav, queue, queueNext],
  );
  const selectVideo = useCallback((link: VideoLink) => nav.openVideo(link.id, undefined, link.start), [nav]);
  const lastSaved = useRef(0);
  const onProgress = useCallback(
    (time: number, duration: number) => {
      // Save roughly every 5 seconds of playback.
      if (Math.abs(time - lastSaved.current) < 5) return;
      lastSaved.current = time;
      savePosition(id, time, duration);
    },
    [id],
  );
  const seek = useCallback((t: number) => player.current?.seek(t), []);
  const openComments = useCallback(() => setCommentsOpen(true), []);
  const onQueueNext = useCallback(() => queueNext && playNext(queueNext), [queueNext, playNext]);

  const header = useMemo(
    () => (
      <Info
        video={video}
        item={item}
        details={merged}
        loading={!details}
        onFullscreen={enter}
        onSeek={seek}
        onComments={openComments}
        notice={orientationError}
        queue={queue}
        onQueueNext={onQueueNext}
      />
    ),
    [video, item, merged, details, enter, seek, openComments, orientationError, queue, onQueueNext],
  );

  return (
    <SafeAreaView
      style={[s.root, (fullscreen || minimized) && s.black, minimized && s.mini]}
      edges={fullscreen || minimized ? [] : ["top", "left", "right"]}
    >
      {!minimized && <StatusBar barStyle="light-content" hidden={fullscreen} />}
      <View
        style={[s.flex, (wide || minimized) && s.row]}
        onLayout={(e) => {
          if (minimized) return;
          const { width, height } = e.nativeEvent.layout;
          setBody({ width, height });
        }}
      >
        <View style={[s.black, (fullscreen || wide) && s.stage]}>
          {body.width > 0 && (
            <View style={{ width: playerWidth, height: playerHeight }}>
              {startAt !== null && (
                <WatchPlayer
                  key={id}
                  ref={player}
                  video={video}
                  title={merged.title}
                  fullscreen={fullscreen}
                  compact={minimized}
                  onExpand={nav.expandPlayer}
                  onPlayingChange={setPlaying}
                  resumedFrom={start > 0 ? 0 : startAt}
                  next={next}
                  chapters={details?.chapters}
                  segments={segments}
                  onToggleFullscreen={fullscreen ? exit : enter}
                  onClose={minimized ? undefined : nav.minimizePlayer}
                  onSelectVideo={selectVideo}
                  onNext={playNext}
                  onProgress={onProgress}
                />
              )}
            </View>
          )}
        </View>
        {minimized ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expand player"
            onPress={nav.expandPlayer}
            style={s.miniInfo}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.miniTitle} numberOfLines={1}>
                {merged.title ?? " "}
              </Text>
              <Text style={s.miniChannel} numberOfLines={1}>
                {merged.channel ?? ""}
              </Text>
            </View>
            <IconButton
              icon={playing ? "pause" : "play"}
              label={playing ? "Pause" : "Play"}
              onPress={() => player.current?.toggle()}
            />
            <IconButton icon="close" label="Close player" onPress={nav.closePlayer} />
          </Pressable>
        ) : (
          !fullscreen && (
            <View style={wide ? [s.panel, { width: panelWidth }] : s.flex}>
              <FeedList feed={feed} variant={wide ? "row" : "feed"} header={header} empty={<View />} />
            </View>
          )
        )}
      </View>
      <CommentsSheet videoId={id} visible={commentsOpen && !minimized} onClose={() => setCommentsOpen(false)} />
    </SafeAreaView>
  );
}

function stripEmpty<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== ""),
  ) as Partial<T>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  mini: { backgroundColor: colors.surface },
  flex: { flex: 1 },
  row: { flexDirection: "row" },
  black: { backgroundColor: "#000" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
  panel: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  info: { paddingHorizontal: 12, paddingTop: 12, gap: 14 },
  queue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  queueText: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "600" },
  title: { color: colors.text, fontSize: 18, fontWeight: "700", lineHeight: 24 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 6 },
  more: { color: colors.text, fontWeight: "600", fontSize: 12 },
  skel: { backgroundColor: colors.surface, borderRadius: 4 },
  channelRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  channelTap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  channelName: { color: colors.text, fontSize: 15, fontWeight: "600" },
  subs: { color: colors.muted, fontSize: 12, marginTop: 1 },
  actionsScroll: { marginHorizontal: -12 },
  actions: { gap: 8, paddingHorizontal: 12 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  noticeText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 18 },
  description: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, gap: 6 },
  descriptionText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  stats: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 8, marginBottom: 4 },
  stat: { alignItems: "center", gap: 2 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: "700" },
  statLabel: { color: colors.muted, fontSize: 12 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  chapters: { gap: 8, paddingHorizontal: 12 },
  chapter: { width: 150, padding: 10, gap: 6, borderRadius: radius.md, backgroundColor: colors.surface },
  chapterTitle: { color: colors.text, fontSize: 13, fontWeight: "600", lineHeight: 17 },
  chapterTime: { color: "#3ea6ff", fontSize: 12, fontWeight: "700" },
  upNext: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 4, marginBottom: 8 },
  miniInfo: { flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 12, gap: 2 },
  miniTitle: { color: colors.text, fontSize: 13, fontWeight: "600" },
  miniChannel: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
