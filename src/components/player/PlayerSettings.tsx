import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../theme";
import type { CaptionsState, QualityState } from "../youtube/YouTubeWebView";

const DEFAULT_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const QUALITY_LABELS: Record<string, string> = {
  hd2160: "2160p 4K",
  hd1440: "1440p",
  hd1080: "1080p",
  hd720: "720p",
  large: "480p",
  medium: "360p",
  small: "240p",
  tiny: "144p",
  highres: "Highest",
  auto: "Auto",
};
export const qualityLabel = (q: string) => QUALITY_LABELS[q] ?? q;

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [s.chip, active && s.chipActive, pressed && { opacity: 0.7 }]}
    >
      {active && <Ionicons name="checkmark" size={15} color={colors.inverse} />}
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** Bottom sheet with quality, playback speed and captions. */
export function PlayerSettings({
  visible,
  onClose,
  rate,
  rates,
  onRate,
  captions,
  onCaptions,
  quality,
  onQuality,
}: {
  visible: boolean;
  onClose: () => void;
  rate: number;
  rates: number[];
  onRate: (rate: number) => void;
  captions: CaptionsState;
  onCaptions: (lang: string | null) => void;
  /** Null when quality can't be controlled for this video. */
  quality: QualityState | null;
  onQuality: (level: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const speeds = rates.length > 1 ? rates : DEFAULT_RATES;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={["portrait", "landscape", "landscape-left", "landscape-right"]}
      statusBarTranslucent
    >
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close settings" />
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={s.handle} />
        <ScrollView contentContainerStyle={s.content}>
          {quality && quality.levels.length > 0 && (
            <>
              <View style={s.header}>
                <Ionicons name="options-outline" size={20} color={colors.text} />
                <Text style={s.title}>Quality</Text>
                <Text style={s.value}>
                  {quality.preferred === "auto"
                    ? `Auto (${qualityLabel(quality.current)})`
                    : qualityLabel(quality.current)}
                </Text>
              </View>
              <View style={s.chips}>
                <Chip
                  label="Auto"
                  active={quality.preferred === "auto"}
                  onPress={() => onQuality("auto")}
                />
                {quality.levels.map((q) => (
                  <Chip
                    key={q}
                    label={qualityLabel(q)}
                    active={quality.preferred === q}
                    onPress={() => onQuality(q)}
                  />
                ))}
              </View>
            </>
          )}

          <View style={s.header}>
            <Ionicons name="speedometer-outline" size={20} color={colors.text} />
            <Text style={s.title}>Playback speed</Text>
            <Text style={s.value}>{rate === 1 ? "Normal" : `${rate}×`}</Text>
          </View>
          <View style={s.chips}>
            {speeds.map((r) => (
              <Chip
                key={r}
                label={r === 1 ? "Normal" : `${r}×`}
                active={r === rate}
                onPress={() => onRate(r)}
              />
            ))}
          </View>

          <View style={s.header}>
            <Ionicons name="text" size={20} color={colors.text} />
            <Text style={s.title}>Captions</Text>
            <Text style={s.value}>
              {captions.on
                ? captions.tracks.find((t) => t.code === captions.lang)?.name ?? "On"
                : "Off"}
            </Text>
          </View>
          <View style={s.chips}>
            <Chip label="Off" active={!captions.on} onPress={() => onCaptions(null)} />
            {captions.tracks.length ? (
              captions.tracks.map((t) => (
                <Chip
                  key={t.code}
                  label={t.name}
                  active={captions.on && captions.lang === t.code}
                  onPress={() => onCaptions(t.code)}
                />
              ))
            ) : (
              <Chip label="On" active={captions.on} onPress={() => onCaptions("")} />
            )}
          </View>
          {!captions.tracks.length && (
            <Text style={s.hint}>
              Turn captions on to see available languages. Not every video has captions.
            </Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    maxHeight: "75%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg + 4,
    borderTopRightRadius: radius.lg + 4,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginTop: 10,
  },
  content: { padding: 16, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  title: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  value: { color: colors.muted, fontSize: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
  },
  chipActive: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  chipTextActive: { color: colors.inverse },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
