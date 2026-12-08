# YT Prem

An Expo SDK 58 app for playing a pasted YouTube video URL. No API key or account is needed. Native share-sheet integration is intentionally deferred; this remains an Expo Go project.

## Run

```sh
npm install
npm start
```

Open in an SDK 58-compatible Expo Go app. Paste a video link and tap Play video. Supported links include youtube.com/watch, youtu.be, Shorts, live, and embed URLs. Timestamp parameters are preserved. The player retains YouTube controls, ads, and embedding restrictions; autoplay may require tapping Play on the embedded player.

## Structure

- `App.tsx`: safe-area provider and screen entry.
- `src/screens/HomeScreen.tsx`: URL-entry and playback flow, keyboard layout, back handling.
- `src/components/Brand.tsx`: top logo.
- `src/components/UrlForm.tsx`: input, validation feedback, and Play action.
- `src/components/VideoPlayer.tsx`: measured iframe player, background pause, retry, external fallback.
- `src/utils/youtubeUrl.ts`: host validation, video ID extraction, and timestamps.
- `src/theme.ts`: shared colors.
- `src/hooks/useFullscreen.ts`: landscape layout state and Expo Go-compatible orientation requests.

During playback, a landscape window fills the available screen and hides the form and header. The app's Full screen button requests landscape; Exit fullscreen or Android Back returns to the inline layout. The iframe's fullscreen events also request orientation changes where the WebView reports them. Native iOS video fullscreen can be controlled by the OS and may not report these events; use the app's Full screen button for the app-managed layout. Rotation locks and resizable iOS windows can prevent a requested orientation change. No native build is required for this implementation.

## Checks

```sh
npm run typecheck
npm test
npx expo export --platform ios --platform android
```

Device smoke checks: paste a watch URL, a short link, a Shorts URL, and an invalid link; play another video; go back; rotate; open the keyboard; background the app; test an embedding-restricted video. Check the header on a notched iPhone. No native projects, share extensions, or development-build requirements are added.
