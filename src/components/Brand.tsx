import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
export function Brand() {
  return (
    <View style={s.row} accessibilityLabel="YT Prem">
      <View style={s.logo}>
        <Ionicons name="play" size={22} color="white" />
      </View>
      <Text style={s.name}>YT Prem</Text>
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 18,
  },
  logo: {
    width: 40,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
});
