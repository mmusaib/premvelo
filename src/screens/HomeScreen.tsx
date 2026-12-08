import { useEffect, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Brand } from "../components/Brand";
import { UrlForm } from "../components/UrlForm";
import { VideoPlayer } from "../components/VideoPlayer";
import { colors } from "../theme";
import type { VideoLink } from "../utils/youtubeUrl";
import { useFullscreen } from "../hooks/useFullscreen";
export function HomeScreen() {
  const [video, setVideo] = useState<VideoLink | null>(null);
  const [session, setSession] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(200);
  const { fullscreen, enter, exit, orientationError } = useFullscreen(
    Boolean(video),
  );
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!video) return false;
      if (fullscreen) {
        exit();
        return true;
      }
      setVideo(null);
      return true;
    });
    return () => sub.remove();
  }, [video, fullscreen, exit]);
  const play = (link: VideoLink) => {
    setVideo(link);
    setSession((s) => s + 1);
  };
  return (
    <SafeAreaView
      style={[s.root, fullscreen && s.fullscreen]}
      edges={fullscreen ? [] : ["top", "bottom", "left", "right"]}
    >
      <StatusBar barStyle="light-content" hidden={fullscreen} />
      <View style={[s.header, fullscreen && s.hidden]}>
        {video && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to URL entry"
            onPress={() => setVideo(null)}
            style={s.back}
          >
            <Ionicons name="arrow-back" color={colors.text} size={24} />
          </Pressable>
        )}
        <Brand />
      </View>
      <KeyboardAvoidingView
        style={s.flex}
        behavior={!fullscreen && Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          key={session}
          contentContainerStyle={
            fullscreen ? s.fullscreenContent : video ? s.watch : s.welcome
          }
          onLayout={(event) =>
            setViewportHeight(event.nativeEvent.layout.height)
          }
          scrollEnabled={!fullscreen}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {video ? (
            <>
              <VideoPlayer
                key={session}
                video={video}
                onSelectVideo={play}
                fullscreenHeight={fullscreen ? viewportHeight : undefined}
                onFullscreenChange={(active) => (active ? enter() : exit())}
              />
              <View style={fullscreen ? s.hidden : undefined}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enter landscape fullscreen"
                  onPress={enter}
                  style={s.fullscreenButton}
                >
                  <Ionicons
                    name="expand-outline"
                    color={colors.text}
                    size={20}
                  />
                  <Text style={s.fullscreenLabel}>Full screen</Text>
                </Pressable>
                <Text style={s.playHint}>
                  {orientationError ||
                    "Rotate your phone or tap Full screen to fill the display."}
                </Text>
                <UrlForm compact onPlay={play} />
              </View>
            </>
          ) : (
            <UrlForm onPlay={play} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {fullscreen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exit fullscreen"
          onPress={exit}
          style={[
            s.exitButton,
            { top: Math.max(8, insets.top), left: Math.max(8, insets.left) },
          ]}
        >
          <Ionicons name="contract-outline" color="white" size={22} />
        </Pressable>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  hidden: { display: "none" },
  fullscreen: { backgroundColor: "#000" },
  fullscreenContent: {
    flexGrow: 1,
    justifyContent: "center",
    backgroundColor: "#000",
  },
  fullscreenButton: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 14,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  fullscreenLabel: { color: colors.text, fontWeight: "600" },
  exitButton: {
    position: "absolute",
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#222b",
    justifyContent: "center",
    alignItems: "center",
  },
  header: { paddingHorizontal: 56, minHeight: 68, justifyContent: "center" },
  back: {
    position: "absolute",
    left: 8,
    width: 44,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  welcome: { flexGrow: 1, justifyContent: "center", paddingBottom: 40 },
  watch: { paddingTop: 8, paddingBottom: 24 },
  playHint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
    padding: 16,
    lineHeight: 19,
  },
});
