/* Spotify Portable Android — logique de l'interface WebView.
   Communique avec l'app Java via window.SPAndroid (pont @JavascriptInterface) ;
   reçoit les événements par window.__spPlayerState, __spLyrics, __spCover, __spLibrary, __spResume, __spToast. */
(function () {
  'use strict';

  var FONDS = ['aurore', 'boreale', 'brume', 'dunes', 'encre', 'foret', 'houle', 'kyoto', 'lac', 'mono', 'montagne', 'nebuleuse', 'neon', 'nuit', 'ocean', 'pluie', 'sakura', 'sommet'];
  var FONDS_LABEL = {
    aurore: 'Aurore', boreale: 'Boréale', brume: 'Brume', dunes: 'Dunes', encre: 'Encre', foret: 'Forêt',
    houle: 'Houle', kyoto: 'Kyoto', lac: 'Lac', mono: 'Mono', montagne: 'Montagne', nebuleuse: 'Nébuleuse',
    neon: 'Néon', nuit: 'Nuit', ocean: 'Océan', pluie: 'Pluie', sakura: 'Sakura', sommet: 'Sommet'
  };
  var SWATCHES = ['#1ed760', '#38bdf8', '#a78bfa', '#fb7185', '#fbbf24', '#f4f4f5'];
  var SOURCES = { lrclib: 'LRCLIB', qqmusic: 'QQ Music', netease: 'NetEase', lyricsovh: 'Lyrics.ovh', songsear: 'Songsear' };
  var ASSET_BASE = (window.__spAssetBase != null ? String(window.__spAssetBase) : 'file:///android_asset/Fonds/');
  var STORE_KEY = 'sp-android-settings-v1';
  var DEFAULTS = { bg: 'aurore', accent: '#1ed760', glass: 42, blur: 16, shade: 42, animate: true, online: true, vol: 100 };

  var IC = {
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.2-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="4.5" width="4" height="15" rx="1.4"/><rect x="13.5" y="4.5" width="4" height="15" rx="1.4"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>',
    lines: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 11h10M4 16h13M4 21h7"/></svg>',
    noteOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M3 3l18 18"/></svg>'
  };

  var S = {
    view: 'now',
    settings: null,
    library: [],
    covers: {},
    coverPending: {},
    coverQueue: [],
    coverBusy: false,
    _endHandled: '',
    local: { id: '', playing: false, ready: false, pos: 0, dur: 0, volume: 1, error: '' },
    localAt: 0,
    spotify: { hasAccess: true, available: false, title: '', artist: '', album: '', playing: false, duration: 0, position: 0, artAt: 0, art: '', package: '' },
    spotifyAt: 0,
    spotifyArtAt: -1,
    lyrics: { key: '', status: 'idle', lines: [], synced: false, active: -1, els: null, scrollEl: null, source: '', cached: false, message: '', instrumental: false },
    reqSeq: 0,
    ctxKey: null,
    seekDrag: false,
    lastPollAt: 0,
    ui: {},
    _libSig: ''
  };

  /* ------------------------------- Utilitaires ------------------------------ */

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function parseJson(s, fb) {
    if (typeof s !== 'string' || !s) return fb;
    try { return JSON.parse(s); } catch (e) { return fb; }
  }

  function call(name) {
    var b = window.SPAndroid;
    if (!b || typeof b[name] !== 'function') return null;
    var args = Array.prototype.slice.call(arguments, 1);
    try { return b[name].apply(b, args); } catch (e) { return null; }
  }

  function hasBridge(name) {
    var b = window.SPAndroid;
    return !!(b && typeof b[name] === 'function');
  }

  function toInt(v, d) {
    var n = parseInt(v, 10);
    return isNaN(n) ? d : n;
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n) || h.length !== 6) return [30, 215, 96];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function setRangeFill(el) {
    if (!el) return;
    var min = parseFloat(el.min) || 0, max = parseFloat(el.max) || 100, v = parseFloat(el.value) || 0;
    var pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--fill', Math.max(0, Math.min(100, pct)).toFixed(1) + '%');
  }

  var toastTimer = 0;
  function showToast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* --------------------------------- Paroles -------------------------------- */

  function cleanLyricsText(raw) {
    if (raw == null) return '';
    var s = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* Analyse un texte LRC (horodatages [mm:ss.xx], [offset:ms]) ou des paroles simples. */
  function parseLrc(raw) {
    var text = cleanLyricsText(raw);
    if (!text) return { synced: false, lines: [] };
    var offset = 0;
    var rawLines = text.split('\n');
    var synced = [];
    var rxStamp = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    var metaRx = /^\s*\[([a-zA-Z#]+):([^\]]*)\]\s*$/;
    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i];
      var meta = metaRx.exec(line);
      if (meta) {
        if (meta[1].toLowerCase() === 'offset') offset = toInt(String(meta[2]).trim(), 0) || 0;
        continue;
      }
      var m, pos = 0, stamps = [];
      rxStamp.lastIndex = 0;
      while ((m = rxStamp.exec(line)) !== null) {
        if (line.slice(pos, m.index).trim().length > 0) break;
        var frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
        stamps.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
        pos = rxStamp.lastIndex;
      }
      if (!stamps.length) continue;
      var body = line.slice(pos).trim();
      for (var k = 0; k < stamps.length; k++) synced.push({ t: Math.max(0, stamps[k] - offset / 1000), text: body });
    }
    if (synced.length >= 1) {
      synced.sort(function (a, b) { return a.t - b.t; });
      return { synced: true, lines: synced };
    }
    var plain = [];
    for (var j = 0; j < rawLines.length; j++) {
      var l = rawLines[j];
      if (metaRx.test(l)) continue;
      plain.push({ t: null, text: l.replace(/\s+$/, '') });
    }
    while (plain.length && !plain[0].text.trim()) plain.shift();
    while (plain.length && !plain[plain.length - 1].text.trim()) plain.pop();
    return { synced: false, lines: plain };
  }

  function lyricsLineAt(lines, sec) {
    if (!lines || !lines.length) return -1;
    if (sec === null || sec === undefined || isNaN(sec)) return -1;
    var lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (lines[mid].t <= sec + 0.05) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function lyricsSourceName(source, cached) {
    var base = SOURCES[source] || source || 'LRCLIB';
    return cached ? base + ' · cache' : base;
  }

  /* --------------------------------- Réglages ------------------------------- */

  function loadSettings() {
    var s = {}, k;
    for (k in DEFAULTS) s[k] = DEFAULTS[k];
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          if (typeof o.bg === 'string' && (o.bg === '' || FONDS.indexOf(o.bg) >= 0)) s.bg = o.bg;
          if (typeof o.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.accent)) s.accent = o.accent;
          if (typeof o.glass === 'number') s.glass = Math.max(18, Math.min(88, Math.round(o.glass)));
          if (typeof o.blur === 'number') s.blur = Math.max(0, Math.min(30, Math.round(o.blur)));
          if (typeof o.shade === 'number') s.shade = Math.max(0, Math.min(85, Math.round(o.shade)));
          if (typeof o.animate === 'boolean') s.animate = o.animate;
          if (typeof o.online === 'boolean') s.online = o.online;
          if (typeof o.vol === 'number') s.vol = Math.max(0, Math.min(100, Math.round(o.vol)));
        }
      }
    } catch (e) { }
    return s;
  }

  function saveSettings() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.settings)); } catch (e) { }
  }

  function applySettings() {
    var s = S.settings, root = document.documentElement.style;
    root.setProperty('--accent', s.accent);
    root.setProperty('--accent-rgb', hexToRgb(s.accent).join(','));
    root.setProperty('--glass', (s.glass / 100).toFixed(2));
    root.setProperty('--blur', s.blur + 'px');
    root.setProperty('--shade', (s.shade / 100).toFixed(2));
    applyBackground();
  }

  function applyBackground() {
    var bgImg = $('#bgImg'), s = S.settings;
    if (s.bg && FONDS.indexOf(s.bg) >= 0) {
      var url = 'url("' + ASSET_BASE + s.bg + '.jpg")';
      if (S._bgShown !== s.bg) { S._bgShown = s.bg; bgImg.style.backgroundImage = url; }
      bgImg.classList.add('on');
    } else {
      S._bgShown = '';
      bgImg.classList.remove('on');
    }
    bgImg.classList.toggle('anim', !!s.animate && !!s.bg);
    $$('.bg-tile').forEach(function (el) {
      el.classList.toggle('sel', el.getAttribute('data-bg') === (s.bg || ''));
    });
  }

  function syncAmbianceUi() {
    var s = S.settings;
    $$('.swatch').forEach(function (el) {
      el.classList.toggle('sel', (el.getAttribute('data-color') || '').toLowerCase() === s.accent.toLowerCase());
    });
    $('#accentPicker').value = s.accent;
    $('#rGlass').value = s.glass; $('#vGlass').textContent = s.glass + ' %';
    $('#rBlur').value = s.blur; $('#vBlur').textContent = s.blur + ' px';
    $('#rShade').value = s.shade; $('#vShade').textContent = s.shade + ' %';
    $('#volRange').value = s.vol; $('#volVal').textContent = s.vol + ' %';
    setRangeFill($('#rGlass')); setRangeFill($('#rBlur')); setRangeFill($('#rShade')); setRangeFill($('#volRange'));
    $('#tAnimate').checked = !!s.animate;
    $('#tOnline').checked = !!s.online;
  }

  function setAccent(c) {
    S.settings.accent = c;
    saveSettings();
    applySettings();
    syncAmbianceUi();
  }

  /* ------------------------------ Construction UI --------------------------- */

  function buildBgGrid() {
    var html = '<button type="button" class="bg-tile none" data-bg=""><span class="sel-mark">' + IC.check + '</span><span class="lbl">Aucun</span></button>';
    FONDS.forEach(function (n) {
      html += '<button type="button" class="bg-tile" data-bg="' + n + '" style="background-image:url(\'' + ASSET_BASE + n + '.jpg\')">'
        + '<span class="sel-mark">' + IC.check + '</span><span class="lbl">' + esc(FONDS_LABEL[n] || n) + '</span></button>';
    });
    var grid = $('#bgGrid');
    grid.innerHTML = html;
    grid.addEventListener('click', function (ev) {
      var t = ev.target.closest('.bg-tile');
      if (!t) return;
      S.settings.bg = t.getAttribute('data-bg');
      saveSettings();
      applySettings();
    });
  }

  function buildSwatches() {
    var el = $('#swatches');
    el.innerHTML = SWATCHES.map(function (c) {
      return '<button type="button" class="swatch" data-color="' + c + '" style="background:' + c + '" aria-label="Couleur ' + c + '"></button>';
    }).join('');
    el.addEventListener('click', function (ev) {
      var t = ev.target.closest('.swatch');
      if (!t) return;
      setAccent(t.getAttribute('data-color'));
    });
  }

  function switchView(name) {
    S.view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.getAttribute('data-view') === name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-tab') === name); });
    if (name === 'now') {
      requestAnimationFrame(function () {
        scrollToActive(true);
        if (S.lyrics.status === 'idle' || (S.ctxKey && S.lyrics.key !== S.ctxKey)) tick();
      });
    }
  }

  /* ------------------------------- Bibliothèque ----------------------------- */

  function findTrack(id) {
    for (var i = 0; i < S.library.length; i++) if (S.library[i].id === id) return S.library[i];
    return null;
  }

  function loadLibrary() {
    var j = parseJson(call('getLibrary'), null);
    S.library = (j && Array.isArray(j.tracks)) ? j.tracks : [];
  }

  function loadCover(id) {
    if (!id || S.covers[id] || S.coverPending[id]) return;
    if (!hasBridge('getCover')) return;
    S.coverPending[id] = true;
    S.coverQueue.push(id);
    pumpCovers();
  }

  // Une seule pochette demandée à la fois : évite de lancer des dizaines de lectures disque en parallèle
  // sur une grande bibliothèque.
  function pumpCovers() {
    if (S.coverBusy) return;
    while (S.coverQueue.length) {
      var id = S.coverQueue.shift();
      if (!id || !S.coverPending[id]) continue;
      S.coverBusy = true;
      try { window.SPAndroid.getCover(id); } catch (e) {
        S.coverBusy = false; S.coverPending[id] = false;
      }
      return;
    }
  }

  function applyCover(id, url) {
    var els = document.querySelectorAll('[data-cover-id]');
    for (var i = 0; i < els.length; i++) {
      if (els[i].getAttribute('data-cover-id') === id) {
        els[i].style.backgroundImage = 'url("' + url + '")';
        els[i].classList.add('has-art');
      }
    }
    if (S.local.id === id) { S.ui.artSig = ''; }
  }

  function renderLibrary() {
    var list = $('#trackList');
    var n = S.library.length;
    $('#libCount').textContent = n + (n > 1 ? ' morceaux' : ' morceau');
    $('#libEmpty').classList.toggle('hidden', n > 0);
    if (!n) { list.innerHTML = ''; S._libSig = ''; return; }
    var html = '';
    for (var i = 0; i < n; i++) {
      var t = S.library[i];
      var sub = esc(t.artist || 'Artiste inconnu') + ' · ' + fmtTime((t.duration || 0) / 1000);
      html += '<div class="track" data-id="' + esc(t.id) + '">'
        + '<button type="button" class="t-main">'
        + '<div class="t-cover" data-cover-id="' + esc(t.id) + '">' + IC.note + '</div>'
        + '<div class="t-info"><div class="t-title">' + esc(t.title || 'Sans titre') + '</div><div class="t-artist">' + sub + '</div></div>'
        + '</button>'
        + '<div class="t-side"><div class="t-eq"><i></i><i></i><i></i></div>'
        + '<button type="button" class="t-more" aria-label="Retirer de la bibliothèque">' + IC.x + '</button></div>'
        + '</div>';
    }
    list.innerHTML = html;
    S._libSig = '';
    for (var j = 0; j < n; j++) {
      var tr = S.library[j];
      if (S.covers[tr.id]) applyCover(tr.id, S.covers[tr.id]);
      else if (tr.cover) loadCover(tr.id);
    }
    syncLibraryActive();
  }

  function syncLibraryActive() {
    var sig = (S.local.id || '') + '|' + (S.local.playing ? '1' : '0');
    if (S._libSig === sig) return;
    S._libSig = sig;
    var rows = document.querySelectorAll('#trackList .track');
    for (var i = 0; i < rows.length; i++) {
      var id = rows[i].getAttribute('data-id');
      rows[i].classList.toggle('active', id === S.local.id);
      rows[i].classList.toggle('playing', id === S.local.id && S.local.playing);
    }
  }

  function playLocalTrack(id) {
    var t = findTrack(id);
    if (!t) return;
    call('playTrack', id);
    S.local = { id: id, playing: false, ready: false, pos: 0, dur: t.duration || 0, volume: (S.settings.vol || 100) / 100, error: '' };
    S.localAt = Date.now();
  }

  function onTrackTap(id) {
    if (S.local.id === id) { call('toggle'); return; }
    playLocalTrack(id);
    switchView('now');
    tick();
  }

  function removeTrack(id) {
    call('removeTrack', id);
    S.library = S.library.filter(function (t) { return t.id !== id; });
    delete S.covers[id];
    delete S.coverPending[id];
    if (S._endHandled === id) S._endHandled = '';
    if (S.local.id === id) {
      S.local = { id: '', playing: false, ready: false, pos: 0, dur: 0, volume: (S.settings.vol || 100) / 100, error: '' };
    }
    renderLibrary();
    showToast('Morceau retiré de la bibliothèque');
  }

  /* ------------------------------- Lecture en cours ------------------------- */

  function pollSpotify() {
    var n = parseJson(call('nowPlaying'), null);
    if (!n) return;
    var prev = S.spotify;
    var changed = false;
    ['hasAccess', 'available', 'title', 'artist', 'album', 'playing', 'duration'].forEach(function (k) {
      if (prev[k] !== n[k]) changed = true;
    });
    S.spotify = {
      hasAccess: !!n.hasAccess, available: !!n.available,
      title: n.title || '', artist: n.artist || '', album: n.album || '',
      playing: !!n.playing, duration: +n.duration || 0, position: +n.position || 0,
      artAt: +n.artAt || 0, art: prev.art || '', package: n.package || ''
    };
    S.spotifyAt = Date.now();
    if (!S.spotify.available) {
      S.spotify.art = '';
      S.spotifyArtAt = S.spotify.artAt;
    } else if (S.spotify.artAt !== S.spotifyArtAt) {
      S.spotifyArtAt = S.spotify.artAt;
      var art = call('spotifyCover');
      if (typeof art === 'string' && art.indexOf('data:image') === 0) S.spotify.art = art;
    }
    if (changed) updateChrome();
  }

  function currentTrack() {
    var sp = S.spotify, lo = S.local;
    var localCtx = null;
    if (lo.id) {
      var t = findTrack(lo.id);
      if (t) {
        localCtx = {
          kind: 'local', id: lo.id, title: t.title || '', artist: t.artist || '', album: t.album || '',
          duration: t.duration ? t.duration / 1000 : (lo.dur / 1000), art: S.covers[lo.id] || ''
        };
      }
    }
    var spCtx = null;
    if (sp.available && sp.title) {
      spCtx = {
        kind: 'spotify', id: 'spotify', title: sp.title, artist: sp.artist, album: sp.album,
        duration: sp.duration > 0 ? sp.duration / 1000 : 0, art: sp.art || ''
      };
    }
    if (localCtx && lo.playing) return localCtx;
    if (spCtx && sp.playing) return spCtx;
    if (localCtx) return localCtx;
    return spCtx;
  }

  function ctxKey(c) {
    return c ? (c.kind + '|' + String(c.title).toLowerCase() + '|' + String(c.artist).toLowerCase() + '|' + Math.round(c.duration || 0)) : '';
  }

  function ctxDurMs(ctx) {
    if (!ctx) return 0;
    if (ctx.kind === 'local') return S.local.dur > 0 ? S.local.dur : Math.round((ctx.duration || 0) * 1000);
    return S.spotify.duration > 0 ? S.spotify.duration : Math.round((ctx.duration || 0) * 1000);
  }

  function currentPositionMs(ctx) {
    if (!ctx) return 0;
    var now = Date.now();
    if (ctx.kind === 'local') {
      var lo = S.local;
      var pos = (lo.pos || 0) + (lo.playing ? Math.max(0, now - (S.localAt || now)) : 0);
      if (lo.dur > 0 && pos > lo.dur) pos = lo.dur;
      return Math.max(0, pos);
    }
    var sp = S.spotify;
    var p = (sp.position || 0) + (sp.playing ? Math.max(0, now - (S.spotifyAt || now)) : 0);
    if (sp.duration > 0 && p > sp.duration) p = sp.duration;
    return Math.max(0, p);
  }

  function nextLocal(dir, stopAtEnd) {
    if (!S.local.id || !S.library.length) return false;
    var idx = -1;
    for (var i = 0; i < S.library.length; i++) if (S.library[i].id === S.local.id) { idx = i; break; }
    if (idx < 0) return false;
    var n = idx + dir;
    if (n < 0 || n >= S.library.length) {
      if (stopAtEnd) return false;
      n = (n + S.library.length) % S.library.length;
    }
    playLocalTrack(S.library[n].id);
    tick();
    return true;
  }

  // Enchaînement automatique : quand un morceau local se termine, on lance le suivant de la bibliothèque.
  // Sur le dernier morceau, la lecture s'arrête (le bouton Lecture permet de réécouter depuis le début).
  function autoAdvance() {
    nextLocal(1, true);
  }

  /* --------------------------------- Paroles UI ----------------------------- */

  function stateHtml(icon, title, desc) {
    return '<div class="lyrics-state"><div class="st-ic">' + icon + '</div><strong>' + esc(title) + '</strong><span>' + esc(desc) + '</span></div>';
  }

  function requestLyrics(ctx, force) {
    if (!ctx) return;
    var key = ctxKey(ctx);
    if (!force && S.lyrics.key === key && S.lyrics.status !== 'idle') return;
    var reqId = ++S.reqSeq;
    S.lyrics = { key: key, status: 'loading', lines: [], synced: false, active: -1, els: null, scrollEl: null, source: '', cached: false, message: '', instrumental: false };
    renderLyrics();
    if (!hasBridge('lyrics')) {
      S.lyrics.status = 'none';
      S.lyrics.message = 'Recherche de paroles indisponible.';
      renderLyrics();
      return;
    }
    try {
      window.SPAndroid.lyrics(reqId, ctx.title || '', ctx.artist || '', ctx.duration || 0, !!S.settings.online, !!force);
    } catch (e) {
      S.lyrics.status = 'none';
      S.lyrics.message = 'Recherche de paroles impossible.';
      renderLyrics();
    }
  }

  function renderLyrics() {
    var body = $('#lyricsBody'), badge = $('#lyricsBadge'), L = S.lyrics, spin = $('#btnRefreshLyrics');
    spin.classList.toggle('spin', L.status === 'loading');
    if (L.status === 'ready' && L.lines.length) {
      badge.textContent = lyricsSourceName(L.source, L.cached) + (L.synced ? '' : ' · texte');
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
      badge.textContent = '';
    }

    if (L.status === 'idle') {
      var ctx = currentTrack();
      body.innerHTML = ctx
        ? stateHtml(IC.lines, 'Prêt pour les paroles', 'Les paroles de « ' + ctx.title + ' » s’afficheront ici.')
        : stateHtml(IC.lines, 'Aucune lecture en cours', 'Lancez un morceau dans Spotify ou dans Ma musique.');
      return;
    }
    if (L.status === 'loading') {
      var bars = [70, 52, 84, 46, 66, 58];
      body.innerHTML = '<div class="lyrics-skel">'
        + bars.map(function (w) { return '<div class="skel-bar" style="width:' + w + '%"></div>'; }).join('')
        + '<div class="skel-status">Recherche des paroles…</div></div>';
      return;
    }
    if (L.status === 'none') {
      body.innerHTML = stateHtml(IC.noteOff, 'Paroles introuvables', L.message || 'Aucune source ne propose les paroles de ce morceau.');
      return;
    }
    if (L.instrumental && !L.lines.length) {
      body.innerHTML = stateHtml(IC.note, 'Morceau instrumental', 'Ce titre n’a pas de paroles.');
      return;
    }
    if (!L.lines.length) {
      body.innerHTML = stateHtml(IC.lines, 'Paroles vides', L.message || 'La source n’a renvoyé aucun texte exploitable.');
      return;
    }
    if (L.synced) {
      var sc = document.createElement('div');
      sc.className = 'lyrics-scroll';
      L.els = [];
      var frag = document.createDocumentFragment();
      for (var i = 0; i < L.lines.length; i++) {
        var ln = L.lines[i], el = document.createElement('div');
        el.className = 'lyr-line' + (ln.text ? '' : ' gap');
        el.textContent = ln.text ? ln.text : '\u00a0';
        frag.appendChild(el);
        L.els.push(el);
      }
      sc.appendChild(frag);
      body.innerHTML = '';
      body.appendChild(sc);
      L.scrollEl = sc;
      L.active = -1;
      updateActive(true);
    } else {
      L.els = null;
      L.scrollEl = null;
      var html = '<div class="lyrics-plain">';
      for (var j = 0; j < L.lines.length; j++) {
        var tx = L.lines[j].text || '';
        if (!tx.trim()) { html += '<div class="plain-line" style="height:10px"></div>'; continue; }
        html += '<div class="plain-line">' + esc(tx) + '</div>';
      }
      html += '</div>';
      body.innerHTML = html;
      body.scrollTop = 0;
    }
  }

  function updateActive(forceInstant) {
    var L = S.lyrics;
    if (L.status !== 'ready' || !L.synced || !L.els) return;
    var ctx = currentTrack();
    if (!ctx || ctxKey(ctx) !== L.key) return;
    var sec = currentPositionMs(ctx) / 1000;
    var idx = lyricsLineAt(L.lines, sec);
    if (idx === L.active && !forceInstant) return;
    L.active = idx;
    for (var i = 0; i < L.els.length; i++) {
      var el = L.els[i];
      el.classList.toggle('active', i === idx);
      el.classList.toggle('past', i < idx);
    }
    scrollToActive(!!forceInstant);
  }

  function scrollToActive(instant) {
    var L = S.lyrics;
    if (!L.scrollEl || L.active < 0 || !L.els || !L.els[L.active]) return;
    if (S.view !== 'now') return;
    var sc = L.scrollEl, el = L.els[L.active];
    var target = el.offsetTop - (sc.clientHeight - el.offsetHeight) / 2;
    var max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    target = Math.max(0, Math.min(max, target));
    if (instant) { sc.scrollTop = target; return; }
    if (sc.scrollTo) {
      try { sc.scrollTo({ top: target, behavior: 'smooth' }); } catch (e) { sc.scrollTop = target; }
    } else sc.scrollTop = target;
  }

  /* ------------------------------ Rendu maintenant -------------------------- */

  function updateChrome() {
    var access = S.spotify.hasAccess;
    var live = access && S.spotify.available && S.spotify.playing;
    var sig = (access ? '1' : '0') + (live ? '1' : '0');
    if (S.ui.pillSig !== sig) {
      S.ui.pillSig = sig;
      var pill = $('#spPill');
      pill.classList.toggle('on', access);
      pill.classList.toggle('live', live);
      $('#spPillText').textContent = !access ? 'Connecter Spotify' : live ? 'Spotify · en lecture' : 'Ouvrir Spotify';
    }
    var showAccess = !access;
    if (S.ui.showAccess !== showAccess) {
      S.ui.showAccess = showAccess;
      $('#accessCard').classList.toggle('hidden', !showAccess);
    }
  }

  function updateNow(ctx) {
    var title, artist, chip, chipOff = false;
    if (ctx) {
      title = ctx.title || 'Sans titre';
      artist = ctx.artist || (ctx.kind === 'local' ? 'Artiste inconnu' : '');
      chip = ctx.kind === 'local' ? 'Ma musique' : 'Spotify';
    } else if (!S.spotify.hasAccess) {
      title = 'Connectez Spotify';
      artist = 'Autorisez l’accès aux notifications pour voir le morceau en cours.';
      chip = 'Spotify';
      chipOff = true;
    } else {
      title = 'Rien en lecture';
      artist = 'Lancez un morceau dans Spotify, ou importez votre musique locale.';
      chip = 'Spotify';
      chipOff = true;
    }
    if (S.ui.title !== title) { S.ui.title = title; $('#npTitle').textContent = title; }
    if (S.ui.artist !== artist) { S.ui.artist = artist; $('#npArtist').textContent = artist; }
    if (S.ui.chip !== chip) { S.ui.chip = chip; $('#npChipText').textContent = chip; }
    if (S.ui.chipOff !== chipOff) { S.ui.chipOff = chipOff; $('#npChip').classList.toggle('off', chipOff); }

    var art = ctx ? (ctx.art || '') : '';
    if (ctx && ctx.kind === 'local' && !art) loadCover(ctx.id);
    var artSig = ctx ? (ctx.kind + '|' + (ctx.kind === 'local' ? ctx.id : String(S.spotify.artAt)) + '|' + art.length) : '';
    var artEl = $('#npArt');
    if (S.ui.artSig !== artSig) {
      S.ui.artSig = artSig;
      if (art) { artEl.style.backgroundImage = 'url("' + art + '")'; artEl.classList.add('has-art'); }
      else { artEl.style.backgroundImage = ''; artEl.classList.remove('has-art'); }
    }

    var playing = ctx ? (ctx.kind === 'local' ? S.local.playing : S.spotify.playing) : false;
    if (S.ui.playing !== playing) {
      S.ui.playing = playing;
      $('#icPlay').innerHTML = playing ? IC.pause : IC.play;
    }

    var dur = ctx ? ctxDurMs(ctx) : 0;
    var pos = ctx ? currentPositionMs(ctx) : 0;
    if (dur > 0 && pos > dur) pos = dur;

    if (!S.seekDrag) {
      var val = dur > 0 ? Math.round((pos / dur) * 1000) : 0;
      if (S.ui.seekVal !== val) {
        S.ui.seekVal = val;
        var seek = $('#npSeek');
        seek.value = val;
        setRangeFill(seek);
      }
    }
    var posTxt = fmtTime(pos / 1000), durTxt = fmtTime(dur / 1000);
    if (S.ui.posTxt !== posTxt) { S.ui.posTxt = posTxt; $('#npPos').textContent = posTxt; }
    if (S.ui.durTxt !== durTxt) { S.ui.durTxt = durTxt; $('#npDur').textContent = durTxt; }

    var seekDisabled = !ctx || dur <= 0 || (ctx.kind === 'spotify' && (!S.spotify.hasAccess || !S.spotify.available));
    if (S.ui.seekDis !== seekDisabled) { S.ui.seekDis = seekDisabled; $('#npSeek').disabled = seekDisabled; }
    var ctlDisabled = !ctx;
    if (S.ui.ctlDis !== ctlDisabled) {
      S.ui.ctlDis = ctlDisabled;
      $('#btnPlay').disabled = ctlDisabled;
      $('#btnPrev').disabled = ctlDisabled;
      $('#btnNext').disabled = ctlDisabled;
    }
  }

  /* --------------------------------- Tick ----------------------------------- */

  function tick() {
    if (document.hidden) return;
    var now = Date.now();
    if (now - S.lastPollAt >= 380) {
      S.lastPollAt = now;
      pollSpotify();
    }
    var ctx = currentTrack();
    var key = ctxKey(ctx);
    if (key !== S.ctxKey) {
      S.ctxKey = key;
      S.seekDrag = false;
      S.ui.seekVal = -1;
      if (ctx) requestLyrics(ctx, false);
      else {
        S.reqSeq++;
        S.lyrics = { key: '', status: 'idle', lines: [], synced: false, active: -1, els: null, scrollEl: null, source: '', cached: false, message: '', instrumental: false };
        renderLyrics();
      }
    }
    if (ctx && S.lyrics.status === 'idle') requestLyrics(ctx, false);
    updateNow(ctx);
    updateActive(false);
    syncLibraryActive();
    updateChrome();
  }

  /* --------------------------------- Actions -------------------------------- */

  function onPlayPause() {
    var ctx = currentTrack();
    if (!ctx) {
      showToast(S.spotify.hasAccess ? 'Lancez un morceau dans Spotify' : 'Connectez Spotify d’abord');
      return;
    }
    if (ctx.kind === 'local') { call('toggle'); return; }
    var target = !S.spotify.playing;
    S.spotify.position = currentPositionMs({ kind: 'spotify' });
    S.spotifyAt = Date.now();
    S.spotify.playing = target;
    call('mediaCommand', target ? 'play' : 'pause');
    tick();
  }

  function onStep(dir) {
    var ctx = currentTrack();
    if (!ctx) return;
    if (ctx.kind === 'local') { nextLocal(dir); return; }
    call('mediaCommand', dir < 0 ? 'prev' : 'next');
  }

  function bindEvents() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchView(t.getAttribute('data-tab')); });
    });

    $('#spPill').addEventListener('click', function () {
      if (!S.spotify.hasAccess) call('openNotificationAccess');
      else call('openSpotify');
    });
    $('#btnAccess').addEventListener('click', function () { call('openNotificationAccess'); });
    $('#btnImport').addEventListener('click', function () { call('pickMusic'); });

    $('#btnPlay').addEventListener('click', onPlayPause);
    $('#btnPrev').addEventListener('click', function () { onStep(-1); });
    $('#btnNext').addEventListener('click', function () { onStep(1); });
    $('#btnRefreshLyrics').addEventListener('click', function () {
      var c = currentTrack();
      if (!c) { showToast('Aucun morceau en cours'); return; }
      requestLyrics(c, true);
    });

    var seek = $('#npSeek');
    seek.addEventListener('input', function () {
      S.seekDrag = true;
      var ctx = currentTrack();
      var dur = ctx ? ctxDurMs(ctx) : 0;
      setRangeFill(seek);
      var t = dur > 0 ? (parseFloat(seek.value) / 1000) * (dur / 1000) : 0;
      $('#npPos').textContent = fmtTime(t);
      S.ui.posTxt = $('#npPos').textContent;
    });
    seek.addEventListener('change', function () {
      S.seekDrag = false;
      var ctx = currentTrack();
      if (!ctx) return;
      var dur = ctxDurMs(ctx);
      var ms = dur > 0 ? Math.round((parseFloat(seek.value) / 1000) * dur) : 0;
      if (ctx.kind === 'local') {
        call('seekTo', ms);
        S.local.pos = ms;
        S.localAt = Date.now();
      } else if (S.spotify.hasAccess) {
        call('seekSpotify', ms);
        S.spotify.position = ms;
        S.spotifyAt = Date.now();
      }
      setRangeFill(seek);
      tick();
    });

    $('#trackList').addEventListener('click', function (ev) {
      var more = ev.target.closest('.t-more');
      if (more) {
        var row = more.closest('.track');
        if (row) removeTrack(row.getAttribute('data-id'));
        return;
      }
      var main = ev.target.closest('.t-main');
      if (main) {
        var r = main.closest('.track');
        if (r) onTrackTap(r.getAttribute('data-id'));
      }
    });

    // Ambiance
    $('#rGlass').addEventListener('input', function () {
      S.settings.glass = toInt(this.value, 42);
      $('#vGlass').textContent = S.settings.glass + ' %';
      setRangeFill(this);
      applySettings();
      saveSettings();
    });
    $('#rBlur').addEventListener('input', function () {
      S.settings.blur = toInt(this.value, 16);
      $('#vBlur').textContent = S.settings.blur + ' px';
      setRangeFill(this);
      applySettings();
      saveSettings();
    });
    $('#rShade').addEventListener('input', function () {
      S.settings.shade = toInt(this.value, 42);
      $('#vShade').textContent = S.settings.shade + ' %';
      setRangeFill(this);
      applySettings();
      saveSettings();
    });
    $('#accentPicker').addEventListener('input', function () { setAccent(this.value); });
    $('#tAnimate').addEventListener('change', function () {
      S.settings.animate = this.checked;
      applyBackground();
      saveSettings();
    });
    $('#tOnline').addEventListener('change', function () {
      S.settings.online = this.checked;
      saveSettings();
      if (this.checked) {
        var c = currentTrack();
        if (c) requestLyrics(c, true);
      } else {
        showToast('Recherche de paroles en ligne désactivée');
      }
    });
    $('#volRange').addEventListener('input', function () {
      S.settings.vol = toInt(this.value, 100);
      $('#volVal').textContent = S.settings.vol + ' %';
      setRangeFill(this);
      call('setVolume', S.settings.vol / 100);
      saveSettings();
    });
    $('#btnReset').addEventListener('click', function () {
      S.settings.bg = DEFAULTS.bg;
      S.settings.accent = DEFAULTS.accent;
      S.settings.glass = DEFAULTS.glass;
      S.settings.blur = DEFAULTS.blur;
      S.settings.shade = DEFAULTS.shade;
      S.settings.animate = DEFAULTS.animate;
      saveSettings();
      applySettings();
      syncAmbianceUi();
      showToast('Apparence réinitialisée');
    });
  }

  /* ------------------------- Événements du pont Java ------------------------ */

  window.__spPlayerState = function (st) {
    if (!st) return;
    S.local = {
      id: st.id || '',
      playing: !!st.playing,
      ready: !!st.ready,
      ended: !!st.ended,
      pos: +st.pos || 0,
      dur: +st.dur || 0,
      volume: typeof st.volume === 'number' ? st.volume : 1,
      error: st.error || ''
    };
    S.localAt = Date.now();
    if (S.local.error) showToast(S.local.error);
    if (st.ended && st.id) {
      if (S._endHandled !== st.id) {
        S._endHandled = st.id;
        autoAdvance();
      }
    } else if (st.id && S._endHandled && S._endHandled !== st.id) {
      S._endHandled = '';
    }
    tick();
  };

  window.__spLyrics = function (reqId, json) {
    if (reqId !== S.reqSeq) return;
    var d = parseJson(json, null);
    var L = S.lyrics;
    if (!d || !d.found) {
      L.status = 'none';
      L.message = (d && d.message) ? d.message : 'Paroles introuvables pour ce morceau.';
      renderLyrics();
      return;
    }
    L.status = 'ready';
    L.source = d.source || '';
    L.cached = !!d.cached;
    L.instrumental = !!d.instrumental;
    var text = (d.syncedLyrics && String(d.syncedLyrics).trim()) ? d.syncedLyrics : (d.plainLyrics || '');
    if (text) {
      var parsed = parseLrc(text);
      L.lines = parsed.lines;
      L.synced = parsed.synced;
    } else {
      L.lines = [];
      L.synced = false;
    }
    L.active = -1;
    L.els = null;
    L.scrollEl = null;
    renderLyrics();
  };

  window.__spCover = function (id, data) {
    S.coverBusy = false;
    if (id) {
      S.coverPending[id] = false;
      if (typeof data === 'string' && data.indexOf('data:image') === 0) {
        S.covers[id] = data;
        applyCover(id, data);
      }
    }
    pumpCovers();
  };

  window.__spLibrary = function (json) {
    var j = parseJson(json, null);
    if (j && Array.isArray(j.tracks)) {
      S.library = j.tracks;
      renderLibrary();
      if (typeof j.added === 'number') {
        var msg;
        if (j.added > 0) msg = j.added + (j.added > 1 ? ' morceaux importés' : ' morceau importé');
        else if (j.skipped > 0 && !j.failed) msg = 'Déjà dans la bibliothèque';
        else if (!j.failed) msg = 'Aucun morceau importé';
        else msg = '';
        if (j.failed > 0) msg += (msg ? ' · ' : '') + j.failed + (j.failed > 1 ? ' fichiers illisibles' : ' fichier illisible');
        if (j.skipped > 0) msg += (msg ? ' · ' : '') + j.skipped + (j.skipped > 1 ? ' doublons' : ' doublon');
        if (msg) showToast(msg);
      }
    }
  };

  window.__spResume = function () {
    pollSpotify();
    tick();
    setTimeout(function () { pollSpotify(); tick(); }, 700);
  };

  // Bouton retour Android : renvoie true si l'application a géré le retour (retour à l'onglet « En cours »).
  window.__spHandleBack = function () {
    if (S.view !== 'now') { switchView('now'); return true; }
    return false;
  };

  window.__spToast = showToast;

  /* ---------------------------------- Init ---------------------------------- */

  function init() {
    S.settings = loadSettings();
    buildBgGrid();
    buildSwatches();
    bindEvents();
    applySettings();
    syncAmbianceUi();

    loadLibrary();
    renderLibrary();

    var info = parseJson(call('deviceInfo'), null);
    if (info) {
      $('#verLabel').textContent = info.version || '1.0';
      $('#aboutInfo').textContent = 'Version ' + (info.version || '1.0') + ' · ' + (info.model || 'Android') + ' · SDK ' + (info.sdk || '');
    }

    call('setVolume', (S.settings.vol || 100) / 100);

    var ps = parseJson(call('playerState'), null);
    if (ps) {
      S.local = {
        id: ps.id || '', playing: !!ps.playing, ready: !!ps.ready,
        pos: +ps.pos || 0, dur: +ps.dur || 0,
        volume: typeof ps.volume === 'number' ? ps.volume : 1, error: ps.error || ''
      };
      S.localAt = Date.now();
    }

    pollSpotify();
    updateChrome();
    tick();
    setInterval(tick, 250);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { S.lastPollAt = 0; tick(); }
    });
  }

  init();
})();
