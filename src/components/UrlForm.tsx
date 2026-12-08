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
import { colors, radius } from "../theme";
import { parseYouTubeUrl, type VideoLink } from "../utils/youtubeUrl";

const ERROR =
  "That doesn’t look like a YouTube video link. Try youtube.com/watch?v=… or youtu.be/…";

/**
 * `hero` — large input with a full-width Play button (home screen).
 * `compact` — single row with an inline play button (watch screen).
 */
export function UrlForm({
  onPlay,
  variant = "hero",
}: {
  onPlay: (video: VideoLink) => void;
  variant?: "hero" | "compact";
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const compact = variant === "compact";

  const submit = () => {
    const video = parseYouTubeUrl(value);
    if (!video) {
      setError(ERROR);
      return;
    }
    setError("");
    setValue("");
    Keyboard.dismiss();
    onPlay(video);
  };

  return (
    <View>
      <View
        style={[
          s.inputRow,
          compact && s.inputRowCompact,
          focused && s.focused,
          !!error && s.invalid,
        ]}
      >
        <Ionicons
          name="link"
          size={compact ? 18 : 20}
          color={focused ? colors.text : colors.subtle}
        />
        <TextInput
          accessibilityLabel="YouTube video URL"
          value={value}
          onChangeText={(text) => {
            setValue(text);
            setError("");
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={submit}
          placeholder={compact ? "Paste another YouTube link" : "Paste a YouTube link"}
          placeholderTextColor={colors.subtle}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          style={[s.input, compact && s.inputCompact]}
        />
        {!!value && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear URL"
            hitSlop={6}
            onPress={() => {
              setValue("");
              setError("");
            }}
            style={s.iconButton}
          >
            <Ionicons name="close-circle" size={20} color={colors.subtle} />
          </Pressable>
        )}
        {compact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play video"
            onPress={submit}
            disabled={!value}
            style={({ pressed }) => [
              s.inlinePlay,
              !value && s.disabled,
              pressed && s.pressed,
            ]}
          >
            <Ionicons name="play" size={16} color="white" />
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
      {!compact && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play video"
          onPress={submit}
          style={({ pressed }) => [s.button, pressed && s.pressed]}
        >
          <Ionicons name="play" color="white" size={18} />
          <Text style={s.buttonText}>Play video</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    paddingRight: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  inputRowCompact: { paddingLeft: 14, borderRadius: radius.pill },
  focused: { borderColor: colors.muted },
  invalid: { borderColor: colors.error },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: 10,
    color: colors.text,
    fontSize: 16,
  },
  inputCompact: { minHeight: 48, fontSize: 15 },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  inlinePlay: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  disabled: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.75 },
  error: {
    color: colors.error,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 54,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    marginTop: 12,
  },
  buttonText: { color: "white", fontWeight: "700", fontSize: 16 },
});
