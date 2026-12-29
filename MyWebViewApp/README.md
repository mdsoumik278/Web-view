# Stillwave

Stillwave is an offline audio player built with an inline HTML/CSS/JS WebView and a React Native bridge. The bridge scans Android's MediaStore, persists tracks and playlists in SQLite, and handles playback through Expo Audio.

## Background playback on Android

`expo-audio` is configured in `app.json` with Android background playback enabled. The bridge enables the Android media session needed by Expo Audio to keep playback alive, while hiding optional next, previous, and seek buttons. Android still owns the media notification and basic media session; Expo Audio does not support sustained Android background playback without activating it. A custom native foreground service would be needed to avoid that system media surface entirely.

Expo Go cannot load this app's custom Android MediaStore bridge, scan the device library, or apply the native background-service configuration. Use a development build for device-library scanning and sustained Android background playback.

Android device-library scanning starts when the user taps **Scan device music library**; launching the app restores its saved library without requesting media access. Scanning requests `READ_MEDIA_AUDIO` on Android 13 and newer, and `READ_EXTERNAL_STORAGE` on older versions, and queries audio across available external media volumes. The `expo-media-library` config plugin declares these permissions, and `plugins/withStillwaveMediaStore.js` registers the native MediaStore bridge during prebuild. The library, likes, playlists, and sort preference persist in SQLite until **Clear all data** is confirmed in the app.

After changing the permissions or native bridge, rebuild and reinstall the Development Build or APK; a Metro reload or Expo Go session is not enough.

## Build an installable Android APK

The `apk` EAS build profile produces an installable APK. Sign in to Expo, then run:

```sh
npx eas-cli build --platform android --profile apk
```

The first build may ask to create or select an EAS project and generate Android signing credentials. The APK can be downloaded from the build page when the build finishes.

To build and launch locally:

1. Install the development client: `npx @expo/agent-cli install expo-dev-client`
2. Build and launch the Android development build: `npx @expo/agent-cli dev --android --dev-client --local`

The local build requires Android Studio's Android SDK and a device or emulator. If those are unavailable, use `npx @expo/agent-cli dev --android --dev-client --eas` with an Expo account. Rebuild the native app after changing config plugins or native dependencies.
