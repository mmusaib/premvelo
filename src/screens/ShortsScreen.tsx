import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { ShortItem } from "../api/normalize";
import { shortsMix, type Seeds, type ShortsBatch } from "../api/feed";
import { AppBar } from "../components/AppBar";
import { ShortsPager } from "../components/ShortsPager";
import { IconButton, Spinner, StateView } from "../components/ui";
import { isHiddenVideo } from "../store/hidden";
import { useLibrary } from "../store/library";
import { hasSeenShort, markShortSeen, seenShortsLoaded } from "../store/seenShorts";

type Next = ShortsBatch["next"];

/** Shorts tab: endless vertical feed. Also used for a shelf opened from a feed. */
export function ShortsScreen({
  active,
  items: initialItems,
  initialIndex = 0,
  onBack,
}: {
  active: boolean;
  items?: ShortItem[];
  initialIndex?: number;
  onBack?: () => void;
}) {
  const [items, setItems] = useState<ShortItem[]>(initialItems ?? []);
  const [loading, setLoading] = useState(!initialItems);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const next = useRef<Next>(undefined);
  const seen = useRef(new Set((initialItems ?? []).map((i) => i.id)));
  const lib = useLibrary();
  // Latest history at load time (for interest-based Shorts), without reloading.
  const seeds = useRef<Seeds>({ history: [], subscriptions: [] });
  seeds.current = { history: lib.history, subscriptions: lib.subscriptions };

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const append = (list: ShortItem[]) => {
    const fresh = list.filter((i) => !seen.current.has(i.id) && !isHiddenVideo(i.id));
    fresh.forEach((i) => seen.current.add(i.id));
    setItems((cur) => [...cur, ...fresh]);
  };

  useEffect(() => {
    // A shelf opened from a feed continues with a general Shorts feed.
    let cancelled = false;
    if (!initialItems) setLoading(true);
    setError(false);
    seenShortsLoaded
      .then(() => shortsMix(seeds.current, hasSeenShort))
      .then((page) => {
        if (cancelled) return;
        next.current = page.next;
        append(page.items);
      })
      .catch(() => !cancelled && !initialItems && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const loadMore = useCallback(() => {
    const more = next.current;
    if (!more) return;
    next.current = undefined;
    more()
      .then((page) => {
        next.current = page.next;
        append(page.items);
      })
      .catch(() => {
        next.current = more;
      });
  }, []);

  return (
    <View style={s.root}>
      {loading ? (
        <View style={s.center}>
          <Spinner />
        </View>
      ) : error ? (
        <StateView
          icon="cloud-offline-outline"
          title="Couldn’t load Shorts"
          message="Check your connection and try again."
          action="Retry"
          onAction={() => setAttempt((a) => a + 1)}
        />
      ) : (
        <ShortsPager
          items={items}
          initialIndex={initialIndex}
          active={active}
          onEndReached={loadMore}
          onIndexChange={(i) => {
            const item = itemsRef.current[i];
            if (item) markShortSeen(item.id);
          }}
        />
      )}
      <AppBar
        transparent
        left={
          onBack ? (
            <View style={{ marginLeft: -8 }}>
              <IconButton icon="arrow-back" label="Back" onPress={onBack} color="white" />
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
