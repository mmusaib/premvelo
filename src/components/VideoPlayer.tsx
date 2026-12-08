import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import YoutubePlayer from "react-native-youtube-iframe";
import { colors } from "../theme";
import { parsePlayerVideoLink, type VideoLink } from "../utils/youtubeUrl";
export function VideoPlayer({
  video,
  onSelectVideo,
  fullscreenHeight,
  onFullscreenChange,
}: {
  video: VideoLink;
  onSelectVideo: (video: VideoLink) => void;
  fullscreenHeight?: number;
  onFullscreenChange: (fullscreen: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const openLink = (url: string) => {
    const next = parsePlayerVideoLink(url);
    if (next) {
      onSelectVideo(next);
      return;
    }
    if (/^https?:\/\//i.test(url))
      void Linking.openURL(url).catch(() =>
        setError("Unable to open this link. Please try again."),
      );
  };
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => sub.remove();
  }, []);
  return (
    <View
      style={[
        s.container,
        fullscreenHeight !== undefined && { maxWidth: undefined },
      ]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <View
          style={{
            height: fullscreenHeight ?? Math.max(200, (width * 9) / 16),
            backgroundColor: "#000",
          }}
        >
          {!error && (
            <YoutubePlayer
              key={attempt}
              videoId={video.id}
              width={width}
              height={fullscreenHeight ?? Math.max(200, (width * 9) / 16)}
              onFullScreenChange={onFullscreenChange}
              play={foreground && playing}
              initialPlayerParams={{ start: video.start }}
              onReady={() => setReady(true)}
              onChangeState={(state: string) => {
                if (state === "paused" || state === "ended") setPlaying(false);
                else if (state === "playing") setPlaying(true);
              }}
              onError={() =>
                setError(
                  "This video is unavailable or cannot play in an embedded player.",
                )
              }
              webViewProps={{
                allowsFullscreenVideo: true,
                setSupportMultipleWindows: true,
                onOpenWindow: (event: { nativeEvent: { targetUrl: string } }) =>
                  openLink(event.nativeEvent.targetUrl),
                onShouldStartLoadWithRequest: (request: {
                  url: string;
                  isTopFrame?: boolean;
                }) => {
                  const next = parsePlayerVideoLink(request.url);
                  if (next) {
                    onSelectVideo(next);
                    return false;
                  }
                  // Keep iframe and initial wrapper loads working. Only user
                  // navigation out of the top frame needs external handling.
                  if (
                    request.isTopFrame === false ||
                    request.url === "about:blank"
                  )
                    return true;
                  try {
                    const url = new URL(request.url);
                    if (
                      url.origin === "https://lonelycpp.github.io" &&
                      url.pathname.startsWith("/react-native-youtube-iframe/")
                    )
                      return true;
                    if (
                      [
                        "www.youtube.com",
                        "youtube.com",
                        "www.youtube-nocookie.com",
                      ].includes(url.hostname) &&
                      url.pathname.startsWith("/embed/")
                    )
                      return true;
                  } catch {
                    return false;
                  }
                  openLink(request.url);
                  return false;
                },
                onError: () =>
                  setError(
                    "Could not load the player. Check your connection and try again.",
                  ),
              }}
            />
          )}
          {!ready && !error && (
            <View pointerEvents="none" style={s.loading}>
              <ActivityIndicator color="white" />
              <Text style={s.caption}>Loading player…</Text>
            </View>
          )}
          {!!error && (
            <View style={s.failure}>
              <Text accessibilityRole="alert" style={s.caption}>
                {error}
              </Text>
              <View style={s.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setError("");
                    setReady(false);
                    setPlaying(true);
                    setAttempt((a) => a + 1);
                  }}
                  style={s.button}
                >
                  <Text style={s.link}>Retry</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void Linking.openURL(video.url).catch(() =>
                      setError("Unable to open YouTube. Please try again."),
                    )
                  }
                  style={s.button}
                >
                  <Text style={s.link}>Open YouTube</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  container: { width: "100%", maxWidth: 800, alignSelf: "center" },
  loading: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#000",
  },
  caption: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
  },
  failure: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  actions: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  button: {
    minHeight: 44,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  link: { color: colors.text, fontWeight: "600" },
});
