#!/usr/bin/env bash
# Installe un raccourci « Spotify Portable Studio (bêta) » dans le menu des applications.
# Fonctionne depuis le dépôt (Linux/lancer-linux.sh) ou depuis le paquet décompressé
# (« Spotify Portable Studio (Linux).sh » à côté de ce script).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$DIR/lancer-linux.sh" ]; then
  LAUNCHER="$DIR/lancer-linux.sh"
elif [ -f "$DIR/Spotify Portable Studio (Linux).sh" ]; then
  LAUNCHER="$DIR/Spotify Portable Studio (Linux).sh"
else
  echo "Lanceur introuvable à côté de ce script." >&2
  exit 1
fi
chmod +x "$LAUNCHER" 2>/dev/null || true
APPS="$HOME/.local/share/applications"
mkdir -p "$APPS"
DESKTOP="$APPS/spotify-portable-studio.desktop"
cat > "$DESKTOP" <<EOF
[Desktop Entry]
Type=Application
Name=Spotify Portable Studio (bêta)
Comment=Studio de musique local (lecteur, paroles, ambiances)
Exec=bash "$LAUNCHER" %U
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupNotify=false
EOF
chmod +x "$DESKTOP"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" >/dev/null 2>&1 || true
echo "Raccourci installé : $DESKTOP"
echo "Lance ensuite « Spotify Portable Studio (bêta) » depuis le menu des applications."
