# -*- coding: utf-8 -*-
"""
Test de bout en bout de la version Linux / macOS (bêta) : vrai serveur Python local + vrai
navigateur Chromium (Playwright) + vrais fichiers audio (fixtures du dépôt) + vraies paroles.

Lancer :  python Linux/tests/test_ui_web.py
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
LINUX = os.path.dirname(HERE)
ROOT = os.path.dirname(LINUX)
FIXTURES = os.path.join(ROOT, "Outils", "Tests", "live", "fixtures", "Album")
SERVER = os.path.join(LINUX, "spotify_portable_studio.py")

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


def wait(fn, timeout=4.0, interval=0.05):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn():
                return True
        except Exception:
            pass
        time.sleep(interval)
    return False


def api(base, path, data=None, headers=None):
    url = base.rstrip("/") + path
    req = urllib.request.Request(url, data=None if data is None else json.dumps(data).encode("utf-8"),
                                 headers=headers or {}, method="GET" if data is None else "POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, dict(r.headers), r.read()


def main():
    tmp = tempfile.mkdtemp(prefix="sp-linux-e2e-")
    home = os.path.join(tmp, "home")
    music = os.path.join(tmp, "music")
    os.makedirs(music)
    shutil.copyfile(os.path.join(FIXTURES, "01 - Tag MP3.mp3"), os.path.join(music, "Artiste Test - Chanson Une.mp3"))
    shutil.copyfile(os.path.join(FIXTURES, "02 - Tag FLAC.flac"), os.path.join(music, "Artiste Test - Chanson Deux.flac"))
    shutil.copyfile(os.path.join(FIXTURES, "Sous", "03 - Tag M4A.m4a"), os.path.join(music, "Artiste Test - Chanson Trois.m4a"))
    with open(os.path.join(music, "notes.txt"), "w", encoding="utf-8") as f:
        f.write("pas un fichier audio")

    env = dict(os.environ, SP_STUDIO_HOME=home, PYTHONIOENCODING="utf-8")
    proc = subprocess.Popen([sys.executable, SERVER, "--no-browser", "--port", "0", "--music", music, "--no-scan"],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, text=True, encoding="utf-8", errors="replace")
    lines = []

    def reader():
        for line in proc.stdout:
            lines.append(line.rstrip("\n"))

    threading.Thread(target=reader, daemon=True).start()
    url = None
    end = time.time() + 15
    while time.time() < end and url is None:
        for l in lines:
            if l.startswith("URL: "):
                url = l[5:].strip()
        time.sleep(0.05)
    if not url:
        print("Serveur non démarré :", "\n".join(lines))
        sys.exit(1)
    print("[0] Serveur local :", url)

    errors = []
    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(channel="chrome", headless=True, args=["--autoplay-policy=no-user-gesture-required"])
            except Exception:
                browser = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
            ctx = browser.new_context(viewport={"width": 390, "height": 844})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "favicon" not in m.text else None)

            def txt(sel):
                return (page.text_content(sel) or "").strip()

            page.goto(url)
            page.wait_for_selector("#view-now.active")

            print("[1] Interface servie par le serveur local")
            check(txt("#verLabel") == "1.0-beta.1", "version bêta affichée (%s)" % txt("#verLabel"))
            check("Linux" in txt("#aboutInfo") or "Windows" in txt("#aboutInfo") or "Darwin" in txt("#aboutInfo"), "appareil affiché (%s)" % txt("#aboutInfo"))
            check(page.locator("#bgGrid .bg-tile").count() == 19, "18 fonds servis + Aucun")
            check(txt("#npTitle") == "Rien en lecture", "aucune lecture au départ")
            check(wait(lambda: txt("#spPillText") == "Ouvrir Spotify"), "pastille Spotify sans backend (%s)" % txt("#spPillText"))
            check(page.locator("#accessCard").is_hidden(), "pas de carte d'autorisation sur ordinateur")

            print("[2] Ma musique : import par scan du dossier")
            page.click('.tab[data-tab="lib"]')
            check(page.locator("#libEmpty").is_visible(), "bibliothèque vide avant import")
            page.click("#btnImport")
            check(wait(lambda: page.locator("#trackList .track").count() == 3, 8.0), "3 morceaux importés (notes.txt ignoré)")
            titles = [t.strip() for t in page.locator("#trackList .t-title").all_text_contents()]
            artists = [t.strip() for t in page.locator("#trackList .t-artist").all_text_contents()]
            # Les tags embarqués (mutagen ou ffprobe) priment sur le nom de fichier ; ordre = nom de fichier.
            check(titles == ["Titre Tag FLAC", "Titre Tag M4A", "Titre Tag MP3"], "titres lus depuis les tags (%s)" % titles)
            check(artists[0].startswith("Artiste Flac") and artists[1].startswith("Artiste M4A") and artists[2].startswith("Artiste Tag"),
                  "artistes lus depuis les tags (%s)" % artists)
            check("3 morceaux importés" in txt("#toast"), "toast de bilan d'import (%r)" % txt("#toast"))
            check("0:03" in artists[0], "durée lue par le navigateur (%s)" % artists[0])

            print("[3] API : flux audio avec Range, pochettes, paroles, Spotify")
            lib = json.loads(api(url, "/api/library")[2].decode("utf-8"))
            check(len(lib["tracks"]) == 3, "API /api/library : 3 morceaux")
            tid = lib["tracks"][0]["id"]
            st, hd, body = api(url, "/api/stream/" + tid, headers={"Range": "bytes=0-99"})
            check(st == 206 and len(body) == 100 and hd.get("Content-Range", "").startswith("bytes 0-99/"), "flux audio : réponse 206 partielle (%s, %s)" % (st, hd.get("Content-Range")))
            try:
                api(url, "/api/stream/inexistant")
                check(False, "morceau inconnu -> 404")
            except urllib.error.HTTPError as e:
                check(e.code == 404, "morceau inconnu -> 404")
            st, hd, body = api(url, "/api/cover?id=" + tid)
            check(st == 200 and json.loads(body)["data"] == "", "pochette absente -> chaîne vide")
            check(api(url, "/api/nowplaying")[2].decode("utf-8").find('"hasAccess": true') >= 0, "nowplaying : structure JSON")
            st, hd, body = api(url, "/api/lyrics", {"title": "Petit Génie", "artist": "Jungeli", "duration": 217, "online": True, "force": False})
            ly = json.loads(body.decode("utf-8"))
            check(ly.get("found") and ly.get("source") and len(ly.get("syncedLyrics") or "") > 20, "paroles réelles via /api/lyrics (source=%s)" % ly.get("source"))
            ly2 = json.loads(api(url, "/api/lyrics", {"title": "Petit Génie", "artist": "Jungeli", "duration": 217, "online": False})[2].decode("utf-8"))
            check(ly2.get("found") and ly2.get("cached"), "cache de paroles relu hors ligne")
            st, hd, body = api(url, "/api/stream/" + tid, headers={"Range": "bytes=100-"})
            check(st == 206 and "bytes 100-" in hd.get("Content-Range", ""), "Range ouvert (bytes=100-)")

            print("[4] Lecture locale dans le navigateur, seek, pause, enchaînement")
            page.click('#trackList .track[data-id="%s"] .t-main' % tid)
            check(wait(lambda: txt("#npTitle") == "Titre Tag FLAC", 3.0), "titre affiché après clic")
            check(txt("#npChipText") == "Ma musique", "badge Ma musique")
            check(wait(lambda: txt("#npPos") not in ("0:00", ""), 5.0), "la lecture démarre réellement (%s)" % txt("#npPos"))
            check(wait(lambda: page.locator("#icPlay svg rect").count() == 2), "icône pause affichée en lecture")
            page.evaluate("""() => { const s = document.querySelector('#npSeek'); s.value = 500; s.dispatchEvent(new Event('input', {bubbles:true})); s.dispatchEvent(new Event('change', {bubbles:true})); }""")
            check(wait(lambda: txt("#npPos") in ("0:01", "0:02"), 2.0), "seek à 50 %% appliqué (%s)" % txt("#npPos"))
            check(wait(lambda: txt("#npTitle") == "Titre Tag M4A", 8.0), "enchaînement automatique vers Titre Tag M4A à la fin")
            check(wait(lambda: txt("#npTitle") == "Titre Tag MP3", 8.0), "puis vers Titre Tag MP3")
            check(wait(lambda: page.evaluate("(function(){const s=JSON.parse(window.SPAndroid.playerState()); return s.ended === true && s.id !== '';})()") is True, 9.0), "dernier morceau : ended=true, pas de boucle")
            check(wait(lambda: (page.locator(".lyrics-state").count() + page.locator(".lyr-line").count()) > 0, 25.0), "panneau Paroles : recherche terminée (paroles ou message)")
            state = page.evaluate("(function(){return JSON.parse(window.SPAndroid.playerState());})()")
            check(state["playing"] is False and state["ended"] is True, "lecteur arrêté sur le dernier morceau (%s)" % state)

            print("[5] Retour, suppression, réglages persistants")
            page.click('.tab[data-tab="lib"]')
            page.click('#trackList .track[data-id="%s"] .t-more' % tid)
            check(wait(lambda: page.locator("#trackList .track").count() == 2, 4.0), "morceau retiré de la bibliothèque (2 restants)")
            check("Morceau retiré" in txt("#toast"), "toast de suppression")
            lib2 = json.loads(api(url, "/api/library")[2].decode("utf-8"))
            check(len(lib2["tracks"]) == 2, "suppression persistée côté serveur")
            page.click('.tab[data-tab="amb"]')
            page.click('.bg-tile[data-bg="kyoto"]')
            page.click('.swatch[data-color="#a78bfa"]')
            check(page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#a78bfa", "accent appliqué")
            page.reload()
            page.wait_for_selector("#view-now.active")
            check(page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#a78bfa", "accent conservé après rechargement")
            check("kyoto.jpg" in page.evaluate("document.querySelector('#bgImg').style.backgroundImage"), "fond Kyoto conservé")
            check(wait(lambda: page.locator("#trackList .track").count() == 2, 3.0), "bibliothèque rechargée depuis le serveur après rechargement")
            check(not errors, "aucune erreur JavaScript (%s)" % ("; ".join(errors[:2]) if errors else "0"))
            ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    print()
    print("%d test(s) réussi(s), %d échec(s)." % (passed, len(failures)))
    if failures:
        print("Échecs : " + " | ".join(failures))
        sys.exit(1)


if __name__ == "__main__":
    main()
