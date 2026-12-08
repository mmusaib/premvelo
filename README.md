# YT Prem

An Expo SDK 58 video app with search, a home feed, Shorts, channels, playlists and local subscriptions. Data comes from [youtubei.js](https://github.com/LuanRT/YouTube.js), which talks to YouTube's own InnerTube API, so the app needs no API key and has no daily quota. Playback uses YouTube's official embedded player. Everything runs in Expo Go; no native build is required.

> youtubei.js uses an unofficial API. This is fine for personal use, but it is against YouTube's Terms of Service, and store review will likely reject an app that uses it. YouTube changes the API from time to time. When search or feeds stop working, update the package first: `npm i youtubei.js@latest`.

## Run

```sh
npm install
npm start
```

## Features

- **Home**: "For you" (built from your history and subscriptions) plus topic chips, with infinite scroll and Shorts shelves. The last feed is saved, so Home and Subscriptions show videos instantly on launch while fresh ones load. Fresh results replace them when you're at the top; otherwise a "New videos" button appears.
- **Shorts**: full-screen vertical swipe feed with one shared player. Shorts you've seen are skipped next time.
- **Search**: suggestions and recent searches; All, Videos, Shorts and Live; filters for upload date, duration and sort. Pasting a YouTube link plays it directly.
- **Watch**: app-drawn player controls (±10 s, double-tap seek, progress bar, speed, captions, quality, mute, full screen), resume where you left off, and an "Up next" countdown.
  - **Chapters** appear as gaps in the progress bar, as the current chapter name and as a tappable list under the description.
  - **SponsorBlock** skips sponsor segments automatically, with Undo. Segments show in green on the progress bar. Only a 4-character hash prefix of the video id is sent.
  - **Comments**: a preview card that opens a sheet with Top/Newest, endless scroll and replies.
  - **Like** (saved to Liked videos), **Save** to Watch later or a playlist, Share, and Open in YouTube.
- **Mini player**: going back, or opening a channel, search or another screen, docks the video above the tab bar and it keeps playing. Tap to expand; ✕ to close. It pauses while Shorts are on screen.
- **Playlists**: Watch later, Liked videos and your own playlists, with Play all / Shuffle (plays in order with a Next button), rename, delete and remove.
- **⋮ menu on every video**: Save to Watch later, Save to playlist, Share, **Not interested**, **Don't recommend channel** (both with Undo; manage them in Settings).
- **Settings** (gear on the You tab): Data saver (480p cap, less background loading), SponsorBlock categories, **Back up / Restore** to a JSON file, **Import subscriptions** from Google Takeout `subscriptions.csv`, NewPipe or OPML, clear the image/feed cache, and hidden videos and channels.
- **You**: Play from a link, history (with a full History screen), playlists and subscriptions.

## Performance

Aimed at low-end Android phones too:

- Lists use FlashList (recycled rows) and `expo-image` (disk and memory cache, images decoded at their on-screen size).
- The player page reports progress 4×/s only while controls are visible; 2×/s when hidden, and 1×/s in the mini player. The style check that hides YouTube's controls slows down once playback starts.
- The Shorts tab's player is released 30 s after you leave the tab. Stored data is written one SQLite row at a time on a single queue, and lists are trimmed automatically.
- Release builds enable R8 minify, resource shrinking and PNG crunching (`expo-build-properties` in `app.json`).

## Structure

- `index.ts`: loads the URL polyfill first, because youtubei.js needs a complete `URL`.
- `App.tsx`: providers, tabs, the screen stack, the player layer (full or mini), toasts and the Android back button.
- `src/navigation.tsx`: a small tab-and-stack navigator plus the player state (no native dependencies).
- `src/api/youtube.ts`: the youtubei.js wrapper (search with filters, suggestions, video details with chapters, channels, subscription feed).
- `src/api/feed.ts`: the For you, topic and Shorts feed builders.
- `src/api/comments.ts`, `src/api/sponsorblock.ts`: comments with replies; SponsorBlock lookups.
- `src/api/normalize.ts`: converts YouTube's changing result formats into simple `VideoItem` and `ShortItem` objects.
- `src/store/db.ts`: the SQLite database (`expo-sqlite`): schema, a one-time move from AsyncStorage, an ordered write queue and a reload signal after restore.
- `src/store/`: `library` (history, subscriptions, searches), `playlists`, `hidden`, `positions`, `seenShorts`, `preferences`, `feedCache` and `backup`.
- `src/hooks/usePagedFeed.ts`: paginated loading with the cached-first-page behaviour.
- `src/screens/`: Home, Shorts, Subscriptions, You, Search, Watch, Channel, History, Playlist and Settings.
- `src/components/youtube/YouTubeWebView.tsx`: YouTube's embedded player in a WebView, with commands for play, pause, seek, speed, mute, captions, quality and loading another video.
- `src/components/player/`: `WatchPlayer` (controls, mini mode, SponsorBlock skipping), `SeekBar` (chapters and segments) and `PlayerSettings`.
- `src/components/`: video cards, Shorts shelf and pager, feed list, comments, sheets and toasts (`Sheet`), the shared video menu / Save / prompt sheets (`overlays`), tab bar, app bar and shared UI.
- `src/utils/`: link parsing, chapters, subscription export parsing, SponsorBlock segment lookup and SHA-256.

## Checks

```sh
npm run typecheck
npm test          # parsers, saved YouTube responses, and the SQLite schema
npx expo export --platform android
```
