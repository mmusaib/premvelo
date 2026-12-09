import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import {
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { CATEGORY_LABELS, type Segment } from "../../api/sponsorblock";
import { chapterAt, type Chapter } from "../../utils/chapters";
import type { VideoItem } from "../../api/normalize";
import { colors, formatTime, radius } from "../../theme";
import { parsePlayerVideoLink, type VideoLink } from "../../utils/youtubeUrl";
import { Spinner } from "../ui";
import {
  YouTubeWebView,
  type CaptionsState,
  type PlayerTick,
  type QualityState,
  type YouTubeWebViewHandle,
} from "../youtube/YouTubeWebView";
import { preferredQuality, setPreferredQuality } from "../../store/preferences";
import { PlayerSettings, qualityLabel } from "./PlayerSettings";
import { SeekBar } from "./SeekBar";

const ERRORS: Record<string, string> = {
  "2": "This video link is invalid.",
  "5": "This video can’t be played in the in-app player.",
  "100": "This video is unavailable, private or removed.",
  "101": "The owner doesn’t allow this video to be played in other apps.",
  "150": "The owner doesn’t allow this video to be played in other apps.",
  "152": "YouTube blocked the in-app player for this video.",
  "153": "YouTube blocked the in-app player for this video.",
  api: "Couldn’t load the player. Check your connection.",
  load: "Couldn’t load the player. Check your connection.",
};

const HIDE_AFTER_MS = 3000;

export type WatchPlayerHandle = {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (seconds: number) => void;
};
const UP_NEXT_SECONDS = 6;

function RoundButton({
  icon,
  label,
  size = 26,
  onPress,
  big = false,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  size?: number;
  onPress: () => void;
  big?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [big ? s.bigButton : s.button, pressed && { opacity: 0.6 }]}
    >
      <MaterialIcons name={icon} size={size} color="white" />
    </Pressable>
  );
}

/**
 * Watch-page player: YouTube's iframe player with app-drawn controls
 * (play/pause, ±10 s, double-tap seek, scrubbing, speed, captions, mute,
 * full screen), resume support and an "Up next" countdown.
 */
export function WatchPlayer({
  video,
  title,
  fullscreen,
  resumedFrom = 0,
  next,
  onToggleFullscreen,
  onClose,
  onSelectVideo,
  onNext,
  onProgress,
  compact = false,
  onExpand,
  onPlayingChange,
  chapters,
  segments,
  ref,
}: {
  video: VideoLink;
  title?: string;
  fullscreen: boolean;
  /** Set when playback resumes from a saved position (shows a hint). */
  resumedFrom?: number;
  next?: VideoItem;
  onToggleFullscreen: () => void;
  onClose?: () => void;
  onSelectVideo: (video: VideoLink) => void;
  onNext?: (video: VideoItem) => void;
  onProgress?: (time: number, duration: number) => void;
  /** Mini-player mode: no controls; a tap calls `onExpand`. */
  compact?: boolean;
  onExpand?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  chapters?: Chapter[];
  /** SponsorBlock segments skipped automatically. */
  segments?: Segment[];
  ref?: Ref<WatchPlayerHandle>;
}) {
  const player = useRef<YouTubeWebViewHandle>(null);
  const [attempt, setAttempt] = useState(0);
  const [tick, setTick] = useState<PlayerTick>({
    state: -1,
    time: video.start,
    duration: 0,
    muted: false,
    rate: 1,
    loaded: 0,
    videoId: video.id,
    ad: false,
  });
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [visible, setVisible] = useState(true);
  const [scrub, setScrub] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const [rates, setRates] = useState<number[]>([]);
  const [captions, setCaptions] = useState<CaptionsState>({ on: false, lang: null, tracks: [] });
  const [quality, setQuality] = useState<QualityState | null>(null);
  const [flash, setFlash] = useState<{ side: "left" | "right"; n: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showResume, setShowResume] = useState(resumedFrom > 0);
  const lastTap = useRef(0);
  const wasPlaying = useRef(false);
  const upNextCancelled = useRef(false);
  const surfaceWidth = useRef(1);
  const skipped = useRef(new Set<number>());
  const [skipNotice, setSkipNotice] = useState<Segment | null>(null);

  const playing = tick.state === 1 || tick.state === 3;
  const ended = tick.state === 0;
  const buffering = tick.state === 3 || (!started && !error && !manual);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const endedRef = useRef(ended);
  endedRef.current = ended;
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;

  const onPlayingChangeRef = useRef(onPlayingChange);
  onPlayingChangeRef.current = onPlayingChange;
  useEffect(() => {
    onPlayingChangeRef.current?.(playing);
  }, [playing]);

  useEffect(() => {
    if (!skipNotice) return;
    const timer = setTimeout(() => setSkipNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [skipNotice]);

  // Keep the screen on while a video plays.
  useEffect(() => {
    if (!playing) return;
    const tag = `watch-${video.id}`;
    void activateKeepAwakeAsync(tag).catch(() => {});
    return () => {
      void deactivateKeepAwake(tag);
    };
  }, [playing, video.id]);

  // Pause in the background; resume when back if it was playing.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") {
        wasPlaying.current = playingRef.current;
        player.current?.pause();
      } else if (wasPlaying.current) player.current?.play();
    });
    return () => sub.remove();
  }, []);

  // If playback never starts, let taps reach YouTube's own play button.
  useEffect(() => {
    if (started || error) return;
    const timer = setTimeout(() => setManual(true), 6000);
    return () => clearTimeout(timer);
  }, [started, error, attempt]);

  // Auto-hide controls while playing.
  useEffect(() => {
    if (!visible || !playing || settings || scrub !== null) return;
    const timer = setTimeout(() => setVisible(false), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [visible, playing, settings, scrub, tick.state]);

  useEffect(() => {
    if (!showResume || !started) return;
    const timer = setTimeout(() => setShowResume(false), 6000);
    return () => clearTimeout(timer);
  }, [showResume, started]);

  // "Up next" countdown when the video ends.
  useEffect(() => {
    if (!ended || !next || !onNext || upNextCancelled.current) return;
    setCountdown(UP_NEXT_SECONDS);
    const timer = setInterval(() => {
      setCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => {
      clearInterval(timer);
      setCountdown(null);
    };
  }, [ended, next, onNext]);
  useEffect(() => {
    if (countdown === 0 && next) onNext?.(next);
  }, [countdown, next, onNext]);

  const seekTo = useCallback((t: number) => {
    setTick((cur) => {
      const target = Math.max(0, Math.min(cur.duration || t, t));
      player.current?.seek(target);
      return { ...cur, time: target };
    });
  }, []);
  const seekBy = (delta: number) => seekTo(tick.time + delta);

  const togglePlay = useCallback(() => {
    if (endedRef.current) {
      upNextCancelled.current = true;
      seekTo(0);
      player.current?.play();
    } else if (playingRef.current) player.current?.pause();
    else player.current?.play();
    setVisible(true);
  }, [seekTo]);

  useImperativeHandle(ref, () => ({
    play: () => player.current?.play(),
    pause: () => player.current?.pause(),
    toggle: togglePlay,
    seek: seekTo,
  }), [togglePlay, seekTo]);

  const onSeekCommit = useCallback(
    (t: number) => {
      upNextCancelled.current = false;
      seekTo(t);
    },
    [seekTo],
  );

  const onSurfacePress = (e: GestureResponderEvent) => {
    if (compact) {
      onExpand?.();
      return;
    }
    const now = Date.now();
    const x = e.nativeEvent.locationX;
    if (started && now - lastTap.current < 280) {
      const side = x < surfaceWidth.current / 3 ? "left" : x > (surfaceWidth.current * 2) / 3 ? "right" : null;
      if (side) {
        seekBy(side === "left" ? -10 : 10);
        setFlash((f) => ({ side, n: (f?.side === side ? f.n : 0) + 10 }));
        lastTap.current = now;
        return;
      }
    }
    lastTap.current = now;
    setVisible((v) => !v);
  };
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 650);
    return () => clearTimeout(timer);
  }, [flash]);

  const openLink = (url: string) => {
    const link = parsePlayerVideoLink(url);
    if (link) onSelectVideo(link);
    else if (/^https?:\/\//i.test(url)) void Linking.openURL(url).catch(() => {});
  };

  const retry = () => {
    setError("");
    setStarted(false);
    setManual(false);
    setAttempt((a) => a + 1);
  };

  const displayTime = scrub ?? tick.time;
  // During a YouTube ad, step aside so its own controls ("Skip ad") work.
  const ad = tick.ad;
  const overlay = !compact && !ad && (visible || !started || ended || settings);
  const chapterIndex = chapters?.length ? chapterAt(chapters, displayTime) : -1;
  const chapterTitle = chapterIndex >= 0 ? chapters![chapterIndex].title : undefined;
  const chapterStarts = useRef<{ list?: Chapter[]; starts?: number[] }>({});
  if (chapterStarts.current.list !== chapters)
    chapterStarts.current = { list: chapters, starts: chapters?.map((c) => c.start) };

  return (
    <View
      style={s.root}
      onLayout={(e) => {
        surfaceWidth.current = e.nativeEvent.layout.width;
      }}
    >
      {!error && (
        <YouTubeWebView
          key={attempt}
          ref={player}
          id={video.id}
          start={video.start}
          interactive={((manual && !started) || ad) && !compact}
          tickMs={compact ? 1000 : overlay ? 250 : 500}
          onReady={({ rates: r }) => setRates(r)}
          onTick={(t) => {
            setTick(t);
            if (t.state === 1) {
              setStarted(true);
              upNextCancelled.current = false;
            }
            if (t.ad) return; // the ad's own timeline; don't save it or skip on it
            if (t.duration > 0 && (t.state === 1 || t.state === 2)) onProgress?.(t.time, t.duration);
            // SponsorBlock: jump over each segment once.
            const segs = segmentsRef.current;
            if (t.state === 1 && segs?.length) {
              const seg = segs.find((g) => t.time >= g.start && t.time < g.end - 0.5);
              if (seg && !skipped.current.has(seg.start)) {
                skipped.current.add(seg.start);
                player.current?.seek(seg.end);
                setSkipNotice(seg);
              }
            }
          }}
          onCaptions={setCaptions}
          onQuality={setQuality}
          quality={preferredQuality()}
          onError={(code) => setError(code || "unknown")}
          onLink={openLink}
        />
      )}

      {/* Covers YouTube's own play button and title until playback starts,
          and its end-screen suggestions once the video ends. */}
      {!error && ((!started && !manual) || ended) && (
        <Image
          source={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          accessibilityIgnoresInvertColors
        />
      )}

      {error ? (
        <View style={s.error}>
          <Ionicons name="alert-circle-outline" size={30} color={colors.muted} />
          <Text style={s.errorText} accessibilityRole="alert">
            {ERRORS[error] ?? "This video can’t be played here."}
            {ERRORS[error] ? "" : ` (error ${error})`}
          </Text>
          <View style={s.errorActions}>
            <Pressable onPress={retry} style={[s.pill, s.pillPrimary]} accessibilityRole="button">
              <Ionicons name="refresh" size={16} color="white" />
              <Text style={s.pillText}>Retry</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(video.url).catch(() => {})}
              style={s.pill}
              accessibilityRole="button"
            >
              <Ionicons name="logo-youtube" size={16} color={colors.text} />
              <Text style={s.pillText}>Open in YouTube</Text>
            </Pressable>
          </View>
          {onClose && !fullscreen && (
            <View style={s.topLeft}>
              <RoundButton icon="keyboard-arrow-down" label="Close video" size={30} onPress={onClose} />
            </View>
          )}
        </View>
      ) : manual && !started ? (
        // Fallback: YouTube's own play button is visible and tappable.
        onClose && !fullscreen ? (
          <View style={s.topLeft}>
            <RoundButton icon="keyboard-arrow-down" label="Close video" size={30} onPress={onClose} />
          </View>
        ) : null
      ) : (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onSurfacePress}
          accessibilityLabel="Player"
          pointerEvents={ad ? "none" : "auto"}
        >
          {overlay && (
            <View style={[StyleSheet.absoluteFill, s.scrim]} pointerEvents="box-none">
              <View style={s.topRow} pointerEvents="box-none">
                {onClose && !fullscreen && (
                  <RoundButton icon="keyboard-arrow-down" label="Close video" size={30} onPress={onClose} />
                )}
                {fullscreen && !!title && (
                  <Text style={s.title} numberOfLines={1}>
                    {title}
                  </Text>
                )}
                <View style={{ flex: 1 }} />
                <RoundButton
                  icon={tick.muted ? "volume-off" : "volume-up"}
                  label={tick.muted ? "Unmute" : "Mute"}
                  size={22}
                  onPress={() => (tick.muted ? player.current?.unmute() : player.current?.mute())}
                />
                <RoundButton
                  icon={captions.on ? "closed-caption" : "closed-caption-off"}
                  label={captions.on ? "Captions off" : "Captions on"}
                  size={22}
                  onPress={() => player.current?.captions(captions.on ? null : "")}
                />
                <RoundButton icon="settings" label="Settings" size={22} onPress={() => setSettings(true)} />
              </View>

              <View style={s.center} pointerEvents="box-none">
                {buffering && !ended ? (
                  <Spinner />
                ) : ended && countdown !== null && next ? null : (
                  <>
                    <RoundButton icon="replay-10" label="Back 10 seconds" size={34} onPress={() => seekBy(-10)} />
                    <RoundButton
                      big
                      icon={ended ? "replay" : playing ? "pause" : "play-arrow"}
                      label={ended ? "Replay" : playing ? "Pause" : "Play"}
                      size={44}
                      onPress={togglePlay}
                    />
                    <RoundButton icon="forward-10" label="Forward 10 seconds" size={34} onPress={() => seekBy(10)} />
                  </>
                )}
              </View>

              <View style={s.bottom} pointerEvents="box-none">
                <View style={s.timeRow} pointerEvents="box-none">
                  <Text style={s.time}>
                    {formatTime(Math.floor(displayTime))}
                    <Text style={s.duration}>
                      {tick.duration > 0 ? ` / ${formatTime(Math.floor(tick.duration))}` : ""}
                    </Text>
                  </Text>
                  {!!chapterTitle && (
                    <Text style={s.chapter} numberOfLines={1}>
                      {"  •  "}
                      {chapterTitle}
                    </Text>
                  )}
                  {tick.rate !== 1 && <Text style={s.rate}>{tick.rate}×</Text>}
                  {!!quality && /^hd/.test(quality.current) && (
                    <Text style={s.rate}>{qualityLabel(quality.current).replace(" 4K", "")}</Text>
                  )}
                  <View style={{ flex: 1 }} />
                  <RoundButton
                    icon={fullscreen ? "fullscreen-exit" : "fullscreen"}
                    label={fullscreen ? "Exit full screen" : "Full screen"}
                    size={26}
                    onPress={onToggleFullscreen}
                  />
                </View>
                <SeekBar
                  time={tick.time}
                  duration={tick.duration}
                  loaded={tick.loaded}
                  showThumb
                  chapterStarts={chapterStarts.current.starts}
                  segments={segments}
                  onScrub={setScrub}
                  onSeek={onSeekCommit}
                />
              </View>
            </View>
          )}
        </Pressable>
      )}

      {/* Thin progress line when controls are hidden. */}
      {!overlay && tick.duration > 0 && !error && (
        <View style={s.miniTrack} pointerEvents="none">
          <View style={[s.miniFill, { width: `${(tick.time / tick.duration) * 100}%` }]} />
        </View>
      )}

      {flash && (
        <View
          pointerEvents="none"
          style={[s.flash, flash.side === "left" ? { left: 0 } : { right: 0 }]}
        >
          <MaterialIcons name={flash.side === "left" ? "fast-rewind" : "fast-forward"} size={30} color="white" />
          <Text style={s.flashText}>{flash.n} seconds</Text>
        </View>
      )}

      {!!skipNotice && !compact && !error && (
        <View style={s.skip}>
          <Text style={s.chipText}>Skipped {(CATEGORY_LABELS[skipNotice.category] ?? "segment").toLowerCase()}</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              seekTo(skipNotice.start);
              setSkipNotice(null);
            }}
          >
            <Text style={s.resumeAction}>Undo</Text>
          </Pressable>
        </View>
      )}

      {tick.muted && started && !error && !compact && (
        <Pressable
          accessibilityRole="button"
          onPress={() => player.current?.unmute()}
          style={({ pressed }) => [s.unmute, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="volume-mute" size={16} color="white" />
          <Text style={s.chipText}>Tap to unmute</Text>
        </Pressable>
      )}

      {showResume && started && resumedFrom > 0 && !error && !compact && (
        <View style={s.resume}>
          <Text style={s.chipText}>Resumed from {formatTime(Math.floor(resumedFrom))}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              seekTo(0);
              setShowResume(false);
            }}
            hitSlop={8}
          >
            <Text style={s.resumeAction}>Start over</Text>
          </Pressable>
        </View>
      )}

      {ended && countdown !== null && next && !compact && (
        <View style={[StyleSheet.absoluteFill, s.upNext]}>
          <Text style={s.upNextLabel}>Up next in {Math.max(0, countdown)}</Text>
          <View style={s.upNextCard}>
            <Image source={next.thumbnail} style={s.upNextThumb} contentFit="cover" />
            <Text style={s.upNextTitle} numberOfLines={2}>
              {next.title}
            </Text>
          </View>
          <View style={s.errorActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                upNextCancelled.current = true;
                setCountdown(null);
              }}
              style={s.pill}
            >
              <Text style={s.pillText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onNext?.(next)}
              style={[s.pill, s.pillPrimary]}
            >
              <Ionicons name="play" size={16} color="white" />
              <Text style={s.pillText}>Play now</Text>
            </Pressable>
          </View>
        </View>
      )}

      <PlayerSettings
        visible={settings}
        onClose={() => setSettings(false)}
        rate={tick.rate}
        rates={rates}
        onRate={(r) => {
          player.current?.setRate(r);
          setTick((t) => ({ ...t, rate: r }));
        }}
        captions={captions}
        onCaptions={(lang) => player.current?.captions(lang)}
        quality={quality}
        onQuality={(level) => {
          setPreferredQuality(level);
          player.current?.setQuality(level);
          setQuality((q) => (q ? { ...q, preferred: level } : q));
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000", overflow: "hidden" },
  scrim: { backgroundColor: "rgba(0,0,0,0.42)", justifyContent: "space-between" },
  topRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingTop: 4, gap: 2 },
  topLeft: { position: "absolute", top: 4, left: 6 },
  title: { flex: 1, color: "white", fontSize: 15, fontWeight: "600", marginLeft: 8 },
  center: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 36 },
  button: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  bigButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  bottom: { paddingHorizontal: 12 },
  timeRow: { flexDirection: "row", alignItems: "center", marginBottom: -6 },
  time: { color: "white", fontSize: 12, fontWeight: "600" },
  duration: { color: "rgba(255,255,255,0.7)", fontWeight: "500" },
  rate: {
    marginLeft: 8,
    color: "white",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 5,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.2)",
    overflow: "hidden",
  },
  miniTrack: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: "rgba(255,255,255,0.2)" },
  miniFill: { height: "100%", backgroundColor: colors.accent },
  flash: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "34%",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  flashText: { color: "white", fontSize: 12, fontWeight: "700" },
  unmute: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  chipText: { color: "white", fontSize: 13, fontWeight: "600" },
  resume: {
    position: "absolute",
    left: 12,
    bottom: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: "rgba(0,0,0,0.8)",
  },
  resumeAction: { color: "#3ea6ff", fontSize: 13, fontWeight: "700" },
  chapter: { flexShrink: 1, color: "white", fontSize: 12, fontWeight: "600" },
  skip: {
    position: "absolute",
    right: 12,
    bottom: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: "rgba(0,0,0,0.8)",
  },
  error: { flex: 1, padding: 20, alignItems: "center", justifyContent: "center", gap: 12 },
  errorText: { color: colors.muted, textAlign: "center", fontSize: 14, lineHeight: 20 },
  errorActions: { flexDirection: "row", gap: 10, flexWrap: "wrap", justifyContent: "center" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
  },
  pillPrimary: { backgroundColor: colors.accent },
  pillText: { color: "white", fontWeight: "600", fontSize: 14 },
  upNext: {
    backgroundColor: "rgba(0,0,0,0.85)",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 12,
  },
  upNextLabel: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  upNextCard: { flexDirection: "row", alignItems: "center", gap: 12, maxWidth: 420 },
  upNextThumb: { width: 112, aspectRatio: 16 / 9, borderRadius: radius.sm, backgroundColor: colors.surface },
  upNextTitle: { flex: 1, color: "white", fontSize: 14, fontWeight: "600", lineHeight: 19 },
});
