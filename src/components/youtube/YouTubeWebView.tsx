import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

// YouTube rejects embeds that don't identify the embedding app ("Video
// unavailable", errors 152/153). For WebViews it asks apps to load the player
// page from an https base URL naming the app, which becomes the iframe's
// referrer and origin. Keep this in sync with app.json's package.
export const APP_ORIGIN = "https://app.premvelo";

// Preferred: host the page on YouTube's own origin. The player iframe is then
// same-origin with the page, so the page can hide YouTube's built-in controls
// (centre play/pause, seek buttons, title bar…) and only the app's controls
// show. If YouTube refuses that (error 152/153), fall back to APP_ORIGIN,
// where the iframe can't be styled and edge overlays are cropped instead.
const ORIGINS = ["https://www.youtube.com", APP_ORIGIN] as const;

/** Pixels of YouTube's frame hidden above and below the visible area (fallback only). */
const CROP = 60;

// Hides everything YouTube draws over the video except captions and ad
// controls (so "Skip ad" stays visible and tappable).
const HIDE_CHROME_CSS =
  ".html5-video-player > :not(.html5-video-container):not(.ytp-caption-window-container)" +
  ":not(.video-ads):not(.ytp-ad-module)" +
  "{display:none!important}" +
  ".ytp-caption-window-container{display:block!important}" +
  "body{background:#000!important}";

/** Player snapshot sent from the page every `tickMs` (while something changed). */
export type PlayerTick = {
  /** -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. */
  state: number;
  time: number;
  duration: number;
  muted: boolean;
  rate: number;
  /** Buffered fraction, 0–1. */
  loaded: number;
  /** Video the snapshot belongs to (changes after `load`). */
  videoId: string;
  /** A YouTube ad is playing (same-origin mode only). */
  ad: boolean;
};

export type CaptionTrack = { code: string; name: string };
export type CaptionsState = { on: boolean; lang: string | null; tracks: CaptionTrack[] };

/** Quality levels use YouTube's names: hd2160, hd1440, hd1080, hd720, large, medium, small, tiny, auto. */
export type QualityState = { levels: string[]; current: string; preferred: string };

export type YouTubeWebViewHandle = {
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  setRate: (rate: number) => void;
  mute: () => void;
  unmute: () => void;
  /** `null` turns captions off; `""` turns on the default track. */
  captions: (lang: string | null) => void;
  /** Pick a quality level, or "auto". Only works when `onQuality` reports levels. */
  setQuality: (level: string) => void;
  /** Switch to another video in the same player (no page reload). */
  load: (id: string, start?: number) => void;
};

function html(id: string, start: number, loop: boolean, origin: string, quality: string, tickMs: number) {
  const sameOrigin = origin !== APP_ORIGIN;
  const crop = sameOrigin ? 0 : CROP;
  const vars = {
    autoplay: 1,
    playsinline: 1,
    controls: 0,
    rel: 0,
    iv_load_policy: 3,
    fs: 0,
    disablekb: 1,
    enablejsapi: 1,
    cc_load_policy: 0,
    origin,
    ...(start > 0 ? { start: Math.floor(start) } : {}),
  };
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  /* In fallback mode the frame is taller than the screen so YouTube's edge
     overlays (title bar, watermark) sit off-screen; only black bars are
     cropped because the video stays centred at its own aspect ratio. */
  #player, iframe {
    position: fixed; left: 0; width: 100vw; border: 0;
    top: -${crop}px; height: calc(100vh + ${crop * 2}px);
  }
</style>
</head>
<body>
<div id="player"></div>
<script>
  var post = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var player, want = true, started = false, last = '', loop = ${loop ? "true" : "false"};
  var current = ${JSON.stringify(id)}, fallbackTimer = null;
  // After load(), report "unstarted" until the player has actually switched
  // videos, so the old video's "playing" state isn't credited to the new one.
  var switching = false;
  // If sound-on autoplay is blocked, retry muted (always allowed). A video
  // that is still loading (buffering) isn't blocked, so keep waiting for it
  // instead of muting it.
  function scheduleMutedFallback() {
    clearTimeout(fallbackTimer);
    var waited = 0;
    function check() {
      if (started || !want || !player || !player.getPlayerState) return;
      var st = player.getPlayerState();
      if (st === 1) return;
      if (st === 3 && waited < 8000) { waited += 500; fallbackTimer = setTimeout(check, 500); return; }
      player.mute(); player.playVideo();
    }
    fallbackTimer = setTimeout(check, 1500);
  }
  var hideChrome = ${sameOrigin ? "true" : "false"}, chromeReported = false;
  // Injects (or removes) the style that hides YouTube's own controls inside
  // the same-origin player iframe. Re-run periodically: the iframe document
  // can be replaced while loading.
  function applyChrome() {
    var ok = false;
    try {
      var frame = document.querySelector('iframe');
      var d = frame && frame.contentDocument;
      if (d && d.head) {
        var st = d.getElementById('premvelo-hide');
        if (!st) {
          st = d.createElement('style');
          st.id = 'premvelo-hide';
          st.textContent = ${JSON.stringify(HIDE_CHROME_CSS)};
          d.head.appendChild(st);
        }
        st.disabled = !hideChrome;
        ok = true;
      }
    } catch (e) {}
    if (!chromeReported && ok) { chromeReported = true; post({ t: 'chrome', hidden: hideChrome }); }
    return ok;
  }
  // Check often until the style is in and playback has started, then rarely.
  function chromeLoop() {
    var ok = applyChrome();
    setTimeout(chromeLoop, ok && started ? 3000 : 400);
  }
  if (hideChrome) chromeLoop();
  function tracks() {
    try {
      return (player.getOption('captions', 'tracklist') || []).map(function (t) {
        return { code: t.languageCode, name: t.displayName || t.languageName || t.languageCode };
      });
    } catch (e) { return []; }
  }
  function ccState(on) {
    var track = {};
    try { track = player.getOption('captions', 'track') || {}; } catch (e) {}
    post({ t: 'cc', on: on, lang: track.languageCode || null, tracks: tracks() });
  }
  window.__cmd = function (c, arg) {
    if (c === 'interval') { setTickInterval(arg); return; }
    if (!player || !player.playVideo) return;
    if (c === 'play') { want = true; player.playVideo(); }
    else if (c === 'pause') { want = false; player.pauseVideo(); }
    else if (c === 'seek') { player.seekTo(arg, true); }
    else if (c === 'rate') { player.setPlaybackRate(arg); }
    else if (c === 'mute') { player.mute(); }
    else if (c === 'unmute') { player.unMute(); player.setVolume(100); }
    else if (c === 'native') { hideChrome = !arg; applyChrome(); }
    else if (c === 'quality') { qualityPref = arg || 'auto'; applyQuality(); }
    else if (c === 'load') {
      started = false; want = true; current = arg.id; switching = true;
      player.loadVideoById({ videoId: arg.id, startSeconds: arg.start || 0 });
      scheduleMutedFallback();
    }
    else if (c === 'cc') {
      if (arg === null) { player.unloadModule('captions'); ccState(false); }
      else {
        player.loadModule('captions');
        if (arg) player.setOption('captions', 'track', { languageCode: arg });
        setTimeout(function () { ccState(true); }, 800);
      }
    }
    tick(true);
  };
  // Quality: the public API's setPlaybackQuality is a no-op, but the internal
  // player inside the same-origin iframe still supports it.
  var qualityPref = ${JSON.stringify(quality || "auto")}, lastQuality = '';
  function internal() {
    try {
      var frame = document.querySelector('iframe');
      var mp = frame && frame.contentDocument && frame.contentDocument.getElementById('movie_player');
      return mp && mp.getAvailableQualityLevels ? mp : null;
    } catch (e) { return null; }
  }
  function applyQuality() {
    var mp = internal();
    if (!mp) return;
    var levels = mp.getAvailableQualityLevels() || [];
    var q = qualityPref;
    if (q !== 'auto' && levels.indexOf(q) < 0) {
      // Preferred level missing: use the best available level below it.
      var order = ['hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
      var from = order.indexOf(q);
      q = 'auto';
      for (var i = Math.max(0, from); i < order.length; i++) if (levels.indexOf(order[i]) >= 0) { q = order[i]; break; }
    }
    try {
      if (mp.setPlaybackQualityRange) mp.setPlaybackQualityRange(q, q);
      if (mp.setPlaybackQuality) mp.setPlaybackQuality(q);
    } catch (e) {}
    reportQuality(true);
  }
  function reportQuality(force) {
    var mp = internal();
    if (!mp) return;
    var levels = (mp.getAvailableQualityLevels() || []).filter(function (l) { return l !== 'auto'; });
    if (!levels.length) return;
    var m = { t: 'quality', levels: levels, current: mp.getPlaybackQuality(), preferred: qualityPref };
    var key = JSON.stringify(m);
    if (force || key !== lastQuality) {
      var first = !lastQuality;
      lastQuality = key;
      post(m);
      if (first && qualityPref !== 'auto') applyQuality();
    }
  }
  function adShowing() {
    try {
      var frame = document.querySelector('iframe');
      var mp = frame && frame.contentDocument && frame.contentDocument.getElementById('movie_player');
      return !!(mp && mp.classList && (mp.classList.contains('ad-showing') || mp.classList.contains('ad-interrupting')));
    } catch (e) { return false; }
  }
  function tick(force) {
    reportQuality(false);
    if (!player || !player.getPlayerState) return;
    var m = {
      t: 'tick',
      state: switching ? -1 : player.getPlayerState(),
      time: Math.round((player.getCurrentTime() || 0) * 10) / 10,
      duration: Math.round((player.getDuration() || 0) * 10) / 10,
      muted: player.isMuted(),
      rate: player.getPlaybackRate(),
      loaded: Math.round((player.getVideoLoadedFraction() || 0) * 100) / 100,
      id: current,
      ad: adShowing()
    };
    var key = JSON.stringify(m);
    if (force || key !== last) { last = key; post(m); }
  }
  var tickMs = ${Math.max(100, tickMs)}, tickTimer = null;
  function setTickInterval(ms) {
    tickMs = ms || 250;
    if (tickTimer) { clearInterval(tickTimer); tickTimer = setInterval(tick, tickMs); }
  }
  function onYouTubeIframeAPIReady() {
    player = new YT.Player('player', {
      width: '100%',
      height: '100%',
      videoId: '${id}',
      host: 'https://www.youtube.com',
      playerVars: ${JSON.stringify(vars)},
      events: {
        onReady: function (e) {
          post({ t: 'ready', rates: e.target.getAvailablePlaybackRates() });
          e.target.playVideo();
          scheduleMutedFallback();
          tickTimer = setInterval(tick, tickMs);
        },
        onPlaybackQualityChange: function () { reportQuality(true); },
        onStateChange: function (e) {
          if (switching && e.data !== 1) switching = false;
          if (switching) return;
          if (e.data === 1) started = true;
          if (e.data === 0 && loop) { e.target.seekTo(0, true); e.target.playVideo(); }
          tick(true);
        },
        onApiChange: function () { ccState(true); },
        onError: function (e) { post({ t: 'error', code: e.data, id: current }); }
      }
    });
  }
  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  tag.onerror = function () { post({ t: 'error', code: 'api' }); };
  document.head.appendChild(tag);
</script>
</body>
</html>`;
}

/**
 * YouTube's official iframe player in a full-size WebView page, without
 * YouTube's controls. Draw your own controls on top and drive it via `ref`.
 */
export function YouTubeWebView({
  id,
  start = 0,
  loop = false,
  interactive = false,
  onReady,
  onTick,
  onCaptions,
  onQuality,
  quality = "auto",
  onError,
  onLink,
  tickMs = 250,
  ref,
}: {
  id: string;
  start?: number;
  loop?: boolean;
  /** Let touches reach YouTube's own player (fallback when autoplay fails). */
  interactive?: boolean;
  onReady?: (info: { rates: number[] }) => void;
  onTick?: (tick: PlayerTick) => void;
  onCaptions?: (state: CaptionsState) => void;
  /** Reported once quality levels are known (same-origin mode only). */
  onQuality?: (state: QualityState) => void;
  /** Quality to apply when the video loads ("auto" by default). */
  quality?: string;
  onError?: (code: string, videoId: string) => void;
  /** A link the player tried to open (e.g. title or end screen). */
  onLink?: (url: string) => void;
  /** How often the page reports progress. Slower = less work on low-end phones. */
  tickMs?: number;
  ref?: Ref<YouTubeWebViewHandle>;
}) {
  const web = useRef<WebView<object>>(null);
  const [originIndex, setOriginIndex] = useState(0);
  const origin = ORIGINS[originIndex];
  const cmd = (c: string, arg?: unknown) =>
    web.current?.injectJavaScript(
      `window.__cmd && window.__cmd(${JSON.stringify(c)}, ${JSON.stringify(arg ?? null)}); true;`,
    );
  // Only rebuild the page when the video changes, not when `start` updates.
  const source = useMemo(
    () => ({ html: html(id, start, loop, origin, quality, tickMs), baseUrl: origin }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, loop, origin],
  );

  useEffect(() => {
    cmd("interval", tickMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickMs]);

  // In the manual fallback, YouTube's own play button must be visible.
  useEffect(() => {
    cmd("native", interactive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  useImperativeHandle(ref, () => ({
    play: () => cmd("play"),
    pause: () => cmd("pause"),
    seek: (s) => cmd("seek", s),
    setRate: (r) => cmd("rate", r),
    mute: () => cmd("mute"),
    unmute: () => cmd("unmute"),
    captions: (lang) => cmd("cc", lang),
    setQuality: (level) => cmd("quality", level),
    load: (videoId, start = 0) => cmd("load", { id: videoId, start }),
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={interactive ? "auto" : "none"}>
      <WebView<object>
        key={origin}
        ref={web}
        source={source}
        style={s.web}
        containerStyle={s.web}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(req) => {
          if (
            req.isTopFrame === false ||
            req.url === "about:blank" ||
            // Only the player page itself — not other pages on the origin.
            req.url === origin ||
            req.url === `${origin}/` ||
            req.url.startsWith("data:")
          )
            return true;
          // Keep the player in place; let the app decide what to do.
          onLink?.(req.url);
          return false;
        }}
        onMessage={(e) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m.t === "tick")
              onTick?.({
                state: m.state,
                time: m.time,
                duration: m.duration,
                muted: !!m.muted,
                rate: m.rate || 1,
                loaded: m.loaded || 0,
                videoId: String(m.id ?? id),
                ad: !!m.ad,
              });
            else if (m.t === "ready") onReady?.({ rates: Array.isArray(m.rates) ? m.rates : [] });
            else if (m.t === "quality")
              onQuality?.({
                levels: Array.isArray(m.levels) ? m.levels : [],
                current: String(m.current ?? "auto"),
                preferred: String(m.preferred ?? "auto"),
              });
            else if (m.t === "cc")
              onCaptions?.({ on: !!m.on, lang: m.lang ?? null, tracks: m.tracks ?? [] });
            else if (m.t === "error") {
              const code = String(m.code ?? "");
              // YouTube refused the youtube.com-hosted page: use the fallback.
              if ((code === "152" || code === "153") && originIndex < ORIGINS.length - 1)
                setOriginIndex((i) => i + 1);
              else onError?.(code, String(m.id ?? id));
            }
          } catch {
            // ignore malformed messages
          }
        }}
        onError={() => onError?.("load", id)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  web: { flex: 1, backgroundColor: "#000" },
});
