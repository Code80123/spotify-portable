/* Pont JavaScript <-> natif pour la version iOS (WKWebView).
   Définit window.SPAndroid avec la même interface que le pont Java Android : app.js reste inchangé.
   Les appels synchrones lisent un cache d'état tenu à jour par le natif (window.__spNative.*),
   les actions sont envoyées à Swift via window.webkit.messageHandlers.sp. */
(function () {
  'use strict';
  if (window.SPAndroid) return; // pont natif Android déjà présent
  window.__spAssetBase = 'Fonds/';

  var state = {
    device: { platform: 'ios', sdk: 0, model: 'iPhone', version: '1.1.0' },
    library: { ok: true, tracks: [] },
    player: { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0, volume: 1, error: '' },
    nowPlaying: { hasAccess: true, available: false, title: '', artist: '', album: '', playing: false,
                  duration: 0, position: 0, artAt: 0, package: '', spotifyCover: '' }
  };

  function post(msg) {
    try { window.webkit.messageHandlers.sp.postMessage(msg); } catch (e) { }
  }

  function parse(s) {
    try { return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return null; }
  }

  // Appelé par Swift (evaluateJavaScript). Les fonctions __spXxx de app.js existent déjà au moment
  // où le natif répond (script exécuté jusqu'au bout avant de traiter les messages).
  window.__spNative = {
    device: function (json) {
      var d = parse(json);
      if (d) state.device = d;
      // app.js est déjà initialisé avec les valeurs par défaut du pont : on rafraîchit l'écran « À propos ».
      try {
        var info = state.device || {};
        var ver = document.getElementById('verLabel');
        var about = document.getElementById('aboutInfo');
        if (ver) ver.textContent = info.version || '1.1.0';
        if (about) about.textContent = 'Version ' + (info.version || '1.1.0') + ' · ' + (info.model || 'iPhone') + ' · SDK ' + (info.sdk || '');
      } catch (e) { }
    },
    library: function (json) {
      var j = parse(json);
      if (j) state.library = j;
      if (window.__spLibrary) window.__spLibrary(json);
    },
    player: function (json) {
      var st = parse(json);
      if (st) state.player = st;
      if (window.__spPlayerState) window.__spPlayerState(st);
    },
    nowPlaying: function (json) {
      var n = parse(json);
      if (n) state.nowPlaying = n;
      if (window.__spResume) window.__spResume();
    }
  };

  window.SPAndroid = {
    deviceInfo: function () { return JSON.stringify(state.device); },
    appVersion: function () { return state.device.version || '1.1.0'; },
    toastMessage: function (m) { if (window.__spToast) window.__spToast(String(m)); },
    getLibrary: function () { return JSON.stringify(state.library); },
    pickMusic: function () { post({ action: 'pickMusic' }); },
    removeTrack: function (id) { post({ action: 'remove', id: id }); },
    playTrack: function (id) { post({ action: 'play', id: id }); },
    toggle: function () { post({ action: 'toggle' }); },
    pause: function () { post({ action: 'pause' }); },
    stop: function () { post({ action: 'stop' }); },
    seekTo: function (ms) { post({ action: 'seek', ms: ms }); },
    setVolume: function (v) { post({ action: 'volume', v: v }); },
    playerState: function () { return JSON.stringify(state.player); },
    getCover: function (id) { post({ action: 'cover', id: id }); },
    lyrics: function (reqId, title, artist, duration, online, force) {
      post({ action: 'lyrics', reqId: reqId, title: title, artist: artist, duration: duration, online: online, force: force });
    },
    // iOS ne permet pas de lire les notifications d'une autre application (Spotify) :
    // on simule « accès accordé, aucune lecture Spotify » pour masquer la carte d'autorisation.
    nowPlaying: function () { return JSON.stringify(state.nowPlaying); },
    mediaCommand: function (cmd) { post({ action: 'openSpotify' }); },
    seekSpotify: function (ms) { },
    hasNotificationAccess: function () { return true; },
    openNotificationAccess: function () { },
    openUrl: function (url) { post({ action: 'openUrl', url: url }); },
    openSpotify: function () { post({ action: 'openSpotify' }); },
    spotifyCover: function () { return ''; }
  };

  // Signale au natif que le pont est prêt : Swift renvoie l'appareil, la bibliothèque et l'état du lecteur.
  post({ action: 'ready' });
})();
