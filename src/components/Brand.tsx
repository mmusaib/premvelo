import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { colors } from "../theme";

const MARK = require("../../assets/brand-mark.png");

/** App logo: the "P + play" mark (assets/brand/logo.svg) and the name. */
export function Brand({ size = "md" }: { size?: "sm" | "md" }) {
  const small = size === "sm";
  const mark = small ? 26 : 32;
  return (
    <View style={s.row} accessible accessibilityRole="header" accessibilityLabel="PremVelo">
      <Image source={MARK} style={{ width: mark, height: mark }} contentFit="contain" />
      <Text style={[s.name, small && s.nameSm]}>
        Prem<Text style={s.accent}>Velo</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { color: colors.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5 },
  nameSm: { fontSize: 18 },
  accent: { color: colors.accent },
});
