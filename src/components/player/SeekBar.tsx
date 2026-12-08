import { memo, useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import { colors } from "../../theme";

/**
 * Draggable progress bar. Reports the dragged position through `onScrub`
 * (for a live time preview) and commits it with `onSeek` on release.
 */
export const SeekBar = memo(function SeekBar({
  time,
  duration,
  loaded,
  showThumb,
  chapterStarts,
  segments,
  onScrub,
  onSeek,
}: {
  time: number;
  duration: number;
  loaded: number;
  showThumb: boolean;
  /** Chapter start times (seconds); drawn as gaps in the bar. */
  chapterStarts?: number[];
  /** Skippable ranges (SponsorBlock), drawn in green. */
  segments?: { start: number; end: number }[];
  onScrub: (seconds: number | null) => void;
  onSeek: (seconds: number) => void;
}) {
  const track = useRef<React.ComponentRef<typeof View>>(null);
  const bounds = useRef({ x: 0, width: 1 });
  const [drag, setDrag] = useState<number | null>(null);

  const measure = () =>
    track.current?.measureInWindow((x, _y, width) => {
      bounds.current = { x, width: Math.max(1, width) };
    });
  const at = (e: GestureResponderEvent) => {
    const { x, width } = bounds.current;
    const f = Math.min(1, Math.max(0, (e.nativeEvent.pageX - x) / width));
    return f * duration;
  };
  const move = (e: GestureResponderEvent) => {
    const t = at(e);
    setDrag(t);
    onScrub(t);
  };

  const fraction = duration > 0 ? (drag ?? time) / duration : 0;
  const active = drag !== null;

  return (
    <View
      style={s.hit}
      onStartShouldSetResponder={() => duration > 0}
      onMoveShouldSetResponder={() => duration > 0}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        measure();
        move(e);
      }}
      onResponderMove={move}
      onResponderRelease={(e) => {
        const t = at(e);
        setDrag(null);
        onScrub(null);
        onSeek(t);
      }}
      onResponderTerminate={() => {
        setDrag(null);
        onScrub(null);
      }}
      accessibilityRole="adjustable"
      accessibilityLabel="Seek"
    >
      <View ref={track} onLayout={measure} style={[s.track, active && s.trackActive]} pointerEvents="none">
        <View style={[s.loaded, { width: `${Math.min(1, loaded) * 100}%` }]} />
        {duration > 0 &&
          segments?.map((g) => (
            <View
              key={g.start}
              style={[
                s.segment,
                { left: `${(g.start / duration) * 100}%`, width: `${(Math.max(0, g.end - g.start) / duration) * 100}%` },
              ]}
            />
          ))}
        <View style={[s.played, { width: `${fraction * 100}%` }]} />
        {duration > 0 &&
          chapterStarts?.map((t) =>
            t > 0 && t < duration ? (
              <View key={t} style={[s.gap, { left: `${(t / duration) * 100}%` }]} />
            ) : null,
          )}
      </View>
      {(showThumb || active) && (
        <View
          pointerEvents="none"
          style={[s.thumb, active && s.thumbActive, { left: `${fraction * 100}%` }]}
        />
      )}
    </View>
  );
});

const s = StyleSheet.create({
  hit: { height: 28, justifyContent: "center" },
  track: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
    overflow: "hidden",
  },
  trackActive: { height: 5 },
  loaded: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(255,255,255,0.45)" },
  played: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: colors.accent },
  segment: { position: "absolute", top: 0, bottom: 0, backgroundColor: "#00d400" },
  gap: { position: "absolute", top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: "#000" },
  thumb: {
    position: "absolute",
    width: 13,
    height: 13,
    marginLeft: -6.5,
    borderRadius: 7,
    backgroundColor: colors.accent,
  },
  thumbActive: { width: 18, height: 18, marginLeft: -9, borderRadius: 9 },
});
