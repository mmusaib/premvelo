# Contributing

Thanks for helping improve PremVelo.

## Getting started

```sh
git clone https://github.com/mmusaib/premvelo.git
cd premvelo
npm install
npm start
```

Scan the QR code with Expo Go, or press `a` to open an Android emulator.

## Building an APK

Builds use [EAS Build](https://docs.expo.dev/build/introduction/). `app.json` contains the maintainer's EAS project ID, so in a fork run `eas init` first to link the app to your own Expo account, then:

```sh
eas build -p android --profile preview
```

## Before opening a pull request

```sh
npm run typecheck
npm test
```

- Keep pull requests focused on one change.
- Test on a real device when you touch the player, Shorts or navigation.
- Keep the app light: it should stay smooth on low-end Android phones. Avoid heavy dependencies, and prefer FlashList and `expo-image` for lists and images.
- Everything has to keep working in Expo Go, so don't add libraries that need custom native code.

## When YouTube changes something

Search, feeds and comments come from [youtubei.js](https://github.com/LuanRT/YouTube.js). If results suddenly come back empty, first try updating it (`npm i youtubei.js@latest`). Parsing of YouTube's responses lives in `src/api/normalize.ts`; the tests in `src/api/normalize.test.mjs` use saved responses in `src/api/__fixtures__/`.

## Reporting bugs

Open an issue with the steps to reproduce, your device and how you ran the app. For a specific video, include its link.
