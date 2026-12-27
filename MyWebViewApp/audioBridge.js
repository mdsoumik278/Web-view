import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { requestPermissionsAsync } from 'expo-media-library';
import { getAssetsAsync, MediaType } from 'expo-media-library/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import {
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlaylistStatus,
} from 'expo-audio';

const TRACKS_PER_PAGE = 60;
const DELETE_BATCH_SIZE = 400;
const SUPPORTED_AUDIO_FILE = /\.(mp3|m4a|wav|flac|aac|ogg)$/i;

function sendToWebView(webViewRef, readyRef, message) {
  if (!readyRef.current || !webViewRef.current) return;
  const serializedMessage = JSON.stringify(message)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  webViewRef.current.injectJavaScript(
    `window.receiveNativeMessage(${JSON.stringify(serializedMessage)}); true;`
  );
}

function detailsFromName(name) {
  const withoutExtension = name.replace(/\.[^.]+$/, '');
  const parts = withoutExtension.split(/\s[-–—]\s/, 2);
  return parts.length === 2
    ? { title: parts[1], artist: parts[0] }
    : { title: withoutExtension, artist: 'On your device' };
}

function normalizeTrack(row) {
  return {
    id: row.id,
    name: row.name,
    title: row.title,
    artist: row.artist,
    uri: row.uri,
    artworkUri: row.artwork_uri || null,
    duration: Number(row.duration) || 0,
    addedAt: Number(row.added_at) || 0,
    source: row.source,
    favorite: Boolean(row.favorite),
  };
}

function lockScreenMetadata(track) {
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: 'Stillwave',
    ...(track.artworkUri ? { artworkUrl: track.artworkUri } : {}),
  };
}

export function useNativeAudioBridge(webViewRef, isExpoGo) {
  const webViewReadyRef = useRef(false);
  const databasePromiseRef = useRef(null);
  const databaseWriteQueueRef = useRef(Promise.resolve());
  const trackCacheRef = useRef(new Map());
  const queueRef = useRef([]);
  const loopModeRef = useRef('none');
  const lastLockScreenTrackRef = useRef(null);
  const playlist = useAudioPlaylist({ sources: [], loop: 'none', updateInterval: 400 });
  const playbackStatus = useAudioPlaylistStatus(playlist);

  const getDatabase = useCallback(() => {
    if (!databasePromiseRef.current) {
      databasePromiseRef.current = SQLite.openDatabaseAsync('stillwave.db').then(async (db) => {
        await db.execAsync(`
          PRAGMA foreign_keys = ON;
          CREATE TABLE IF NOT EXISTS tracks (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            uri TEXT NOT NULL,
            artwork_uri TEXT,
            duration REAL NOT NULL DEFAULT 0,
            source TEXT NOT NULL,
            added_at INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS favorites (
            track_id TEXT PRIMARY KEY NOT NULL,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
          );
          CREATE TABLE IF NOT EXISTS playlists (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            position INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS playlist_tracks (
            playlist_id TEXT NOT NULL,
            track_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            PRIMARY KEY (playlist_id, track_id),
            FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
          );
          CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
          );
        `);
        return db;
      }).catch((error) => {
        databasePromiseRef.current = null;
        throw error;
      });
    }
    return databasePromiseRef.current;
  }, []);

  const withDatabaseWrite = useCallback((operation) => {
    const write = databaseWriteQueueRef.current.then(operation);
    databaseWriteQueueRef.current = write.catch(() => {});
    return write;
  }, []);

  const send = useCallback((message) => {
    sendToWebView(webViewRef, webViewReadyRef, message);
  }, [webViewRef]);

  const upsertTracks = useCallback(async (tracks) => {
    if (!tracks.length) return;
    const db = await getDatabase();
    const tracksWithFavorites = tracks.map((track) => ({
      ...track,
      favorite: Boolean(trackCacheRef.current.get(track.id)?.favorite),
      addedAt: track.addedAt || trackCacheRef.current.get(track.id)?.addedAt || Date.now(),
    }));
    await withDatabaseWrite(() => db.withExclusiveTransactionAsync(async (transaction) => {
      const transactionStatement = await transaction.prepareAsync(`
          INSERT INTO tracks (id, name, title, artist, uri, artwork_uri, duration, source, added_at)
          VALUES ($id, $name, $title, $artist, $uri, $artworkUri, $duration, $source, $addedAt)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            title = excluded.title,
            artist = excluded.artist,
            uri = excluded.uri,
            artwork_uri = excluded.artwork_uri,
            duration = excluded.duration,
            source = excluded.source
        `);
      try {
        for (const track of tracksWithFavorites) {
          await transactionStatement.executeAsync({
            $id: track.id,
            $name: track.name,
            $title: track.title,
            $artist: track.artist,
            $uri: track.uri,
            $artworkUri: track.artworkUri || null,
            $duration: Number(track.duration) || 0,
            $source: track.source,
            $addedAt: track.addedAt,
          });
        }
      } finally {
        await transactionStatement.finalizeAsync();
      }
    }));
    tracksWithFavorites.forEach((track) => trackCacheRef.current.set(track.id, track));
  }, [getDatabase, withDatabaseWrite]);

  const hydrate = useCallback(async () => {
    const db = await getDatabase();
    const [trackRows, playlistRows, playlistTrackRows, sortSetting] = await Promise.all([
      db.getAllAsync(`
        SELECT tracks.*,
          EXISTS(SELECT 1 FROM favorites WHERE favorites.track_id = tracks.id) AS favorite
        FROM tracks
        ORDER BY tracks.added_at DESC, tracks.name COLLATE NOCASE
      `),
      db.getAllAsync('SELECT id, name, position FROM playlists ORDER BY position, name COLLATE NOCASE'),
      db.getAllAsync('SELECT playlist_id, track_id, position FROM playlist_tracks ORDER BY position'),
      db.getFirstAsync('SELECT value FROM settings WHERE key = ?', 'sort'),
    ]);
    const tracks = trackRows.map(normalizeTrack);
    trackCacheRef.current = new Map(tracks.map((track) => [track.id, track]));
    const playlistTracks = new Map();
    playlistTrackRows.forEach((row) => {
      if (!playlistTracks.has(row.playlist_id)) playlistTracks.set(row.playlist_id, []);
      playlistTracks.get(row.playlist_id).push(row.track_id);
    });
    send({
      type: 'hydrate',
      platform: Platform.OS,
      tracks,
      playlists: playlistRows.map((playlist) => ({
        id: playlist.id,
        name: playlist.name,
        trackIds: playlistTracks.get(playlist.id) || [],
      })),
      sort: sortSetting ? sortSetting.value : 'name',
    });
  }, [getDatabase, send]);

  const scanLibrary = useCallback(async () => {
    if (Platform.OS !== 'android') {
      send({
        type: 'library-error',
        message: 'Automatic library scanning is available on Android. Browse audio files to add music on this device.',
      });
      return;
    }

    if (isExpoGo) {
      send({
        type: 'library-error',
        message: 'Expo Go cannot add this app\'s Android audio permission. Install a newly rebuilt Development Build or APK to scan the device library, or browse audio files to add music now.',
      });
      return;
    }

    const db = await getDatabase();
    const oldDeviceRows = await db.getAllAsync('SELECT id FROM tracks WHERE source = ?', 'device');
    const previousIds = new Set(oldDeviceRows.map((row) => row.id));
    send({ type: 'library-scan-start' });
    let permission;
    try {
      permission = await requestPermissionsAsync(false, ['audio']);
    } catch (error) {
      console.error('Could not request Android audio permission.', error);
      send({
        type: 'library-error',
        message: 'This Android build is missing the audio permission. Rebuild and reinstall the Development Build or APK after updating app.json; Expo Go cannot use this permission. You can browse audio files instead.',
      });
      return;
    }
    if (!permission.granted) {
      send({
        type: 'library-error',
        message: permission.canAskAgain
          ? 'Allow audio access to scan the music stored on this device.'
          : 'Audio access is disabled. Allow it in app settings, or browse audio files instead.',
      });
      return;
    }

    const seenIds = new Set();
    let after;
    let count = 0;
    let hasNextPage = true;
    while (hasNextPage) {
      const page = await getAssetsAsync({
        mediaType: MediaType.audio,
        first: TRACKS_PER_PAGE,
        after,
      });
      const tracks = page.assets
        .filter((asset) => SUPPORTED_AUDIO_FILE.test(asset.filename))
        .map((asset) => {
        const details = detailsFromName(asset.filename);
        return {
          id: 'device:' + asset.id,
          name: asset.filename,
          title: details.title,
          artist: details.artist,
          uri: asset.uri,
          artworkUri: null,
          duration: Number(asset.duration) || 0,
          source: 'device',
          favorite: false,
        };
      });
      await upsertTracks(tracks);
      tracks.forEach((track) => seenIds.add(track.id));
      if (tracks.length) send({ type: 'library-page', tracks });
      count += tracks.length;
      hasNextPage = page.hasNextPage && page.assets.length > 0;
      after = page.endCursor;
    }
    const staleIds = Array.from(previousIds).filter((id) => !seenIds.has(id));
    if (staleIds.length) {
      const staleIdSet = new Set(staleIds);
      await withDatabaseWrite(async () => {
        for (let index = 0; index < staleIds.length; index += DELETE_BATCH_SIZE) {
          const batch = staleIds.slice(index, index + DELETE_BATCH_SIZE);
          const placeholders = batch.map(() => '?').join(', ');
          await db.runAsync(`DELETE FROM tracks WHERE id IN (${placeholders})`, batch);
        }
      });
      staleIds.forEach((id) => trackCacheRef.current.delete(id));
      const staleQueueIndices = queueRef.current
        .map((track, index) => staleIdSet.has(track.id) ? index : -1)
        .filter((index) => index >= 0);
      if (staleQueueIndices.includes(playbackStatus.currentIndex)) {
        playlist.pause();
        playlist.clear();
        if (Platform.OS === 'android') playlist.clearLockScreenControls();
        queueRef.current = [];
        lastLockScreenTrackRef.current = null;
      } else if (staleQueueIndices.length) {
        staleQueueIndices.reverse().forEach((index) => playlist.remove(index));
        queueRef.current = queueRef.current.filter((track) => !staleIdSet.has(track.id));
      }
    }
    send({ type: 'library-scan-complete', count });
  }, [getDatabase, isExpoGo, playbackStatus.currentIndex, playlist, send, upsertTracks, withDatabaseWrite]);

  const importAudioFiles = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (result.canceled) {
      send({ type: 'library-import-complete', count: 0 });
      return;
    }

    const directory = new FileSystem.Directory(FileSystem.Paths.document, 'Stillwave', 'Audio');
    directory.create({ idempotent: true, intermediates: true });
    let count = 0;
    let skipped = 0;
    for (const [index, asset] of result.assets.entries()) {
      if (!SUPPORTED_AUDIO_FILE.test(asset.name)) {
        skipped += 1;
        continue;
      }
      const safeName = asset.name.replace(/[^\w.-]+/g, '_');
      const target = new FileSystem.File(
        directory,
        Date.now().toString(36) + '-' + index + '-' + safeName
      );
      await new FileSystem.File(asset.uri).copy(target);
      const details = detailsFromName(asset.name);
      const track = {
        id: 'imported:' + Date.now().toString(36) + ':' + index + ':' + Math.random().toString(36).slice(2),
        name: asset.name,
        title: details.title,
        artist: details.artist,
        uri: target.uri,
        artworkUri: null,
        duration: 0,
        source: 'imported',
        favorite: false,
      };
      await upsertTracks([track]);
      send({ type: 'library-page', tracks: [track] });
      count += 1;
    }
    send({ type: 'library-import-complete', count, skipped });
  }, [send, upsertTracks]);

  const savePlaylists = useCallback(async (playlists) => {
    const db = await getDatabase();
    await withDatabaseWrite(() => db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync('DELETE FROM playlists');
      const playlistStatement = await transaction.prepareAsync(
        'INSERT INTO playlists (id, name, position) VALUES ($id, $name, $position)'
      );
      try {
        const trackStatement = await transaction.prepareAsync(
          'INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position) VALUES ($playlistId, $trackId, $position)'
        );
        try {
          for (const [position, playlistData] of playlists.entries()) {
            await playlistStatement.executeAsync({
              $id: playlistData.id,
              $name: playlistData.name,
              $position: position,
            });
            let trackPosition = 0;
            for (const trackId of playlistData.trackIds) {
              if (!trackCacheRef.current.has(trackId)) continue;
              await trackStatement.executeAsync({
                $playlistId: playlistData.id,
                $trackId: trackId,
                $position: trackPosition,
              });
              trackPosition += 1;
            }
          }
        } finally {
          await trackStatement.finalizeAsync();
        }
      } finally {
        await playlistStatement.finalizeAsync();
      }
    }));
  }, [getDatabase, withDatabaseWrite]);

  const setFavorite = useCallback(async (trackId, favorite) => {
    const db = await getDatabase();
    if (favorite) {
      await withDatabaseWrite(() => db.runAsync(
        'INSERT OR IGNORE INTO favorites (track_id) SELECT id FROM tracks WHERE id = ?',
        trackId
      ));
    } else {
      await withDatabaseWrite(() => db.runAsync('DELETE FROM favorites WHERE track_id = ?', trackId));
    }
    const track = trackCacheRef.current.get(trackId);
    if (track) trackCacheRef.current.set(trackId, { ...track, favorite });
  }, [getDatabase, withDatabaseWrite]);

  const removeTrack = useCallback(async (trackId) => {
    const track = trackCacheRef.current.get(trackId);
    const queueIndex = queueRef.current.findIndex((item) => item.id === trackId);
    if (queueIndex === playbackStatus.currentIndex && queueIndex >= 0) {
      playlist.pause();
      playlist.clear();
      if (Platform.OS === 'android') playlist.clearLockScreenControls();
      queueRef.current = [];
      lastLockScreenTrackRef.current = null;
    } else if (queueIndex >= 0) {
      playlist.remove(queueIndex);
      queueRef.current.splice(queueIndex, 1);
    }
    const db = await getDatabase();
    await withDatabaseWrite(() => db.runAsync('DELETE FROM tracks WHERE id = ?', trackId));
    trackCacheRef.current.delete(trackId);
    send({ type: 'track-removed', id: trackId });
    if (track && track.source === 'imported') {
      try {
        const file = new FileSystem.File(track.uri);
        if (file.exists) file.delete();
      } catch (error) {
        console.error('Could not remove the imported audio file.', error);
        send({
          type: 'bridge-error',
          message: 'Track removed from the library, but its copied audio file could not be deleted.',
        });
      }
    }
  }, [getDatabase, playbackStatus.currentIndex, playlist, send, withDatabaseWrite]);

  // Expo Audio playlists expose queue changes as imperative methods on their hook-managed player.
  // eslint-disable-next-line react-hooks/immutability
  const playQueue = useCallback((trackIds, currentTrackId) => {
    const queue = trackIds
      .map((id) => trackCacheRef.current.get(id))
      .filter((track) => track && track.uri);
    const initialIndex = queue.findIndex((track) => track.id === currentTrackId);
    if (!queue.length || initialIndex < 0) {
      send({ type: 'playback-error', message: 'This track is no longer available in the library.' });
      return;
    }
    queueRef.current = queue;
    lastLockScreenTrackRef.current = null;
    playlist.clear();
    queue.forEach((track) => playlist.add(track.uri));
    // `loop` is the Expo Audio playlist's imperative repeat control.
    // eslint-disable-next-line react-hooks/immutability
    playlist.loop = loopModeRef.current;
    playlist.skipTo(initialIndex);
    if (Platform.OS === 'android') {
      playlist.setActiveForLockScreen(true, lockScreenMetadata(queue[initialIndex]), {
        showNextTrack: false,
        showPreviousTrack: false,
        showSeekForward: false,
        showSeekBackward: false,
      });
    }
    playlist.play();
  }, [playlist, send]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error) => {
      console.error('Could not configure background audio playback.', error);
    });
  }, []);

  useEffect(() => {
    let track = queueRef.current[playbackStatus.currentIndex];
    if (track && playbackStatus.duration > 0 && track.duration !== playbackStatus.duration) {
      track = { ...track, duration: playbackStatus.duration };
      queueRef.current[playbackStatus.currentIndex] = track;
      trackCacheRef.current.set(track.id, track);
      getDatabase()
        .then((db) => withDatabaseWrite(() =>
          db.runAsync('UPDATE tracks SET duration = ? WHERE id = ?', track.duration, track.id)
        ))
        .catch((error) => console.error('Could not save the audio duration.', error));
    }
    if (Platform.OS === 'android' && track && track.id !== lastLockScreenTrackRef.current) {
      lastLockScreenTrackRef.current = track.id;
      playlist.updateLockScreenMetadata(lockScreenMetadata(track));
    }
    send({
      type: 'playback-state',
      track: track || null,
      playing: playbackStatus.playing,
      currentTime: playbackStatus.currentTime,
      duration: playbackStatus.duration,
      isBuffering: playbackStatus.isBuffering,
    });
  }, [
    playbackStatus.currentIndex,
    playbackStatus.currentTime,
    playbackStatus.duration,
    playbackStatus.isBuffering,
    playbackStatus.playing,
    getDatabase,
    playlist,
    send,
    withDatabaseWrite,
  ]);

  useEffect(() => () => {
    if (Platform.OS === 'android') playlist.clearLockScreenControls();
  }, [playlist]);

  // Expo Audio documents imperative queue and playback controls for this playlist instance.
  // eslint-disable-next-line react-hooks/immutability
  return useCallback(async (event) => {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch (error) {
      console.error('Could not read a message from the player.', error);
      return;
    }

    try {
      switch (message.type) {
        case 'app-ready':
          webViewReadyRef.current = true;
          await hydrate();
          if (Platform.OS === 'android') await scanLibrary();
          break;
        case 'scan-library':
          await scanLibrary();
          break;
        case 'pick-audio-files':
          await importAudioFiles();
          break;
        case 'save-playlists':
          await savePlaylists(message.playlists);
          break;
        case 'set-favorite':
          await setFavorite(message.id, message.favorite);
          break;
        case 'remove-track':
          await removeTrack(message.id);
          break;
        case 'play-queue':
          playQueue(message.trackIds, message.currentTrackId);
          break;
        case 'toggle-playback':
          if (queueRef.current.length) {
            if (playbackStatus.playing) playlist.pause();
            else {
              if (
                playbackStatus.duration > 0 &&
                playbackStatus.currentTime >= playbackStatus.duration - 0.5
              ) {
                await playlist.seekTo(0);
              }
              playlist.play();
            }
          }
          break;
        case 'seek':
          await playlist.seekTo(Number(message.seconds) || 0);
          break;
        case 'next-track':
          playlist.next();
          break;
        case 'previous-track':
          playlist.previous();
          break;
        case 'set-repeat':
          loopModeRef.current = message.mode === 'one' ? 'single' : message.mode === 'all' ? 'all' : 'none';
          // `loop` is the Expo Audio playlist's imperative repeat control.
          // eslint-disable-next-line react-hooks/immutability
          playlist.loop = loopModeRef.current;
          break;
        case 'set-sort': {
          const db = await getDatabase();
          await withDatabaseWrite(() => db.runAsync(
            'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            'sort',
            message.sort
          ));
          break;
        }
        default:
          break;
      }
    } catch (error) {
      console.error('Could not complete the player request.', error);
      send({
        type: message.type === 'scan-library' || message.type === 'pick-audio-files'
          ? 'library-error'
          : 'bridge-error',
        message: message.type === 'scan-library'
          ? 'Could not scan local audio. Check the storage permission and try again.'
          : message.type === 'pick-audio-files'
            ? 'Could not import the selected audio files. Check the available storage and try again.'
            : 'Could not save or update your player data. Please try again.',
      });
    }
  }, [
    getDatabase,
    hydrate,
    importAudioFiles,
    playQueue,
    playbackStatus.playing,
    playbackStatus.currentTime,
    playbackStatus.duration,
    playlist,
    removeTrack,
    savePlaylists,
    scanLibrary,
    send,
    setFavorite,
    withDatabaseWrite,
  ]);
}
