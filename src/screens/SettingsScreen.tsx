import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { CATEGORY_LABELS, SPONSOR_CATEGORIES } from "../api/sponsorblock";
import { toast } from "../components/Sheet";
import { IconButton, SectionHeader, type IconName } from "../components/ui";
import { useNav } from "../navigation";
import { exportBackup, importBackup, pickSubscriptionExport } from "../store/backup";
import { clearFeedCache } from "../store/feedCache";
import { clearHidden, unhide, useHiddenEntries } from "../store/hidden";
import { useLibrary } from "../store/library";
import { setPref, usePrefs } from "../store/preferences";
import { colors, radius } from "../theme";

function Row({
  icon,
  title,
  subtitle,
  onPress,
  right,
  busy,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress || busy}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surface }, busy && { opacity: 0.5 }]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {!!subtitle && <Text style={s.rowSub}>{subtitle}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const lib = useLibrary();
  const prefs = usePrefs();
  const hidden = useHiddenEntries();
  const [busy, setBusy] = useState<string | null>(null);

  const task = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      Alert.alert("Couldn’t finish", errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleCategory = (c: string) =>
    setPref(
      "sponsorCategories",
      prefs.sponsorCategories.includes(c)
        ? prefs.sponsorCategories.filter((x) => x !== c)
        : [...prefs.sponsorCategories, c],
    );

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <IconButton icon="arrow-back" label="Back" onPress={nav.pop} />
        <Text style={s.title}>Settings</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}>
        <SectionHeader title="Playback" />
        <Row
          icon="leaf-outline"
          title="Data saver"
          subtitle="Plays at 480p at most and loads less in the background. Recommended on slow networks and older phones."
          right={
            <Switch
              value={prefs.dataSaver}
              onValueChange={(v) => setPref("dataSaver", v)}
              trackColor={{ true: colors.accent, false: colors.surfaceRaised }}
              thumbColor="white"
            />
          }
        />

        <SectionHeader title="SponsorBlock" />
        <Row
          icon="play-skip-forward-outline"
          title="Skip sponsored segments"
          subtitle="Uses SponsorBlock’s community data. Only a short hash prefix of the video id is sent."
          right={
            <Switch
              value={prefs.sponsorBlock}
              onValueChange={(v) => setPref("sponsorBlock", v)}
              trackColor={{ true: colors.accent, false: colors.surfaceRaised }}
              thumbColor="white"
            />
          }
        />
        {prefs.sponsorBlock && (
          <View style={s.chips}>
            {SPONSOR_CATEGORIES.map((c) => {
              const on = prefs.sponsorCategories.includes(c);
              return (
                <Pressable
                  key={c}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggleCategory(c)}
                  style={[s.chip, on && s.chipOn]}
                >
                  {on && <Ionicons name="checkmark" size={14} color={colors.inverse} />}
                  <Text style={[s.chipText, on && s.chipTextOn]}>{CATEGORY_LABELS[c] ?? c}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <SectionHeader title="Your data" />
        <Row
          icon="cloud-upload-outline"
          title="Back up"
          subtitle="Save history, subscriptions, playlists and settings to a file."
          busy={busy === "export"}
          onPress={() => void task("export", exportBackup)}
        />
        <Row
          icon="cloud-download-outline"
          title="Restore from backup"
          subtitle="Merges a backup file into what’s on this device."
          busy={busy === "import"}
          onPress={() =>
            void task("import", async () => {
              const res = await importBackup();
              if (res) toast(`Restored ${res.rows} items`);
            })
          }
        />
        <Row
          icon="people-outline"
          title="Import subscriptions"
          subtitle="From Google Takeout (subscriptions.csv), NewPipe or an OPML file."
          busy={busy === "subs"}
          onPress={() =>
            void task("subs", async () => {
              const channels = await pickSubscriptionExport();
              if (!channels) return;
              if (!channels.length) {
                Alert.alert("No channels found", "Choose the subscriptions.csv file from Google Takeout (YouTube and YouTube Music › subscriptions).");
                return;
              }
              const added = lib.importSubscriptions(channels.map((c) => ({ id: c.id, name: c.name })));
              toast(added ? `Imported ${added} channel${added === 1 ? "" : "s"}` : "You’re already subscribed to all of them");
            })
          }
        />
        <Row
          icon="trash-bin-outline"
          title="Clear image and feed cache"
          subtitle="Frees storage. Thumbnails and feeds load again from the network."
          onPress={() => {
            clearFeedCache();
            void Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]).finally(() => toast("Cache cleared"));
          }}
        />

        <SectionHeader
          title="Hidden from feeds"
          right={
            hidden.length ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={clearHidden}>
                <Text style={s.link}>Clear all</Text>
              </Pressable>
            ) : null
          }
        />
        {hidden.length ? (
          hidden.slice(0, 100).map((h) => (
            <Row
              key={`${h.kind}:${h.id}`}
              icon={h.kind === "channel" ? "person-remove-outline" : "eye-off-outline"}
              title={h.label || (h.kind === "channel" ? "Channel" : "Video")}
              subtitle={h.kind === "channel" ? "Channel" : "Video"}
              right={<IconButton icon="close" label="Show again" size={20} onPress={() => unhide(h.kind, h.id)} />}
            />
          ))
        ) : (
          <Text style={s.empty}>Use “Not interested” or “Don’t recommend channel” in a video’s ⋮ menu.</Text>
        )}

        <Text style={s.footer}>Everything is stored only on this device.</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: "row", alignItems: "center", height: 56, paddingHorizontal: 4, gap: 4 },
  title: { flex: 1, color: colors.text, fontSize: 20, fontWeight: "700", marginLeft: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 12 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "500" },
  rowSub: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  chipTextOn: { color: colors.inverse },
  link: { color: "#3ea6ff", fontSize: 14, fontWeight: "600" },
  empty: { color: colors.muted, fontSize: 13, paddingHorizontal: 16, lineHeight: 18 },
  footer: { color: colors.subtle, fontSize: 12, textAlign: "center", marginTop: 24 },
});
