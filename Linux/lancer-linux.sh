#!/usr/bin/env bash
# Lanceur Linux (dépôt) : démarre le studio local et ouvre le navigateur.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 est requis (paquet 'python3' sur Debian/Ubuntu/Fedora/Arch…)."
  exit 1
fi
exec python3 "$DIR/spotify_portable_studio.py" "$@"
