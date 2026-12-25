#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Construit le paquet bêta Linux & macOS : Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip.

Usage : python3 Linux/construire_paquet_beta.py
Le ZIP contient le studio complet (serveur Python, interface web partagée, 18 fonds, lanceurs
Linux et macOS, installateur de raccourci Linux). Aucune dépendance externe pour le construire.
"""
import os
import shutil
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
NAME = "Spotify-Portable-Studio-1.0-beta-Linux-macOS"
BUILD = os.path.join(HERE, "build")
OUT_DIR = os.path.join(BUILD, NAME)
ZIP_PATH = os.path.join(BUILD, NAME + ".zip")


def copy(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)


def add_bytes(zf, arcname, data, mode=0o644):
    info = zipfile.ZipInfo(arcname)
    info.external_attr = (mode & 0xFFFF) << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    info.date_time = (2026, 1, 1, 0, 0, 0)
    zf.writestr(info, data)


def add_file(zf, src, arcname, mode=0o644):
    with open(src, "rb") as f:
        add_bytes(zf, arcname, f.read(), mode)


README = """Spotify Portable Studio 1.0 - bêta Linux & macOS
====================================================

Studio de musique local dans le navigateur (même interface que les versions Windows et Android) :
bibliothèque « Ma musique », lecture, paroles synchronisées, 18 fonds, accent, verre dépoli.

PRÉREQUIS
- Linux : python3 (déjà installé sur la plupart des distributions).
- macOS : python3 (xcode-select --install si besoin).
- Optionnels : ffmpeg/ffprobe (pochettes + durées + tags des fichiers), playerctl (morceau Spotify
  en cours sur Linux via MPRIS). Sans eux, le studio fonctionne quand même (titres lus depuis les
  noms de fichiers).

DÉMARRAGE LINUX
1. Décompressez ce dossier.
2. Double-cliquez sur « Spotify Portable Studio (Linux).sh » (ou dans un terminal :
   bash "Spotify Portable Studio (Linux).sh").
3. Le navigateur s'ouvre sur http://127.0.0.1:8765/ . Laissez le terminal ouvert (Ctrl+C pour arrêter).
4. Pour un raccourci dans le menu des applications : bash installer-linux.sh

DÉMARRAGE macOS
1. Double-cliquez sur « Spotify Portable Studio (macOS).command »
   (au premier lancement : clic droit > Ouvrir si macOS demande une confirmation).

AJOUTER DE LA MUSIQUE
- Déposez vos fichiers audio (MP3, M4A, FLAC, OGG, OPUS, WAV…) dans :
  Linux : ~/.local/share/SpotifyPortableStudio/Music
  macOS : ~/Library/Application Support/SpotifyPortableStudio/Music
- Ou lancez avec un dossier précis :
  python3 app/spotify_portable_studio.py --music "/chemin/vers/ma/musique"
- Puis, dans l'onglet « Ma musique », appuyez sur « Importer » pour rescanner.

SPOTIFY
- Linux : installez playerctl (sudo apt install playerctl / sudo dnf install playerctl) et ouvrez
  Spotify. Le morceau en cours, la lecture/pause, suivant/précédent et la position sont alors
  pilotés depuis le studio. Sans playerctl, seul le bouton « Ouvrir Spotify » fonctionne.
- macOS : Spotify est piloté via AppleScript (aucune installation supplémentaire).

TOUT RESTE LOCAL : le serveur n'écoute que sur 127.0.0.1. Seuls accès réseau : recherche de
paroles (LRCLIB, QQ Music, NetEase, Lyrics.ovh, Songsear) et pochette Spotify.

Version bêta : les fonctions Spotify dépendent de playerctl/AppleScript et peuvent varier selon
les versions ; merci de signaler les soucis sur le dépôt GitHub.
"""

LINUX_SH = """#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$DIR/app/spotify_portable_studio.py" "$@"
"""

MACOS_COMMAND = """#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$DIR/app/spotify_portable_studio.py" "$@"
"""


def main():
    www = os.path.join(ROOT, "Android", "app", "src", "main", "assets", "www")
    fonds = os.path.join(ROOT, "Personnalisation", "Fonds")
    for f in ("index.html", "style.css", "app.js"):
        if not os.path.isfile(os.path.join(www, f)):
            sys.exit("Fichier manquant : %s" % os.path.join(www, f))
    if not os.path.isdir(fonds):
        sys.exit("Dossier des fonds manquant : %s" % fonds)

    if os.path.isdir(BUILD):
        shutil.rmtree(BUILD)
    os.makedirs(OUT_DIR)

    arc_root = NAME + "/"
    files = []
    files.append(("app/spotify_portable_studio.py", os.path.join(HERE, "spotify_portable_studio.py"), 0o755))
    files.append(("app/lyrics.py", os.path.join(HERE, "lyrics.py"), 0o644))
    files.append(("app/bridge-web.js", os.path.join(HERE, "bridge-web.js"), 0o644))
    for f in ("index.html", "style.css", "app.js"):
        files.append(("app/www/" + f, os.path.join(www, f), 0o644))
    for f in sorted(os.listdir(fonds)):
        if f.lower().endswith(".jpg"):
            files.append(("app/www/Fonds/" + f, os.path.join(fonds, f), 0o644))

    with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for arc, src, mode in files:
            add_file(zf, src, arc_root + arc, mode)
        add_bytes(zf, arc_root + "LISEZMOI.txt", README.encode("utf-8"), 0o644)
        add_bytes(zf, arc_root + "Spotify Portable Studio (Linux).sh", LINUX_SH.encode("utf-8"), 0o755)
        add_bytes(zf, arc_root + "Spotify Portable Studio (macOS).command", MACOS_COMMAND.encode("utf-8"), 0o755)
        with open(os.path.join(HERE, "installer-linux.sh"), "rb") as f:
            add_bytes(zf, arc_root + "installer-linux.sh", f.read(), 0o755)

    print("Paquet créé : " + ZIP_PATH)
    print("Taille : %.1f Ko | %d fichiers" % (os.path.getsize(ZIP_PATH) / 1024.0, len(files) + 4))


if __name__ == "__main__":
    main()
