# Tutoriel — Spotify Portable Studio sur Linux et macOS (bêta)

> **Version 1.0-beta.1** · paquet : `Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip` (~3 Mo)
> Aucune dépendance Python externe : le studio est un serveur local (127.0.0.1) en Python 3 stdlib qui
> sert la même interface que les versions Windows et Android dans le navigateur.
> C'est une **bêta** : les fonctions Spotify dépendent d'outils système (`playerctl` sur Linux, AppleScript
> sur macOS) et n'ont pas été testées sur un vrai poste Linux/macOS par le projet (les tests automatisés
> couvrent le serveur, les paroles et l'interface : 22 + 38 tests).

## 1. Prérequis

- **Python 3.8 ou plus récent** (déjà installé sur la plupart des distributions Linux ; sur macOS :
  `xcode-select --install` ou python.org).
- **Optionnels** :
  - `ffprobe` (paquet `ffmpeg`) : durées, tags et pochettes des fichiers audio ;
  - `mutagen` (paquet Python) : tags si `ffprobe` est absent ;
  - `playerctl` (Linux) : voir le morceau Spotify en cours et le piloter (MPRIS) — `sudo apt install playerctl`
    (Debian/Ubuntu), `sudo dnf install playerctl` (Fedora), `sudo pacman -S playerctl` (Arch) ;
  - `ffmpeg` : formats que le navigateur ne décode pas (WMA, AIFF, etc. — selon disponibilité).

## 2. Installer et lancer

1. Téléchargez le ZIP depuis la dernière release GitHub :
   <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip>
2. Décompressez-le (clic droit → Extraire / `unzip`). Vous obtenez le dossier
   `Spotify-Portable-Studio-1.0-beta-Linux-macOS/`.
3. **Linux** : double-cliquez sur `Spotify Portable Studio (Linux).sh` (ou dans un terminal :
   `bash "Spotify Portable Studio (Linux).sh"`). Si le fichier n'est pas exécutable :
   `chmod +x "Spotify Portable Studio (Linux).sh"`.
   **macOS** : double-cliquez sur `Spotify Portable Studio (macOS).command`. Au premier lancement, macOS
   peut demander une confirmation : clic droit → **Ouvrir**. Si Gatekeeper bloque :
   `xattr -dr com.apple.quarantine "Spotify Portable Studio (macOS).command"`.
4. Le navigateur s'ouvre sur **http://127.0.0.1:8765/** (si le port est occupé, le studio le signale :
   relancez avec `--port 0` pour un port automatique). Laissez la fenêtre du terminal ouverte ;
   **Ctrl+C** pour arrêter le studio.
5. **Raccourci Linux** (menu des applications) : `bash installer-linux.sh` dans le dossier décompressé.
   Il crée `~/.local/share/applications/spotify-portable-studio.desktop`.

Options en ligne de commande :

```bash
python3 app/spotify_portable_studio.py [--music DOSSIER]... [--port 8765] [--no-browser] [--no-scan] [--version]
```

Variables d'environnement : `SP_STUDIO_HOME` (dossier de données, par défaut
`~/.local/share/SpotifyPortableStudio` sur Linux, `~/Library/Application Support/SpotifyPortableStudio`
sur macOS), `SP_STUDIO_MUSIC` (dossiers de musique, séparés par `:`), `SP_STUDIO_WWW` (dossier de
l'interface).

## 3. Ajouter de la musique

- Le studio scanne au démarrage le dossier `Music/` de son dossier de données :
  - Linux : `~/.local/share/SpotifyPortableStudio/Music`
  - macOS : `~/Library/Application Support/SpotifyPortableStudio/Music`
- Copiez-y vos fichiers audio (MP3, M4A/AAC, FLAC, OGG/Opus, WAV, AIFF, WMA, MP4, WebM), ou lancez le
  studio avec `--music "/chemin/vers/ma/musique"` (option répétable).
- Dans l'onglet **Ma musique**, le bouton **Importer** relance un scan et affiche le bilan
  (« N morceaux importés »). Le bouton **✕** retire un morceau de la bibliothèque (le fichier n'est pas
  supprimé du disque).
- La lecture utilise le moteur audio du navigateur (Chrome, Firefox, Edge, Safari récents). Les formats
  non décodés par le navigateur (WMA, AIFF selon les cas) sont ignorés ou refusés à la lecture.

## 4. Spotify

- **Linux avec `playerctl`** : ouvrez Spotify (client officiel ou snap/flatpak). Le studio lit le morceau
  en cours via MPRIS et affiche titre, artiste, album, pochette, position ; les boutons lecture/pause,
  précédent/suivant et la barre de progression pilotent Spotify. Sans `playerctl`, la pastille
  **Ouvrir Spotify** tente simplement de lancer Spotify.
- **macOS** : le studio interroge Spotify via AppleScript (`osascript`, automatisation du Terminal ou de
  votre navigateur à autoriser au premier lancement dans **Réglages Système → Confidentialité et sécurité →
  Automatisation**). La lecture/pause et le morceau en cours sont pilotés de la même façon.
- Les paroles du morceau Spotify sont cherchées en ligne (LRCLIB, QQ Music, NetEase, Lyrics.ovh,
  Songsear) si l'option est activée ; celles des morceaux locaux aussi (LRCLIB puis secours).

## 5. Réglages et limites

- Mêmes réglages que la version Android : 18 fonds + « Aucun », accent, verre dépoli, flou, voile, fond
  animé, option **Recherche de paroles en ligne**.
- Tout reste local : le serveur n'écoute que sur **127.0.0.1** (non accessible depuis le réseau). Seuls
  accès sortants : recherche de paroles (LRCLIB, QQ Music, NetEase, Lyrics.ovh, Songsear) et, pour
  Spotify, la pochette via l'API publique (quand le morceau Spotify est actif).
- **Limites bêta** : pas de notification de bureau ni de contrôle depuis l'écran verrouillé (c'est le
  navigateur qui joue le son ; laissez l'onglet ouvert) ; le contrôle de Spotify dépend de `playerctl`
  (Linux) ou d'AppleScript (macOS) et peut varier selon les versions ; pas de recherche YouTube ni de
  téléchargement (contrairement à la version Windows) ; le paquet n'a pas été testé sur un poste réel
  Linux/macOS.
- Signaler un problème : issues GitHub du dépôt <https://github.com/Code80123/spotify-portable/issues>.

## 6. Tests et reconstruction (développeurs)

```bash
python Linux/tests/test_lyrics.py     # 22 tests (paroles, secours, cache)
python Linux/tests/test_ui_web.py     # 38 tests (serveur réel + interface Playwright)
python Linux/construire_paquet_beta.py  # reconstruit Linux/build/Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip
```

Depuis le dépôt : `bash Linux/lancer-linux.sh` ou `bash macOS/lancer-macos.command`. Les tests d'interface
nécessitent `playwright` et Chrome.
