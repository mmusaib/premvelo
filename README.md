<p align="center">
  <img src="assets/brand-mark.png" width="96" alt="PremVelo logo">
</p>

<h1 align="center">PremVelo</h1>

<p align="center">
  Watch YouTube videos in a lightweight app for Android and iOS, built with Expo.<br>
  No ads in your feeds, sponsor segments skipped, no account, and everything you save stays on your device.
</p>

<p align="center">
  <a href="https://github.com/mmusaib/premvelo/actions/workflows/ci.yml"><img src="https://github.com/mmusaib/premvelo/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/screenshots/demo.gif" width="270" alt="PremVelo demo: home feed, watching a video, mini player, Shorts and search">
</p>

## Screenshots

| Home | Watch | Shorts |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.jpg" width="240" alt="Home feed"> | <img src="docs/screenshots/watch.jpg" width="240" alt="Watch page"> | <img src="docs/screenshots/shorts.jpg" width="240" alt="Shorts"> |
| **Mini player** | **Search** | **You** |
| <img src="docs/screenshots/mini-player.jpg" width="240" alt="Mini player while browsing"> | <img src="docs/screenshots/search.jpg" width="240" alt="Search results with filters"> | <img src="docs/screenshots/playlists.jpg" width="240" alt="History and playlists"> |

## Features

- **Watch YouTube videos** with no ads or promoted items in your feeds and search results, and in-video sponsor segments skipped automatically.
- **Home feed** built from what you watch and subscribe to, plus topic chips (Music, Gaming, News and more). Opens instantly with the last feed while fresh videos load.
- **Shorts**: a full-screen vertical feed that skips Shorts you've already seen.
- **Search** with suggestions, recent searches and filters (type, upload date, duration, sort). Paste a link to play it directly.
- **Player** with its own controls: double-tap to seek, speed, captions, quality, resume where you left off, chapters and an Up next countdown.
- **Mini player** that keeps playing while you browse.
- **SponsorBlock** skips sponsor segments automatically, with Undo.
- **Comments** with replies.
- **Playlists**: Watch later, Liked videos and your own, with Play all and Shuffle.
- **Subscriptions** without a Google account. Import them from Google Takeout, NewPipe or OPML.
- **Not interested** and **Don't recommend channel** to tune your feeds.
- **Backup and restore** of all your data to a single file.
- **Data saver** for slow networks and older phones.

## Download

Get the latest Android APK from the [Releases page](https://github.com/mmusaib/premvelo/releases/latest). Open it on your phone and allow installing from this source when Android asks.

To get updates automatically, add the app to [Obtainium](https://github.com/ImranR98/Obtainium). It checks this repository's releases and offers each new version as an update:

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/mmusaib/premvelo"><img src="https://raw.githubusercontent.com/ImranR98/Obtainium/main/assets/graphics/badge_obtainium.png" height="54" alt="Get it on Obtainium"></a>

Or, in Obtainium, tap **Add app** and paste `https://github.com/mmusaib/premvelo`.

## Getting started

You need Node.js 24 or newer and the [Expo Go](https://expo.dev/go) app on your phone.

```sh
git clone https://github.com/mmusaib/premvelo.git
cd premvelo
npm install
npm start
```

Scan the QR code with Expo Go. The app icon and splash screen only appear in an installed build, for example:

```sh
npx expo run:android
```

## How it works

- Video data (search, feeds, channels, comments) comes from [youtubei.js](https://github.com/LuanRT/YouTube.js), which uses YouTube's internal web API. No API key or quota is needed.
- Playback uses YouTube's official embedded player inside a WebView, with the app drawing its own controls on top. Because it's YouTube's player, some videos may still play YouTube's own video ads; the app keeps the "Skip ad" button working when they do.
- Sponsor segments come from [SponsorBlock](https://sponsor.ajay.app). Only a short hash prefix of the video ID is sent.
- History, subscriptions, playlists and settings are stored in a local SQLite database.

## Project structure

| Path | Contents |
| --- | --- |
| `App.tsx` | Tabs, screen stack, player layer (full or mini), toasts, back button |
| `src/api/` | youtubei.js wrapper, feed builders, comments, SponsorBlock, response parsing |
| `src/store/` | SQLite database and stores: history, subscriptions, playlists, settings, backup |
| `src/screens/` | Home, Shorts, Subscriptions, You, Search, Watch, Channel, History, Playlist, Settings |
| `src/components/` | Player, video cards, feeds, sheets, comments and shared UI |
| `src/utils/` | Link parsing, chapters, subscription import, SHA-256 |
| `assets/brand/` | Logo source (`logo.svg`) and the script that generates the icons |

## Development

```sh
npm run typecheck
npm test
npx expo export --platform android
```

When search or feeds suddenly stop working, YouTube has usually changed something. Updating youtubei.js (`npm i youtubei.js@latest`) fixes most cases.

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Disclaimer

PremVelo is an independent project. It is not affiliated with, endorsed by or sponsored by YouTube or Google. YouTube is a trademark of Google LLC. The app uses an unofficial API, which may break at any time and may conflict with YouTube's Terms of Service. Use it for personal and educational purposes.

## License

[MIT](LICENSE)
