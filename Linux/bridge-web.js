/* Pont JavaScript <-> serveur local pour Spotify Portable Studio (Linux / macOS bêta).
   Implémente window.SPAndroid comme le pont Java Android : app.js reste inchangé.
   - bibliothèque : lue via /api/pick (scan) et /api/cover ;
   - lecture locale : élément <audio> HTML5 dans le navigateur (flux /api/stream/<id>, Range) ;
   - Spotify : état MPRIS/AppleScript rafraîchi en arrière-plan (/api/nowplaying) ;
   - paroles : /api/lyrics (LRCLIB + secours, cache côté serveur). */
(function () {
  'use strict';
  if (window.SPAndroid) return;
  window.__spAssetBase = '/Fonds/';

  var B = window.__SP_BOOTSTRAP || {};
  var state = {
    device: B.device || { platform: 'linux', sdk: '', model: 'Linux', version: '1.0-beta' },
    library: (B.library && Array.isArray(B.library.tracks)) ? B.library : { ok: true, tracks: [] },
    player: { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0, volume: 1, error: '' },
    nowPlaying: B.nowPlaying || { hasAccess: true, available: false, title: '', artist: '', album: '',
                                  playing: false, position: 0, duration: 0, artAt: 0, package: 'spotify' },
    spotifyCover: ''
  };

  var audio = new Audio();
  audio.preload = 'auto';
  var curId = '';

  function findTrack(id) {
    var list = state.library.tracks || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); });
  }

  function toast(msg) { if (window.__spToast) window.__spToast(msg); }

  function emitPlayer() {
    if (window.__spPlayerState) window.__spPlayerState(JSON.parse(JSON.stringify(state.player)));
  }

  function syncPlayer(playing, ready, ended, error) {
    var t = findTrack(curId);
    state.player.id = curId;
    state.player.playing = !!playing;
    state.player.ready = !!ready;
    state.player.ended = !!ended;
    state.player.pos = Math.max(0, Math.round((audio.currentTime || 0) * 1000));
    var ad = audio.duration;
    state.player.dur = (isFinite(ad) && ad > 0) ? Math.round(ad * 1000) : (t ? (t.duration || 0) : 0);
    state.player.volume = audio.volume;
    state.player.error = error || '';
    emitPlayer();
  }

  audio.addEventListener('loadedmetadata', function () { if (curId) syncPlayer(!audio.paused, true, false, ''); });
  audio.addEventListener('playing', function () { if (curId) syncPlayer(true, true, false, ''); });
  audio.addEventListener('pause', function () { if (curId && !audio.ended) syncPlayer(false, true, false, ''); });
  audio.addEventListener('ended', function () {
    if (!curId) return;
    state.player.playing = false;
    state.player.ended = true;
    state.player.ready = true;
    syncPlayer(false, true, true, '');
  });
  audio.addEventListener('error', function () {
    if (curId) syncPlayer(false, false, false, 'Lecture impossible (format non pris en charge ?)');
  });
  // Position poussée vers l'interface pendant la lecture (comme le minuteur natif Android).
  setInterval(function () {
    if (curId && !audio.paused && !audio.ended) syncPlayer(true, true, false, '');
  }, 250);

  function playAudio() {
    try {
      var pr = audio.play();
      if (pr && pr.catch) pr.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (curId) syncPlayer(false, false, false, 'Lecture impossible');
      });
    } catch (e) {
      syncPlayer(false, false, false, 'Lecture impossible');
    }
  }

  /* ------------------------------ Spotify (MPRIS) --------------------------- */

  function pollNow() {
    fetch('/api/nowplaying').then(function (r) { return r.json(); }).then(function (n) {
      if (!n) return;
      var prev = state.nowPlaying || {};
      state.nowPlaying = n;
      if (!n.available) { state.spotifyCover = ''; return; }
      if (n.artAt && n.artAt !== prev.artAt) {
        fetch('/api/spotify-cover').then(function (r) { return r.json(); }).then(function (j) {
          if (j && j.data) state.spotifyCover = j.data;
        }).catch(function () { });
      }
    }).catch(function () { });
  }
  pollNow();
  setInterval(pollNow, 900);

  /* --------------------------------- Pont ----------------------------------- */

  window.SPAndroid = {
    deviceInfo: function () { return JSON.stringify(state.device); },
    appVersion: function () { return state.device.version || '1.0-beta'; },
    toastMessage: function (m) { toast(String(m)); },
    getLibrary: function () { return JSON.stringify(state.library); },
    pickMusic: function () {
      toast('Analyse des dossiers de musique…');
      post('/api/pick').then(function (res) {
        state.library = res;
        if (window.__spLibrary) window.__spLibrary(JSON.stringify(res));
      }).catch(function () { toast('Analyse impossible'); });
    },
    removeTrack: function (id) {
      post('/api/remove', { id: id }).then(function (res) {
        state.library = res;
        if (curId === id) window.SPAndroid.stop();
        if (window.__spLibrary) window.__spLibrary(JSON.stringify(res));
      }).catch(function () { });
    },
    playTrack: function (id) {
      var t = findTrack(id);
      if (!t) { toast('Morceau introuvable'); return; }
      curId = id;
      state.player = { id: id, playing: false, ready: false, ended: false, pos: 0,
                       dur: t.duration || 0, volume: audio.volume, error: '' };
      emitPlayer();
      audio.src = '/api/stream/' + encodeURIComponent(id);
      try { audio.load(); } catch (e) { }
      playAudio();
    },
    toggle: function () {
      if (!curId) return;
      if (audio.paused) {
        if (audio.ended || state.player.ended) {
          try { audio.currentTime = 0; } catch (e) { }
          state.player.ended = false;
        }
        playAudio();
      } else {
        audio.pause();
      }
    },
    pause: function () { if (!audio.paused) audio.pause(); },
    stop: function () {
      try { audio.pause(); } catch (e) { }
      try { audio.removeAttribute('src'); audio.load(); } catch (e) { }
      curId = '';
      state.player = { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0,
                       volume: audio.volume, error: '' };
      emitPlayer();
    },
    seekTo: function (ms) {
      if (!curId) return;
      var dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration * 1000 : state.player.dur;
      var target = Math.max(0, dur > 0 ? Math.min(ms, dur) : ms);
      try { audio.currentTime = target / 1000; } catch (e) { }
      state.player.pos = Math.round(target);
      state.player.ended = false;
      emitPlayer();
    },
    setVolume: function (v) {
      var vol = Math.max(0, Math.min(1, Number(v)));
      if (isNaN(vol)) vol = 1;
      audio.volume = vol;
      state.player.volume = vol;
    },
    playerState: function () { return JSON.stringify(state.player); },
    getCover: function (id) {
      fetch('/api/cover?id=' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (j) {
        if (window.__spCover) window.__spCover(id, (j && j.data) || '');
      }).catch(function () { if (window.__spCover) window.__spCover(id, ''); });
    },
    lyrics: function (reqId, title, artist, duration, online, force) {
      post('/api/lyrics', { title: title, artist: artist, duration: duration, online: online, force: force })
        .then(function (j) { if (window.__spLyrics) window.__spLyrics(reqId, JSON.stringify(j)); })
        .catch(function () {
          if (window.__spLyrics) window.__spLyrics(reqId, JSON.stringify({ ok: true, found: false,
            reason: 'offline', message: 'Recherche de paroles impossible (serveur local injoignable).' }));
        });
    },
    nowPlaying: function () { return JSON.stringify(state.nowPlaying); },
    mediaCommand: function (cmd) {
      var c = cmd || 'playpause';
      post('/api/media', { cmd: c }).catch(function () { });
      if (c === 'play') state.nowPlaying.playing = true;
      else if (c === 'pause') state.nowPlaying.playing = false;
      else if (c === 'playpause') state.nowPlaying.playing = !state.nowPlaying.playing;
    },
    seekSpotify: function (ms) {
      post('/api/seek-spotify', { ms: ms }).catch(function () { });
      state.nowPlaying.position = ms;
    },
    hasNotificationAccess: function () { return true; },
    openNotificationAccess: function () { },
    openUrl: function (url) { if (url && /^https?:/i.test(url)) window.open(url, '_blank', 'noopener'); },
    openSpotify: function () { post('/api/open-spotify', {}).catch(function () { }); },
    spotifyCover: function () { return state.spotifyCover || ''; }
  };
})();
