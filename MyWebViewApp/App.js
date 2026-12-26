import React, { useRef } from 'react';
import { SafeAreaView, StyleSheet, StatusBar, Platform } from 'react-native';
import { requestPermissionsAsync } from 'expo-media-library';
import { getAssetsAsync, MediaType } from 'expo-media-library/legacy';
import { WebView } from 'react-native-webview';

const TRACKS_PER_PAGE = 60;

function sendToWebView(webViewRef, message) {
  if (!webViewRef.current) return;
  const serializedMessage = JSON.stringify(message)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  webViewRef.current.injectJavaScript(
    `window.receiveNativeMessage(${JSON.stringify(serializedMessage)}); true;`
  );
}

const myHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <meta name="theme-color" content="#0b0d10">
  <style>
    :root {
      color-scheme: dark;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #0b0d10;
      color: #f4f3f0;
      font-synthesis: none;
      text-rendering: optimizeLegibility;
      -webkit-tap-highlight-color: transparent;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      min-height: 100dvh;
      background: radial-gradient(ellipse at 50% -15%, #342a25 0, #171719 37%, #0b0d10 75%);
    }
    button, input { font: inherit; }
    button { color: inherit; }
    .app {
      width: min(100%, 480px);
      height: 100vh;
      height: 100dvh;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .topbar {
      flex: 0 0 auto;
      height: 66px;
      padding: 0 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      color: #17130f;
      background: #e8a878;
    }
    .brand-name { font-size: 16px; font-weight: 700; letter-spacing: -.4px; }
    .offline-pill {
      display: flex;
      align-items: center;
      gap: 7px;
      color: #a6a49e;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: .7px;
      text-transform: uppercase;
    }
    .offline-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #8bd2a0;
      box-shadow: 0 0 10px #8bd2a066;
    }
    .content {
      flex: 1 1 auto;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: none;
      padding: 8px 22px 22px;
    }
    .content::-webkit-scrollbar, .track-list::-webkit-scrollbar { display: none; }
    .section-label {
      margin: 3px 0 17px;
      color: #9d9b97;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.7px;
      text-transform: uppercase;
    }
    .artwork {
      width: min(72vw, 286px);
      aspect-ratio: 1;
      margin: 0 auto 22px;
      border: 1px solid #ffffff12;
      border-radius: 24px;
      display: grid;
      place-items: center;
      overflow: hidden;
      position: relative;
      background:
        radial-gradient(circle at 72% 26%, #f6ceaa33, transparent 27%),
        radial-gradient(circle at 25% 78%, #c35e4238, transparent 35%),
        linear-gradient(145deg, #47352e, #282120 55%, #171719);
      box-shadow: 0 20px 60px #0007;
    }
    .artwork::before, .artwork::after {
      content: "";
      position: absolute;
      width: 69%;
      aspect-ratio: 1;
      border: 1px solid #f2cfad30;
      border-radius: 50%;
    }
    .artwork::after { width: 52%; border-color: #f2cfad20; }
    .vinyl {
      width: 38%;
      aspect-ratio: 1;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: repeating-radial-gradient(circle, #171719 0 2px, #242122 3px 4px, #171719 5px 7px);
      box-shadow: 0 10px 35px #0008;
      animation: spin 12s linear infinite;
      animation-play-state: paused;
    }
    .is-playing .vinyl { animation-play-state: running; }
    .vinyl-label {
      width: 34%;
      aspect-ratio: 1;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: linear-gradient(145deg, #edbd91, #a75d48);
    }
    .vinyl-label::after {
      content: "";
      width: 5px;
      aspect-ratio: 1;
      border-radius: 50%;
      background: #29211d;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .now-playing {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
      margin: 0 2px 19px;
    }
    .track-info { min-width: 0; }
    .track-title {
      margin: 0 0 6px;
      overflow: hidden;
      color: #f4f3f0;
      font-size: 21px;
      font-weight: 700;
      letter-spacing: -.6px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .track-artist { color: #a5a29e; font-size: 13px; }
    .like-button, .icon-button, .transport-button, .add-button {
      border: 0;
      cursor: pointer;
      -webkit-appearance: none;
      appearance: none;
    }
    .like-button {
      flex: 0 0 auto;
      padding: 5px 0 3px 8px;
      color: #a5a29e;
      background: transparent;
    }
    .like-button.active { color: #e8a878; }
    .progress { margin: 0 2px 17px; }
    input[type="range"] {
      width: 100%;
      height: 4px;
      margin: 0;
      border-radius: 9px;
      display: block;
      outline: none;
      background: linear-gradient(to right, #e8a878 0%, #e8a878 var(--progress, 0%), #383638 var(--progress, 0%), #383638 100%);
      -webkit-appearance: none;
      appearance: none;
    }
    input[type="range"]::-webkit-slider-thumb {
      width: 12px;
      height: 12px;
      border: 0;
      border-radius: 50%;
      background: #f4c49f;
      -webkit-appearance: none;
    }
    input[type="range"]::-moz-range-thumb {
      width: 12px;
      height: 12px;
      border: 0;
      border-radius: 50%;
      background: #f4c49f;
    }
    .time-row {
      margin-top: 8px;
      display: flex;
      justify-content: space-between;
      color: #888682;
      font-size: 10px;
      font-variant-numeric: tabular-nums;
    }
    .controls {
      margin: 0 1px 25px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .icon-button {
      padding: 8px;
      color: #9b9995;
      background: transparent;
      position: relative;
    }
    .icon-button.active { color: #e8a878; }
    .icon-button.active::after {
      content: "";
      position: absolute;
      width: 3px;
      height: 3px;
      border-radius: 50%;
      bottom: 1px;
      left: calc(50% - 1.5px);
      background: currentColor;
    }
    .transport-button {
      width: 42px;
      height: 42px;
      padding: 0;
      display: grid;
      place-items: center;
      background: transparent;
      color: #eeece9;
    }
    .play-button {
      width: 58px;
      height: 58px;
      border-radius: 50%;
      color: #211812;
      background: #e8a878;
      box-shadow: 0 5px 20px #e8a87828;
    }
    .library-header {
      margin: 1px 0 9px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .library-title { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: -.3px; }
    .track-count { color: #85837f; font-size: 11px; }
    .add-button {
      margin: 11px 0 4px;
      width: 100%;
      min-height: 49px;
      padding: 0 15px;
      border: 1px dashed #494642;
      border-radius: 13px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      color: #d8d5d0;
      background: #ffffff05;
      font-size: 13px;
      font-weight: 600;
    }
    .add-button:active { background: #ffffff0c; }
    .scan-button {
      border: 1px solid transparent;
      color: #211812;
      background: #e8a878;
    }
    .scan-button:active { background: #d99667; }
    .scan-button:disabled { opacity: .65; }
    .add-button[hidden] { display: none; }
    .storage-hint {
      margin: 5px 0 0;
      color: #85837f;
      font-size: 10px;
      line-height: 1.5;
      text-align: center;
    }
    #file-input { display: none; }
    .track-list { padding: 0; margin: 0; list-style: none; }
    .track-row {
      min-height: 61px;
      padding: 8px 2px;
      border-bottom: 1px solid #ffffff0b;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .track-row.selected .row-title { color: #e8a878; }
    .row-play {
      width: 34px;
      height: 34px;
      flex: 0 0 auto;
      border-radius: 9px;
      display: grid;
      place-items: center;
      color: #d8aa86;
      background: #e8a87814;
    }
    .row-info { min-width: 0; flex: 1; }
    .row-title {
      margin-bottom: 4px;
      overflow: hidden;
      color: #e7e5e1;
      font-size: 12px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .row-subtitle, .row-duration { color: #85837f; font-size: 10px; }
    .row-duration { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
    .remove-track {
      flex: 0 0 auto;
      padding: 8px 2px 8px 7px;
      border: 0;
      color: #77746f;
      background: transparent;
      font-size: 17px;
    }
    .empty-state {
      padding: 19px 12px 5px;
      color: #96938e;
      font-size: 12px;
      line-height: 1.6;
      text-align: center;
    }
    .notice {
      min-height: 18px;
      margin: 3px 0 0;
      color: #e1a789;
      font-size: 11px;
      line-height: 1.4;
      text-align: center;
    }
    .bottom-player {
      flex: 0 0 auto;
      padding: 11px 24px max(16px, env(safe-area-inset-bottom));
      border-top: 1px solid #ffffff0c;
      background: #111214;
    }
    .mini-now {
      min-width: 0;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .mini-art {
      width: 34px;
      height: 34px;
      flex: 0 0 auto;
      border-radius: 9px;
      display: grid;
      place-items: center;
      color: #e8a878;
      background: linear-gradient(145deg, #46332a, #211c1a);
    }
    .mini-info { min-width: 0; flex: 1; }
    .mini-title {
      overflow: hidden;
      color: #eeece9;
      font-size: 11px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mini-artist { margin-top: 3px; color: #888681; font-size: 10px; }
    .mini-play {
      width: 38px;
      height: 38px;
      padding: 0;
      border: 0;
      display: grid;
      place-items: center;
      color: #f4f3f0;
      background: transparent;
    }
    .mini-progress { height: 2px !important; }
    .sr-only {
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
      position: absolute;
    }
  </style>
</head>
<body>
  <div class="app" id="app">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M4 9v6M8 5v14M12 8v8M16 3v18M20 9v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </div>
        <span class="brand-name">Stillwave</span>
      </div>
      <div class="offline-pill"><span class="offline-dot"></span>Offline ready</div>
    </header>

    <main class="content">
      <p class="section-label">Your listening space</p>
      <section aria-label="Now playing">
        <div class="artwork" aria-hidden="true"><div class="vinyl"><div class="vinyl-label"></div></div></div>
        <div class="now-playing">
          <div class="track-info">
            <h1 class="track-title" id="current-title">Nothing playing</h1>
            <div class="track-artist" id="current-artist">Add music from your device</div>
          </div>
          <button class="like-button" id="favorite-button" aria-label="Favorite track" title="Favorite track">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M20.8 8.7c0 5.2-8.8 10-8.8 10S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          </button>
        </div>
        <div class="progress">
          <label class="sr-only" for="seek">Track progress</label>
          <input id="seek" type="range" min="0" max="1000" value="0" aria-label="Track progress">
          <div class="time-row"><span id="elapsed">0:00</span><span id="duration">0:00</span></div>
        </div>
        <div class="controls">
          <button class="icon-button" id="shuffle-button" aria-label="Shuffle" title="Shuffle">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <button class="transport-button" id="previous-button" aria-label="Previous track" title="Previous track">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM19 6.2v11.6a1 1 0 0 1-1.5.87l-9.7-5.8a1 1 0 0 1 0-1.74l9.7-5.8a1 1 0 0 1 1.5.87Z"/></svg>
          </button>
          <button class="transport-button play-button" id="play-button" aria-label="Play" title="Play">
            <svg id="play-icon" width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.8a1 1 0 0 1 1.5-.86l10.1 6.2a1 1 0 0 1 0 1.72l-10.1 6.2A1 1 0 0 1 8 18.2V5.8Z"/></svg>
            <svg id="pause-icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>
          </button>
          <button class="transport-button" id="next-button" aria-label="Next track" title="Next track">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM5 6.2v11.6a1 1 0 0 0 1.5.87l9.7-5.8a1 1 0 0 0 0-1.74l-9.7-5.8A1 1 0 0 0 5 6.2Z"/></svg>
          </button>
          <button class="icon-button" id="repeat-button" aria-label="Repeat off" title="Repeat off">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </section>

      <section aria-label="Your music library">
        <div class="library-header">
          <h2 class="library-title">Your library</h2>
          <span class="track-count" id="track-count">0 tracks</span>
        </div>
        <ul class="track-list" id="track-list"></ul>
        <div id="empty-state" class="empty-state">Your music lives on your device. Add audio files to build a library that works anywhere, even offline.</div>
        <button class="add-button scan-button" id="scan-library-button" type="button">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M4 19.5h16M6.5 16.5l5.5-10 5.5 10M9 12h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span id="scan-button-label">Scan device music library</span>
        </button>
        <label class="add-button" for="file-input">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          Browse audio files
        </label>
        <input id="file-input" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac" multiple>
        <p id="storage-hint" class="storage-hint">Scan Android storage for audio, or browse files on any device.</p>
        <p id="notice" class="notice" role="status" aria-live="polite"></p>
      </section>
    </main>

    <footer class="bottom-player" aria-label="Playback controls">
      <div class="mini-now">
        <div class="mini-art" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M9 18V5l12-2v13M9 18c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2Zm12-2c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2ZM9 8l12-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div class="mini-info">
          <div class="mini-title" id="mini-title">Ready when you are</div>
          <div class="mini-artist" id="mini-artist">Your offline player</div>
        </div>
        <button class="mini-play" id="mini-play-button" aria-label="Play">
          <svg id="mini-play-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.8a1 1 0 0 1 1.5-.86l10.1 6.2a1 1 0 0 1 0 1.72l-10.1 6.2A1 1 0 0 1 8 18.2V5.8Z"/></svg>
          <svg id="mini-pause-icon" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>
        </button>
      </div>
      <input id="mini-seek" class="mini-progress" type="range" min="0" max="1000" value="0" aria-label="Track progress">
    </footer>
    <audio id="audio" preload="metadata"></audio>
  </div>

  <script>
    (() => {
      const audio = document.getElementById('audio');
      const list = document.getElementById('track-list');
      const fileInput = document.getElementById('file-input');
      const notice = document.getElementById('notice');
      const seek = document.getElementById('seek');
      const miniSeek = document.getElementById('mini-seek');
      const scanButton = document.getElementById('scan-library-button');
      const scanButtonLabel = document.getElementById('scan-button-label');
      let tracks = [];
      let currentId = null;
      let currentUrl = null;
      let isSeeking = false;
      let isLibraryScanning = false;
      let scanSeenIds = new Set();
      let nativeMessageQueue = Promise.resolve();
      let shuffle = false;
      let repeat = 0;
      let noticeTimer;

      const request = indexedDB.open('stillwave-library', 1);
      const databaseReady = new Promise((resolve, reject) => {
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains('tracks')) {
            database.createObjectStore('tracks', { keyPath: 'id' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Could not open the music library.'));
      });

      function showNotice(message) {
        notice.textContent = message;
        window.clearTimeout(noticeTimer);
        if (message) {
          noticeTimer = window.setTimeout(() => { notice.textContent = ''; }, 5000);
        }
      }

      function formatTime(seconds) {
        if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
        const minutes = Math.floor(seconds / 60);
        const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
        return minutes + ':' + remainder;
      }

      function detailsFromName(name) {
        const withoutExtension = name.replace(/\\.[^.]+$/, '');
        const parts = withoutExtension.split(/\\s[-–—]\\s/, 2);
        return parts.length === 2
          ? { title: parts[1], artist: parts[0] }
          : { title: withoutExtension, artist: 'On your device' };
      }

      function currentTrack() {
        return tracks.find((track) => track.id === currentId) || null;
      }

      function updatePlayingState() {
        const playing = !audio.paused;
        document.getElementById('app').classList.toggle('is-playing', playing);
        document.getElementById('play-icon').style.display = playing ? 'none' : 'block';
        document.getElementById('pause-icon').style.display = playing ? 'block' : 'none';
        document.getElementById('mini-play-icon').style.display = playing ? 'none' : 'block';
        document.getElementById('mini-pause-icon').style.display = playing ? 'block' : 'none';
        document.getElementById('play-button').setAttribute('aria-label', playing ? 'Pause' : 'Play');
        document.getElementById('mini-play-button').setAttribute('aria-label', playing ? 'Pause' : 'Play');
      }

      function updateProgress() {
        const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        const value = duration ? Math.round((audio.currentTime / duration) * 1000) : 0;
        if (!isSeeking) {
          seek.value = String(value);
          miniSeek.value = String(value);
          seek.style.setProperty('--progress', (value / 10) + '%');
          miniSeek.style.setProperty('--progress', (value / 10) + '%');
        }
        document.getElementById('elapsed').textContent = formatTime(audio.currentTime);
        document.getElementById('duration').textContent = formatTime(duration);
      }

      function updateTrackLabels(track) {
        const title = track ? track.title : 'Nothing playing';
        const artist = track ? track.artist : 'Add music from your device';
        document.getElementById('current-title').textContent = title;
        document.getElementById('current-artist').textContent = artist;
        document.getElementById('mini-title').textContent = track ? track.title : 'Ready when you are';
        document.getElementById('mini-artist').textContent = track ? track.artist : 'Your offline player';
        document.getElementById('favorite-button').classList.toggle('active', Boolean(track && track.favorite));
        document.getElementById('track-count').textContent = tracks.length + (tracks.length === 1 ? ' track' : ' tracks');
        document.getElementById('empty-state').hidden = tracks.length > 0;
        document.getElementById('favorite-button').disabled = !track;
        renderList();
      }

      function renderList() {
        list.replaceChildren();
        tracks.forEach((track) => {
          const row = document.createElement('li');
          row.className = 'track-row' + (track.id === currentId ? ' selected' : '');
          row.setAttribute('data-id', track.id);

          const icon = document.createElement('span');
          icon.className = 'row-play';
          icon.innerHTML = track.id === currentId && !audio.paused
            ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
            : '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.8a1 1 0 0 1 1.5-.86l10.1 6.2a1 1 0 0 1 0 1.72l-10.1 6.2A1 1 0 0 1 8 18.2V5.8Z"/></svg>';

          const info = document.createElement('div');
          info.className = 'row-info';
          const title = document.createElement('div');
          title.className = 'row-title';
          title.textContent = track.title;
          const subtitle = document.createElement('div');
          subtitle.className = 'row-subtitle';
          subtitle.textContent = track.artist + (track.favorite ? '  ·  Favorite' : '');
          info.append(title, subtitle);

          const duration = document.createElement('span');
          duration.className = 'row-duration';
          duration.textContent = formatTime(track.duration);

          const remove = document.createElement('button');
          remove.className = 'remove-track';
          remove.type = 'button';
          remove.setAttribute('aria-label', 'Remove ' + track.title);
          remove.title = 'Remove track';
          remove.textContent = '×';
          remove.addEventListener('click', (event) => {
            event.stopPropagation();
            removeTrack(track.id);
          });

          row.append(icon, info, duration, remove);
          row.addEventListener('click', () => playTrack(track.id));
          list.append(row);
        });
      }

      async function storeTrack(track) {
        const database = await databaseReady;
        await new Promise((resolve, reject) => {
          const transaction = database.transaction('tracks', 'readwrite');
          transaction.objectStore('tracks').put(track);
          transaction.oncomplete = resolve;
          transaction.onerror = () => reject(transaction.error || new Error('Could not save this audio file.'));
          transaction.onabort = () => reject(transaction.error || new Error('Saving this audio file was cancelled.'));
        });
      }

      async function deleteTrack(id) {
        const database = await databaseReady;
        await new Promise((resolve, reject) => {
          const transaction = database.transaction('tracks', 'readwrite');
          transaction.objectStore('tracks').delete(id);
          transaction.oncomplete = resolve;
          transaction.onerror = () => reject(transaction.error || new Error('Could not remove this track.'));
          transaction.onabort = () => reject(transaction.error || new Error('Removing this track was cancelled.'));
        });
      }

      function setScanState(scanning) {
        isLibraryScanning = scanning;
        scanButton.disabled = scanning;
        scanButtonLabel.textContent = scanning ? 'Scanning device library…' : 'Scan device music library';
      }

      function clearCurrentTrack() {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        currentUrl = null;
        currentId = null;
        updateTrackLabels(null);
        updateProgress();
      }

      async function handleNativeMessage(message) {
        if (message.type === 'platform') {
          if (message.platform !== 'android') {
            scanButton.hidden = true;
            document.getElementById('storage-hint').textContent = 'Browse audio files to import music from this device.';
          } else {
            document.getElementById('storage-hint').textContent = 'Scanning reads local audio files only, after you grant permission.';
          }
          return;
        }
        if (message.type === 'library-error') {
          setScanState(false);
          showNotice(message.message);
          return;
        }
        if (message.type === 'library-scan-start') {
          scanSeenIds = new Set();
          setScanState(true);
          showNotice('Scanning local audio files…');
          return;
        }
        if (message.type === 'library-page') {
          const pageTracks = message.tracks.map((item) => {
            const existing = tracks.find((track) => track.id === item.id);
            const details = detailsFromName(item.name);
            return {
              id: item.id,
              name: item.name,
              title: details.title,
              artist: details.artist,
              favorite: existing ? existing.favorite : false,
              duration: Number(item.duration) || 0,
              uri: item.uri
            };
          });
          await Promise.all(pageTracks.map(storeTrack));
          pageTracks.forEach((track) => {
            scanSeenIds.add(track.id);
            const index = tracks.findIndex((item) => item.id === track.id);
            if (index === -1) tracks.push(track);
            else tracks[index] = track;
          });
          renderList();
          document.getElementById('track-count').textContent = tracks.length + (tracks.length === 1 ? ' track' : ' tracks');
          document.getElementById('empty-state').hidden = tracks.length > 0;
          return;
        }
        if (message.type === 'library-scan-complete') {
          const staleTracks = tracks.filter((track) => track.id.startsWith('device:') && !scanSeenIds.has(track.id));
          await Promise.all(staleTracks.map((track) => deleteTrack(track.id)));
          if (staleTracks.some((track) => track.id === currentId)) clearCurrentTrack();
          tracks = tracks.filter((track) => !track.id.startsWith('device:') || scanSeenIds.has(track.id));
          tracks.sort((a, b) => a.name.localeCompare(b.name));
          updateTrackLabels(currentTrack());
          setScanState(false);
          showNotice(message.count
            ? message.count + (message.count === 1 ? ' local track found.' : ' local tracks found.')
            : 'No local audio found. Browse files to add music.');
        }
      }

      window.receiveNativeMessage = (serializedMessage) => {
        let message;
        try {
          message = JSON.parse(serializedMessage);
        } catch (error) {
          console.error('Could not read a message from the native app.', error);
          showNotice('Could not update the device music library.');
          setScanState(false);
          return;
        }
        nativeMessageQueue = nativeMessageQueue
          .then(() => handleNativeMessage(message))
          .catch((error) => {
            console.error('Could not update the device music library.', error);
            setScanState(false);
            showNotice('Could not update the device music library. Please try again.');
          });
      };

      async function addFiles(files) {
        const added = [];
        try {
          for (const file of files) {
            if (!file.type.startsWith('audio/') && !/\\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(file.name)) {
              continue;
            }
            const details = detailsFromName(file.name);
            const track = {
              id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
              name: file.name,
              title: details.title,
              artist: details.artist,
              favorite: false,
              duration: 0,
              blob: file
            };
            await storeTrack(track);
            tracks.push(track);
            added.push(track);
          }
          renderList();
          document.getElementById('track-count').textContent = tracks.length + (tracks.length === 1 ? ' track' : ' tracks');
          document.getElementById('empty-state').hidden = tracks.length > 0;
          showNotice(added.length ? added.length + (added.length === 1 ? ' track saved for offline listening.' : ' tracks saved for offline listening.') : 'No supported audio files were selected.');
          if (!currentId && added.length) await playTrack(added[0].id);
        } catch (error) {
          console.error('Unable to add audio to the offline library.', error);
          showNotice('Could not save audio. Check the available storage on your device and try again.');
        } finally {
          fileInput.value = '';
        }
      }

      async function playTrack(id) {
        const track = tracks.find((item) => item.id === id);
        if (!track) return;
        try {
          if (currentId !== id) {
            if (currentUrl) URL.revokeObjectURL(currentUrl);
            currentId = id;
            currentUrl = track.blob ? URL.createObjectURL(track.blob) : null;
            audio.src = currentUrl || track.uri;
            audio.load();
            updateTrackLabels(track);
            updateProgress();
          }
          await audio.play();
          showNotice('');
        } catch (error) {
          console.error('Unable to play the selected audio track.', error);
          showNotice('This audio file could not be played on this device.');
          updatePlayingState();
        }
      }

      function nextTrack(direction) {
        if (!tracks.length) return;
        if (repeat === 2 && direction > 0) {
          audio.currentTime = 0;
          audio.play().catch((error) => {
            console.error('Unable to replay the current track.', error);
            showNotice('This audio file could not be played on this device.');
          });
          return;
        }
        if (shuffle && tracks.length > 1) {
          const otherTracks = tracks.filter((track) => track.id !== currentId);
          const next = otherTracks[Math.floor(Math.random() * otherTracks.length)];
          playTrack(next.id);
          return;
        }
        let nextIndex = tracks.findIndex((track) => track.id === currentId) + direction;
        if (nextIndex < 0 || nextIndex >= tracks.length) {
          if (repeat === 1) nextIndex = (nextIndex + tracks.length) % tracks.length;
          else {
            if (direction > 0) audio.pause();
            return;
          }
        }
        playTrack(tracks[nextIndex].id);
      }

      async function removeTrack(id) {
        try {
          await deleteTrack(id);
          const removed = tracks.find((track) => track.id === id);
          tracks = tracks.filter((track) => track.id !== id);
          if (currentId === id) {
            clearCurrentTrack();
          } else {
            renderList();
            document.getElementById('track-count').textContent = tracks.length + (tracks.length === 1 ? ' track' : ' tracks');
            document.getElementById('empty-state').hidden = tracks.length > 0;
          }
          if (removed) showNotice('Track removed from your library.');
        } catch (error) {
          console.error('Unable to remove a track from the offline library.', error);
          showNotice('Could not remove this track. Please try again.');
        }
      }

      async function loadLibrary() {
        try {
          const database = await databaseReady;
          const savedTracks = await new Promise((resolve, reject) => {
            const transaction = database.transaction('tracks', 'readonly');
            const query = transaction.objectStore('tracks').getAll();
            query.onsuccess = () => resolve(query.result);
            query.onerror = () => reject(query.error || new Error('Could not load the saved tracks.'));
          });
          tracks = savedTracks.sort((a, b) => a.name.localeCompare(b.name));
          updateTrackLabels(null);
        } catch (error) {
          console.error('Unable to load the offline music library.', error);
          showNotice('Could not open your offline library. Please restart the app and try again.');
        }
      }

      document.getElementById('play-button').addEventListener('click', () => {
        if (!currentId && tracks.length) {
          playTrack(tracks[0].id);
        } else if (audio.paused && currentId) {
          audio.play().catch((error) => {
            console.error('Unable to resume audio playback.', error);
            showNotice('This audio file could not be played on this device.');
          });
        } else {
          audio.pause();
        }
      });
      document.getElementById('mini-play-button').addEventListener('click', () => {
        document.getElementById('play-button').click();
      });
      document.getElementById('previous-button').addEventListener('click', () => {
        if (audio.currentTime > 3) audio.currentTime = 0;
        else nextTrack(-1);
      });
      document.getElementById('next-button').addEventListener('click', () => nextTrack(1));
      document.getElementById('shuffle-button').addEventListener('click', (event) => {
        shuffle = !shuffle;
        event.currentTarget.classList.toggle('active', shuffle);
        event.currentTarget.setAttribute('aria-pressed', String(shuffle));
      });
      document.getElementById('repeat-button').addEventListener('click', (event) => {
        repeat = (repeat + 1) % 3;
        const labels = ['Repeat off', 'Repeat all', 'Repeat one'];
        event.currentTarget.classList.toggle('active', repeat !== 0);
        event.currentTarget.setAttribute('aria-label', labels[repeat]);
        event.currentTarget.title = labels[repeat];
      });
      document.getElementById('favorite-button').addEventListener('click', async () => {
        const track = currentTrack();
        if (!track) return;
        track.favorite = !track.favorite;
        renderList();
        document.getElementById('favorite-button').classList.toggle('active', track.favorite);
        try {
          await storeTrack(track);
        } catch (error) {
          track.favorite = !track.favorite;
          renderList();
          document.getElementById('favorite-button').classList.toggle('active', track.favorite);
          console.error('Unable to save the favorite setting.', error);
          showNotice('Could not save your favorite setting.');
        }
      });
      fileInput.addEventListener('change', (event) => addFiles(Array.from(event.target.files || [])));
      scanButton.addEventListener('click', () => {
        if (isLibraryScanning) return;
        if (!window.ReactNativeWebView) {
          showNotice('Device library scanning is only available in the mobile app.');
          return;
        }
        setScanState(true);
        showNotice('Requesting access to local audio…');
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'scan-library' }));
      });

      function seekTo(input) {
        if (!Number.isFinite(audio.duration) || !audio.duration) return;
        audio.currentTime = (Number(input.value) / 1000) * audio.duration;
      }
      [seek, miniSeek].forEach((input) => {
        input.addEventListener('input', () => {
          isSeeking = true;
          const value = Number(input.value);
          seek.value = String(value);
          miniSeek.value = String(value);
          seek.style.setProperty('--progress', (value / 10) + '%');
          miniSeek.style.setProperty('--progress', (value / 10) + '%');
        });
        input.addEventListener('change', () => {
          seekTo(input);
          isSeeking = false;
          updateProgress();
        });
      });
      audio.addEventListener('timeupdate', updateProgress);
      audio.addEventListener('loadedmetadata', () => {
        const track = currentTrack();
        if (track && Number.isFinite(audio.duration)) {
          track.duration = audio.duration;
          renderList();
          storeTrack(track).catch((error) => {
            console.error('Unable to save track duration.', error);
          });
        }
        updateProgress();
      });
      audio.addEventListener('play', () => {
        updatePlayingState();
        renderList();
      });
      audio.addEventListener('pause', () => {
        updatePlayingState();
        renderList();
      });
      audio.addEventListener('ended', () => {
        if (repeat === 2) {
          audio.currentTime = 0;
          audio.play().catch((error) => {
            console.error('Unable to repeat the current track.', error);
            showNotice('This audio file could not be played on this device.');
          });
        } else {
          nextTrack(1);
        }
      });
      audio.addEventListener('error', () => {
        if (currentId) showNotice('This audio file is unavailable or uses an unsupported format.');
      });

      updatePlayingState();
      loadLibrary();
    })();
  </script>
</body>
</html>
`;

export default function App() {
  const webViewRef = useRef(null);

  const handleWebViewMessage = async (event) => {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch (error) {
      console.error('Could not read a message from the player.', error);
      return;
    }
    if (message.type !== 'scan-library') return;
    if (Platform.OS !== 'android') {
      sendToWebView(webViewRef, {
        type: 'library-error',
        message: 'Music library scanning is available on Android. Browse audio files to add music on this device.'
      });
      return;
    }

    try {
      const permission = await requestPermissionsAsync(false, ['audio']);
      if (!permission.granted) {
        sendToWebView(webViewRef, {
          type: 'library-error',
          message: permission.canAskAgain
            ? 'Allow audio access to scan the music stored on this device.'
            : 'Audio access is disabled. Allow it in app settings, or browse audio files instead.'
        });
        return;
      }

      sendToWebView(webViewRef, { type: 'library-scan-start' });
      let after;
      let count = 0;
      let hasNextPage = true;
      while (hasNextPage) {
        const page = await getAssetsAsync({
          mediaType: MediaType.audio,
          first: TRACKS_PER_PAGE,
          after
        });
        if (page.assets.length) {
          sendToWebView(webViewRef, {
            type: 'library-page',
            tracks: page.assets.map((asset) => ({
              id: 'device:' + asset.id,
              name: asset.filename,
              uri: asset.uri,
              duration: asset.duration
            }))
          });
          count += page.assets.length;
        }
        hasNextPage = page.hasNextPage && page.assets.length > 0;
        after = page.endCursor;
      }
      sendToWebView(webViewRef, { type: 'library-scan-complete', count });
    } catch (error) {
      console.error('Could not scan the device music library.', error);
      sendToWebView(webViewRef, {
        type: 'library-error',
        message: 'Could not scan local audio. Check the storage permission and try again.'
      });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0b0d10" />
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: myHtml, baseUrl: 'https://offline.stillwave.app/' }}
        javaScriptEnabled={true}
        onMessage={handleWebViewMessage}
        onLoadEnd={() => sendToWebView(webViewRef, { type: 'platform', platform: Platform.OS })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b0d10',
  },
});
