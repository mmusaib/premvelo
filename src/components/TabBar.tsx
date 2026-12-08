import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNav, type Tab } from "../navigation";
import { colors } from "../theme";
import type { IconName } from "./ui";

const TABS: { key: Tab; label: string; icon: IconName; active: IconName }[] = [
  { key: "home", label: "Home", icon: "home-outline", active: "home" },
  { key: "shorts", label: "Shorts", icon: "flash-outline", active: "flash" },
  { key: "subscriptions", label: "Subscriptions", icon: "albums-outline", active: "albums" },
  { key: "you", label: "You", icon: "person-circle-outline", active: "person-circle" },
];

export function TabBar() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[s.bar, { paddingBottom: Math.max(insets.bottom, 4), paddingLeft: insets.left, paddingRight: insets.right }]}
    >
      {TABS.map((t) => {
        const active = nav.tab === t.key;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t.label}
            onPress={() => nav.setTab(t.key)}
            style={s.tab}
          >
            <Ionicons name={active ? t.active : t.icon} size={24} color={colors.text} />
            <Text style={[s.label, active && s.labelActive]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 6, paddingBottom: 2, gap: 2, minHeight: 52 },
  label: { color: colors.text, fontSize: 10 },
  labelActive: { fontWeight: "700" },
});
