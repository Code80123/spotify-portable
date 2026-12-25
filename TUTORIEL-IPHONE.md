# Tutoriel — installer Spotify Portable sur iPhone (bêta)

> **Version 1.1.0 (bêta)** · fichier : `SpotifyPortable-iOS-1.1.0-unsigned.ipa` · iPhone sous **iOS 15 ou plus récent**.
> L'IPA fourni est **non signé** : il faut le signer avec votre propre identifiant Apple (gratuit) à l'aide
> d'un outil comme **Sideloadly** (Windows ou macOS) ou **AltStore**. Aucun Mac n'est nécessaire.
> L'application n'est pas sur l'App Store et n'a pas été testée sur un iPhone physique par le projet :
> c'est une **bêta**, vos retours sont bienvenus sur les issues GitHub.

Spotify Portable iOS reprend l'interface du Studio (mêmes écrans, mêmes 18 fonds) et lit **votre musique
locale** :
- import de fichiers audio depuis l'application **Fichiers** d'iOS (MP3, M4A/AAC, WAV, AIFF, FLAC, ALAC) ;
- lecture en arrière-plan et sur l'écran verrouillé (titre, artiste, pochette, lecture/pause, position) ;
- pochettes et tags lus dans les fichiers, enchaînement automatique des morceaux ;
- **paroles synchronisées** (LRCLIB, puis Lyrics.ovh et Songsear en secours, cache local) ;
- 18 fonds d'écran, couleur d'accent, opacité du verre, flou, option paroles en ligne.

> **Limite importante propre à iOS** : Apple interdit à une application de lire les notifications ou
> l'état de lecture d'une autre application. Spotify Portable iOS **ne peut donc pas afficher le morceau
> en cours dans Spotify** ni le piloter. Le bouton Spotify ouvre simplement l'application Spotify (ou
> open.spotify.com). Le reste (musique locale, paroles, apparence) fonctionne normalement.

---

## 1. Télécharger l'IPA

- **Release GitHub (recommandé)** :
  <https://github.com/Code80123/spotify-portable/releases/latest/download/SpotifyPortable-iOS-1.1.0-unsigned.ipa>
  (section **Assets** de la dernière release ; l'IPA y est joint automatiquement par GitHub Actions).
- **Onglet Actions** (si l'asset n'est pas encore publié) : ouvrez
  <https://github.com/Code80123/spotify-portable/actions/workflows/ios.yml>, choisissez le dernier run
  vert, téléchargez l'artifact **SpotifyPortable-iOS-unsigned** (un ZIP contenant l'IPA), puis décompressez-le.
  Un compte GitHub est nécessaire pour télécharger un artifact.

L'IPA est compilé sur un runner macOS de GitHub Actions à partir des sources `iOS/` de ce dépôt
(`xcodegen` + `xcodebuild`, sans signature).

## 2. Ce qu'il faut

- Un **iPhone** sous iOS 15 ou plus récent et son câble (ou la même box Wi-Fi que le PC pour AltStore).
- Un **PC Windows 10/11** ou un **Mac**.
- Un **identifiant Apple** (compte iCloud gratuit : suffisant ; voir la limite des 7 jours plus bas).
- L'un des deux outils ci-dessous :
  - **Sideloadly** (le plus simple, une seule fois par 7 jours) : Windows ou macOS ;
  - **AltStore** (signature automatique hebdomadaire via AltServer sur le PC/Mac, même Wi-Fi).

Avec un **compte Apple gratuit**, l'application signée expire au bout de **7 jours** et il faut la
re-signer ; vous pouvez avoir au maximum **3 applications auto-signées** à la fois. Avec le
**Programme pour développeurs Apple** payant (99 €/an), la signature dure **1 an**. C'est une règle
d'Apple, pas une limite de l'application.

## 3. Méthode A — Sideloadly (Windows ou macOS)

1. **Préparer le PC** :
   - Windows : installez **iTunes** téléchargé depuis le site d'Apple (<https://www.apple.com/itunes/download/win64>)
     ou l'application **Apple Devices** du Microsoft Store (pilotes USB Apple). Évitez la version iTunes du
     Microsoft Store si Sideloadly ne détecte pas l'iPhone.
   - macOS : rien à installer en plus.
   - Installez **Sideloadly** depuis <https://sideloadly.io> (choisissez « Windows » ou « macOS »).
2. **Brancher l'iPhone** en USB, le déverrouiller, puis toucher **Faire confiance** (« Trust This Computer »)
   sur l'iPhone et saisir son code.
3. Ouvrez **Sideloadly**, vérifiez que votre iPhone apparaît dans **iDevice**.
4. Glissez-déposez `SpotifyPortable-iOS-1.1.0-unsigned.ipa` dans la fenêtre (ou cliquez sur l'icône IPA
   pour le sélectionner).
5. Saisissez votre **identifiant Apple** dans le champ « Apple ID ». Laissez le mot de passe vide : Sideloadly
   le demande dans une fenêtre sécurisée (ou utilisez un **mot de passe pour application** créé sur
   <https://account.apple.com> → Connexion et sécurité → Mots de passe des apps, si la double
   authentification bloque). Ces identifiants sont envoyés uniquement aux serveurs d'Apple pour signer
   l'application ; ils ne transitent pas par le projet Spotify Portable.
6. Cliquez sur **Start** (Démarrer) et attendez le message **Done** (Terminé). La première fois, Sideloadly
   peut demander l'installation d'un profil de développeur sur l'iPhone : acceptez.
7. **Activer le mode développeur (iOS 16 et plus)** : sur l'iPhone, ouvrez
   **Réglages → Confidentialité et sécurité → Mode développeur** → activez-le → **Redémarrer** →
   confirmez après le redémarrage (le menu n'apparaît qu'après une première installation).
8. **Faire confiance au certificat** : **Réglages → Général → VPN et gestion de l'appareil** →
   sous « Application de développement », touchez votre **identifiant Apple** → **Faire confiance**.
9. Ouvrez **Spotify Portable** depuis l'écran d'accueil.

## 4. Méthode B — AltStore + AltServer (Windows ou macOS)

AltStore réinstalle automatiquement l'application chaque semaine tant qu'AltServer tourne sur votre PC/Mac
connecté au même réseau Wi-Fi (ou en USB).

1. Sur le PC/Mac, installez **AltServer** depuis <https://altstore.io> (Windows : iTunes et iCloud
   téléchargés depuis le site d'Apple sont nécessaires).
2. Branchez l'iPhone, faites confiance à l'ordinateur, puis cliquez sur l'icône AltServer dans la zone de
   notification : **Install AltStore** → choisissez votre iPhone → saisissez votre identifiant Apple.
3. Sur l'iPhone : **Réglages → Général → VPN et gestion de l'appareil** → faites confiance au développeur,
   puis activez le **Mode développeur** (iOS 16+, voir étape 7 ci-dessus).
4. Envoyez `SpotifyPortable-iOS-1.1.0-unsigned.ipa` sur l'iPhone (AirDrop, iCloud Drive, ou fichier dans
   l'application Fichiers).
5. Ouvrez **AltStore** → onglet **My Apps** → **+** en haut à gauche → sélectionnez l'IPA.
6. Pour rafraîchir avant l'expiration des 7 jours : laissez AltServer tourner sur le même Wi-Fi (AltStore
   actualise en arrière-plan), ou ouvrez AltStore → **My Apps → Refresh All** avec l'iPhone connecté au
   réseau d'AltServer. Si l'application a expiré, elle ne s'ouvre plus : rouvrez AltStore et rafraîchissez
   ou réinstallez l'IPA.

## 5. Méthode C — Xcode sur Mac (pour développeurs)

```bash
brew install xcodegen
bash iOS/sync-assets.sh          # copie www/, Fonds/ et bridge.js dans iOS/Sources/Resources/www
cd iOS && xcodegen generate
open SpotifyPortable.xcodeproj
```

Choisissez votre équipe Apple dans l'onglet **Signing & Capabilities**, branchez l'iPhone et lancez
l'application (bouton ▶). Pour fabriquer un IPA signé : **Product → Archive** puis **Distribute App →
Development / Ad Hoc**.

## 6. Utiliser l'application

- **Ma musique → Importer** : ouvre l'application **Fichiers** d'iOS. Sélectionnez un ou plusieurs fichiers
  audio (MP3, M4A/AAC, WAV, AIFF, FLAC, ALAC). Les fichiers choisis sont copiés dans l'espace privé de
  l'application ; un message récapitule l'import (« 3 morceaux importés · 1 doublon · 1 fichier illisible »).
  Les formats **OGG, Opus et WMA** ne sont pas décodés par iOS : convertissez-les en M4A ou MP3.
- **Lecture** : touchez un morceau. La pochette, le titre, l'artiste et la progression s'affichent, les
  paroles se chargent automatiquement (LRCLIB puis Lyrics.ovh et Songsear, mis en cache localement). Le
  morceau suivant de la bibliothèque s'enchaîne à la fin ; sur le dernier, la lecture s'arrête.
- **Écran verrouillé / Centre de contrôle** : titre, artiste, pochette, lecture/pause et déplacement dans la
  piste sont disponibles ; la lecture continue en arrière-plan et en mode silencieux (session audio de
  lecture).
- **Supprimer un morceau** : bouton **✕** sur la ligne du morceau (supprime aussi le fichier copié et sa
  pochette dans l'application ; votre fichier d'origine dans Fichiers n'est pas touché).
- **Ambiance** : 18 fonds + « Aucun », accent, opacité du verre, flou, voile, fond animé, option
  **Recherche de paroles en ligne**.
- **Spotify** : la pastille **Ouvrir Spotify** ouvre l'application Spotify si elle est installée (sinon
  open.spotify.com dans Safari). Le morceau en cours dans Spotify n'est pas détecté (limite iOS).
- **Re-signer / mettre à jour** : téléchargez le nouvel IPA et répétez la méthode A ou B. La bibliothèque
  est normalement conservée si l'application est mise à jour avec le même identifiant Apple (même
  « bundle ID » `com.spotifyportable.ios`) ; sinon, réimportez vos morceaux depuis Fichiers.

## 7. Dépannage

| Problème | Solution |
| --- | --- |
| « Impossible d'installer » / erreur de signature dans Sideloadly | Vérifiez la connexion USB, déverrouillez l'iPhone, refaites « Faire confiance », mettez à jour Sideloadly/iTunes. Essayez un mot de passe d'application Apple. |
| « Développeur non approuvé » à l'ouverture | **Réglages → Général → VPN et gestion de l'appareil** → votre identifiant Apple → **Faire confiance**. |
| Message demandant d'activer le mode développeur | **Réglages → Confidentialité et sécurité → Mode développeur** → activer → redémarrer → confirmer. |
| « Nombre maximal d'applications » avec un compte gratuit | Supprimez une application auto-signée inutilisée (3 maximum avec un compte gratuit) ou attendez la fin de la semaine. |
| L'application ne s'ouvre plus au bout de quelques jours | Signature gratuite expirée (7 jours) : re-signez avec Sideloadly ou rafraîchissez avec AltStore. |
| Un fichier n'apparaît pas dans le sélecteur Fichiers | Format non pris en charge par iOS (OGG, Opus, WMA) ou fichier non téléchargé sur l'iPhone. Convertissez-le en M4A/MP3 et importez-le. |
| Pas de paroles | Vérifiez la connexion Internet et l'option **Recherche de paroles en ligne** (Ambiance). Certains titres n'ont pas de paroles dans les sources publiques. |
| Le morceau Spotify ne s'affiche pas dans l'application | Comportement normal : iOS interdit la lecture des notifications d'une autre application. Utilisez Spotify séparément. |
| L'application se ferme au démarrage | Signalez-le sur les issues GitHub avec le modèle d'iPhone et la version d'iOS (bêta non testée sur appareil physique). |

## 8. Limites connues (bêta 1.1.0)

- **Non signé** : nécessite un identifiant Apple et un outil de signature (Sideloadly, AltStore ou Xcode).
- **Expiration** : 7 jours avec un compte Apple gratuit (à re-signer), 1 an avec un compte développeur payant.
- **Pas d'App Store**, pas de mises à jour automatiques.
- **Pas de détection de Spotify** : impossible de lire le morceau en cours dans Spotify ou de le piloter
  (restriction iOS). Seul le bouton « Ouvrir Spotify » est proposé.
- **Formats** : lecture via AVFoundation (MP3, M4A/AAC, WAV, AIFF, FLAC, ALAC) ; OGG, Opus, WMA non pris en charge.
- **Paroles en ligne** : mêmes sources publiques gratuites que la version Android (LRCLIB, QQ Music,
  NetEase, Lyrics.ovh, Songsear) ; dans cette première bêta iOS, seules LRCLIB, Lyrics.ovh et Songsear sont
  interrogées.
- **Compilation** : l'IPA est compilé par GitHub Actions (macOS) ; l'interface web embarquée est vérifiée
  par les tests automatisés (`python iOS/tests/test_ui_ios.py`, 43 tests), mais l'application n'a pas été
  testée sur un iPhone physique. En cas de souci, ouvrez une issue GitHub.

## 9. Vie privée

Tout reste sur l'iPhone : les morceaux importés sont dans l'espace Documents de l'application
(`Documents/Music`, `Documents/Covers`, `Documents/library.json`). Les seuls accès réseau sont la recherche
de paroles (LRCLIB, Lyrics.ovh, Songsear) — désactivable dans Ambiance — et l'ouverture d'open.spotify.com
si vous touchez la pastille sans Spotify installé. Aucun compte, aucune analytique, aucune publicité.
Votre identifiant Apple n'est saisi que dans Sideloadly ou AltStore, jamais dans l'application.

## 10. Désinstaller

Appui long sur l'icône **Spotify Portable** → **Supprimer l'application** (ou Réglages → Général →
Stockage de l'iPhone → Spotify Portable → Supprimer l'application). Les morceaux copiés dans l'application
sont supprimés ; vos fichiers d'origine dans Fichiers restent intacts.

## Pour les développeurs : reconstruire l'IPA

L'IPA est construit par `.github/workflows/ios.yml` sur un runner `macos-15` à chaque modification de
`iOS/`, de l'interface web partagée (`Android/app/src/main/assets/www/`) ou des fonds, et joint à la
release GitHub lors de sa publication. Localement (Mac + Xcode requis) :

```bash
bash iOS/sync-assets.sh
cd iOS && xcodegen generate
xcodebuild -project SpotifyPortable.xcodeproj -target SpotifyPortable -configuration Release -sdk iphoneos \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
```

Sources : `iOS/Sources/App.swift` (WebView, pont, sélecteur de fichiers), `Player.swift` (AVAudioPlayer,
NowPlaying, commandes de l'écran verrouillé), `Library.swift` (import, tags, pochettes, persistance),
`Lyrics.swift` (LRCLIB, Lyrics.ovh, Songsear, cache), `iOS/bridge.js` (pont JavaScript ↔ Swift).
