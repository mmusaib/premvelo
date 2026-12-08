import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  AppState,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

type ViewToken = { index?: number | null; isViewable: boolean };
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { getPrefs } from "../store/preferences";
import type { ShortItem } from "../api/normalize";
import {
  YouTubeWebView,
  type PlayerTick,
  type YouTubeWebViewHandle,
} from "./youtube/YouTubeWebView";
import { splitHashtags } from "../utils/text";
import { Spinner, type IconName } from "./ui";

function SideAction({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.sideAction, pressed && { opacity: 0.6 }]}
    >
      <View style={s.sideIcon}>
        <Ionicons name={icon} size={26} color="white" />
      </View>
      <Text style={s.sideLabel}>{label}</Text>
    </Pressable>
  );
}

type PageStatus = {
  /** This Short is the one the shared player is showing. */
  current: boolean;
  /** Video frames are on screen (hide the thumbnail). */
  showingVideo: boolean;
  playing: boolean;
  loading: boolean;
  muted: boolean;
  progress: number;
  error: string;
  stalled: boolean;
};

const IDLE: PageStatus = {
  current: false,
  showingVideo: false,
  playing: false,
  loading: false,
  muted: false,
  progress: 0,
  error: "",
  stalled: false,
};

const ShortPage = memo(function ShortPage({
  item,
  width,
  height,
  status,
  onToggle,
  onUnmute,
}: {
  item: ShortItem;
  width: number;
  height: number;
  status: PageStatus;
  onToggle: () => void;
  onUnmute: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!status.current) setExpanded(false);
  }, [status.current]);

  const url = `https://www.youtube.com/shorts/${item.id}`;
  const { text: title, tags } = splitHashtags(item.title);
  const [views, age] = (item.views ?? "").split(" · ");

  return (
    // Transparent while this Short plays, so the shared player behind the
    // list shows through; the thumbnail covers it otherwise.
    <View style={{ width, height }}>
      {!status.showingVideo && (
        <Image
          source={item.thumbnail}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={item.id}
          cachePolicy="memory-disk"
          blurRadius={status.error ? 12 : 0}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause" : "Play"}
        style={StyleSheet.absoluteFill}
        onPress={onToggle}
      >
        {status.current && status.loading && !status.error && !status.stalled && (
          <View style={s.center}>
            <Spinner />
          </View>
        )}
        {status.current && !status.error && (status.stalled || (status.showingVideo && !status.playing && !status.loading)) && (
          <View style={s.center}>
            <View style={s.bigPlay}>
              <Ionicons name="play" size={40} color="white" />
            </View>
          </View>
        )}
        {!!status.error && (
          <View style={s.center}>
            <Text style={s.failText}>
              This Short can’t be played here (error {status.error}).
            </Text>
          </View>
        )}
      </Pressable>
      {status.current && status.muted && status.showingVideo && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Unmute"
          onPress={onUnmute}
          style={({ pressed }) => [s.unmute, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="volume-mute" size={18} color="white" />
          <Text style={s.unmuteText}>Tap to unmute</Text>
        </Pressable>
      )}
      <LinearGradient
        colors={["rgba(0,0,0,0.55)", "transparent"]}
        style={s.topFade}
        pointerEvents="none"
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.35)", "rgba(0,0,0,0.85)"]}
        locations={[0, 0.4, 1]}
        style={s.bottomFade}
        pointerEvents="none"
      />
      <View style={s.meta} pointerEvents="box-none">
        <View style={s.badgeRow} pointerEvents="none">
          <View style={s.shortsBadge}>
            <Ionicons name="flash" size={12} color="white" />
            <Text style={s.shortsBadgeText}>Shorts</Text>
          </View>
          {!!views && (
            <View style={s.stat}>
              <Ionicons name="eye-outline" size={13} color="#ddd" />
              <Text style={s.statText}>{views.replace(/ views?$/, "")}</Text>
            </View>
          )}
          {!!age && (
            <View style={s.stat}>
              <Ionicons name="time-outline" size={13} color="#ddd" />
              <Text style={s.statText}>{age}</Text>
            </View>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Collapse title" : "Expand title"}
          onPress={() => setExpanded((e) => !e)}
          style={expanded && s.titleExpanded}
        >
          <Text style={s.title} numberOfLines={expanded ? 8 : 2}>
            {title || "Untitled Short"}
          </Text>
          {tags.length > 0 && (
            <Text style={s.tags} numberOfLines={expanded ? 4 : 1}>
              {tags.map((t) => `#${t}`).join("  ")}
            </Text>
          )}
        </Pressable>
      </View>
      {status.showingVideo && (
        <View style={s.progressTrack} pointerEvents="none">
          <View style={[s.progressFill, { width: `${status.progress * 100}%` }]} />
        </View>
      )}
      <View style={s.side}>
        <SideAction
          icon="share-social"
          label="Share"
          onPress={() =>
            void Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => {})
          }
        />
        <SideAction
          icon="logo-youtube"
          label="YouTube"
          onPress={() => void Linking.openURL(url).catch(() => {})}
        />
      </View>
    </View>
  );
});

/**
 * Full-screen vertical Shorts pager. One player is shared by every Short:
 * swiping swaps the video inside it instead of building a new player, so a
 * Short starts as soon as its video data arrives. The player sits behind the
 * list and moves with the scroll; the visible page is transparent over it.
 */
export function ShortsPager({
  items,
  initialIndex = 0,
  active,
  onEndReached,
  onIndexChange,
  footer,
}: {
  items: ShortItem[];
  initialIndex?: number;
  active: boolean;
  onEndReached?: () => void;
  /** Called when a different Short becomes the current one. */
  onIndexChange?: (index: number) => void;
  footer?: React.ReactElement | null;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(initialIndex);
  const player = useRef<YouTubeWebViewHandle>(null);
  const firstId = useRef<string | null>(null);
  const loadedId = useRef<string | null>(null);
  const [tick, setTick] = useState<PlayerTick | null>(null);
  const [startedId, setStartedId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stalled, setStalled] = useState(false);
  const userPaused = useRef(false);
  const [foreground, setForeground] = useState(AppState.currentState === "active");

  // Must keep one identity for FlatList; setIndex is stable.
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setIndex(first.index);
  }).current;

  const scrollY = useRef(new Animated.Value(0)).current;
  const base = useRef(new Animated.Value(0)).current;
  const translateY = useRef(Animated.subtract(base, scrollY)).current;

  const current = items[index];
  if (!firstId.current && current) firstId.current = current.id;
  const live = active && foreground;

  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => setForeground(st === "active"));
    return () => sub.remove();
  }, []);

  const onIndexChangeRef = useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;
  useEffect(() => {
    if (active) onIndexChangeRef.current?.(index);
  }, [index, active]);

  // Keep the player lined up with the current page.
  useEffect(() => {
    base.setValue(index * size.height);
  }, [index, size.height, base]);

  // Swap the video when the current page changes.
  useEffect(() => {
    if (!current) return;
    if (loadedId.current && loadedId.current !== current.id) {
      player.current?.load(current.id);
      setStalled(false);
    }
    loadedId.current = current.id;
    userPaused.current = false;
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pause when the tab/screen is hidden or the app is in the background.
  useEffect(() => {
    if (!live) player.current?.pause();
    else if (!userPaused.current) player.current?.play();
  }, [live]);

  // Warm the image cache for the next few Shorts.
  useEffect(() => {
    if (getPrefs().dataSaver) return;
    const next = items.slice(index + 1, index + 3).map((i) => i.thumbnail);
    if (next.length) void Image.prefetch(next, "memory-disk").catch(() => {});
  }, [index, items]);

  const playing = !!tick && tick.videoId === current?.id && (tick.state === 1 || tick.state === 3);
  const started = !!current && startedId === current.id;

  // If a Short hasn't started after a while, offer a tap to start it.
  useEffect(() => {
    if (!live || started || !current || errors[current.id]) return;
    const timer = setTimeout(() => setStalled(true), 6000);
    return () => clearTimeout(timer);
  }, [live, started, current, errors]);

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const onToggle = useCallback(() => {
    if (playingRef.current) {
      userPaused.current = true;
      player.current?.pause();
    } else {
      userPaused.current = false;
      setStalled(false);
      player.current?.play();
    }
  }, []);
  const onUnmute = useCallback(() => player.current?.unmute(), []);

  const statusFor = (i: number, item: ShortItem): PageStatus => {
    if (i !== index || !active) return errors[item.id] ? { ...IDLE, error: errors[item.id] } : IDLE;
    const own = tick?.videoId === item.id ? tick : null;
    return {
      current: true,
      showingVideo: startedId === item.id && !errors[item.id],
      playing,
      loading: !errors[item.id] && (!started || own?.state === 3),
      muted: !!own?.muted,
      progress: own && own.duration > 0 ? Math.min(1, own.time / own.duration) : 0,
      error: errors[item.id] ?? "",
      stalled,
    };
  };

  return (
    <View
      style={s.flex}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size.height) scrollY.setValue(Math.min(initialIndex, Math.max(0, items.length - 1)) * height);
        setSize({ width, height });
      }}
    >
      {size.height > 0 && firstId.current && (
        <Animated.View
          pointerEvents="none"
          style={[
            s.playerLayer,
            { width: size.width, height: size.height, transform: [{ translateY }] },
          ]}
        >
          <YouTubeWebView
            ref={player}
            id={firstId.current}
            loop
            tickMs={500}
            onTick={(t) => {
              if (t.videoId !== loadedId.current) return; // stale, from the previous Short
              setTick(t);
              if (t.state === 1) {
                setStartedId(t.videoId);
                setStalled(false);
              }
            }}
            onError={(code, videoId) => setErrors((e) => ({ ...e, [videoId]: code }))}
          />
        </Animated.View>
      )}
      {size.height > 0 && (
        <Animated.FlatList
          data={items}
          keyExtractor={(item, i) => `${item.id}:${i}`}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          initialScrollIndex={Math.min(initialIndex, Math.max(0, items.length - 1))}
          getItemLayout={(_: unknown, i: number) => ({
            length: size.height,
            offset: size.height * i,
            index: i,
          })}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
            useNativeDriver: true,
          })}
          scrollEventThrottle={16}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews={false}
          decelerationRate="fast"
          onEndReached={onEndReached}
          onEndReachedThreshold={2}
          ListFooterComponent={footer ?? undefined}
          extraData={[index, tick, startedId, errors, stalled, active]}
          style={s.list}
          renderItem={({ item, index: i }: { item: ShortItem; index: number }) => (
            <ShortPage
              item={item}
              width={size.width}
              height={size.height}
              status={statusFor(i, item)}
              onToggle={onToggle}
              onUnmute={onUnmute}
            />
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#000" },
  list: { backgroundColor: "transparent" },
  playerLayer: { position: "absolute", top: 0, left: 0 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  bigPlay: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#0008",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 4,
  },
  failText: { color: "white", fontSize: 15, fontWeight: "600" },
  unmute: {
    position: "absolute",
    top: 64,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#000a",
  },
  unmuteText: { color: "white", fontSize: 14, fontWeight: "600" },
  topFade: { position: "absolute", top: 0, left: 0, right: 0, height: 140 },
  bottomFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "48%" },
  meta: { position: "absolute", left: 14, right: 84, bottom: 22, gap: 10 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  shortsBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 6,
    backgroundColor: "#ff304f",
  },
  shortsBadgeText: { color: "white", fontSize: 11, fontWeight: "800", letterSpacing: 0.3 },
  stat: { flexDirection: "row", alignItems: "center", gap: 4 },
  statText: { color: "#ddd", fontSize: 12, fontWeight: "600" },
  titleExpanded: { padding: 10, margin: -10, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.45)" },
  title: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  tags: { color: "#9ecbff", fontSize: 13, fontWeight: "600", marginTop: 4, lineHeight: 18 },
  progressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  progressFill: { height: "100%", backgroundColor: "#ff304f" },
  side: { position: "absolute", right: 8, bottom: 24, gap: 18, alignItems: "center" },
  sideAction: { alignItems: "center", gap: 4, width: 64 },
  sideIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffffff22",
    alignItems: "center",
    justifyContent: "center",
  },
  sideLabel: { color: "white", fontSize: 12, fontWeight: "600", textShadowColor: "#000", textShadowRadius: 4 },
});
