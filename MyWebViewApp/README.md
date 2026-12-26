# Stillwave

Stillwave is an offline audio player built with an inline HTML/CSS/JS WebView and a React Native bridge. The bridge scans Android audio storage, imports copied audio files, persists the library and playlists in SQLite, and handles playback through Expo Audio.

## Background playback on Android

`expo-audio` is configured in `app.json` with Android background playback enabled. The bridge enables the Android media session needed by Expo Audio to keep playback alive, while hiding optional next, previous, and seek buttons. Android still owns the media notification and basic media session; Expo Audio does not support sustained Android background playback without activating it. A custom native foreground service would be needed to avoid that system media surface entirely.

Expo Go can run the picker, library scan, and foreground playback, but it cannot apply the native background-service configuration. Use a development build for sustained Android background playback.

To build and launch locally:

1. Install the development client: `npx @expo/agent-cli install expo-dev-client`
2. Build and launch the Android development build: `npx @expo/agent-cli dev --android --dev-client --local`

The local build requires Android Studio's Android SDK and a device or emulator. If those are unavailable, use `npx @expo/agent-cli dev --android --dev-client --eas` with an Expo account. Rebuild the native app after changing config plugins or native dependencies.
