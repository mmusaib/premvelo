import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { search, suggestions, type SearchOptions } from "../api/youtube";
import { Sheet } from "../components/Sheet";
import { FeedList } from "../components/FeedList";
import { ChipBar, IconButton } from "../components/ui";
import { usePagedFeed } from "../hooks/usePagedFeed";
import { useNav } from "../navigation";
import { useLibrary } from "../store/library";
import { colors, radius } from "../theme";
import { parseYouTubeUrl } from "../utils/youtubeUrl";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "video", label: "Videos" },
  { key: "shorts", label: "Shorts" },
  { key: "live", label: "Live" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

type Advanced = Pick<SearchOptions, "upload_date" | "duration" | "prioritize">;

const OPTION_GROUPS: {
  key: keyof Advanced;
  title: string;
  options: { value: string | undefined; label: string }[];
}[] = [
  {
    key: "upload_date",
    title: "Upload date",
    options: [
      { value: undefined, label: "Any time" },
      { value: "today", label: "Today" },
      { value: "week", label: "This week" },
      { value: "month", label: "This month" },
      { value: "year", label: "This year" },
    ],
  },
  {
    key: "duration",
    title: "Duration",
    options: [
      { value: undefined, label: "Any" },
      { value: "under_three_mins", label: "Under 3 minutes" },
      { value: "three_to_twenty_mins", label: "3–20 minutes" },
      { value: "over_twenty_mins", label: "Over 20 minutes" },
    ],
  },
  {
    key: "prioritize",
    title: "Sort by",
    options: [
      { value: undefined, label: "Relevance" },
      { value: "popularity", label: "Popularity" },
    ],
  },
];

function FilterSheet({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: Advanced;
  onChange: (v: Advanced) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Search filters">
      <View style={s.filterBody}>
        {OPTION_GROUPS.map((g) => (
          <View key={g.key} style={{ gap: 8 }}>
            <Text style={s.filterTitle}>{g.title}</Text>
            <View style={s.filterChips}>
              {g.options.map((o) => {
                const on = value[g.key] === o.value;
                return (
                  <Pressable
                    key={o.label}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => onChange({ ...value, [g.key]: o.value })}
                    style={[s.filterChip, on && s.filterChipOn]}
                  >
                    <Text style={[s.filterChipText, on && s.filterChipTextOn]}>{o.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

export function SearchScreen({ initialQuery }: { initialQuery?: string }) {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const lib = useLibrary();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState(initialQuery ?? "");
  const [query, setQuery] = useState(initialQuery ?? "");
  const [editing, setEditing] = useState(!initialQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const [advanced, setAdvanced] = useState<Advanced>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = Object.values(advanced).filter(Boolean).length;
  const [suggested, setSuggested] = useState<string[]>([]);

  const link = parseYouTubeUrl(text);

  useEffect(() => {
    if (!editing || !text.trim() || link) {
      setSuggested([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void suggestions(text).then((list) => !cancelled && setSuggested(list));
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, editing, link]);

  const submit = (value: string) => {
    const q = value.trim();
    if (!q) return;
    const video = parseYouTubeUrl(q);
    Keyboard.dismiss();
    if (video) {
      nav.openVideo(video.id, undefined, video.start);
      return;
    }
    lib.addSearch(q);
    setText(q);
    setQuery(q);
    setEditing(false);
  };

  const feed = usePagedFeed(`search:${filter}:${JSON.stringify(advanced)}:${query}`, () =>
    query
      ? search(query, {
          ...advanced,
          type: filter === "video" || filter === "shorts" ? filter : undefined,
          live: filter === "live" || undefined,
        })
      : Promise.resolve({ entries: [] }),
  );

  const history = text.trim()
    ? lib.searches.filter((h) => h.toLowerCase().startsWith(text.trim().toLowerCase()))
    : lib.searches;
  const rows: { value: string; recent: boolean }[] = [
    ...history.slice(0, text.trim() ? 3 : 12).map((value) => ({ value, recent: true })),
    ...suggested
      .filter((v) => !history.includes(v))
      .map((value) => ({ value, recent: false })),
  ];

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <IconButton icon="arrow-back" label="Back" onPress={nav.pop} />
        <View style={s.field}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            onFocus={() => setEditing(true)}
            onSubmitEditing={() => submit(text)}
            autoFocus={!initialQuery}
            placeholder="Search or paste a link"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            selectTextOnFocus={!editing}
            style={s.input}
            accessibilityLabel="Search YouTube"
          />
          {!!text && (
            <IconButton
              icon="close"
              label="Clear search"
              size={20}
              onPress={() => {
                setText("");
                setEditing(true);
                input.current?.focus();
              }}
            />
          )}
        </View>
      </View>

      {editing ? (
        <FlatList
          data={rows}
          keyExtractor={(r) => `${r.recent}:${r.value}`}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            link ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => submit(text)}
                style={({ pressed }) => [s.linkRow, pressed && s.pressed]}
              >
                <View style={s.linkIcon}>
                  <Ionicons name="play" size={18} color="white" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.linkTitle}>Play this link</Text>
                  <Text style={s.linkUrl} numberOfLines={1}>
                    {link.url}
                  </Text>
                </View>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => submit(item.value)}
              onLongPress={item.recent ? () => lib.removeSearch(item.value) : undefined}
              style={({ pressed }) => [s.suggestion, pressed && s.pressed]}
            >
              <Ionicons
                name={item.recent ? "time-outline" : "search"}
                size={20}
                color={colors.text}
              />
              <Text style={s.suggestionText} numberOfLines={1}>
                {item.value}
              </Text>
              <IconButton
                icon="arrow-up-outline"
                label={`Fill in ${item.value}`}
                size={18}
                style={{ transform: [{ rotate: "-45deg" }] }}
                onPress={() => {
                  setText(item.value + " ");
                  input.current?.focus();
                }}
              />
            </Pressable>
          )}
        />
      ) : (
        <FeedList
          feed={feed}
          header={
            <View style={s.filterRow}>
              <View style={{ flex: 1 }}>
                <ChipBar chips={FILTERS} value={filter} onChange={setFilter} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Search filters${activeFilters ? `, ${activeFilters} active` : ""}`}
                onPress={() => setFiltersOpen(true)}
                style={[s.filterButton, activeFilters > 0 && s.filterChipOn]}
              >
                <Ionicons name="options-outline" size={18} color={activeFilters ? colors.inverse : colors.text} />
                {activeFilters > 0 && <Text style={s.filterChipTextOn}>{activeFilters}</Text>}
              </Pressable>
            </View>
          }
        />
      )}
      <FilterSheet
        visible={filtersOpen}
        value={advanced}
        onChange={setAdvanced}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
    paddingRight: 12,
    height: 56,
  },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    paddingLeft: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
  pressed: { backgroundColor: colors.surface },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 48,
  },
  suggestionText: { flex: 1, color: colors.text, fontSize: 16 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    margin: 12,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 2,
  },
  linkTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  filterRow: { flexDirection: "row", alignItems: "center" },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    marginRight: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  filterBody: { paddingHorizontal: 16, paddingBottom: 12, gap: 18 },
  filterTitle: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  filterChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filterChip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    justifyContent: "center",
  },
  filterChipOn: { backgroundColor: colors.text },
  filterChipText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  filterChipTextOn: { color: colors.inverse, fontSize: 14, fontWeight: "700" },
  linkUrl: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
