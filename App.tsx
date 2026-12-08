import { useEffect, useRef, useState } from "react";
import { BackHandler, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { OverlayProvider } from "./src/components/overlays";
import { ToastHost } from "./src/components/Sheet";
import { TabBar } from "./src/components/TabBar";
import { NavigationProvider, useNav, type Route, type Tab } from "./src/navigation";
import { ChannelScreen } from "./src/screens/ChannelScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PlaylistScreen } from "./src/screens/PlaylistScreen";
import { SearchScreen } from "./src/screens/SearchScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ShortsScreen } from "./src/screens/ShortsScreen";
import { SubscriptionsScreen } from "./src/screens/SubscriptionsScreen";
import { MINI_HEIGHT, WatchScreen } from "./src/screens/WatchScreen";
import { YouScreen } from "./src/screens/YouScreen";
import { LibraryProvider, useLibrary } from "./src/store/library";
import { colors, radius } from "./src/theme";

// Keep the splash screen up until saved data has loaded (never longer than 3 s).
void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 250 });
const hideSplash = () => void SplashScreen.hideAsync().catch(() => {});
setTimeout(hideSplash, 3000);

/** The Shorts tab holds a video player; free it this long after leaving. */
const SHORTS_RELEASE_MS = 30000;
const TAB_BAR_HEIGHT = 52;

function StackScreen({ route }: { route: Route }) {
  const nav = useNav();
  switch (route.name) {
    case "search":
      return <SearchScreen initialQuery={route.query} />;
    case "channel":
      return <ChannelScreen id={route.id} title={route.title} avatar={route.avatar} />;
    case "history":
      return <HistoryScreen />;
    case "playlist":
      return <PlaylistScreen id={route.id} />;
    case "settings":
      return <SettingsScreen />;
    case "shorts":
      return <ShortsScreen active items={route.items} initialIndex={route.index} onBack={nav.pop} />;
  }
}

function Shell() {
  const nav = useNav();
  const { ready } = useLibrary();
  useEffect(() => {
    if (ready) hideSplash();
  }, [ready]);
  const insets = useSafeAreaInsets();
  // Tabs mount on first visit and then stay mounted to keep scroll position
  // (except Shorts, whose player is released a while after leaving).
  const [visited, setVisited] = useState<Set<Tab>>(new Set(["home"]));
  useEffect(() => {
    setVisited((v) => (v.has(nav.tab) ? v : new Set(v).add(nav.tab)));
    if (nav.tab === "shorts") return;
    const timer = setTimeout(
      () =>
        setVisited((v) => {
          if (!v.has("shorts")) return v;
          const next = new Set(v);
          next.delete("shorts");
          return next;
        }),
      SHORTS_RELEASE_MS,
    );
    return () => clearTimeout(timer);
  }, [nav.tab]);

  // Registered once so screen-level handlers (e.g. the watch page), which
  // register later, always take priority.
  const navRef = useRef(nav);
  navRef.current = nav;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const n = navRef.current;
      if (n.stack.length) {
        n.pop();
        return true;
      }
      if (n.tab !== "home") {
        n.setTab("home");
        return true;
      }
      if (n.player) {
        n.closePlayer();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const top = nav.stack[nav.stack.length - 1];
  const shortsOnScreen = top ? top.name === "shorts" : nav.tab === "shorts";
  const tabs: [Tab, React.ReactNode][] = [
    ["home", <HomeScreen />],
    ["shorts", <ShortsScreen active={nav.tab === "shorts" && !top && !(nav.player && !nav.minimized)} />],
    ["subscriptions", <SubscriptionsScreen />],
    ["you", <YouScreen />],
  ];

  const tabBarHeight = TAB_BAR_HEIGHT + Math.max(insets.bottom, 4);
  const miniBottom = top ? insets.bottom + 8 : tabBarHeight + 6;
  const miniVisible = !!nav.player && nav.minimized && !shortsOnScreen;
  const player = nav.player;

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />
      <View style={s.flex}>
        {tabs.map(([key, screen]) =>
          visited.has(key) ? (
            <View key={key} style={[s.flex, nav.tab !== key && s.hidden]}>
              {screen}
            </View>
          ) : null,
        )}
      </View>
      <TabBar />
      {top && (
        <View style={[StyleSheet.absoluteFill, s.stack]}>
          <StackScreen key={`${nav.stack.length}:${top.name}`} route={top} />
        </View>
      )}
      {player && (
        <View
          style={
            nav.minimized
              ? [s.mini, { bottom: miniBottom, left: 8 + insets.left, right: 8 + insets.right }, !miniVisible && s.hidden]
              : [StyleSheet.absoluteFill, s.full]
          }
        >
          <WatchScreen
            key={player.key}
            id={player.id}
            start={player.start}
            preview={player.preview}
            queue={player.queue}
            minimized={nav.minimized}
            suspended={nav.minimized && !miniVisible}
          />
        </View>
      )}
      <ToastHost bottom={(miniVisible ? miniBottom + MINI_HEIGHT : top ? insets.bottom : tabBarHeight) + 12} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <NavigationProvider>
          <OverlayProvider>
            <Shell />
          </OverlayProvider>
        </NavigationProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  hidden: { display: "none" },
  stack: { backgroundColor: colors.background, zIndex: 20 },
  full: { zIndex: 30, backgroundColor: colors.background },
  mini: {
    position: "absolute",
    height: MINI_HEIGHT,
    zIndex: 25,
    elevation: 8,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
});
