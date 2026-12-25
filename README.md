# Spotify Portable — Studio v1.5.1 (Windows) · Android 1.1.0 · iOS 1.1.0 (bêta) · Linux/macOS 1.0-bêta

Interface personnalisée pour Spotify sur Windows : verre dépoli permanent, fonds d'écran photo et animés,
panneau « Personnaliser » en 6 onglets, thèmes automatiques (heure, profils d'artiste), diaporama de fond,
minuteur de sommeil avec fondu, mode Zen, préréglages, sauvegarde complète, bibliothèque musicale locale
(« Ma musique ») avec **barre « Ma musique » plate à la place de la barre Spotify**, recherche YouTube
avec choix, file d'attente, import par dossier, playlists M3U, **anti-pause Discord**, **bannière
« Mettre à jour »** quand une nouvelle version est publiée sur GitHub, **auto-réparation de `xpui.spa`**
et **anti-publicités intégré** (coupures audio neutralisées à la source, bannières et boutons Premium
masqués en permanence, filet de sécurité).

> Tout reste sur l'ordinateur : aucun réglage, historique ou fichier n'est envoyé ailleurs.
> Les seuls accès Internet sont les téléchargements YouTube / recherches demandés dans « Ma musique »
> et la vérification de la dernière version publiée sur GitHub (mises à jour).

## Plateformes

| Plateforme | Version | Fichier (assets de la release) | Tutoriel |
| --- | --- | --- | --- |
| **Windows** | Studio **1.5.1** | paquet complet v1.5.0 (`Spotify-Portable-Studio-v1.5-complet.zip` / `.exe`) + lanceur **1.5.1** (`Spotify-Portable.exe`) | [LISEZMOI.txt](LISEZMOI.txt) |
| **Android** | **1.1.0** | `SpotifyPortable-Android-1.1.0.apk` (~3,3 Mo, Android 7.0+) | [TUTORIEL-ANDROID.md](TUTORIEL-ANDROID.md) |
| **iPhone** | **1.1.0 bêta** | `SpotifyPortable-iOS-1.1.0-unsigned.ipa` (non signé, iOS 15+, à signer avec son identifiant Apple) | [TUTORIEL-IPHONE.md](TUTORIEL-IPHONE.md) |
| **Linux / macOS** | **1.0-beta.1** | `Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip` (~3 Mo, Python 3 uniquement) | [TUTORIEL-LINUX-MACOS.md](TUTORIEL-LINUX-MACOS.md) |

Les quatre interfaces partagent la même base web (`Android/app/src/main/assets/www`) : 18 fonds du Studio,
verre dépoli, accent, onglets **En cours** / **Ma musique** / **Ambiance**, paroles synchronisées
(LRCLIB, QQ Music, NetEase, Lyrics.ovh, Songsear).

- **Android 1.1.0** : compagnon de Spotify (lit le morceau en cours via l'accès aux notifications et le
  pilote par MediaSession) + lecteur local en arrière-plan (écran verrouillé, écouteurs), pochettes,
  paroles, enchaînement automatique, correctifs d'accessibilité et de paroles (voir CHANGELOG).
  Application signée (clé de débogage), hors Play Store : installation manuelle (sideloading).
- **iOS 1.1.0 (bêta)** : application native SwiftUI/WKWebView + AVAudioPlayer (lecture en arrière-plan,
  écran verrouillé), import depuis l'application Fichiers, tags et pochettes, paroles LRCLIB/Lyrics.ovh/
  Songsear. **Non signée** : l'IPA est compilé par GitHub Actions (`.github/workflows/ios.yml`) et
  s'installe avec Sideloadly ou AltStore muni de votre identifiant Apple. iOS interdit la lecture des
  notifications d'une autre application : le morceau en cours dans Spotify n'est pas détecté.
- **Linux / macOS 1.0-beta.1** : serveur local Python (127.0.0.1) qui sert l'interface dans le navigateur,
  scanne un dossier de musique (ffprobe/mutagen optionnels), lit les fichiers en HTML5 et pilote Spotify
  via `playerctl` (Linux, MPRIS) ou AppleScript (macOS). Bêta non testée sur un poste réel : les tests
  automatisés couvrent le serveur, les paroles et l'interface.
- **Windows 1.5.1** : chaîne de paroles avec secours automatiques (QQ Music, NetEase, Lyrics.ovh,
  Songsear), en plus du Studio 1.5 (paroles, barre « Ma musique » plate, anti-pause Discord, bannière
  « Mettre à jour », auto-réparation de `xpui.spa`, anti-pub).

## Téléchargement

Les binaires complets sont publiés dans les **assets de la release GitHub** (le dépôt Git reste léger et ne versionne pas `App/`, `Bin/`, `Data/` ni les exécutables) :

- **Windows — paquet portable complet (v1.5.0) — ZIP** : `Spotify-Portable-Studio-v1.5-complet.zip`
  <https://github.com/Code80123/spotify-portable/releases/download/v1.5.0/Spotify-Portable-Studio-v1.5-complet.zip>
- **Windows — paquet portable complet (v1.5.0) — EXE auto-extractible** : `Spotify-Portable-Studio-v1.5-complet.exe`
  <https://github.com/Code80123/spotify-portable/releases/download/v1.5.0/Spotify-Portable-Studio-v1.5-complet.exe>
- **Windows — lanceur seul v1.5.1** : `Spotify-Portable.exe` (à placer dans un dossier portable contenant
  déjà `App/` et `Bin/`, par exemple le paquet complet v1.5.0 ; remplace `Spotify Portable.exe`)
  <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable.exe>
- **Android 1.1.0** : `SpotifyPortable-Android-1.1.0.apk`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/SpotifyPortable-Android-1.1.0.apk>
- **iPhone 1.1.0 (bêta, non signé)** : `SpotifyPortable-iOS-1.1.0-unsigned.ipa`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/SpotifyPortable-iOS-1.1.0-unsigned.ipa>
  (joint à la release par GitHub Actions ; sinon artifact `SpotifyPortable-iOS-unsigned` de l'onglet Actions)
- **Linux / macOS 1.0-bêta** : `Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip>
- **Empreintes SHA-256** : `SHA256SUMS.txt`
  <https://github.com/Code80123/spotify-portable/releases/latest/download/SHA256SUMS.txt>

> Le paquet complet v1.5.0 fournit `App/` (Spotify complet) et `Bin/` (yt-dlp, ffmpeg). Pour passer en
> 1.5.1, remplacez `Spotify Portable.exe` par le lanceur 1.5.1 ci-dessus (même dossier de données `Data/`).

Le paquet complet contient **l'intégralité des fichiers Spotify (`App/`, 109 fichiers) et ses dépendances
(`Bin/`)** : il fonctionne de façon autonome, **sans installer le Spotify « basique »** sur le PC.
`App/` reprend tous les fichiers programme d'une installation complète — exécutables (`Spotify.exe`,
`SpotifyLauncher.exe`, `spotify_cli.exe`, `save-to-spotify.exe`), DLL (`Spotify.dll`, `libcef.dll`, etc.),
ressources `.pak`, les 76 langues, `Apps/login.spa`, `Apps/xpui.spa` (patch anti-pub SpotX + personnalisation
intégrée), `Apps/xpui.portable.spa` (référence saine restaurée automatiquement si Spotify remplace
`xpui.spa`), `Apps/xpui.bak` (original non patché) et les sauvegardes d'origine `.bak` — **sans aucune donnée
de session** (`Users/`, `prefs`, journaux). Les deux SPA sont livrés avec une configuration assainie
(`mediaPort: 0`, jeton vide). Décompresse le ZIP (ou lance l'EXE auto-extractible), puis double-clique sur
`Spotify Portable.exe`. Le dossier `Data/` du paquet ne contient que `portable.ini`.

## Nouveautés de la version 1.5.1 (Windows)

- **Paroles — secours automatiques gratuits** : quand LRCLIB ne trouve rien, le serveur local interroge en
  parallèle des sources libres sans clé (**QQ Music**, **NetEase**, **Lyrics.ovh**, **Songsear**) avec
  correspondance stricte titre + artiste + durée ; la source utilisée est mémorisée dans le cache et
  affichée dans le panneau (badge LRCLIB / QQ Music / NetEase / Lyrics.ovh / Songsear / cache).
- **Lanceur et serveur local 1.5.1** (`AssemblyInfo.cs`, `ServerVersion`), libellés « Rechercher les
  paroles en ligne (LRCLIB + secours auto) », anciennes entrées de cache « introuvable » relancées.
- Détail complet dans `Outils/CHANGELOG.md` (section 1.5.1).

## Nouveautés de la version 1.5

- **Paroles** : un panneau latéral « Paroles » affiche les paroles du morceau en cours (Spotify ou
  lecteur local « Ma musique »). Trois boutons l'ouvrent : le bouton flottant **« Paroles »** à côté de
  « Personnaliser », le bouton **Paroles** de la barre « Ma musique » et « Afficher les paroles » dans
  l'onglet Outils (aucun nouveau raccourci clavier). Sources dans l'ordre : **fichier importé**
  (`.lrc` / `.txt` pour un morceau local, déposé depuis le panneau et enregistré dans
  `Data/LocalMusic/lyrics/<id>.lrc`), **tags du fichier** (ID3 `USLT`, MP4 `©lyr`, FLAC `LYRICS`),
  puis **LRCLIB** ; si LRCLIB ne trouve rien, une **recherche automatique de secours** interroge en
  parallèle des sources libres sans clé (**QQ Music**, **NetEase**, **Lyrics.ovh**, **Songsear**) avec
  contrôle strict du titre, de l'artiste et de la durée (aucune mauvaise correspondance retenue) ; la
  source utilisée est affichée dans le panneau (cache local `Data/Lyrics/cache.json`, 30 jours si
  trouvé, 24 h si introuvable, 500 entrées max, source mémorisée ; route locale `GET /lyrics` protégée
  par jeton). Les paroles synchronisées
  (LRC) surlignent la ligne active au fil de la lecture (lecteur local ou position Spotify) et un
  clic sur une ligne déplace le lecteur local ; l'option « Rechercher les paroles en ligne (LRCLIB + secours auto) »
  de l'onglet Outils (activée par défaut) coupe tout appel réseau quand elle est décochée. Le bouton
  « Paroles » natif de Spotify reste disponible.
- **Barre « Ma musique » repensée** : quand le lecteur local joue, sa barre **remplace celle de Spotify**
  en bas de la fenêtre (même emplacement, même arrondi, toujours alignée sur la barre Spotify y compris
  sur la page Recherche). Elle est **plate** : fond uni translucide, aucun dégradé ni lueur, bouton
  lecture plein accent ; pochette, titre, artiste et mention « Ma musique » à gauche, contrôles au centre
  (aléatoire, précédent, lecture/pause, suivant, répétition), volume et fermeture à droite, progression
  cliquable. La barre Spotify native est aplatie elle aussi.
- **Anti-pause Discord** : en appel vocal, Discord met Spotify en pause après ~30 s de micro transmis.
  Le client détecte une pause non volontaire (aucun clic/touche récent, lecture de plus de 5 s, pas en
  fin de morceau, lecteur local inactif) et **relance Spotify automatiquement** après 0,65 s si Discord
  utilise le micro (état lu dans le registre Windows du microphone, route locale `GET /discord-voice`
  protégée par jeton). Bloc « Appels Discord » dans l'onglet Outils : option activée par défaut, compteur
  de reprises ; une pause volontaire reste respectée.
- **Bannière « Mettre à jour »** : la dernière release GitHub est vérifiée silencieusement au démarrage
  puis toutes les 10 min (re-vérification réelle toutes les 6 h). Dès qu'une version plus récente existe,
  une bannière **« Nouvelle version disponible : vX »** s'affiche en haut de tous les onglets avec le
  bouton **« Mettre à jour »** (ouvre la release GitHub) ; la section À propos garde « Vérifier les mises
  à jour » et « Télécharger ».
- **Auto-réparation de `xpui.spa`** : le lanceur contrôle l'intégrité de `App/Apps/xpui.spa` (balises
  portable, config, 18 fonds, patch anti-pub SpotX). Si une mise à jour Spotify l'a remplacé, il restaure
  `App/Apps/xpui.portable.spa` (référence livrée dans le paquet), garde l'ancien fichier en
  `xpui.replaced.bak`, l'inscrit dans `Data/logs/launcher.log` et affiche une bannière d'alerte.
- **Annulation sûre** : annuler un téléchargement (avant ou pendant) retire la tâche côté serveur et
  supprime les fichiers temporaires ; aucun morceau fantôme n'apparaît dans la bibliothèque.
- **Outils — Entretien et mises à jour** : taille du cache, « Vider le cache » (avec confirmation, sans
  toucher aux réglages, à la session ni à la musique), « Ouvrir le dossier », « Mettre à jour yt-dlp »
  en un clic (GitHub, ancienne version conservée en `Bin/yt-dlp.previous.exe`), vérificateur de version.
- **Sauvegarde automatique** (onglet Préréglages) : fréquence Chaque semaine / Chaque jour / Chaque mois /
  Désactivée, bouton « Sauvegarder maintenant », copies JSON dans `Data/Backups` avec rotation des
  12 dernières sauvegardes automatiques (les manuelles sont conservées).
- **Ma musique** : **recherche YouTube avec choix** (jusqu'à 5 résultats : titre, durée, vignette),
  **file d'attente** de plusieurs téléchargements avec annulation individuelle, **import par dossier**
  (tags MP3 / M4A / FLAC + pochettes, fichiers non audio ignorés), **playlists M3U** (import / export).
- **Accueil épuré plus fin** : 7 catégories séparées (publicités, clips vidéo, concerts, merch, podcasts,
  onboarding, liens légaux) avec migration douce des anciens réglages.
- **Lanceur et serveur local** passés en version 1.5 (`App/` : 109 fichiers avec `xpui.portable.spa`,
  aucun nouveau raccourci clavier).
- **Réglages retravaillés** : le panneau « Personnaliser » et la fenêtre de réglages du lanceur gardent
  le verre dépoli mais en version sobre : sections en listes sans cartes imbriquées, un seul accent,
  onglets soulignés, champs et boutons plats, liste déroulante sombre dans le lanceur.

## Nouveautés de la version 1.4

- **Tous les fichiers Spotify dans le paquet** : `App/` embarque les 108 fichiers programme d'une
  installation Spotify complète (voir ci-dessus), identiques à une installation officielle, sans donnée
  utilisateur. Le paquet fonctionne sans aucune installation de Spotify sur le PC.
- **Publicités audio entre les morceaux** : elles sont déjà neutralisées à la source par le **patch SpotX
  intégré à `xpui.js`** dans `App/Apps/xpui.spa` (`adsEnabled:!0` supprimé, `productState` forcé en premium
  avec `ads:'0'`, endpoints publicitaires redirigés vers `/localhost/`, parrainages vidés). Le lanceur
  contrôle ce patch à chaque démarrage et l'inscrit dans `Data/logs/launcher.log`
  (« Anti-pub : patch SpotX actif dans xpui.js »).
- **Filet de sécurité anti-pub portable** (`portable.js`) : toutes les 500 ms, il surveille la barre
  « En cours de lecture » (`data-testadtype="ad-type-ad"`, minuteur de publicité, lien `ad-link`). Si une
  publicité démarre malgré tout, il clique sur « morceau suivant », puis coupe le son si elle dure plus de
  1,4 s ; le son est rétabli automatiquement dès la fin de la pub.
- **Masquage permanent des pubs visuelles** : bannières, cartes sponsorisées, leaderboards, boutons Premium
  et overlays publicitaires sont masqués par CSS (`portable.css` + marquage `data-sp-ad-hidden`), **même
  quand « Accueil épuré » est désactivé**.
- **Bloc « Publicités » dans l'onglet Effets** : pastille « Bloquées » / « Pub interceptée », état du patch
  SpotX, détail des protections et compteur « N pub(s) interceptée(s) » depuis le lancement.
- **Lanceur et serveur local** passés en version 1.4 (`LogAdBlockStatus`, journal du patch anti-pub,
  aucun changement de dossier de données).

## Nouveautés de la version 1.3

- **Diaporama de fond** : changement automatique parmi les 18 photos (toutes les 1, 5, 15, 30 ou 60 min,
  au hasard ou dans l'ordre), bouton « Fond suivant » ; l'image personnelle et les fonds animés restent
  des choix manuels.
- **Minuteur de sommeil enrichi** : durées 15/30/45/60/90/120 min et **fondu progressif de 20 s** sur le
  lecteur local avant la mise en pause (Spotify est mis en pause à l'échéance).
- **Sauvegarde complète** (onglet Préréglages) : un seul fichier JSON à télécharger / restaurer avec les
  réglages, préréglages, playlists locales, volume du lecteur et image de fond personnelle.
- **Ma musique** : tri de la bibliothèque (ajout récent/ancien, titre, artiste, durée), statistiques
  (nombre de titres, durée totale, taille), boutons « Tout lire » et « Aléatoire », **glisser-déposer**
  des fichiers audio/vidéo directement dans l'onglet.
- **Lecteur local** : raccourcis `Ctrl+Alt+Espace` (lecture/pause) et `Ctrl+Alt+←/→` (précédent/suivant).
- **Économie d'énergie** : les animations du fond et de l'aperçu sont mises en pause quand la fenêtre
  Spotify est masquée.
- Lanceur et serveur local passés en version 1.3 (aucun changement de dossier de données).

## Aperçu des fonctions

- **Panneau « Personnaliser »** en 6 onglets (Apparence, Fonds, Effets, Outils, Préréglages, Ma musique),
  scène 3D d'aperçu, navigation clavier ARIA, bouton flottant en pastille.
- **Apparence** : 8 thèmes (Soir, Nuit, Aurore, Océan, Forêt, Ambre, Mono, Noir), 8 accents + couleur
  personnalisée, pseudo, opacité des panneaux (25–100 %), thème selon l'heure (Océan 7 h–19 h, Nuit sinon).
- **Fonds** : 18 photos + 6 fonds animés CSS (Aura, Vagues, Voiles, Pluie d'étoiles, Rétro 3D, Orbes)
  + « Aucun » + image personnelle, voile sombre, flou du fond, **diaporama automatique** (intervalle et
  ordre aléatoire ou séquentiel) avec bouton « Fond suivant ».
- **Effets** : verre dépoli renforcé, lueur d'accent, relief 3D au pointeur, **thème automatique des
  profils d'artiste** (Werenoi : jaune/or et trident doré ; palette déterministe pour les autres artistes),
  mode Zen (`Ctrl+Alt+Z`), accueil épuré granulaire, masquage des Canvas, mode compact, animations réduites,
  **bloc « Publicités »** (anti-pub permanent : coupures audio, bannières, boutons Premium, compteur).
- **Outils** : minuteur de sommeil (15/30/45/60/90/120 min) avec **fondu de 20 s** sur le lecteur local et
  pastille flottante, **Appels Discord** (anti-pause : relance Spotify si Discord le met en pause pendant un
  vocal, compteur de reprises), **Paroles** (bouton « Afficher les paroles », option « Rechercher les
  paroles en ligne (LRCLIB + secours auto) », panneau latéral : fichier `.lrc`/`.txt`, tags du fichier,
  LRCLIB puis sources libres de secours, ligne active synchronisée, seek au clic pour le lecteur local),
  raccourcis Wrapped / Top Titres de l'année,
  **Entretien** (taille du cache,
  « Vider le cache », « Ouvrir le dossier »), rappel des raccourcis (dont `Ctrl+Alt+Espace` et
  `Ctrl+Alt+←/→` pour le lecteur local), mémoire & compte, **À propos** (versions, Nouveautés, vérification
  des mises à jour GitHub et téléchargement).
- **Préréglages** : jusqu'à 40 looks complets, export/import JSON, **sauvegarde complète** (réglages,
  préréglages, playlists, lecteur et image personnelle) en un fichier JSON, **sauvegarde automatique**
  planifiée dans `Data/Backups` (rotation des 12 dernières copies auto, bouton « Sauvegarder maintenant »).
- **Ma musique** : **barre « Ma musique » plate qui remplace la barre Spotify** pendant la lecture locale,
  import de fichiers locaux ou **d'un dossier entier** (bouton ou **glisser-déposer** ; tags MP3/M4A/FLAC
  et pochettes lus automatiquement), **recherche YouTube avec choix parmi 5 résultats**, téléchargements
  YouTube (yt-dlp) en M4A / MP3 / MP4 avec **file d'attente et annulation individuelle**, édition des
  titres/auteurs/pochettes, **tri et statistiques** de la bibliothèque, « Tout lire » / « Aléatoire »,
  playlists locales avec **import / export M3U**, lecteur intégré, **paroles** (fichier local importé,
  tags du morceau, LRCLIB puis secours automatiques en ligne ou hors ligne, ligne active synchronisée).
- **Lanceur C# (v1.5.1)** : démarre Spotify avec un profil portable (`Data\`), applique la personnalisation,
  **auto-répare `xpui.spa`** depuis `xpui.portable.spa` si Spotify l'a remplacé, vérifie le patch anti-pub,
  gère la mémoire et lance le serveur local « Ma musique » (`127.0.0.1`, routes `/discord-voice`,
  `/lyrics` et `/lyrics/{id}`, cache, sauvegardes, mises à jour).
- **Mises à jour** : bannière **« Mettre à jour »** en haut de tous les onglets dès qu'une release GitHub
  plus récente est publiée (vérification silencieuse au lancement puis toutes les 10 min).
- **Tests** : 326 tests unitaires Windows (`node Outils/Tests/test-core.js`, lancés aussi par GitHub Actions
  dans `.github/workflows/ci.yml`), 71 tests d'interface Android (`python Android/tests/ui/test_ui.py`),
  30 tests Java Android (`LyricsClientTest`), 43 tests d'interface du pont iOS
  (`python iOS/tests/test_ui_ios.py`), 22 + 38 tests Linux/macOS (`Linux/tests/test_lyrics.py`,
  `Linux/tests/test_ui_web.py`), et 589 tests live Windows (218 de non-régression v1.2 + 80 pour la v1.3 +
  66 pour l'anti-pub v1.4 + 225 pour la v1.5, scripts dans `Outils/Tests/live/`).

## Contenu du dépôt

| Chemin | Rôle |
| --- | --- |
| `Personnalisation/portable.css` | Feuille de style de l'interface (verre, panneaux, fonds animés, thème artiste, anti-pub) |
| `Personnalisation/portable.js` | Logique de l'interface (thèmes, panneau, préréglages, minuteur, Ma musique, paroles, anti-pub) |
| `Personnalisation/Fonds/` | Les 18 photos de fonds d'écran |
| `Outils/Source/` | Sources C# du lanceur (`Launcher.cs`: lanceur, `MediaServer.cs`: serveur local), hook et icône |
| `Outils/AppliquerPersonnalisation.py` | Réinjecte `Personnalisation/` dans `App/Apps/xpui.spa` et met à jour `xpui.portable.spa` |
| `Outils/Tests/test-core.js` | Tests unitaires des fonctions pures (`node Outils/Tests/test-core.js`) |
| `Outils/Tests/live/` | Tests live v1.2 à v1.5 pilotant l'interface réelle dans Spotify (`--dev`) |
| `.github/workflows/ci.yml` | Intégration continue : tests unitaires Windows + compilation du lanceur C# |
| `.github/workflows/android.yml` | Intégration continue : compilation de l'APK Android (artifact) |
| `.github/workflows/ios.yml` | Intégration continue : compilation de l'IPA iOS non signé sur macOS (artifact + asset de release) |
| `Android/` | Application Android 1.1.0 : sources Java (`MainActivity`, `LocalPlayer`, `NowPlayingService`, `Library`, `LyricsClient`), interface web partagée (`app/src/main/assets/www`), tests Java et Playwright (`tests/`) |
| `iOS/` | Application iOS 1.1.0 bêta : sources Swift (`App`, `Player`, `Library`, `Lyrics`), `bridge.js`, `project.yml` (XcodeGen), `sync-assets.sh`, tests d'interface (`tests/`) |
| `Linux/` | Studio Linux/macOS 1.0-bêta : serveur Python (`spotify_portable_studio.py`), paroles (`lyrics.py`), pont web (`bridge-web.js`), lanceurs, constructeur de paquet, tests |
| `macOS/` | Lanceur macOS du dépôt (`lancer-macos.command`) |
| `TUTORIEL-ANDROID.md` | Tutoriel d'installation Android (sideloading, accès notifications, import, dépannage) |
| `TUTORIEL-IPHONE.md` | Tutoriel d'installation iPhone (IPA non signé, Sideloadly / AltStore, mode développeur, limites) |
| `TUTORIEL-LINUX-MACOS.md` | Tutoriel du studio Linux / macOS bêta (Python, playerctl, AppleScript) |
| `Outils/CHANGELOG.md` | Historique détaillé des versions |
| `LISEZMOI.txt` | Mode d'emploi complet de la version portable Windows |

## Ce qui n'est pas dans le dépôt Git

Pour garder le dépôt léger, le dépôt Git ne contient pas :

- `App/` : l'application Spotify complète (109 fichiers : `Spotify.exe`, DLL, ressources, 76 langues, `Apps/xpui.spa` patché anti-pub + personnalisation, `Apps/xpui.portable.spa`, `Apps/xpui.bak`, sauvegardes `.bak`, etc.) ;
- `Bin/` : `PortableHook.dll`, `yt-dlp.exe`, `ffmpeg.exe` ;
- `Data/` : profil, cache, session et réglages locaux (`portable.ini`, `LocalMusic/`) ;
- les exécutables compilés (`Spotify Portable.exe`, sauvegardes `Outils/Backups/`).

Ces fichiers sont fournis dans les **assets de la release** (ZIP complet + EXE auto-extractible).
Le paquet complet est autonome : il embarque le client Spotify et ne nécessite **aucune installation
de Spotify** sur le PC. Pour reconstruire soi-même une version portable complète, il faut disposer de
l'application Spotify, compiler `Outils/Source/Launcher.cs` (avec `MediaServer.cs`, `AssemblyInfo.cs`,
cible .NET Framework 4) puis lancer `Outils/AppliquerPersonnalisation.py` pour intégrer
`Personnalisation/` dans `App/Apps/xpui.spa`.
