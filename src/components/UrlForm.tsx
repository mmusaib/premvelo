import { useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import { parseYouTubeUrl, type VideoLink } from "../utils/youtubeUrl";
export function UrlForm({
  onPlay,
  compact = false,
}: {
  onPlay: (video: VideoLink) => void;
  compact?: boolean;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const video = parseYouTubeUrl(value);
    if (!video) {
      setError(
        "Enter a valid YouTube video link, such as youtube.com/watch?v=… or youtu.be/…",
      );
      return;
    }
    setError("");
    Keyboard.dismiss();
    onPlay(video);
  };
  return (
    <View style={s.form}>
      <Text style={[s.title, compact && s.compact]}>
        {compact ? "Play another video" : "A link. A video. That’s it."}
      </Text>
      {!compact && (
        <Text style={s.subtitle}>Paste a YouTube link and press play.</Text>
      )}
      <Text style={s.label}>YouTube URL</Text>
      <View style={[s.inputRow, !!error && s.invalid]}>
        <Ionicons name="link-outline" size={22} color={colors.muted} />
        <TextInput
          accessibilityLabel="YouTube video URL"
          value={value}
          onChangeText={(text) => {
            setValue(text);
            setError("");
          }}
          onSubmitEditing={submit}
          placeholder="https://youtu.be/…"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          style={s.input}
        />
        {!!value && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear URL"
            onPress={() => {
              setValue("");
              setError("");
            }}
            style={s.clear}
          >
            <Ionicons name="close-circle" size={21} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {!!error && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={s.error}
        >
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Play video"
        onPress={submit}
        style={({ pressed }) => [s.button, pressed && { opacity: 0.75 }]}
      >
        <Ionicons name="play" color="white" size={18} />
        <Text style={s.buttonText}>Play video</Text>
      </Pressable>
      {!compact && (
        <Text style={s.hint}>
          Videos, Shorts, and live links · No account needed
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  form: { width: "100%", maxWidth: 520, alignSelf: "center", padding: 24 },
  title: {
    color: colors.text,
    fontSize: 29,
    fontWeight: "700",
    letterSpacing: -0.8,
    textAlign: "center",
  },
  compact: { fontSize: 20, textAlign: "left", marginBottom: 4 },
  subtitle: {
    color: colors.muted,
    fontSize: 15,
    textAlign: "center",
    marginTop: 12,
    lineHeight: 23,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 28,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 15,
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  invalid: { borderColor: colors.error },
  error: { color: colors.error, fontSize: 13, lineHeight: 19, marginTop: 8 },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 52,
    backgroundColor: colors.accent,
    borderRadius: 14,
    marginTop: 14,
    padding: 12,
  },
  buttonText: { color: "white", fontWeight: "700", fontSize: 16 },
  hint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 20,
  },
});
