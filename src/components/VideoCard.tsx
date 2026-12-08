import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import type { VideoItem } from "../api/normalize";
import { colors, dot, radius } from "../theme";
import { Avatar } from "./ui";

function Thumb({
  video,
  rounded,
  progress,
}: {
  video: VideoItem;
  rounded: boolean;
  progress?: number;
}) {
  return (
    <View style={[s.thumbWrap, rounded && s.rounded]}>
      <Image
        source={video.thumbnail}
        style={s.thumb}
        contentFit="cover"
        recyclingKey={video.id}
        cachePolicy="memory-disk"
        transition={120}
        accessibilityIgnoresInvertColors
      />
      {video.live ? (
        <Text style={[s.badge, s.live]}>LIVE</Text>
      ) : video.duration ? (
        <Text style={s.badge}>{video.duration}</Text>
      ) : null}
      {progress != null && progress > 0 && (
        <View style={s.progressTrack}>
          <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

/**
 * `feed` — full-width thumbnail with avatar + metadata below (home, search).
 * `row` — small thumbnail left, text right (side panels, history).
 */
export const VideoCard = memo(function VideoCard({
  video,
  onPress,
  onChannelPress,
  variant = "feed",
  inset = false,
  progress,
  onLongPress,
  onMore,
}: {
  video: VideoItem;
  onPress: (video: VideoItem) => void;
  onChannelPress?: (video: VideoItem) => void;
  variant?: "feed" | "row";
  /** Rounded thumbnail with side padding (grid cells, tablets). */
  inset?: boolean;
  /** Watched fraction, shown as a red bar on the thumbnail. */
  progress?: number;
  onLongPress?: (video: VideoItem) => void;
  /** Shows a ⋮ button (and long-press) that opens the video menu. */
  onMore?: (video: VideoItem) => void;
}) {
  const longPress = onLongPress ?? onMore;
  const more = onMore ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More actions"
      onPress={() => onMore(video)}
      hitSlop={10}
      style={s.more}
    >
      <Ionicons name="ellipsis-vertical" size={16} color={colors.text} />
    </Pressable>
  ) : null;
  if (variant === "row") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={video.title}
        onPress={() => onPress(video)}
        onLongPress={longPress ? () => longPress(video) : undefined}
        style={({ pressed }) => [s.row, pressed && s.pressed]}
      >
        <View style={s.rowThumb}>
          <Thumb video={video} rounded progress={progress} />
        </View>
        <View style={s.rowText}>
          <Text style={s.rowTitle} numberOfLines={2}>
            {video.title}
          </Text>
          <Text style={s.meta} numberOfLines={2}>
            {dot(video.channel, video.views, video.published)}
          </Text>
        </View>
        {more}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={video.title}
      onPress={() => onPress(video)}
      onLongPress={longPress ? () => longPress(video) : undefined}
      style={({ pressed }) => [inset && s.inset, pressed && s.pressed]}
    >
      <Thumb video={video} rounded={inset} progress={progress} />
      <View style={[s.info, inset && s.infoInset]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Go to channel ${video.channel ?? ""}`}
          disabled={!video.channelId || !onChannelPress}
          onPress={() => onChannelPress?.(video)}
          hitSlop={4}
        >
          <Avatar uri={video.channelAvatar} name={video.channel} size={36} />
        </Pressable>
        <View style={s.infoText}>
          <Text style={s.title} numberOfLines={2}>
            {video.title}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {dot(video.channel, video.views, video.published)}
          </Text>
        </View>
        {more}
      </View>
    </Pressable>
  );
});

export function VideoCardSkeleton({ variant = "feed" }: { variant?: "feed" | "row" }) {
  if (variant === "row")
    return (
      <View style={s.row}>
        <View style={[s.rowThumb, s.skel, { aspectRatio: 16 / 9, borderRadius: radius.sm }]} />
        <View style={[s.rowText, { gap: 8 }]}>
          <View style={[s.skel, s.line, { width: "90%" }]} />
          <View style={[s.skel, s.line, { width: "55%" }]} />
        </View>
      </View>
    );
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={[s.thumbWrap, s.skel]} />
      <View style={s.info}>
        <View style={[s.skel, { width: 36, height: 36, borderRadius: 18 }]} />
        <View style={[s.infoText, { gap: 8 }]}>
          <View style={[s.skel, s.line, { width: "90%" }]} />
          <View style={[s.skel, s.line, { width: "55%" }]} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.75 },
  inset: { paddingHorizontal: 12 },
  thumbWrap: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  rounded: { borderRadius: radius.md },
  thumb: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    right: 8,
    bottom: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "#000c",
    color: "white",
    fontSize: 12,
    fontWeight: "600",
  },
  live: { backgroundColor: "#cc0000" },
  progressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  progressFill: { height: "100%", backgroundColor: colors.accent },
  info: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 20,
  },
  infoInset: { paddingHorizontal: 0 },
  infoText: { flex: 1, gap: 4 },
  title: { color: colors.text, fontSize: 15, fontWeight: "500", lineHeight: 21 },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  row: { flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingVertical: 6 },
  rowThumb: { width: 160 },
  rowText: { flex: 1, gap: 4, paddingTop: 2 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "500", lineHeight: 19 },
  more: { width: 24, alignItems: "center", paddingTop: 2 },
  skel: { backgroundColor: colors.surface },
  line: { height: 12, borderRadius: 4 },
});
