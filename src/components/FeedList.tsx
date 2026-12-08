import { useCallback, useEffect, useMemo, useRef, type ReactElement } from "react";
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Ionicons } from "@expo/vector-icons";
import type { FeedEntry, ShortItem, VideoItem } from "../api/normalize";
import { useNav } from "../navigation";
import { isHiddenChannel, isHiddenVideo, useHiddenVersion } from "../store/hidden";
import { colors, radius } from "../theme";
import { useOverlays } from "./overlays";
import { ShortsShelf } from "./ShortsShelf";
import { VideoCard, VideoCardSkeleton } from "./VideoCard";
import { Spinner, StateView } from "./ui";

type Row =
  | { key: string; kind: "videos"; videos: VideoItem[] }
  | { key: string; kind: "shorts"; shorts: ShortItem[] };

/** Groups consecutive videos into rows of `columns` (grid on tablets). */
function toRows(entries: FeedEntry[], columns: number, hideChannels: boolean): Row[] {
  const rows: Row[] = [];
  let pending: VideoItem[] = [];
  const flush = () => {
    if (pending.length)
      rows.push({ key: `v:${pending[0].id}`, kind: "videos", videos: pending });
    pending = [];
  };
  for (const e of entries) {
    if (e.kind === "shorts") {
      const shorts = e.shorts.filter((x) => !isHiddenVideo(x.id));
      if (!shorts.length) continue;
      flush();
      rows.push({ key: `s:${shorts[0].id}:${rows.length}`, kind: "shorts", shorts });
    } else {
      const v = e.video;
      if (isHiddenVideo(v.id) || (hideChannels && isHiddenChannel(v.channelId))) continue;
      pending.push(v);
      if (pending.length === columns) flush();
    }
  }
  flush();
  return rows;
}

export type FeedState = {
  entries: FeedEntry[];
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string;
  refresh: () => void;
  retry: () => void;
  loadMore: () => void;
  pending?: boolean;
  applyPending?: () => void;
};

const AUTO_APPLY_OFFSET = 300;

/** Home/search/channel style feed of video cards with inline Shorts shelves. */
export function FeedList({
  feed,
  header,
  empty,
  variant = "feed",
  showHiddenChannels = false,
}: {
  feed: FeedState;
  header?: ReactElement;
  empty?: ReactElement;
  variant?: "feed" | "row";
  /** On a channel's own page, "Don't recommend channel" doesn't apply. */
  showHiddenChannels?: boolean;
}) {
  const { width } = useWindowDimensions();
  const nav = useNav();
  const { videoMenu } = useOverlays();
  const hiddenVersion = useHiddenVersion();
  const columns = variant === "row" ? 1 : width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const rows = useMemo(
    () => toRows(feed.entries, columns, !showHiddenChannels),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [feed.entries, columns, hiddenVersion, showHiddenChannels],
  );
  const list = useRef<FlashListRef<Row>>(null);
  const offset = useRef(0);

  // Stable handlers so memoized cards don't re-render on every parent render.
  const navRef = useRef(nav);
  navRef.current = nav;
  const openVideo = useCallback((v: VideoItem) => navRef.current.openVideo(v.id, v), []);
  const openChannel = useCallback(
    (v: VideoItem) => v.channelId && navRef.current.openChannel(v.channelId, v.channel, v.channelAvatar),
    [],
  );
  const openShorts = useCallback((items: ShortItem[], i: number) => navRef.current.openShorts(items, i), []);
  const onMore = useCallback((v: VideoItem) => videoMenu(v), [videoMenu]);

  // Fresh results replace cached ones right away if the reader is at the top.
  const { pending, applyPending } = feed;
  useEffect(() => {
    if (pending && offset.current < AUTO_APPLY_OFFSET) applyPending?.();
  }, [pending, applyPending]);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: Row }) =>
      item.kind === "shorts" ? (
        <ShortsShelf shorts={item.shorts} onPress={openShorts} />
      ) : columns === 1 ? (
        <VideoCard
          video={item.videos[0]}
          variant={variant}
          onPress={openVideo}
          onChannelPress={openChannel}
          onMore={onMore}
        />
      ) : (
        <View style={s.gridRow}>
          {Array.from({ length: columns }, (_, i) => (
            <View key={i} style={s.gridCell}>
              {item.videos[i] && (
                <VideoCard
                  video={item.videos[i]}
                  inset
                  onPress={openVideo}
                  onChannelPress={openChannel}
                  onMore={onMore}
                />
              )}
            </View>
          ))}
        </View>
      ),
    [columns, variant, openVideo, openChannel, openShorts, onMore],
  );

  const placeholder = feed.loading ? (
    <View>
      {Array.from({ length: 4 }, (_, i) => (
        <VideoCardSkeleton key={i} variant={variant} />
      ))}
    </View>
  ) : feed.error ? (
    <StateView
      icon="cloud-offline-outline"
      title="Something went wrong"
      message={feed.error}
      action="Retry"
      onAction={feed.retry}
    />
  ) : (
    empty ?? <StateView icon="videocam-off-outline" title="No videos found" />
  );

  return (
    <View style={s.flex}>
      <FlashList
        ref={list}
        data={feed.loading || feed.error ? [] : rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={placeholder}
        ListFooterComponent={
          // Leave room for the docked mini player.
          feed.loadingMore ? <Spinner /> : <View style={{ height: nav.player ? 96 : 24 }} />
        }
        onEndReached={feed.loadMore}
        onEndReachedThreshold={1.5}
        onScroll={onScroll}
        scrollEventThrottle={100}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={feed.refreshing}
            onRefresh={feed.refresh}
            tintColor={colors.muted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      />
      {pending && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            applyPending?.();
            list.current?.scrollToOffset({ offset: 0, animated: false });
          }}
          style={({ pressed }) => [s.newPill, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="arrow-up" size={16} color={colors.inverse} />
          <Text style={s.newText}>New videos</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gridRow: { flexDirection: "row", paddingHorizontal: 4 },
  gridCell: { flex: 1 },
  newPill: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    elevation: 4,
  },
  newText: { color: colors.inverse, fontSize: 14, fontWeight: "700" },
});
