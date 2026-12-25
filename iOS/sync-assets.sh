#!/usr/bin/env bash
# Synchronise l'interface web (commune Android/iOS) et les fonds dans le projet iOS.
# Usage : bash iOS/sync-assets.sh   (depuis n'importe quel dossier)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/Android/app/src/main/assets/www"
OUT="$ROOT/iOS/Sources/Resources/www"
rm -rf "$OUT"
mkdir -p "$OUT/Fonds"
cp "$SRC/index.html" "$SRC/style.css" "$SRC/app.js" "$OUT/"
cp "$ROOT/Personnalisation/Fonds/"*.jpg "$OUT/Fonds/"
cp "$ROOT/iOS/bridge.js" "$OUT/bridge.js"
PY=python3
command -v "$PY" >/dev/null 2>&1 || PY=python
"$PY" - "$OUT/index.html" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
needle = '<script src="app.js"></script>'
inject = '<script src="bridge.js"></script>\n' + needle
if 'src="bridge.js"' not in s:
    assert needle in s, 'balise app.js introuvable dans index.html'
    s = s.replace(needle, inject)
# Textes propres à iOS (l'interface commune reste la source de vérité Android).
s = s.replace('Spotify Portable Android accompagne Spotify : il lit votre musique locale, récupère le morceau en cours par la notification Spotify et affiche les paroles synchronisées.',
              "Spotify Portable iOS accompagne Spotify : il lit votre musique locale (importée depuis l'app Fichiers), l'affiche sur l'écran verrouillé et retrouve les paroles synchronisées. iOS n'autorise pas la lecture des notifications d'une autre application : le morceau en cours dans Spotify n'est pas détecté automatiquement.")
open(p, 'w', encoding='utf-8', newline='\n').write(s)
PY
echo "Ressources web iOS prêtes dans $OUT"
