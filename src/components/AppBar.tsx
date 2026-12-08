import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNav } from "../navigation";
import { colors } from "../theme";
import { Brand } from "./Brand";
import { IconButton } from "./ui";

/** Top bar for tab screens: logo on the left, search on the right. */
export function AppBar({
  left,
  right,
  transparent = false,
}: {
  left?: ReactNode;
  right?: ReactNode;
  transparent?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  return (
    <View
      style={[
        s.bar,
        { paddingTop: insets.top },
        transparent && s.transparent,
      ]}
    >
      <View style={s.left}>{left ?? <Brand size="sm" />}</View>
      {right}
      <IconButton
        icon="search"
        label="Search"
        onPress={() => nav.openSearch()}
        color={transparent ? "white" : colors.text}
      />
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 6,
    minHeight: 52,
    backgroundColor: colors.background,
  },
  transparent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    backgroundColor: "transparent",
  },
  left: { flex: 1, flexDirection: "row", alignItems: "center" },
});
