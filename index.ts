// Must load first: React Native's built-in URL is incomplete and youtubei.js
// relies on URL/URLSearchParams.
import "react-native-url-polyfill/auto";
import { registerRootComponent } from "expo";
import App from "./App";
registerRootComponent(App);
