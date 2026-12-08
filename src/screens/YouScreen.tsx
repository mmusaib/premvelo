import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useOverlays } from "../components/overlays";
import { AppBar } from "../components/AppBar";
import { UrlForm } from "../components/UrlForm";
import { VideoCard } from "../components/VideoCard";
import { Avatar, IconButton, SectionHeader } from "../components/ui";
import { LIKED, WATCH_LATER, createPlaylist, usePlaylists } from "../store/playlists";
import { useNav } from "../navigation";
import { useLibrary } from "../store/library";
import { watchedFraction } from "../store/positions";
import { colors, radius } from "../theme";

/** Library: play from a link, watch history and subscriptions. */
export function YouScreen() {
  const nav = useNav();
  const lib = useLibrary();
  const playlists = usePlaylists();
  const { videoMenu, prompt } = useOverlays();

  return (
    <View style={s.root}>
      <AppBar right={<IconButton icon="settings-outline" label="Settings" onPress={() => nav.push({ name: "settings" })} />} />
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Ionicons name="link" size={20} color={colors.accent} />
            <Text style={s.cardTitle}>Play from a link</Text>
          </View>
          <Text style={s.cardText}>
            Paste a YouTube video, Shorts or live link. Timestamps are kept.
          </Text>
          <UrlForm
            variant="compact"
            onPlay={(v) => nav.openVideo(v.id, undefined, v.start)}
          />
        </View>

        <SectionHeader
          title="History"
          right={
            lib.history.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View all history"
                onPress={() => nav.push({ name: "history" })}
                hitSlop={8}
                style={s.viewAll}
              >
                <Text style={s.link}>View all</Text>
                <Ionicons name="chevron-forward" size={16} color="#3ea6ff" />
              </Pressable>
            ) : null
          }
        />
        {lib.history.length ? (
          <FlatList
            horizontal
            data={lib.history.slice(0, 12)}
            keyExtractor={(v) => v.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.historyList}
            renderItem={({ item }) => (
              <View style={s.historyItem}>
                <VideoCard
                  video={{ ...item, channelAvatar: undefined }}
                  variant="row"
                  progress={watchedFraction(item.id)}
                  onPress={(v) => nav.openVideo(v.id, v)}
                  onMore={videoMenu}
                />
              </View>
            )}
          />
        ) : (
          <Text style={s.empty}>Videos you watch will show up here.</Text>
        )}

        <SectionHeader
          title="Playlists"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New playlist"
              hitSlop={8}
              style={s.viewAll}
              onPress={() =>
                prompt({
                  title: "New playlist",
                  placeholder: "Playlist name",
                  confirm: "Create",
                  onSubmit: (name) => nav.push({ name: "playlist", id: createPlaylist(name) }),
                })
              }
            >
              <Ionicons name="add" size={18} color="#3ea6ff" />
              <Text style={s.link}>New</Text>
            </Pressable>
          }
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.playlists}>
          {playlists.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}, ${p.count} videos`}
              onPress={() => nav.push({ name: "playlist", id: p.id })}
              style={({ pressed }) => [s.playlist, pressed && { opacity: 0.7 }]}
            >
              <View style={s.playlistCover}>
                {p.cover ? (
                  <Image source={p.cover} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                ) : (
                  <Ionicons
                    name={p.id === WATCH_LATER ? "time-outline" : p.id === LIKED ? "thumbs-up-outline" : "list"}
                    size={28}
                    color={colors.muted}
                  />
                )}
                <View style={s.playlistCount}>
                  <Ionicons name="list" size={12} color="white" />
                  <Text style={s.playlistCountText}>{p.count}</Text>
                </View>
              </View>
              <Text style={s.playlistName} numberOfLines={1}>
                {p.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <SectionHeader title="Subscriptions" />
        {lib.subscriptions.length ? (
          lib.subscriptions.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              onPress={() => nav.openChannel(c.id, c.name, c.avatar)}
              style={({ pressed }) => [s.subRow, pressed && { opacity: 0.7 }]}
            >
              <Avatar uri={c.avatar} name={c.name} size={40} />
              <Text style={s.subName} numberOfLines={1}>
                {c.name}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
            </Pressable>
          ))
        ) : (
          <Text style={s.empty}>Channels you subscribe to will show up here.</Text>
        )}

        <Text style={s.footer}>
          History, playlists and subscriptions are stored only on this device.
        </Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 32 },
  card: {
    margin: 12,
    padding: 16,
    gap: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  cardText: { color: colors.muted, fontSize: 13, lineHeight: 18, marginBottom: 4 },
  link: { color: "#3ea6ff", fontSize: 14, fontWeight: "600" },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  historyList: { paddingRight: 12 },
  historyItem: { width: 300 },
  playlists: { gap: 12, paddingHorizontal: 12, paddingBottom: 8 },
  playlist: { width: 150, gap: 6 },
  playlistCover: {
    width: 150,
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  playlistCount: {
    position: "absolute",
    right: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 5,
    borderRadius: 4,
    backgroundColor: "#000c",
  },
  playlistCountText: { color: "white", fontSize: 11, fontWeight: "700" },
  playlistName: { color: colors.text, fontSize: 13, fontWeight: "600" },
  empty: { color: colors.muted, fontSize: 14, paddingHorizontal: 12, paddingBottom: 8 },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  subName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "500" },
  footer: {
    color: colors.subtle,
    fontSize: 12,
    textAlign: "center",
    marginTop: 24,
    paddingHorizontal: 24,
  },
});
