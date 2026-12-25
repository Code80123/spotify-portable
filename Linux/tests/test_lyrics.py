# -*- coding: utf-8 -*-
"""Tests de Linux/lyrics.py (normalisation, correspondance, cache, réseau réel).

Lancer :  python Linux/tests/test_lyrics.py [--offline]
"""
import json
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import lyrics  # noqa: E402

passed = 0
failed = 0


def check(name, ok):
    global passed, failed
    if ok:
        passed += 1
        print("  OK   " + name)
    else:
        failed += 1
        print("  FAIL " + name)


def main():
    print("[1] Normalisation Unicode")
    check("accents latins", lyrics.normalize_loose("Beyoncé – Déjà Vu") == "beyonce deja vu")
    check("ponctuation", lyrics.normalize_loose("  L'Été   (2024)! ") == "l ete 2024")
    check("cyrillique", lyrics.normalize_loose("Кино — Группа крови") == "кино группа крови")
    check("japonais (dakuten conservé)", lyrics.normalize_loose("あいみょん マリーゴールド") == "あいみょん マリーゴールド")
    check("chinois", lyrics.normalize_loose("周杰伦 晴天") == "周杰伦 晴天")
    check("arabe", lyrics.normalize_loose("فيروز") == "فيروز")

    print("[2] Correspondance")
    check("parenthèses", lyrics.title_match_score("Déjà Vu (feat. Jay-Z)", "Deja Vu") == 4)
    check("suffixe", lyrics.title_match_score("Sicko Mode - Remastered", "Sicko Mode") == 4)
    check("chinois identique", lyrics.title_match_score("晴天 (Live)", "晴天") == 4)
    check("japonais identique", lyrics.title_match_score("マリーゴールド", "マリーゴールド") == 4)
    check("différent", lyrics.title_match_score("Petit Génie", "Blinding Lights") == 0)
    check("artiste multiple", lyrics.artist_match("Jungeli, Imen Es, Alonzo", "Jungeli"))
    check("artiste différent", not lyrics.artist_match("The Weeknd", "Daft Punk"))

    tmp = tempfile.mkdtemp(prefix="sp-lyrics-linux-")
    svc = lyrics.LyricsService(tmp)
    print("[3] Hors ligne / sans titre")
    r = json.loads(svc.fetch("", "X", 0))
    check("sans titre -> no_track", r.get("reason") == "no_track" and not r.get("found"))
    r = json.loads(svc.fetch("Petit Génie", "Jungeli", 217, online=False))
    check("en ligne désactivé -> offline_disabled", r.get("reason") == "offline_disabled")

    if "--offline" in sys.argv:
        print("Tests réseau ignorés (--offline).")
    else:
        print("[4] Réseau réel (LRCLIB + secours)")
        t0 = time.time()
        r = json.loads(svc.fetch("Petit Génie", "Jungeli", 217, online=True))
        print("     Petit Génie : found=%s source=%s synced=%s (%.0f ms)" % (
            r.get("found"), r.get("source"), bool(r.get("syncedLyrics")), (time.time() - t0) * 1000))
        check("chanson française trouvée", r.get("found") and bool(r.get("source")))
        check("paroles non vides", len(r.get("syncedLyrics") or "") + len(r.get("plainLyrics") or "") > 20)
        c = json.loads(svc.fetch("Petit Génie", "Jungeli", 217, online=False))
        check("cache relu hors ligne", c.get("found") and c.get("cached") and c.get("source") == r.get("source"))
        t0 = time.time()
        zh = json.loads(svc.fetch("晴天", "周杰伦", 269, online=True))
        print("     晴天 : found=%s source=%s synced=%s (%.0f ms)" % (
            zh.get("found"), zh.get("source"), bool(zh.get("syncedLyrics")), (time.time() - t0) * 1000))
        check("chanson chinoise trouvée", bool(zh.get("found")))
        en = json.loads(svc.fetch("Blinding Lights", "The Weeknd", 200, online=True))
        check("chanson anglaise trouvée", bool(en.get("found")))
        bad = json.loads(svc.fetch("Titre Totalement Inexistant 98765", "Artiste Inconnu 43210", 123, online=True))
        print("     titre inconnu : found=%s reason=%s" % (bad.get("found"), bad.get("reason")))
        check("titre inconnu non trouvé", not bad.get("found"))
        check("cache écrit", os.path.exists(os.path.join(tmp, "lyrics-cache.json")))

    print()
    print("%d test(s) réussi(s), %d échec(s)." % (passed, failed))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
