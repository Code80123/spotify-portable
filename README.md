# Spotify Portable — Studio v1.2

Interface personnalisée pour Spotify sur Windows : verre dépoli permanent, fonds d'écran photo et animés,
panneau « Personnaliser » en 6 onglets, thèmes automatiques (heure, profils d'artiste), minuteur de sommeil,
mode Zen, préréglages et bibliothèque musicale locale (« Ma musique »).

> Tout reste sur l'ordinateur : aucun réglage, historique ou fichier n'est envoyé ailleurs.
> Les seuls accès Internet sont les téléchargements YouTube / recherches demandés dans « Ma musique ».

## Téléchargement

Les binaires complets sont publiés dans les **assets de la release GitHub** (le dépôt Git reste léger et ne versionne pas `App/`, `Bin/`, `Data/` ni les exécutables) :

- **Version portable complète — ZIP** : `Spotify-Portable-Studio-v1.2-complet.zip`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable-Studio-v1.2-complet.zip>
- **Version portable complète — EXE auto-extractible** : `Spotify-Portable-Studio-v1.2-complet.exe`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable-Studio-v1.2-complet.exe>
- **Lanceur seul** : `Spotify-Portable.exe` (uniquement si tu disposes déjà de `App/` et `Bin/`)
  <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable.exe>

Le paquet complet contient **Spotify (`App/`) et ses dépendances (`Bin/`)** : il fonctionne de façon
autonome, **sans installer le Spotify « basique »** sur le PC. Décompresse le ZIP (ou lance l'EXE
auto-extractible), puis double-clique sur `Spotify Portable.exe`. Aucune donnée de session, aucun cache
et aucun historique ne sont inclus : le dossier `Data/` du paquet ne contient que `portable.ini`.

## Aperçu des fonctions

- **Panneau « Personnaliser »** en 6 onglets (Apparence, Fonds, Effets, Outils, Préréglages, Ma musique),
  scène 3D d'aperçu, navigation clavier ARIA, bouton flottant en pastille.
- **Apparence** : 8 thèmes (Soir, Nuit, Aurore, Océan, Forêt, Ambre, Mono, Noir), 8 accents + couleur
  personnalisée, pseudo, opacité des panneaux (25–100 %), thème selon l'heure (Océan 7 h–19 h, Nuit sinon).
- **Fonds** : 18 photos + 6 fonds animés CSS (Aura, Vagues, Voiles, Pluie d'étoiles, Rétro 3D, Orbes)
  + « Aucun » + image personnelle, voile sombre, flou du fond.
- **Effets** : verre dépoli renforcé, lueur d'accent, relief 3D au pointeur, **thème automatique des
  profils d'artiste** (Werenoi : jaune/or et trident doré ; palette déterministe pour les autres artistes),
  mode Zen (`Ctrl+Alt+Z`), accueil épuré granulaire, masquage des Canvas, mode compact, animations réduites.
- **Outils** : minuteur de sommeil (15/30/45/60 min) avec pastille flottante, raccourcis Wrapped / Top Titres
  de l'année, rappel des raccourcis, mémoire & compte.
- **Préréglages** : jusqu'à 40 looks complets, export/import JSON.
- **Ma musique** : import de fichiers locaux, téléchargements YouTube (yt-dlp) en M4A / MP3 / MP4, édition des
  titres/auteurs/pochettes, playlists locales, lecteur intégré avec mini-lecteur flottant.
- **Lanceur C#** : démarre Spotify avec un profil portable (`Data\`), applique la personnalisation,
  gère la mémoire et lance le serveur local « Ma musique » (`127.0.0.1`).

## Contenu du dépôt

| Chemin | Rôle |
| --- | --- |
| `Personnalisation/portable.css` | Feuille de style de l'interface (verre, panneaux, fonds animés, thème artiste) |
| `Personnalisation/portable.js` | Logique de l'interface (thèmes, panneau, préréglages, minuteur, Ma musique) |
| `Personnalisation/Fonds/` | Les 18 photos de fonds d'écran |
| `Outils/Source/` | Sources C# du lanceur (`Launcher.cs`: lanceur, `MediaServer.cs`: serveur local), hook et icône |
| `Outils/AppliquerPersonnalisation.py` | Réinjecte `Personnalisation/` dans `App/Apps/xpui.spa` |
| `Outils/Tests/test-core.js` | Tests unitaires des fonctions pures (`node Outils/Tests/test-core.js`) |
| `Outils/CHANGELOG.md` | Historique détaillé des versions |
| `LISEZMOI.txt` | Mode d'emploi complet de la version portable |

## Ce qui n'est pas dans le dépôt Git

Pour garder le dépôt léger, le dépôt Git ne contient pas :

- `App/` : l'application Spotify officielle et ses fichiers (`xpui.spa`, etc.) ;
- `Bin/` : `PortableHook.dll`, `yt-dlp.exe`, `ffmpeg.exe` ;
- `Data/` : profil, cache, session et réglages locaux (`portable.ini`, `LocalMusic/`) ;
- les exécutables compilés (`Spotify Portable.exe`, sauvegardes `Outils/Backups/`).

Ces fichiers sont fournis dans les **assets de la release** (ZIP complet + EXE auto-extractible).
Le paquet complet est autonome : il embarque le client Spotify et ne nécessite **aucune installation
de Spotify** sur le PC. Pour reconstruire soi-même une version portable complète, il faut disposer de
l'application Spotify, compiler `Outils/Source/Launcher.cs` (avec `MediaServer.cs`, `AssemblyInfo.cs`,
cible .NET Framework 4) puis lancer `Outils/AppliquerPersonnalisation.py` pour intégrer
`Personnalisation/` dans `App/Apps/xpui.spa`.
