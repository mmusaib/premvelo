// App-wide sheets, rendered once: the video "⋮" menu, "Save to playlist" and
// a text prompt. Screens open them through useOverlays(); the functions are
// stable, so list items can take them without breaking memoization.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { VideoItem } from "../api/normalize";
import { useNav } from "../navigation";
import { hide, unhide } from "../store/hidden";
import {
  WATCH_LATER,
  createPlaylist,
  inPlaylist,
  togglePlaylist,
  usePlaylists,
} from "../store/playlists";
import { colors, radius } from "../theme";
import { Sheet, SheetRow, toast } from "./Sheet";

type PromptOptions = {
  title: string;
  initial?: string;
  placeholder?: string;
  confirm?: string;
  onSubmit: (value: string) => void;
};

type Overlays = {
  /** Opens the per-video menu. `extra` adds screen-specific rows on top. */
  videoMenu: (video: VideoItem, extra?: MenuAction[]) => void;
  saveTo: (video: VideoItem) => void;
  prompt: (options: PromptOptions) => void;
};

export type MenuAction = { icon: React.ComponentProps<typeof SheetRow>["icon"]; label: string; onPress: () => void; destructive?: boolean };

const Ctx = createContext<Overlays | null>(null);

export function useOverlays(): Overlays {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useOverlays must be used inside OverlayProvider");
  return ctx;
}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function shareVideo(id: string, title?: string) {
  const url = watchUrl(id);
  void Share.share(
    Platform.OS === "ios" ? { url } : { message: title ? `${title}\n${url}` : url },
  ).catch(() => {});
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{ video: VideoItem; extra?: MenuAction[] } | null>(null);
  const [save, setSave] = useState<VideoItem | null>(null);
  const [prompt, setPrompt] = useState<PromptOptions | null>(null);

  const videoMenu = useCallback((video: VideoItem, extra?: MenuAction[]) => setMenu({ video, extra }), []);
  const saveTo = useCallback((video: VideoItem) => setSave(video), []);
  const openPrompt = useCallback((o: PromptOptions) => setPrompt(o), []);
  const value = useMemo(() => ({ videoMenu, saveTo, prompt: openPrompt }), [videoMenu, saveTo, openPrompt]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <VideoMenu
        state={menu}
        onClose={() => setMenu(null)}
        onSave={(v) => {
          setMenu(null);
          setSave(v);
        }}
      />
      <SaveSheet video={save} onClose={() => setSave(null)} onNew={openPrompt} />
      <PromptSheet options={prompt} onClose={() => setPrompt(null)} />
    </Ctx.Provider>
  );
}

function VideoMenu({
  state,
  onClose,
  onSave,
}: {
  state: { video: VideoItem; extra?: MenuAction[] } | null;
  onClose: () => void;
  onSave: (v: VideoItem) => void;
}) {
  const nav = useNav();
  usePlaylists(); // re-render when Watch later changes
  const v = state?.video;
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet visible={!!v} onClose={onClose}>
      {v && (
        <ScrollView>
          {!!v.title && (
            <Text style={s.menuTitle} numberOfLines={2}>
              {v.title}
            </Text>
          )}
          {state?.extra?.map((a) => (
            <SheetRow key={a.label} icon={a.icon} label={a.label} destructive={a.destructive} onPress={run(a.onPress)} />
          ))}
          <SheetRow icon="play-outline" label="Play" onPress={run(() => nav.openVideo(v.id, v))} />
          <SheetRow
            icon={inPlaylist(WATCH_LATER, v.id) ? "time" : "time-outline"}
            label={inPlaylist(WATCH_LATER, v.id) ? "Remove from Watch later" : "Save to Watch later"}
            onPress={run(() => {
              const added = togglePlaylist(WATCH_LATER, v);
              toast(added ? "Saved to Watch later" : "Removed from Watch later");
            })}
          />
          <SheetRow icon="bookmark-outline" label="Save to playlist" onPress={() => onSave(v)} />
          <SheetRow icon="share-social-outline" label="Share" onPress={run(() => shareVideo(v.id, v.title))} />
          <SheetRow
            icon="ban-outline"
            label="Not interested"
            onPress={run(() => {
              hide("video", v.id, v.title);
              toast("Video removed from your feeds", "Undo", () => unhide("video", v.id));
            })}
          />
          {!!v.channelId && (
            <SheetRow
              icon="remove-circle-outline"
              label={`Don't recommend ${v.channel ?? "this channel"}`}
              onPress={run(() => {
                hide("channel", v.channelId!, v.channel);
                toast("We won't show you this channel", "Undo", () => unhide("channel", v.channelId!));
              })}
            />
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}

function SaveSheet({
  video,
  onClose,
  onNew,
}: {
  video: VideoItem | null;
  onClose: () => void;
  onNew: (o: PromptOptions) => void;
}) {
  const playlists = usePlaylists().filter((p) => p.id !== "liked");
  return (
    <Sheet visible={!!video} onClose={onClose} title="Save video to…">
      {video && (
        <ScrollView>
          {playlists.map((p) => {
            const on = inPlaylist(p.id, video.id);
            return (
              <SheetRow
                key={p.id}
                icon={p.id === WATCH_LATER ? "time-outline" : "list"}
                label={p.name}
                onPress={() => togglePlaylist(p.id, video)}
                right={<Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.text : colors.muted} />}
              />
            );
          })}
          <SheetRow
            icon="add"
            label="New playlist"
            onPress={() => {
              onClose();
              onNew({
                title: "New playlist",
                placeholder: "Playlist name",
                confirm: "Create",
                onSubmit: (name) => {
                  createPlaylist(name, video);
                  toast(`Saved to ${name}`);
                },
              });
            }}
          />
        </ScrollView>
      )}
    </Sheet>
  );
}

function PromptSheet({ options, onClose }: { options: PromptOptions | null; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [shownFor, setShownFor] = useState<PromptOptions | null>(null);
  if (options !== shownFor) {
    setShownFor(options);
    setValue(options?.initial ?? "");
  }
  const submit = () => {
    const v = value.trim();
    if (!v || !options) return;
    onClose();
    options.onSubmit(v);
  };
  return (
    <Sheet visible={!!options} onClose={onClose} title={options?.title}>
      <View style={s.prompt}>
        <TextInput
          value={value}
          onChangeText={setValue}
          autoFocus
          placeholder={options?.placeholder}
          placeholderTextColor={colors.muted}
          onSubmitEditing={submit}
          returnKeyType="done"
          maxLength={100}
          style={s.input}
        />
        <View style={s.promptActions}>
          <Pressable accessibilityRole="button" onPress={onClose} style={s.promptButton}>
            <Text style={s.promptCancel}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!value.trim()}
            onPress={submit}
            style={[s.promptButton, s.promptPrimary, !value.trim() && { opacity: 0.4 }]}
          >
            <Text style={s.promptConfirm}>{options?.confirm ?? "OK"}</Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  menuTitle: { color: colors.muted, fontSize: 13, paddingHorizontal: 16, paddingBottom: 8, lineHeight: 18 },
  prompt: { paddingHorizontal: 16, paddingBottom: 8, gap: 16 },
  input: {
    color: colors.text,
    fontSize: 16,
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
  },
  promptActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  promptButton: { height: 40, paddingHorizontal: 18, borderRadius: radius.pill, justifyContent: "center" },
  promptPrimary: { backgroundColor: colors.text },
  promptCancel: { color: colors.text, fontSize: 14, fontWeight: "600" },
  promptConfirm: { color: colors.inverse, fontSize: 14, fontWeight: "700" },
});
