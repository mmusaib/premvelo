import { memo } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ShortItem } from "../api/normalize";
import { splitHashtags } from "../utils/text";
import { colors, radius } from "../theme";
import { SectionHeader } from "./ui";

export const ShortsShelf = memo(function ShortsShelf({
  shorts,
  onPress,
}: {
  shorts: ShortItem[];
  onPress: (shorts: ShortItem[], index: number) => void;
}) {
  return (
    <View style={s.shelf}>
      <SectionHeader title="Shorts" icon="flash" />
      <FlatList
        horizontal
        data={shorts}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.list}
        renderItem={({ item, index }) => {
          const title = splitHashtags(item.title).text || item.title;
          const views = item.views?.split(" · ")[0]?.replace(/ views?$/, "");
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Short: ${title}`}
              onPress={() => onPress(shorts, index)}
              style={({ pressed }) => [s.card, pressed && s.pressed]}
            >
              <Image source={item.thumbnail} style={s.image} contentFit="cover" recyclingKey={item.id} cachePolicy="memory-disk" />
              <LinearGradient
                colors={["transparent", "rgba(0,0,0,0.25)", "rgba(0,0,0,0.85)"]}
                locations={[0.45, 0.65, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              {!!views && (
                <View style={s.views}>
                  <Ionicons name="play" size={10} color="white" />
                  <Text style={s.viewsText}>{views}</Text>
                </View>
              )}
              <Text style={s.title} numberOfLines={2}>
                {title}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
});

const s = StyleSheet.create({
  shelf: {
    paddingBottom: 20,
    marginBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  list: { gap: 8, paddingHorizontal: 12 },
  card: {
    width: 168,
    aspectRatio: 9 / 16,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  image: { width: "100%", height: "100%" },
  views: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  viewsText: { color: "white", fontSize: 11, fontWeight: "700" },
  title: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    color: "white",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
});
