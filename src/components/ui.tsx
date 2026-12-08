import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export function Avatar({
  uri,
  name,
  size = 36,
}: {
  uri?: string;
  name?: string;
  size?: number;
}) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={uri} style={[s.avatar, style]} cachePolicy="memory-disk" recyclingKey={uri} />
  ) : (
    <View style={[s.avatar, style, s.center]}>
      <Text style={[s.avatarText, { fontSize: size * 0.42 }]}>
        {(name ?? "?").trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  size = 24,
  color = colors.text,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [s.iconButton, pressed && s.pressedBg, style]}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Pill({
  icon,
  label,
  onPress,
  variant = "default",
}: {
  icon?: IconName;
  label: string;
  onPress?: () => void;
  variant?: "default" | "inverse";
}) {
  const inverse = variant === "inverse";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        s.pill,
        inverse && s.pillInverse,
        pressed && s.pressed,
      ]}
    >
      {icon && (
        <Ionicons
          name={icon}
          size={17}
          color={inverse ? colors.inverse : colors.text}
        />
      )}
      <Text style={[s.pillText, inverse && s.pillTextInverse]}>{label}</Text>
    </Pressable>
  );
}

export function ChipBar<T extends string>({
  chips,
  value,
  onChange,
  style,
}: {
  chips: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.chips}
      style={[s.chipBar, style]}
    >
      {chips.map((c) => {
        const active = c.key === value;
        return (
          <Pressable
            key={c.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(c.key)}
            style={[s.chip, active && s.chipActive]}
          >
            <Text style={[s.chipText, active && s.chipTextActive]}>
              {c.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function StateView({
  icon,
  title,
  message,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={s.state}>
      <Ionicons name={icon} size={56} color={colors.subtle} />
      <Text style={s.stateTitle}>{title}</Text>
      {!!message && <Text style={s.stateMessage}>{message}</Text>}
      {!!action && onAction && (
        <View style={{ marginTop: 8 }}>
          <Pill label={action} onPress={onAction} variant="inverse" />
        </View>
      )}
    </View>
  );
}

export function Spinner() {
  return (
    <View style={s.spinner}>
      <ActivityIndicator color={colors.muted} />
    </View>
  );
}

export function SectionHeader({
  title,
  icon,
  right,
}: {
  title: string;
  icon?: IconName;
  right?: ReactNode;
}) {
  return (
    <View style={s.sectionHeader}>
      {icon && <Ionicons name={icon} size={22} color={colors.accent} />}
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  avatar: { backgroundColor: colors.surfaceRaised },
  avatarText: { color: colors.text, fontWeight: "700" },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  pressedBg: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.7 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pillInverse: { backgroundColor: colors.text },
  pillText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  pillTextInverse: { color: colors.inverse },
  chipBar: { flexGrow: 0 },
  chips: { gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  chipActive: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  chipTextActive: { color: colors.inverse },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 8,
    minHeight: 320,
  },
  stateTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 8,
  },
  stateMessage: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    maxWidth: 320,
  },
  spinner: { padding: 24, alignItems: "center" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "700" },
});
