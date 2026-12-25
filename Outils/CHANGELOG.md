# Journal des modifications - Spotify Portable

## Version 1.1.0 Android · 1.1.0 iOS (bêta) · 1.0-beta.1 Linux/macOS — 25 décembre 2026

### Android 1.1.0 (APK `SpotifyPortable-Android-1.1.0.apk`)
- **Lecteur local** : demande de focus audio (API 26+ et API héritée), pause à la déconnexion du casque
  (`ACTION_AUDIO_BECOMING_NOISY`), `WAKE_LOCK` en lecture écran éteint, nettoyage sur fin de morceau /
  erreur, fondu et restauration du volume, indicateur `ended` fiable.
- **Service « En cours »** : réinitialisation durée/position/pochette au changement de morceau, métadonnées
  appliquées après création de la session, vérification d'accès aux notifications fiabilisée, commandes
  média par `MediaController` (MediaSession) avec repli sur les touches média, gestion de Spotify Lite.
- **Ma musique** : import avec bilan (`ajoutés`, `doublons`, `illisibles`), conservation des morceaux aux
  tags illisibles (titre = nom du fichier), import thread-safe, permissions persistantes ; toast de bilan.
  Pochettes chargées séquentiellement (une à la fois) ; enchaînement automatique des morceaux locaux, sans
  relance en boucle sur le dernier ; pause des mises à jour quand l'application est en arrière-plan.
- **Paroles** : correction d'un bug Unicode de normalisation (les caractères japonais/chinois/coréens
  étaient décomposés et pouvaient mal correspondre) ; le cache négatif n'est plus écrit hors ligne ;
  secours QQ Music, NetEase, Lyrics.ovh, Songsear (comme Windows 1.5.1).
- **Navigation** : bouton retour Android → revient à l'onglet « En cours » avant de quitter ;
  `touch-action: manipulation`, `openSpotify` essaie `com.spotify.music` puis `com.spotify.lite`,
  erreurs de pochette gérées, `null` vérifiés.
- **Manifeste / build** : permissions `WAKE_LOCK` + `<queries>` Spotify ; `versionCode 2`,
  `versionName 1.1.0`, compilation Java en UTF-8 ; `minSdk 24` (Android 7.0), cible API 34.
- **Tests** : 30/30 tests Java `LyricsClientTest` (dont LRCLIB en direct), 71/71 tests d'interface
  Playwright (`Android/tests/ui/test_ui.py`). APK signé vérifié (`apksigner` v2, `zipalign`),
  CI `.github/workflows/android.yml` (compilation de l'APK à chaque push).

### iOS 1.1.0 (bêta, IPA non signé `SpotifyPortable-iOS-1.1.0-unsigned.ipa`)
- Application **SwiftUI + WKWebView** : interface web commune (Android) + pont `iOS/bridge.js` vers
  `window.SPAndroid` ; Lecture **AVAudioPlayer** en arrière-plan (session `playback`), écran verrouillé
  (Now Playing, lecture/pause, déplacement), enchaînement automatique.
- **Bibliothèque** : import via le sélecteur de documents iOS (copie dans `Documents/Music`), lecture des
  tags et pochettes (AVFoundation), pochettes redimensionnées, suppression, persistance `library.json`.
- **Paroles** : LRCLIB, Lyrics.ovh, Songsear, cache local (`Documents/lyrics-cache.json`).
- **Limites iOS** : pas d'accès aux notifications de Spotify (le morceau Spotify n'est pas détecté) ;
  IPA non signé à signer avec son identifiant Apple (Sideloadly/AltStore/Xcode) ; OGG/Opus non décodés.
- **Compilation** : `.github/workflows/ios.yml` sur runner `macos-15` (XcodeGen + `xcodebuild`, sans
  signature) → artifact et asset de release. Tutoriels : `TUTORIEL-IPHONE.md`.
- **Tests** : 43/43 tests de l'interface et du pont iOS dans Chromium (`iOS/tests/test_ui_ios.py`).

### Linux / macOS 1.0-beta.1 (`Spotify-Portable-Studio-1.0-beta-Linux-macOS.zip`)
- Serveur local Python 3 (stdlib uniquement, `127.0.0.1`) : interface web commune + `bridge-web.js`,
  flux audio avec requêtes `Range`, pochettes, paroles (mêmes sources que Windows), cache.
- Bibliothèque scannée dans `~/.local/share/SpotifyPortableStudio/Music` (Linux) ou
  `~/Library/Application Support/SpotifyPortableStudio/Music` (macOS), ou `--music` ; tags/pochettes via
  `ffprobe`/`ffmpeg` ou `mutagen` (optionnels), titres dérivés des noms de fichiers sinon.
- Spotify : morceau en cours et commandes via `playerctl` (MPRIS, Linux) ou AppleScript (macOS) ;
  pochette, lecture/pause, suivant/précédent, position ; ouverture de Spotify sinon.
- Lanceurs `Linux/lancer-linux.sh`, `macOS/lancer-macos.command`, `Linux/installer-linux.sh` (raccourci
  menu), `Linux/construire_paquet_beta.py` (ZIP avec permissions exécutables).
- **Tests** : 22/22 tests de paroles (`Linux/tests/test_lyrics.py`), 38/38 tests serveur + interface
  (`Linux/tests/test_ui_web.py`). Tutoriel : `TUTORIEL-LINUX-MACOS.md`.

### Windows et CI
- Lanceur C# 1.5.1 recompilé sans avertissement (`Spotify-Portable.exe`, version fichier 1.5.1.0) ;
  326/326 tests unitaires (`test-core.js`). Les tests live Windows n'ont pas été relancés (Spotify
  n'était pas lancé en mode `--dev`).
- CI : `.github/workflows/ios.yml` (macOS 15, IPA non signé + upload à la release), `.github/workflows/android.yml`
  (corrigé : SDK Android préinstallé du runner, `setup-android@v3` n'étant plus fonctionnel), `.gitattributes`
  (fins de ligne LF pour les scripts et sources).
- Tutoriels : `TUTORIEL-ANDROID.md`, `TUTORIEL-IPHONE.md`, `TUTORIEL-LINUX-MACOS.md`.

## Version 1.5.1 - 22 décembre 2026 (Studio)

### Paroles : secours automatiques gratuits quand LRCLIB ne trouve rien
- **Chaîne de recherche automatique** : fichier importé -> tags du fichier -> LRCLIB -> si introuvable,
  sources libres sans clé interrogées en parallèle : **QQ Music** (LRC synchronisé), **NetEase** (LRC
  synchronisé), **Lyrics.ovh** (texte simple), **Songsear** (texte simple). La première source qui
  répond avec une correspondance valide gagne (QQ Music > NetEase > Lyrics.ovh > Songsear).
- **Correspondance intelligente** : titre normalisé (mentions entre parenthèses et suffixe « - … »
  ignorés), artiste principal ou tous ses mots présents, durée à ±2,5 s privilégiée ; un candidat sans
  correspondance titre + artiste est rejeté (pas de paroles d'un autre artiste). Le matching LRCLIB
  applique les mêmes règles. Délai borné : les sources de secours tournent en parallèle (~5 s max si
  tout échoue).
- **Cache** : `Data\Lyrics\cache.json` mémorise désormais la source (`lrclib`, `qqmusic`, `netease`,
  `lyricsovh`, `songsear`, `auto`) ; les anciennes entrées sans source restent lues comme LRCLIB.
  Réponse `GET /lyrics` : `source` renvoie la source réelle ; `reason: "notfound"` après échec de toute
  la chaîne, `reason: "offline"` seulement si aucune source n'est joignable.
- **Interface** : libellé « Rechercher les paroles en ligne (LRCLIB + secours auto) », badge de source
  dans le panneau (LRCLIB, QQ Music, NetEase, Lyrics.ovh, Songsear, avec « · cache »), messages
  « introuvables » et « hors ligne » adaptés, délai client porté à 25 s, nouveautés À propos mises à jour.
- **Versions** : lanceur 1.5.1, serveur local 1.5.1 (`AssemblyInfo.cs`, `ServerVersion`), interface 1.5.
- **Tests** : `test-core.js` 326/326 (dont 9 tests de libellés de source) ; `test-live-v15.py` complété
  (libellé de l'option, secours « 99 » de TizzyT trouvé et mis en cache, introuvable après chaîne).

## Version 1.5.0 - 22 décembre 2026 (Studio)

### Paroles, barre « Ma musique » plate, anti-pause Discord et mises à jour GitHub
- **Paroles** : panneau latéral `#sp-lyrics` (verre, à droite) ouvert par le bouton flottant « Paroles »
  (à gauche de « Personnaliser »), le bouton « Paroles » de la barre « Ma musique » ou « Afficher les
  paroles » dans l'onglet Outils. Aucun nouveau raccourci clavier ; le bouton « Paroles » natif de
  Spotify reste disponible.
  - Sources dans l'ordre : **fichier importé** (`Data\LocalMusic\lyrics\<id>.lrc`, import `.lrc`/`.txt`
    depuis le panneau pour un morceau local), **tags du fichier** (ID3 `USLT`/`ULT`, MP4 `©lyr`,
    FLAC `LYRICS`/`UNSYNCEDLYRICS`), puis **LRCLIB** (cache `Data\Lyrics\cache.json` : 30 jours si
    trouvé, 24 h si introuvable, 500 entrées maximum).
  - Serveur local : `GET /lyrics` (`?track=ID` pour la bibliothèque locale, ou
    `title=&artist=&duration=&online=0|1&refresh=1` pour Spotify) et `POST /lyrics/{id}` (`{text}`,
    200 Ko max), protégés par le jeton ; réponse `{ok, found, source: fichier|tags|lrclib, cached,
    reason, instrumental, title, artist, album, duration, syncedLyrics, plainLyrics}` ;
    `online=0` -> `reason: "offline_disabled"` ; supprimer un morceau efface ses paroles locales.
  - Client : analyse LRC (`parseLrc`, `lyricsLineAt`, `cleanLyricsText`), ligne active surlignée
    toutes les 500 ms (position du lecteur local ou de Spotify), défilement automatique, clic sur une
    ligne synchronisée = déplacement de la lecture (lecteur local), option « Rechercher les paroles en
    ligne (LRCLIB) » dans Outils activée par défaut (`sp_portable_lyrics_online_v1`).
- **Barre « Ma musique » repensée** : pendant la lecture locale, elle remplace la barre Spotify à
  l'identique (même position, même arrondi, y compris sur la page Recherche) ; fond uni translucide,
  aucun dégradé ni lueur, bouton lecture plein accent, contrôles au centre (aléatoire, précédent,
  lecture/pause, suivant, répétition), volume et fermeture à droite, bouton Paroles.
- **Anti-pause Discord** : bloc « Appels Discord » dans Outils ; détection d'une pause non volontaire
  (aucun clic/touche récent, lecture > 5 s, pas en fin de morceau) pendant qu'un vocal Discord utilise le
  micro (registre Windows, route locale `GET /discord-voice`), reprise automatique après 0,65 s,
  compteur de reprises ; une pause volontaire reste respectée.
- **Bannière « Mettre à jour »** : vérification silencieuse de la dernière release GitHub au démarrage
  (~5 s) puis toutes les 10 min (réelle toutes les 6 h) ; bannière visible dans tous les onglets dès
  qu'une version plus récente existe, avec le bouton « Mettre à jour ».
- **Auto-réparation de `xpui.spa`** : nouvelle référence livrée `App\Apps\xpui.portable.spa` ; si une
  mise à jour Spotify remplace `xpui.spa`, le lanceur restaure la référence, garde l'ancien fichier en
  `xpui.replaced.bak`, journalise l'opération et affiche une bannière d'alerte.
- **Annulation sûre** : annuler un téléchargement (avant ou pendant) retire la tâche côté serveur et
  supprime les fichiers temporaires ; aucun morceau fantôme.
- **Ma musique** : recherche YouTube avec choix parmi 5 résultats (titre, durée, vignette), file
  d'attente de plusieurs téléchargements avec annulation individuelle, import par dossier (tags MP3 /
  M4A / FLAC + pochettes, fichiers non audio ignorés), playlists M3U (export / import).
- **Outils** : « Entretien » (taille du cache, « Vider le cache » avec confirmation, « Ouvrir le
  dossier »), « Mettre à jour yt-dlp » (GitHub, ancienne version dans `Bin\yt-dlp.previous.exe`),
  « À propos » (versions, Nouveautés, vérification des mises à jour).
- **Sauvegarde automatique** (Préréglages) : chaque semaine / jour / mois ou désactivée, bouton
  « Sauvegarder maintenant », rotation des 12 dernières copies automatiques dans `Data\Backups`.
- **Accueil épuré plus fin** : 7 catégories séparées (publicités, clips, concerts, merch, podcasts,
  onboarding, liens légaux), migration douce des anciens réglages.
- **Lanceur / serveur local** : version 1.5.0.0 (`AssemblyInfo.cs`), serveur 1.5 ; `App\` compte
  109 fichiers (dont `Apps\xpui.portable.spa`).
- **Réglages retravaillés** : le panneau « Personnaliser » (interface dans Spotify) et la fenêtre de
  réglages du lanceur gardent le verre dépoli mais en version sobre : sections en listes sans cartes
  imbriquées, un seul accent, onglets soulignés, champs et boutons plats, liste déroulante sombre
  dans le lanceur.
- **Documentation et tests** : README, LISEZMOI, CHANGELOG, `Outils\Tests\live\README.md`, fixtures
  audio (`fixtures\Album`, `fixtures\Lyrics`) ; 317 tests unitaires (`test-core.js`), 589 tests live
  (218 non-régression v1.2 + 80 v1.3 + 66 anti-pub v1.4 + 225 v1.5) ; CI GitHub Actions
  (`.github/workflows/ci.yml`).
- Vérifications : `test-core.js` 317/317, `test-live-v15.py` 225/225, `test-live-v14.py` 66/66,
  `test-live-v13.py` 80/80, `test-live-v12.py` 218/218 ; paquet ZIP extrait : auto-réparation,
  bannière, serveur 1.5 et paroles vérifiés ; archives SPA assainies (`mediaPort: 0`, jeton vide).

## Version 1.4.0 - 21 décembre 2026 (Studio)

### Paquet Spotify complet et anti-publicités renforcé
- **Tous les fichiers Spotify dans le paquet** : `App/` contient l'intégralité des fichiers programme
  d'une installation Spotify (108 fichiers) : `Spotify.exe`, `SpotifyLauncher.exe`, `Spotify.dll`,
  `libcef.dll`, ressources `.pak`, les 76 langues, `Apps/login.spa`, `Apps/xpui.spa` (patch SpotX +
  personnalisation), `Apps/xpui.bak` (original non patché) et les sauvegardes d'origine (`Spotify.bak`,
  `Spotify.dll.bak`, `chrome_elf.dll.bak`). Aucune donnée de session, de cache ou de journal (`Users/`,
  `prefs`, `debug.log`) n'est embarquée.
- **Pubs audio entre les morceaux** : déjà neutralisées à la source par le patch SpotX présent dans
  `xpui.js` (vérifié : `adsEnabled:!0` supprimé, `productState` forcé en premium avec `ads:'0'`,
  endpoints publicitaires redirigés vers `/localhost/`, parrainages vidés). Le paquet v1.4 embarque ce
  `xpui.spa` patché dans `App/Apps/` ; le lanceur contrôle le patch à chaque démarrage et l'inscrit dans
  `Data\logs\launcher.log` (« Anti-pub : patch SpotX actif dans xpui.js »).
- **Filet de sécurité portable** (nouveau, `portable.js`) : toutes les 500 ms, `adGuardTick` surveille la
  barre « En cours de lecture » (`data-testadtype="ad-type-ad"`, minuteur de publicité, lien `ad-link`).
  Si une publicité démarre malgré tout : clic sur « morceau suivant », puis coupure du son
  (`volume-bar-toggle-mute-button`) si elle dure plus de 1,4 s ; le son est rétabli automatiquement à la
  fin. Compteurs exposés via `SP_Portable.getAdGuard()` / `SP_Portable.adGuardTick()`.
- **Masquage permanent des pubs visuelles** : règles CSS dédiées (`home-ads-container`, `ads-container`,
  `ad-banner`, `scroll-card-ad`, `leaderboard-ad-element`, `upgrade-button`, `premium-upsell`,
  `upgrade-cta`, `ad-standalone-mobile-overlay`) + marquage `data-sp-ad-hidden` par le filet ; actif même
  quand « Accueil épuré » est désactivé.
- **Bloc « Publicités » dans l'onglet Effets** : pastille « Bloquées » / « Pub interceptée », trois lignes
  (coupures audio / bannières et boutons Premium / filet de sécurité), état du patch SpotX et compteur
  « N pub(s) interceptée(s) » depuis le lancement.
- **Lanceur / serveur local** : version 1.4.0.0 (`AssemblyInfo.cs`, aide `--help`,
  `MediaServer.ServerVersion = "1.4"`), journalisation `LogAdBlockStatus` au démarrage. Aucun changement
  de format de données.
- **Documentation** : README, LISEZMOI et guide de démarrage mis à jour (contenu complet, anti-pub).
- Vérifications : tests unitaires 191/191, tests live 211/211 (non-régression v1.2) + 80/80 (v1.3) +
  66/66 (anti-pub v1.4), finitions 10/10, paquet ZIP extrait et testé.

## Version 1.3.0 - 20 décembre 2026 (Studio)

### Confort, fonds vivants et musique locale
- **Diaporama de fond** (onglet Fonds) : nouveau bloc « Diaporama » avec interrupteur, intervalle
  (1, 5, 15, 30 ou 60 min), ordre au hasard ou séquentiel, bouton « Fond suivant » et aide
  contextuelle. Le diaporama ne fait tourner que les 18 photos ; l'image personnelle et les fonds
  animés restent des choix manuels. Nouveaux réglages `wallRotate`, `wallEvery`, `wallShuffle`
  (état local, valeurs par défaut : désactivé, 5 min, au hasard), conservés entre les lancements.
- **Minuteur de sommeil enrichi** (onglet Outils) : durées 15/30/45/60/90/120 min et option
  « Fondu de fin » (`sleepFade`, activée par défaut) : le volume du lecteur local baisse
  progressivement pendant les 20 dernières secondes (`fadeVolume`), puis le lecteur local et
  Spotify sont mis en pause et le volume est restauré. Annuler ou reprogrammer le minuteur
  restaure immédiatement le volume.
- **Sauvegarde complète** (onglet Préréglages) : « Télécharger la sauvegarde » exporte en un seul
  fichier `spotify-portable-sauvegarde-AAAA-MM-JJ.json` les réglages, les préréglages, les
  playlists locales, le volume/l'aléatoire/la répétition du lecteur et l'image de fond
  personnelle ; « Restaurer un fichier… » valide et applique ce fichier (nouvelles fonctions
  `buildBackup`, `sanitizeBackup`, `applyBackup`). Un fichier invalide est refusé avec un message
  clair ; un préréglage « ancien format » sans playlist ni lecteur reste accepté (valeurs par
  défaut).
- **Ma musique** :
  - tri de la bibliothèque (`recent`, `oldest`, `title`, `artist`, `duration`) mémorisé dans
    `sp_portable_lib_sort_v1`, avec statistiques « N titres · durée · taille » ;
  - boutons « Tout lire » et « Aléatoire » sur la bibliothèque ou le résultat filtré ;
  - glisser-déposer de fichiers audio/vidéo directement dans l'onglet (habillage `sp-drag` +
    message « Dépose tes fichiers audio ou vidéo ici ») ;
  - la file de lecture suit l'ordre et le filtre affichés.
- **Lecteur local** : raccourcis globaux `Ctrl+Alt+Espace` (lecture/pause) et `Ctrl+Alt+←/→`
  (précédent/suivant), listés dans l'onglet Outils.
- **Économie d'énergie** : la classe `sp-page-hidden` met en pause les animations CSS des fonds
  animés, de l'aperçu et du calque d'effets quand la fenêtre Spotify est masquée.
- **Lanceur / serveur local** : version 1.3.0.0 (`AssemblyInfo.cs`, aide `--help`,
  `MediaServer.ServerVersion = "1.3"`). Le serveur local 1.2 encore en mémoire est remplacé
  automatiquement au premier lancement ; aucun changement de format de données.
- Vérifications : tests unitaires 182/182, tests live 211/211 (non-régression v1.2) + 80/80
  (nouveautés v1.3), finitions visuelles 10/10.

## Version 1.2.0 - 20 décembre 2026 (Studio)

### Finitions verre & thèmes d'artistes (même version 1.2)
- **Thème automatique des profils d'artiste** : sur une page artiste, l'accent et les panneaux
  s'adaptent au nom de l'artiste (palette déterministe sur 8 teintes). **Werenoi** a droit à un
  thème jaune/or avec un grand trident doré animé sur son bandeau. Nouvelle option « Thème des
  profils d'artistes » dans l'onglet Effets (activée par défaut, `artistTheme`), conservée dans
  l'état et les préréglages. Hors page artiste, le thème choisi par l'utilisateur revient.
- **En-têtes de pages album / playlist** : suppression des coins arrondis et de la découpe
  (`overflow: hidden`) du premier enfant qui coupaient le haut du bandeau ; le haut reste arrondi
  par le conteneur principal.
- **Panneau « Personnaliser »** : descendu à 44 px du haut (au lieu de 12 px) pour que ses boutons
  œil (Zen) et fermer ne chevauchent plus les boutons de fenêtre réduire / agrandir / fermer.
- **Bibliothèque** : barre de défilement overlay masquée dans la colonne de gauche (le défilement
  souris / clavier reste actif) : plus de barre qui apparaît et « bouge » sur le verre.
- Vérifications : tests unitaires 140/140, tests live 211/211, tests API 21/21.

### Application (interface injectée : `Personnalisation\portable.js`, `portable.css`)
- **Refonte visuelle « Studio · v1.2 »** : panneau `Personnaliser` repensé en 6 onglets
  (Apparence, Fonds, Effets, Outils, Préréglages, Ma musique), en-tête de marque, indicateur
  d'onglet animé, navigation clavier ARIA (flèches, Début/Fin), bouton flottant en pastille qui
  s'étend, cartes et listes restylées, focus visibles. Voir aussi « Refonte verre » ci-dessous.
- **Scène 3D d'aperçu** (onglet Apparence) : mini-interface reflétant le thème, le fond, l'accent et
  le pseudo, avec inclinaison au pointeur (variables CSS `--rx/--ry/--mx/--my`).
- **18 fonds photo** (10 nouveaux : Forêt, Lac, Sommet, Nébuleuse, Néon, Kyoto, Sakura,
  Aurore boréale, Houle, Encre) et **6 fonds animés CSS** : Aura, Vagues, Voiles,
  Pluie d'étoiles (calque `#sp-fx-layer` : étoiles + étoile filante), Rétro 3D (grille en
  perspective), Orbes (bulles lumineuses). Tous figés par « Animations réduites ».
- **Nouveaux effets visuels** : voile sombre du fond (0–70 %), flou du fond (0–24 px), verre dépoli
  des panneaux (0–24 px), lueur d'accent, relief 3D (accueil + aperçu). Intégrés à l'état,
  aux préréglages (avec bornes et valeurs par défaut) et aux classes `sp-has-glass`, `sp-glow`,
  `sp-tilt`.
- **Ma musique** : nouvel onglet complet avec
  - ajout par URL (YouTube, YouTube Music, SoundCloud, Vimeo, DailyMotion, Twitch, Bandcamp, tout
    lien http(s) géré par yt-dlp) ou par simple nom (recherche `ytsearch1:`), 7 formats :
    Audio M4A, MP3 192/320 kbps, MP4 360/480/720/1080p, option playlist entière, titre/auteur
    personnalisés, playlist cible, barre de progression (étape + %), annulation ;
  - import de fichiers locaux (MP3, M4A, MP4, M4V, WebM, OGG, OGA, Opus, WAV, FLAC, AAC, MOV) ;
  - bibliothèque locale avec filtre, édition du titre, de l'auteur et de la pochette, suppression
    confirmée ;
  - playlists locales (60 max, 500 titres max) : création, renommage, suppression, ajout/retrait,
    réordonnancement, lecture et lecture aléatoire ;
  - lecteur intégré avec mini-lecteur flottant `#sp-mp` (lecture/pause, précédent/suivant,
    aléatoire, répétition file/titre, volume, seek, arrêt), reprise du dernier morceau en pause,
    MediaSession (titre/auteur/pochette), mise en pause automatique de Spotify au démarrage du
    lecteur local et pause du lecteur local si on relance Spotify.
- Minuteur de sommeil : pastille supplémentaire dans l'en-tête du panneau.
- API de test : `SP_PortableCore` (version `1.2`) enrichie (bornes d'effets, formats, saisie
  musique, playlists) et `SP_Portable.media/player/...`.

### Refonte verre (même version 1.2, itération de fin)
- **Bandeau d'accueil supprimé** : plus de « hero » injecté sur la page d'accueil ; l'accueil
  Spotify reste natif et épuré. Wrapped / Top Titres restent dans l'onglet Outils, le mode Zen
  a son bouton œil dans l'en-tête du panneau (et `Ctrl+Alt+Z`), le minuteur de sommeil affiche
  une pastille flottante cliquable « Pause dans … » près du bouton Personnaliser.
- **Plus de transparence partout** : bibliothèque, accueil, colonne de droite et barre de lecture
  sont translucides en permanence (flou de verre 28 px + saturation ; à 50 % le réglage donne
  un alpha de 0,35 au lieu de 0,50). Le conteneur opaque de la colonne de droite est neutralisé,
  le voile coloré du haut de l'accueil est remplacé par une teinte d'accent translucide, les
  cartes, raccourcis, listes de pistes, recherche, menus contextuels et popovers passent en verre.
- **Interface Studio redessinée** : panneau 478 px en verre dépoli, en-tête avec badge « Studio »,
  barre d'onglets segmentée et surbrillance coulissante, blocs de réglages en cartes de verre,
  champs, boutons, curseurs et interrupteurs redessinés, scène 3D retravaillée (orbes flottants,
  reflet, ombres), tuiles de fonds avec badge « ANIM », aperçu du fond repensé, section
  « Ma musique » et mini-lecteur `#sp-mp` en verre, bouton flottant et pastille de sommeil stylés.
- **Annulation de téléchargement fiabilisée** (serveur local) : yt-dlp (PyInstaller) lance un
  processus enfant qui poursuivait le téléchargement et gardait les fichiers ouverts ; l'annulation
  tue désormais tout l'arbre de processus (`taskkill /T /F`), le dossier `tmp` est nettoyé
  immédiatement. Lanceur recompilé (toujours 1.2.0.0), aucun changement côté interface.
- Vérifications : tests unitaires 125/125, tests live 211/211, tests API 21/21.

### Serveur local « Ma musique » (`Outils\Source\MediaServer.cs`, intégré au lanceur)
- Processus caché `--media-server` (mutex par dossier portable, état `Data\LocalMusic\server.json`
  avec port, jeton aléatoire, version et PID), réutilisé entre deux lancements, remplacé
  automatiquement si sa version diffère.
- Serveur HTTP minimal sur `TcpListener` loopback uniquement (`127.0.0.1`, aucun droit admin),
  jeton `X-SP-Token` ou `?t=`, CORS + en-têtes « private network », requêtes `Range` (206/416)
  pour la lecture audio/vidéo.
- Routes : `/ping`, `/library`, `/import`, `/add-url`, `/job/<id>`, `/job/<id>/cancel`, `/media/<id>`,
  `/cover/<id>`, `POST /track/<id>`, `POST /track/<id>/cover`, `DELETE /track/<id>`.
- Téléchargements yt-dlp (`Bin\yt-dlp.exe`) : M4A, MP3 192/320, MP4 360/480/720/1080, playlists,
  recherche, métadonnées + vignette automatiques (`--write-info-json --write-thumbnail`),
  progression en direct, annulation avec nettoyage du dossier temporaire.
- **ffmpeg embarqué** (`Bin\ffmpeg.exe`, build essentials 9.1) : nécessaire aux MP3, à l'assemblage
  vidéo+audio des MP4 et à la lecture des M4A/MP4. Le Chromium de Spotify ne décodant ni l'AAC ni
  le H.264, ces fichiers sont convertis à la demande en cache MP3 (`Data\LocalMusic\cache`) pour
  le lecteur intégré, sans modifier le fichier d'origine.
- Durée des fichiers importés lue via ffmpeg ; pochettes validées par signature (JPG/PNG/WebP/GIF,
  SVG refusé) ; titres/auteurs nettoyés et bornés côté serveur.
- `portable/config.js` contient désormais `mediaPort` et `mediaToken`.

### Lanceur (`Spotify Portable.exe` 1.2.0.0, sources `Outils\Source\Launcher.cs` + `MediaServer.cs`)
- Démarre/réutilise le serveur local avant de lancer Spotify et transmet port + jeton dans
  `portable/config.js` ; `--help` mis à jour.
- Liste des fonds du lanceur étendue aux 18 photos + 6 fonds animés (25 entrées avec « Aucun »).

### Outils (`Outils\`)
- `Bin\yt-dlp.exe` (2026.12.12) et `Bin\ffmpeg.exe` (9.1 essentials) ajoutés ; notice
  `Bin\LISEZMOI-Bin.txt`.
- `Tests\test-core.js` : 125 tests unitaires (effets, 24 fonds, préréglages, Ma musique, playlists).
- `AppliquerPersonnalisation.py` : configuration par défaut avec `mediaPort`/`mediaToken`.
- `LISEZMOI.txt` réécrit pour la version 1.2 et ce journal.

### Vérifications effectuées
- Tests unitaires : 125/125 réussis.
- Tests fonctionnels live (`--dev`, CDP 9223) : 211/211 réussis (onglets/ARIA/clavier, scène 3D,
  effets et jauge des curseurs, transparence des panneaux + flou permanent, 18 photos + 6 fonds animés
  + animations réduites, préréglages avec effets, minuteur + pastille flottante + bouton Zen, accueil
  épuré, serveur local, import WAV, édition
  titre/auteur, pochette, playlists, lecteur local + mini-lecteur + pause croisée Spotify,
  téléchargement YouTube M4A (titre/auteur/playlist) et recherche MP4 360p, cache MP3 de lecture,
  annulation + nettoyage, suppression, restauration de l'état).
- API serveur : 21/21 tests (ping/jeton/CORS, import, Range, pochettes, édition, suppression).
- Limite connue : binaires non signés (aucun certificat disponible), comme précédemment.

## Version 1.1.0 — 20 décembre 2026

### Application (interface injectée : `Personnalisation\portable.js`, `portable.css`)
- **Nouveaux fonds animés « Aura » et « Vagues »** : dégradés animés en CSS (`body::before`),
  coupés automatiquement si « Animations réduites » est actif ou si le système le demande.
- **Préréglages** : enregistrer jusqu'à 40 combinaisons de réglages (thème, fond, accent, opacité,
  options, accueil épuré détaillé…), les appliquer, les supprimer, les exporter/importer en JSON
  (stockage local `sp_portable_presets_v1`).
- **Minuteur de sommeil** : 15 / 30 / 45 / 60 min ou Arrêter, compte à rebours dans le bouton de
  l'accueil, mise en pause automatique de la lecture à la fin, persistant entre deux lancements
  (`sp_portable_sleep_v1`).
- **Mode Zen** : bouton « Zen » dans l'accueil + raccourci global `Ctrl+Alt+Z` ; masque la barre
  latérale et la colonne de droite pour agrandir la zone principale.
- **Thème selon l'heure** : Océan de 7 h à 19 h, Nuit le reste du temps ; choisir un thème
  manuellement désactive ce mode.
- **Accent personnalisé conservé** : une couleur d'accent choisie à la main n'est plus écrasée
  quand on change de thème ; sans personnalisation, l'accent suit le thème.
- **Accueil épuré granulaire** : sous-options pubs, podcasts/livres audio, onboarding, liens
  d'assistance et légaux (les quatre actives par défaut, comme avant).
- **Accessibilité** : focus visible, focus placé sur le panneau à l'ouverture puis rendu au bouton
  flottant, piège de tabulation, fermeture par Échap, `aria-hidden`/`aria-pressed` à jour.
- **Performances** : filtrage de l'accueil planifié (`requestIdleCallback`, ~1,5 ms par passage),
  animations réduites respectées (`prefers-reduced-motion`).
- **Correctifs** : sélection du bouton minuteur du hero, fermeture propre de la zone d'export/import
  à la fermeture du panneau, image personnelle : 3 paliers de compression (1920/1280/1024 px).
- API de test exposée : `window.SP_PortableCore` (version `1.1`) et `window.SP_Portable`.

### Lanceur (`Spotify Portable.exe` 1.1.0.0, source dans `Outils\Source\Launcher.cs`)
- **Synchronisation automatique** de `Personnalisation\` (JS, CSS, `Fonds\`) dans
  `App\Apps\xpui.spa` à chaque lancement, avec 3 tentatives si le fichier est occupé.
- **Vie privée** : le script SpotX `checkVersion.js` (qui interrogeait
  `spotify-ingest-admin.amd64fox1.workers.dev`) est retiré de `index.html` à chaque lancement.
- **Port de débogage 9223 désactivé par défaut** : activé uniquement avec `--dev`.
- **Nouvelles options** : `--dev`, `--fresh` (réinitialise la session portable), `--help` détaillé.
- **Réglages** : les valeurs modifiées dans le lanceur n'écrasent plus que les champs réellement
  modifiés (instantané `sp_portable_last_base_v1` côté application).
- **Outils dans la fenêtre de réglages** : « Raccourci Bureau », « Vider le cache… » (caches
  web/graphiques uniquement, avec confirmation et taille), « Ouvrir le dossier ».
- **Journal** : rotation de `Data\logs\launcher.log` au-delà de 256 Ko (`launcher.log.old`).
- Écriture de `portable/config.js` : jusqu'à 15 tentatives (400 ms) au lieu de 3.

### Outils (`Outils\`)
- `AppliquerPersonnalisation.cmd/.py` : réinjection idempotente de `Personnalisation\` dans
  `xpui.spa` (conserve `portable/config.js`, sauvegarde dans `Backups\xpui.avant-portable.spa`).
- `Tests\test-core.js` + `Lancer les tests.cmd` : 54 tests unitaires de la logique (`SP_PortableCore`).
- `Source\` : `Launcher.cs`, `AssemblyInfo.cs`, `PortableHook.c`, `spotify.ico`.
- `Backups\` : `Spotify Portable (avant 1.1).exe` et `xpui.avant-portable.spa`.
- `LISEZMOI.txt` mis à jour (nouvelles fonctions, options, vie privée, retour arrière) et ce journal.

### Vérifications effectuées
- Tests unitaires : 54/54 réussis.
- Tests fonctionnels en conditions réelles (instance `--dev`, CDP 9223) : 97/97 réussis
  (thèmes, accent, thème auto, Zen + raccourci, préréglages + import/export, minuteur, accueil épuré
  granulaire, fonds animés + animations réduites, focus/Échap, restauration exacte de l'état).
- Lanceur : fenêtre de réglages, `--help`, `--pseudo`, `--no-launch`, `--fresh` (dossier de test isolé),
  création de raccourci Bureau, mesure des caches — validés.
- Limite connue : binaires non signés (aucun certificat disponible), comme précédemment.
