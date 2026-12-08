import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../theme";
import type { IconName } from "./ui";

/** Bottom sheet in a modal. Content is only mounted while visible. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  maxHeight = "80%",
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  maxHeight?: `${number}%`;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={["portrait", "landscape", "landscape-left", "landscape-right"]}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { maxHeight, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={s.handle} />
        {!!title && <Text style={s.title}>{title}</Text>}
        {visible && children}
      </View>
    </Modal>
  );
}

export function SheetRow({
  icon,
  label,
  onPress,
  right,
  destructive,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  right?: ReactNode;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surfaceRaised }]}
    >
      <Ionicons name={icon} size={22} color={destructive ? colors.error : colors.text} />
      <Text style={[s.rowText, destructive && { color: colors.error }]} numberOfLines={1}>
        {label}
      </Text>
      {right}
    </Pressable>
  );
}

// ------------------------------------------------------------------ toast

type ToastMessage = { id: number; text: string; action?: string; onAction?: () => void };
let show: ((m: ToastMessage) => void) | null = null;
let nextId = 1;

/** Shows a short message at the bottom, optionally with an action (e.g. Undo). */
export function toast(text: string, action?: string, onAction?: () => void) {
  show?.({ id: nextId++, text, action, onAction });
}

export function ToastHost({ bottom }: { bottom: number }) {
  const [msg, setMsg] = useState<ToastMessage | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    show = setMsg;
    return () => {
      show = null;
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() =>
        setMsg((m) => (m?.id === msg.id ? null : m)),
      );
    }, msg.action ? 4000 : 2500);
    return () => clearTimeout(timer);
  }, [msg, opacity]);

  if (!msg) return null;
  return (
    <Animated.View style={[s.toast, { bottom, opacity }]} accessibilityLiveRegion="polite">
      <Text style={s.toastText} numberOfLines={2}>
        {msg.text}
      </Text>
      {!!msg.action && (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            msg.onAction?.();
            setMsg(null);
          }}
        >
          <Text style={s.toastAction}>{msg.action}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg + 4,
    borderTopRightRadius: radius.lg + 4,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginVertical: 10,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "700", paddingHorizontal: 16, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, minHeight: 50 },
  rowText: { flex: 1, color: colors.text, fontSize: 15 },
  toast: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 100,
    elevation: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: "#e8e8e8",
  },
  toastText: { flex: 1, color: colors.inverse, fontSize: 14, paddingVertical: 12 },
  toastAction: { color: "#065fd4", fontSize: 14, fontWeight: "700" },
});
