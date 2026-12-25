# Tutoriel — installer Spotify Portable sur Android

> **Version 1.1.0** · APK : `SpotifyPortable-Android-1.1.0.apk` (~3,3 Mo) · Android 7.0 et plus récent.
> Application gratuite, hors Play Store, installée « à la main » (sideloading). Aucun compte n'est demandé.

Spotify Portable Android est un **compagnon de Spotify** :
- il lit **votre musique locale** (fichiers audio de votre téléphone) avec pochettes, paroles synchronisées
  et lecture en arrière-plan (écran verrouillé, notification) ;
- il affiche le morceau **en cours dans Spotify** (titre, artiste, pochette, avancement) et permet de
  mettre en pause / passer au morceau suivant, grâce à l'accès aux notifications ;
- il reprend l'apparence du Studio Windows : 18 fonds, accent, verre dépoli, onglets En cours / Ma musique / Ambiance.

---

## 1. Télécharger l'APK

Téléchargez le fichier depuis la page des releases du dépôt GitHub :

**<https://github.com/Code80123/spotify-portable/releases/latest/download/SpotifyPortable-Android-1.1.0.apk>**

ou, depuis un navigateur sur le téléphone : ouvrez <https://github.com/Code80123/spotify-portable/releases>,
dépliez la dernière release et touchez `SpotifyPortable-Android-1.1.0.apk` dans la section **Assets**.

> Prenez l'APK de la **release** (celle ci-dessus). Les APK « artifact » des onglets Actions de GitHub sont
> des compilations de test signées avec une autre clé : elles ne s'installent pas par-dessus la release.
> Si vous n'avez pas encore de fichier, le téléchargement se fait directement dans « Téléchargements ».

## 2. Autoriser l'installation d'applications inconnues

Android bloque par défaut les APK téléchargés hors Play Store. Il faut autoriser **l'application qui
ouvre l'APK** (Chrome, Firefox, Files…) à installer des applications inconnues.

- **Android 8.0 et plus récent** : au moment d'ouvrir l'APK, une fenêtre propose « Paramètres » →
  activez **Autoriser depuis cette source** (ou « Installer des applications inconnues »). Vous pouvez
  aussi le faire à l'avance : **Paramètres → Applications → Accès spéciaux → Installer des applications
  inconnues** → choisissez votre navigateur ou l'application Fichiers → **Autoriser**.
- **Android 7.0** : **Paramètres → Sécurité → Sources inconnues** → activer (pour le navigateur/fichiers).
- Sur certains téléphones (Xiaomi/Redmi, Samsung, Huawei/Honor, Oppo, OnePlus, Vivo), le chemin s'appelle
  « Installer des applications inconnues », « Sources inconnues » ou se trouve dans la sécurité du
  navigateur ; une recherche « applications inconnues » dans les Paramètres suffit généralement.

## 3. Installer l'APK

1. Ouvrez l'application **Fichiers** (ou **Téléchargements**) → dossier **Download** →
   touchez `SpotifyPortable-Android-1.1.0.apk`.
2. Si une fenêtre **Google Play Protect** apparaît (« Application inconnue », « Application non analysée ») :
   c'est normal, l'application est signée avec une clé de développement personnelle et n'est pas publiée
   sur le Play Store. Touchez **Plus de détails** puis **Installer quand même**.
3. Touchez **Installer**. L'icône « Spotify Portable » apparaît sur l'écran d'accueil (ou dans le tiroir
   d'applications).
4. Touchez **Ouvrir**.

> L'APK demande uniquement : **Internet** (paroles en ligne) et **WAKE_LOCK** (garder la lecture locale
> active écran éteint). Il n'a pas besoin d'accès à vos fichiers : l'import passe par le sélecteur de
> fichiers d'Android, qui ne transmet que les morceaux que vous choisissez (copiés dans l'espace privé de
> l'application). Aucune publicité, aucun traqueur, aucun compte.

## 4. Premier lancement : connecter Spotify (facultatif mais recommandé)

Sur l'onglet **En cours**, la pastille en haut indique **Connecter Spotify** :

1. Touchez **Connecter Spotify** (ou la carte **Connectez Spotify**).
2. Android ouvre **Paramètres → Accès aux notifications** (ou « Accès aux notifications » / « Notifications
   et barre d'état » selon la marque). Activez **Spotify Portable**.
3. Revenez dans l'application : la pastille devient **Ouvrir Spotify** / **Spotify · en lecture**.
4. Lancez un morceau dans **Spotify** (l'application Spotify officielle doit être installée) : son titre,
   son artiste, sa pochette, sa position et ses boutons lecture/pause, précédent/suivant apparaissent dans
   Spotify Portable, avec les paroles synchronisées.

Sans accès aux notifications, l'application fonctionne quand même entièrement pour **Ma musique** et les
paroles ; la pastille sert simplement à ouvrir Spotify. Vous pouvez activer ou retirer l'accès à tout moment
dans les Paramètres Android.

## 5. Importer et écouter votre musique

1. Onglet **Ma musique** → bouton **Importer**.
2. Le sélecteur de fichiers Android s'ouvre : choisissez un ou plusieurs fichiers audio
   (MP3, M4A/AAC, FLAC, OGG/Opus, WAV…). Vous pouvez sélectionner une chanson ou tout un dossier.
3. Les fichiers sont copiés dans l'application ; un message récapitule l'import
   (« 3 morceaux importés · 1 doublon · 1 fichier illisible »). Les pochettes et les titres/artistes sont
   lus dans les tags des fichiers (nom du fichier en secours) ; les fichiers non audio sont ignorés.
4. Touchez un morceau pour le lire. L'onglet **En cours** affiche la pochette, le titre, l'artiste, la
   progression, et les paroles (LRCLIB, puis QQ Music, NetEase, Lyrics.ovh, Songsear en secours).
5. À la fin d'un morceau, le suivant de la bibliothèque démarre automatiquement. Sur le dernier, la lecture
   s'arrête (le bouton Lecture permet de réécouter).

**Lecture en arrière-plan** : la musique continue quand l'écran est verrouillé ou que vous changez
d'application ; les boutons de l'écran verrouillé / de la notification Android (lecture, pause, position)
pilotent le lecteur. Débrancher un casque ou des écouteurs met la lecture en pause.

**Supprimer un morceau** : bouton **✕** (coin droit de la ligne, « Retirer de la bibliothèque ») — la
suppression est immédiate. **Supprimer l'application** retire aussi les morceaux copiés dans son espace
privé (vos fichiers d'origine ne sont jamais modifiés).

## 6. Réglages

- **En cours** : pastille Spotify, pochettes, paroles, lecture.
- **Ma musique** : bibliothèque, import, suppression.
- **Ambiance** : 18 fonds (Aurore, Boréale, Brume, Dunes, Encre, Forêt, Houle, Kyoto, Lac, Mono, Montagne,
  Nébuleuse, Néon, Nuit, Océan, Pluie, Sakura, Sommet) + « Aucun », couleur d'accent (6 teintes),
  opacité du verre, flou, voile, fond animé, **Recherche de paroles en ligne** (activée par défaut ;
  décochée, seuls le cache local et les paroles déjà connues sont utilisés).
- Le bouton **retour** d'Android revient à l'onglet **En cours** avant de quitter l'application.

## 7. Mettre à jour

Téléchargez le nouvel APK sur la même page releases et installez-le **par-dessus** l'ancien : la
bibliothèque et les réglages sont conservés tant que l'APK est signé avec la même clé (c'est le cas des
APK publiés dans les releases). Si Android affiche « Application non installée » ou un conflit de
signature (APK provenant d'une autre source, par ex. un artifact Actions), désinstallez d'abord l'ancienne
version : vous perdrez les morceaux importés (pas vos fichiers d'origine) et devrez les réimporter.

Il n'y a **pas de mise à jour automatique** (hors Play Store) : revenez sur la page releases de temps en
temps, ou activez les notifications de release GitHub (« Watch → Custom → Releases »).

## 8. Dépannage

| Problème | Solution |
| --- | --- |
| « Application non installée » / « Package invalide » | Désinstallez une version précédente éventuellement installée depuis une autre source (CI), puis réinstallez l'APK de la release. Vérifiez l'espace libre. |
| Play Protect bloque l'installation | **Plus de détails → Installer quand même**. C'est un avertissement normal pour une application hors Play Store. |
| La pastille reste sur « Ouvrir Spotify » / aucun morceau Spotify | Vérifiez **Paramètres → Accès aux notifications** : « Spotify Portable » doit être activé. Lancez Spotify et démarrez un morceau. Sur Xiaomi/Samsung/Huawei, autorisez aussi l'application en arrière-plan (Paramètres → Applications → Spotify Portable → Batterie → **Sans restriction**). |
| Le morceau Spotify ne s'affiche pas | Spotify utilise parfois des contrôles média : ouvrez Spotify, lancez la lecture, puis revenez dans Spotify Portable. Désactivez l'économie de batterie pour Spotify Portable et Spotify. |
| Pas de paroles | Vérifiez la connexion et que **Recherche de paroles en ligne** est cochée dans Ambiance. Certains morceaux récents n'ont pas encore de paroles dans les sources publiques : le message « Paroles introuvables » s'affiche. |
| Un fichier importé n'apparaît pas | Format non pris en charge ou fichier illisible : le message d'import indique le nombre de fichiers illisibles. Convertissez-le en MP3/M4A/FLAC/OGG. |
| Le son s'arrête écran verrouillé | Autorisez la batterie **sans restriction** pour Spotify Portable (Paramètres → Applications → Batterie). |
| L'application ne s'installe pas sur Android 6 ou moins | Non pris en charge : Android 7.0 (API 24) minimum requis. |

## 9. Limites connues (v1.1.0)

- Hors Play Store : installation manuelle, avertissement Play Protect, pas de mises à jour automatiques.
- Spotify n'est pas intégré : l'application ne se connecte pas à votre compte Spotify et ne remplace pas
  Spotify. Elle **lit la notification média de Spotify** (via l'accès aux notifications) et lui envoie des
  commandes lecture/pause/suivant/précédent (MediaSession, avec repli sur les touches média). Si Spotify ne
  publie pas de notification média (lecture sur un autre appareil, Spotify Connect, etc.), rien ne s'affiche.
- Les paroles en ligne dépendent de sources publiques gratuites (LRCLIB, QQ Music, NetEase, Lyrics.ovh,
  Songsear) : certains titres restent introuvables.
- Les paroles d'un morceau local sont cherchées par titre/artiste/durée ; le décalage peut varier selon
  l'édition du morceau.

## 10. Désinstaller

Paramètres → Applications → **Spotify Portable** → **Désinstaller** (ou appui long sur l'icône → Désinstaller).
Vos fichiers audio d'origine et Spotify ne sont pas affectés. Les morceaux copiés dans l'application et
les réglages sont supprimés avec elle.

## Pour les développeurs : reconstruire et tester l'APK

```powershell
# Depuis la racine du dépôt, avec JDK 17 et le SDK Android (platforms;android-34, build-tools;34.0.0)
cd Android
gradle assembleRelease
# APK : Android/app/build/outputs/apk/release/app-release.apk

# Tests Java (LyricsClient) : 30 tests
javac -cp <json.jar> -d out tests/android/content/Context.java tests/com/spotifyportable/android/LyricsClientTest.java app/src/main/java/com/spotifyportable/android/LyricsClient.java
java -cp out;<json.jar> com.spotifyportable.android.LyricsClientTest

# Tests d'interface (Playwright + Chrome) : 71 tests
python Android/tests/ui/test_ui.py
```

L'APK de release est signé avec la clé de débogage Android (`CN=Android Debug`) : suffisant pour le
sideloading et les mises à jour par-dessus tant que la même clé est utilisée. La CI
`.github/workflows/android.yml` recompile l'APK à chaque modification.
