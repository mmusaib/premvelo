import { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import type { VideoItem } from "../api/normalize";
import { useOverlays } from "../components/overlays";
import { VideoCard } from "../components/VideoCard";
import { IconButton, StateView } from "../components/ui";
import { useNav } from "../navigation";
import { useLibrary, type HistoryItem } from "../store/library";
import { watchedFraction } from "../store/positions";
import { colors, radius } from "../theme";

const DAY = 86400000;

type Row =
  | { type: "header"; key: string; title: string }
  | { type: "video"; key: string; item: HistoryItem };

function sectionTitle(watchedAt: number, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (watchedAt >= today) return "Today";
  if (watchedAt >= today - DAY) return "Yesterday";
  if (watchedAt >= today - 6 * DAY) return "This week";
  if (watchedAt >= today - 29 * DAY) return "This month";
  const d = new Date(watchedAt);
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** Full watch history, grouped by day, with search and removal. */
export function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const lib = useLibrary();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  const { videoMenu } = useOverlays();
  const removeRef = useRef(lib.removeFromHistory);
  removeRef.current = lib.removeFromHistory;
  const onMore = useCallback(
    (v: VideoItem) =>
      videoMenu(v, [
        { icon: "trash-outline", label: "Remove from watch history", destructive: true, onPress: () => removeRef.current(v.id) },
      ]),
    [videoMenu],
  );

  // Flattened rows (headers + videos) for a recycling list with sticky headers.
  const { rows, stickies } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = q
      ? lib.history.filter(
          (v) =>
            v.title.toLowerCase().includes(q) || (v.channel ?? "").toLowerCase().includes(q),
        )
      : lib.history;
    const now = new Date();
    const groups: { title: string; data: HistoryItem[] }[] = [];
    for (const item of items) {
      const title = sectionTitle(item.watchedAt, now);
      const last = groups[groups.length - 1];
      if (last?.title === title) last.data.push(item);
      else groups.push({ title, data: [item] });
    }
    const out: Row[] = [];
    const sticky: number[] = [];
    for (const g of groups) {
      sticky.push(out.length);
      out.push({ type: "header", key: `h:${g.title}`, title: g.title });
      for (const item of g.data) out.push({ type: "video", key: item.id, item });
    }
    return { rows: out, stickies: sticky };
  }, [lib.history, query]);

  const clearAll = () =>
    Alert.alert("Clear watch history?", "This also forgets where you left off in each video.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: lib.clearHistory },
    ]);

  const confirmRemove = (item: HistoryItem) =>
    Alert.alert("Remove from history?", item.title || "This video", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => lib.removeFromHistory(item.id) },
    ]);

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <IconButton
          icon="arrow-back"
          label="Back"
          onPress={() => {
            if (searching) {
              setSearching(false);
              setQuery("");
            } else nav.pop();
          }}
        />
        {searching ? (
          <View style={s.field}>
            <TextInput
              ref={input}
              value={query}
              onChangeText={setQuery}
              autoFocus
              placeholder="Search watch history"
              placeholderTextColor={colors.muted}
              returnKeyType="search"
              style={s.input}
              accessibilityLabel="Search watch history"
            />
            {!!query && (
              <IconButton icon="close" label="Clear" size={20} onPress={() => setQuery("")} />
            )}
          </View>
        ) : (
          <>
            <Text style={s.title}>History</Text>
            {lib.history.length > 0 && (
              <>
                <IconButton icon="search" label="Search history" onPress={() => setSearching(true)} />
                <IconButton icon="trash-outline" label="Clear all history" onPress={clearAll} />
              </>
            )}
          </>
        )}
      </View>

      <FlashList
        data={rows}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.type}
        stickyHeaderIndices={stickies}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={s.content}
        renderItem={({ item: row }) =>
          row.type === "header" ? (
            <Text style={s.section}>{row.title}</Text>
          ) : (
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <VideoCard
                video={row.item}
                variant="row"
                progress={watchedFraction(row.item.id)}
                onPress={(v) => nav.openVideo(v.id, v)}
                onLongPress={() => confirmRemove(row.item)}
                onMore={onMore}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${row.item.title} from history`}
              onPress={() => lib.removeFromHistory(row.item.id)}
              hitSlop={8}
              style={({ pressed }) => [s.remove, pressed && { opacity: 0.5 }]}
            >
              <Text style={s.removeText}>✕</Text>
            </Pressable>
          </View>
          )
        }
        ListEmptyComponent={
          query ? (
            <StateView icon="search" title="No matches" message={`Nothing in your history matches “${query}”.`} />
          ) : (
            <StateView
              icon="time-outline"
              title="No watch history"
              message="Videos you watch will appear here. History is stored only on this device."
              action="Explore videos"
              onAction={() => nav.setTab("home")}
            />
          )
        }
        ListFooterComponent={
          lib.history.length ? (
            <Text style={s.footer}>
              {lib.history.length} video{lib.history.length === 1 ? "" : "s"} · stored only on this device
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: "row", alignItems: "center", height: 56, paddingHorizontal: 4, gap: 4 },
  title: { flex: 1, color: colors.text, fontSize: 20, fontWeight: "700", marginLeft: 8 },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    paddingLeft: 16,
    marginRight: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
  content: { paddingBottom: 32 },
  section: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  row: { flexDirection: "row", alignItems: "flex-start" },
  remove: { width: 40, height: 40, alignItems: "center", justifyContent: "center", marginTop: 4 },
  removeText: { color: colors.muted, fontSize: 16 },
  footer: { color: colors.subtle, fontSize: 12, textAlign: "center", marginTop: 20 },
});
