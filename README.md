# Spotify Portable — Studio v1.2

Interface personnalisée pour Spotify sur Windows : verre dépoli permanent, fonds d'écran photo et animés,
panneau « Personnaliser » en 6 onglets, thèmes automatiques (heure, profils d'artiste), minuteur de sommeil,
mode Zen, préréglages et bibliothèque musicale locale (« Ma musique »).

> Tout reste sur l'ordinateur : aucun réglage, historique ou fichier n'est envoyé ailleurs.
> Les seuls accès Internet sont les téléchargements YouTube / recherches demandés dans « Ma musique ».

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

## Ce qui n'est pas dans le dépôt

Pour des raisons de taille et de licence, le dépôt ne contient pas :

- `App/` : l'application Spotify officielle et ses fichiers (`xpui.spa`, etc.) ;
- `Bin/` : `PortableHook.dll`, `yt-dlp.exe`, `ffmpeg.exe` ;
- `Data/` : profil, cache, session et réglages locaux (`portable.ini`, `LocalMusic/`) ;
- les exécutables compilés (`Spotify Portable.exe`, sauvegardes `Outils/Backups/`).

Pour reconstruire une version portable complète, il faut disposer de l'application Spotify, compiler
`Outils/Source/Launcher.cs` (avec `MediaServer.cs`, `AssemblyInfo.cs`, cible .NET Framework 4) puis lancer
`Outils/AppliquerPersonnalisation.py` pour intégrer `Personnalisation/` dans `App/Apps/xpui.spa`.

Les tests unitaires (`node Outils/Tests/test-core.js`) fonctionnent tels quels avec le dépôt.
