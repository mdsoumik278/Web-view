import React, { useRef } from 'react';
import { StyleSheet, StatusBar } from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useNativeAudioBridge } from './audioBridge';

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
    .is-buffering .vinyl { opacity: .6; }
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
    .clear-data-button {
      display: block;
      margin: 7px auto 0;
      padding: 3px 6px;
      border: 0;
      color: #85837f;
      background: transparent;
      font-size: 10px;
    }
    .clear-data-button:active { color: #e8a878; }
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
    .app { position: relative; }
    .topbar, .content, .bottom-player { position: relative; z-index: 2; }
    .drag-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1;
      background: #000;
      opacity: 0;
      pointer-events: none;
    }
    .player-section {
      max-height: 720px;
      overflow: hidden;
      opacity: 1;
      transition: max-height .32s ease, opacity .24s ease, transform .32s ease;
      transform-origin: top center;
    }
    .sheet-handle {
      min-height: 27px;
      margin: 0 auto 9px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      touch-action: none;
      user-select: none;
    }
    .sheet-knob {
      width: 35px;
      height: 4px;
      border-radius: 5px;
      background: #8b8580;
    }
    .sheet-hint {
      color: #706d69;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 1.2px;
    }
    #app.sheet-collapsed .player-section {
      max-height: 0;
      margin: 0;
      opacity: 0;
      transform: scale(.96);
      pointer-events: none;
    }
    .library-tools {
      margin: 12px 0 10px;
      display: flex;
      gap: 8px;
    }
    .search-input, .sort-select, .playlist-input, .playlist-select {
      min-width: 0;
      border: 1px solid #ffffff12;
      border-radius: 11px;
      color: #e8e5e0;
      background: #171719;
      font-size: 12px;
    }
    .search-input { flex: 1; padding: 11px 12px; }
    .sort-select { width: 116px; padding: 0 8px; }
    .view-tabs {
      margin: 0 0 11px;
      padding: 3px;
      border-radius: 12px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 3px;
      background: #ffffff08;
    }
    .view-tab {
      min-height: 34px;
      border: 0;
      border-radius: 9px;
      color: #92908c;
      background: transparent;
      font-size: 11px;
      font-weight: 600;
    }
    .view-tab.active { color: #f2c19c; background: #e8a87817; }
    .playlist-manager {
      margin: 10px 0;
      padding: 11px;
      border: 1px solid #ffffff0c;
      border-radius: 13px;
      background: #ffffff04;
    }
    .playlist-form { display: flex; gap: 7px; }
    .playlist-input { flex: 1; padding: 9px 10px; }
    .playlist-create, .playlist-action {
      padding: 0 11px;
      border: 0;
      border-radius: 9px;
      color: #241a14;
      background: #e8a878;
      font-size: 11px;
      font-weight: 700;
    }
    .playlist-list { padding: 0; margin: 9px 0 0; list-style: none; }
    .playlist-row {
      min-height: 39px;
      display: flex;
      align-items: center;
      gap: 5px;
      border-bottom: 1px solid #ffffff0a;
    }
    .playlist-open {
      min-width: 0;
      flex: 1;
      padding: 7px 2px;
      overflow: hidden;
      border: 0;
      color: #dbd8d3;
      background: transparent;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 11px;
    }
    .playlist-row.active .playlist-open { color: #e8a878; }
    .playlist-order, .playlist-delete, .row-action {
      min-width: 28px;
      min-height: 28px;
      padding: 3px;
      border: 0;
      border-radius: 7px;
      color: #99958f;
      background: #ffffff08;
      font-size: 11px;
    }
    .track-actions { display: flex; flex: 0 0 auto; gap: 4px; }
    .track-menu {
      padding: 6px 0 2px 46px;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .track-menu[hidden] { display: none; }
    .track-menu button {
      padding: 6px 8px;
      border: 1px solid #ffffff13;
      border-radius: 8px;
      color: #d4d0ca;
      background: #ffffff08;
      font-size: 10px;
    }
    .playlist-select { max-width: 150px; padding: 5px 7px; }
    .mini-now { cursor: pointer; }
    .mini-expand {
      width: 28px;
      height: 34px;
      padding: 0;
      border: 0;
      color: #96928c;
      background: transparent;
    }
    .empty-state[hidden], .playlist-manager[hidden], .playlist-form[hidden] { display: none; }
    .bottom-player {
      flex: 0 0 auto;
      padding: 11px 24px max(16px, env(safe-area-inset-bottom));
      border-top: 1px solid #ffffff0c;
      background: #111214;
      z-index: 3;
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
    <div class="drag-backdrop" id="drag-backdrop" aria-hidden="true"></div>
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M4 9v6M8 5v14M12 8v8M16 3v18M20 9v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </div>
        <span class="brand-name">Z Player</span>
      </div>
      <div class="offline-pill"><span class="offline-dot"></span>Offline ready</div>
    </header>

    <main class="content">
      <p class="section-label">Your listening space</p>
      <section class="player-section" id="player-section" aria-label="Now playing">
        <div class="sheet-handle" id="sheet-handle" aria-label="Drag down to minimize player">
          <span class="sheet-knob"></span><span class="sheet-hint" id="sheet-hint">DRAG TO MINIMIZE</span>
        </div>
        <div class="artwork" id="main-artwork" aria-hidden="true"><div class="vinyl"><div class="vinyl-label"></div></div></div>
        <div class="now-playing">
          <div class="track-info">
            <h1 class="track-title" id="current-title">Nothing playing</h1>
            <div class="track-artist" id="current-artist">Add music from your device</div>
          </div>
          <button class="like-button" id="favorite-button" aria-label="Favorite track" title="Favorite track">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M20.8 8.7c0 5.2-8.8 10-8.8 10S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          </button>
        </div>
        <div class="playlist-form">
          <select id="player-playlist-select" class="playlist-select" aria-label="Choose a playlist"></select>
          <button class="playlist-action" id="player-add-track" type="button">Add to playlist</button>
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
        <div class="library-tools">
          <input id="search-input" class="search-input" type="search" placeholder="Search songs or artists" aria-label="Search your music">
          <select id="sort-select" class="sort-select" aria-label="Sort music">
            <option value="name">Title</option>
            <option value="artist">Artist</option>
            <option value="recent">Recently added</option>
          </select>
        </div>
        <div class="view-tabs" role="tablist" aria-label="Library views">
          <button class="view-tab active" id="library-tab" type="button" role="tab" aria-selected="true">Library</button>
          <button class="view-tab" id="favorites-tab" type="button" role="tab" aria-selected="false">Liked songs</button>
          <button class="view-tab" id="playlists-tab" type="button" role="tab" aria-selected="false">Playlists</button>
        </div>
        <div class="playlist-manager" id="playlist-manager" hidden>
          <div class="playlist-form">
            <input id="playlist-name-input" class="playlist-input" type="text" maxlength="48" placeholder="New playlist name" aria-label="Playlist name">
            <button class="playlist-create" id="create-playlist-button" type="button">Create</button>
          </div>
          <div class="playlist-form" id="playlist-edit-form" hidden style="margin-top:7px">
            <button class="playlist-action" id="rename-playlist-button" type="button">Rename selected</button>
            <button class="playlist-action" id="delete-playlist-button" type="button">Delete selected</button>
          </div>
          <ul class="playlist-list" id="playlist-list"></ul>
        </div>
        <ul class="track-list" id="track-list"></ul>
        <div id="empty-state" class="empty-state">Your music lives on your device. Scan your local library to listen offline.</div>
        <button class="add-button scan-button" id="scan-library-button" type="button">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M4 19.5h16M6.5 16.5l5.5-10 5.5 10M9 12h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span id="scan-button-label">Scan device music library</span>
        </button>
        <p id="storage-hint" class="storage-hint">Scan your Android device to find locally stored audio.</p>
        <button class="clear-data-button" id="clear-all-data-button" type="button">Clear all data</button>
        <p id="notice" class="notice" role="status" aria-live="polite"></p>
      </section>
    </main>

    <footer class="bottom-player" aria-label="Playback controls">
      <div class="mini-now" id="mini-now">
        <div class="mini-art" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M9 18V5l12-2v13M9 18c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2Zm12-2c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2ZM9 8l12-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div class="mini-info">
          <div class="mini-title" id="mini-title">Ready when you are</div>
          <div class="mini-artist" id="mini-artist">Your offline player</div>
        </div>
        <button class="mini-expand" id="mini-expand-button" type="button" aria-label="Expand player">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m7 14 5-5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button class="mini-play" id="mini-play-button" aria-label="Play">
          <svg id="mini-play-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.8a1 1 0 0 1 1.5-.86l10.1 6.2a1 1 0 0 1 0 1.72l-10.1 6.2A1 1 0 0 1 8 18.2V5.8Z"/></svg>
          <svg id="mini-pause-icon" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>
        </button>
      </div>
      <input id="mini-seek" class="mini-progress" type="range" min="0" max="1000" value="0" aria-label="Track progress">
    </footer>
  </div>

  <script>
    (() => {
      const list = document.getElementById('track-list');
      const notice = document.getElementById('notice');
      const seek = document.getElementById('seek');
      const miniSeek = document.getElementById('mini-seek');
      const scanButton = document.getElementById('scan-library-button');
      const scanButtonLabel = document.getElementById('scan-button-label');
      const searchInput = document.getElementById('search-input');
      const playlistNameInput = document.getElementById('playlist-name-input');
      let tracks = [];
      let playlists = [];
      let currentId = null;
      let currentTime = 0;
      let duration = 0;
      let isPlaying = false;
      let isBuffering = false;
      let queueIds = [];
      let isSeeking = false;
      let isLibraryScanning = false;
      let scanSeenIds = new Set();
      let nativeMessageQueue = Promise.resolve();
      let shuffle = false;
      let repeat = 0;
      let sort = 'name';
      let activeView = 'library';
      let selectedPlaylistId = null;
      let platform = 'android';
      let openTrackMenuId = null;
      let sheetExpanded = true;
      let dragStartY = null;
      let dragging = false;
      let noticeTimer;

      function showNotice(message) {
        notice.textContent = message;
        window.clearTimeout(noticeTimer);
        if (message) {
          noticeTimer = window.setTimeout(() => { notice.textContent = ''; }, 5000);
        }
      }

      function sendNative(message) {
        if (!window.ReactNativeWebView) {
          showNotice('This action is available in the mobile app.');
          return;
        }
        window.ReactNativeWebView.postMessage(JSON.stringify(message));
      }

      function trackById(id) {
        return tracks.find((track) => track.id === id) || null;
      }

      function formatTime(seconds) {
        if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
        const minutes = Math.floor(seconds / 60);
        const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
        return minutes + ':' + remainder;
      }

      function updatePlayingState() {
        const app = document.getElementById('app');
        app.classList.toggle('is-playing', isPlaying);
        app.classList.toggle('is-buffering', isBuffering);
        document.getElementById('play-icon').style.display = isPlaying ? 'none' : 'block';
        document.getElementById('pause-icon').style.display = isPlaying ? 'block' : 'none';
        document.getElementById('mini-play-icon').style.display = isPlaying ? 'none' : 'block';
        document.getElementById('mini-pause-icon').style.display = isPlaying ? 'block' : 'none';
        document.getElementById('play-button').setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
        document.getElementById('mini-play-button').setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
      }

      function updateProgress() {
        const value = duration > 0 ? Math.round((currentTime / duration) * 1000) : 0;
        if (!isSeeking) {
          seek.value = String(value);
          miniSeek.value = String(value);
          seek.style.setProperty('--progress', (value / 10) + '%');
          miniSeek.style.setProperty('--progress', (value / 10) + '%');
        }
        document.getElementById('elapsed').textContent = formatTime(currentTime);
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
        document.getElementById('favorite-button').disabled = !track;
        const artwork = document.getElementById('main-artwork');
        artwork.style.backgroundImage = track && track.artworkUri
          ? 'url("' + track.artworkUri.replace(/"/g, '%22') + '")'
          : '';
        artwork.style.backgroundSize = 'cover';
        artwork.style.backgroundPosition = 'center';
        renderList();
      }

      function visibleTracks() {
        let result = tracks;
        if (activeView === 'favorites') {
          result = tracks.filter((track) => track.favorite);
        } else if (activeView === 'playlist') {
          const playlist = playlists.find((item) => item.id === selectedPlaylistId);
          result = playlist ? playlist.trackIds.map(trackById).filter(Boolean) : [];
        }
        const query = searchInput.value.trim().toLocaleLowerCase();
        if (query) {
          result = result.filter((track) =>
            (track.title + ' ' + track.artist + ' ' + track.name).toLocaleLowerCase().includes(query)
          );
        }
        if (activeView !== 'playlist') {
          result = result.slice().sort((a, b) => {
            if (sort === 'recent') return (b.addedAt || 0) - (a.addedAt || 0);
            const left = sort === 'artist' ? a.artist : a.title;
            const right = sort === 'artist' ? b.artist : b.title;
            return left.localeCompare(right, undefined, { sensitivity: 'base' });
          });
        }
        return result;
      }

      function persistPlaylists() {
        sendNative({ type: 'save-playlists', playlists: playlists });
      }

      function renderPlaylists() {
        const playlistList = document.getElementById('playlist-list');
        const playerSelect = document.getElementById('player-playlist-select');
        const currentSelectValue = playerSelect.value;
        playlistList.replaceChildren();
        playerSelect.replaceChildren();
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = playlists.length ? 'Choose playlist' : 'Create a playlist first';
        playerSelect.append(placeholder);
        playlists.forEach((playlist, index) => {
          const option = document.createElement('option');
          option.value = playlist.id;
          option.textContent = playlist.name;
          playerSelect.append(option);

          const row = document.createElement('li');
          row.className = 'playlist-row' + (playlist.id === selectedPlaylistId ? ' active' : '');
          const open = document.createElement('button');
          open.className = 'playlist-open';
          open.type = 'button';
          open.textContent = playlist.name + ' · ' + playlist.trackIds.length;
          open.addEventListener('click', () => {
            selectedPlaylistId = playlist.id;
            activeView = 'playlist';
            updateViewTabs();
            renderList();
          });
          row.append(open);

          [-1, 1].forEach((direction) => {
            const move = document.createElement('button');
            move.className = 'playlist-order';
            move.type = 'button';
            move.textContent = direction < 0 ? '↑' : '↓';
            move.setAttribute('aria-label', direction < 0 ? 'Move playlist up' : 'Move playlist down');
            move.disabled = index + direction < 0 || index + direction >= playlists.length;
            move.addEventListener('click', () => {
              const nextIndex = index + direction;
              [playlists[index], playlists[nextIndex]] = [playlists[nextIndex], playlists[index]];
              persistPlaylists();
              renderList();
            });
            row.append(move);
          });
          playlistList.append(row);
        });
        playerSelect.value = playlists.some((item) => item.id === currentSelectValue)
          ? currentSelectValue
          : selectedPlaylistId || '';
        playerSelect.disabled = playlists.length === 0;
        document.getElementById('playlist-edit-form').hidden = !selectedPlaylistId;
      }

      function updateViewTabs() {
        const views = ['library', 'favorites', 'playlists'];
        views.forEach((view) => {
          const button = document.getElementById(view + '-tab');
          const active = (view === 'playlists' && activeView === 'playlist') || activeView === view;
          button.classList.toggle('active', active);
          button.setAttribute('aria-selected', String(active));
        });
        document.getElementById('playlist-manager').hidden = activeView !== 'playlists' && activeView !== 'playlist';
      }

      function renderList() {
        renderPlaylists();
        list.replaceChildren();
        const visible = visibleTracks();
        document.getElementById('track-count').textContent =
          visible.length + (visible.length === 1 ? ' track' : ' tracks');
        const emptyState = document.getElementById('empty-state');
        emptyState.hidden = visible.length > 0;
        if (activeView === 'favorites') emptyState.textContent = 'Your liked songs will appear here.';
        else if (activeView === 'playlist') emptyState.textContent = 'This playlist is empty. Add tracks from the library.';
        else if (tracks.length) emptyState.textContent = 'No music matches your search.';
        else emptyState.textContent = 'Your music lives on your device. Scan your local library to listen offline.';
        visible.forEach((track) => {
          const container = document.createElement('li');
          container.className = 'track-item';
          const row = document.createElement('div');
          row.className = 'track-row' + (track.id === currentId ? ' selected' : '');
          row.setAttribute('data-id', track.id);

          const icon = document.createElement('span');
          icon.className = 'row-play';
          icon.innerHTML = track.id === currentId && isPlaying
            ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
            : '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.8a1 1 0 0 1 1.5-.86l10.1 6.2a1 1 0 0 1 0 1.72l-10.1 6.2A1 1 0 0 1 8 18.2V5.8Z"/></svg>';

          const info = document.createElement('div');
          info.className = 'row-info';
          const title = document.createElement('div');
          title.className = 'row-title';
          title.textContent = track.title;
          const subtitle = document.createElement('div');
          subtitle.className = 'row-subtitle';
          subtitle.textContent = track.artist + (track.favorite ? '  ·  Liked' : '');
          info.append(title, subtitle);

          const duration = document.createElement('span');
          duration.className = 'row-duration';
          duration.textContent = formatTime(track.duration);

          const actions = document.createElement('div');
          actions.className = 'track-actions';
          if (activeView === 'playlist') {
            const playlist = playlists.find((item) => item.id === selectedPlaylistId);
            const position = playlist ? playlist.trackIds.indexOf(track.id) : -1;
            [-1, 1].forEach((direction) => {
              const move = document.createElement('button');
              move.className = 'row-action';
              move.type = 'button';
              move.textContent = direction < 0 ? '↑' : '↓';
              move.disabled = !playlist || position + direction < 0 || position + direction >= playlist.trackIds.length;
              move.addEventListener('click', (event) => {
                event.stopPropagation();
                const nextIndex = position + direction;
                [playlist.trackIds[position], playlist.trackIds[nextIndex]] =
                  [playlist.trackIds[nextIndex], playlist.trackIds[position]];
                persistPlaylists();
                renderList();
              });
              actions.append(move);
            });
            const removeFromPlaylist = document.createElement('button');
            removeFromPlaylist.className = 'row-action';
            removeFromPlaylist.type = 'button';
            removeFromPlaylist.textContent = '−';
            removeFromPlaylist.setAttribute('aria-label', 'Remove from playlist');
            removeFromPlaylist.addEventListener('click', (event) => {
              event.stopPropagation();
              playlist.trackIds = playlist.trackIds.filter((id) => id !== track.id);
              persistPlaylists();
              renderList();
            });
            actions.append(removeFromPlaylist);
          }
          const menuButton = document.createElement('button');
          menuButton.className = 'row-action';
          menuButton.type = 'button';
          menuButton.textContent = '•••';
          menuButton.setAttribute('aria-label', 'Track actions');
          menuButton.addEventListener('click', (event) => {
            event.stopPropagation();
            openTrackMenuId = openTrackMenuId === track.id ? null : track.id;
            renderList();
          });
          actions.append(menuButton);
          row.append(icon, info, duration, actions);
          row.addEventListener('click', () => playTrack(track.id));
          const menu = document.createElement('div');
          menu.className = 'track-menu';
          menu.hidden = openTrackMenuId !== track.id;
          const favoriteAction = document.createElement('button');
          favoriteAction.type = 'button';
          favoriteAction.textContent = track.favorite ? 'Remove from liked songs' : 'Add to liked songs';
          favoriteAction.addEventListener('click', () => toggleFavorite(track));
          menu.append(favoriteAction);
          playlists.forEach((playlist) => {
            const add = document.createElement('button');
            add.type = 'button';
            const alreadyAdded = playlist.trackIds.includes(track.id);
            add.textContent = (alreadyAdded ? 'Remove from ' : 'Add to ') + playlist.name;
            add.addEventListener('click', () => togglePlaylistTrack(playlist, track.id));
            menu.append(add);
          });
          const removeTrackButton = document.createElement('button');
          removeTrackButton.type = 'button';
          removeTrackButton.textContent = 'Remove from library';
          removeTrackButton.addEventListener('click', () => removeTrack(track.id));
          menu.append(removeTrackButton);
          container.append(row, menu);
          list.append(container);
        });
      }

      function setScanState(scanning) {
        isLibraryScanning = scanning;
        scanButton.disabled = scanning;
        scanButtonLabel.textContent = scanning ? 'Scanning device library…' : tracks.some((track) => track.source === 'device')
          ? 'Rescan device music library'
          : 'Scan device music library';
      }

      async function handleNativeMessage(message) {
        if (message.type === 'hydrate') {
          tracks = message.tracks || [];
          playlists = message.playlists || [];
          sort = message.sort || 'name';
          platform = message.platform;
          document.getElementById('sort-select').value = sort;
          selectedPlaylistId = playlists.length ? playlists[0].id : null;
          if (message.platform !== 'android') {
            scanButton.hidden = true;
            document.getElementById('storage-hint').textContent = 'Device music scanning is available on Android.';
          } else {
            document.getElementById('storage-hint').textContent = 'Scan to find audio stored on this device.';
          }
          updateViewTabs();
          updateTrackLabels(trackById(currentId));
          setScanState(false);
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
          message.tracks.forEach((track) => {
            const existing = trackById(track.id);
            const merged = {
              ...(existing || {}),
              ...track,
              favorite: existing ? existing.favorite : Boolean(track.favorite),
            };
            const index = tracks.findIndex((item) => item.id === track.id);
            if (index === -1) tracks.push(merged);
            else tracks[index] = merged;
            scanSeenIds.add(merged.id);
          });
          renderList();
          return;
        }
        if (message.type === 'library-scan-complete') {
          tracks = tracks.filter((track) => track.source !== 'device' || scanSeenIds.has(track.id));
          const availableIds = new Set(tracks.map((track) => track.id));
          playlists.forEach((playlist) => {
            playlist.trackIds = playlist.trackIds.filter((id) => availableIds.has(id));
          });
          persistPlaylists();
          if (!trackById(currentId)) currentId = null;
          updateTrackLabels(trackById(currentId));
          setScanState(false);
          showNotice(message.count
            ? message.count + (message.count === 1 ? ' local track found.' : ' local tracks found.')
            : 'No local audio found.');
          return;
        }
        if (message.type === 'library-cleared') {
          tracks = [];
          playlists = [];
          currentId = null;
          currentTime = 0;
          duration = 0;
          isPlaying = false;
          isBuffering = false;
          queueIds = [];
          selectedPlaylistId = null;
          activeView = 'library';
          sort = 'name';
          document.getElementById('sort-select').value = sort;
          updateViewTabs();
          updateTrackLabels(null);
          updatePlayingState();
          updateProgress();
          showNotice(message.warning || 'All library data cleared.');
          return;
        }
        if (message.type === 'playback-state') {
          const previousId = currentId;
          const previousPlaying = isPlaying;
          const previousTrack = trackById(currentId);
          const nextTrack = message.track
            ? { ...message.track, favorite: previousTrack && previousTrack.id === message.track.id ? previousTrack.favorite : Boolean(message.track.favorite) }
            : null;
          if (nextTrack) {
            const existingIndex = tracks.findIndex((track) => track.id === nextTrack.id);
            if (existingIndex < 0) tracks.push(nextTrack);
            else tracks[existingIndex] = { ...tracks[existingIndex], ...nextTrack };
          }
          currentId = nextTrack ? nextTrack.id : null;
          currentTime = Number(message.currentTime) || 0;
          duration = Number(message.duration) || 0;
          isPlaying = Boolean(message.playing);
          isBuffering = Boolean(message.isBuffering);
          if (previousId !== currentId) updateTrackLabels(nextTrack);
          if (previousId !== currentId || previousPlaying !== isPlaying) renderList();
          updatePlayingState();
          updateProgress();
          return;
        }
        if (message.type === 'track-removed') {
          tracks = tracks.filter((track) => track.id !== message.id);
          playlists.forEach((playlist) => {
            playlist.trackIds = playlist.trackIds.filter((id) => id !== message.id);
          });
          if (currentId === message.id) {
            currentId = null;
            isPlaying = false;
            currentTime = 0;
            duration = 0;
            updateTrackLabels(null);
          } else {
            renderList();
          }
          persistPlaylists();
          showNotice('Track removed from your library.');
          return;
        }
        if (message.type === 'playback-error') {
          isPlaying = false;
          isBuffering = false;
          updatePlayingState();
          showNotice(message.message || 'Could not play this track.');
          return;
        }
        if (message.type === 'bridge-error') {
          showNotice(message.message || 'Could not update the player.');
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

      function playTrack(id) {
        const track = trackById(id);
        if (!track) return;
        if (currentId === id && queueIds.includes(id)) {
          sendNative({ type: 'toggle-playback' });
          return;
        }
        let queue = visibleTracks();
        if (!queue.some((item) => item.id === id)) queue = tracks.slice();
        if (shuffle && queue.length > 1) {
          queue = queue.filter((item) => item.id !== id)
            .sort(() => Math.random() - 0.5);
          queue.unshift(track);
        }
        queueIds = queue.map((item) => item.id);
        currentId = id;
        currentTime = 0;
        duration = track.duration || 0;
        isPlaying = true;
        updateTrackLabels(track);
        updatePlayingState();
        updateProgress();
        sendNative({ type: 'play-queue', trackIds: queueIds, currentTrackId: id });
        showNotice('');
      }

      function nextTrack(direction) {
        if (!queueIds.length) {
          const queue = visibleTracks();
          if (!queue.length) return;
          queueIds = queue.map((track) => track.id);
        }
        if (shuffle && queueIds.length > 1 && direction > 0) {
          const choices = queueIds.filter((id) => id !== currentId);
          const nextId = choices[Math.floor(Math.random() * choices.length)];
          playTrack(nextId);
          return;
        }
        if (direction < 0 && currentTime > 3) {
          sendNative({ type: 'seek', seconds: 0 });
          return;
        }
        if (!currentId) {
          playTrack(queueIds[0]);
          return;
        }
        sendNative({ type: direction > 0 ? 'next-track' : 'previous-track' });
      }

      function toggleFavorite(track) {
        track.favorite = !track.favorite;
        renderList();
        if (track.id === currentId) {
          document.getElementById('favorite-button').classList.toggle('active', track.favorite);
        }
        sendNative({ type: 'set-favorite', id: track.id, favorite: track.favorite });
      }

      function togglePlaylistTrack(playlist, id) {
        if (playlist.trackIds.includes(id)) {
          playlist.trackIds = playlist.trackIds.filter((trackId) => trackId !== id);
        } else {
          playlist.trackIds.push(id);
        }
        openTrackMenuId = null;
        persistPlaylists();
        renderList();
      }

      function createPlaylist() {
        const name = playlistNameInput.value.trim();
        if (!name) {
          showNotice('Enter a name for your playlist.');
          return;
        }
        const playlist = {
          id: 'playlist:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2),
          name: name,
          trackIds: [],
        };
        playlists.push(playlist);
        selectedPlaylistId = playlist.id;
        playlistNameInput.value = '';
        activeView = 'playlist';
        updateViewTabs();
        persistPlaylists();
        renderList();
        showNotice('Playlist created.');
      }

      function removeTrack(id) {
        sendNative({ type: 'remove-track', id: id });
      }

      function setSheetExpanded(expanded) {
        sheetExpanded = expanded;
        document.getElementById('app').classList.toggle('sheet-collapsed', !expanded);
        document.getElementById('sheet-hint').textContent = expanded ? 'DRAG TO MINIMIZE' : 'TAP TO EXPAND';
        document.getElementById('main-artwork').style.transform = '';
        document.getElementById('main-artwork').style.opacity = '';
        document.getElementById('drag-backdrop').style.opacity = '0';
        document.getElementById('player-section').style.transform = '';
      }

      document.getElementById('play-button').addEventListener('click', () => {
        if (!currentId) {
          const firstTrack = visibleTracks()[0] || tracks[0];
          if (firstTrack) playTrack(firstTrack.id);
          return;
        }
        sendNative({ type: 'toggle-playback' });
      });
      document.getElementById('mini-play-button').addEventListener('click', () => {
        if (!currentId) {
          const firstTrack = visibleTracks()[0] || tracks[0];
          if (firstTrack) playTrack(firstTrack.id);
        } else {
          sendNative({ type: 'toggle-playback' });
        }
      });
      document.getElementById('previous-button').addEventListener('click', () => {
        nextTrack(-1);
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
        sendNative({ type: 'set-repeat', mode: repeat === 2 ? 'one' : repeat === 1 ? 'all' : 'off' });
      });
      document.getElementById('favorite-button').addEventListener('click', () => {
        const track = trackById(currentId);
        if (track) toggleFavorite(track);
      });
      scanButton.addEventListener('click', () => {
        if (isLibraryScanning) return;
        if (!window.ReactNativeWebView) {
          showNotice('Device library scanning is only available in the mobile app.');
          return;
        }
        setScanState(true);
        showNotice('Requesting access to local audio…');
        sendNative({ type: 'scan-library' });
      });
      document.getElementById('clear-all-data-button').addEventListener('click', () => {
        sendNative({ type: 'clear-all-data' });
      });

      function seekTo(input) {
        if (!duration) return;
        currentTime = (Number(input.value) / 1000) * duration;
        sendNative({ type: 'seek', seconds: currentTime });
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
      document.getElementById('library-tab').addEventListener('click', () => {
        activeView = 'library';
        updateViewTabs();
        renderList();
      });
      document.getElementById('favorites-tab').addEventListener('click', () => {
        activeView = 'favorites';
        updateViewTabs();
        renderList();
      });
      document.getElementById('playlists-tab').addEventListener('click', () => {
        activeView = 'playlists';
        updateViewTabs();
        renderList();
      });
      searchInput.addEventListener('input', renderList);
      document.getElementById('sort-select').addEventListener('change', (event) => {
        sort = event.currentTarget.value;
        renderList();
        sendNative({ type: 'set-sort', sort: sort });
      });
      document.getElementById('create-playlist-button').addEventListener('click', createPlaylist);
      playlistNameInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') createPlaylist();
      });
      document.getElementById('rename-playlist-button').addEventListener('click', () => {
        const playlist = playlists.find((item) => item.id === selectedPlaylistId);
        const name = playlistNameInput.value.trim();
        if (!playlist || !name) {
          showNotice('Choose a playlist and enter its new name.');
          return;
        }
        playlist.name = name;
        playlistNameInput.value = '';
        persistPlaylists();
        renderList();
        showNotice('Playlist renamed.');
      });
      document.getElementById('delete-playlist-button').addEventListener('click', () => {
        playlists = playlists.filter((item) => item.id !== selectedPlaylistId);
        selectedPlaylistId = playlists.length ? playlists[0].id : null;
        if (activeView === 'playlist') activeView = 'playlists';
        persistPlaylists();
        updateViewTabs();
        renderList();
        showNotice('Playlist deleted.');
      });
      document.getElementById('player-add-track').addEventListener('click', () => {
        const track = trackById(currentId);
        const playlist = playlists.find((item) => item.id === document.getElementById('player-playlist-select').value);
        if (!track || !playlist) {
          showNotice('Choose a playlist and start a track first.');
          return;
        }
        if (playlist.trackIds.includes(track.id)) {
          showNotice('This track is already in that playlist.');
          return;
        }
        togglePlaylistTrack(playlist, track.id);
        showNotice('Added to ' + playlist.name + '.');
      });
      document.getElementById('mini-now').addEventListener('click', (event) => {
        if (event.target.closest('button')) return;
        setSheetExpanded(true);
      });
      document.getElementById('mini-expand-button').addEventListener('click', () => setSheetExpanded(true));

      const sheetHandle = document.getElementById('sheet-handle');
      let miniTouchStartY = null;
      sheetHandle.addEventListener('touchstart', (event) => {
        dragStartY = event.touches[0].clientY;
        dragging = false;
      }, { passive: true });
      sheetHandle.addEventListener('touchmove', (event) => {
        if (dragStartY === null) return;
        const delta = event.touches[0].clientY - dragStartY;
        if (Math.abs(delta) > 6) dragging = true;
        const progress = Math.max(0, Math.min(1, (sheetExpanded ? 1 - delta / 180 : -delta / 180)));
        const artwork = document.getElementById('main-artwork');
        artwork.style.transform = 'scale(' + (0.84 + progress * 0.16) + ')';
        artwork.style.opacity = String(0.35 + progress * 0.65);
        document.getElementById('player-section').style.transform = 'translateY(' + Math.max(0, delta * 0.18) + 'px)';
        document.getElementById('drag-backdrop').style.opacity = String((1 - progress) * 0.3);
      }, { passive: true });
      sheetHandle.addEventListener('touchend', (event) => {
        if (dragStartY === null) return;
        const delta = event.changedTouches[0].clientY - dragStartY;
        if (Math.abs(delta) > 55) setSheetExpanded(delta < 0);
        else if (!dragging) setSheetExpanded(!sheetExpanded);
        else setSheetExpanded(sheetExpanded);
        dragStartY = null;
        dragging = false;
      }, { passive: true });
      sheetHandle.addEventListener('touchcancel', () => {
        dragStartY = null;
        dragging = false;
        setSheetExpanded(sheetExpanded);
      }, { passive: true });
      const miniNow = document.getElementById('mini-now');
      miniNow.addEventListener('touchstart', (event) => {
        miniTouchStartY = event.target.closest('button') ? null : event.touches[0].clientY;
      }, { passive: true });
      miniNow.addEventListener('touchend', (event) => {
        if (miniTouchStartY !== null && miniTouchStartY - event.changedTouches[0].clientY > 35) {
          setSheetExpanded(true);
        }
        miniTouchStartY = null;
      }, { passive: true });

      let pullStartY = null;
      const content = document.querySelector('.content');
      content.addEventListener('touchstart', (event) => {
        if (content.scrollTop === 0 && !event.target.closest('input, select, button')) {
          pullStartY = event.touches[0].clientY;
        } else {
          pullStartY = null;
        }
      }, { passive: true });
      content.addEventListener('touchend', (event) => {
        if (platform === 'android' && pullStartY !== null &&
            event.changedTouches[0].clientY - pullStartY > 95 && activeView === 'library') {
          scanButton.click();
        }
        pullStartY = null;
      }, { passive: true });

      updateViewTabs();
      updatePlayingState();
      updateProgress();
      renderList();
      sendNative({ type: 'app-ready' });
    })();
  </script>
</body>
</html>
`;

export default function App() {
  const webViewRef = useRef(null);
  const isExpoGo = Boolean(Constants.expoGoConfig);
  const handleWebViewMessage = useNativeAudioBridge(webViewRef, isExpoGo);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#0b0d10" />
        <WebView
          ref={webViewRef}
          originWhitelist={['https://offline.stillwave.app']}
          source={{ html: myHtml, baseUrl: 'https://offline.stillwave.app/' }}
          allowFileAccess={true}
          javaScriptEnabled={true}
          onMessage={handleWebViewMessage}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b0d10',
  },
});
