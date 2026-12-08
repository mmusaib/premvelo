import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { forYouFeed, topicFeed, type Seeds } from "../api/feed";
import { AppBar } from "../components/AppBar";
import { FeedList } from "../components/FeedList";
import { ChipBar } from "../components/ui";
import { usePagedFeed } from "../hooks/usePagedFeed";
import { useLibrary } from "../store/library";
import { colors } from "../theme";

// "For you" is built from your history and subscriptions; the other chips
// sample from several searches per topic (see TOPIC_QUERIES in api/feed.ts).
const CHIPS = [
  { key: "foryou", label: "For you" },
  { key: "music", label: "Music" },
  { key: "gaming", label: "Gaming" },
  { key: "live", label: "Live" },
  { key: "news", label: "News" },
  { key: "podcasts", label: "Podcasts" },
  { key: "sports", label: "Sports" },
  { key: "tech", label: "Tech" },
  { key: "comedy", label: "Comedy" },
  { key: "cooking", label: "Cooking" },
  { key: "learning", label: "Learning" },
] as const;

type ChipKey = (typeof CHIPS)[number]["key"];

export function HomeScreen() {
  const lib = useLibrary();
  const [chip, setChip] = useState<ChipKey>("foryou");

  // Read the latest history/subscriptions at load time without reloading the
  // feed every time you watch something; pull to refresh to update it.
  const seeds = useRef<Seeds>({ history: [], subscriptions: [] });
  seeds.current = { history: lib.history, subscriptions: lib.subscriptions };

  const feed = usePagedFeed(
    // Wait for stored history to load before building "For you".
    `home:${chip}:${chip === "foryou" ? lib.ready : ""}`,
    () =>
      chip === "foryou"
        ? lib.ready
          ? forYouFeed(seeds.current)
          : new Promise(() => {}) // keep the skeleton until storage is ready
        : topicFeed(chip),
    `home:${chip}`,
  );

  return (
    <View style={s.root}>
      <AppBar />
      <FeedList
        feed={feed}
        header={<ChipBar chips={CHIPS} value={chip} onChange={setChip} style={s.chips} />}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  chips: { marginBottom: 8 },
});
