import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { channel, type ChannelInfo } from "../api/youtube";
import { FeedList } from "../components/FeedList";
import { Avatar, IconButton, Pill } from "../components/ui";
import { usePagedFeed } from "../hooks/usePagedFeed";
import { useNav } from "../navigation";
import { useLibrary } from "../store/library";
import { colors, dot, radius } from "../theme";

export function ChannelScreen({
  id,
  title,
  avatar,
}: {
  id: string;
  title?: string;
  avatar?: string;
}) {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const lib = useLibrary();
  const [info, setInfo] = useState<ChannelInfo | null>(null);
  const feed = usePagedFeed(`channel:${id}`, async () => {
    const c = await channel(id);
    setInfo(c);
    return c.videos;
  });

  const name = info?.name || title || "Channel";
  const picture = info?.avatar ?? avatar;
  const subscribed = lib.isSubscribed(id);

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <IconButton icon="arrow-back" label="Back" onPress={nav.pop} />
        <Text style={s.barTitle} numberOfLines={1}>
          {name}
        </Text>
        <IconButton icon="search" label="Search" onPress={() => nav.openSearch()} />
      </View>
      <FeedList
        showHiddenChannels
        feed={feed}
        header={
          <View style={s.header}>
            {!!info?.banner && (
              <Image source={info.banner} style={s.banner} contentFit="cover" />
            )}
            <View style={s.identity}>
              <Avatar uri={picture} name={name} size={72} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.name} numberOfLines={2}>
                  {name}
                </Text>
                <Text style={s.meta} numberOfLines={2}>
                  {dot(info?.handle, info?.subscribers)}
                </Text>
              </View>
            </View>
            {!!info?.description && (
              <Text style={s.description} numberOfLines={2}>
                {info.description}
              </Text>
            )}
            <View style={s.subscribe}>
              <Pill
                label={subscribed ? "Subscribed" : "Subscribe"}
                icon={subscribed ? "notifications-outline" : undefined}
                variant={subscribed ? "default" : "inverse"}
                onPress={() => lib.toggleSubscription({ id, name, avatar: picture })}
              />
            </View>
            <View style={s.tabs}>
              <View style={s.tabActive}>
                <Text style={s.tabText}>Videos</Text>
              </View>
            </View>
          </View>
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: "row", alignItems: "center", height: 52, paddingHorizontal: 4 },
  barTitle: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "700", marginLeft: 8 },
  header: { marginBottom: 12 },
  banner: {
    marginHorizontal: 12,
    aspectRatio: 6.2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 16, padding: 12, paddingTop: 16 },
  name: { color: colors.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
  meta: { color: colors.muted, fontSize: 13 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 12 },
  subscribe: { paddingHorizontal: 12, paddingTop: 14, alignItems: "stretch" },
  tabs: {
    flexDirection: "row",
    marginTop: 14,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  tabActive: { borderBottomWidth: 2, borderBottomColor: colors.text, paddingVertical: 12 },
  tabText: { color: colors.text, fontSize: 15, fontWeight: "600" },
});
