import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { subscriptionFeed } from "../api/youtube";
import { AppBar } from "../components/AppBar";
import { FeedList } from "../components/FeedList";
import { Avatar, StateView } from "../components/ui";
import { usePagedFeed } from "../hooks/usePagedFeed";
import { useNav } from "../navigation";
import { useLibrary } from "../store/library";
import { colors } from "../theme";

/** Latest uploads from channels subscribed to locally (no Google account). */
export function SubscriptionsScreen() {
  const { subscriptions, ready, updateAvatars } = useLibrary();
  const nav = useNav();
  const ids = useMemo(() => subscriptions.map((c) => c.id), [subscriptions]);
  const feed = usePagedFeed(
    `subs:${ready}:${ids.join(",")}`,
    async () => {
      if (!ready) return new Promise<never>(() => {}); // wait for stored subscriptions
      const videos = await subscriptionFeed(ids);
      // Channels added by import have no picture yet; fill them in.
      const avatars: Record<string, string> = {};
      for (const v of videos) if (v.channelId && v.channelAvatar) avatars[v.channelId] = v.channelAvatar;
      updateAvatars(avatars);
      return { entries: videos.map((video) => ({ kind: "video" as const, video })) };
    },
    "subs",
  );

  return (
    <View style={s.root}>
      <AppBar />
      {ready && !subscriptions.length ? (
        <StateView
          icon="albums-outline"
          title="No subscriptions yet"
          message="Tap Subscribe on any channel. Subscriptions are stored on this device — no account needed."
          action="Explore videos"
          onAction={() => nav.setTab("home")}
        />
      ) : (
        <FeedList
          feed={feed}
          header={
            <FlatList
              horizontal
              data={subscriptions}
              keyExtractor={(c) => c.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.channels}
              style={s.channelBar}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  onPress={() => nav.openChannel(item.id, item.name, item.avatar)}
                  style={s.channel}
                >
                  <Avatar uri={item.avatar} name={item.name} size={56} />
                  <Text style={s.channelName} numberOfLines={1}>
                    {item.name}
                  </Text>
                </Pressable>
              )}
            />
          }
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  channelBar: {
    flexGrow: 0,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  channels: { gap: 14, paddingHorizontal: 12, paddingVertical: 10 },
  channel: { width: 64, alignItems: "center", gap: 6 },
  channelName: { color: colors.muted, fontSize: 11, textAlign: "center" },
});
