import { useCallback, useEffect, useRef } from 'react';
import { Alert, NativeModules, Platform } from 'react-native';
import { getPermissionsAsync, requestPermissionsAsync } from 'expo-media-library';
import * as FileSystem from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import {
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlaylistStatus,
} from 'expo-audio';

const TRACKS_PER_PAGE = 60;
const DELETE_BATCH_SIZE = 400;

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
    album: row.album || '',
    uri: row.uri,
    mimeType: row.mime_type || '',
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
  const playbackStatusRef = useRef(playbackStatus);
  const playbackLoadTimeoutRef = useRef(null);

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
            album TEXT NOT NULL DEFAULT '',
            uri TEXT NOT NULL,
            mime_type TEXT NOT NULL DEFAULT '',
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
        const columns = await db.getAllAsync('PRAGMA table_info(tracks)');
        const columnNames = new Set(columns.map((column) => column.name));
        if (!columnNames.has('album')) {
          await db.execAsync("ALTER TABLE tracks ADD COLUMN album TEXT NOT NULL DEFAULT ''");
        }
        if (!columnNames.has('mime_type')) {
          await db.execAsync("ALTER TABLE tracks ADD COLUMN mime_type TEXT NOT NULL DEFAULT ''");
        }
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
          INSERT INTO tracks (id, name, title, artist, album, uri, mime_type, artwork_uri, duration, source, added_at)
          VALUES ($id, $name, $title, $artist, $album, $uri, $mimeType, $artworkUri, $duration, $source, $addedAt)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            title = excluded.title,
            artist = excluded.artist,
            album = excluded.album,
            uri = excluded.uri,
            mime_type = excluded.mime_type,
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
            $album: track.album || '',
            $uri: track.uri,
            $mimeType: track.mimeType || '',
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
        message: 'Automatic library scanning is available on Android.',
      });
      return;
    }

    if (isExpoGo) {
      send({
        type: 'library-error',
        message: 'Install a rebuilt Development Build or APK to scan the Android device library.',
      });
      return;
    }

    send({ type: 'library-scan-start' });
    let permission;
    try {
      permission = await requestPermissionsAsync(false, ['audio']);
    } catch (error) {
      console.error('Could not request Android audio permission.', error);
      send({
        type: 'library-error',
        message: 'This Android build is missing the audio permission. Rebuild and reinstall the Development Build or APK after updating app.json.',
      });
      return;
    }
    if (!permission.granted) {
      send({
        type: 'library-error',
        message: permission.canAskAgain
          ? 'Allow Music and audio access to scan the music stored on this device.'
          : 'Music and audio access is disabled. Open Android Settings > Apps > Stillwave > Permissions and allow Music and audio.',
      });
      return;
    }

    const db = await getDatabase();
    const oldDeviceRows = await db.getAllAsync('SELECT id FROM tracks WHERE source = ?', 'device');
    const previousIds = new Set(oldDeviceRows.map((row) => row.id));
    const mediaStore = NativeModules.StillwaveMediaStore;
    if (!mediaStore || typeof mediaStore.getAudioTracks !== 'function') {
      throw new Error('The Android MediaStore bridge is not installed.');
    }
    const assets = await mediaStore.getAudioTracks();
    if (!Array.isArray(assets)) {
      throw new Error('Android MediaStore returned an invalid audio list.');
    }

    const seenIds = new Set();
    let count = 0;
    for (let offset = 0; offset < assets.length; offset += TRACKS_PER_PAGE) {
      const tracks = assets.slice(offset, offset + TRACKS_PER_PAGE).map((asset) => {
        const details = detailsFromName(asset.name || asset.title || '');
        const title = asset.title && asset.title.toLowerCase() !== '<unknown>'
          ? asset.title
          : details.title;
        const artist = asset.artist && asset.artist.toLowerCase() !== '<unknown>'
          ? asset.artist
          : details.artist;
        return {
          id: 'device:' + asset.id,
          name: asset.name || title,
          title,
          artist,
          album: asset.album && asset.album.toLowerCase() !== '<unknown>' ? asset.album : '',
          uri: asset.uri,
          mimeType: asset.mimeType || '',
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

  const clearAllData = useCallback(async () => {
    playlist.pause();
    playlist.clear();
    if (Platform.OS === 'android') playlist.clearLockScreenControls();
    queueRef.current = [];
    lastLockScreenTrackRef.current = null;
    const db = await getDatabase();
    await withDatabaseWrite(() => db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync('DELETE FROM playlists');
      await transaction.runAsync('DELETE FROM settings');
      await transaction.runAsync('DELETE FROM tracks');
    }));
    trackCacheRef.current.clear();

    const audioDirectory = new FileSystem.Directory(FileSystem.Paths.document, 'Stillwave', 'Audio');
    let warning;
    try {
      if (audioDirectory.exists) audioDirectory.delete();
    } catch (error) {
      console.error('The library was cleared, but stored audio files could not be removed.', error);
      warning = 'Library data was cleared, but some stored audio files could not be removed.';
    }
    send({ type: 'library-cleared', warning });
  }, [getDatabase, playlist, send, withDatabaseWrite]);

  const requestClearAllData = useCallback(() => {
    Alert.alert(
      'Clear all data?',
      'This removes your saved tracks, liked songs, playlists, and app-copied audio files.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all data',
          style: 'destructive',
          onPress: () => {
            clearAllData().catch((error) => {
              console.error('Could not clear the saved library.', error);
              send({
                type: 'bridge-error',
                message: 'Could not clear all library data. Please try again.',
              });
            });
          },
        },
      ]
    );
  }, [clearAllData, send]);

  const ensureTrackPlayable = useCallback(async (track) => {
    if (Platform.OS !== 'android') return track.source !== 'device';
    if (track.source === 'device') {
      try {
        const permission = await getPermissionsAsync(false, ['audio']);
        if (!permission.granted) {
          send({
            type: 'playback-error',
            message: 'Music and audio access is disabled. Tap Scan device music library to grant access again.',
          });
          return false;
        }
      } catch (error) {
        console.error('Could not verify audio permission before playback.', error);
        send({
          type: 'playback-error',
          message: 'Could not verify audio access. Scan the device music library and try again.',
        });
        return false;
      }
    }

    const mediaStore = NativeModules.StillwaveMediaStore;
    if (!mediaStore || typeof mediaStore.canReadAudioUri !== 'function') {
      send({
        type: 'playback-error',
        message: 'The Android audio bridge is unavailable. Rebuild and reinstall the app.',
      });
      return false;
    }
    try {
      const available = await mediaStore.canReadAudioUri(track.uri);
      if (!available) {
        send({
          type: 'playback-error',
          message: 'This audio file is no longer available. Rescan the device music library and try again.',
        });
      }
      return Boolean(available);
    } catch (error) {
      console.error('Could not open the selected audio source.', error);
      send({
        type: 'playback-error',
        message: 'Audio access was lost. Rescan the device music library and allow Music and audio access.',
      });
      return false;
    }
  }, [send]);

  // Expo Audio playlists expose queue changes as imperative methods on their hook-managed player.
  // eslint-disable-next-line react-hooks/immutability
  const playQueue = useCallback(async (trackIds, currentTrackId) => {
    const queue = trackIds
      .map((id) => trackCacheRef.current.get(id))
      .filter((track) => track && track.uri);
    const initialIndex = queue.findIndex((track) => track.id === currentTrackId);
    if (!queue.length || initialIndex < 0) {
      send({ type: 'playback-error', message: 'This track is no longer available in the library.' });
      return;
    }
    if (!await ensureTrackPlayable(queue[initialIndex])) {
      playlist.pause();
      playlist.clear();
      if (Platform.OS === 'android') playlist.clearLockScreenControls();
      queueRef.current = [];
      lastLockScreenTrackRef.current = null;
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
  }, [ensureTrackPlayable, playlist, send]);

  useEffect(() => {
    playbackStatusRef.current = playbackStatus;
  }, [playbackStatus]);

  useEffect(() => {
    const track = queueRef.current[playbackStatus.currentIndex];
    if (playbackLoadTimeoutRef.current) {
      clearTimeout(playbackLoadTimeoutRef.current);
      playbackLoadTimeoutRef.current = null;
    }
    if (!track || playbackStatus.isLoaded) return undefined;

    const pendingTrackId = track.id;
    playbackLoadTimeoutRef.current = setTimeout(() => {
      const currentStatus = playbackStatusRef.current;
      const currentTrack = queueRef.current[currentStatus.currentIndex];
      if (currentTrack && currentTrack.id === pendingTrackId && !currentStatus.isLoaded) {
        playlist.pause();
        send({
          type: 'playback-error',
          message: 'This audio file could not be loaded. Rescan the device library and try again.',
        });
      }
      playbackLoadTimeoutRef.current = null;
    }, 12000);

    return () => {
      if (playbackLoadTimeoutRef.current) {
        clearTimeout(playbackLoadTimeoutRef.current);
        playbackLoadTimeoutRef.current = null;
      }
    };
  }, [playbackStatus.currentIndex, playbackStatus.isLoaded, playbackStatus.trackCount, playlist, send]);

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
        case 'clear-all-data':
          requestClearAllData();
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
          await playQueue(message.trackIds, message.currentTrackId);
          break;
        case 'toggle-playback':
          if (queueRef.current.length) {
            if (playbackStatus.playing) playlist.pause();
            else {
              const activeTrack = queueRef.current[playbackStatus.currentIndex];
              if (activeTrack && !await ensureTrackPlayable(activeTrack)) {
                playlist.pause();
                playlist.clear();
                if (Platform.OS === 'android') playlist.clearLockScreenControls();
                queueRef.current = [];
                lastLockScreenTrackRef.current = null;
                break;
              }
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
          if (queueRef.current[playbackStatus.currentIndex + 1] &&
              !await ensureTrackPlayable(queueRef.current[playbackStatus.currentIndex + 1])) {
            playlist.pause();
            playlist.clear();
            if (Platform.OS === 'android') playlist.clearLockScreenControls();
            queueRef.current = [];
            lastLockScreenTrackRef.current = null;
            break;
          }
          playlist.next();
          break;
        case 'previous-track':
          if (queueRef.current[playbackStatus.currentIndex - 1] &&
              !await ensureTrackPlayable(queueRef.current[playbackStatus.currentIndex - 1])) {
            playlist.pause();
            playlist.clear();
            if (Platform.OS === 'android') playlist.clearLockScreenControls();
            queueRef.current = [];
            lastLockScreenTrackRef.current = null;
            break;
          }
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
      const isLibraryScan = message.type === 'scan-library' ||
        (message.type === 'app-ready' && Platform.OS === 'android');
      const isPlaybackAction = ['play-queue', 'toggle-playback', 'seek', 'next-track', 'previous-track']
        .includes(message.type);
      send({
        type: isLibraryScan ? 'library-error' : isPlaybackAction ? 'playback-error' : 'bridge-error',
        message: isLibraryScan
          ? 'Could not scan local audio. Check the Music and audio permission and try again.'
          : isPlaybackAction
            ? 'Could not play this track. Check its availability and try again.'
          : 'Could not save or update your player data. Please try again.',
      });
    }
  }, [
    getDatabase,
    hydrate,
    ensureTrackPlayable,
    playQueue,
    playbackStatus.currentIndex,
    playbackStatus.playing,
    playbackStatus.currentTime,
    playbackStatus.duration,
    playlist,
    removeTrack,
    requestClearAllData,
    savePlaylists,
    scanLibrary,
    send,
    setFavorite,
    withDatabaseWrite,
  ]);
}
