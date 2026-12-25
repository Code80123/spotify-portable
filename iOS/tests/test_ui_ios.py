# -*- coding: utf-8 -*-
"""
Tests d'interface de la version iOS (WebView + pont bridge.js) dans un vrai navigateur Chromium.

On charge les ressources réellement embarquées dans l'application iOS
(iOS/Sources/Resources/www, générées par iOS/sync-assets.sh) : le vrai bridge.js est exécuté
et tient lieu de pont window.SPAndroid. Le test joue le rôle du code Swift (réception des
messages du pont, réponses par window.__spNative.* / window.__spLyrics / window.__spCover).
Aucun Mac n'est nécessaire.

Lancer :  python iOS/tests/test_ui_ios.py
"""
import http.server
import os
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
WWW = ROOT / "iOS" / "Sources" / "Resources" / "www"
TINY_GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="

FAKE_WEBKIT = r"""
(() => {
  window.__msgs = [];
  window.webkit = { messageHandlers: { sp: { postMessage: (m) => { window.__msgs.push(m); } } } };
})();
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/Fonds/"):
            return str((WWW / "Fonds") / os.path.basename(clean))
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
    if not (WWW / "index.html").exists():
        print("Ressources iOS absentes : lancez d'abord  bash iOS/sync-assets.sh")
        sys.exit(2)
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
        page.add_init_script(FAKE_WEBKIT)

        def msgs():
            return page.evaluate("window.__msgs")

        def actions(name=None):
            ms = msgs()
            return [m for m in ms if name is None or m.get("action") == name]

        def txt(sel):
            return (page.text_content(sel) or "").strip()

        def native(fn, arg=None):
            """Appelle window.__spNative.<fn>(arg) comme le fait Swift via evaluateJavaScript."""
            page.evaluate("([fn, arg]) => window.__spNative[fn](arg)", [fn, arg])

        def push_player(st):
            import json
            native("player", json.dumps(st))

        def push_library(tracks, **stats):
            import json
            obj = {"ok": True, "tracks": tracks}
            obj.update(stats)
            native("library", json.dumps(obj))

        page.goto(url)
        page.wait_for_selector("#view-now.active")

        print("[1] Démarrage et pont iOS")
        check(wait(lambda: any(m.get("action") == "ready" for m in msgs())), "bridge.js signale ready au natif")
        check(page.evaluate("typeof window.SPAndroid === 'object' && typeof window.SPAndroid.playTrack === 'function'"), "window.SPAndroid fourni par bridge.js")
        check((WWW / "index.html").read_text(encoding="utf-8").count('src="bridge.js"') == 1, "bridge.js injecté avant app.js")
        check(page.locator("#bgGrid .bg-tile").count() == 19, "18 fonds + Aucun chargés depuis le bundle")
        check(not page.is_visible("#accessCard"), "pas de carte d'autorisation Android sur iOS")

        # Réponse du natif au message ready (pushInitial).
        native("device", '{"platform":"ios","sdk":"18.2","model":"iPhone","version":"1.1.0"}')
        tracks = [
            {"id": "a1", "title": "Premier morceau", "artist": "Artiste Un", "album": "Album A", "duration": 3000, "size": 10, "addedAt": 1, "cover": True},
            {"id": "b2", "title": "Deuxième morceau", "artist": "Artiste Deux", "album": "Album B", "duration": 3000, "size": 10, "addedAt": 2, "cover": False},
        ]
        push_library(tracks)
        push_player({"id": "", "playing": False, "ready": False, "ended": False, "pos": 0, "dur": 0, "volume": 1, "error": ""})
        check(wait(lambda: page.inner_text("#verLabel") == "1.1.0"), "version affichée (1.1.0)")
        check(wait(lambda: "iPhone" in page.inner_text("#aboutInfo") and "SDK 18.2" in page.inner_text("#aboutInfo")), "appareil affiché dans À propos (%s)" % page.inner_text("#aboutInfo"))
        about = page.text_content(".about") or ""
        check("Spotify Portable iOS" in about and "Fichiers" in about, "texte À propos adapté à iOS")
        check("notification" in about and "n'est pas détecté" in about, "limite Spotify expliquée dans À propos")
        check(txt("#spPillText") == "Ouvrir Spotify", "pastille Spotify sans backend (%r)" % txt("#spPillText"))

        print("[2] Bibliothèque, pochettes, import")
        page.click('.tab[data-tab="lib"]')
        check(wait(lambda: page.locator("#trackList .track").count() == 2), "2 morceaux affichés")
        check(wait(lambda: any(m.get("id") == "a1" for m in actions("cover"))), "pochette demandée au natif (cover a1)")
        page.evaluate("id => window.__spCover(id, '%s')" % TINY_GIF, "a1")
        check(wait(lambda: page.locator('.t-cover[data-cover-id="a1"].has-art').count() == 1), "pochette appliquée sur la 1re piste")
        page.click("#btnImport")
        check(wait(lambda: len(actions("pickMusic")) == 1), "bouton Importer -> message pickMusic")
        tracks.append({"id": "c3", "title": "Troisième morceau", "artist": "Artiste Trois", "album": "Album C", "duration": 3000, "size": 10, "addedAt": 3, "cover": False})
        push_library(tracks, added=1, skipped=1, failed=1)
        check(wait(lambda: page.locator("#trackList .track").count() == 3), "liste mise à jour après import (3)")
        check(wait(lambda: page.text_content("#toast") == "1 morceau importé · 1 fichier illisible · 1 doublon"),
              "toast de bilan d'import (%r)" % page.text_content("#toast"))

        print("[3] Lecture, paroles, pause, seek")
        page.click('#trackList .track[data-id="a1"] .t-main')
        check(wait(lambda: any(m.get("action") == "play" and m.get("id") == "a1" for m in msgs())), "clic sur un morceau -> message play a1")
        check(page.is_visible("#view-now.active"), "retour à l'onglet En cours")
        push_player({"id": "a1", "playing": True, "ready": True, "ended": False, "pos": 0, "dur": 3000, "volume": 1, "error": ""})
        check(wait(lambda: txt("#npTitle") == "Premier morceau"), "titre affiché")
        check(wait(lambda: txt("#npChipText") == "Ma musique"), "badge Ma musique")
        check(wait(lambda: page.locator("#icPlay svg rect").count() == 2), "icône pause pendant la lecture")
        check(wait(lambda: len(actions("lyrics")) >= 1, 3.0), "paroles demandées au natif")
        req = actions("lyrics")[-1]
        check(req.get("title") == "Premier morceau" and req.get("artist") == "Artiste Un", "requête de paroles avec titre et artiste")
        import json
        lrc = "[ti:Test]\n[00:00.00]Première ligne\n[00:00.80]Deuxième ligne\n[00:01.60]Troisième ligne"
        page.evaluate("([id, j]) => window.__spLyrics(id, j)", [req["reqId"], json.dumps({
            "ok": True, "found": True, "source": "lrclib", "cached": False, "instrumental": False,
            "syncedLyrics": lrc, "plainLyrics": "Première ligne\nDeuxième ligne\nTroisième ligne"})])
        check(wait(lambda: page.locator(".lyr-line").count() == 3), "paroles synchronisées affichées (3 lignes)")
        check("LRCLIB" in page.inner_text("#lyricsBadge"), "badge de source LRCLIB")
        check(wait(lambda: page.locator(".lyr-line.active").count() == 1), "ligne active surlignée")

        page.click("#btnPlay")
        check(wait(lambda: len(actions("toggle")) == 1), "bouton lecture/pause -> message toggle")
        push_player({"id": "a1", "playing": False, "ready": True, "ended": False, "pos": 700, "dur": 3000, "volume": 1, "error": ""})
        check(wait(lambda: page.locator("#icPlay svg rect").count() == 0 and page.locator("#icPlay svg path").count() >= 1), "icône play après pause")
        page.click("#btnPlay")
        check(wait(lambda: len(actions("toggle")) == 2), "deuxième appui -> reprise (toggle)")

        page.evaluate("""() => { const s = document.querySelector('#npSeek'); s.value = 500; s.dispatchEvent(new Event('input', {bubbles:true})); s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        check(wait(lambda: any(m.get("action") == "seek" and 1400 <= float(m.get("ms", 0)) <= 1600 for m in msgs())),
              "seek à 50 % -> message seek (~1500 ms)")
        check(wait(lambda: txt("#npPos") in ("0:01", "0:02")), "affichage du temps après seek (%s)" % txt("#npPos"))

        print("[4] Enchaînement automatique et fin de bibliothèque")
        push_player({"id": "a1", "playing": False, "ready": True, "ended": True, "pos": 3000, "dur": 3000, "volume": 1, "error": ""})
        check(wait(lambda: any(m.get("action") == "play" and m.get("id") == "b2" for m in msgs()), 2.0), "fin de a1 -> lecture automatique de b2")
        push_player({"id": "b2", "playing": True, "ready": True, "ended": False, "pos": 0, "dur": 3000, "volume": 1, "error": ""})
        check(wait(lambda: txt("#npTitle") == "Deuxième morceau"), "titre b2 affiché")
        push_player({"id": "b2", "playing": False, "ready": True, "ended": True, "pos": 3000, "dur": 3000, "volume": 1, "error": ""})
        check(wait(lambda: any(m.get("action") == "play" and m.get("id") == "c3" for m in msgs()), 2.0), "fin de b2 -> lecture automatique de c3")
        push_player({"id": "c3", "playing": True, "ready": True, "ended": False, "pos": 0, "dur": 3000, "volume": 1, "error": ""})
        time.sleep(0.25)
        push_player({"id": "c3", "playing": False, "ready": True, "ended": True, "pos": 3000, "dur": 3000, "volume": 1, "error": ""})
        time.sleep(0.4)
        plays = [m.get("id") for m in actions("play")]
        check(plays.count("c3") == 1 and plays.count("a1") == 1, "dernier morceau : pas de relance en boucle (%s)" % plays)
        push_library([tracks[0], tracks[2]])
        check(wait(lambda: page.locator("#trackList .track").count() == 2), "suppression côté natif reflétée dans la liste")

        print("[5] Boutons Spotify et suppression")
        push_player({"id": "", "playing": False, "ready": False, "ended": False, "pos": 0, "dur": 0, "volume": 1, "error": ""})
        page.click('.tab[data-tab="now"]')
        page.click("#spPill")
        check(wait(lambda: len(actions("openSpotify")) >= 1), "pastille Spotify sans backend -> message openSpotify")
        check(page.locator("#btnPlay").is_disabled(), "lecture désactivée sans morceau ni lecture Spotify")
        page.click('.tab[data-tab="lib"]')
        page.click('#trackList .track[data-id="a1"] .t-more')
        check(wait(lambda: any(m.get("action") == "remove" and m.get("id") == "a1" for m in msgs())), "suppression -> message remove a1")
        push_library([tracks[2]])
        check(wait(lambda: page.locator("#trackList .track").count() == 1), "liste à 1 morceau après suppression")

        print("[6] Ambiance")
        page.click('.tab[data-tab="amb"]')
        page.click('.bg-tile[data-bg="nuit"]')
        check("nuit.jpg" in page.evaluate("document.querySelector('#bgImg').style.backgroundImage") or "Fonds/nuit.jpg" in page.evaluate("document.querySelector('#bgImg').style.backgroundImage"),
              "fond Nuit appliqué depuis Fonds/")
        check(wait(lambda: page.evaluate("!!document.querySelector('#bgImg').style.backgroundImage")), "image de fond chargée")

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
