import { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import type { VideoItem } from "../api/normalize";
import { useOverlays } from "../components/overlays";
import { toast } from "../components/Sheet";
import { VideoCard } from "../components/VideoCard";
import { IconButton, Pill, Spinner, StateView } from "../components/ui";
import { useNav } from "../navigation";
import {
  LIKED,
  WATCH_LATER,
  addToPlaylist,
  deletePlaylist,
  isSystemPlaylist,
  playlistItems,
  removeFromPlaylist,
  renamePlaylist,
  usePlaylists,
  usePlaylistsVersion,
} from "../store/playlists";
import { watchedFraction } from "../store/positions";
import { colors, radius } from "../theme";

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function PlaylistScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const { videoMenu, prompt } = useOverlays();
  const playlist = usePlaylists().find((p) => p.id === id);
  const version = usePlaylistsVersion();
  const [items, setItems] = useState<VideoItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void playlistItems(id)
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  const play = (list: VideoItem[], title: string) => {
    if (!list.length) return;
    nav.openVideo(list[0].id, list[0], undefined, { title, items: list, index: 0 });
  };

  const onMore = useCallback(
    (v: VideoItem) =>
      videoMenu(v, [
        {
          icon: "trash-outline",
          label: `Remove from ${playlist?.name ?? "playlist"}`,
          destructive: true,
          onPress: () => {
            removeFromPlaylist(id, v.id);
            toast("Removed", "Undo", () => addToPlaylist(id, v));
          },
        },
      ]),
    [videoMenu, id, playlist?.name],
  );
  const openVideo = useCallback(
    (v: VideoItem) => {
      const list = items ?? [];
      const index = list.findIndex((x) => x.id === v.id);
      nav.openVideo(v.id, v, undefined, index >= 0 ? { title: playlist?.name ?? "Playlist", items: list, index } : undefined);
    },
    [nav, items, playlist?.name],
  );

  const manage = () =>
    Alert.alert(playlist?.name ?? "Playlist", undefined, [
      {
        text: "Rename",
        onPress: () =>
          prompt({
            title: "Rename playlist",
            initial: playlist?.name,
            confirm: "Save",
            onSubmit: (name) => renamePlaylist(id, name),
          }),
      },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete playlist?", `“${playlist?.name}” will be deleted.`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: () => {
                nav.pop();
                deletePlaylist(id);
              },
            },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);

  if (!playlist)
    return (
      <View style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.bar}>
          <IconButton icon="arrow-back" label="Back" onPress={nav.pop} />
        </View>
        <StateView icon="list" title="Playlist not found" />
      </View>
    );

  const cover = items?.[0]?.thumbnail ?? playlist.cover;
  const header = (
    <View style={s.header}>
      <View style={s.cover}>
        {cover ? (
          <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={0} />
        ) : null}
      </View>
      <Text style={s.title}>{playlist.name}</Text>
      <Text style={s.count}>
        {playlist.count} video{playlist.count === 1 ? "" : "s"} · Private · On this device
      </Text>
      {!!items?.length && (
        <View style={s.buttons}>
          <View style={{ flex: 1 }}>
            <Pill icon="play" label="Play all" variant="inverse" onPress={() => play(items, playlist.name)} />
          </View>
          <View style={{ flex: 1 }}>
            <Pill icon="shuffle" label="Shuffle" onPress={() => play(shuffle(items), playlist.name)} />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <IconButton icon="arrow-back" label="Back" onPress={nav.pop} />
        <Text style={s.barTitle} numberOfLines={1}>
          {playlist.name}
        </Text>
        {!isSystemPlaylist(id) && <IconButton icon="ellipsis-vertical" label="Playlist options" onPress={manage} />}
      </View>
      {items === null ? (
        <Spinner />
      ) : (
        <FlashList
          data={items}
          keyExtractor={(v) => v.id}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <StateView
              icon={id === LIKED ? "thumbs-up-outline" : id === WATCH_LATER ? "time-outline" : "list"}
              title="No videos yet"
              message={
                id === LIKED
                  ? "Videos you like will appear here."
                  : "Use Save on a video, or its ⋮ menu, to add it here."
              }
            />
          }
          renderItem={({ item }) => (
            <VideoCard
              video={item}
              variant="row"
              progress={watchedFraction(item.id)}
              onPress={openVideo}
              onMore={onMore}
            />
          )}
          ListFooterComponent={<View style={{ height: 96 }} />}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: "row", alignItems: "center", height: 56, paddingHorizontal: 4, gap: 4 },
  barTitle: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "700", marginLeft: 8 },
  header: { padding: 16, gap: 8 },
  cover: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  count: { color: colors.muted, fontSize: 13 },
  buttons: { flexDirection: "row", gap: 10, marginTop: 8 },
});
