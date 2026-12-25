# -*- coding: utf-8 -*-
"""
Tests d'interface de la version Android (couche WebView) dans un vrai navigateur Chromium.

La page www/ (celle embarquée dans l'APK) est servie localement et le pont Java `SPAndroid`
est remplacé par un faux pont JavaScript qui simule fidèlement le comportement natif
(lecteur, bibliothèque, pochettes, paroles, Spotify). On vérifie ainsi tout le parcours
utilisateur sans appareil Android.

Prérequis : pip install playwright  (et Chrome installé, ou `playwright install chromium`).
Lancer :  python Android/tests/ui/test_ui.py
"""
import functools
import http.server
import os
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
WWW = ROOT / "Android" / "app" / "src" / "main" / "assets" / "www"
FONDS = ROOT / "Personnalisation" / "Fonds"
TINY_GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="

FAKE_BRIDGE = r"""
(() => {
  window.__spAssetBase = '/Fonds/';
  window.__calls = [];
  const TINY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const lib = [
    { id: 'a1', title: 'Premier morceau', artist: 'Artiste Un', album: 'Album A', duration: 60000, cover: true },
    { id: 'b2', title: 'Court un', artist: 'Artiste Deux', album: 'Album B', duration: 900, cover: true },
    { id: 'c3', title: 'Court deux', artist: 'Artiste Trois', album: 'Album C', duration: 900, cover: false }
  ];
  const sp = { hasAccess: true, available: true, package: 'com.spotify.music', title: 'Titre Spotify',
               artist: 'Artiste Spotify', album: 'Album Spotify', playing: false, position: 1000,
               duration: 200000, artAt: 10, _art: TINY };
  let player = { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0, volume: 1, error: '' };
  let basePos = 0, baseAt = 0, timer = null, prepTimer = null;

  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function curPos() {
    if (!player.playing) return player.pos;
    let p = basePos + (performance.now() - baseAt);
    if (player.dur > 0 && p > player.dur) p = player.dur;
    return Math.max(0, p);
  }
  function snap() {
    return { id: player.id, playing: player.playing, ready: player.ready, ended: player.ended,
             pos: curPos(), dur: player.dur, volume: player.volume, error: player.error };
  }
  function emit() { if (window.__spPlayerState) window.__spPlayerState(snap()); }
  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      if (!player.playing) return;
      const p = curPos();
      if (player.dur > 0 && p >= player.dur) {
        stopTimer();
        player.playing = false; player.ended = true; player.pos = player.dur; basePos = player.dur;
        emit();
      } else emit();
    }, 100);
  }
  function find(id) { return lib.find(t => t.id === id) || null; }

  window.__testTracks = () => lib.slice();
  window.__fakeAddTrack = (t, stats) => {
    lib.push(t);
    return JSON.stringify(Object.assign({ ok: true, tracks: lib.slice() }, stats || {}));
  };
  window.__fakeSetLibrary = (tracks, stats) => {
    lib.length = 0;
    tracks.forEach(t => lib.push(t));
    return JSON.stringify(Object.assign({ ok: true, tracks: lib.slice() }, stats || {}));
  };
  window.__setSpotify = (o) => { Object.assign(sp, o); };

  window.SPAndroid = {
    deviceInfo: () => JSON.stringify({ platform: 'android', sdk: 34, model: 'Test Pixel', version: '1.1.0' }),
    appVersion: () => '1.1.0',
    toastMessage: (m) => { window.__calls.push('toast:' + m); },
    getLibrary: () => JSON.stringify({ ok: true, tracks: lib.slice() }),
    pickMusic: () => { window.__calls.push('pickMusic'); },
    removeTrack: (id) => {
      window.__calls.push('remove:' + id);
      const i = lib.findIndex(t => t.id === id);
      if (i >= 0) lib.splice(i, 1);
      if (player.id === id) {
        clearTimeout(prepTimer); stopTimer();
        player = { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0, volume: player.volume, error: '' };
        emit();
      }
    },
    playTrack: (id) => {
      window.__calls.push('play:' + id);
      clearTimeout(prepTimer); stopTimer();
      const t = find(id);
      player = { id, playing: false, ready: false, ended: false, pos: 0, dur: t ? t.duration : 0, volume: player.volume, error: '' };
      emit();
      prepTimer = setTimeout(() => {
        if (player.id !== id) return;
        player.ready = true; player.playing = true; player.ended = false; basePos = 0; baseAt = performance.now();
        emit(); startTimer();
      }, 60);
    },
    toggle: () => {
      window.__calls.push('toggle');
      if (!player.ready) return;
      if (player.playing) {
        player.pos = curPos(); player.playing = false; stopTimer(); emit();
      } else {
        if (player.ended) { player.ended = false; player.pos = 0; basePos = 0; }
        player.playing = true; baseAt = performance.now(); emit(); startTimer();
      }
    },
    pause: () => { if (player.playing) { player.pos = curPos(); player.playing = false; stopTimer(); emit(); } },
    stop: () => { clearTimeout(prepTimer); stopTimer(); player = { id: '', playing: false, ready: false, ended: false, pos: 0, dur: 0, volume: player.volume, error: '' }; emit(); },
    seekTo: (ms) => {
      window.__calls.push('seekTo:' + Math.round(ms));
      player.pos = Math.max(0, Math.min(player.dur > 0 ? player.dur : ms, ms)); basePos = player.pos; baseAt = performance.now(); player.ended = false; emit();
    },
    setVolume: (v) => { window.__calls.push('setVolume:' + v); player.volume = v; },
    playerState: () => JSON.stringify(snap()),
    getCover: (id) => {
      window.__calls.push('cover:' + id);
      setTimeout(() => { if (window.__spCover) window.__spCover(id, id === 'c3' ? '' : TINY); }, 25);
    },
    lyrics: (reqId, title, artist, duration, online, force) => {
      window.__calls.push('lyrics:' + title + (force ? ':force' : ''));
      setTimeout(() => {
        if (!window.__spLyrics) return;
        if (title === 'Sans paroles') {
          window.__spLyrics(reqId, JSON.stringify({ ok: true, found: false, reason: 'notfound', message: 'Paroles introuvables pour ce morceau.' }));
        } else {
          const lrc = '[ti:Test]\n[00:00.00]Première ligne\n[00:01.00]Deuxième ligne\n[00:02.00]Troisième ligne\n[00:03.00]Quatrième ligne\n[00:04.00]Cinquième ligne';
          window.__spLyrics(reqId, JSON.stringify({ ok: true, found: true, source: 'lrclib', cached: false, instrumental: false,
            syncedLyrics: lrc, plainLyrics: 'Première ligne\nDeuxième ligne' }));
        }
      }, 40);
    },
    nowPlaying: () => JSON.stringify(sp),
    mediaCommand: (cmd) => { window.__calls.push('mediaCommand:' + cmd); },
    seekSpotify: (ms) => { window.__calls.push('seekSpotify:' + Math.round(ms)); },
    hasNotificationAccess: () => !!sp.hasAccess,
    openNotificationAccess: () => { window.__calls.push('openNotificationAccess'); },
    openUrl: (u) => { window.__calls.push('openUrl:' + u); },
    openSpotify: () => { window.__calls.push('openSpotify'); },
    spotifyCover: () => sp._art
  };
})();
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


class Handler(QuietHandler):
    def do_GET(self):
        if self.path.split("?", 1)[0] == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/Fonds/"):
            return str(FONDS / os.path.basename(clean))
        if clean in ("/", "/index.html"):
            return str(WWW / "index.html")
        return str(WWW / os.path.basename(clean))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


passed = 0
failures = []


def check(cond, label):
    global passed
    if cond:
        passed += 1
        print("  OK   " + label)
    else:
        failures.append(label)
        print("  FAIL " + label)


def wait(fn, timeout=3.0, interval=0.03):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn():
                return True
        except Exception:
            pass
        time.sleep(interval)
    return False


def main():
    httpd = Server(("127.0.0.1", 0), Handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/" % port
    errors = []

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.add_init_script(FAKE_BRIDGE)

        def calls():
            return page.evaluate("window.__calls")

        def txt(sel):
            return (page.text_content(sel) or "").strip()

        page.goto(url)
        page.wait_for_selector("#view-now.active")

        print("[1] Démarrage et informations")
        check(page.inner_text("#verLabel") == "1.1.0", "version affichée (1.1.0)")
        check("Test Pixel" in page.inner_text("#aboutInfo") and "SDK 34" in page.inner_text("#aboutInfo"), "appareil affiché dans À propos")
        check(page.locator(".tab").count() == 3, "barre d'onglets à 3 onglets")
        check(page.locator("#bgGrid .bg-tile").count() == 19, "grille de fonds : 18 fonds + Aucun")
        check(page.evaluate("getComputedStyle(document.querySelector('#toast')).position") == "fixed", "toast présent")

        print("[2] Bibliothèque et pochettes (une seule à la fois)")
        page.click('.tab[data-tab="lib"]')
        check(page.is_visible("#view-lib.active"), "onglet Ma musique affiché")
        check(page.inner_text("#libCount") == "3 morceaux", "compteur de morceaux (3)")
        check(page.locator("#trackList .track").count() == 3, "3 lignes de morceaux")
        check(wait(lambda: "cover:a1" in calls() and "cover:b2" in calls()), "pochettes demandées au pont")
        order = [c for c in calls() if c.startswith("cover:")]
        check(order == ["cover:a1", "cover:b2"], "pochettes chargées séquentiellement (pas en parallèle)")
        check(wait(lambda: page.locator('.t-cover[data-cover-id="a1"].has-art').count() == 1), "pochette appliquée sur la 1re piste")
        check(page.locator('.t-cover[data-cover-id="c3"].has-art').count() == 0, "pas de pochette pour la piste sans image")

        print("[3] Lecture locale, paroles synchronisées, pause, seek")
        page.click('#trackList .track[data-id="a1"] .t-main')
        check(page.is_visible("#view-now.active"), "retour à l'onglet En cours après sélection")
        check(wait(lambda: page.inner_text("#npTitle") == "Premier morceau"), "titre du morceau affiché")
        check(wait(lambda: txt("#npChipText") == "Ma musique"), "badge Ma musique")
        check(wait(lambda: "toggle" not in calls() and page.inner_text("#npPos") != "0:00"), "la position avance pendant la lecture")
        check(wait(lambda: page.locator(".lyr-line").count() == 5, 3.0), "paroles synchronisées affichées (5 lignes)")
        check("LRCLIB" in page.inner_text("#lyricsBadge"), "badge de source LRCLIB")
        check(wait(lambda: page.locator(".lyr-line.active").count() == 1), "ligne active surlignée")
        pos1 = page.inner_text("#npPos")
        active1 = page.inner_text(".lyr-line.active")
        time.sleep(1.15)
        pos2 = page.inner_text("#npPos")
        active2 = page.inner_text(".lyr-line.active")
        check(pos1 != pos2, "horloge de position qui progresse (%s -> %s)" % (pos1, pos2))
        check(active1 != active2, "ligne active qui suit la lecture (%s -> %s)" % (active1, active2))

        page.click("#btnPlay")
        check(wait(lambda: "toggle" in calls()), "bouton lecture/pause -> pont toggle")
        check(wait(lambda: page.locator("#icPlay svg rect").count() == 0), "icône lecture devenue icône play")
        # pause : la position ne doit plus avancer
        time.sleep(0.15)
        paused_at = page.evaluate("JSON.parse(window.SPAndroid.playerState())")
        time.sleep(0.4)
        paused_after = page.evaluate("JSON.parse(window.SPAndroid.playerState())")
        check(abs(paused_at["pos"] - paused_after["pos"]) < 5, "position figée en pause")
        page.click("#btnPlay")
        check(wait(lambda: calls().count("toggle") == 2), "deuxième appui -> reprise")

        page.evaluate("""() => { const s = document.querySelector('#npSeek'); s.value = 600; s.dispatchEvent(new Event('input', {bubbles:true})); s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        check(wait(lambda: any(c.startswith("seekTo:3") for c in calls())), "seek à 60 % -> seekTo(~36000 ms)")
        check(wait(lambda: page.inner_text("#npPos") in ("0:36", "0:37", "0:35")), "affichage du temps après seek (%s)" % page.inner_text("#npPos"))

        page.click("#btnRefreshLyrics")
        check(wait(lambda: any(c.startswith("lyrics:Premier morceau:force") for c in calls())), "bouton relancer les paroles -> force")

        print("[4] Enchaînement automatique")
        page.click('.tab[data-tab="lib"]')
        page.click('#trackList .track[data-id="b2"] .t-main')
        check(wait(lambda: "play:b2" in calls(), 2.0), "lecture du morceau court b2")
        check(wait(lambda: "play:c3" in calls(), 3.0), "enchaînement automatique vers c3 à la fin de b2")
        check(wait(lambda: page.inner_text("#npTitle") == "Court deux", 2.0), "le titre affiché suit l'enchaînement")
        time.sleep(1.3)
        plays = [c for c in calls() if c.startswith("play:")]
        check(plays.count("play:c3") == 1, "dernier morceau : pas de relance en boucle")
        check(wait(lambda: page.evaluate("JSON.parse(window.SPAndroid.playerState()).ended") is True, 2.0), "dernier morceau terminé (ended)")
        check(plays.count("play:a1") == 1, "pas de retour au début de la bibliothèque")

        print("[5] Import et suppression")
        page.click('.tab[data-tab="lib"]')
        page.click("#btnImport")
        check("pickMusic" in calls(), "bouton Importer -> pont pickMusic")
        payload = page.evaluate("window.__fakeAddTrack({id:'d4', title:'Nouveau morceau', artist:'Artiste Quatre', duration:42000, cover:false}, {added:1, skipped:1, failed:1})")
        page.evaluate("j => window.__spLibrary(j)", payload)
        check(page.inner_text("#libCount") == "4 morceaux", "bibliothèque mise à jour après import (4)")
        check(wait(lambda: page.inner_text("#toast") == "1 morceau importé · 1 fichier illisible · 1 doublon", 1.0), "toast de bilan d'import (%s)" % page.inner_text("#toast"))
        page.evaluate("""() => {
            const payload = window.__fakeSetLibrary([{id:'x', title:'Sans paroles', artist:'A', duration:1000, cover:false}], {added:0, skipped:0, failed:0});
            window.__spLibrary(payload);
        }""")
        check(page.inner_text("#toast") == "Aucun morceau importé", "import sans nouveauté : message clair")
        check(page.locator("#trackList .track").count() == 1, "liste à 1 morceau après remplacement")
        page.click('#trackList .track[data-id="x"] .t-main')
        check(wait(lambda: page.locator(".lyrics-state").count() == 1 and "Paroles introuvables" in page.inner_text("#lyricsBody"), 2.0), "paroles introuvables : état affiché")
        page.click(".tab[data-tab='lib']")
        page.click('#trackList .track[data-id="x"] .t-more')
        check(page.evaluate("window.__testTracks().length") == 0, "suppression transmise au pont")
        check(page.locator("#libEmpty").is_visible(), "bibliothèque vide : écran d'accueil affiché")
        check(page.evaluate("JSON.parse(window.SPAndroid.playerState()).id") == "", "lecture arrêtée après suppression du morceau en cours")
        check("Morceau retiré" in page.inner_text("#toast"), "toast de suppression")

        print("[6] Spotify (notification) et mode hors accès")
        page.evaluate("() => window.__setSpotify({ playing: true, title: 'Titre Spotify', artist: 'Artiste Spotify', position: 5000, artAt: 55 })")
        page.evaluate("() => window.__spResume()")
        check(wait(lambda: page.inner_text("#npTitle") == "Titre Spotify", 2.0), "titre Spotify affiché via le pont")
        check(wait(lambda: txt("#npChipText") == "Spotify", 2.0), "badge Spotify (%r)" % txt("#npChipText"))
        check(wait(lambda: page.inner_text("#spPillText") == "Spotify · en lecture"), "pastille Spotify en lecture")
        check(wait(lambda: "has-art" in (page.get_attribute("#npArt", "class") or "")), "pochette Spotify affichée")
        page.click('.tab[data-tab="now"]')
        page.click("#btnPlay")
        check(wait(lambda: "mediaCommand:pause" in calls()), "lecture/pause Spotify -> mediaCommand pause")
        page.click("#btnNext")
        check(wait(lambda: "mediaCommand:next" in calls()), "suivant Spotify -> mediaCommand next")
        page.click("#btnPrev")
        check(wait(lambda: "mediaCommand:prev" in calls()), "précédent Spotify -> mediaCommand prev")
        page.evaluate("""() => { const s = document.querySelector('#npSeek'); s.value = 300; s.dispatchEvent(new Event('input', {bubbles:true})); s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        check(wait(lambda: any(c.startswith("seekSpotify:") for c in calls())), "seek Spotify -> seekSpotify")
        page.click("#spPill")
        check(wait(lambda: "openSpotify" in calls()), "pastille connectée -> ouverture de Spotify")
        page.evaluate("() => window.__setSpotify({ hasAccess: false, available: false, playing: false, title: '', artist: '' })")
        page.evaluate("() => window.__spResume()")
        check(wait(lambda: page.is_visible("#accessCard"), 2.0), "carte d'autorisation affichée sans accès")
        check(page.inner_text("#spPillText") == "Connecter Spotify", "pastille Connecter Spotify")
        check(page.inner_text("#npTitle") == "Connectez Spotify", "titre d'attente sans accès")
        page.click("#btnAccess")
        check(wait(lambda: "openNotificationAccess" in calls()), "bouton Autoriser -> réglage des notifications")

        print("[7] Ambiance, réglages persistants et bouton retour")
        page.click('.tab[data-tab="amb"]')
        page.click('.bg-tile[data-bg="nuit"]')
        check("nuit.jpg" in page.evaluate("document.querySelector('#bgImg').style.backgroundImage"), "fond Nuit appliqué")
        page.click('.swatch[data-color="#38bdf8"]')
        check(page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#38bdf8", "couleur d'accent appliquée")
        page.evaluate("""() => { const r = document.querySelector('#rGlass'); r.value = 60; r.dispatchEvent(new Event('input', {bubbles:true})); }""")
        check(page.inner_text("#vGlass") == "60 %", "curseur opacité du verre (60 %)")
        page.evaluate("""() => { const c = document.querySelector('#tAnimate'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles:true})); }""")
        check(page.evaluate("!document.querySelector('#bgImg').classList.contains('anim')"), "fond animé désactivé")
        page.evaluate("""() => { const c = document.querySelector('#tOnline'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles:true})); }""")
        check(page.inner_text("#toast") == "Recherche de paroles en ligne désactivée", "option paroles en ligne désactivée")
        back1 = page.evaluate("window.__spHandleBack()")
        check(back1 is True and page.is_visible("#view-now.active"), "bouton retour depuis Ambiance -> revient à En cours")
        check(page.evaluate("window.__spHandleBack()") is False, "bouton retour sur En cours -> laisse Android quitter")

        page.reload()
        page.wait_for_selector("#view-now.active")
        page.click('.tab[data-tab="amb"]')
        check(page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#38bdf8", "accent conservé après rechargement")
        check("nuit.jpg" in page.evaluate("document.querySelector('#bgImg').style.backgroundImage"), "fond conservé après rechargement")
        check(page.inner_text("#vGlass") == "60 %", "opacité du verre conservée")
        check(page.evaluate("document.querySelector('#tOnline').checked") is False, "option paroles conservée")
        page.click("#btnReset")
        check(page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#1ed760", "réinitialisation de l'apparence")
        check(page.evaluate("document.querySelector('#tOnline').checked") is False, "la réinitialisation ne touche pas aux options")

        check(not errors, "aucune erreur JavaScript ni console (%s)" % ("; ".join(errors[:2]) if errors else "0"))
        ctx.close()
        browser.close()

    httpd.shutdown()
    print()
    print("%d test(s) réussi(s), %d échec(s)." % (passed, len(failures)))
    if failures:
        print("Échecs : " + " | ".join(failures))
        sys.exit(1)


if __name__ == "__main__":
    main()
