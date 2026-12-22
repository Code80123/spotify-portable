# Tests live (interface réelle dans Spotify)

Ces scripts pilotent l'interface **réellement chargée dans Spotify** (via le port de débogage
local) pour vérifier les parcours complets : réglages, panneaux, « Ma musique », téléchargements,
lecteur local, anti-pub, sauvegardes, bannière de mise à jour, anti-pause Discord…

Ils ne tournent pas dans la CI (il faut Spotify, `yt-dlp`, `ffmpeg` et Internet pour les
téléchargements YouTube) ; la CI ne lance que `Outils/Tests/test-core.js`.

## Préparation

1. Lance Spotify en mode débogage local depuis la racine du dossier portable :
   `Spotify Portable.exe --dev` (port 9223, réservé aux tests, jamais actif par défaut).
   Sur un PC où la fenêtre Spotify peut être masquée par d'autres fenêtres, ajoute
   `--disable-features=CalculateNativeWinOcclusion` pour que le moteur audio ne soit pas suspendu.
2. Installe Python 3 avec les modules `websocket-client` et `Pillow` (`pip install websocket-client Pillow`).
3. Vérifie que la fenêtre Spotify est visible (les tests appellent `Page.bringToFront`).

## Lancer

Depuis ce dossier (`Outils\Tests\live`) :

```
python test-live-v15.py     # nouveautés v1.5 : bannière, Discord, barre « Ma musique », paroles (225 tests, ~5 min)
python test-live-v14.py     # anti-pub renforcé v1.4 (66 tests)
python test-live-v13.py     # diaporama, minuteur + fondu, sauvegarde, tri, glisser-déposer (80 tests)
python test-live-v12.py     # non-régression complète v1.2, télécharge 2 vidéos YouTube (218 tests)
```

Variable facultative : `SP_CDP_PORT` (9223 par défaut).

## Remarques

- Les scripts **modifient** temporairement les réglages, la bibliothèque et les sauvegardes, puis
  restaurent l'état d'origine à la fin (`[Nettoyage]`). Utilise de préférence un dossier portable
  de test ou une session Spotify jetable.
- `test-live-v12.py` télécharge deux vidéos YouTube de test (Big Buck Bunny) et nécessite Internet.
- Les captures éventuelles sont écrites dans `_out/` (ignoré par Git).
- `fixtures/Album/` contient les petits fichiers audio tagués (MP3, FLAC, M4A) utilisés par
  `test-live-v15.py` ; `fixtures/Lyrics/04 - Paroles ID3.mp3` est un MP3 dont les tags ID3
  contiennent des paroles `USLT` (source « tags du fichier » du panneau Paroles).
- `test-live-v15.py` se connecte à Internet (YouTube, LRCLIB pour les paroles, GitHub pour les
  mises à jour) et démarre la lecture réelle d'un morceau Spotify (« Get Lucky », Daft Punk) pour
  vérifier la ligne active synchronisée.
- `uihelp.py`, `cdp.py` et `shot.py` sont les petits utilitaires CDP communs (port 9223, surchargeable
  par `SP_CDP_PORT`).
