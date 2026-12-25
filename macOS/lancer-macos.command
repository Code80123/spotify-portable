#!/usr/bin/env bash
# Lanceur macOS (dépôt) : double-clic possible depuis le Finder (Terminal s'ouvre).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 est requis : installez les outils en ligne de commande Xcode (xcode-select --install)."
  read -r -p "Appuyez sur Entrée pour fermer…" _ || true
  exit 1
fi
exec python3 "$DIR/../Linux/spotify_portable_studio.py" "$@"
