/* ==========================================================================
   Spotify Portable — logique d'interface (portable.js) — v1.5
   - thèmes (8 palettes + thème auto jour/nuit), 18 fonds photo + 6 fonds
     animés + image personnelle + diaporama ; voile, flou, verre dépoli, lueur
   - panneau « Personnaliser » en onglets (Apparence, Fonds, Effets, Outils,
     Préréglages, Ma musique) avec scène 3D d'aperçu (tilt au pointeur)
   - préréglages (enregistrer / appliquer / exporter / importer) + sauvegarde
     complète (réglages, préréglages, playlists, lecteur, image de fond)
     + sauvegarde automatique planifiée dans Data\Backups (rotation)
   - minuteur de sommeil avec fondu, mode Zen (Ctrl+Alt+Z), raccourcis lecteur
   - accueil épuré granulaire : pubs/offres Premium, clips vidéo, concerts,
     merch, podcasts & livres audio, onboarding, liens légaux — garde TOUJOURS
     le Wrapped
   - anti-pub permanent : coupures audio neutralisées à la source (patch SpotX
     dans xpui.js) + filet de sécurité (saute la pub ou coupe le son) et
     bannières / boutons Premium masqués en continu, même hors accueil épuré
   - accès Wrapped / Top Titres automatique (année en cours dès novembre)
   - Ma musique : bibliothèque locale (fichiers, dossiers avec tags et pochettes,
     téléchargements YouTube avec choix parmi 5 résultats et file d'attente),
     playlists avec export/import M3U, lecteur intégré qui met Spotify en pause
   - entretien : vidage du cache, dossier, mise à jour yt-dlp, vérificateur de
     version du portable, alerte d'auto-réparation de xpui.spa, À propos
   Tout est local, aucune donnée ne quitte l'ordinateur (hors YouTube/GitHub).
   ========================================================================== */
(function () {
  'use strict';
  if (window.__spPortableLoaded) return;
  window.__spPortableLoaded = true;

  /* ------------------------------------------------------------------ */
  /* Constantes                                                          */
  /* ------------------------------------------------------------------ */
  var VERSION = '1.5';
  var STORE_KEY = 'sp_portable_overrides_v2';
  var LEGACY_STORE_KEY = 'sp_portable_overrides_v1';
  var LAST_BASE_KEY = 'sp_portable_last_base_v1';
  var CUSTOM_WALLPAPER_KEY = 'sp_portable_custom_wallpaper_v1';
  var PRESETS_KEY = 'sp_portable_presets_v1';
  var SLEEP_KEY = 'sp_portable_sleep_v1';
  var TAB_KEY = 'sp_portable_tab_v1';
  var MEDIA_PLAYLISTS_KEY = 'sp_portable_local_playlists_v1';
  var MEDIA_PLAYER_KEY = 'sp_portable_local_player_v1';
  var MEDIA_SORT_KEY = 'sp_portable_lib_sort_v1';
  var AUTO_BACKUP_KEY = 'sp_portable_autobackup_v1';
  var DISCORD_KEEP_KEY = 'sp_portable_discord_keep_v1';
  var LYRICS_ONLINE_KEY = 'sp_portable_lyrics_online_v1';
  var DEFAULT_WALLPAPER = 'montagne';
  var DEFAULT_OPACITY = 50;
  var DEFAULT_DIM = 12;
  var AUTO_DAY_THEME = 'ocean';
  var AUTO_NIGHT_THEME = 'nuit';
  var AUTO_DAY_START = 7;
  var AUTO_DAY_END = 19;

  var CLEAN_PARTS = ['ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'];
  var CLEAN_PART_DEFAULTS = { ads: true, clips: true, concerts: true, merch: true, podcasts: true, onboarding: true, legal: true };
  /* Anti-pub permanent : blocs publicitaires masqués en continu (voir aussi portable.css). */
  var AD_SELECTORS = '[data-testid="home-ads-container"], [data-testid="ads-container"], [data-testid="ad-banner"], [data-testid="scroll-card-ad"], [data-testid="leaderboard-ad-element"], #leaderboard-ad-element, [data-testid="upgrade-button"], [data-testid="premium-upsell"], [data-testid="upgrade-cta"]';
  var AD_TICK_MS = 500;
  var AD_MUTE_DELAY_MS = 1400;
  var SHARED_KEYS = ['pseudo', 'accent', 'background', 'compact', 'reduceMotion', 'hideCanvas', 'cleanHome', 'wallpaper', 'panelOpacity'];
  var PRESET_KEYS = ['accent', 'background', 'compact', 'reduceMotion', 'hideCanvas', 'cleanHome', 'cleanParts', 'wallpaper', 'panelOpacity', 'wallDim', 'wallBlur', 'glass', 'glow', 'tilt3d', 'autoTheme', 'artistTheme', 'zen'];

  var DEFAULTS = {
    pseudo: 'Moi',
    accent: '#1ed760',
    background: 'soir',
    compact: false,
    reduceMotion: true,
    hideCanvas: true,
    cleanHome: true,
    cleanParts: { ads: true, clips: true, concerts: true, merch: true, podcasts: true, onboarding: true, legal: true },
    wallpaper: DEFAULT_WALLPAPER,
    panelOpacity: DEFAULT_OPACITY,
    wallDim: DEFAULT_DIM,
    wallBlur: 0,
    glass: 0,
    glow: true,
    tilt3d: true,
    autoTheme: false,
    artistTheme: true,
    zen: false,
    wallRotate: false,
    wallEvery: 5,
    wallShuffle: true,
    sleepFade: true
  };
  var CONFIG_KEYS = ['pseudo', 'accent', 'background', 'compact', 'reduceMotion', 'hideCanvas', 'cleanHome', 'cleanParts', 'wallpaper', 'panelOpacity', 'wallDim', 'wallBlur', 'glass', 'glow', 'tilt3d', 'autoTheme', 'artistTheme', 'zen', 'wallRotate', 'wallEvery', 'wallShuffle', 'sleepFade'];

  var THEMES = [
    { id: 'soir', label: 'Soir', rgb: [16, 16, 18], bg: '#050506', accent: '#1ed760', border: 'rgba(255,255,255,.08)', borderStrong: 'rgba(255,255,255,.14)', sub: '#a8a8af' },
    { id: 'nuit', label: 'Nuit', rgb: [11, 15, 25], bg: '#04060c', accent: '#7aa2ff', border: 'rgba(160,190,255,.10)', borderStrong: 'rgba(160,190,255,.18)', sub: '#a3adc2' },
    { id: 'aurore', label: 'Aurore', rgb: [26, 13, 30], bg: '#0c0510', accent: '#ff6bb5', border: 'rgba(255,170,225,.10)', borderStrong: 'rgba(255,170,225,.18)', sub: '#bfa9bb' },
    { id: 'ocean', label: 'Océan', rgb: [8, 18, 25], bg: '#03090d', accent: '#2dd4bf', border: 'rgba(140,225,235,.10)', borderStrong: 'rgba(140,225,235,.18)', sub: '#9fb6bd' },
    { id: 'foret', label: 'Forêt', rgb: [11, 19, 15], bg: '#040a07', accent: '#4ade80', border: 'rgba(150,235,180,.09)', borderStrong: 'rgba(150,235,180,.17)', sub: '#a3b8a9' },
    { id: 'ambre', label: 'Ambre', rgb: [24, 16, 10], bg: '#0b0603', accent: '#fb923c', border: 'rgba(255,200,150,.10)', borderStrong: 'rgba(255,200,150,.18)', sub: '#bfae9e' },
    { id: 'mono', label: 'Mono', rgb: [18, 18, 18], bg: '#060606', accent: '#e5e5e5', border: 'rgba(255,255,255,.09)', borderStrong: 'rgba(255,255,255,.16)', sub: '#a8a8a8' },
    { id: 'noir', label: 'Noir', rgb: [0, 0, 0], bg: '#000000', accent: '#1ed760', border: 'rgba(255,255,255,.09)', borderStrong: 'rgba(255,255,255,.16)', sub: '#a8a8af' }
  ];
  var LEGACY_THEMES = { aube: 'soir', minuit: 'nuit', ardoise: 'nuit', verre: 'soir', brume: 'soir', oled: 'noir' };

  /* Photos (fichiers dans Fonds\) puis fonds animés (CSS, aucun fichier). */
  var WALLPAPERS = [
    { id: 'montagne', label: 'Montagne' },
    { id: 'nuit', label: 'Nuit' },
    { id: 'brume', label: 'Brume' },
    { id: 'pluie', label: 'Pluie' },
    { id: 'aurore', label: 'Aurore' },
    { id: 'ocean', label: 'Océan' },
    { id: 'dunes', label: 'Dunes' },
    { id: 'mono', label: 'Mono' },
    { id: 'foret', label: 'Forêt' },
    { id: 'lac', label: 'Lac' },
    { id: 'sommet', label: 'Sommet' },
    { id: 'nebuleuse', label: 'Nébuleuse' },
    { id: 'neon', label: 'Néon' },
    { id: 'kyoto', label: 'Kyoto' },
    { id: 'sakura', label: 'Sakura' },
    { id: 'boreale', label: 'Aurore boréale' },
    { id: 'houle', label: 'Houle' },
    { id: 'encre', label: 'Encre' },
    { id: 'aura', label: 'Aura', anim: true },
    { id: 'vagues', label: 'Vagues', anim: true },
    { id: 'voiles', label: 'Voiles', anim: true },
    { id: 'etoiles', label: 'Pluie d\u2019étoiles', anim: true },
    { id: 'grille', label: 'Rétro 3D', anim: true },
    { id: 'orbes', label: 'Orbes', anim: true }
  ];
  var WALLPAPER_BASE = '/portable/fonds/';

  var ACCENTS = ['#1ed760', '#2ee6c8', '#4ea8ff', '#a78bfa', '#ff6bb5', '#ff7a59', '#ffc857'];
  var TOGGLES = [
    { key: 'autoTheme', title: "Thème selon l'heure", desc: 'Océan de 7 h à 19 h, Nuit le reste du temps' },
    { key: 'zen', title: 'Mode Zen', desc: 'Masque la barre latérale et la colonne de droite (Ctrl+Alt+Z)' },
    { key: 'cleanHome', title: 'Accueil épuré', desc: 'Masque pubs, podcasts, onboarding et liens inutiles' },
    { key: 'hideCanvas', title: 'Masquer les Canvas', desc: "Coupe les vidéos et animations d'album" },
    { key: 'compact', title: 'Mode compact', desc: "Moins d'espace, plus de musique à l'écran" },
    { key: 'reduceMotion', title: 'Animations réduites', desc: 'Coupe fonds animés, 3D et transitions' }
  ];
  /* Effets visuels (onglet Effets) */
  var FX_TOGGLES = [
    { key: 'glow', title: "Lueur d'accent", desc: 'Halo coloré autour des panneaux et de l\u2019accueil' },
    { key: 'tilt3d', title: 'Relief 3D', desc: 'Inclinaison au pointeur de l\u2019accueil et de l\u2019aperçu' },
    { key: 'artistTheme', title: "Thème des profils d'artistes", desc: 'Couleurs automatiques selon l\u2019artiste (Werenoi : or et trident)' }
  ];
  /* Formats acceptés par « Ma musique » (mode de téléchargement YouTube) */
  var MEDIA_MODES = [
    { id: 'm4a', label: 'Audio M4A', kind: 'audio', needFfmpeg: false },
    { id: 'mp3-192', label: 'MP3 192 kbps', kind: 'audio', needFfmpeg: true },
    { id: 'mp3-320', label: 'MP3 320 kbps', kind: 'audio', needFfmpeg: true },
    { id: 'mp4-360', label: 'Vidéo MP4 360p', kind: 'video', needFfmpeg: false },
    { id: 'mp4-480', label: 'Vidéo MP4 480p', kind: 'video', needFfmpeg: false },
    { id: 'mp4-720', label: 'Vidéo MP4 720p', kind: 'video', needFfmpeg: false },
    { id: 'mp4-1080', label: 'Vidéo MP4 1080p', kind: 'video', needFfmpeg: true }
  ];
  var MEDIA_EXTS = ['mp3', 'm4a', 'mp4', 'm4v', 'webm', 'ogg', 'oga', 'opus', 'wav', 'flac', 'aac', 'mov'];
  var SUBTOGGLES = [
    { part: 'ads', title: 'Pubs et offres Premium', desc: 'Bannières, cartes pubs, boutons et offres Premium' },
    { part: 'clips', title: 'Clips vidéo', desc: 'Sections, cartes et résultats de clips musicaux' },
    { part: 'concerts', title: 'Concerts et événements', desc: 'Concerts, festivals et billetterie' },
    { part: 'merch', title: 'Merch et marchandise', desc: 'Boutiques et produits dérivés d\u2019artistes' },
    { part: 'podcasts', title: 'Podcasts et livres audio', desc: 'Sections, cartes, onglets et résultats podcasts' },
    { part: 'onboarding', title: 'Onboarding et conseils', desc: '« Pour commencer », checklist 1/5, astuces' },
    { part: 'legal', title: 'Liens d\u2019assistance et légaux', desc: 'Nettoie le pied de la barre latérale' }
  ];
  var SLEEP_CHOICES = [15, 30, 45, 60, 90, 120];
  var SLEEP_FADE_MS = 20000;
  var WALL_ROTATE_CHOICES = [1, 5, 15, 30, 60];
  var MEDIA_SORTS = [
    { id: 'recent', label: 'Ajout récent' },
    { id: 'oldest', label: 'Ajout ancien' },
    { id: 'title', label: 'Titre A–Z' },
    { id: 'artist', label: 'Artiste A–Z' },
    { id: 'duration', label: 'Durée (court → long)' }
  ];
  var ICONS = {
    play: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 1.7a.7.7 0 0 1 1.05-.6l10.9 6.3a.7.7 0 0 1 0 1.2l-10.9 6.3A.7.7 0 0 1 3 14.3z"/></svg>',
    tune: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M1.5 4.5h6M11 4.5h3.5M1.5 11.5h3.5M8.5 11.5h6"/><circle cx="9.2" cy="4.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="6.8" cy="11.5" r="1.7" fill="currentColor" stroke="none"/></svg>',
    spark: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1l1.7 4.6L14.3 7.3 9.7 9 8 13.6 6.3 9 1.7 7.3 6.3 5.6z"/><path d="M13 11l.6 1.6 1.6.6-1.6.6L13 15.4l-.6-1.6-1.6-.6 1.6-.6z" opacity=".7"/></svg>',
    zen: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none"/></svg>',
    clock: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8.5" r="5.5"/><path d="M8 5.5v3.2l2 1.2M5.8 1.5h4.4"/></svg>'
  };
  /* Icônes de l'interface v1.2 (tracés 24×24, courant de couleur hérité). */
  function ic(path, extra) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + path + '</svg>';
  }
  var UI = {
    mark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 14.5v-5M9 18.5v-13M14 15.5v-7M19 13.5v-3"/></svg>',
    look: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none"/>'),
    walls: ic('<rect x="3" y="3.5" width="18" height="17" rx="4"/><path d="M3.5 16.5l4.8-4.8 4 4 3-3 5.2 5.2"/><circle cx="8.4" cy="8.6" r="1.5" fill="currentColor" stroke="none"/>'),
    fx: ic('<path d="M11 3.5l1.9 4.9 4.9 1.9-4.9 1.9L11 17.1l-1.9-4.9-4.9-1.9 4.9-1.9z"/><path d="M18.2 15.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>'),
    tools: ic('<circle cx="12" cy="13.2" r="7.3"/><path d="M12 9.6v3.6l2.4 1.7M9.6 2.8h4.8"/>'),
    presets: ic('<path d="M6.5 3.5h11a1 1 0 0 1 1 1V20.5l-6.5-4-6.5 4V4.5a1 1 0 0 1 1-1z"/><path d="M9.5 8.5h5"/>'),
    music: ic('<path d="M9.5 17.5V5.8l9.5-2.1v11.6"/><circle cx="6.8" cy="17.8" r="2.7"/><circle cx="16.3" cy="15.6" r="2.2"/>'),
    lyrics: ic('<path d="M4.5 5.5h15v10.5h-8.2L7 19.5v-3.5H4.5z"/><path d="M8 9.2h8M8 12.2h5.5"/>'),
    refresh: ic('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2"/>'),
    play: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.8v14.4l11.5-7.2z" fill="currentColor"/></svg>',
    pause: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.4" y="4.8" width="4.1" height="14.4" rx="1.1" fill="currentColor"/><rect x="13.5" y="4.8" width="4.1" height="14.4" rx="1.1" fill="currentColor"/></svg>',
    prev: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5.2" width="2.2" height="13.6" rx="1" fill="currentColor"/><path d="M19.2 5.8v12.4L9.4 12z" fill="currentColor"/></svg>',
    next: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="16.8" y="5.2" width="2.2" height="13.6" rx="1" fill="currentColor"/><path d="M4.8 5.8v12.4L14.6 12z" fill="currentColor"/></svg>',
    shuffle: ic('<path d="M3 7h3.2c4.6 0 6.8 10 11.3 10H21M3 17h3.2c1.7 0 2.9-1.3 4-2.9M14 9.9c1-1.6 2.1-2.9 3.5-2.9H21M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
    repeat: ic('<path d="M4.5 11.5v-1.8A3.2 3.2 0 0 1 7.7 6.5H19.5M16.8 3.8l2.7 2.7-2.7 2.7M19.5 12.5v1.8a3.2 3.2 0 0 1-3.2 3.2H4.5M7.2 20.2l-2.7-2.7 2.7-2.7"/>'),
    x: ic('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    plus: ic('<path d="M12 5.5v13M5.5 12h13"/>'),
    edit: ic('<path d="M4 20h4l10.3-10.3a2.05 2.05 0 0 0-2.9-2.9L5.1 17.1 4 20z"/><path d="M13.8 8.2l2.9 2.9"/>'),
    trash: ic('<path d="M4 7h16M9.5 7V4.6h5V7M6.6 7l.9 13h9l.9-13M10 11.2v5.4M14 11.2v5.4"/>'),
    check: ic('<path d="M5 12.6l4.4 4.4L19 7.4"/>'),
    down: ic('<path d="M12 4.5v10.5M7.8 10.8L12 15l4.2-4.2M5 19.5h14"/>'),
    image: ic('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="9" cy="9" r="1.8"/><path d="M4.5 17.2l4.4-4.4 3.4 3.4 2.5-2.5 4.8 4.8"/>'),
    up: ic('<path d="M6 14.5l6-6 6 6"/>', ' style="width:13px;height:13px"'),
    downSm: ic('<path d="M6 9.5l6 6 6-6"/>', ' style="width:13px;height:13px"')
  };

  /* Filtres « Accueil épuré » (classés par catégorie) */
  var KEEP_LABEL = /wrapped|top titres|top songs|top artists|top albums|récap|recap|bilan annuel|année en musique|year in music|music of the year|best of (?:the )?year|20\d\d (?:wrapped|in music|in review)/i;
  var KEEP_HREF = /wrapped|top-titres|top-songs|year-in-music|recap/i;
  var RX = {
    podcastsLabel: /podcast|épisode|episode|audiobook|livres?[- ]audio|émission|emission/i,
    podcastsType: /^(podcast|podcast vidéo|épisode|episode|livre audio|livres audio|audiobook)\b/i,
    podcastsHref: /(?:^|\/)(show|episode|episodes|audiobook|audiobooks)(?:\/|$)/i,
    clipsLabel: /\bclips?\b|vid[ée]os?|music video|vid[ée]o musicale/i,
    concertsLabel: /concert|festival|billetterie|billets?|tickets?|[ée]v[ée]nements?\b|\bevents?\b|pr[èe]s de chez (?:toi|vous|moi)|near you|live near/i,
    merchLabel: /\bmerch\b|marchandise|boutique|produits? d[ée]riv[ée]s?|\bshop\b/i,
    adsLabel: /premium|abonnement|offre|upsell|annonce|publicit|sponsoris|sponsored|promo(?:tion)?\b|essai gratuit|free trial/i,
    adsHref: /(?:^|\/)(premium|upgrade)(?:\/|$)/i,
    concertsHref: /(?:^|\/)(concert|concerts|festival|festivals)(?:\/|$)/i,
    merchHref: /(?:^|\/)(merch)(?:\/|$)/i,
    clipsHref: /(?:^|\/)(clips?)(?:\/|$)/i,
    onboardingLabel: /pour commencer|get started|onboarding/i
  };
  var ONBOARDING_TEXT = /pour commencer|afficher d['’]autres conseils|show more tips|get started|commencer avec|essayez le mini|try the mini/i;

  /* ------------------------------------------------------------------ */
  /* Petits utilitaires (fonctions pures, exposées pour les tests)       */
  /* ------------------------------------------------------------------ */
  function toInt(v, def) {
    var n = parseInt(v, 10);
    return isNaN(n) ? def : n;
  }

  function clampOpacity(v) {
    var n = toInt(v, DEFAULT_OPACITY);
    if (n < 25) n = 25;
    if (n > 100) n = 100;
    return n;
  }

  function clampRange(v, min, max, def) {
    var n = toInt(v, def);
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
  }

  /* Effets visuels : voile sombre (0–70 %), flou du fond (0–24 px), verre dépoli (0–24 px). */
  function clampWallDim(v) { return clampRange(v, 0, 70, DEFAULT_DIM); }
  function clampWallBlur(v) { return clampRange(v, 0, 24, 0); }
  function clampGlass(v) { return clampRange(v, 0, 24, 0); }
  function clampWallEvery(v) { return clampRange(v, 1, 120, 5); }

  /* Volume du lecteur local pendant le fondu de fin du minuteur (0 à 1). */
  function fadeVolume(volume, remainingMs, windowMs) {
    var base = Math.max(0, Math.min(1, Number(volume) || 0));
    if (!(remainingMs > 0)) return 0;
    var w = (windowMs > 0) ? windowMs : SLEEP_FADE_MS;
    return Math.max(0, Math.min(base, base * (remainingMs / w)));
  }

  function fmtTotalDuration(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    if (h > 0) return h + ' h ' + (m < 10 ? '0' : '') + m;
    if (sec >= 60) return Math.max(1, Math.round(sec / 60)) + ' min';
    return sec + ' s';
  }

  function fmtSize(bytes) {
    bytes = Math.max(0, Number(bytes) || 0);
    if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',') + ' Go';
    if (bytes >= 1024 * 1024) return Math.round(bytes / (1024 * 1024)) + ' Mo';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' Ko';
    return bytes + ' o';
  }

  function normalizeSort(v) {
    for (var i = 0; i < MEDIA_SORTS.length; i++) if (MEDIA_SORTS[i].id === v) return v;
    return 'recent';
  }

  function sortTracks(list, mode) {
    var arr = (Array.isArray(list) ? list.slice() : []);
    var m = normalizeSort(mode);
    function title(t) { return String((t && t.title) || '').toLowerCase(); }
    function artist(t) { return String((t && t.artist) || '').toLowerCase(); }
    arr.sort(function (a, b) {
      if (m === 'title') return title(a).localeCompare(title(b), 'fr') || (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0);
      if (m === 'artist') return artist(a).localeCompare(artist(b), 'fr') || title(a).localeCompare(title(b), 'fr');
      if (m === 'duration') return (Number(a.duration) || 0) - (Number(b.duration) || 0) || title(a).localeCompare(title(b), 'fr');
      if (m === 'oldest') return (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0) || title(a).localeCompare(title(b), 'fr');
      return (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0) || title(a).localeCompare(title(b), 'fr');
    });
    return arr;
  }

  function libraryStats(list) {
    var out = { count: 0, duration: 0, size: 0 };
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      out.count++;
      out.duration += Number(list[i] && list[i].duration) || 0;
      out.size += Number(list[i] && list[i].size) || 0;
    }
    return out;
  }

  /* Durée d'un morceau au format m:ss (ou h:mm:ss au-delà d'une heure). */
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function cleanTrackText(v, max) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  /* Saisie « Ma musique » : URL (YouTube & co.) ou simple nom à rechercher. */
  function parseMusicInput(input) {
    var raw = String(input == null ? '' : input).trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return { type: 'url', source: 'url', value: raw };
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|soundcloud\.com|vimeo\.com|dailymotion\.com|twitch\.tv|bandcamp\.com)\//i.test(raw)) {
      return { type: 'url', source: 'url', value: 'https://' + raw };
    }
    return { type: 'search', source: 'search', value: raw.slice(0, 160) };
  }

  function cleanPlaylistName(v) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  }

  /* Structure des playlists locales (localStorage) : { version: 1, playlists: [{ id, name, trackIds }] }. */
  function sanitizePlaylists(raw) {
    var out = [], seen = {}, count = 0;
    var list = (raw && Array.isArray(raw.playlists)) ? raw.playlists : (Array.isArray(raw) ? raw : []);
    for (var i = 0; i < list.length && out.length < 60; i++) {
      var p = list[i];
      if (!p || typeof p !== 'object') continue;
      var name = cleanPlaylistName(p.name) || ('Playlist ' + (out.length + 1));
      var id = String(p.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || ('pl' + (++count));
      while (seen[id]) id = 'pl' + (++count);
      seen[id] = true;
      var ids = [], idsSeen = {};
      var src = Array.isArray(p.trackIds) ? p.trackIds : [];
      for (var j = 0; j < src.length && ids.length < 500; j++) {
        var t = String(src[j] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        if (!t || idsSeen[t]) continue;
        idsSeen[t] = true;
        ids.push(t);
      }
      out.push({ id: id, name: name, trackIds: ids });
    }
    return { version: 1, playlists: out };
  }

  /* Modes de téléchargement disponibles selon la présence de ffmpeg. */
  function mediaModes(hasFfmpeg) {
    var out = [];
    for (var i = 0; i < MEDIA_MODES.length; i++) {
      if (MEDIA_MODES[i].needFfmpeg && !hasFfmpeg) continue;
      out.push(MEDIA_MODES[i].id);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* v1.5 : fonctions pures (recherche, M3U, sauvegarde auto, versions)  */
  /* ------------------------------------------------------------------ */

  /* Normalise les résultats renvoyés par /search : { query, items: [{ id, title, channel, duration, url }] }. */
  function normalizeSearchResults(raw, query) {
    var out = [];
    var list = (raw && Array.isArray(raw.results)) ? raw.results : (Array.isArray(raw) ? raw : []);
    for (var i = 0; i < list.length && out.length < 8; i++) {
      var r = list[i];
      if (!r || typeof r !== 'object') continue;
      var id = String(r.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
      var title = cleanTrackText(r.title, 160);
      if (id.length < 6 || !title) continue;
      var url = String(r.url || '');
      if (!/^https?:\/\//i.test(url)) url = 'https://www.youtube.com/watch?v=' + id;
      out.push({
        id: id, title: title,
        channel: cleanTrackText(r.channel || '', 80),
        duration: Math.max(0, Number(r.duration) || 0),
        url: url
      });
    }
    return { query: cleanTrackText(query || '', 160), items: out };
  }

  /* M3U : export / import de playlists locales. */
  function m3uSafeLine(v) {
    return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim();
  }

  function buildM3U(playlist, tracks) {
    var pl = playlist || {};
    var list = Array.isArray(tracks) ? tracks : [];
    var byId = {};
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) byId[list[i].id] = list[i];
    var lines = ['#EXTM3U'];
    if (m3uSafeLine(pl.name)) lines.push('#PLAYLIST:' + m3uSafeLine(pl.name));
    var ids = Array.isArray(pl.trackIds) ? pl.trackIds : [];
    for (var j = 0; j < ids.length; j++) {
      var t = byId[ids[j]];
      if (!t) continue;
      var display = t.artist ? (m3uSafeLine(t.artist) + ' - ' + m3uSafeLine(t.title)) : m3uSafeLine(t.title);
      lines.push('#EXTINF:' + Math.max(0, Math.round(Number(t.duration) || 0)) + ',' + display);
      lines.push('#SP-PORTABLE-ID:' + t.id);
      var ext = String(t.ext || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
      lines.push('Data/LocalMusic/files/' + t.id + (ext ? '.' + ext : ''));
    }
    return lines.join('\n') + '\n';
  }

  function parseM3U(text) {
    var out = { name: '', entries: [] };
    var lines = String(text == null ? '' : text).replace(/^\uFEFF/, '').split(/\r?\n/);
    var cur = null;
    function pushCur() { if (cur && (cur.id || cur.location || cur.title)) out.entries.push(cur); cur = null; }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (line.charAt(0) === '#') {
        if (/^#EXTM3U\b/i.test(line)) continue;
        if (/^#PLAYLIST:/i.test(line)) { out.name = cleanPlaylistName(line.slice(10).trim().replace(/^"|"$/g, '')); continue; }
        if (/^#EXTINF:/i.test(line)) {
          pushCur();
          cur = { id: '', title: '', artist: '', duration: 0, location: '' };
          var rest = line.slice(8);
          var comma = rest.indexOf(',');
          if (comma >= 0) {
            cur.duration = Math.max(0, toInt(rest.slice(0, comma).split(/\s+/)[0], 0));
            var disp = rest.slice(comma + 1).trim();
            var dash = disp.indexOf(' - ');
            if (dash > 0) { cur.artist = disp.slice(0, dash).trim(); cur.title = disp.slice(dash + 3).trim(); }
            else cur.title = disp;
          }
          continue;
        }
        if (/^#SP-PORTABLE-ID:/i.test(line)) {
          if (!cur) cur = { id: '', title: '', artist: '', duration: 0, location: '' };
          cur.id = line.slice(16).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
          continue;
        }
        continue;
      }
      if (!cur) cur = { id: '', title: '', artist: '', duration: 0, location: '' };
      cur.location = line;
      pushCur();
    }
    pushCur();
    if (out.entries.length > 500) out.entries = out.entries.slice(0, 500);
    return out;
  }

  function m3uLocateTrack(entry, tracks) {
    var list = Array.isArray(tracks) ? tracks : [];
    var i;
    if (entry && entry.id) { for (i = 0; i < list.length; i++) if (list[i] && list[i].id === entry.id) return list[i]; }
    var wantTitle = normalizeArtistName(entry && entry.title || '');
    var wantArtist = normalizeArtistName(entry && entry.artist || '');
    if (wantTitle) {
      for (i = 0; i < list.length; i++) {
        if (!list[i]) continue;
        var tt = normalizeArtistName(list[i].title || ''), aa = normalizeArtistName(list[i].artist || '');
        if (tt === wantTitle && (!wantArtist || aa === wantArtist)) return list[i];
      }
    }
    // Repli : nom de fichier (sans extension) identique à l'identifiant ou au titre.
    var loc = String(entry && entry.location || '').split(/[\\/]/).pop().replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase();
    if (loc) {
      for (i = 0; i < list.length; i++) {
        if (!list[i]) continue;
        if (String(list[i].id || '').toLowerCase() === loc) return list[i];
        if (normalizeArtistName(list[i].title || '') === normalizeArtistName(loc)) return list[i];
      }
    }
    return null;
  }

  /* Associe les entrées d'un M3U importé aux morceaux de la bibliothèque. */
  function matchM3U(parsed, tracks) {
    var list = Array.isArray(tracks) ? tracks : [];
    var p = parsed || {};
    var ids = [], seen = {}, missing = 0;
    var entries = Array.isArray(p.entries) ? p.entries : [];
    for (var i = 0; i < entries.length; i++) {
      var t = m3uLocateTrack(entries[i], list);
      if (!t) { missing++; continue; }
      if (seen[t.id]) continue;
      seen[t.id] = true;
      ids.push(t.id);
      if (ids.length >= 500) break;
    }
    return { name: cleanPlaylistName(p.name || ''), trackIds: ids, missing: missing };
  }

  /* Sauvegarde automatique dans Data\Backups (rotation des fichiers auto-). */
  var AUTO_BACKUP_DAYS = [1, 7, 30];
  function normalizeAutoBackup(raw) {
    raw = (raw && typeof raw === 'object') ? raw : {};
    var days = toInt(raw.everyDays, 7);
    if (AUTO_BACKUP_DAYS.indexOf(days) < 0) days = 7;
    return {
      enabled: raw.enabled !== false,
      everyDays: days,
      lastAt: Math.max(0, Number(raw.lastAt) || 0),
      lastName: typeof raw.lastName === 'string' ? raw.lastName.slice(0, 80) : ''
    };
  }
  function autoBackupDue(prefs, nowMs) {
    var p = normalizeAutoBackup(prefs);
    if (!p.enabled) return false;
    var now = Number(nowMs) || 0;
    if (!(p.lastAt > 0)) return true;
    return now - p.lastAt >= p.everyDays * 86400000;
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function autoBackupFilename(date, kind) {
    var d = date || new Date();
    return (kind === 'manuel' ? 'manuel-' : 'auto-') + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()) + '.json';
  }
  function rotateBackupNames(names, maxAuto) {
    var max = Math.max(1, toInt(maxAuto, 12));
    var autos = (Array.isArray(names) ? names : []).filter(function (n) { return /^auto-\d{8}-\d{6}(?:-\d+)?\.json$/i.test(String(n || '')); });
    autos.sort(function (a, b) { return String(b).toLowerCase().localeCompare(String(a).toLowerCase()); });
    return autos.slice(max);
  }

  /* Versions : compare « 1.5.0 » et « v1.5 » ; détecte une release plus récente. */
  function versionParts(v) {
    var s = String(v == null ? '' : v).trim().replace(/^v/i, '');
    var m = s.match(/\d+/g);
    return m ? m.map(function (x) { return parseInt(x, 10) || 0; }) : [0];
  }
  function compareVersions(a, b) {
    var pa = versionParts(a), pb = versionParts(b), n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = i < pa.length ? pa[i] : 0, y = i < pb.length ? pb[i] : 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }
  function normalizeRelease(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var latest = String(raw.latest || raw.tag || '').replace(/^v/i, '').trim();
    if (!/^\d+(?:\.\d+)*$/.test(latest)) return null;
    var url = String(raw.url || '');
    if (!/^https:\/\/github\.com\/Code80123\/spotify-portable/i.test(url)) url = 'https://github.com/Code80123/spotify-portable/releases';
    return {
      tag: String(raw.tag || ('v' + latest)).slice(0, 40),
      latest: latest,
      url: url,
      name: cleanTrackText(raw.name || '', 120),
      publishedAt: cleanTrackText(raw.publishedAt || '', 40),
      notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 6000) : ''
    };
  }
  function spotifyVersionLabel(cfgSpotify, userAgent) {
    var v = String(cfgSpotify || '').trim();
    if (v) return v;
    var m = String(userAgent || '').match(/Spotify\/([0-9]+(?:\.[0-9]+)*)/i);
    return m ? m[1] : '';
  }

  function normalizeHex(v) {
    if (typeof v !== 'string') return null;
    v = v.trim().toLowerCase();
    if (!v) return null;
    if (v.charAt(0) !== '#') v = '#' + v;
    if (v.length === 4) v = '#' + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2) + v.charAt(3) + v.charAt(3);
    return /^#[0-9a-f]{6}$/.test(v) ? v : null;
  }

  function themeById(id) {
    id = String(id || '').trim().toLowerCase();
    if (LEGACY_THEMES[id]) id = LEGACY_THEMES[id];
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }

  function normalizeTheme(v) {
    return themeById(v).id;
  }

  function wallpaperById(id) {
    for (var i = 0; i < WALLPAPERS.length; i++) if (WALLPAPERS[i].id === id) return WALLPAPERS[i];
    return null;
  }

  function normalizeWallpaper(v) {
    v = String(v || '').trim().toLowerCase();
    if (v === 'none' || v === 'custom') return v;
    return wallpaperById(v) ? v : DEFAULT_WALLPAPER;
  }

  function normalizeCleanParts(v, fallback) {
    fallback = fallback || DEFAULTS.cleanParts;
    var out = {};
    // Migration douce : les réglages v1.4 n'avaient que « ads » pour pubs + clips + concerts + merch.
    var legacyAds = (v && typeof v.ads === 'boolean') ? v.ads : null;
    for (var i = 0; i < CLEAN_PARTS.length; i++) {
      var k = CLEAN_PARTS[i];
      if (v && typeof v[k] === 'boolean') out[k] = v[k];
      else if (legacyAds !== null && (k === 'clips' || k === 'concerts' || k === 'merch')) out[k] = legacyAds;
      else out[k] = !!fallback[k];
    }
    return out;
  }

  function cloneCleanParts(p) {
    return normalizeCleanParts(p || DEFAULTS.cleanParts, DEFAULTS.cleanParts);
  }

  function cleanPseudoLive(v) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24);
  }

  function cleanPseudoFinal(v) {
    v = cleanPseudoLive(v).replace(/\s+/g, ' ').trim();
    return v || DEFAULTS.pseudo;
  }

  function cleanPresetName(v) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
  }

  function hexToRgb(hex) {
    hex = normalizeHex(hex) || DEFAULTS.accent;
    return {
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16)
    };
  }

  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + (Math.round(a * 1000) / 1000) + ')';
  }

  function inkFor(rgb) {
    function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
    return L > 0.42 ? '#08120b' : '#ffffff';
  }

  function prefersSystemReduce() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  /* Année du Wrapped le plus récent : celle de l'année en cours à partir de novembre,
     sinon celle de l'année précédente (déc. 2026 → 2026, janv.–oct. 2027 → 2026, déc. 2027 → 2027).
     Fonctionne automatiquement pour 2026, 2027, 2028… sans rien modifier. */
  function wrappedInfo(d) {
    var now = d || new Date();
    var y = now.getFullYear();
    var m = now.getMonth();
    return {
      year: m >= 10 ? y : y - 1,
      inSeason: m >= 10 || m === 0,
      month: m
    };
  }

  /* Thème automatique : Océan le jour (7 h–19 h), Nuit le reste du temps. */
  function autoThemeId(d) {
    var h = (d || new Date()).getHours();
    return (h >= AUTO_DAY_START && h < AUTO_DAY_END) ? AUTO_DAY_THEME : AUTO_NIGHT_THEME;
  }

  /* Thème automatique des profils d'artiste : Werenoi a l'or et le trident,
     les autres artistes reçoivent une palette déterministe tirée de leur nom. */
  var ARTIST_SPECIALS = [
    {
      id: 'werenoi', match: /^werenoi(?:$|[\s\-_.'])/i,
      accent: '#ffc72c', rgb: [255, 199, 44],
      panelRgb: [26, 19, 5], bg: '#0a0702', border: 'rgba(255, 205, 90, .13)', borderStrong: 'rgba(255, 205, 90, .24)',
      sub: '#c9bb98', emblem: 'trident'
    }
  ];
  var ARTIST_PALETTE = [
    { accent: '#ffc857', rgb: [255, 200, 87], panelRgb: [24, 18, 6], bg: '#090602', border: 'rgba(255, 210, 110, .11)', borderStrong: 'rgba(255, 210, 110, .20)', sub: '#c9bfa4' },
    { accent: '#ff8a5c', rgb: [255, 138, 92], panelRgb: [26, 13, 8], bg: '#0b0504', border: 'rgba(255, 170, 130, .11)', borderStrong: 'rgba(255, 170, 130, .20)', sub: '#cbb3a6' },
    { accent: '#ff6bb5', rgb: [255, 107, 181], panelRgb: [24, 10, 19], bg: '#0a0408', border: 'rgba(255, 150, 205, .11)', borderStrong: 'rgba(255, 150, 205, .20)', sub: '#c9aebd' },
    { accent: '#b58cff', rgb: [181, 140, 255], panelRgb: [16, 11, 28], bg: '#07050f', border: 'rgba(195, 165, 255, .12)', borderStrong: 'rgba(195, 165, 255, .21)', sub: '#b6aecb' },
    { accent: '#6aa9ff', rgb: [106, 169, 255], panelRgb: [9, 15, 27], bg: '#04070e', border: 'rgba(140, 185, 255, .11)', borderStrong: 'rgba(140, 185, 255, .20)', sub: '#a9b6cc' },
    { accent: '#2ee6c8', rgb: [46, 230, 200], panelRgb: [6, 20, 19], bg: '#020a09', border: 'rgba(110, 230, 215, .11)', borderStrong: 'rgba(110, 230, 215, .20)', sub: '#a5c7c2' },
    { accent: '#5ee07a', rgb: [94, 224, 122], panelRgb: [8, 20, 11], bg: '#030a05', border: 'rgba(130, 230, 150, .10)', borderStrong: 'rgba(130, 230, 150, .19)', sub: '#a9c2ad' },
    { accent: '#e6e0d2', rgb: [230, 224, 210], panelRgb: [18, 17, 15], bg: '#080706', border: 'rgba(230, 224, 210, .10)', borderStrong: 'rgba(230, 224, 210, .18)', sub: '#bcb8ae' }
  ];

  function normalizeArtistName(v) {
    var s = String(v == null ? '' : v);
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { }
    return s.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function hashString(v) {
    var h = 0, s = String(v || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }

  /* Renvoie le thème auto d'un artiste (ou null si le nom est vide). */
  function artistThemeFor(name) {
    var label = String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, 80);
    var key = normalizeArtistName(label);
    if (!key) return null;
    var i, a = null;
    for (i = 0; i < ARTIST_SPECIALS.length; i++) {
      if (ARTIST_SPECIALS[i].match.test(key)) { a = ARTIST_SPECIALS[i]; break; }
    }
    var idx = hashString(key) % ARTIST_PALETTE.length;
    if (!a) a = ARTIST_PALETTE[idx];
    var rgb = { r: a.rgb[0], g: a.rgb[1], b: a.rgb[2] };
    return {
      id: a.id || ('auto-' + idx),
      label: label,
      accent: a.accent,
      rgb: rgb,
      ink: inkFor(rgb),
      panelRgb: a.panelRgb.slice(),
      bg: a.bg,
      border: a.border,
      borderStrong: a.borderStrong,
      sub: a.sub,
      emblem: a.emblem || ''
    };
  }

  /* Nom de l'artiste affiché sur la page « artiste » courante (vide sinon). */
  function currentArtistName() {
    try {
      var page = document.querySelector('#main-view [data-testid="artist-page"]');
      if (!page) return '';
      var h = page.querySelector('[data-testid="entityTitle"] h1, [data-testid="adaptiveEntityTitle"], h1');
      return h ? String(h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    } catch (e) { return ''; }
  }

  function activeArtistTheme() {
    if (state.artistTheme === false) return null;
    var name = currentArtistName();
    return name ? artistThemeFor(name) : null;
  }

  function fmtRemaining(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function classifyLabel(label) {
    label = String(label || '');
    if (RX.podcastsLabel.test(label)) return 'podcasts';
    if (RX.onboardingLabel.test(label)) return 'onboarding';
    if (RX.concertsLabel.test(label)) return 'concerts';
    if (RX.merchLabel.test(label)) return 'merch';
    if (RX.clipsLabel.test(label)) return 'clips';
    if (RX.adsLabel.test(label)) return 'ads';
    return null;
  }

  /* Catégorie d'un lien (href) : podcasts, concerts, merch, clips ou ads (null sinon). */
  function classifyHref(href) {
    var path = String(href || '').split('?')[0].split('#')[0];
    if (!path) return null;
    if (RX.podcastsHref.test(path)) return 'podcasts';
    if (RX.concertsHref.test(path)) return 'concerts';
    if (RX.merchHref.test(path)) return 'merch';
    if (RX.clipsHref.test(path)) return 'clips';
    if (RX.adsHref.test(path)) return 'ads';
    return null;
  }

  /* Anti-pub : la barre « En cours de lecture » expose data-testadtype="ad-type-ad"
     quand une publicité audio/vidéo est diffusée (attribut posé par Spotify). */
  function isAdBarAttr(v) {
    return String(v || '').toLowerCase() === 'ad-type-ad';
  }

  function fmtAdHits(n) {
    var k = toInt(n, 0);
    if (k < 0) k = 0;
    return k <= 1 ? k + ' pub interceptée' : k + ' pubs interceptées';
  }

  function sanitizePresetSettings(raw) {
    raw = (raw && typeof raw === 'object') ? raw : {};
    return {
      accent: normalizeHex(raw.accent) || DEFAULTS.accent,
      background: normalizeTheme(raw.background),
      compact: raw.compact === true,
      reduceMotion: raw.reduceMotion !== false,
      hideCanvas: raw.hideCanvas !== false,
      cleanHome: raw.cleanHome !== false,
      cleanParts: normalizeCleanParts(raw.cleanParts, DEFAULTS.cleanParts),
      wallpaper: normalizeWallpaper(raw.wallpaper),
      panelOpacity: clampOpacity(raw.panelOpacity !== undefined ? raw.panelOpacity : DEFAULTS.panelOpacity),
      wallDim: clampWallDim(raw.wallDim !== undefined ? raw.wallDim : DEFAULTS.wallDim),
      wallBlur: clampWallBlur(raw.wallBlur !== undefined ? raw.wallBlur : DEFAULTS.wallBlur),
      glass: clampGlass(raw.glass !== undefined ? raw.glass : DEFAULTS.glass),
      glow: raw.glow !== false,
      tilt3d: raw.tilt3d !== false,
      autoTheme: raw.autoTheme === true,
      artistTheme: raw.artistTheme !== false,
      zen: raw.zen === true
    };
  }

  var BOOL_KEYS = { compact: 1, reduceMotion: 1, hideCanvas: 1, cleanHome: 1, glow: 1, tilt3d: 1, autoTheme: 1, artistTheme: 1, zen: 1, wallRotate: 1, wallShuffle: 1, sleepFade: 1 };

  function pickConfig(src) {
    src = src || {};
    var o = {};
    for (var i = 0; i < CONFIG_KEYS.length; i++) {
      var k = CONFIG_KEYS[i];
      if (k === 'cleanParts') o.cleanParts = cloneCleanParts(src.cleanParts);
      else if (BOOL_KEYS[k]) o[k] = (src[k] === undefined) ? DEFAULTS[k] : (src[k] === true);
      else o[k] = (src[k] === undefined) ? DEFAULTS[k] : src[k];
    }
    return o;
  }

  /* ------------------------------------------------------------------ */
  /* État                                                                */
  /* ------------------------------------------------------------------ */
  var launcherCfg = readLauncherConfig();
  var state = loadState();
  var sleep = loadSleep();
  var sleepNote = '';
  var sleepTick = null;
  var wallTimer = null;
  var wallTimerSig = '';
  var els = {};
  var observer = null;
  var observedTarget = null;
  var ensureTimer = null;
  var filterTimer = null;
  var filterIdlePending = false;
  var adGuardTimer = null;
  var panelOpen = false;
  var lastFocused = null;
  var presetSig = null;
  var lastAppliedAuto = null;
  var lastArtistSig = null;

  function readLauncherConfig() {
    var c = (window.SPOTIFY_PORTABLE_CONFIG && typeof window.SPOTIFY_PORTABLE_CONFIG === 'object') ? window.SPOTIFY_PORTABLE_CONFIG : {};
    return {
      rev: toInt(c.launcherRev, 0),
      pseudo: cleanPseudoFinal(c.pseudo),
      accent: normalizeHex(c.accent) || DEFAULTS.accent,
      background: normalizeTheme(c.background),
      compact: c.compact === true,
      reduceMotion: ('reduceMotion' in c) ? (c.reduceMotion !== false) : prefersSystemReduce(),
      hideCanvas: c.hideCanvas !== false,
      cleanHome: c.cleanHome !== false,
      wallpaper: normalizeWallpaper(c.wallpaper),
      panelOpacity: clampOpacity(c.panelOpacity),
      memoryMode: c.memoryMode !== false,
      mediaPort: toInt(c.mediaPort, 0),
      mediaToken: typeof c.mediaToken === 'string' ? c.mediaToken : '',
      launcherVersion: typeof c.launcherVersion === 'string' ? c.launcherVersion : '',
      serverVersion: typeof c.serverVersion === 'string' ? c.serverVersion : '',
      spotifyVersion: typeof c.spotifyVersion === 'string' ? c.spotifyVersion : '',
      spaRepaired: c.spaRepaired === true
    };
  }

  var NEWS = [
    ['Paroles', 'Le bouton « Paroles » affiche les paroles du morceau en cours, synchronisées quand elles le sont : lecteur « Ma musique », fichier .lrc/.txt, tags du morceau ou LRCLIB.'],
    ['Barre « Ma musique » repensée', 'Le lecteur local remplace la barre Spotify en bas de la fenêtre : plate, sans dégradé, avec les contrôles au centre.'],
    ['Anti-pause Discord', 'En appel vocal Discord, Spotify reprend automatiquement la lecture après la pause automatique des 30 s.'],
    ['Mise à jour GitHub', 'Une bannière « Mettre à jour » apparaît dès qu\u2019une version plus récente est publiée sur GitHub (vérifiée au lancement).'],
    ['Auto-réparation', 'Si une mise à jour de Spotify remplace xpui.spa, la version patchée du paquet est restaurée au lancement et une alerte s\u2019affiche ici.'],
    ['Recherche YouTube', 'Tape un nom de titre : choisis parmi 5 résultats (titre, durée, vignette) avant de télécharger.'],
    ['File d\u2019attente', 'Ajoute plusieurs liens ou titres d\u2019affilée : chaque téléchargement attend son tour et s\u2019annule individuellement.'],
    ['Import par dossier', 'Importe des dossiers entiers (ou dépose-les) : titre, artiste et pochette sont lus dans les tags MP3, M4A et FLAC.'],
    ['Playlists M3U', 'Exporte et importe tes playlists locales au format .m3u.'],
    ['Sauvegarde automatique', 'Copies JSON planifiées dans Data\\Backups, avec rotation des 12 dernières sauvegardes automatiques.'],
    ['Entretien & mises à jour', 'Vide le cache ou ouvre le dossier depuis le panneau, mets à jour yt-dlp en un clic et vérifie la dernière version du portable.'],
    ['Accueil épuré plus fin', 'Clips vidéo, concerts et merch se règlent séparément des publicités et offres Premium.']
  ];

  function applyKnown(target, src) {
    if (!src || typeof src !== 'object') return target;
    if (typeof src.pseudo === 'string') target.pseudo = cleanPseudoLive(src.pseudo);
    var hx = normalizeHex(src.accent); if (hx) target.accent = hx;
    if (src.background) target.background = normalizeTheme(src.background);
    if (typeof src.compact === 'boolean') target.compact = src.compact;
    if (typeof src.reduceMotion === 'boolean') target.reduceMotion = src.reduceMotion;
    if (typeof src.hideCanvas === 'boolean') target.hideCanvas = src.hideCanvas;
    if (typeof src.cleanHome === 'boolean') target.cleanHome = src.cleanHome;
    if (src.cleanParts && typeof src.cleanParts === 'object') target.cleanParts = normalizeCleanParts(src.cleanParts, target.cleanParts);
    if (typeof src.wallpaper === 'string') target.wallpaper = normalizeWallpaper(src.wallpaper);
    if (src.panelOpacity !== undefined) target.panelOpacity = clampOpacity(src.panelOpacity);
    if (src.wallDim !== undefined) target.wallDim = clampWallDim(src.wallDim);
    if (src.wallBlur !== undefined) target.wallBlur = clampWallBlur(src.wallBlur);
    if (src.glass !== undefined) target.glass = clampGlass(src.glass);
    if (typeof src.glow === 'boolean') target.glow = src.glow;
    if (typeof src.tilt3d === 'boolean') target.tilt3d = src.tilt3d;
    if (typeof src.autoTheme === 'boolean') target.autoTheme = src.autoTheme;
    if (typeof src.artistTheme === 'boolean') target.artistTheme = src.artistTheme;
    if (typeof src.zen === 'boolean') target.zen = src.zen;
    if (typeof src.wallRotate === 'boolean') target.wallRotate = src.wallRotate;
    if (src.wallEvery !== undefined) target.wallEvery = clampWallEvery(src.wallEvery);
    if (typeof src.wallShuffle === 'boolean') target.wallShuffle = src.wallShuffle;
    if (typeof src.sleepFade === 'boolean') target.sleepFade = src.sleepFade;
    return target;
  }

  function loadState() {
    var base = pickConfig(launcherCfg);
    var stored = null, lastBase = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null');
      if (!stored) {
        var old = JSON.parse(window.localStorage.getItem(LEGACY_STORE_KEY) || 'null');
        if (old && typeof old === 'object' && toInt(old.rev, -1) === launcherCfg.rev) stored = old;
      }
      lastBase = JSON.parse(window.localStorage.getItem(LAST_BASE_KEY) || 'null');
    } catch (e) { stored = null; }
    var next = pickConfig(base);
    if (stored && typeof stored === 'object') {
      if (toInt(stored.rev, -1) === launcherCfg.rev) {
        // Même révision du lanceur : les réglages de l'application priment.
        applyKnown(next, stored);
      } else if (lastBase && typeof lastBase === 'object') {
        // Le lanceur a enregistré de nouveaux réglages : seuls les champs qu'il a
        // réellement modifiés écrasent ceux de l'application, le reste est conservé.
        applyKnown(next, stored);
        for (var i = 0; i < SHARED_KEYS.length; i++) {
          var k = SHARED_KEYS[i];
          if (String(lastBase[k]) !== String(base[k])) next[k] = base[k];
        }
        if (!next.pseudo && base.pseudo) next.pseudo = base.pseudo;
      }
    }
    next.rev = launcherCfg.rev;
    state = next;
    saveState();
    try { window.localStorage.setItem(LAST_BASE_KEY, JSON.stringify(pickConfig(base))); } catch (e2) { }
    return next;
  }

  function saveState() {
    try {
      var o = pickConfig(state);
      o.rev = launcherCfg.rev;
      window.localStorage.setItem(STORE_KEY, JSON.stringify(o));
    } catch (e) { /* stockage indisponible : on continue sans persistance */ }
  }

  function customWallpaper() {
    try {
      var v = window.localStorage.getItem(CUSTOM_WALLPAPER_KEY);
      return (typeof v === 'string' && v.indexOf('data:image/') === 0) ? v : null;
    } catch (e) { return null; }
  }

  function saveCustomWallpaper(dataUrl) {
    try {
      window.localStorage.setItem(CUSTOM_WALLPAPER_KEY, dataUrl);
      return true;
    } catch (e) { return false; }
  }

  function resolveWallpaper() {
    if (state.wallpaper === 'custom') {
      var c = customWallpaper();
      return c ? { url: c, id: 'custom' } : { url: null, id: 'none' };
    }
    if (state.wallpaper === 'none') return { url: null, id: 'none' };
    var w = wallpaperById(state.wallpaper);
    if (w && w.anim) return { url: null, id: w.id, anim: true };
    return { url: WALLPAPER_BASE + state.wallpaper + '.jpg', id: state.wallpaper };
  }

  function displayPseudo() {
    var p = String(state.pseudo || '').replace(/\s+/g, ' ').trim();
    return p || DEFAULTS.pseudo;
  }

  function initialOf() {
    var p = displayPseudo();
    var ch = '';
    try { ch = Array.from(p)[0] || 'M'; } catch (e) { ch = p.charAt(0) || 'M'; }
    return ch.toUpperCase();
  }

  function greetingWord() {
    var h = new Date().getHours();
    if (h < 6) return 'Bonne nuit';
    if (h < 18) return 'Bonjour';
    return 'Bonsoir';
  }

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function stop(e) { e.stopPropagation(); }

  /* ------------------------------------------------------------------ */
  /* Préréglages (stockage local)                                        */
  /* ------------------------------------------------------------------ */
  function loadPresets() {
    var list = [];
    try {
      var raw = JSON.parse(window.localStorage.getItem(PRESETS_KEY) || '[]');
      if (raw && !Array.isArray(raw) && Array.isArray(raw.presets)) raw = raw.presets;
      if (Array.isArray(raw)) {
        for (var i = 0; i < raw.length && list.length < 40; i++) {
          var p = raw[i];
          if (!p || typeof p !== 'object') continue;
          var name = cleanPresetName(p.name);
          if (!name) continue;
          var settings = (p.settings && typeof p.settings === 'object') ? p.settings : p;
          list.push({ name: name, settings: sanitizePresetSettings(settings) });
        }
      }
    } catch (e) { list = []; }
    return list;
  }

  function savePresets(list) {
    try {
      window.localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  }

  function capturePresetSettings() {
    var o = {};
    for (var i = 0; i < PRESET_KEYS.length; i++) {
      var k = PRESET_KEYS[i];
      o[k] = (k === 'cleanParts') ? cloneCleanParts(state.cleanParts) : state[k];
    }
    return sanitizePresetSettings(o);
  }

  function exportPresetsPayload() {
    return {
      app: 'Spotify Portable',
      version: 1,
      exportedAt: new Date().toISOString(),
      presets: loadPresets()
    };
  }

  function applyPresetSettings(raw) {
    var s = sanitizePresetSettings(raw);
    state.accent = s.accent;
    state.background = s.background;
    state.compact = s.compact;
    state.reduceMotion = s.reduceMotion;
    state.hideCanvas = s.hideCanvas;
    state.cleanHome = s.cleanHome;
    state.cleanParts = cloneCleanParts(s.cleanParts);
    state.wallpaper = (s.wallpaper === 'custom' && !customWallpaper()) ? 'none' : s.wallpaper;
    state.panelOpacity = s.panelOpacity;
    state.wallDim = s.wallDim;
    state.wallBlur = s.wallBlur;
    state.glass = s.glass;
    state.glow = s.glow;
    state.tilt3d = s.tilt3d;
    state.autoTheme = s.autoTheme;
    state.artistTheme = s.artistTheme;
    state.zen = s.zen;
    saveState();
    unhideAll();
    applyAll();
  }

  /* ------------------------------------------------------------------ */
  /* Thème + fond d'écran + opacité                                      */
  /* ------------------------------------------------------------------ */
  function effectiveThemeId() {
    return state.autoTheme ? autoThemeId() : state.background;
  }

  function applyTheme() {
    var root = document.documentElement;
    if (!root) return;
    var baseTheme = themeById(effectiveThemeId());
    var artist = activeArtistTheme();
    lastArtistSig = artist ? (artist.id + '|' + artist.label) : '';
    var t = artist ? {
      id: artist.id, rgb: artist.panelRgb, bg: artist.bg,
      border: artist.border, borderStrong: artist.borderStrong, sub: artist.sub
    } : baseTheme;
    var accent = artist ? artist.accent : state.accent;
    var op = 0.10 + (clampOpacity(state.panelOpacity) / 100) * 0.50;
    var rgb = artist ? artist.rgb : hexToRgb(accent);
    var ink = artist ? artist.ink : inkFor(rgb);
    lastAppliedAuto = state.autoTheme ? baseTheme.id : null;

    root.style.setProperty('--sp-accent', accent);
    root.style.setProperty('--sp-accent-rgb', rgb.r + ', ' + rgb.g + ', ' + rgb.b);
    root.style.setProperty('--sp-accent-ink', ink);
    root.style.setProperty('--sp-bg', t.bg);
    root.style.setProperty('--sp-op', String(op));
    root.style.setProperty('--sp-panel', rgba(t.rgb, op));
    root.style.setProperty('--sp-panel-2', rgba(t.rgb, Math.min(0.9, op + 0.08)));
    root.style.setProperty('--sp-panel-3', rgba(t.rgb, Math.min(0.95, op + 0.16)));
    root.style.setProperty('--sp-border', t.border);
    root.style.setProperty('--sp-border-strong', t.borderStrong);
    root.style.setProperty('--sp-sub', t.sub);
    root.style.setProperty('--sp-text', '#f5f5f7');
    root.style.setProperty('--sp-wallpaper-dim', String(Math.round(clampWallDim(state.wallDim)) / 100));
    root.style.setProperty('--sp-wall-blur', clampWallBlur(state.wallBlur) + 'px');
    root.style.setProperty('--sp-glass', clampGlass(state.glass) + 'px');
    root.style.setProperty('--sp-panel-rgb', t.rgb[0] + ', ' + t.rgb[1] + ', ' + t.rgb[2]);

    var wp = resolveWallpaper();
    if (wp.url) {
      root.style.setProperty('--sp-wallpaper', 'url("' + wp.url + '")');
      root.classList.add('sp-has-wallpaper');
    } else if (wp.anim) {
      root.style.removeProperty('--sp-wallpaper');
      root.classList.add('sp-has-wallpaper');
    } else {
      root.style.removeProperty('--sp-wallpaper');
      root.classList.remove('sp-has-wallpaper');
    }
    root.setAttribute('data-sp-theme', baseTheme.id);
    root.setAttribute('data-sp-ambiance', baseTheme.id);
    root.setAttribute('data-sp-wallpaper-id', wp.id);
    root.setAttribute('data-sp-auto-theme', state.autoTheme ? '1' : '0');
    root.setAttribute('data-sp-artist-theme', artist ? artist.id : '');
    root.setAttribute('data-sp-artist-emblem', artist && artist.emblem ? artist.emblem : '');
    root.classList.toggle('sp-artist-theme', !!artist);
    root.classList.toggle('sp-compact', !!state.compact);
    var reduced = !!state.reduceMotion || prefersSystemReduce();
    root.classList.toggle('sp-reduce-motion', reduced);
    root.classList.toggle('sp-hide-canvas', !!state.hideCanvas);
    root.classList.toggle('sp-zen', !!state.zen);
    root.classList.toggle('sp-has-glass', clampGlass(state.glass) > 0);
    root.classList.toggle('sp-glow', state.glow !== false);
    root.classList.toggle('sp-tilt', state.tilt3d !== false && !reduced);
    root.setAttribute('data-sp-clean', state.cleanHome ? '1' : '0');
    root.setAttribute('data-sp-portable', '1');
  }

  function refreshAutoTheme() {
    if (!state.autoTheme) return;
    var id = autoThemeId();
    if (id === lastAppliedAuto) return;
    applyTheme();
    updateTexts();
    syncPanel();
  }

  /* Dès que la page « artiste » change (ou qu'on la quitte), on réapplique le thème. */
  function refreshArtistTheme() {
    var artist = activeArtistTheme();
    var sig = artist ? (artist.id + '|' + artist.label) : '';
    if (sig === lastArtistSig) return;
    applyTheme();
    updateTexts();
    syncPanel();
  }

  function ensureCss() {
    if (!document.head) return;
    if (document.querySelector('link[data-sp-portable-css], link[href*="portable/portable.css"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '/portable/portable.css';
    l.setAttribute('data-sp-portable-css', '1');
    document.head.appendChild(l);
    var l2 = document.querySelector('link[data-sp-portable-css], link[href*="portable/portable.css"]');
    if (l2) l2.setAttribute('data-sp-portable-css', '1');
  }

  /* ------------------------------------------------------------------ */
  /* Textes dynamiques (panneau, now-playing vide, minuteur)            */
  /* ------------------------------------------------------------------ */
  function updateTexts() {
    var pseudo = displayPseudo();
    var initial = initialOf();
    var wi = wrappedInfo();

    if (els.panelAvatar) setText(els.panelAvatar, initial);
    if (els.npAvatar) setText(els.npAvatar, initial);
    if (els.npSub) setText(els.npSub, greetingWord() + ', ' + pseudo);
    if (els.wrappedLabel) setText(els.wrappedLabel, 'Wrapped ' + wi.year);
    if (els.topLabel) setText(els.topLabel, 'Ton Top Titres ' + wi.year);
    if (els.wrappedYear) setText(els.wrappedYear, String(wi.year));
    if (els.wrappedHint) {
      setText(els.wrappedHint, wi.inSeason
        ? 'Le récap ' + wi.year + ' est là : ton Wrapped et tes titres de l\u2019année.'
        : 'Récap ' + wi.year + ' : ton Wrapped et tes titres de l\u2019année. Le Wrapped revient chaque décembre, automatiquement.');
    }
    syncSleepUi();
  }

  /* ------------------------------------------------------------------ */
  /* Widget « en cours de lecture » quand rien ne joue                   */
  /* ------------------------------------------------------------------ */
  function buildNowPlayingEmpty() {
    var np = document.createElement('div');
    np.className = 'sp-np';
    np.setAttribute('data-sp-np', '1');
    np.innerHTML =
      '<div class="sp-np-cover sp-np-empty" data-sp-np-avatar>M</div>' +
      '<div class="sp-np-text">' +
        '<span class="sp-np-empty-title">Choisis un titre</span>' +
        '<span class="sp-np-empty-sub" data-sp-np-sub></span>' +
      '</div>';
    return np;
  }

  function ensureNowPlaying() {
    var bar = document.querySelector('aside[data-testid="now-playing-bar"]');
    if (!bar) return;
    var slot = bar.querySelector('.now-playing');
    if (!slot) { els.npAvatar = null; els.npSub = null; return; } // morceau en cours : widget Spotify d'origine
    var np = slot.querySelector('.sp-np');
    if (!np) { np = buildNowPlayingEmpty(); slot.appendChild(np); }
    els.npAvatar = np.querySelector('[data-sp-np-avatar]');
    els.npSub = np.querySelector('[data-sp-np-sub]');
    updateTexts();
  }

  /* ------------------------------------------------------------------ */
  /* Minuteur de sommeil                                                 */
  /* ------------------------------------------------------------------ */
  function loadSleep() {
    try {
      var s = JSON.parse(window.localStorage.getItem(SLEEP_KEY) || 'null');
      if (s && typeof s.endsAt === 'number' && s.endsAt > Date.now()) {
        return { endsAt: s.endsAt, minutes: toInt(s.minutes, 30) };
      }
      if (s) window.localStorage.removeItem(SLEEP_KEY);
    } catch (e) { }
    return null;
  }

  function saveSleep() {
    try {
      if (sleep) window.localStorage.setItem(SLEEP_KEY, JSON.stringify(sleep));
      else window.localStorage.removeItem(SLEEP_KEY);
    } catch (e) { }
  }

  function pausePlaybackIfPlaying() {
    var btn = document.querySelector('[data-testid="control-button-playpause"]');
    if (!btn) return false;
    var label = (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '');
    if (/pause|arrêter|arret|stop\b/i.test(label)) {
      discordKeep.suppressUntil = Date.now() + 8000;
      try { btn.click(); return true; } catch (e) { }
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Anti-pause Discord : en vocal, Discord met Spotify en pause après    */
  /* ~30 s de micro transmis. Si Spotify est mis en pause sans geste de   */
  /* l'utilisateur pendant que Discord utilise le micro, on relance.      */
  /* ------------------------------------------------------------------ */
  var discordKeep = {
    enabled: true, playing: false, playSince: 0, lastInputAt: 0, suppressUntil: 0,
    pending: 0, rescues: 0, lastRescueAt: 0, voiceCache: false, voiceCacheAt: 0,
    voiceOverride: null, nearEndOverride: null, hooked: false, timer: null
  };

  function loadDiscordKeep() {
    try {
      var v = window.localStorage.getItem(DISCORD_KEEP_KEY);
      discordKeep.enabled = v === null ? true : v === '1';
    } catch (e) { discordKeep.enabled = true; }
  }

  function saveDiscordKeep() {
    try { window.localStorage.setItem(DISCORD_KEEP_KEY, discordKeep.enabled ? '1' : '0'); } catch (e) { }
  }

  function spotifyPlayButton() {
    return document.querySelector('[data-testid="control-button-playpause"]');
  }

  function spotifyPlayState(label) {
    label = String(label || '');
    if (!label.trim()) return null;
    if (/pause|arrêter|arret|stop\b/i.test(label)) return true;
    if (/lecture|play|lire|reprendre/i.test(label)) return false;
    return null;
  }

  function parseClock(s) {
    var m = /(\d+):(\d+)/.exec(String(s || '').trim());
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : -1;
  }

  /* ------------------------------------------------------------------ */
  /* Paroles : analyse LRC et ligne active (fonctions pures)             */
  /* ------------------------------------------------------------------ */
  function cleanLyricsText(s) {
    if (s == null) return '';
    s = String(s).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* Analyse un texte LRC (horodatages [mm:ss.xx], [offset:ms]) ou des paroles simples.
     Retourne { synced: bool, lines: [{ t: secondes|null, text }] }. */
  function parseLrc(raw) {
    var text = cleanLyricsText(raw);
    if (!text) return { synced: false, lines: [] };
    var offset = 0;
    var rawLines = text.split('\n');
    var synced = [];
    var rxStamp = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    var metaRx = /^\s*\[([a-zA-Z#]+):([^\]]*)\]\s*$/;
    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i];
      var meta = metaRx.exec(line);
      if (meta) {
        if (meta[1].toLowerCase() === 'offset') offset = toInt(String(meta[2]).trim(), 0) || 0;
        continue;
      }
      var m, pos = 0, stamps = [];
      rxStamp.lastIndex = 0;
      while ((m = rxStamp.exec(line)) !== null) {
        if (line.slice(pos, m.index).trim().length > 0) break; // horodatages uniquement en tête de ligne
        var frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
        stamps.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
        pos = rxStamp.lastIndex;
      }
      if (!stamps.length) continue;
      var body = line.slice(pos).trim();
      for (var k = 0; k < stamps.length; k++) synced.push({ t: Math.max(0, stamps[k] - offset / 1000), text: body });
    }
    if (synced.length >= 1) {
      synced.sort(function (a, b) { return a.t - b.t; });
      return { synced: true, lines: synced };
    }
    var plain = [];
    for (var j = 0; j < rawLines.length; j++) {
      var l = rawLines[j];
      if (metaRx.test(l)) continue; // métadonnées LRC sans horodatage ([ar:…], [ti:…])
      plain.push({ t: null, text: l.replace(/\s+$/, '') });
    }
    while (plain.length && !plain[0].text.trim()) plain.shift();
    while (plain.length && !plain[plain.length - 1].text.trim()) plain.pop();
    return { synced: false, lines: plain };
  }

  /* Index de la ligne active pour une position en secondes (-1 avant la première ligne). */
  function lyricsLineAt(lines, sec) {
    if (!lines || !lines.length) return -1;
    if (sec === null || sec === undefined || isNaN(sec)) return -1;
    var lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (lines[mid].t <= sec + 0.05) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function lyricsTrackKey(t) {
    return String((t && t.title) || '').trim().toLowerCase() + '|' + String((t && t.artist) || '').trim().toLowerCase();
  }

  function spotifyIsPlaying(btn) {
    btn = btn || spotifyPlayButton();
    if (!btn) return null;
    var label = String(btn.getAttribute('aria-label') || '') + ' ' + String(btn.getAttribute('title') || '');
    return spotifyPlayState(label);
  }

  function spotifyNearTrackEnd() {
    try {
      var p = document.querySelector('[data-testid="playback-position"]');
      var d = document.querySelector('[data-testid="playback-duration"]');
      if (!p || !d) return false;
      var pos = parseClock(p.textContent), dur = parseClock(d.textContent);
      if (pos < 0 || dur <= 0) return false;
      return (dur - pos) <= 2;
    } catch (e) { return false; }
  }

  function discordVoiceActive() {
    if (discordKeep.voiceOverride !== null) return Promise.resolve(!!discordKeep.voiceOverride);
    var now = Date.now();
    if (now - discordKeep.voiceCacheAt < 3500) return Promise.resolve(!!discordKeep.voiceCache);
    if (!mediaUi.online || !launcherCfg.mediaPort) return Promise.resolve(false);
    return mediaFetch('/discord-voice', {}, 4000).then(function (j) {
      discordKeep.voiceCache = !!(j && j.active);
      discordKeep.voiceCacheAt = Date.now();
      return discordKeep.voiceCache;
    }).catch(function () {
      discordKeep.voiceCache = false;
      discordKeep.voiceCacheAt = Date.now();
      return false;
    });
  }

  function resumeSpotifyAfterDiscord() {
    discordKeep.pending = 0;
    if (!discordKeep.enabled) return;
    if (Date.now() - discordKeep.lastInputAt < 2500) return;
    var btn = spotifyPlayButton();
    if (!btn || spotifyIsPlaying(btn) !== false) return;
    try { btn.click(); } catch (e) { return; }
    discordKeep.rescues++;
    discordKeep.lastRescueAt = Date.now();
    discordKeep.suppressUntil = Date.now() + 4000;
    syncDiscordKeepUi();
  }

  function discordKeepTick() {
    var now = Date.now();
    var btn = spotifyPlayButton();
    var playing = spotifyIsPlaying(btn);
    if (playing === null) return;
    if (playing) {
      if (!discordKeep.playing) discordKeep.playSince = now;
      discordKeep.playing = true;
      return;
    }
    if (!discordKeep.playing) return;
    discordKeep.playing = false;
    if (!discordKeep.enabled) return;
    if (now < discordKeep.suppressUntil) return;
    if (now - discordKeep.lastInputAt < 2500) return;       // clic / touche : c'est l'utilisateur
    if (now - discordKeep.playSince < 5000) return;         // lecture trop courte
    if (mp.id && mediaAudio && !mediaAudio.paused) return;  // lecteur local actif
    var nearEnd = discordKeep.nearEndOverride === null ? spotifyNearTrackEnd() : !!discordKeep.nearEndOverride;
    if (nearEnd) return;                                    // fin de morceau / de file
    discordVoiceActive().then(function (voice) {
      if (!voice) return;
      if (!discordKeep.enabled || discordKeep.playing) return;
      if (Date.now() - discordKeep.lastInputAt < 2500) return;
      if (discordKeep.pending) clearTimeout(discordKeep.pending);
      discordKeep.pending = setTimeout(resumeSpotifyAfterDiscord, 650);
    });
  }

  function startDiscordKeep() {
    loadDiscordKeep();
    if (discordKeep.hooked) return;
    discordKeep.hooked = true;
    var mark = function () { discordKeep.lastInputAt = Date.now(); };
    var evs = ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'wheel'];
    for (var i = 0; i < evs.length; i++) window.addEventListener(evs[i], mark, true);
    discordKeep.timer = setInterval(discordKeepTick, 1000);
    setTimeout(discordKeepTick, 900);
  }

  function syncDiscordKeepUi() {
    if (els.discordKeep) els.discordKeep.checked = !!discordKeep.enabled;
    if (els.discordCount) {
      var n = discordKeep.rescues;
      setText(els.discordCount, n <= 0 ? 'Aucune reprise' : (n + (n > 1 ? ' reprises' : ' reprise')));
    }
  }

  function restoreLocalVolume() {
    if (mediaAudio) { try { mediaAudio.volume = mp.volume; } catch (e) { } }
  }

  function ensureSleepTicker() {
    if (sleep && !sleepTick) {
      sleepTick = setInterval(tickSleep, 1000);
    } else if (!sleep && sleepTick) {
      clearInterval(sleepTick);
      sleepTick = null;
    }
  }

  function setSleepTimer(minutes) {
    minutes = toInt(minutes, 0);
    restoreLocalVolume();
    if (minutes <= 0) {
      sleep = null;
      sleepNote = 'Minuteur annulé.';
    } else {
      if (minutes > 600) minutes = 600;
      sleep = { endsAt: Date.now() + minutes * 60000, minutes: minutes };
      sleepNote = '';
    }
    saveSleep();
    ensureSleepTicker();
    syncSleepUi();
  }

  function tickSleep() {
    if (!sleep) { ensureSleepTicker(); return; }
    var remaining = sleep.endsAt - Date.now();
    if (remaining <= 0) {
      var mins = sleep.minutes;
      sleep = null;
      saveSleep();
      ensureSleepTicker();
      if (mediaAudio && !mediaAudio.paused) {
        try { mediaAudio.pause(); } catch (e1) { }
      }
      restoreLocalVolume();
      pausePlaybackIfPlaying();
      sleepNote = 'Minuteur terminé (' + mins + ' min) : lecture mise en pause.';
    } else if (state.sleepFade && remaining <= SLEEP_FADE_MS && mediaAudio && !mediaAudio.paused) {
      // Fondu progressif du lecteur local sur les 20 dernières secondes.
      mediaAudio.volume = fadeVolume(mp.volume, remaining, SLEEP_FADE_MS);
    }
    syncSleepUi();
  }

  function syncSleepUi() {
    var has = !!sleep;
    var label = has ? fmtRemaining(sleep.endsAt - Date.now()) : '';
    if (els.sleepPill) {
      els.sleepPill.hidden = !has;
      if (has) setText(els.sleepPillLabel, 'Pause dans ' + label);
    }
    if (els.sleepBadge) setText(els.sleepBadge, has ? 'Pause dans ' + label : 'Arrêt');
    if (els.headSleep) {
      els.headSleep.hidden = !has;
      setText(els.headSleep, has ? 'Minuteur ' + label : '');
    }
    if (els.headZen) {
      els.headZen.classList.toggle('sp-on', !!state.zen);
      els.headZen.setAttribute('aria-pressed', state.zen ? 'true' : 'false');
      els.headZen.title = state.zen ? 'Quitter le mode Zen (Ctrl+Alt+Z)' : 'Mode Zen (Ctrl+Alt+Z)';
    }
    if (els.sleepNote) {
      var txt;
      if (has) txt = 'La lecture sera mise en pause dans ' + label + (state.sleepFade ? ' (fondu de 20 s sur le lecteur local).' : '.');
      else if (sleepNote) txt = sleepNote;
      else txt = 'Choisis une durée : la musique se met en pause automatiquement.';
      setText(els.sleepNote, txt);
    }
    if (els.panelRoot) {
      var chips = els.panelRoot.querySelectorAll('[data-sp-sleep]');
      for (var i = 0; i < chips.length; i++) {
        var v = toInt(chips[i].getAttribute('data-sp-sleep'), 0);
        var on = has ? v === sleep.minutes : v === 0;
        chips[i].classList.toggle('sp-active', on);
        chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Mode Zen                                                            */
  /* ------------------------------------------------------------------ */
  function toggleZen() {
    state.zen = !state.zen;
    saveState();
    applyTheme();
    updateTexts();
    syncPanel();
  }

  /* ------------------------------------------------------------------ */
  /* Accueil épuré : masque le contenu indésirable (par catégorie)       */
  /* ------------------------------------------------------------------ */
  function markHidden(el, hide) {
    if (!el) return;
    if (hide) {
      if (el.getAttribute('data-sp-hidden') !== '1') el.setAttribute('data-sp-hidden', '1');
    } else if (el.hasAttribute('data-sp-hidden')) {
      el.removeAttribute('data-sp-hidden');
    }
  }

  function partOn(part) {
    return !!(state.cleanParts && state.cleanParts[part]);
  }

  function isProtected(el) {
    var txt = (el.getAttribute('aria-label') || '') + ' ' + ((el.querySelector('h2, [role="heading"]') || {}).textContent || '');
    if (KEEP_LABEL.test(txt)) return true;
    var links = el.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (KEEP_HREF.test(href)) return true;
    }
    return false;
  }

  /* Retourne la catégorie indésirable d'une carte ('podcasts' | 'concerts' | 'merch' | 'clips' | 'ads' | null). */
  function cardCategory(card) {
    if (!card || !card.querySelectorAll) return null;
    var links = card.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (KEEP_HREF.test(href)) return null;
      var cat = classifyHref(href);
      if (cat) return cat;
    }
    var sub = card.querySelector('[class*="card__subtitle"], [data-encore-id="text"] + [data-encore-id="text"]');
    if (sub && RX.podcastsType.test((sub.textContent || '').trim())) return 'podcasts';
    return null;
  }

  function runFilter() {
    if (!state.cleanHome) return;
    var root = document.querySelector('#main-view');
    if (!root) return;

    // 1) Sections (shelves) : libellé indésirable ou 100 % de cartes indésirables
    var shelves = root.querySelectorAll('section[data-testid="component-shelf"]');
    for (var i = 0; i < shelves.length; i++) {
      var shelf = shelves[i];
      if (isProtected(shelf)) { markHidden(shelf, false); continue; }
      var label = (shelf.getAttribute('aria-label') || '') + ' ' + ((shelf.querySelector('h2, [role="heading"]') || {}).textContent || '');
      var shelfCat = classifyLabel(label);
      var badShelf = !!(shelfCat && partOn(shelfCat));
      var cards = shelf.querySelectorAll('[data-encore-id="card"]');
      var visibleCards = 0;
      for (var j = 0; j < cards.length; j++) {
        var cat = cardCategory(cards[j]);
        var badCard = !!(cat && partOn(cat));
        markHidden(cards[j], badCard);
        if (!badCard) visibleCards++;
      }
      markHidden(shelf, badShelf || (cards.length > 0 && visibleCards === 0));
    }

    // 2) Pubs, promos, concerts/merch
    if (partOn('ads')) {
      var ads = root.querySelectorAll('[data-testid="home-ads-container"], [data-testid="ads-container"], [data-testid="ad-banner"], [data-testid="upgrade-button"], [data-testid="premium-upsell"], [data-testid="upgrade-cta"], [data-testid="watch-feed-entity-button"], [data-testid="watch-feed-entity-card"]');
      for (var a = 0; a < ads.length; a++) markHidden(ads[a], true);
    }

    // 3) Onboarding : sections « Pour commencer » et checklist 1/5
    if (partOn('onboarding')) {
      var onb = root.querySelectorAll('[data-testid="onboarding"]');
      for (var o = 0; o < onb.length; o++) markHidden(onb[o], true);
      var home = root.querySelector('section[data-testid="home-page"]');
      if (home) {
        var content = home.querySelector(':scope > div');
        if (content) {
          for (var c = 0; c < content.children.length; c++) {
            var child = content.children[c];
            if (child.tagName !== 'SECTION') continue;
            if (child.getAttribute('data-testid') === 'component-shelf') continue;
            if ((child.getAttribute('aria-label') || '') === 'Bonjour') continue;
            var txt = (child.textContent || '').slice(0, 400);
            markHidden(child, ONBOARDING_TEXT.test(txt));
          }
        }
      }
      var navBtns = document.querySelectorAll('#global-nav-bar button');
      for (var n = 0; n < navBtns.length; n++) {
        var b = navBtns[n];
        var st = b.getAttribute('style') || '';
        var ar = b.getAttribute('aria-label') || '';
        markHidden(b, st.indexOf('--onboarding-circle') >= 0 || /checklist/i.test(ar));
      }
    }

    // 4) Barre latérale : « Assistance » et liens légaux inutiles
    if (partOn('legal')) {
      var foot = document.querySelectorAll('#Desktop_LeftSidebar_Id [data-testid="left-sidebar-footer"] a, #Desktop_LeftSidebar_Id [data-testid="left-sidebar-footer"] button, #Desktop_LeftSidebar_Id a[href*="support.spotify.com"], #Desktop_LeftSidebar_Id a[href*="spotify.com/legal"], #Desktop_LeftSidebar_Id a[href*="spotify.com/fr/legal"]');
      for (var f = 0; f < foot.length; f++) {
        var fe = foot[f];
        var ft = ((fe.textContent || '') + ' ' + (fe.getAttribute('aria-label') || '') + ' ' + (fe.getAttribute('title') || '')).trim();
        if (/assistance|support|aide\b|accessibilit|confidentialit|conditions|cookies|mentions l|publicit|privacy|terms|legal/i.test(ft) || /support\.spotify\.com|spotify\.com\/(fr\/)?legal/i.test(fe.getAttribute('href') || '')) {
          markHidden(fe.closest('[data-testid="left-sidebar-footer"] > *') || fe.closest('li') || fe, true);
        }
      }
    }

    // 5) Podcasts / livres audio : onglets
    if (partOn('podcasts')) {
      var tabs = root.querySelectorAll('[role="tab"]');
      for (var t = 0; t < tabs.length; t++) {
        var tt = (tabs[t].textContent || '').trim();
        if (RX.podcastsLabel.test(tt)) markHidden(tabs[t], true);
      }
    }

    // 6) Recherche : cartes et lignes classées par catégorie (podcasts, clips, concerts, merch, pubs)
    var sp = root.querySelector('[data-testid="search-page"]');
    if (sp) {
      var scards = sp.querySelectorAll('[data-encore-id="card"]');
      for (var sc = 0; sc < scards.length; sc++) {
        var scc = cardCategory(scards[sc]);
        markHidden(scards[sc], !!(scc && partOn(scc)));
      }
      var rows = sp.querySelectorAll('[role="row"], [role="listitem"], [data-testid="search-result-row"]');
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        if (row.closest('[data-encore-id="card"]')) continue;
        if (row.querySelector('[role="row"], [role="listitem"]')) continue;
        var rc = cardCategory(row);
        markHidden(row, !!(rc && partOn(rc)));
      }
    }
  }

  function unhideAll() {
    var hidden = document.querySelectorAll('[data-sp-hidden="1"]');
    for (var i = 0; i < hidden.length; i++) hidden[i].removeAttribute('data-sp-hidden');
  }

  function scheduleFilter() {
    if (filterTimer || filterIdlePending) return;
    filterTimer = setTimeout(function () {
      filterTimer = null;
      if (!state.cleanHome || document.hidden) return;
      if (typeof window.requestIdleCallback === 'function') {
        filterIdlePending = true;
        window.requestIdleCallback(function () {
          filterIdlePending = false;
          if (state.cleanHome) runFilter();
        }, { timeout: 450 });
      } else {
        runFilter();
      }
    }, 190);
  }

  /* ------------------------------------------------------------------ */
  /* Anti-pub permanent : filet de sécurité + statut dans le panneau     */
  /* (les coupures audio sont déjà neutralisées à la source par le patch */
  /*  SpotX présent dans xpui.js ; ceci couvre les pubs visuelles et un  */
  /*  éventuel contournement.)                                           */
  /* ------------------------------------------------------------------ */
  var adGuard = { active: false, skipped: 0, muted: 0, hidden: 0, mutedByUs: false, stage: 0, since: 0 };

  function adReason() {
    try {
      var bar = document.querySelector('[data-testid="now-playing-bar"]');
      if (bar && isAdBarAttr(bar.getAttribute('data-testadtype'))) return 'bar';
      if (document.querySelector('[data-testid="ad-countdown-timer"]')) return 'countdown';
      if (document.querySelector('[data-testid="now-playing-bar"] [data-testid="ad-link"]')) return 'link';
    } catch (e) { }
    return '';
  }

  function adHideVisuals() {
    var list;
    try { list = document.querySelectorAll(AD_SELECTORS); } catch (e) { return; }
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-sp-ad-hidden') !== '1') {
        list[i].setAttribute('data-sp-ad-hidden', '1');
        adGuard.hidden++;
      }
    }
  }

  function adClickSkip() {
    try {
      var next = document.querySelector('[data-testid="control-button-skip-forward"]');
      if (next && !next.disabled) { next.click(); return true; }
    } catch (e) { }
    return false;
  }

  /* Coupe (ou rétablit) le son via le bouton muet de Spotify, seulement s'il faut changer d'état. */
  function adSetMute(wantMute) {
    try {
      var btn = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
      if (!btn) return false;
      var label = String(btn.getAttribute('aria-label') || '');
      // « Désactiver le son » = son actif ; « Activer le son » / « Rétablir » = déjà muet.
      var mutedNow = /\bactiver le son|r[ée]activer|r[ée]tablir|unmute/i.test(label) || btn.getAttribute('aria-pressed') === 'true';
      if (wantMute === mutedNow) return false;
      btn.click();
      return true;
    } catch (e) { return false; }
  }

  function spotxPresent() {
    try { return !!window.Spotx; } catch (e) { return false; }
  }

  function adGuardInfo() {
    return {
      permanent: true,
      active: adGuard.active,
      skipped: adGuard.skipped,
      muted: adGuard.muted,
      hidden: adGuard.hidden,
      mutedByUs: adGuard.mutedByUs,
      spotx: spotxPresent()
    };
  }

  function syncAdGuardUi() {
    if (!els.panelRoot) return;
    var spx = spotxPresent();
    setText(els.panelRoot.querySelector('[data-sp-ad-badge]'), adGuard.active ? 'Pub interceptée' : 'Bloquées');
    setText(els.panelRoot.querySelector('[data-sp-ad-spotx]'), spx ? 'Patch SpotX actif (pubs audio coupées à la source)' : 'Patch SpotX non détecté — filet de sécurité seul');
    setText(els.panelRoot.querySelector('[data-sp-ad-stats]'), fmtAdHits(adGuard.skipped));
    var row = els.panelRoot.querySelector('[data-sp-ad-row="spotx"]');
    if (row && row.getAttribute('data-sp-ad-warn') !== (spx ? '0' : '1')) row.setAttribute('data-sp-ad-warn', spx ? '0' : '1');
    var gr = els.panelRoot.querySelector('[data-sp-ad-row="guard"]');
    if (gr && gr.getAttribute('data-sp-ad-warn') !== (adGuard.active ? '1' : '0')) gr.setAttribute('data-sp-ad-warn', adGuard.active ? '1' : '0');
  }

  function adGuardTick() {
    if (!document.body) return;
    adHideVisuals();
    var now = Date.now();
    var reason = adReason();
    if (reason) {
      if (!adGuard.active) { adGuard.active = true; adGuard.since = now; adGuard.stage = 0; }
      if (adGuard.stage === 0) {
        // 1) Saute la publicité (morceau suivant).
        adGuard.stage = 1;
        adGuard.skipped++;
        if (!adClickSkip()) {
          // Aucun bouton « suivant » : on coupe directement le son.
          adGuard.stage = 2;
          if (adSetMute(true)) { adGuard.mutedByUs = true; adGuard.muted++; }
        }
      } else if (adGuard.stage === 1 && now - adGuard.since >= AD_MUTE_DELAY_MS) {
        // 2) Toujours en pub après 1,4 s : coupure du son jusqu'à la fin.
        adGuard.stage = 2;
        if (adSetMute(true)) { adGuard.mutedByUs = true; adGuard.muted++; }
      }
      syncAdGuardUi();
    } else if (adGuard.active) {
      adGuard.active = false;
      adGuard.stage = 0;
      if (adGuard.mutedByUs) { adSetMute(false); adGuard.mutedByUs = false; }
      syncAdGuardUi();
    }
  }

  function startAdGuard() {
    if (adGuardTimer) return;
    adGuardTimer = setInterval(adGuardTick, AD_TICK_MS);
    adGuardTick();
  }

  /* ------------------------------------------------------------------ */
  /* Wrapped / Top Titres de l'année (2026, 2027, …)                     */
  /* ------------------------------------------------------------------ */
  function findYearAnchor(year, mode) {
    var anchors = document.querySelectorAll('#main-view a[href], #Desktop_LeftSidebar_Id a[href]');
    var best = null, bestScore = 0;
    var y = String(year);
    var rxWrapped = new RegExp('wrapped|' + y + '[-_ ]?hub|year[-_ ]in[-_ ]music|annee[-_ ]en[-_ ]musique|recap|récap|bilan', 'i');
    var rxTop = new RegExp('top titres ' + y + '|top songs ' + y + '|top titres de ' + y + '|tes titres ' + y + '|vos titres ' + y + '|titres préférés ' + y, 'i');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      if (a.closest('#sp-panel-root')) continue;
      var href = a.getAttribute('href') || '';
      var txt = ((a.textContent || '') + ' ' + (a.getAttribute('aria-label') || '') + ' ' + (a.getAttribute('title') || '')).replace(/\s+/g, ' ');
      var score = 0;
      var isWrappedLink = rxWrapped.test(href) || /wrapped/i.test(txt);
      var isTopLink = (rxTop.test(txt) || new RegExp('top[-_ ]?songs|top[-_ ]?titres', 'i').test(href)) && txt.indexOf(y) >= 0;
      if (mode === 'wrapped') {
        if (isWrappedLink && txt.indexOf(y) >= 0) score = 5;
        else if (isWrappedLink) score = 4;
        else if (isTopLink) score = 3;
      } else {
        if (isTopLink) score = 5;
        else if (isWrappedLink && txt.indexOf(y) >= 0) score = 2;
      }
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  function clickAnchor(a) {
    try { a.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (e) { }
    try { a.click(); return true; } catch (e2) { return false; }
  }

  /* Recherche intégrée (solution de repli si aucun lien n'existe dans la page). */
  function searchInApp(query) {
    var input = document.querySelector('#global-nav-bar [data-testid="search-input"]') || document.querySelector('#global-nav-bar input');
    if (!input) return;
    try { input.focus(); input.click(); } catch (e) { }
    try {
      var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, query);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () {
        try {
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
          input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        } catch (e2) { }
      }, 140);
    } catch (e3) { }
  }

  function openWrapped() {
    var wi = wrappedInfo();
    var a = findYearAnchor(wi.year, 'wrapped');
    if (a && clickAnchor(a)) return;
    searchInApp('Wrapped ' + wi.year);
  }

  function openTopSongs() {
    var wi = wrappedInfo();
    var a = findYearAnchor(wi.year, 'top');
    if (a && clickAnchor(a)) return;
    searchInApp('Ton Top Titres ' + wi.year);
  }

  /* ------------------------------------------------------------------ */
  /* Panneau « Personnaliser »                                           */
  /* ------------------------------------------------------------------ */
  var TABS = [
    { id: 'look', label: 'Apparence', icon: 'look' },
    { id: 'walls', label: 'Fonds', icon: 'walls' },
    { id: 'fx', label: 'Effets', icon: 'fx' },
    { id: 'tools', label: 'Outils', icon: 'tools' },
    { id: 'presets', label: 'Préréglages', icon: 'presets' },
    { id: 'music', label: 'Ma musique', icon: 'music' }
  ];

  function buildPanel() {
    var root = document.createElement('div');
    root.id = 'sp-panel-root';
    root.setAttribute('aria-hidden', 'true');
    var sleepChips = '';
    for (var s = 0; s < SLEEP_CHOICES.length; s++) {
      sleepChips += '<button type="button" class="sp-chip" data-sp-sleep="' + SLEEP_CHOICES[s] + '" aria-pressed="false">' + SLEEP_CHOICES[s] + ' min</button>';
    }
    sleepChips += '<button type="button" class="sp-chip" data-sp-sleep="0" aria-pressed="false">Arrêter</button>';
    var rotateOpts = '';
    for (var r = 0; r < WALL_ROTATE_CHOICES.length; r++) {
      rotateOpts += '<option value="' + WALL_ROTATE_CHOICES[r] + '">' + WALL_ROTATE_CHOICES[r] + ' min</option>';
    }

    var tabsHtml = '';
    for (var t = 0; t < TABS.length; t++) {
      tabsHtml += '<button type="button" class="sp-tab' + (t === 0 ? ' sp-on' : '') + '" role="tab" id="sp-tab-btn-' + TABS[t].id + '" data-sp-tab="' + TABS[t].id + '" aria-controls="sp-tab-' + TABS[t].id + '" aria-selected="' + (t === 0 ? 'true' : 'false') + '" tabindex="' + (t === 0 ? '0' : '-1') + '">' + UI[TABS[t].icon] + '<span>' + TABS[t].label + '</span></button>';
    }

    root.innerHTML =
      '<div id="sp-panel-backdrop"></div>' +
      '<aside id="sp-panel" role="dialog" aria-modal="true" aria-label="Personnaliser Spotify Portable" tabindex="-1">' +
        '<header class="sp-head">' +
          '<div class="sp-brand">' +
            '<span class="sp-brand-mark" aria-hidden="true">' + UI.mark + '</span>' +
            '<div class="sp-brand-copy">' +
              '<div class="sp-brand-name">Spotify Portable</div>' +
              '<div class="sp-brand-ver"><span class="sp-brand-badge">Studio</span><span>v' + VERSION + ' · Personnalisation</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="sp-head-right">' +
            '<span class="sp-head-chip" data-sp-head-sleep hidden></span>' +
            '<button type="button" class="sp-icon-btn sp-head-btn" data-sp-head-zen aria-pressed="false" title="Mode Zen (Ctrl+Alt+Z)" aria-label="Basculer le mode Zen">' + ICONS.zen + '</button>' +
            '<button type="button" class="sp-icon-btn sp-close-btn" data-sp-close title="Fermer (Échap)" aria-label="Fermer le panneau">' + UI.x + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="sp-tabs" role="tablist" aria-label="Sections du studio" data-sp-tabbar>' + tabsHtml + '<span class="sp-tab-ink" data-sp-tab-ink aria-hidden="true"></span></div>' +
        '<div class="sp-body" data-sp-body>' +
          '<div class="sp-repair" data-sp-repair hidden>' +
            '<span class="sp-repair-ico" aria-hidden="true">' + UI.check + '</span>' +
            '<div class="sp-repair-copy"><b>xpui.spa restauré automatiquement</b><span>Spotify avait remplacé le fichier de personnalisation (mise à jour). Le paquet a été remis en état ; tes réglages et ta musique sont intacts.</span></div>' +
            '<button type="button" class="sp-icon-btn sp-repair-close" data-sp-repair-close title="Masquer" aria-label="Masquer l\u2019alerte">' + UI.x + '</button>' +
          '</div>' +
          '<div class="sp-update-banner" data-sp-update-banner hidden>' +
            '<span class="sp-update-banner-ico" aria-hidden="true">' + UI.down + '</span>' +
            '<div class="sp-update-banner-copy"><b data-sp-update-banner-title>Nouvelle version disponible</b><span data-sp-update-banner-sub></span></div>' +
            '<button type="button" class="sp-mini-btn sp-update-banner-btn" data-sp-update-go>Mettre à jour</button>' +
          '</div>' +

          /* ------------------------------ APPARENCE ------------------------------ */
          '<section class="sp-tabpanel" id="sp-tab-look" data-sp-tabpanel="look" role="tabpanel" aria-labelledby="sp-tab-btn-look">' +
            '<div class="sp-stage" data-sp-stage aria-hidden="true">' +
              '<div class="sp-stage-card" data-sp-stage-card>' +
                '<div class="sp-stage-bg" data-sp-stage-bg></div>' +
                '<div class="sp-stage-shade"></div>' +
                '<div class="sp-stage-top"><span class="sp-stage-brand"><i></i>SPOTIFY PORTABLE</span><span class="sp-stage-pill">Aperçu live</span></div>' +
                '<div class="sp-stage-ui">' +
                  '<div class="sp-stage-title" data-sp-stage-title>Bonsoir, Alex</div>' +
                  '<div class="sp-stage-sub" data-sp-stage-sub>Soir · Montagne</div>' +
                  '<div class="sp-stage-row"><span class="sp-stage-play">' + UI.play + '</span><span class="sp-stage-bar"><i></i><b></b></span><span class="sp-stage-dot" data-sp-stage-dot></span></div>' +
                '</div>' +
                '<div class="sp-stage-sheen"></div>' +
              '</div>' +
              '<span class="sp-stage-float sp-stage-f1" data-sp-stage-swatch></span>' +
              '<span class="sp-stage-float sp-stage-f2"></span>' +
              '<span class="sp-stage-float sp-stage-f3"></span>' +
              '<div class="sp-stage-floor"></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-label">Ton pseudo</div>' +
              '<div class="sp-field-row">' +
                '<input class="sp-input" data-sp-pseudo type="text" maxlength="24" placeholder="Ton pseudo" autocomplete="off" spellcheck="false" aria-label="Ton pseudo">' +
                '<button type="button" class="sp-mini-btn" data-sp-pseudo-apply>OK</button>' +
              '</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Thème</div><span class="sp-count">8 palettes</span></div>' +
              '<div class="sp-themes" data-sp-themes></div>' +
              '<div class="sp-hint" data-sp-auto-hint></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Couleur d\u2019accent</div><span class="sp-count sp-mono" data-sp-accent-val>#1ed760</span></div>' +
              '<div class="sp-swatches" data-sp-swatches></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Opacité des panneaux</div><span class="sp-range-val" data-sp-opacity-val>50 %</span></div>' +
              '<input type="range" class="sp-range" data-sp-opacity min="25" max="100" step="1" aria-label="Opacité des panneaux">' +
              '<div class="sp-hint">Plus bas = le fond d\u2019écran ressort davantage.</div>' +
            '</div>' +
          '</section>' +

          /* -------------------------------- FONDS -------------------------------- */
          '<section class="sp-tabpanel" id="sp-tab-walls" data-sp-tabpanel="walls" role="tabpanel" aria-labelledby="sp-tab-btn-walls" hidden>' +
            '<div class="sp-focus">' +
              '<div class="sp-focus-prev" data-sp-wall-preview aria-hidden="true"></div>' +
              '<div class="sp-focus-meta">' +
                '<div class="sp-focus-label">Fond affiché</div>' +
                '<div class="sp-focus-name" data-sp-wall-current>Montagne</div>' +
                '<div class="sp-focus-sub" data-sp-wall-current-sub>Photo</div>' +
              '</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Diaporama</div><span class="sp-count" data-sp-rotate-state>Désactivé</span></div>' +
              '<div data-sp-rotate-toggle></div>' +
              '<div class="sp-grid2 sp-rotate-grid">' +
                '<label class="sp-mini-field"><span>Changer toutes les</span><select class="sp-select" data-sp-rotate-every aria-label="Intervalle du diaporama">' + rotateOpts + '</select></label>' +
                '<label class="sp-check sp-rotate-shuffle"><input type="checkbox" data-sp-toggle="wallShuffle"><span class="sp-check-box">' + UI.check + '</span><span>Au hasard</span></label>' +
              '</div>' +
              '<div class="sp-field-row"><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-wall-next>Fond suivant</button></div>' +
              '<div class="sp-hint" data-sp-rotate-hint></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Réglages du fond</div><span class="sp-count">Photo &amp; animés</span></div>' +
              '<div class="sp-slider">' +
                '<div class="sp-slider-top"><span class="sp-slider-name">Voile sombre</span><span class="sp-range-val" data-sp-walldim-val>12 %</span></div>' +
                '<input type="range" class="sp-range" data-sp-walldim min="0" max="70" step="1" aria-label="Voile sombre sur le fond">' +
              '</div>' +
              '<div class="sp-slider">' +
                '<div class="sp-slider-top"><span class="sp-slider-name">Flou du fond</span><span class="sp-range-val" data-sp-wallblur-val>0 px</span></div>' +
                '<input type="range" class="sp-range" data-sp-wallblur min="0" max="24" step="1" aria-label="Flou du fond d\u2019écran">' +
              '</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Photos</div><span class="sp-count" data-sp-walls-photo-count></span></div>' +
              '<div class="sp-walls" data-sp-walls-photo></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Fonds animés</div><span class="sp-count">CSS · sans image</span></div>' +
              '<div class="sp-walls" data-sp-walls-anim></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Ton image</div><span class="sp-count">JPG, PNG, WebP</span></div>' +
              '<div class="sp-custom-row">' +
                '<div data-sp-walls-custom></div>' +
                '<div class="sp-custom-copy">' +
                  '<button type="button" class="sp-mini-btn sp-mini-ghost" data-sp-wall-pick>Choisir une image…</button>' +
                  '<div class="sp-wall-note" data-sp-wall-note>Fonds inclus dans l\u2019application (photos + fonds animés). « Choisir une image… » accepte tes propres photos (JPG, PNG, WebP).</div>' +
                '</div>' +
              '</div>' +
              '<input type="file" accept="image/*" data-sp-wall-file hidden>' +
            '</div>' +
          '</section>' +

          /* -------------------------------- EFFETS ------------------------------- */
          '<section class="sp-tabpanel" id="sp-tab-fx" data-sp-tabpanel="fx" role="tabpanel" aria-labelledby="sp-tab-btn-fx" hidden>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Verre &amp; lumière</div><span class="sp-count">Temps réel</span></div>' +
              '<div class="sp-slider">' +
                '<div class="sp-slider-top"><span class="sp-slider-name">Verre dépoli des panneaux</span><span class="sp-range-val" data-sp-glass-val>0 px</span></div>' +
                '<input type="range" class="sp-range" data-sp-glass min="0" max="24" step="1" aria-label="Verre dépoli des panneaux">' +
              '</div>' +
              '<div class="sp-hint">Renforce le flou du fond d\u2019écran derrière les panneaux (0 = flou de base).</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Relief &amp; mouvements</div><span class="sp-count">3D</span></div>' +
              '<div class="sp-toggles" data-sp-fx-toggles></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Options</div><span class="sp-count">Confort</span></div>' +
              '<div class="sp-toggles" data-sp-toggles></div>' +
              '<div class="sp-subtoggles" data-sp-subtoggles></div>' +
            '</div>' +
            '<div class="sp-block" data-sp-ad-guard>' +
              '<div class="sp-block-head"><div class="sp-label">Publicités</div><span class="sp-count sp-ad-badge" data-sp-ad-badge>Bloquées</span></div>' +
              '<div class="sp-ad-list">' +
                '<div class="sp-ad-row" data-sp-ad-row="spotx" data-sp-ad-warn="0"><span class="sp-ad-ico" aria-hidden="true">' + UI.check + '</span><div class="sp-ad-copy"><b>Coupures audio entre les morceaux</b><span data-sp-ad-spotx>Patch SpotX intégré à xpui.spa</span></div></div>' +
                '<div class="sp-ad-row"><span class="sp-ad-ico" aria-hidden="true">' + UI.check + '</span><div class="sp-ad-copy"><b>Bannières, cartes et boutons Premium</b><span>Masqués en permanence par le filtre portable</span></div></div>' +
                '<div class="sp-ad-row" data-sp-ad-row="guard" data-sp-ad-warn="0"><span class="sp-ad-ico" aria-hidden="true">' + UI.check + '</span><div class="sp-ad-copy"><b>Filet de sécurité</b><span>Si une pub démarre : morceau suivant puis coupure du son</span></div></div>' +
              '</div>' +
              '<div class="sp-hint"><span data-sp-ad-stats>0 pub interceptée</span> depuis le lancement. Les pubs audio sont neutralisées à la source dans xpui.js ; cette protection reste active même si « Accueil épuré » est désactivé.</div>' +
            '</div>' +
          '</section>' +

          /* -------------------------------- OUTILS ------------------------------- */
          '<section class="sp-tabpanel" id="sp-tab-tools" data-sp-tabpanel="tools" role="tabpanel" aria-labelledby="sp-tab-btn-tools" hidden>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Minuteur de sommeil</div><span class="sp-count" data-sp-sleep-badge>Arrêt</span></div>' +
              '<div class="sp-chips" data-sp-sleep-chips>' + sleepChips + '</div>' +
              '<div data-sp-sleep-fade></div>' +
              '<div class="sp-hint" data-sp-sleep-note></div>' +
            '</div>' +
            '<div class="sp-block" data-sp-discord>' +
              '<div class="sp-block-head"><div class="sp-label">Appels Discord</div><span class="sp-count" data-sp-discord-count>Aucune reprise</span></div>' +
              '<label class="sp-check"><input type="checkbox" data-sp-discord-keep><span class="sp-check-box">' + UI.check + '</span><span>Continuer la lecture pendant les appels vocaux Discord</span></label>' +
              '<div class="sp-hint">En vocal, Discord met Spotify en pause après 30 s de micro transmis. Cette option relance la lecture automatiquement si Spotify est mis en pause pendant que Discord utilise ton micro.</div>' +
            '</div>' +
            '<div class="sp-block" data-sp-lyrics-tools>' +
              '<div class="sp-block-head"><div class="sp-label">Paroles</div><span class="sp-count" data-sp-lyrics-count>Panneau latéral</span></div>' +
              '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-action="lyrics">' + UI.lyrics + '&nbsp;<span>Afficher les paroles</span></button>' +
              '<label class="sp-check"><input type="checkbox" data-sp-lyrics-online><span class="sp-check-box">' + UI.check + '</span><span>Rechercher les paroles en ligne (LRCLIB)</span></label>' +
              '<div class="sp-hint">Le bouton « Paroles » (à côté de « Personnaliser » ou dans le lecteur « Ma musique ») ouvre un panneau avec les paroles du morceau en cours : fichier importé (.lrc/.txt), tags du fichier, puis LRCLIB si la recherche en ligne est activée. Les morceaux du lecteur « Ma musique » peuvent recevoir un fichier de paroles ; sans connexion, seules les paroles locales sont disponibles.</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Récap de l\u2019année</div><span class="sp-count" data-sp-wrapped-year></span></div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-action="wrapped">' + ICONS.spark + '&nbsp;<span data-sp-wrapped-label>Wrapped</span></button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-action="topsongs"><span data-sp-top-label>Ton Top Titres</span></button>' +
              '</div>' +
              '<div class="sp-hint" data-sp-wrapped-hint></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Entretien</div><span class="sp-count" data-sp-cache-size>Cache —</span></div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-clear-cache>Vider le cache</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-open-folder>Ouvrir le dossier</button>' +
              '</div>' +
              '<div class="sp-maint-confirm" data-sp-clear-confirm hidden>' +
                '<span data-sp-clear-confirm-text>Vider le cache web et graphique ?</span>' +
                '<span class="sp-pl-confirm-btns"><button type="button" class="sp-mini-btn sp-mini-sm sp-mini-danger" data-sp-clear-ok>Vider</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-clear-cancel>Annuler</button></span>' +
              '</div>' +
              '<div class="sp-hint" data-sp-maint-note>Vide le cache web et graphique sans toucher à tes réglages, ta session ni ta musique. « Ouvrir le dossier » ouvre le dossier Spotify Portable dans l\u2019Explorateur.</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Raccourcis</div></div>' +
              '<div class="sp-keys">' +
                '<div class="sp-key-row"><span class="sp-kbd-group"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>Z</kbd></span><span>Basculer le mode Zen</span></div>' +
                '<div class="sp-key-row"><span class="sp-kbd-group"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>Espace</kbd></span><span>Lire / pause le lecteur local</span></div>' +
                '<div class="sp-key-row"><span class="sp-kbd-group"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>←</kbd><kbd>→</kbd></span><span>Morceau précédent / suivant</span></div>' +
                '<div class="sp-key-row"><span class="sp-kbd-group"><kbd>Échap</kbd></span><span>Fermer ce panneau</span></div>' +
                '<div class="sp-key-row"><span class="sp-kbd-group"><kbd>Tab</kbd></span><span>Rester dans le panneau</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Mémoire &amp; compte</div></div>' +
              '<div class="sp-hint" data-sp-memory-hint></div>' +
            '</div>' +
            '<div class="sp-block" data-sp-about>' +
              '<div class="sp-block-head"><div class="sp-label">À propos</div><span class="sp-count">Spotify Portable Studio</span></div>' +
              '<div class="sp-about-grid">' +
                '<span>Lanceur</span><b data-sp-about-launcher>—</b>' +
                '<span>Interface</span><b data-sp-about-ui>v' + VERSION + '</b>' +
                '<span>Serveur local</span><b data-sp-about-server>—</b>' +
                '<span>Spotify</span><b data-sp-about-spotify>—</b>' +
              '</div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-about-news aria-expanded="false">Nouveautés</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-about-update>Vérifier les mises à jour</button>' +
              '</div>' +
              '<div class="sp-update-avail" data-sp-about-avail hidden>' +
                '<span data-sp-about-avail-text></span>' +
                '<button type="button" class="sp-mini-btn sp-mini-sm" data-sp-about-download hidden>Télécharger</button>' +
              '</div>' +
              '<div class="sp-news" data-sp-about-news-list hidden></div>' +
              '<div class="sp-hint" data-sp-about-update-note>Vérifie la dernière version publiée sur GitHub (connexion requise).</div>' +
            '</div>' +
          '</section>' +

          /* ------------------------------ PRÉRÉGLAGES ----------------------------- */
          '<section class="sp-tabpanel" id="sp-tab-presets" data-sp-tabpanel="presets" role="tabpanel" aria-labelledby="sp-tab-btn-presets" hidden>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Mes préréglages</div><span class="sp-count">Stockés sur ce PC</span></div>' +
              '<div class="sp-field-row">' +
                '<select class="sp-select" data-sp-preset-select aria-label="Préréglages enregistrés"></select>' +
                '<button type="button" class="sp-mini-btn" data-sp-preset-apply>Appliquer</button>' +
              '</div>' +
              '<div class="sp-field-row">' +
                '<input class="sp-input" data-sp-preset-name type="text" maxlength="28" placeholder="Nom du préréglage" autocomplete="off" spellcheck="false" aria-label="Nom du préréglage">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost" data-sp-preset-save>Enregistrer</button>' +
              '</div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-preset-delete>Supprimer</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-preset-transfer aria-expanded="false">Exporter / Importer</button>' +
              '</div>' +
              '<div class="sp-transfer" data-sp-transfer hidden>' +
                '<textarea class="sp-textarea" data-sp-transfer-text rows="5" spellcheck="false" placeholder="Colle ici un export JSON puis clique sur « Importer le JSON »."></textarea>' +
                '<div class="sp-field-row">' +
                  '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-transfer-copy>Copier l\u2019export</button>' +
                  '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-transfer-import>Importer le JSON</button>' +
                '</div>' +
              '</div>' +
              '<div class="sp-hint" data-sp-preset-note>Les préréglages enregistrent thème, fond, accent, opacité, effets et options (pas le pseudo).</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Sauvegarde complète</div><span class="sp-count">Réglages + playlists</span></div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-backup-download>Télécharger la sauvegarde</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-backup-pick>Restaurer un fichier…</button>' +
              '</div>' +
              '<input type="file" accept="application/json,.json" data-sp-backup-file hidden>' +
              '<div class="sp-hint" data-sp-backup-note>Un seul fichier JSON avec tes réglages, tes préréglages, tes playlists locales, le volume du lecteur et ton image de fond. À conserver pour changer de PC.</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Sauvegarde automatique</div><span class="sp-count" data-sp-autobak-state>—</span></div>' +
              '<div class="sp-field-row">' +
                '<select class="sp-select" data-sp-autobak-every aria-label="Fréquence de la sauvegarde automatique">' +
                  '<option value="7">Chaque semaine</option><option value="1">Chaque jour</option><option value="30">Chaque mois</option><option value="off">Désactivée</option>' +
                '</select>' +
                '<button type="button" class="sp-mini-btn" data-sp-autobak-now>Sauvegarder maintenant</button>' +
              '</div>' +
              '<div class="sp-hint" data-sp-autobak-note>Copies JSON enregistrées dans Data\\Backups (12 sauvegardes auto conservées, les plus anciennes sont supprimées).</div>' +
            '</div>' +
            '<div class="sp-card sp-card-quiet">' +
              '<div class="sp-card-title">Comment ça marche</div>' +
              '<div class="sp-hint">Enregistre un look complet (thème, fond, accent, opacité, effets, options) puis recharge-le en un clic. « Exporter / Importer » échange tes préréglages en JSON, d\u2019un PC à l\u2019autre si tu veux.</div>' +
            '</div>' +
          '</section>' +

          /* ------------------------------ MA MUSIQUE ------------------------------ */
          '<section class="sp-tabpanel" id="sp-tab-music" data-sp-tabpanel="music" role="tabpanel" aria-labelledby="sp-tab-btn-music" hidden>' +
            '<div class="sp-media-status" data-sp-media-statusbar>' +
              '<span class="sp-dot" data-sp-media-dot></span><span data-sp-media-status>Connexion au serveur local…</span>' +
            '</div>' +
            '<div class="sp-card">' +
              '<div class="sp-card-title"><span class="sp-card-ico">' + UI.down + '</span>Ajouter par URL ou par nom</div>' +
              '<div class="sp-field-row">' +
                '<input class="sp-input" data-sp-media-url type="text" placeholder="Lien YouTube, playlist… ou nom d\u2019un titre" autocomplete="off" spellcheck="false" aria-label="Lien ou nom à ajouter">' +
                '<button type="button" class="sp-mini-btn" data-sp-media-go>Ajouter</button>' +
              '</div>' +
              '<div class="sp-grid2">' +
                '<label class="sp-mini-field"><span>Format</span><select class="sp-select" data-sp-media-mode aria-label="Format de téléchargement"></select></label>' +
                '<label class="sp-mini-field"><span>Playlist cible</span><select class="sp-select" data-sp-media-target aria-label="Playlist cible"></select></label>' +
              '</div>' +
              '<div class="sp-grid2">' +
                '<label class="sp-mini-field"><span>Titre (facultatif)</span><input class="sp-input" data-sp-media-title maxlength="120" placeholder="Auto si vide" autocomplete="off" aria-label="Titre personnalisé"></label>' +
                '<label class="sp-mini-field"><span>Auteur (facultatif)</span><input class="sp-input" data-sp-media-artist maxlength="80" placeholder="Auto si vide" autocomplete="off" aria-label="Auteur personnalisé"></label>' +
              '</div>' +
              '<label class="sp-check"><input type="checkbox" data-sp-media-playlist><span class="sp-check-box">' + UI.check + '</span><span>Tout télécharger si le lien est une playlist</span></label>' +
              '<div class="sp-yt-res" data-sp-search hidden></div>' +
              '<div class="sp-job" data-sp-job hidden></div>' +
              '<div class="sp-ytdlp-row"><span class="sp-ytdlp-ver" data-sp-ytdlp-version>yt-dlp : vérification…</span><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-ytdlp-update>Mettre à jour yt-dlp</button></div>' +
              '<div class="sp-hint" data-sp-media-hint>Colle un lien YouTube (ou d\u2019une playlist) ou tape un nom : choisis parmi les résultats proposés, puis le serveur local télécharge l\u2019audio (M4A) ou la vidéo (MP4) dans Data\\LocalMusic. Les ajouts s\u2019enchaînent dans la file d\u2019attente ci-dessus. La pochette et les infos viennent de la vidéo, ou des tags du fichier importé.</div>' +
            '</div>' +
            '<div class="sp-card">' +
              '<div class="sp-card-title"><span class="sp-card-ico">' + UI.plus + '</span>Importer des fichiers ou un dossier</div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-media-files>Choisir des fichiers…</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-media-folder>Importer un dossier…</button>' +
              '</div>' +
              '<div class="sp-field-row">' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-media-refresh>Actualiser</button>' +
              '</div>' +
              '<input type="file" multiple accept="audio/*,video/mp4,.mp3,.m4a,.mp4,.m4v,.webm,.ogg,.oga,.opus,.wav,.flac,.aac,.mov" data-sp-media-file-input hidden>' +
              '<input type="file" webkitdirectory multiple data-sp-media-folder-input hidden>' +
              '<div class="sp-hint">MP3, M4A, MP4, WebM, OGG, WAV, FLAC… Titre, artiste et pochette sont lus automatiquement dans les tags (ID3, M4A, FLAC) ; le nom du fichier sert de titre à défaut. Tu peux aussi glisser-déposer fichiers ou dossiers dans cet onglet.</div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Playlists</div><span class="sp-pl-head-act"><button type="button" class="sp-link-btn" data-sp-pl-import>Importer M3U…</button><button type="button" class="sp-link-btn" data-sp-pl-new>+ Nouvelle playlist</button></span></div>' +
              '<input type="file" accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl" data-sp-m3u-file hidden>' +
              '<div class="sp-field-row sp-pl-new" data-sp-pl-new-row hidden>' +
                '<input class="sp-input" data-sp-pl-new-name maxlength="40" placeholder="Nom de la playlist" autocomplete="off" aria-label="Nom de la nouvelle playlist">' +
                '<button type="button" class="sp-mini-btn" data-sp-pl-create>Créer</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost" data-sp-pl-cancel>Annuler</button>' +
              '</div>' +
              '<div class="sp-pl-list" data-sp-pl-list></div>' +
              '<div class="sp-pl-detail" data-sp-pl-detail hidden></div>' +
            '</div>' +
            '<div class="sp-block">' +
              '<div class="sp-block-head"><div class="sp-label">Bibliothèque</div><span class="sp-count" data-sp-lib-count>0 titre</span></div>' +
              '<div class="sp-lib-tools">' +
                '<input class="sp-input sp-lib-filter" data-sp-lib-filter type="search" placeholder="Filtrer par titre ou auteur…" autocomplete="off" spellcheck="false" aria-label="Filtrer la bibliothèque">' +
                '<select class="sp-select sp-lib-sort" data-sp-lib-sort aria-label="Trier la bibliothèque"></select>' +
              '</div>' +
              '<div class="sp-field-row sp-lib-actions">' +
                '<button type="button" class="sp-mini-btn sp-mini-grow" data-sp-lib-play>' + UI.play + '&nbsp;Tout lire</button>' +
                '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-grow" data-sp-lib-shuffle>' + UI.shuffle + '&nbsp;Aléatoire</button>' +
              '</div>' +
              '<div class="sp-lib" data-sp-lib></div>' +
            '</div>' +
          '</section>' +
        '</div>' +
        '<footer class="sp-foot">' +
          '<button type="button" class="sp-btn sp-btn-ghost sp-foot-btn" data-sp-reset>Réinitialiser</button>' +
          '<div class="sp-foot-note">Appliqué en direct<br>et gardé pour les prochains lancements</div>' +
        '</footer>' +
      '</aside>';

    var sortSel = root.querySelector('[data-sp-lib-sort]');
    if (sortSel) {
      for (var so = 0; so < MEDIA_SORTS.length; so++) {
        var soo = document.createElement('option');
        soo.value = MEDIA_SORTS[so].id;
        soo.textContent = MEDIA_SORTS[so].label;
        sortSel.appendChild(soo);
      }
    }

    // Thèmes (tuiles avec mini-aperçu de la palette)
    var th = root.querySelector('[data-sp-themes]');
    for (var i = 0; i < THEMES.length; i++) {
      var tt = THEMES[i];
      var tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'sp-theme';
      tb.setAttribute('data-sp-theme-btn', tt.id);
      tb.title = tt.label;
      var r = tt.rgb;
      tb.style.background = 'linear-gradient(155deg, rgb(' + r[0] + ',' + r[1] + ',' + r[2] + ') 0%, rgb(' + Math.round(r[0] * 0.55 + 4) + ',' + Math.round(r[1] * 0.55 + 4) + ',' + Math.round(r[2] * 0.55 + 6) + ') 100%)';
      tb.style.setProperty('--tile-accent', tt.accent);
      tb.innerHTML = '<span class="sp-theme-bar"></span><span class="sp-theme-name">' + tt.label + '</span>';
      th.appendChild(tb);
    }

    // Fonds : photos (dont « Aucun »), fonds animés, image perso
    var wPhoto = root.querySelector('[data-sp-walls-photo]');
    var wAnim = root.querySelector('[data-sp-walls-anim]');
    var counted = 0;
    wPhoto.appendChild(makeWallTile('none', 'Aucun'));
    for (var w = 0; w < WALLPAPERS.length; w++) {
      var wp = WALLPAPERS[w];
      if (wp.anim) wAnim.appendChild(makeWallTile(wp.id, wp.label));
      else { wPhoto.appendChild(makeWallTile(wp.id, wp.label)); counted++; }
    }
    var pc = root.querySelector('[data-sp-walls-photo-count]');
    if (pc) pc.textContent = counted + ' photos';
    root.querySelector('[data-sp-walls-custom]').appendChild(makeWallTile('custom', 'Mon image'));

    // Pastilles de couleur + couleur personnalisée
    var sw = root.querySelector('[data-sp-swatches]');
    for (var a = 0; a < ACCENTS.length; a++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sp-swatch';
      b.setAttribute('data-sp-accent', ACCENTS[a]);
      b.title = ACCENTS[a];
      b.setAttribute('aria-label', 'Couleur ' + ACCENTS[a]);
      b.style.background = ACCENTS[a];
      sw.appendChild(b);
    }
    var wrap = document.createElement('label');
    wrap.className = 'sp-color-wrap';
    wrap.title = 'Couleur personnalisée';
    wrap.innerHTML = '<input type="color" data-sp-custom-color aria-label="Couleur personnalisée">';
    sw.appendChild(wrap);

    // Interrupteurs : effets puis options
    var fx = root.querySelector('[data-sp-fx-toggles]');
    for (var f = 0; f < FX_TOGGLES.length; f++) {
      fx.appendChild(makeToggleRow(FX_TOGGLES[f].title, FX_TOGGLES[f].desc, 'data-sp-toggle="' + FX_TOGGLES[f].key + '"', ''));
    }
    var tog = root.querySelector('[data-sp-toggles]');
    for (var k = 0; k < TOGGLES.length; k++) {
      tog.appendChild(makeToggleRow(TOGGLES[k].title, TOGGLES[k].desc, 'data-sp-toggle="' + TOGGLES[k].key + '"', ''));
    }
    var sub = root.querySelector('[data-sp-subtoggles]');
    for (var st = 0; st < SUBTOGGLES.length; st++) {
      sub.appendChild(makeToggleRow(SUBTOGGLES[st].title, SUBTOGGLES[st].desc, 'data-sp-subtoggle="' + SUBTOGGLES[st].part + '"', ' sp-toggle-sub'));
    }

    var sf = root.querySelector('[data-sp-sleep-fade]');
    if (sf) sf.appendChild(makeToggleRow('Fondu de fin', 'Baisse le volume du lecteur local pendant les 20 dernières secondes', 'data-sp-toggle="sleepFade"', ''));

    var rt = root.querySelector('[data-sp-rotate-toggle]');
    if (rt) rt.appendChild(makeToggleRow('Diaporama automatique', 'Change de photo de fond à intervalle régulier', 'data-sp-toggle="wallRotate"', ''));

    var nl = root.querySelector('[data-sp-about-news-list]');
    if (nl) {
      var nh = '<div class="sp-news-title">Nouveautés v' + VERSION + '</div>';
      for (var ni = 0; ni < NEWS.length; ni++) nh += '<div class="sp-news-row"><b>' + esc(NEWS[ni][0]) + '</b><span>' + esc(NEWS[ni][1]) + '</span></div>';
      nl.innerHTML = nh;
    }

    wirePanel(root);
    return root;
  }

  function makeToggleRow(title, desc, inputAttr, rowClass) {
    var row = document.createElement('label');
    row.className = 'sp-toggle-row' + (rowClass || '');
    row.innerHTML =
      '<div class="sp-toggle-copy">' +
        '<div class="sp-toggle-title"></div>' +
        '<div class="sp-toggle-desc"></div>' +
      '</div>' +
      '<input type="checkbox" ' + inputAttr + '>' +
      '<span class="sp-switch"></span>';
    row.querySelector('.sp-toggle-title').textContent = title;
    row.querySelector('.sp-toggle-desc').textContent = desc;
    return row;
  }

  function makeWallTile(id, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.title = label;
    if (id === 'none') {
      b.className = 'sp-wall sp-wall-none';
      b.setAttribute('data-sp-wall', 'none');
      b.innerHTML = '<b>\u2205</b><span>Aucun</span>';
    } else if (id === 'custom') {
      b.className = 'sp-wall sp-wall-add';
      b.setAttribute('data-sp-wall', 'custom');
      b.innerHTML = '<b data-sp-custom-plus>+</b><span>Mon image</span>';
    } else {
      var w = wallpaperById(id);
      var anim = !!(w && w.anim);
      b.className = 'sp-wall' + (anim ? ' sp-wall-anim' : '');
      b.setAttribute('data-sp-wall', id);
      if (!anim) b.style.backgroundImage = 'url("' + WALLPAPER_BASE + id + '.jpg")';
      b.innerHTML = '<span>' + label + '</span>';
    }
    return b;
  }

  function wirePanel(root) {
    // Empêche les raccourcis clavier / clics globaux de Spotify de réagir depuis le panneau.
    var events = ['keydown', 'keypress', 'keyup', 'mousedown', 'mouseup', 'click', 'dblclick', 'pointerdown', 'pointerup', 'wheel', 'contextmenu', 'input', 'change'];
    for (var i = 0; i < events.length; i++) root.addEventListener(events[i], stop, false);

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#sp-panel-backdrop') || t.closest('[data-sp-close]')) { closePanel(); return; }
      if (t.closest('[data-sp-head-zen]')) { toggleZen(); return; }
      if (t.closest('[data-sp-repair-close]')) { repairDismissed = true; syncPanel(); return; }

      /* Onglets */
      var tab = t.closest('[data-sp-tab]');
      if (tab) { setTab(tab.getAttribute('data-sp-tab'), true); return; }

      /* Apparence */
      var th = t.closest('[data-sp-theme-btn]');
      if (th) { setTheme(th.getAttribute('data-sp-theme-btn')); return; }
      var acc = t.closest('[data-sp-accent]');
      if (acc) { setAccent(acc.getAttribute('data-sp-accent')); return; }
      if (t.closest('[data-sp-pseudo-apply]')) { commitPseudo(); return; }
      if (t.closest('[data-sp-reset]')) { resetOverrides(); return; }

      /* Fonds */
      var wl = t.closest('[data-sp-wall]');
      if (wl) {
        var wid = wl.getAttribute('data-sp-wall');
        if (wid === 'custom' && !customWallpaper()) { pickWallpaperFile(); return; }
        setWallpaper(wid);
        if (state.wallRotate) syncWallRotation(true);
        return;
      }
      if (t.closest('[data-sp-wall-pick]')) { pickWallpaperFile(); return; }
      if (t.closest('[data-sp-wall-next]')) { nextWallpaper(true); return; }

      /* Outils */
      var sl = t.closest('[data-sp-sleep]');
      if (sl) { setSleepTimer(sl.getAttribute('data-sp-sleep')); return; }
      var act = t.closest('[data-sp-action]');
      if (act) {
        var action = act.getAttribute('data-sp-action');
        if (action === 'wrapped') { closePanel(); openWrapped(); }
        else if (action === 'topsongs') { closePanel(); openTopSongs(); }
        else if (action === 'lyrics') { closePanel(); openLyrics(); }
        return;
      }
      if (t.closest('[data-sp-clear-cache]')) { askClearCache(); return; }
      if (t.closest('[data-sp-clear-ok]')) { confirmClearCache(); return; }
      if (t.closest('[data-sp-clear-cancel]')) { toolUi.clearConfirm = false; setMaintNote(''); syncMaintUi(); return; }
      if (t.closest('[data-sp-open-folder]')) { openFolder('root'); return; }
      if (t.closest('[data-sp-about-news]')) { toolUi.newsOpen = !toolUi.newsOpen; syncAboutUi(); return; }
      if (t.closest('[data-sp-about-update]')) { checkPortableUpdate(); return; }
      if (t.closest('[data-sp-about-download]') || t.closest('[data-sp-update-go]')) { if (toolUi.release && toolUi.release.updateAvailable) openReleaseUrl(toolUi.release.url); return; }

      /* Préréglages */
      if (t.closest('[data-sp-preset-apply]')) { applySelectedPreset(); return; }
      if (t.closest('[data-sp-preset-save]')) { savePresetFromInput(); return; }
      if (t.closest('[data-sp-preset-delete]')) { deleteSelectedPreset(); return; }
      if (t.closest('[data-sp-preset-transfer]')) { toggleTransfer(); return; }
      if (t.closest('[data-sp-transfer-copy]')) { copyTransfer(); return; }
      if (t.closest('[data-sp-transfer-import]')) { importTransfer(); return; }
      if (t.closest('[data-sp-backup-download]')) { downloadBackup(); return; }
      if (t.closest('[data-sp-backup-pick]')) { if (els.backupFile) { try { els.backupFile.click(); } catch (eB) { } } return; }
      if (t.closest('[data-sp-autobak-now]')) { manualBackupNow(); return; }

      /* Ma musique */
      if (t.closest('[data-sp-media-go]')) { addFromUrl(); return; }
      var jc = t.closest('[data-sp-job-cancel]');
      if (jc) {
        var jr = jc.closest('[data-sp-job-item]');
        cancelMediaJob(jr ? jr.getAttribute('data-sp-job-item') : '');
        return;
      }
      var ytp = t.closest('[data-sp-yt-pick]');
      if (ytp) { pickSearchResult(toInt(ytp.getAttribute('data-sp-yt-pick'), -1)); return; }
      if (t.closest('[data-sp-yt-close]')) { mediaUi.search = null; renderSearch(); syncMediaStatus(); return; }
      if (t.closest('[data-sp-ytdlp-update]')) { updateYtdlp(); return; }
      var mf = t.closest('[data-sp-media-files]');
      if (mf) { if (els.mediaFile) { try { els.mediaFile.click(); } catch (e1) { } } return; }
      var mfd = t.closest('[data-sp-media-folder]');
      if (mfd) { if (els.mediaFolder) { try { els.mediaFolder.click(); } catch (e1b) { } } return; }
      var mr = t.closest('[data-sp-media-refresh]');
      if (mr) { refreshMedia(true); return; }
      if (t.closest('[data-sp-pl-import]')) { if (els.m3uFile) { try { els.m3uFile.click(); } catch (e1c) { } } return; }
      var plExp = t.closest('[data-sp-pl-export]');
      if (plExp) { exportPlaylistM3U(plExp.getAttribute('data-sp-pl-export')); return; }
      if (t.closest('[data-sp-lib-play]')) { playLibrary(false); return; }
      if (t.closest('[data-sp-lib-shuffle]')) { playLibrary(true); return; }
      if (t.closest('[data-sp-pl-new]')) { showNewPlaylistRow(true); return; }
      if (t.closest('[data-sp-pl-cancel]')) { showNewPlaylistRow(false); return; }
      if (t.closest('[data-sp-pl-create]')) { createPlaylistFromInput(); return; }
      var plSel = t.closest('[data-sp-pl-select]');
      if (plSel) { selectPlaylist(plSel.getAttribute('data-sp-pl-select')); return; }
      var plPlay = t.closest('[data-sp-pl-play]');
      if (plPlay) { playPlaylist(plPlay.getAttribute('data-sp-pl-play'), false); return; }
      var plSh = t.closest('[data-sp-pl-shuffle]');
      if (plSh) { playPlaylist(plSh.getAttribute('data-sp-pl-shuffle'), true); return; }
      var plRen = t.closest('[data-sp-pl-rename]');
      if (plRen) { startRenamePlaylist(plRen.getAttribute('data-sp-pl-rename')); return; }
      if (t.closest('[data-sp-pl-rename-ok]')) { commitRenamePlaylist(); return; }
      if (t.closest('[data-sp-pl-rename-cancel]')) { mediaUi.renaming = null; renderMusicTab(); return; }
      var plDel = t.closest('[data-sp-pl-del]');
      if (plDel) { mediaUi.confirmPl = plDel.getAttribute('data-sp-pl-del'); renderMusicTab(); return; }
      var plDelOk = t.closest('[data-sp-pl-del-ok]');
      if (plDelOk) { deletePlaylist(plDelOk.getAttribute('data-sp-pl-del-ok')); return; }
      if (t.closest('[data-sp-pl-del-cancel]')) { mediaUi.confirmPl = null; renderMusicTab(); return; }
      var plRm = t.closest('[data-sp-pl-rm]');
      if (plRm) { removeFromSelectedPlaylist(plRm.getAttribute('data-sp-pl-rm')); return; }
      var plUp = t.closest('[data-sp-pl-up]');
      if (plUp) { moveInSelectedPlaylist(plUp.getAttribute('data-sp-pl-up'), -1); return; }
      var plDown = t.closest('[data-sp-pl-down]');
      if (plDown) { moveInSelectedPlaylist(plDown.getAttribute('data-sp-pl-down'), 1); return; }
      var trPlay = t.closest('[data-sp-tr-play]');
      if (trPlay) { playFromLibraryOrPlaylist(trPlay.getAttribute('data-sp-tr-play')); return; }
      var trAdd = t.closest('[data-sp-tr-add]');
      if (trAdd) { addTrackToSelectedPlaylist(trAdd.getAttribute('data-sp-tr-add')); return; }
      var trEdit = t.closest('[data-sp-tr-edit]');
      if (trEdit) { mediaUi.editing = trEdit.getAttribute('data-sp-tr-edit'); mediaUi.confirmDel = null; renderMusicTab(); var inp = root.querySelector('[data-sp-tr-edit-title]'); if (inp) { try { inp.focus(); } catch (e2) { } } return; }
      if (t.closest('[data-sp-tr-edit-cancel]')) { mediaUi.editing = null; renderMusicTab(); return; }
      var trSave = t.closest('[data-sp-tr-edit-save]');
      if (trSave) { saveTrackEdit(trSave.getAttribute('data-sp-tr-edit-save')); return; }
      var trCover = t.closest('[data-sp-tr-cover]');
      if (trCover) { mediaUi.coverTarget = trCover.getAttribute('data-sp-tr-cover'); if (els.trCoverInput) { try { els.trCoverInput.click(); } catch (e3) { } } return; }
      var trDel = t.closest('[data-sp-tr-del]');
      if (trDel) { mediaUi.confirmDel = trDel.getAttribute('data-sp-tr-del'); mediaUi.editing = null; renderMusicTab(); return; }
      var trDelOk = t.closest('[data-sp-tr-del-ok]');
      if (trDelOk) { deleteTrack(trDelOk.getAttribute('data-sp-tr-del-ok')); return; }
      if (t.closest('[data-sp-tr-del-cancel]')) { mediaUi.confirmDel = null; renderMusicTab(); return; }
    });

    root.addEventListener('input', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.matches('[data-sp-pseudo]')) {
        state.pseudo = cleanPseudoLive(t.value);
        saveState();
        updateTexts();
        updateStage();
      } else if (t.matches('[data-sp-custom-color]')) {
        setAccent(t.value);
      } else if (t.matches('[data-sp-opacity]')) {
        state.panelOpacity = clampOpacity(t.value);
        saveState();
        applyTheme();
        paintRange(t);
        if (els.opacityVal) setText(els.opacityVal, state.panelOpacity + ' %');
      } else if (t.matches('[data-sp-walldim]')) {
        state.wallDim = clampWallDim(t.value);
        saveState();
        applyTheme();
        paintRange(t);
        if (els.wallDimVal) setText(els.wallDimVal, state.wallDim + ' %');
        updateStage();
      } else if (t.matches('[data-sp-wallblur]')) {
        state.wallBlur = clampWallBlur(t.value);
        saveState();
        applyTheme();
        paintRange(t);
        if (els.wallBlurVal) setText(els.wallBlurVal, state.wallBlur + ' px');
      } else if (t.matches('[data-sp-glass]')) {
        state.glass = clampGlass(t.value);
        saveState();
        applyTheme();
        paintRange(t);
        if (els.glassVal) setText(els.glassVal, state.glass + ' px');
      } else if (t.matches('[data-sp-lib-filter]')) {
        mediaUi.filter = String(t.value || '');
        renderLibraryOnly();
      }
    });

    root.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.matches('[data-sp-toggle]')) {
        var key = t.getAttribute('data-sp-toggle');
        if (key === 'autoTheme' && !t.checked) state.background = autoThemeId();
        state[key] = !!t.checked;
        saveState();
        if (key === 'cleanHome') unhideAll();
        applyAll();
      } else if (t.matches('[data-sp-subtoggle]')) {
        var part = t.getAttribute('data-sp-subtoggle');
        if (!state.cleanParts) state.cleanParts = cloneCleanParts();
        state.cleanParts[part] = !!t.checked;
        saveState();
        unhideAll();
        applyAll();
      } else if (t.matches('[data-sp-rotate-every]')) {
        state.wallEvery = clampWallEvery(t.value);
        saveState();
        syncWallRotation(true);
      } else if (t.matches('[data-sp-lib-sort]')) {
        mediaUi.sort = normalizeSort(t.value);
        saveSortPref();
        renderLibraryOnly();
      } else if (t.matches('[data-sp-wall-file]')) {
        var f = t.files && t.files[0];
        handleWallpaperFile(f);
        try { t.value = ''; } catch (e2) { }
      } else if (t.matches('[data-sp-backup-file]')) {
        var bf = t.files && t.files[0];
        try { t.value = ''; } catch (e2b) { }
        importBackupFile(bf);
      } else if (t.matches('[data-sp-media-file-input]')) {
        var list = t.files ? Array.prototype.slice.call(t.files) : [];
        try { t.value = ''; } catch (e3) { }
        importMediaFiles(list);
      } else if (t.matches('[data-sp-media-folder-input]')) {
        var dlist = t.files ? Array.prototype.slice.call(t.files) : [];
        try { t.value = ''; } catch (e3b) { }
        importMediaFiles(dlist);
      } else if (t.matches('[data-sp-m3u-file]')) {
        var mf3 = t.files && t.files[0];
        try { t.value = ''; } catch (e3c) { }
        importM3UFile(mf3);
      } else if (t.matches('[data-sp-autobak-every]')) {
        var abv = t.value;
        if (abv === 'off') autoBak.enabled = false;
        else {
          autoBak.enabled = true;
          var abd = toInt(abv, 7);
          autoBak.everyDays = AUTO_BACKUP_DAYS.indexOf(abd) >= 0 ? abd : 7;
        }
        saveAutoBackup();
        syncAutoBackupUi();
        if (autoBackupDue(autoBak, Date.now())) checkAutoBackup();
      } else if (t.matches('[data-sp-discord-keep]')) {
        discordKeep.enabled = !!t.checked;
        saveDiscordKeep();
        syncDiscordKeepUi();
      } else if (t.matches('[data-sp-lyrics-online]')) {
        setLyricsOnline(!!t.checked);
      } else if (t.matches('[data-sp-tr-cover-input]')) {
        var cf = t.files && t.files[0];
        var target = mediaUi.coverTarget;
        try { t.value = ''; } catch (e4) { }
        mediaUi.coverTarget = null;
        if (cf && target) uploadTrackCover(target, cf);
      }
    });

    root.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t || !t.matches) return;
      if (t.matches('[data-sp-pseudo]') && e.key === 'Enter') { e.preventDefault(); commitPseudo(); t.blur(); }
      else if (t.matches('[data-sp-preset-name]') && e.key === 'Enter') { e.preventDefault(); savePresetFromInput(); }
      else if (t.matches('[data-sp-media-url]') && e.key === 'Enter') { e.preventDefault(); addFromUrl(); }
      else if (t.matches('[data-sp-pl-new-name]') && e.key === 'Enter') { e.preventDefault(); createPlaylistFromInput(); }
      else if (t.matches('[data-sp-pl-rename-input]') && e.key === 'Enter') { e.preventDefault(); commitRenamePlaylist(); }
      else if (t.matches('[data-sp-tr-edit-title], [data-sp-tr-edit-artist]') && e.key === 'Enter') {
        e.preventDefault();
        var row = t.closest('[data-sp-track]');
        if (row) saveTrackEdit(row.getAttribute('data-sp-track'));
      }
    });

    // Flèches du clavier dans la barre d'onglets (modèle ARIA tablist).
    root.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t || !t.closest || !t.closest('[data-sp-tab]')) return;
      var key = e.key;
      if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
      e.preventDefault();
      var cur = t.closest('[data-sp-tab]').getAttribute('data-sp-tab');
      var idx = 0;
      for (var k = 0; k < TABS.length; k++) if (TABS[k].id === cur) idx = k;
      if (key === 'ArrowLeft') idx = (idx + TABS.length - 1) % TABS.length;
      else if (key === 'ArrowRight') idx = (idx + 1) % TABS.length;
      else if (key === 'Home') idx = 0;
      else idx = TABS.length - 1;
      setTab(TABS[idx].id, true);
      var nb = root.querySelector('[data-sp-tab="' + TABS[idx].id + '"]');
      if (nb) { try { nb.focus(); } catch (e2) { } }
    });

    root.addEventListener('focusout', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('[data-sp-pseudo]')) commitPseudo();
    });

    // Inclinaison 3D de l'aperçu (Apparence) : deux variables CSS écrites au pointeur.
    var stage = root.querySelector('[data-sp-stage]');
    if (stage) {
      var resetStage = function () {
        stage.style.removeProperty('--rx');
        stage.style.removeProperty('--ry');
        stage.style.removeProperty('--mx');
        stage.style.removeProperty('--my');
      };
      stage.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (prefersSystemReduce() || state.reduceMotion || state.tilt3d === false) return;
        var r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        stage.style.setProperty('--ry', (x * 24).toFixed(2) + 'deg');
        stage.style.setProperty('--rx', (-y * 18).toFixed(2) + 'deg');
        stage.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(1) + '%');
        stage.style.setProperty('--my', ((y + 0.5) * 100).toFixed(1) + '%');
      });
      stage.addEventListener('pointerleave', resetStage);
      stage.addEventListener('pointercancel', resetStage);
    }

    // Raccourcis globaux (capture, avant les raccourcis Spotify) :
    //   Échap ferme le panneau, Tab reste piégé dans le panneau, Ctrl+Alt+Z bascule le mode Zen.
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey) {
        if (e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          e.stopPropagation();
          toggleZen();
          return;
        }
        // Lecteur local : Ctrl+Alt+Espace (lecture/pause), Ctrl+Alt+←/→ (précédent/suivant).
        if (mp.id && (e.code === 'Space' || e.key === ' ')) {
          e.preventDefault();
          e.stopPropagation();
          togglePlayLocal();
          return;
        }
        if (mp.id && e.code === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          skipLocal(1, true);
          return;
        }
        if (mp.id && e.code === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          skipLocal(-1, true);
          return;
        }
      }
      if (!panelOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePanel();
      } else if (e.key === 'Tab') {
        trapFocus(e);
      }
    }, true);
  }

  function panelFocusables() {
    if (!els.panel) return [];
    var nodes = els.panel.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent === null) continue;
      if (nodes[i].closest('[hidden]')) continue;
      out.push(nodes[i]);
    }
    return out;
  }

  function trapFocus(e) {
    var list = panelFocusables();
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0], last = list[list.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || active === els.panel || !els.panel.contains(active)) {
        e.preventDefault();
        try { last.focus(); } catch (err) { }
      }
    } else if (active === last) {
      e.preventDefault();
      try { first.focus(); } catch (err) { }
    }
  }

  function setWallNote(text) {
    if (els.wallNote) setText(els.wallNote, text);
  }

  function setPresetNote(text) {
    if (els.presetNote) setText(els.presetNote, text);
  }

  function pickWallpaperFile() {
    if (els.wallFile) { try { els.wallFile.click(); } catch (e) { } }
  }

  function handleWallpaperFile(file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { setWallNote('Format non reconnu : choisis une image JPG, PNG ou WebP.'); return; }
    if (file.size > 25 * 1024 * 1024) { setWallNote('Image trop lourde (25 Mo maximum).'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var attempts = [{ mw: 1920, mh: 1080, q: 0.82 }, { mw: 1280, mh: 720, q: 0.72 }, { mw: 1024, mh: 576, q: 0.62 }];
          var data = null;
          for (var i = 0; i < attempts.length; i++) {
            var a = attempts[i];
            var scale = Math.min(1, a.mw / w, a.mh / h);
            var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
            var ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cw, ch);
            data = cv.toDataURL('image/jpeg', a.q);
            if (saveCustomWallpaper(data)) break;
            data = null;
          }
          if (!data) { setWallNote('Image trop lourde pour être enregistrée. Essaie une image plus petite.'); return; }
          state.wallpaper = 'custom';
          saveState();
          applyTheme();
          syncPanel();
          setWallNote('Fond personnalisé appliqué et conservé sur cet ordinateur.');
        } catch (e) { setWallNote('Impossible de lire cette image.'); }
      };
      img.onerror = function () { setWallNote('Impossible de lire cette image.'); };
      img.src = reader.result;
    };
    reader.onerror = function () { setWallNote('Lecture du fichier impossible.'); };
    reader.readAsDataURL(file);
  }

  /* ------------------------------------------------------------------ */
  /* Préréglages : interface du panneau                                  */
  /* ------------------------------------------------------------------ */
  function syncPresetUi() {
    if (!els.presetSelect) return;
    var list = loadPresets();
    var sig = '';
    for (var i = 0; i < list.length; i++) sig += list[i].name + '\u0001';
    if (sig === presetSig) return;
    var prev = els.presetSelect.value;
    els.presetSelect.innerHTML = '';
    var opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = list.length ? '— Choisir un préréglage —' : '— Aucun préréglage —';
    els.presetSelect.appendChild(opt0);
    for (var j = 0; j < list.length; j++) {
      var o = document.createElement('option');
      o.value = list[j].name;
      o.textContent = list[j].name;
      els.presetSelect.appendChild(o);
    }
    presetSig = sig;
    if (prev) {
      for (var k = 0; k < list.length; k++) if (list[k].name === prev) { els.presetSelect.value = prev; break; }
    }
  }

  function savePresetFromInput() {
    var name = cleanPresetName(els.presetName ? els.presetName.value : '');
    if (!name) name = 'Préréglage ' + (loadPresets().length + 1);
    var list = loadPresets();
    var settings = capturePresetSettings();
    var found = -1;
    for (var i = 0; i < list.length; i++) if (list[i].name.toLowerCase() === name.toLowerCase()) { found = i; break; }
    if (found >= 0) list[found] = { name: list[found].name, settings: settings };
    else list.push({ name: name, settings: settings });
    if (!savePresets(list)) { setPresetNote('Impossible d\u2019enregistrer le préréglage (stockage plein ?).'); return; }
    if (els.presetName) els.presetName.value = '';
    presetSig = null;
    syncPresetUi();
    if (els.presetSelect) els.presetSelect.value = list[found >= 0 ? found : list.length - 1].name;
    setPresetNote('Préréglage « ' + name + ' » enregistré.');
  }

  function applySelectedPreset() {
    var name = els.presetSelect ? els.presetSelect.value : '';
    if (!name) { setPresetNote('Choisis d\u2019abord un préréglage dans la liste.'); return; }
    var list = loadPresets(), p = null;
    for (var i = 0; i < list.length; i++) if (list[i].name === name) p = list[i];
    if (!p) { setPresetNote('Préréglage introuvable.'); presetSig = null; syncPresetUi(); return; }
    applyPresetSettings(p.settings);
    setPresetNote('Préréglage « ' + p.name + ' » appliqué.');
  }

  function deleteSelectedPreset() {
    var name = els.presetSelect ? els.presetSelect.value : '';
    if (!name) { setPresetNote('Choisis d\u2019abord un préréglage à supprimer.'); return; }
    var list = loadPresets(), out = [], removed = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].name === name) { removed = true; continue; }
      out.push(list[i]);
    }
    if (!removed) { presetSig = null; syncPresetUi(); return; }
    savePresets(out);
    presetSig = null;
    syncPresetUi();
    if (els.presetSelect) els.presetSelect.value = '';
    setPresetNote('Préréglage « ' + name + ' » supprimé.');
  }

  function toggleTransfer() {
    if (!els.transferWrap) return;
    var open = els.transferWrap.hidden;
    els.transferWrap.hidden = !open;
    if (els.transferBtn) els.transferBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (els.transferText) {
        els.transferText.value = JSON.stringify(exportPresetsPayload(), null, 2);
        try { els.transferText.focus(); els.transferText.select(); } catch (e) { }
      }
      setPresetNote('Export de tous les préréglages ci-dessus : copie le texte, ou remplace-le par un export à importer puis clique sur « Importer le JSON ».');
    }
  }

  function copyTransfer() {
    if (!els.transferText) return;
    var txt = els.transferText.value || '';
    if (!txt) return;
    var done = false;
    try { els.transferText.focus(); els.transferText.select(); done = document.execCommand('copy'); } catch (e) { done = false; }
    if (!done && navigator.clipboard && navigator.clipboard.writeText) {
      try { navigator.clipboard.writeText(txt); done = true; } catch (e2) { }
    }
    setPresetNote(done ? 'Export copié dans le presse-papiers.' : 'Sélectionne le texte puis fais Ctrl+C pour le copier.');
  }

  function importTransfer() {
    if (!els.transferText) return;
    var parsed;
    try { parsed = JSON.parse(els.transferText.value || ''); }
    catch (e) { setPresetNote('JSON invalide : vérifie que tu as collé tout l\u2019export.'); return; }
    var incoming = null;
    if (Array.isArray(parsed)) incoming = parsed;
    else if (parsed && Array.isArray(parsed.presets)) incoming = parsed.presets;
    else if (parsed && parsed.name && (parsed.settings || parsed.accent || parsed.background)) incoming = [parsed];
    if (!incoming) { setPresetNote('Aucun préréglage trouvé dans ce JSON.'); return; }
    var list = loadPresets();
    var added = 0, updated = 0;
    for (var i = 0; i < incoming.length && list.length < 40; i++) {
      var p = incoming[i];
      if (!p || typeof p !== 'object') continue;
      var name = cleanPresetName(p.name);
      if (!name) continue;
      var settings = sanitizePresetSettings((p.settings && typeof p.settings === 'object') ? p.settings : p);
      var idx = -1;
      for (var j = 0; j < list.length; j++) if (list[j].name.toLowerCase() === name.toLowerCase()) { idx = j; break; }
      if (idx >= 0) { list[idx] = { name: list[idx].name, settings: settings }; updated++; }
      else { list.push({ name: name, settings: settings }); added++; }
    }
    if (!added && !updated) { setPresetNote('Aucun préréglage valide à importer.'); return; }
    if (!savePresets(list)) { setPresetNote('Impossible d\u2019enregistrer les préréglages importés.'); return; }
    presetSig = null;
    syncPresetUi();
    els.transferText.value = JSON.stringify(exportPresetsPayload(), null, 2);
    setPresetNote('Import terminé : ' + added + ' ajouté(s), ' + updated + ' mis à jour.');
  }

  /* ------------------------------------------------------------------ */
  /* Sauvegarde complète (réglages + préréglages + playlists)            */
  /* ------------------------------------------------------------------ */
  function buildBackup() {
    return {
      app: 'spotify-portable',
      version: 1,
      exportedAt: new Date().toISOString(),
      state: pickConfig(state),
      presets: loadPresets(),
      playlists: sanitizePlaylists(mediaUi.playlists),
      player: { volume: mp.volume, shuffle: mp.shuffle, repeat: mp.repeat },
      customWallpaper: customWallpaper() || null
    };
  }

  function sanitizeBackup(raw) {
    if (!raw || typeof raw !== 'object' || raw.app !== 'spotify-portable') return null;
    var st = applyKnown(pickConfig(launcherCfg), raw.state || {});
    st.rev = launcherCfg.rev;
    var presets = [];
    if (Array.isArray(raw.presets)) {
      for (var i = 0; i < raw.presets.length && presets.length < 40; i++) {
        var p = raw.presets[i];
        if (!p || typeof p !== 'object') continue;
        var name = cleanPresetName(p.name);
        if (!name) continue;
        presets.push({ name: name, settings: sanitizePresetSettings((p.settings && typeof p.settings === 'object') ? p.settings : p) });
      }
    }
    var player = raw.player || {};
    var vol = Number(player.volume);
    if (!isFinite(vol)) vol = 0.8;
    var cw = (typeof raw.customWallpaper === 'string' && /^data:image\//.test(raw.customWallpaper) && raw.customWallpaper.length <= 32 * 1024 * 1024)
      ? raw.customWallpaper : null;
    return {
      state: st,
      presets: presets,
      playlists: sanitizePlaylists(raw.playlists),
      player: {
        volume: Math.max(0, Math.min(1, vol)),
        shuffle: player.shuffle === true,
        repeat: (player.repeat === 'all' || player.repeat === 'one') ? player.repeat : 'off'
      },
      customWallpaper: cw
    };
  }

  function applyBackup(b) {
    if (!b) return false;
    if (b.customWallpaper) saveCustomWallpaper(b.customWallpaper);
    state = b.state;
    state.rev = launcherCfg.rev;
    if (state.wallpaper === 'custom' && !customWallpaper()) state.wallpaper = 'none';
    saveState();
    savePresets(b.presets);
    mediaUi.playlists = b.playlists;
    mediaUi.targetsSig = '';
    savePlaylists();
    mp.volume = b.player.volume;
    mp.shuffle = b.player.shuffle;
    mp.repeat = b.player.repeat;
    if (mediaAudio) mediaAudio.volume = mp.volume;
    savePlayerPrefs();
    unhideAll();
    applyAll();
    presetSig = null;
    syncPresetUi();
    renderMusicTab();
    updatePlayerUi();
    return true;
  }

  function setBackupNote(text) {
    if (els.backupNote) setText(els.backupNote, text || '');
  }

  function downloadBackup() {
    var payload = buildBackup();
    var text = JSON.stringify(payload, null, 2);
    var name = 'spotify-portable-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json';
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { } }, 2000);
      setBackupNote('Sauvegarde téléchargée : ' + payload.presets.length + ' préréglage(s), ' + payload.playlists.playlists.length + ' playlist(s), ' + fmtSize(text.length) + ' de JSON.');
    } catch (e) {
      setBackupNote('Téléchargement impossible : ' + (e && e.message ? e.message : 'erreur'));
    }
  }

  function importBackupFile(file) {
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) { setBackupNote('Fichier trop lourd (40 Mo maximum).'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result || '')); }
      catch (e) { setBackupNote('Fichier JSON invalide : choisis une sauvegarde exportée par Spotify Portable.'); return; }
      var b = sanitizeBackup(parsed);
      if (!b) { setBackupNote('Ce fichier n\u2019est pas une sauvegarde Spotify Portable.'); return; }
      applyBackup(b);
      setBackupNote('Sauvegarde restaurée : ' + b.presets.length + ' préréglage(s), ' + b.playlists.playlists.length + ' playlist(s)' + (b.customWallpaper ? ', image de fond incluse' : '') + '.');
    };
    reader.onerror = function () { setBackupNote('Lecture du fichier impossible.'); };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------ */
  /* v1.5 : sauvegarde automatique, entretien, À propos                  */
  /* ------------------------------------------------------------------ */
  var DEFAULT_MAINT_NOTE = 'Vide le cache web et graphique sans toucher à tes réglages, ta session ni ta musique. « Ouvrir le dossier » ouvre le dossier Spotify Portable dans l\u2019Explorateur.';

  function fmtBackupStamp(ms) {
    if (!(ms > 0)) return '';
    var d = new Date(ms);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + ' à ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function syncAutoBackupUi() {
    if (els.autobakEvery) {
      var want = autoBak.enabled ? String(autoBak.everyDays) : 'off';
      if (document.activeElement !== els.autobakEvery) els.autobakEvery.value = want;
    }
    if (els.autobakState) {
      setText(els.autobakState, !autoBak.enabled ? 'Désactivée' : (autoBak.lastAt > 0 ? 'Dernière : ' + fmtBackupStamp(autoBak.lastAt) : 'Jamais encore'));
    }
    if (els.autobakNow) {
      els.autobakNow.disabled = autoBakBusy || !mediaUi.online;
      setText(els.autobakNow, autoBakBusy ? 'Sauvegarde…' : 'Sauvegarder maintenant');
    }
    if (els.autobakNote) setText(els.autobakNote, autoBakNote || AUTOBAK_DEFAULT_NOTE);
  }

  function postBackupToServer(kind) {
    var text = JSON.stringify(buildBackup(), null, 2);
    return mediaFetch('/backup?kind=' + encodeURIComponent(kind), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text }, 30000);
  }

  function checkAutoBackup() {
    if (autoBakBusy || !mediaUi.online) return;
    if (!autoBackupDue(autoBak, Date.now())) return;
    autoBakBusy = true;
    syncAutoBackupUi();
    postBackupToServer('auto').then(function (j) {
      autoBakBusy = false;
      autoBak.lastAt = Date.now();
      autoBak.lastName = (j && j.name) || '';
      saveAutoBackup();
      var del = (j && Array.isArray(j.deleted)) ? j.deleted.length : 0;
      autoBakNote = 'Sauvegarde automatique enregistrée : ' + (autoBak.lastName || 'Data\\Backups') + (del ? ' · ' + del + ' ancienne' + (del > 1 ? 's' : '') + ' supprimée' + (del > 1 ? 's' : '') : '') + '.';
      syncAutoBackupUi();
      setBackupNote('Sauvegarde automatique enregistrée dans Data\\Backups.');
    }).catch(function (e) {
      autoBakBusy = false;
      autoBakNote = 'Sauvegarde automatique impossible : ' + (e && e.message ? e.message : 'erreur');
      syncAutoBackupUi();
    });
  }

  function manualBackupNow() {
    if (autoBakBusy) return;
    if (!mediaUi.online) { autoBakNote = 'Serveur local hors ligne : impossible d\u2019enregistrer la sauvegarde.'; syncAutoBackupUi(); return; }
    autoBakBusy = true;
    autoBakNote = 'Sauvegarde en cours…';
    syncAutoBackupUi();
    postBackupToServer('manuel').then(function (j) {
      autoBakBusy = false;
      autoBakNote = 'Sauvegarde manuelle enregistrée : ' + ((j && j.name) || '') + ' (Data\\Backups).';
      syncAutoBackupUi();
      setBackupNote('Sauvegarde enregistrée dans Data\\Backups : ' + ((j && j.name) || '') + '.');
    }).catch(function (e) {
      autoBakBusy = false;
      autoBakNote = 'Sauvegarde impossible : ' + (e && e.message ? e.message : 'erreur');
      syncAutoBackupUi();
    });
  }

  /* Entretien : cache, dossier, À propos, mises à jour */
  function setMaintNote(text) {
    if (els.maintNote) setText(els.maintNote, text || DEFAULT_MAINT_NOTE);
  }

  function syncMaintUi() {
    if (els.cacheSize) setText(els.cacheSize, toolUi.cacheLoading ? 'Cache …' : (toolUi.cacheSize === null ? 'Cache —' : 'Cache ' + fmtSize(toolUi.cacheSize)));
    if (els.clearConfirm) els.clearConfirm.hidden = !toolUi.clearConfirm;
    if (els.clearConfirmText) {
      setText(els.clearConfirmText, 'Vider le cache web et graphique' + (toolUi.cacheSize !== null ? ' (' + fmtSize(toolUi.cacheSize) + ')' : '') + ' ? Ta session, tes réglages et ta musique ne changent pas.');
    }
    if (els.clearCache) els.clearCache.disabled = toolUi.clearBusy || !mediaUi.online;
    if (els.openFolder) els.openFolder.disabled = !mediaUi.online;
    if (els.clearOk) { els.clearOk.disabled = toolUi.clearBusy; setText(els.clearOk, toolUi.clearBusy ? 'Vidage…' : 'Vider'); }
  }

  function refreshCacheSize() {
    if (toolUi.cacheLoading) return;
    if (!mediaUi.online || !launcherCfg.mediaPort) { syncMaintUi(); return; }
    toolUi.cacheLoading = true;
    syncMaintUi();
    mediaFetch('/cache-size', {}, 20000).then(function (j) {
      toolUi.cacheLoading = false;
      toolUi.cacheSize = Math.max(0, Number(j && j.size) || 0);
      syncMaintUi();
    }).catch(function () {
      toolUi.cacheLoading = false;
      syncMaintUi();
    });
  }

  function askClearCache() {
    if (!mediaUi.online) { setMaintNote('Serveur local hors ligne : relance Spotify depuis « Spotify Portable.exe ».'); return; }
    if (toolUi.clearBusy) return;
    toolUi.clearConfirm = true;
    setMaintNote('');
    refreshCacheSize();
    syncMaintUi();
  }

  function confirmClearCache() {
    if (toolUi.clearBusy) return;
    if (!mediaUi.online) { setMaintNote('Serveur local hors ligne : impossible de vider le cache.'); return; }
    toolUi.clearBusy = true;
    setMaintNote('Vidage du cache en cours…');
    syncMaintUi();
    mediaFetch('/clear-cache', { method: 'POST' }, 30000).then(function (j) {
      toolUi.clearBusy = false;
      toolUi.clearConfirm = false;
      toolUi.cacheSize = Math.max(0, Number(j && j.after) || 0);
      syncMaintUi();
      setMaintNote('Cache vidé : ' + fmtSize((j && j.freed) || 0) + ' libérés. Ta session, tes réglages et ta musique sont intacts.');
    }).catch(function (e) {
      toolUi.clearBusy = false;
      syncMaintUi();
      setMaintNote('Vidage du cache impossible : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  function openFolder(which) {
    if (!mediaUi.online) { setMaintNote('Serveur local hors ligne : impossible d\u2019ouvrir le dossier.'); return; }
    var w = String(which || '');
    if (w === 'root') w = '';
    mediaFetch('/open-folder' + (w ? '?which=' + encodeURIComponent(w) : ''), { method: 'POST' }, 10000).then(function (j) {
      setMaintNote('Dossier ouvert dans l\u2019Explorateur' + (j && j.path ? ' : ' + j.path : '') + '.');
    }).catch(function (e) {
      setMaintNote('Impossible d\u2019ouvrir le dossier : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  function openReleaseUrl(url) {
    var u = String(url || (toolUi.release && toolUi.release.url) || 'https://github.com/Code80123/spotify-portable/releases');
    if (!mediaUi.online) { toolUi.updateNote = 'Serveur local hors ligne : ouvre ' + u + ' dans ton navigateur.'; syncAboutUi(); return; }
    mediaFetch('/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: u }) }, 10000).then(function () {
      toolUi.updateNote = 'Page des versions ouverte dans le navigateur : ' + u;
      syncAboutUi();
    }).catch(function (e) {
      toolUi.updateNote = 'Ouverture impossible (' + (e && e.message ? e.message : 'erreur') + '). Adresse : ' + u;
      syncAboutUi();
    });
  }

  function currentPortableVersion() {
    return launcherCfg.launcherVersion || VERSION;
  }

  function applyPortableRelease(j, silent) {
    var rel = normalizeRelease(j);
    if (!rel) {
      if (!silent) { toolUi.release = null; toolUi.updateNote = 'Réponse de GitHub illisible.'; syncAboutUi(); }
      return false;
    }
    rel.updateAvailable = compareVersions(rel.latest, currentPortableVersion()) > 0;
    toolUi.release = rel;
    toolUi.lastCheckAt = Date.now();
    toolUi.updateNote = rel.updateAvailable
      ? ('Nouvelle version disponible : ' + rel.tag + (rel.publishedAt ? ' · publiée le ' + String(rel.publishedAt).slice(0, 10) : '') + '. Clique sur « Mettre à jour » pour ouvrir la page GitHub.')
      : ('Tu as déjà la dernière version (v' + String(currentPortableVersion()).replace(/^v/i, '') + ').');
    syncAboutUi();
    return true;
  }

  function checkPortableUpdate(silent) {
    if (toolUi.updateBusy) return;
    if (!mediaUi.online) {
      if (!silent) { toolUi.updateNote = 'Serveur local hors ligne : relance Spotify depuis « Spotify Portable.exe » pour vérifier les mises à jour.'; syncAboutUi(); }
      return;
    }
    toolUi.updateBusy = true;
    if (!silent) { toolUi.updateNote = 'Vérification de la dernière version publiée sur GitHub…'; syncAboutUi(); }
    mediaFetch('/latest-release', {}, 25000).then(function (j) {
      toolUi.updateBusy = false;
      applyPortableRelease(j, silent);
    }).catch(function (e) {
      toolUi.updateBusy = false;
      if (!silent) toolUi.updateNote = 'Vérification impossible : ' + (e && e.message ? e.message : 'GitHub injoignable');
      syncAboutUi();
    });
  }

  /* Vérification silencieuse au démarrage puis toutes les 6 h : affiche la bannière « Mettre à jour » dès qu'une version GitHub est plus récente. */
  function maybeAutoUpdateCheck() {
    if (!mediaUi.online || toolUi.updateBusy) return;
    var now = Date.now();
    if (toolUi.lastCheckAt && now - toolUi.lastCheckAt < 6 * 3600 * 1000) return;
    checkPortableUpdate(true);
  }

  function syncAboutUi() {
    var lv = launcherCfg.launcherVersion;
    setText(els.aboutLauncher, lv ? 'v' + String(lv).replace(/^v/i, '') : '—');
    setText(els.aboutUi, 'v' + VERSION);
    var sv = mediaUi.serverVersion || launcherCfg.serverVersion;
    setText(els.aboutServer, sv ? 'v' + String(sv).replace(/^v/i, '') : '—');
    var sp = spotifyVersionLabel(launcherCfg.spotifyVersion, (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '');
    setText(els.aboutSpotify, sp ? 'v' + String(sp).replace(/^v/i, '') : '—');
    if (els.aboutNewsList) els.aboutNewsList.hidden = !toolUi.newsOpen;
    if (els.aboutNews) {
      els.aboutNews.setAttribute('aria-expanded', toolUi.newsOpen ? 'true' : 'false');
      setText(els.aboutNews, toolUi.newsOpen ? 'Masquer les nouveautés' : 'Nouveautés');
    }
    var rel = toolUi.release;
    if (els.aboutAvail) els.aboutAvail.hidden = !(rel && rel.updateAvailable);
    if (rel && rel.updateAvailable && els.aboutAvailText) {
      setText(els.aboutAvailText, 'Mise à jour disponible : ' + rel.tag + ' (actuel v' + String(currentPortableVersion()).replace(/^v/i, '') + ')' + (rel.name ? ' — ' + rel.name : ''));
    }
    if (els.aboutDownload) els.aboutDownload.hidden = !(rel && rel.updateAvailable);
    if (els.aboutUpdate) {
      els.aboutUpdate.disabled = toolUi.updateBusy;
      setText(els.aboutUpdate, toolUi.updateBusy ? 'Vérification…' : 'Vérifier les mises à jour');
    }
    if (els.aboutUpdateNote) setText(els.aboutUpdateNote, toolUi.updateNote || 'Vérifie la dernière version publiée sur GitHub (connexion requise).');
    if (els.updateBanner) els.updateBanner.hidden = !(rel && rel.updateAvailable);
    if (rel && rel.updateAvailable) {
      setText(els.updateBannerTitle, 'Nouvelle version disponible : ' + rel.tag);
      setText(els.updateBannerSub, 'Version actuelle v' + String(currentPortableVersion()).replace(/^v/i, '') + (rel.name ? ' · ' + rel.name : '') + ' — la page GitHub s\u2019ouvre pour télécharger.');
    }
  }

  function syncYtdlpUi() {
    if (els.ytdlpVersion) {
      var txt;
      if (!mediaUi.online) txt = 'yt-dlp : serveur hors ligne';
      else if (!mediaUi.ytdlp) txt = 'yt-dlp : introuvable';
      else txt = 'yt-dlp : ' + (mediaUi.ytdlpVersion || 'version inconnue');
      setText(els.ytdlpVersion, txt);
    }
    if (els.ytdlpUpdate) {
      els.ytdlpUpdate.disabled = !mediaUi.online || mediaUi.ytdlpBusy;
      setText(els.ytdlpUpdate, mediaUi.ytdlpBusy ? 'Mise à jour…' : (mediaUi.ytdlp ? 'Mettre à jour yt-dlp' : 'Installer yt-dlp'));
    }
  }

  function updateYtdlp() {
    if (mediaUi.ytdlpBusy) return;
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : mise à jour impossible.'); return; }
    mediaUi.ytdlpBusy = true;
    syncYtdlpUi();
    syncMediaStatus();
    setMediaNote('Mise à jour de yt-dlp en cours (téléchargement depuis GitHub)…');
    mediaFetch('/update-ytdlp', { method: 'POST' }, 180000).then(function (j) {
      mediaUi.ytdlpBusy = false;
      mediaUi.ytdlp = true;
      if (j && j.version) mediaUi.ytdlpVersion = j.version;
      syncYtdlpUi();
      syncMediaStatus();
      setMediaNote('yt-dlp mis à jour : ' + (mediaUi.ytdlpVersion || 'nouvelle version') + '.');
    }).catch(function (e) {
      mediaUi.ytdlpBusy = false;
      syncYtdlpUi();
      syncMediaStatus();
      setMediaNote('Mise à jour de yt-dlp impossible : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Synchronisation du panneau                                          */
  /* ------------------------------------------------------------------ */
  function wallpaperDisplayLabel() {
    if (state.wallpaper === 'none') return 'Fond uni';
    if (state.wallpaper === 'custom') return 'Mon image';
    var w = wallpaperById(state.wallpaper);
    return w ? w.label : state.wallpaper;
  }

  function wallpaperKindLabel() {
    if (state.wallpaper === 'none') return 'Fond uni';
    if (state.wallpaper === 'custom') return 'Image personnelle';
    var w = wallpaperById(state.wallpaper);
    return (w && w.anim) ? 'Fond animé · CSS' : 'Photo';
  }

  /* Scène 3D d'aperçu (onglet Apparence) : reflet fidèle du thème, du fond et de l'accent. */
  function updateStage() {
    if (!els.stageBg) return;
    var eff = effectiveThemeId();
    var wp = resolveWallpaper();
    var bg = els.stageBg;
    if (wp.url) {
      bg.removeAttribute('data-fx');
      bg.style.backgroundImage = 'url("' + wp.url + '")';
    } else if (wp.anim) {
      bg.style.backgroundImage = '';
      bg.setAttribute('data-fx', wp.id);
    } else {
      bg.style.backgroundImage = '';
      bg.setAttribute('data-fx', 'none');
    }
    if (els.stage) els.stage.style.setProperty('--sp-stage-dim', String(Math.min(0.65, clampWallDim(state.wallDim) / 100 + 0.06)));
    setText(els.stageTitle, greetingWord() + ', ' + displayPseudo());
    setText(els.stageSub, themeById(eff).label + ' · ' + wallpaperDisplayLabel());
    if (els.stageSwatch) els.stageSwatch.style.background = state.accent;
    if (els.stageDot) els.stageDot.style.background = state.accent;
  }

  function syncPanel() {
    if (!els.panelRoot) return;
    if (els.panelAvatar) setText(els.panelAvatar, initialOf());
    if (els.pseudoInput && document.activeElement !== els.pseudoInput) els.pseudoInput.value = state.pseudo || '';
    syncDiscordKeepUi();

    var eff = effectiveThemeId();
    var th = els.panelRoot.querySelectorAll('[data-sp-theme-btn]');
    for (var i = 0; i < th.length; i++) th[i].classList.toggle('sp-active', th[i].getAttribute('data-sp-theme-btn') === eff);
    if (els.autoHint) {
      setText(els.autoHint, state.autoTheme
        ? 'Thème auto actif : ' + themeById(eff).label + ' (Océan de 7 h à 19 h, Nuit le reste du temps). Choisir un thème ci-dessus désactive le mode auto.'
        : '');
    }

    var cw = customWallpaper();
    var walls = els.panelRoot.querySelectorAll('[data-sp-wall]');
    for (var w = 0; w < walls.length; w++) {
      var wid = walls[w].getAttribute('data-sp-wall');
      walls[w].classList.toggle('sp-active', wid === state.wallpaper && (wid !== 'custom' || !!cw));
      if (wid === 'custom') {
        var plus = walls[w].querySelector('[data-sp-custom-plus]');
        if (cw) {
          walls[w].classList.remove('sp-wall-add');
          walls[w].style.backgroundImage = 'url("' + cw + '")';
          if (plus) plus.style.display = 'none';
        } else {
          walls[w].classList.add('sp-wall-add');
          walls[w].style.backgroundImage = '';
          if (plus) plus.style.display = '';
        }
      }
    }
    if (els.wallPick) setText(els.wallPick, cw ? 'Changer d\u2019image…' : 'Choisir une image…');

    // Aperçu « Fond affiché » (onglet Fonds)
    var wp = resolveWallpaper();
    if (els.wallPreview) {
      els.wallPreview.removeAttribute('data-fx');
      if (wp.url) { els.wallPreview.style.backgroundImage = 'url("' + wp.url + '")'; }
      else if (wp.anim) { els.wallPreview.style.backgroundImage = ''; els.wallPreview.setAttribute('data-fx', wp.id); }
      else { els.wallPreview.style.backgroundImage = ''; els.wallPreview.setAttribute('data-fx', 'none'); }
    }
    setText(els.wallCurrent, wallpaperDisplayLabel());
    setText(els.wallCurrentSub, wallpaperKindLabel());

    setSlider(els.opacity, els.opacityVal, state.panelOpacity, ' %');
    setSlider(els.wallDim, els.wallDimVal, clampWallDim(state.wallDim), ' %');
    setSlider(els.wallBlur, els.wallBlurVal, clampWallBlur(state.wallBlur), ' px');
    setSlider(els.glass, els.glassVal, clampGlass(state.glass), ' px');

    var sw = els.panelRoot.querySelectorAll('[data-sp-accent]');
    for (var s = 0; s < sw.length; s++) {
      sw[s].classList.toggle('sp-active', (sw[s].getAttribute('data-sp-accent') || '').toLowerCase() === state.accent);
    }
    if (els.customColor && document.activeElement !== els.customColor) els.customColor.value = state.accent;
    if (els.accentVal) setText(els.accentVal, (state.accent || '').toUpperCase());

    var toggles = els.panelRoot.querySelectorAll('[data-sp-toggle]');
    for (var t = 0; t < toggles.length; t++) {
      var key = toggles[t].getAttribute('data-sp-toggle');
      toggles[t].checked = !!state[key];
    }
    var subs = els.panelRoot.querySelectorAll('[data-sp-subtoggle]');
    for (var u = 0; u < subs.length; u++) {
      subs[u].checked = partOn(subs[u].getAttribute('data-sp-subtoggle'));
    }
    if (els.subTogglesWrap) els.subTogglesWrap.hidden = !state.cleanHome;
    if (els.memoryHint) {
      setText(els.memoryHint, 'Économie de mémoire : ' + (launcherCfg.memoryMode ? 'activée' : 'désactivée') +
        ' (réglable dans le lanceur « Spotify Portable »).\nCompte Spotify facultatif : aucun login demandé, la session de ce PC est reprise automatiquement.');
    }
    updateStage();
    syncPresetUi();
    updateTexts();
    syncSleepUi();
    syncWallRotation();
    syncAdGuardUi();
    if (els.repairBanner) els.repairBanner.hidden = !(launcherCfg.spaRepaired && !repairDismissed);
    syncAutoBackupUi();
    syncMaintUi();
    syncAboutUi();
    if (typeof syncMediaUi === 'function') syncMediaUi();
  }

  function paintRange(input) {
    if (!input) return;
    var min = Number(input.min) || 0, max = Number(input.max) || 100;
    var v = Number(input.value); if (isNaN(v)) v = min;
    var pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--sp-fill', Math.max(0, Math.min(100, pct)).toFixed(2) + '%');
  }

  function setSlider(input, label, value, unit) {
    if (input) {
      if (document.activeElement !== input) input.value = String(value);
      paintRange(input);
    }
    if (label) setText(label, value + unit);
    if (unit === ' %' && input === els.wallDim && els.stage) els.stage.style.setProperty('--sp-stage-dim', String(Math.min(0.65, clampWallDim(value) / 100 + 0.06)));
  }

  function openPanel() {
    if (!els.panelRoot || panelOpen) return;
    lastFocused = document.activeElement;
    panelOpen = true;
    els.panelRoot.classList.add('sp-open');
    els.panelRoot.setAttribute('aria-hidden', 'false');
    syncPanel();
    var active = els.panelRoot.querySelector('[data-sp-tab="' + activeTab + '"]');
    if (active) {
      active.removeAttribute('tabindex');
      var others = els.panelRoot.querySelectorAll('[data-sp-tab]');
      for (var i = 0; i < others.length; i++) if (others[i] !== active) others[i].setAttribute('tabindex', '-1');
    }
    if (activeTab === 'music') refreshMedia(false);
    if (activeTab === 'tools') { refreshCacheSize(); syncMaintUi(); syncAboutUi(); }
    try { if (els.panel) els.panel.focus({ preventScroll: true }); else els.panelRoot.focus(); } catch (e) { }
    // L'indicateur d'onglet a besoin d'être mesuré une fois le panneau visible.
    try { requestAnimationFrame(function () { positionTabInk(false); }); } catch (e2) { setTimeout(function () { positionTabInk(false); }, 30); }
  }

  function closePanel() {
    if (!els.panelRoot || !panelOpen) return;
    panelOpen = false;
    els.panelRoot.classList.remove('sp-open');
    els.panelRoot.setAttribute('aria-hidden', 'true');
    // Referme la zone d'export/import : le panneau se rouvre toujours dans un état propre.
    if (els.transferWrap) {
      els.transferWrap.hidden = true;
      if (els.transferBtn) els.transferBtn.setAttribute('aria-expanded', 'false');
    }
    if (els.panel) els.panel.scrollTop = 0;
    commitPseudo();
    var target = lastFocused;
    lastFocused = null;
    if (target && target !== document.body && document.documentElement.contains(target) && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (e) { }
    }
  }

  function commitPseudo() {
    var next = cleanPseudoFinal(state.pseudo);
    if (state.pseudo !== next) {
      state.pseudo = next;
      saveState();
    }
    if (els.pseudoInput && document.activeElement !== els.pseudoInput) els.pseudoInput.value = next;
    updateTexts();
  }

  function setAccent(hex) {
    hex = normalizeHex(hex);
    if (!hex) return;
    state.accent = hex;
    saveState();
    applyTheme();
    syncPanel();
  }

  function setTheme(id) {
    var t = themeById(id);
    var prevT = themeById(effectiveThemeId());
    // Un accent personnalisé (différent de celui du thème affiché) est conservé.
    var customAccent = state.accent && state.accent.toLowerCase() !== prevT.accent.toLowerCase();
    state.autoTheme = false;
    state.background = t.id;
    if (!customAccent) state.accent = t.accent;
    saveState();
    applyTheme();
    updateTexts();
    syncPanel();
  }

  function setWallpaper(id) {
    id = String(id || '').toLowerCase();
    if (id === 'custom' && !customWallpaper()) return;
    if (id !== 'none' && id !== 'custom' && !wallpaperById(id)) id = DEFAULT_WALLPAPER;
    state.wallpaper = id;
    saveState();
    applyTheme();
    syncPanel();
    setWallNote(id === 'none' ? 'Fond uni : les panneaux gardent juste la teinte du thème.' : (id === 'custom' ? 'Fond personnalisé appliqué et conservé sur cet ordinateur.' : 'Fond « ' + wallpaperLabel(id) + ' » appliqué.'));
  }

  function wallpaperLabel(id) {
    var w = wallpaperById(id);
    return w ? w.label : id;
  }

  /* Diaporama : ne fait tourner que les photos (les fonds animés restent un choix). */
  function rotateWallpaperIds() {
    var out = [];
    for (var i = 0; i < WALLPAPERS.length; i++) if (!WALLPAPERS[i].anim) out.push(WALLPAPERS[i].id);
    return out;
  }

  function nextWallpaper(manual) {
    var ids = rotateWallpaperIds();
    if (!ids.length) return;
    var cur = state.wallpaper, idx = ids.indexOf(cur), next = '';
    if (state.wallShuffle) {
      for (var tries = 0; tries < 12; tries++) {
        next = ids[Math.floor(Math.random() * ids.length)];
        if (next !== cur) break;
      }
      if (next === cur) next = ids[(idx + 1 + ids.length) % ids.length];
    } else {
      next = ids[(idx + 1) % ids.length];
    }
    setWallpaper(next);
    if (manual && state.wallRotate) syncWallRotation(true);
    setWallNote('Diaporama : « ' + wallpaperLabel(next) + ' »' + (state.wallRotate ? ' · prochain dans ' + clampWallEvery(state.wallEvery) + ' min.' : '.'));
  }

  function updateWallRotateUi() {
    if (!els.panelRoot) return;
    var every = clampWallEvery(state.wallEvery);
    if (els.rotateState) setText(els.rotateState, state.wallRotate ? 'Toutes les ' + every + ' min' : 'Désactivé');
    if (els.rotateEvery && document.activeElement !== els.rotateEvery) els.rotateEvery.value = String(every);
    if (els.rotateToggle) els.rotateToggle.checked = !!state.wallRotate;
    if (els.rotateHint) {
      setText(els.rotateHint, state.wallRotate
        ? 'Le fond change automatiquement' + (state.wallShuffle ? ' au hasard' : ' dans l\u2019ordre') + ' parmi les 18 photos, toutes les ' + every + ' min. Ton image personnelle et les fonds animés ne sont pas remplacés.'
        : 'Active le diaporama pour faire défiler les photos de fond automatiquement. Les fonds animés et ton image personnelle restent des choix manuels.');
    }
  }

  function syncWallRotation(force) {
    var sig = (state.wallRotate ? '1' : '0') + '|' + clampWallEvery(state.wallEvery) + '|' + (state.wallShuffle ? '1' : '0');
    if (!force && sig === wallTimerSig) { updateWallRotateUi(); return; }
    wallTimerSig = sig;
    if (wallTimer) { clearInterval(wallTimer); wallTimer = null; }
    if (state.wallRotate) {
      wallTimer = setInterval(function () { nextWallpaper(false); }, clampWallEvery(state.wallEvery) * 60000);
    }
    updateWallRotateUi();
  }

  function resetOverrides() {
    state = pickConfig(launcherCfg);
    state.rev = launcherCfg.rev;
    saveState();
    unhideAll();
    applyAll();
    if (els.pseudoInput) els.pseudoInput.value = state.pseudo || '';
    setWallNote('Réglages réinitialisés (tes préréglages et ton image personnelle restent disponibles).');
    setPresetNote('Réglages réinitialisés.');
  }

  /* ------------------------------------------------------------------ */
  /* Bouton flottant + coquille                                          */
  /* ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ */
  /* Ma musique : bibliothèque locale, playlists, lecteur intégré        */
  /* ------------------------------------------------------------------ */
  var mediaUi = {
    online: false, checking: false, status: 'Connexion au serveur local…', ytdlp: false, ytdlpVersion: '', ffmpeg: false,
    tracks: [], playlists: { version: 1, playlists: [] }, selected: null, filter: '', sort: 'recent',
    editing: null, confirmDel: null, confirmPl: null, renaming: null, coverTarget: null,
    job: null, queue: [], importing: false, modesSig: '', targetsSig: '',
    search: null, ytdlpBusy: false, serverVersion: ''
  };
  var mediaAudio = null;
  var mp = { id: null, queue: [], index: -1, shuffle: false, repeat: 'off', volume: 0.8, time: 0, duration: 0 };
  var queueTimer = null;
  var queueBusy = false;
  var cancelledTmpJobs = {};
  var libraryReloadTimer = null;
  var pendingLibraryNotes = [];
  var repairDismissed = false;
  var autoBak = loadAutoBackup();
  var autoBakBusy = false;
  var autoBakNote = '';
  var AUTOBAK_DEFAULT_NOTE = 'Copies JSON enregistrées dans Data\\Backups (12 sauvegardes auto conservées, les plus anciennes sont supprimées).';
  var toolUi = { cacheSize: null, cacheLoading: false, clearConfirm: false, clearBusy: false, note: '', release: null, updateBusy: false, newsOpen: false, updateNote: '', lastCheckAt: 0 };

  function loadAutoBackup() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(AUTO_BACKUP_KEY) || 'null');
      return normalizeAutoBackup(raw || {});
    } catch (e) { return normalizeAutoBackup({}); }
  }

  function saveAutoBackup() {
    try { window.localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(autoBak)); } catch (e) { }
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
    });
  }

  function mediaUrl(path, withToken) {
    if (!launcherCfg.mediaPort) return '';
    var u = 'http://127.0.0.1:' + launcherCfg.mediaPort + path;
    if (withToken) u += (path.indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(launcherCfg.mediaToken || '');
    return u;
  }

  function mediaFetch(path, opts, timeoutMs) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      if (!launcherCfg.mediaPort) { reject(new Error('Serveur local indisponible : relance Spotify depuis « Spotify Portable.exe ».')); return; }
      if (typeof fetch !== 'function') { reject(new Error('fetch indisponible dans cette version de Spotify.')); return; }
      var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, timeoutMs || 60000) : null;
      var headers = {};
      if (launcherCfg.mediaToken) headers['X-SP-Token'] = launcherCfg.mediaToken;
      if (opts.headers) for (var k in opts.headers) headers[k] = opts.headers[k];
      var init = { method: opts.method || 'GET', headers: headers };
      if (opts.body !== undefined) init.body = opts.body;
      if (ctrl) init.signal = ctrl.signal;
      fetch(mediaUrl(path, false), init).then(function (r) {
        if (timer) clearTimeout(timer);
        var ct = r.headers.get('content-type') || '';
        if (ct.indexOf('application/json') >= 0) {
          return r.json().then(function (j) {
            if (!r.ok) throw new Error((j && j.error) || ('Erreur ' + r.status));
            return j;
          });
        }
        if (!r.ok) throw new Error('Erreur ' + r.status);
        return r.text();
      }).then(resolve, function (e) {
        if (timer) clearTimeout(timer);
        reject(e && e.name === 'AbortError' ? new Error('Délai dépassé') : (e || new Error('Erreur réseau')));
      });
    });
  }

  function trackById(id) {
    for (var i = 0; i < mediaUi.tracks.length; i++) if (mediaUi.tracks[i].id === id) return mediaUi.tracks[i];
    return null;
  }

  function coverUrl(t) {
    if (!t || !t.cover) return '';
    return mediaUrl('/cover/' + encodeURIComponent(t.id) + '?v=' + encodeURIComponent(String(t.coverAt || t.addedAt || 1)), true);
  }

  function loadPlaylists() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(MEDIA_PLAYLISTS_KEY) || 'null'); } catch (e) { raw = null; }
    mediaUi.playlists = sanitizePlaylists(raw);
  }

  function loadSortPref() {
    try { mediaUi.sort = normalizeSort(window.localStorage.getItem(MEDIA_SORT_KEY)); } catch (e) { mediaUi.sort = 'recent'; }
  }

  function saveSortPref() {
    try { window.localStorage.setItem(MEDIA_SORT_KEY, mediaUi.sort); } catch (e) { }
  }

  function savePlaylists() {
    try { window.localStorage.setItem(MEDIA_PLAYLISTS_KEY, JSON.stringify(mediaUi.playlists)); } catch (e) { }
  }

  function playlistById(id) {
    var list = mediaUi.playlists.playlists;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function prunePlaylists() {
    var valid = {}, changed = false;
    for (var i = 0; i < mediaUi.tracks.length; i++) valid[mediaUi.tracks[i].id] = true;
    var list = mediaUi.playlists.playlists;
    for (var p = 0; p < list.length; p++) {
      var before = list[p].trackIds.length;
      list[p].trackIds = list[p].trackIds.filter(function (id) { return !!valid[id]; });
      if (list[p].trackIds.length !== before) changed = true;
    }
    if (changed) savePlaylists();
  }

  function setMediaNote(text) {
    if (els.mediaHint) setText(els.mediaHint, text || '');
  }

  function syncMediaStatus() {
    if (!els.mediaStatus) return;
    setText(els.mediaStatus, mediaUi.status);
    if (els.mediaDot) {
      els.mediaDot.classList.toggle('sp-on', !!mediaUi.online);
      els.mediaDot.classList.toggle('sp-busy', mediaUi.queue.length > 0 || mediaUi.importing || mediaUi.checking || !!(mediaUi.search && mediaUi.search.loading) || mediaUi.ytdlpBusy);
    }
    if (els.mediaStatusbar) els.mediaStatusbar.classList.toggle('sp-off', !mediaUi.online);
  }

  function refreshMedia(force) {
    if (mediaUi.checking) return;
    if (!launcherCfg.mediaPort) {
      mediaUi.online = false;
      mediaUi.status = 'Serveur local non configuré : relance Spotify via « Spotify Portable.exe » (pas seulement Spotify.exe).';
      syncMediaUi();
      return;
    }
    mediaUi.checking = true;
    mediaUi.status = 'Connexion au serveur local…';
    syncMediaStatus();
    mediaFetch('/ping', {}, 3000).then(function (j) {
      mediaUi.checking = false;
      mediaUi.online = true;
      mediaUi.ytdlp = !!j.ytdlp;
      mediaUi.ytdlpVersion = typeof j.ytdlpVersion === 'string' ? j.ytdlpVersion : '';
      mediaUi.ffmpeg = !!j.ffmpeg;
      mediaUi.serverVersion = typeof j.version === 'string' ? j.version : '';
      mediaUi.status = 'Serveur local v' + (mediaUi.serverVersion || VERSION) + ' prêt · ' + (j.ytdlp ? 'téléchargement YouTube actif' : 'yt-dlp introuvable (import de fichiers uniquement)') + ' · ' + (mediaUi.ffmpeg ? 'ffmpeg détecté (MP3, MP4 1080p)' : 'sans ffmpeg (M4A uniquement pour YouTube)');
      if (force) syncYtdlpUi();
      return loadLibrary().then(function () {
        syncYtdlpUi();
        pollQueue();
        checkAutoBackup();
        maybeAutoUpdateCheck();
      });
    }).catch(function (e) {
      mediaUi.checking = false;
      mediaUi.online = false;
      mediaUi.status = 'Serveur local hors ligne (' + (e && e.message ? e.message : 'injoignable') + '). Relance Spotify Portable.';
      syncMediaUi();
    });
  }

  function loadLibrary() {
    return mediaFetch('/library', {}, 8000).then(function (j) {
      mediaUi.tracks = (j && Array.isArray(j.tracks)) ? j.tracks : [];
      prunePlaylists();
      if (mp.pendingId) {
        // Dernier morceau écouté : on le retrouve dans le lecteur, en pause (pas de lecture automatique).
        var last = trackById(mp.pendingId);
        mp.pendingId = null;
        if (last && !mp.id) {
          mp.id = last.id;
          mp.queue = queueForTrack(last.id);
          mp.index = mp.queue.indexOf(last.id);
          mp.duration = Number(last.duration) || 0;
          updatePlayerUi();
        }
      }
      if (mp.id && !trackById(mp.id)) { stopLocal(); }
      syncMediaUi();
      return j;
    }).catch(function (e) {
      mediaUi.online = false;
      mediaUi.status = 'Serveur local hors ligne (' + (e && e.message ? e.message : 'injoignable') + ').';
      syncMediaUi();
    });
  }

  function syncMediaUi() {
    syncMediaStatus();
    syncYtdlpUi();
    syncAboutUi();
    renderMusicTab();
  }

  function mediaModeById(id) {
    for (var i = 0; i < MEDIA_MODES.length; i++) if (MEDIA_MODES[i].id === id) return MEDIA_MODES[i];
    return MEDIA_MODES[0];
  }

  function syncMediaControls() {
    if (!els.mediaMode) return;
    var avail = mediaModes(mediaUi.ffmpeg);
    var msig = avail.join(',');
    if (msig !== mediaUi.modesSig) {
      var prevMode = els.mediaMode.value || 'm4a';
      els.mediaMode.innerHTML = '';
      for (var i = 0; i < avail.length; i++) {
        var m = mediaModeById(avail[i]);
        var o = document.createElement('option');
        o.value = m.id;
        o.textContent = m.label + (m.kind === 'video' ? ' (son + image)' : '');
        els.mediaMode.appendChild(o);
      }
      els.mediaMode.value = avail.indexOf(prevMode) >= 0 ? prevMode : avail[0];
      mediaUi.modesSig = msig;
    }
    if (els.mediaTarget) {
      var pls = mediaUi.playlists.playlists, tsig = '', prev = els.mediaTarget.value || '';
      for (var p = 0; p < pls.length; p++) tsig += pls[p].id + ':' + pls[p].name + '|';
      if (tsig !== mediaUi.targetsSig) {
        els.mediaTarget.innerHTML = '';
        var o0 = document.createElement('option');
        o0.value = '';
        o0.textContent = 'Aucune (bibliothèque seulement)';
        els.mediaTarget.appendChild(o0);
        for (var q = 0; q < pls.length; q++) {
          var op = document.createElement('option');
          op.value = pls[q].id;
          op.textContent = pls[q].name;
          els.mediaTarget.appendChild(op);
        }
        // Conserve le choix précédent s'il existe, sinon propose la playlist sélectionnée (ex. nouvelle playlist).
        var want = (prev && playlistById(prev)) ? prev : (mediaUi.selected && playlistById(mediaUi.selected) ? mediaUi.selected : '');
        els.mediaTarget.value = want;
        mediaUi.targetsSig = tsig;
      }
    }
  }

  function syncLegacyJob() { mediaUi.job = mediaUi.queue.length ? mediaUi.queue[0] : null; }

  function findQueued(id) {
    for (var i = 0; i < mediaUi.queue.length; i++) if (mediaUi.queue[i].id === id) return i;
    return -1;
  }

  function normalizeJob(j) {
    j = j || {};
    return {
      id: String(j.id || ''), state: String(j.state || 'queued'), progress: Number(j.progress) || 0,
      stage: String(j.stage || ''), title: String(j.title || ''), error: String(j.error || ''),
      target: String(j.target || ''), mode: String(j.mode || ''), source: String(j.source || ''),
      label: cleanTrackText(j.label || j.title || '', 160), tracks: Array.isArray(j.tracks) ? j.tracks.slice() : [],
      createdAt: Number(j.createdAt) || 0, seq: Number(j.seq) || 0, cancelledLocally: !!j.cancelledLocally
    };
  }

  function sortQueue() {
    mediaUi.queue.sort(function (a, b) { return (a.seq || 0) - (b.seq || 0); });
  }

  function startQueueTimer() {
    if (!queueTimer) queueTimer = setInterval(pollQueue, 650);
  }

  function stopQueueTimer() {
    if (queueTimer) { clearInterval(queueTimer); queueTimer = null; }
  }

  /* File d'attente visible : une ligne par téléchargement (en cours ou en attente), annulation individuelle. */
  function renderJob() {
    if (!els.job) return;
    var q = mediaUi.queue;
    if (!q.length) {
      els.job.hidden = true;
      if (els.job.__sig !== '') { els.job.innerHTML = ''; els.job.__sig = ''; }
      return;
    }
    els.job.hidden = false;
    var sig = '';
    for (var s = 0; s < q.length; s++) sig += q[s].id + ':' + q[s].label + ':' + q[s].mode + ':' + q[s].state + ':' + (q[s].target || '') + '|';
    if (els.job.__sig !== sig) {
      els.job.__sig = sig;
      var html = '';
      for (var i = 0; i < q.length; i++) {
        var j = q[i];
        var mode = j.mode ? mediaModeById(j.mode) : null;
        var waiting = j.state !== 'running';
        var queuedTxt = waiting ? ' · en attente' : '';
        var stage = j.stage || (waiting ? 'Dans la file d\u2019attente…' : 'Téléchargement…');
        html += '<div class="sp-job-item' + (waiting ? '' : ' sp-running') + '" data-sp-job-item="' + esc(j.id) + '">' +
          '<div class="sp-job-top"><span data-sp-job-stage>' + esc(stage) + '</span><span class="sp-range-val" data-sp-job-pct>0 %</span></div>' +
          '<div class="sp-job-bar"><i data-sp-job-fill></i></div>' +
          '<div class="sp-job-foot"><span class="sp-job-label" title="' + esc(j.label || '') + '">' + (q.length > 1 ? (i + 1) + '/' + q.length + ' · ' : '') + esc(j.label || 'Téléchargement') + (mode ? ' · ' + esc(mode.label) : '') + queuedTxt + '</span>' +
          '<button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-job-cancel>' + (waiting ? 'Retirer' : 'Annuler') + '</button></div>' +
        '</div>';
      }
      els.job.innerHTML = html;
    }
    for (var k = 0; k < q.length; k++) {
      var job = q[k];
      var row = els.job.querySelector('[data-sp-job-item="' + job.id + '"]');
      if (!row) continue;
      var pct = Math.max(0, Math.min(100, Math.round(Number(job.progress) || 0)));
      var stEl = row.querySelector('[data-sp-job-stage]');
      if (stEl) setText(stEl, job.stage || (job.state === 'running' ? 'Téléchargement…' : 'Dans la file d\u2019attente…'));
      var pcEl = row.querySelector('[data-sp-job-pct]');
      if (pcEl) setText(pcEl, pct + ' %');
      var flEl = row.querySelector('[data-sp-job-fill]');
      if (flEl) flEl.style.width = pct + '%';
    }
  }

  function scheduleLibraryReload(note) {
    if (note) pendingLibraryNotes.push(note);
    if (libraryReloadTimer) return;
    libraryReloadTimer = setTimeout(function () {
      libraryReloadTimer = null;
      var notes = pendingLibraryNotes.slice();
      pendingLibraryNotes = [];
      loadLibrary().then(function () {
        renderMusicTab();
        if (notes.length) setMediaNote(notes[notes.length - 1]);
      });
    }, 80);
  }

  /* Une tâche suivie n'apparaît plus dans /jobs : elle est terminée, on récupère son état final. */
  function finishJob(localJob) {
    if (!localJob || !localJob.id || localJob.cancelledLocally) return;
    mediaFetch('/job/' + encodeURIComponent(localJob.id), {}, 8000).then(function (j) {
      if (!j) return;
      if (j.state === 'done') {
        var target = playlistById(j.target || '');
        var addedIds = Array.isArray(j.tracks) ? j.tracks : [];
        if (target && addedIds.length) {
          for (var i = 0; i < addedIds.length; i++) if (target.trackIds.indexOf(addedIds[i]) < 0 && target.trackIds.length < 500) target.trackIds.push(addedIds[i]);
          mediaUi.targetsSig = '';
          savePlaylists();
        }
        var n = addedIds.length;
        var msg = (n > 1 ? n + ' titres ajoutés' : '« ' + (j.title || 'Titre') + ' » ajouté') + ' à ta musique' + (target && n ? ' et à la playlist « ' + target.name + ' »' : '') + '.';
        scheduleLibraryReload(msg);
      } else if (j.state === 'error') {
        setMediaNote('Échec du téléchargement' + (j.title ? ' de « ' + j.title + ' »' : '') + ' : ' + (j.error || 'erreur inconnue'));
      } else if (j.state === 'cancelled') {
        setMediaNote('Téléchargement annulé.');
      }
    }).catch(function () { /* tâche expirée côté serveur : rien à signaler */ });
  }

  function pollQueue() {
    if (queueBusy) return;
    if (!mediaUi.online) { stopQueueTimer(); return; }
    queueBusy = true;
    mediaFetch('/jobs', {}, 6000).then(function (j) {
      queueBusy = false;
      var active = (j && Array.isArray(j.jobs)) ? j.jobs : [];
      var activeIds = {};
      for (var i = 0; i < active.length; i++) {
        var nj = normalizeJob(active[i]);
        activeIds[nj.id] = true;
        var idx = findQueued(nj.id);
        if (idx < 0) mediaUi.queue.push(nj);
        else {
          var prev = mediaUi.queue[idx];
          // Garde le joli libellé local (titre choisi dans les résultats) quand le serveur renvoie l'URL.
          if (prev && prev.label && !/^https?:\/\//i.test(prev.label) && /^https?:\/\//i.test(nj.label)) nj.label = prev.label;
          mediaUi.queue[idx] = nj;
        }
      }
      var gone = [];
      for (var k = mediaUi.queue.length - 1; k >= 0; k--) {
        var q = mediaUi.queue[k];
        if (!activeIds[q.id]) { gone.push(q); mediaUi.queue.splice(k, 1); }
      }
      sortQueue();
      syncLegacyJob();
      if (mediaUi.queue.length) startQueueTimer(); else stopQueueTimer();
      renderJob();
      syncMediaStatus();
      for (var g = 0; g < gone.length; g++) finishJob(gone[g]);
    }).catch(function () { queueBusy = false; });
  }

  function renderPlaylists() {
    if (!els.plList) return;
    var pls = mediaUi.playlists.playlists;
    if (!pls.length) {
      els.plList.innerHTML = '<div class="sp-empty-sm">Aucune playlist. Crée-en une pour regrouper tes titres (elle apparaît alors dans « Playlist cible » ci-dessus).</div>';
    } else {
      var html = '';
      for (var i = 0; i < pls.length; i++) {
        var p = pls[i], on = mediaUi.selected === p.id;
        var count = p.trackIds.length;
        html += '<div class="sp-pl' + (on ? ' sp-on' : '') + '" data-sp-pl-row="' + esc(p.id) + '">';
        if (mediaUi.renaming === p.id) {
          html += '<div class="sp-pl-rename"><input class="sp-input sp-input-sm" data-sp-pl-rename-input maxlength="40" value="' + esc(p.name) + '" aria-label="Nouveau nom"><button type="button" class="sp-mini-btn sp-mini-sm" data-sp-pl-rename-ok>OK</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-pl-rename-cancel>Annuler</button></div>';
        } else {
          html += '<button type="button" class="sp-pl-main" data-sp-pl-select="' + esc(p.id) + '" aria-expanded="' + (on ? 'true' : 'false') + '">' +
            '<span class="sp-pl-ico">' + UI.music + '</span>' +
            '<span class="sp-pl-copy"><span class="sp-pl-name">' + esc(p.name) + '</span><span class="sp-pl-meta">' + count + ' titre' + (count > 1 ? 's' : '') + (on ? ' · sélectionnée' : '') + '</span></span>' +
            '</button>' +
            '<span class="sp-pl-btns">' +
              '<button type="button" data-sp-pl-play="' + esc(p.id) + '" title="Lire la playlist" aria-label="Lire ' + esc(p.name) + '">' + UI.play + '</button>' +
              '<button type="button" data-sp-pl-shuffle="' + esc(p.id) + '" title="Lecture aléatoire" aria-label="Aléatoire ' + esc(p.name) + '">' + UI.shuffle + '</button>' +
              '<button type="button" data-sp-pl-rename="' + esc(p.id) + '" title="Renommer" aria-label="Renommer ' + esc(p.name) + '">' + UI.edit + '</button>' +
              '<button type="button" data-sp-pl-export="' + esc(p.id) + '" title="Exporter en M3U" aria-label="Exporter ' + esc(p.name) + ' en M3U">' + UI.down + '</button>' +
              '<button type="button" data-sp-pl-del="' + esc(p.id) + '" title="Supprimer" aria-label="Supprimer ' + esc(p.name) + '">' + UI.trash + '</button>' +
            '</span>';
        }
        html += '</div>';
        if (mediaUi.confirmPl === p.id) {
          html += '<div class="sp-pl-confirm"><span>Supprimer la playlist « ' + esc(p.name) + ' » ? Les fichiers restent dans la bibliothèque.</span><span class="sp-pl-confirm-btns"><button type="button" class="sp-mini-btn sp-mini-sm sp-mini-danger" data-sp-pl-del-ok="' + esc(p.id) + '">Supprimer</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-pl-del-cancel>Annuler</button></span></div>';
        }
      }
      els.plList.innerHTML = html;
    }

    // Détail de la playlist sélectionnée
    if (!els.plDetail) return;
    var sel = mediaUi.selected ? playlistById(mediaUi.selected) : null;
    if (!sel) { els.plDetail.hidden = true; els.plDetail.innerHTML = ''; return; }
    els.plDetail.hidden = false;
    var d = '<div class="sp-pl-det-head"><div class="sp-pl-det-copy"><div class="sp-pl-det-name">' + esc(sel.name) + '</div><div class="sp-pl-det-sub">' + sel.trackIds.length + ' titre' + (sel.trackIds.length > 1 ? 's' : '') + ' · les boutons ＋ de la bibliothèque ajoutent ici</div></div>' +
      '<div class="sp-pl-det-act"><button type="button" class="sp-mini-btn sp-mini-sm" data-sp-pl-play="' + esc(sel.id) + '">' + UI.play + ' Lire</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-pl-shuffle="' + esc(sel.id) + '" title="Aléatoire" aria-label="Lecture aléatoire">' + UI.shuffle + '</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-pl-export="' + esc(sel.id) + '" title="Exporter en M3U">' + UI.down + ' M3U</button></div></div>';
    if (!sel.trackIds.length) {
      d += '<div class="sp-empty-sm">Playlist vide : ajoute des titres avec le bouton ＋ sur les morceaux de la bibliothèque, ou choisis cette playlist dans « Playlist cible » lors d\u2019un téléchargement.</div>';
    } else {
      for (var k = 0; k < sel.trackIds.length; k++) {
        var tid = sel.trackIds[k], tr = trackById(tid), cur = mp.id === tid;
        d += '<div class="sp-pl-tr' + (cur ? ' sp-playing' : '') + '" data-sp-pl-track="' + esc(tid) + '"><span class="sp-pl-tr-num">' + (k + 1) + '</span>';
        if (tr) {
          d += '<button type="button" class="sp-pl-tr-main" data-sp-tr-play="' + esc(tid) + '"><span class="sp-pl-tr-title">' + esc(tr.title) + '</span><span class="sp-pl-tr-artist">' + esc(tr.artist || 'Artiste inconnu') + ' · ' + fmtTime(tr.duration) + '</span></button>';
        } else {
          d += '<span class="sp-pl-tr-main sp-pl-tr-missing">Titre introuvable</span>';
        }
        d += '<span class="sp-pl-tr-btns"><button type="button" data-sp-pl-up="' + esc(tid) + '" title="Monter" aria-label="Monter"' + (k === 0 ? ' disabled' : '') + '>' + UI.up + '</button><button type="button" data-sp-pl-down="' + esc(tid) + '" title="Descendre" aria-label="Descendre"' + (k === sel.trackIds.length - 1 ? ' disabled' : '') + '>' + UI.downSm + '</button><button type="button" data-sp-pl-rm="' + esc(tid) + '" title="Retirer de la playlist" aria-label="Retirer">' + UI.x + '</button></span></div>';
      }
    }
    els.plDetail.innerHTML = d;
  }

  function trackRowHtml(t) {
    var playing = mp.id === t.id;
    var paused = !(mediaAudio && !mediaAudio.paused);
    var cov = coverUrl(t);
    var initial = (String(t.title || '?').trim().charAt(0) || '?').toUpperCase();
    var sub = esc(t.artist || 'Artiste inconnu') + ' · ' + fmtTime(t.duration) + ' · ' + esc(String(t.ext || (t.kind === 'video' ? 'MP4' : 'M4A')).toUpperCase()) + (t.kind === 'video' ? ' vidéo' : '');
    var selPl = mediaUi.selected ? playlistById(mediaUi.selected) : null;

    if (mediaUi.editing === t.id) {
      return '<div class="sp-tr sp-tr-editing" data-sp-track="' + esc(t.id) + '">' +
        '<div class="sp-tr-edit-art' + (cov ? '' : ' sp-tr-art-ph') + '"' + (cov ? ' style="background-image:url(&quot;' + esc(cov) + '&quot;)"' : '') + '>' + (cov ? '' : '<span>' + esc(initial) + '</span>') +
          '<button type="button" class="sp-tr-coverbtn" data-sp-tr-cover="' + esc(t.id) + '" title="Changer la pochette">' + UI.image + '<span>Pochette</span></button></div>' +
        '<div class="sp-tr-edit-form">' +
          '<input class="sp-input sp-input-sm" data-sp-tr-edit-title maxlength="120" placeholder="Titre" value="' + esc(t.title) + '" aria-label="Titre">' +
          '<input class="sp-input sp-input-sm" data-sp-tr-edit-artist maxlength="80" placeholder="Auteur" value="' + esc(t.artist || '') + '" aria-label="Auteur">' +
          '<div class="sp-field-row"><button type="button" class="sp-mini-btn sp-mini-sm" data-sp-tr-edit-save="' + esc(t.id) + '">Enregistrer</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-tr-edit-cancel>Annuler</button></div>' +
        '</div></div>';
    }
    if (mediaUi.confirmDel === t.id) {
      return '<div class="sp-tr sp-tr-confirm" data-sp-track="' + esc(t.id) + '">' +
        '<div class="sp-tr-copy"><div class="sp-tr-title">Supprimer « ' + esc(t.title) + ' » ?</div><div class="sp-tr-sub">Le fichier sera effacé de Data\\LocalMusic et retiré des playlists.</div></div>' +
        '<div class="sp-tr-act"><button type="button" class="sp-mini-btn sp-mini-sm sp-mini-danger" data-sp-tr-del-ok="' + esc(t.id) + '">Supprimer</button><button type="button" class="sp-mini-btn sp-mini-ghost sp-mini-sm" data-sp-tr-del-cancel>Annuler</button></div></div>';
    }
    return '<div class="sp-tr' + (playing ? ' sp-playing' : '') + '" data-sp-track="' + esc(t.id) + '">' +
      '<button type="button" class="sp-tr-art' + (cov ? '' : ' sp-tr-art-ph') + '" data-sp-tr-play="' + esc(t.id) + '" title="Lire / mettre en pause"' + (cov ? ' style="background-image:url(&quot;' + esc(cov) + '&quot;)"' : '') + '>' +
        (cov ? '' : '<span>' + esc(initial) + '</span>') +
        '<span class="sp-tr-art-ov">' + (playing && !paused ? UI.pause : UI.play) + '</span>' +
      '</button>' +
      '<div class="sp-tr-copy"><div class="sp-tr-title">' + esc(t.title) + '</div><div class="sp-tr-sub">' + sub + '</div></div>' +
      '<div class="sp-tr-act">' +
        (selPl ? '<button type="button" data-sp-tr-add="' + esc(t.id) + '" title="Ajouter à « ' + esc(selPl.name) + ' »" aria-label="Ajouter à la playlist sélectionnée">' + UI.plus + '</button>' : '') +
        '<button type="button" data-sp-tr-edit="' + esc(t.id) + '" title="Modifier titre, auteur, pochette" aria-label="Modifier">' + UI.edit + '</button>' +
        '<button type="button" data-sp-tr-del="' + esc(t.id) + '" title="Supprimer" aria-label="Supprimer">' + UI.trash + '</button>' +
      '</div></div>';
  }

  function renderLibrary(force) {
    if (!els.lib) return;
    // Ne pas reconstruire la liste pendant une édition (on perdrait la saisie en cours),
    // sauf quand c'est justement renderMusicTab qui doit afficher le formulaire d'édition.
    if (mediaUi.editing && !force) return;
    var total = mediaUi.tracks.length;
    var stats = libraryStats(mediaUi.tracks);
    if (els.libCount) {
      setText(els.libCount, total + ' titre' + (total > 1 ? 's' : '') + (total ? ' · ' + fmtTotalDuration(stats.duration) + ' · ' + fmtSize(stats.size) : ''));
      els.libCount.title = total ? 'Durée et taille des fichiers de la bibliothèque' : '';
    }
    if (!mediaUi.online) {
      els.lib.innerHTML = '<div class="sp-empty"><b>Serveur local hors ligne</b><span>La bibliothèque locale est servie par « Spotify Portable.exe ». Ferme puis relance Spotify depuis le lanceur (pas seulement Spotify.exe), puis appuie sur « Actualiser ».</span></div>';
      return;
    }
    var list = visibleLibrary();
    if (!list.length) {
      els.lib.innerHTML = total
        ? '<div class="sp-empty"><b>Aucun résultat</b><span>Aucun titre ne correspond à « ' + esc(mediaUi.filter) + ' ».</span></div>'
        : '<div class="sp-empty"><b>Ta bibliothèque est vide</b><span>Colle un lien YouTube ci-dessus (ou tape un nom de titre), ou importe des fichiers MP3, M4A, MP4… pour commencer.</span></div>';
      return;
    }
    var html = '';
    for (var i = 0; i < list.length; i++) html += trackRowHtml(list[i]);
    els.lib.innerHTML = html;
  }

  function renderLibraryOnly() {
    if (mediaUi.editing || mediaUi.confirmDel) return;
    renderLibrary();
  }

  function renderMusicTab() {
    if (!els.panelRoot) return;
    syncMediaControls();
    syncMediaStatus();
    renderSearch();
    renderJob();
    renderPlaylists();
    renderLibrary(true);
    if (els.libSort && document.activeElement !== els.libSort) els.libSort.value = mediaUi.sort;
    if (els.mediaFileBtn) els.mediaFileBtn.disabled = !mediaUi.online;
    if (els.mediaFolderBtn) els.mediaFolderBtn.disabled = !mediaUi.online;
    if (els.mediaRefresh) els.mediaRefresh.disabled = !mediaUi.online && !mediaUi.checking;
    if (els.plImportBtn) els.plImportBtn.disabled = !mediaUi.online;
    syncYtdlpUi();
  }

  /* ----------------------------- Actions musique ----------------------------- */

  function showNewPlaylistRow(show) {
    if (!els.plNewRow) return;
    els.plNewRow.hidden = !show;
    if (show && els.plNewName) { els.plNewName.value = ''; try { els.plNewName.focus(); } catch (e) { } }
  }

  function newPlaylistId() {
    return 'pl' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  }

  function createPlaylistFromInput() {
    var name = cleanPlaylistName(els.plNewName ? els.plNewName.value : '');
    if (!name) { if (els.plNewName) { try { els.plNewName.focus(); } catch (e) { } } return; }
    var list = mediaUi.playlists.playlists;
    if (list.length >= 60) { setMediaNote('Limite de 60 playlists atteinte.'); return; }
    var p = { id: newPlaylistId(), name: name, trackIds: [] };
    list.push(p);
    mediaUi.playlists = sanitizePlaylists(mediaUi.playlists);
    mediaUi.selected = p.id;
    mediaUi.targetsSig = '';
    savePlaylists();
    showNewPlaylistRow(false);
    renderMusicTab();
    setMediaNote('Playlist « ' + p.name + ' » créée et sélectionnée.');
  }

  function selectPlaylist(id) {
    mediaUi.selected = (mediaUi.selected === id) ? null : id;
    mediaUi.editing = null; mediaUi.confirmDel = null; mediaUi.confirmPl = null; mediaUi.renaming = null;
    renderMusicTab();
  }

  function startRenamePlaylist(id) {
    mediaUi.renaming = id; mediaUi.confirmPl = null;
    renderMusicTab();
    var inp = els.plList ? els.plList.querySelector('[data-sp-pl-rename-input]') : null;
    if (inp) { try { inp.focus(); inp.select(); } catch (e) { } }
  }

  function commitRenamePlaylist() {
    var id = mediaUi.renaming;
    if (!id) return;
    var inp = els.plList ? els.plList.querySelector('[data-sp-pl-rename-input]') : null;
    var p = playlistById(id);
    var name = cleanPlaylistName(inp ? inp.value : '');
    if (p && name) { p.name = name; savePlaylists(); mediaUi.targetsSig = ''; setMediaNote('Playlist renommée en « ' + name + ' ».'); }
    mediaUi.renaming = null;
    renderMusicTab();
  }

  function deletePlaylist(id) {
    var p = playlistById(id);
    mediaUi.playlists.playlists = mediaUi.playlists.playlists.filter(function (x) { return x.id !== id; });
    if (mediaUi.selected === id) mediaUi.selected = null;
    mediaUi.confirmPl = null; mediaUi.renaming = null;
    mediaUi.targetsSig = '';
    savePlaylists();
    renderMusicTab();
    setMediaNote(p ? 'Playlist « ' + p.name + ' » supprimée (les fichiers restent dans la bibliothèque).' : '');
  }

  function addTrackToSelectedPlaylist(trackId) {
    var pl = mediaUi.selected ? playlistById(mediaUi.selected) : null;
    if (!pl) { setMediaNote('Sélectionne d\u2019abord une playlist dans la liste ci-dessus.'); return; }
    if (pl.trackIds.indexOf(trackId) >= 0) { setMediaNote('Déjà dans « ' + pl.name + ' ».'); return; }
    if (pl.trackIds.length >= 500) { setMediaNote('Playlist pleine (500 titres maximum).'); return; }
    pl.trackIds.push(trackId);
    savePlaylists();
    renderMusicTab();
    var t = trackById(trackId);
    setMediaNote('« ' + (t ? t.title : trackId) + ' » ajouté à « ' + pl.name + ' ».');
  }

  function removeFromSelectedPlaylist(trackId) {
    var pl = mediaUi.selected ? playlistById(mediaUi.selected) : null;
    if (!pl) return;
    pl.trackIds = pl.trackIds.filter(function (x) { return x !== trackId; });
    savePlaylists();
    renderMusicTab();
  }

  function moveInSelectedPlaylist(trackId, delta) {
    var pl = mediaUi.selected ? playlistById(mediaUi.selected) : null;
    if (!pl) return;
    var i = pl.trackIds.indexOf(trackId);
    var j = i + delta;
    if (i < 0 || j < 0 || j >= pl.trackIds.length) return;
    var tmp = pl.trackIds[i]; pl.trackIds[i] = pl.trackIds[j]; pl.trackIds[j] = tmp;
    savePlaylists();
    renderMusicTab();
  }

  function exportPlaylistM3U(id) {
    var pl = playlistById(id);
    if (!pl) return;
    if (!pl.trackIds.length) { setMediaNote('Cette playlist est vide : rien à exporter.'); return; }
    var text = buildM3U(pl, mediaUi.tracks);
    var fname = (cleanPlaylistName(pl.name) || 'playlist').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'playlist';
    try {
      var blob = new Blob([text], { type: 'audio/x-mpegurl' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fname + '.m3u';
      a.style.display = 'none';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { } }, 2000);
      setMediaNote('Playlist « ' + pl.name + ' » exportée en M3U (' + pl.trackIds.length + ' titre' + (pl.trackIds.length > 1 ? 's' : '') + ').');
    } catch (e) {
      setMediaNote('Export M3U impossible : ' + (e && e.message ? e.message : 'erreur'));
    }
  }

  function importM3UFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setMediaNote('Fichier M3U trop lourd (2 Mo maximum).'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var parsed = parseM3U(String(reader.result || ''));
      if (!parsed.entries.length) { setMediaNote('Aucune entrée trouvée dans ce fichier M3U.'); return; }
      var m = matchM3U(parsed, mediaUi.tracks);
      if (!m.trackIds.length) {
        setMediaNote('Aucun titre de ce M3U n\u2019a été trouvé dans ta bibliothèque (' + m.missing + ' manquant' + (m.missing > 1 ? 's' : '') + '). Importe d\u2019abord les fichiers audio correspondants.');
        return;
      }
      var list = mediaUi.playlists.playlists;
      if (list.length >= 60) { setMediaNote('Limite de 60 playlists atteinte.'); return; }
      var base = cleanPlaylistName(parsed.name || String(file.name || '').replace(/\.[^.]+$/, '')) || 'Playlist importée';
      var existing = {};
      for (var i = 0; i < list.length; i++) existing[list[i].name.toLowerCase()] = true;
      var name = base, n = 2;
      while (existing[name.toLowerCase()]) { name = cleanPlaylistName(base + ' (' + n + ')'); n++; }
      list.push({ id: newPlaylistId(), name: name, trackIds: m.trackIds.slice(0, 500) });
      mediaUi.playlists = sanitizePlaylists(mediaUi.playlists);
      mediaUi.targetsSig = '';
      savePlaylists();
      renderMusicTab();
      setMediaNote('Playlist « ' + name + ' » importée depuis le M3U : ' + Math.min(500, m.trackIds.length) + ' titre' + (m.trackIds.length > 1 ? 's' : '') + (m.missing ? ' · ' + m.missing + ' introuvable' + (m.missing > 1 ? 's' : '') + ' ignoré' + (m.missing > 1 ? 's' : '') : '') + '.');
    };
    reader.onerror = function () { setMediaNote('Lecture du fichier M3U impossible.'); };
    reader.readAsText(file);
  }

  function saveTrackEdit(id) {
    var row = els.panelRoot.querySelector('[data-sp-track="' + id + '"]');
    if (!row) return;
    var ti = row.querySelector('[data-sp-tr-edit-title]'), ar = row.querySelector('[data-sp-tr-edit-artist]');
    var title = cleanTrackText(ti ? ti.value : '', 120);
    var artist = cleanTrackText(ar ? ar.value : '', 80);
    if (!title) title = 'Sans titre';
    mediaFetch('/track/' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title, artist: artist }) }, 8000).then(function (j) {
      var t = trackById(id);
      if (t && j && j.track) { t.title = j.track.title; t.artist = j.track.artist; }
      else if (t) { t.title = title; t.artist = artist; }
      mediaUi.editing = null;
      renderMusicTab();
      updatePlayerUi();
      updateMediaSession(trackById(mp.id));
      setMediaNote('Morceau mis à jour.');
    }).catch(function (e) {
      setMediaNote('Modification impossible : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  function uploadTrackCover(id, file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { setMediaNote('Format d\u2019image non reconnu (JPG, PNG ou WebP).'); return; }
    if (file.size > 8 * 1024 * 1024) { setMediaNote('Pochette trop lourde (8 Mo maximum).'); return; }
    file.arrayBuffer().then(function (buf) {
      return mediaFetch('/track/' + encodeURIComponent(id) + '/cover', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf }, 20000);
    }).then(function (j) {
      var t = trackById(id);
      if (t) { t.cover = true; t.coverAt = (j && j.coverAt) || Date.now(); }
      renderMusicTab();
      updatePlayerUi();
      updateMediaSession(trackById(mp.id));
      setMediaNote('Pochette mise à jour.');
    }).catch(function (e) {
      setMediaNote('Pochette non enregistrée : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  function deleteTrack(id) {
    mediaUi.confirmDel = null;
    mediaFetch('/track/' + encodeURIComponent(id), { method: 'DELETE' }, 8000).then(function () {
      if (mp.id === id) stopLocal();
      mediaUi.tracks = mediaUi.tracks.filter(function (t) { return t.id !== id; });
      var pls = mediaUi.playlists.playlists;
      for (var i = 0; i < pls.length; i++) pls[i].trackIds = pls[i].trackIds.filter(function (x) { return x !== id; });
      savePlaylists();
      renderMusicTab();
      setMediaNote('Morceau supprimé.');
    }).catch(function (e) {
      renderMusicTab();
      setMediaNote('Suppression impossible : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  /* Dépôt de fichiers ou de dossiers : parcourt les entrées webkit (dossiers inclus). */
  function collectDropEntries(dataTransfer) {
    return new Promise(function (resolve) {
      var items = (dataTransfer && dataTransfer.items) ? Array.prototype.slice.call(dataTransfer.items) : [];
      var entries = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i] && items[i].kind === 'file' && typeof items[i].webkitGetAsEntry === 'function') {
          var en = null;
          try { en = items[i].webkitGetAsEntry(); } catch (e0) { en = null; }
          if (en) entries.push(en);
        }
      }
      if (!entries.length) {
        resolve((dataTransfer && dataTransfer.files) ? Array.prototype.slice.call(dataTransfer.files) : []);
        return;
      }
      var out = [];
      function readAll(reader, cb) {
        var acc = [];
        function step() {
          try {
            reader.readEntries(function (batch) {
              if (!batch || !batch.length) { cb(acc); return; }
              for (var k = 0; k < batch.length; k++) acc.push(batch[k]);
              step();
            }, function () { cb(acc); });
          } catch (e1) { cb(acc); }
        }
        step();
      }
      function walk(entry, done) {
        if (!entry) { done(); return; }
        if (entry.isFile) {
          try {
            entry.file(function (f) { if (out.length < 2000) out.push(f); done(); }, function () { done(); });
          } catch (e2) { done(); }
        } else if (entry.isDirectory) {
          var reader = null;
          try { reader = entry.createReader(); } catch (e3) { reader = null; }
          if (!reader) { done(); return; }
          readAll(reader, function (list) {
            var j = 0;
            function nextOne() {
              if (j >= list.length) { done(); return; }
              walk(list[j++], nextOne);
            }
            nextOne();
          });
        } else done();
      }
      function nextTop() {
        if (idx >= entries.length) {
          if (out.length) resolve(out); else resolve((dataTransfer && dataTransfer.files) ? Array.prototype.slice.call(dataTransfer.files) : []);
          return;
        }
        walk(entries[idx++], nextTop);
      }
      var idx = 0;
      nextTop();
    });
  }

  function importMediaFiles(files) {
    if (!files || !files.length) return;
    if (mediaUi.importing) { setMediaNote('Import déjà en cours…'); return; }
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : impossible d\u2019importer.'); return; }
    var accepted = [], rejected = [];
    for (var i = 0; i < files.length; i++) {
      if (accepted.length >= 2000) { rejected.push('limite de 2000 fichiers atteinte'); break; }
      var f = files[i], ext = (String(f.name || '').split('.').pop() || '').toLowerCase();
      if (MEDIA_EXTS.indexOf(ext) < 0) { rejected.push(f.name); continue; }
      if (f.size > 500 * 1024 * 1024) { rejected.push(f.name + ' (trop lourd)'); continue; }
      accepted.push(f);
    }
    if (!accepted.length) {
      setMediaNote('Aucun fichier audio/vidéo reconnu' + (rejected.length ? ' (' + rejected.slice(0, 6).join(', ') + (rejected.length > 6 ? '…' : '') + ')' : '') + '.');
      return;
    }
    mediaUi.importing = true;
    var okCount = 0, failNames = [], target = mediaUi.selected || '';
    var idx = 0;
    function next() {
      if (idx >= accepted.length) {
        mediaUi.importing = false;
        renderMusicTab();
        return loadLibrary().then(function () {
          renderMusicTab();
          var msg = okCount + ' fichier' + (okCount > 1 ? 's' : '') + ' importé' + (okCount > 1 ? 's' : '');
          if (target && playlistById(target)) msg += ' (ajouté' + (okCount > 1 ? 's' : '') + ' à « ' + playlistById(target).name + ' »)';
          if (rejected.length) msg += ' · ignoré : ' + rejected.slice(0, 6).join(', ') + (rejected.length > 6 ? '… (+' + (rejected.length - 6) + ')' : '');
          if (failNames.length) msg += ' · échec : ' + failNames.slice(0, 6).join(', ') + (failNames.length > 6 ? '…' : '');
          setMediaNote(msg + '.');
        });
      }
      var f = accepted[idx++];
      mediaUi.status = 'Import ' + idx + '/' + accepted.length + ' · ' + f.name;
      syncMediaStatus();
      mediaUi.editing = null;
      f.arrayBuffer().then(function (buf) {
        // Titre, artiste et pochette vides : le serveur lit les tags (ID3, M4A, FLAC) et se rabat sur le nom du fichier.
        var q = 'filename=' + encodeURIComponent(f.name) + '&title=&artist=&target=' + encodeURIComponent(target);
        return mediaFetch('/import?' + q, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf }, 180000);
      }).then(function (j) {
        okCount++;
        if (j && j.trackId && target) {
          var pl = playlistById(target);
          if (pl && pl.trackIds.length < 500 && pl.trackIds.indexOf(j.trackId) < 0) { pl.trackIds.push(j.trackId); savePlaylists(); }
        }
      }).catch(function () { failNames.push(f.name); }).then(next);
    }
    next();
  }

  /* ------------------------------ Téléchargement ----------------------------- */

  function searchThumbUrl(id) {
    return mediaUrl('/ytthumb/' + encodeURIComponent(String(id || '')), true);
  }

  function renderSearch() {
    if (!els.search) return;
    var s = mediaUi.search;
    if (!s) {
      els.search.hidden = true;
      if (els.search.__sig !== '') { els.search.innerHTML = ''; els.search.__sig = ''; }
      return;
    }
    els.search.hidden = false;
    var sig = s.query + '|' + (s.loading ? 'L' : '') + '|' + (s.error || '') + '|';
    if (s.items) for (var k = 0; k < s.items.length; k++) sig += s.items[k].id + ':' + s.items[k].title + ':' + s.items[k].duration + '|';
    if (els.search.__sig === sig) return;
    els.search.__sig = sig;
    var html = '<div class="sp-yt-head"><span class="sp-yt-title">' + (s.loading ? 'Recherche « ' + esc(s.query) + ' »…' : 'Résultats pour « ' + esc(s.query) + ' »') + '</span>' +
      '<button type="button" class="sp-icon-btn sp-yt-close" data-sp-yt-close title="Fermer les résultats" aria-label="Fermer les résultats">' + UI.x + '</button></div>';
    if (s.loading) {
      html += '<div class="sp-yt-msg">Recherche des meilleurs résultats sur YouTube…</div>';
    } else if (s.error) {
      html += '<div class="sp-yt-msg sp-yt-err">' + esc(s.error) + '</div>';
    } else if (s.items && s.items.length) {
      html += '<div class="sp-yt-list">';
      for (var i = 0; i < s.items.length; i++) {
        var it = s.items[i];
        html += '<button type="button" class="sp-yt-item" data-sp-yt-pick="' + i + '" title="Télécharger ce titre">' +
          '<span class="sp-yt-thumb"><img src="' + esc(searchThumbUrl(it.id)) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"></span>' +
          '<span class="sp-yt-info"><span class="sp-yt-item-title">' + esc(it.title) + '</span><span class="sp-yt-item-sub">' + esc(it.channel || 'Chaîne inconnue') + (it.duration ? ' · ' + fmtTime(it.duration) : '') + '</span></span>' +
          '<span class="sp-yt-go">' + UI.down + '<span>Télécharger</span></span>' +
        '</button>';
      }
      html += '</div>' +
        '<div class="sp-yt-foot">Choisis un titre : il rejoint la file d\u2019attente ci-dessous avec le format sélectionné.</div>';
    }
    els.search.innerHTML = html;
  }

  function searchYoutube(query) {
    var q = cleanTrackText(query || '', 160);
    if (q.length < 2) { setMediaNote('Tape au moins 2 caractères pour chercher un titre.'); return; }
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : relance Spotify depuis « Spotify Portable.exe ».'); return; }
    if (!mediaUi.ytdlp) { setMediaNote('yt-dlp est introuvable : remets « yt-dlp.exe » dans le dossier Bin du projet, ou importe des fichiers.'); return; }
    mediaUi.search = { query: q, items: [], loading: true, error: '', searched: false };
    renderSearch();
    syncMediaStatus();
    mediaFetch('/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, limit: 5 }) }, 50000).then(function (j) {
      if (!mediaUi.search || mediaUi.search.query !== q) return;
      var norm = normalizeSearchResults(j, q);
      mediaUi.search = { query: q, items: norm.items, loading: false, error: norm.items.length ? '' : 'Aucun résultat trouvé pour « ' + q + ' ».', searched: true };
      renderSearch();
      syncMediaStatus();
      if (norm.items.length) setMediaNote(norm.items.length + ' résultat' + (norm.items.length > 1 ? 's' : '') + ' pour « ' + q + ' » : choisis le titre à télécharger.');
    }).catch(function (e) {
      if (!mediaUi.search || mediaUi.search.query !== q) return;
      mediaUi.search = { query: q, items: [], loading: false, error: (e && e.message ? e.message : 'Recherche impossible'), searched: true };
      renderSearch();
      syncMediaStatus();
      setMediaNote('Recherche impossible : ' + (e && e.message ? e.message : 'erreur'));
    });
  }

  function pickSearchResult(index) {
    var s = mediaUi.search;
    if (!s || !s.items || index < 0 || index >= s.items.length) return;
    var it = s.items[index];
    mediaUi.search = null;
    renderSearch();
    syncMediaStatus();
    enqueueDownload({ input: it.url, source: 'url', label: it.title, searchTitle: it.title });
  }

  /* Ajoute un téléchargement à la file d'attente du serveur local (plusieurs jobs possibles). */
  function enqueueDownload(opts) {
    opts = opts || {};
    if (mediaUi.importing) { setMediaNote('Un import de fichiers est en cours.'); return Promise.resolve(null); }
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : relance Spotify depuis « Spotify Portable.exe ».'); return Promise.resolve(null); }
    if (!mediaUi.ytdlp) { setMediaNote('yt-dlp est introuvable : remets « yt-dlp.exe » dans le dossier Bin du projet, ou importe des fichiers.'); return Promise.resolve(null); }
    var body = {
      input: opts.input,
      source: opts.source || 'url',
      mode: els.mediaMode ? els.mediaMode.value : 'm4a',
      playlist: !!(els.mediaPlaylist && els.mediaPlaylist.checked) && (opts.source || 'url') === 'url',
      title: cleanTrackText(els.mediaTitle ? els.mediaTitle.value : '', 120),
      artist: cleanTrackText(els.mediaArtist ? els.mediaArtist.value : '', 80),
      target: els.mediaTarget ? (els.mediaTarget.value || '') : ''
    };
    if (body.target && !playlistById(body.target)) body.target = '';
    var label = cleanTrackText(opts.label || body.input, 160);
    var local = normalizeJob({
      id: 'tmp' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36),
      state: 'queued', progress: 0, stage: 'Mise en file d\u2019attente…', label: label, mode: body.mode,
      target: body.target, title: opts.searchTitle || '', source: body.source, seq: 9e14 + mediaUi.queue.length
    });
    mediaUi.queue.push(local);
    renderJob();
    syncMediaStatus();
    return mediaFetch('/add-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 15000).then(function (j) {
      var idx = findQueued(local.id);
      if (idx >= 0) mediaUi.queue.splice(idx, 1);
      if (j && j.job) {
        var real = normalizeJob(j.job);
        if (cancelledTmpJobs[local.id]) {
          // L'utilisateur a annulé avant la réponse du serveur : on annule la vraie tâche et on ne la remet pas dans la file.
          delete cancelledTmpJobs[local.id];
          if (real.id && real.id.indexOf('tmp') !== 0) {
            mediaFetch('/job/' + encodeURIComponent(real.id) + '/cancel', { method: 'POST' }, 5000).catch(function () { });
          }
          sortQueue();
          syncLegacyJob();
          renderJob();
          syncMediaStatus();
          if (!mediaUi.queue.length) stopQueueTimer();
          setMediaNote('Téléchargement annulé.');
          return j;
        }
        real.label = label;
        mediaUi.queue.push(real);
      }
      sortQueue();
      syncLegacyJob();
      renderJob();
      syncMediaStatus();
      if (els.mediaTitle) els.mediaTitle.value = '';
      if (els.mediaArtist) els.mediaArtist.value = '';
      setMediaNote('Téléchargement ajouté à la file d\u2019attente' + (mediaUi.queue.length > 1 ? ' (' + mediaUi.queue.length + ' en attente)' : '') + '.');
      pollQueue();
      return j;
    }).catch(function (e) {
      delete cancelledTmpJobs[local.id];
      var i2 = findQueued(local.id);
      if (i2 >= 0) mediaUi.queue.splice(i2, 1);
      syncLegacyJob();
      renderJob();
      syncMediaStatus();
      setMediaNote('Impossible de lancer le téléchargement : ' + (e && e.message ? e.message : 'erreur'));
      return null;
    });
  }

  function addFromUrl() {
    if (mediaUi.importing) { setMediaNote('Un import de fichiers est en cours.'); return; }
    var input = els.mediaUrl ? els.mediaUrl.value : '';
    var parsed = parseMusicInput(input);
    if (!parsed) { setMediaNote('Colle un lien YouTube (ou d\u2019une playlist) ou tape le nom d\u2019un titre.'); if (els.mediaUrl) { try { els.mediaUrl.focus(); } catch (e) { } } return; }
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : relance Spotify depuis « Spotify Portable.exe ».'); return; }
    if (!mediaUi.ytdlp) { setMediaNote('yt-dlp est introuvable : remets « yt-dlp.exe » dans le dossier Bin du projet, ou importe des fichiers.'); return; }
    if (parsed.type === 'url') enqueueDownload({ input: parsed.value, source: 'url', label: parsed.value });
    else searchYoutube(parsed.value);
  }

  function cancelMediaJob(id) {
    var idx = findQueued(String(id || ''));
    if (idx < 0) return;
    var job = mediaUi.queue[idx];
    job.cancelledLocally = true;
    var isTmp = !job.id || job.id.indexOf('tmp') === 0;
    if (isTmp) {
      cancelledTmpJobs[job.id] = Date.now();
      var ck = Object.keys(cancelledTmpJobs);
      if (ck.length > 40) for (var ci = 0; ci < ck.length; ci++) { if (Date.now() - cancelledTmpJobs[ck[ci]] > 120000) delete cancelledTmpJobs[ck[ci]]; }
    }
    mediaUi.queue.splice(idx, 1);
    sortQueue();
    syncLegacyJob();
    renderJob();
    syncMediaStatus();
    var wasQueued = job.state !== 'running';
    if (job.id && !isTmp) {
      mediaFetch('/job/' + encodeURIComponent(job.id) + '/cancel', { method: 'POST' }, 5000).catch(function () { });
    }
    setMediaNote(wasQueued ? 'Téléchargement retiré de la file d\u2019attente.' : 'Téléchargement annulé.');
    if (!mediaUi.queue.length) stopQueueTimer();
    setTimeout(pollQueue, 250);
  }

  /* --------------------------------- Lecteur -------------------------------- */

  function loadPlayerPrefs() {
    try {
      var p = JSON.parse(window.localStorage.getItem(MEDIA_PLAYER_KEY) || 'null');
      if (p && typeof p === 'object') {
        mp.volume = Math.max(0, Math.min(1, Number(p.volume)));
        if (isNaN(mp.volume)) mp.volume = 0.8;
        mp.shuffle = p.shuffle === true;
        mp.repeat = (p.repeat === 'all' || p.repeat === 'one') ? p.repeat : 'off';
        if (typeof p.lastId === 'string' && p.lastId) mp.pendingId = p.lastId;
      }
    } catch (e) { }
  }

  function savePlayerPrefs() {
    try {
      window.localStorage.setItem(MEDIA_PLAYER_KEY, JSON.stringify({ volume: mp.volume, shuffle: mp.shuffle, repeat: mp.repeat, lastId: mp.id || '' }));
    } catch (e) { }
  }

  function ensureAudio() {
    if (mediaAudio) return mediaAudio;
    var a = new Audio();
    a.preload = 'metadata';
    try { a.crossOrigin = null; } catch (e0) { }
    a.addEventListener('loadedmetadata', function () { mp.duration = isFinite(a.duration) ? a.duration : mp.duration; updatePlayerProgress(); });
    a.addEventListener('durationchange', function () { if (isFinite(a.duration) && a.duration > 0) { mp.duration = a.duration; updatePlayerProgress(); } });
    a.addEventListener('timeupdate', function () { mp.time = a.currentTime || 0; updatePlayerProgress(); });
    a.addEventListener('play', function () { setupMediaSession(); updatePlayerUi(); renderLibraryOnly(); updateMediaSession(trackById(mp.id)); });
    a.addEventListener('pause', function () { setupMediaSession(); updatePlayerUi(); renderLibraryOnly(); });
    a.addEventListener('ended', onTrackEnded);
    a.addEventListener('error', function () {
      if (!mp.id) return;
      setMediaNote('Lecture impossible pour ce morceau (fichier absent ou format non lu par Spotify).');
      updatePlayerUi();
    });
    a.volume = mp.volume;
    mediaAudio = a;
    return a;
  }

  function visibleLibrary() {
    var f = String(mediaUi.filter || '').trim().toLowerCase();
    var list = mediaUi.tracks.filter(function (t) {
      if (!f) return true;
      return (String(t.title || '') + ' ' + String(t.artist || '')).toLowerCase().indexOf(f) >= 0;
    });
    return sortTracks(list, mediaUi.sort);
  }

  function queueForTrack(id) {
    var sel = mediaUi.selected ? playlistById(mediaUi.selected) : null;
    if (sel && sel.trackIds.indexOf(id) >= 0) return sel.trackIds.filter(function (x) { return !!trackById(x); });
    return visibleLibrary().map(function (t) { return t.id; });
  }

  function playLibrary(shuffle) {
    var list = visibleLibrary();
    if (!list.length) { setMediaNote('Aucun titre à lire' + (mediaUi.filter ? ' avec ce filtre' : '') + '.'); return; }
    var ids = list.map(function (t) { return t.id; });
    if (shuffle) {
      for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp; }
      mp.shuffle = true;
    } else {
      mp.shuffle = false;
    }
    savePlayerPrefs();
    playTrack(ids[0], ids);
    setMediaNote((shuffle ? 'Lecture aléatoire' : 'Lecture') + ' de la bibliothèque (' + ids.length + ' titre' + (ids.length > 1 ? 's' : '') + (mediaUi.filter ? ' filtré' : '') + ').');
  }

  function playTrack(id, queue) {
    var tr = trackById(id);
    if (!tr) return;
    if (!mediaUi.online) { setMediaNote('Serveur local hors ligne : impossible de lire ce morceau.'); return; }
    var a = ensureAudio();
    mp.id = id;
    if (queue && queue.length) mp.queue = queue.slice();
    else if (mp.queue.indexOf(id) < 0) mp.queue = queueForTrack(id);
    if (mp.queue.indexOf(id) < 0) mp.queue = [id];
    mp.index = mp.queue.indexOf(id);
    mp.time = 0;
    mp.duration = Number(tr.duration) || 0;
    // Remplace proprement la lecture Spotify en cours : on met Spotify en pause avant de démarrer.
    try { pausePlaybackIfPlaying(); } catch (e1) { }
    a.src = mediaUrl('/media/' + encodeURIComponent(id), true);
    a.volume = mp.volume;
    try { a.currentTime = 0; } catch (e2) { }
    var p = a.play();
    if (p && p.catch) p.catch(function (err) {
      setMediaNote('Lecture refusée : ' + (err && err.message ? err.message : 'erreur inconnue'));
      updatePlayerUi();
    });
    savePlayerPrefs();
    updatePlayerUi();
    updatePlayerProgress();
    updateMediaSession(tr);
    if (!mediaUi.editing && !mediaUi.confirmDel) { renderLibraryOnly(); renderPlaylists(); }
  }

  function togglePlayLocal() {
    if (!mp.id) {
      if (mediaUi.tracks.length) {
        var first = mediaUi.tracks[0];
        playTrack(first.id, mediaUi.tracks.map(function (t) { return t.id; }));
      }
      return;
    }
    var a = ensureAudio();
    if (!a.src || a.src === location.href || a.getAttribute('src') == null) {
      a.src = mediaUrl('/media/' + encodeURIComponent(mp.id), true);
      a.volume = mp.volume;
      try { pausePlaybackIfPlaying(); } catch (e) { }
      var p = a.play();
      if (p && p.catch) p.catch(function () { updatePlayerUi(); });
      return;
    }
    if (a.paused) {
      try { pausePlaybackIfPlaying(); } catch (e2) { }
      var p2 = a.play();
      if (p2 && p2.catch) p2.catch(function () { updatePlayerUi(); });
    } else {
      a.pause();
    }
  }

  function localIndexAfter(delta, manual) {
    var len = mp.queue.length;
    if (!len) return -1;
    if (mp.shuffle && len > 1) {
      var r = mp.index;
      for (var tries = 0; tries < 8 && r === mp.index; tries++) r = Math.floor(Math.random() * len);
      return r;
    }
    var n = mp.index + delta;
    if (n >= len) return (manual || mp.repeat === 'all') ? 0 : -1;
    if (n < 0) return (manual || mp.repeat === 'all') ? len - 1 : -1;
    return n;
  }

  function skipLocal(delta, manual) {
    if (!mp.queue.length) {
      if (mp.id) { var cur = trackById(mp.id); if (cur) { mp.queue = queueForTrack(cur.id); mp.index = mp.queue.indexOf(cur.id); } }
      if (!mp.queue.length) return;
    }
    var n = mp.index + delta;
    if (delta < 0 && manual && mediaAudio && mediaAudio.currentTime > 3) {
      try { mediaAudio.currentTime = 0; } catch (e) { }
      return;
    }
    if (n < 0 || n >= mp.queue.length) {
      if (!manual && mp.repeat !== 'all') return;
      n = (n + mp.queue.length) % mp.queue.length;
    }
    var nextId = mp.queue[n];
    if (nextId && trackById(nextId)) playTrack(nextId, mp.queue);
  }

  function onTrackEnded() {
    if (mp.repeat === 'one' && mediaAudio) {
      try { mediaAudio.currentTime = 0; var p = mediaAudio.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
      return;
    }
    var n = localIndexAfter(1, false);
    if (n < 0) { mp.time = 0; updatePlayerProgress(); updatePlayerUi(); return; }
    var nextId = mp.queue[n];
    if (nextId && trackById(nextId)) playTrack(nextId, mp.queue);
  }

  function cycleRepeat() {
    mp.repeat = mp.repeat === 'off' ? 'all' : (mp.repeat === 'all' ? 'one' : 'off');
    savePlayerPrefs();
    updatePlayerUi();
  }

  function toggleShuffle() {
    mp.shuffle = !mp.shuffle;
    savePlayerPrefs();
    updatePlayerUi();
  }

  function stopLocal() {
    if (mediaAudio) {
      try { mediaAudio.pause(); } catch (e) { }
      restoreLocalVolume();
      try { mediaAudio.removeAttribute('src'); mediaAudio.load(); } catch (e2) { }
    }
    mp.id = null; mp.queue = []; mp.index = -1; mp.time = 0; mp.duration = 0;
    savePlayerPrefs();
    clearMediaSession();
    updatePlayerUi();
    if (els.panelRoot && panelOpen) { renderLibraryOnly(); renderPlaylists(); }
  }

  function seekLocalFromEvent(e) {
    if (!mediaAudio || !mp.id) return;
    var r = els.mpBar.getBoundingClientRect();
    if (!r.width) return;
    var pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    var dur = isFinite(mediaAudio.duration) && mediaAudio.duration > 0 ? mediaAudio.duration : mp.duration;
    if (!dur) return;
    try { mediaAudio.currentTime = pct * dur; mp.time = mediaAudio.currentTime; } catch (er) { }
    updatePlayerProgress();
  }

  /* Aligne la barre « Ma musique » sur l'emplacement exact de la barre Spotify. */
  function syncMpDock() {
    if (!els.mp || els.mp.hidden) return;
    var bar = document.querySelector('aside[data-testid="now-playing-bar"]');
    if (!bar) return;
    try {
      var r = bar.getBoundingClientRect();
      if (r.width < 120 || r.height < 24) return;
      var cs = window.getComputedStyle(bar);
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var st = els.mp.style;
      st.setProperty('--sp-dock-left', Math.max(0, r.left) + 'px');
      st.setProperty('--sp-dock-right', Math.max(0, vw - r.right) + 'px');
      st.setProperty('--sp-dock-bottom', Math.max(0, vh - r.bottom) + 'px');
      st.setProperty('--sp-dock-height', r.height + 'px');
      if (cs.borderTopLeftRadius) st.setProperty('--sp-dock-radius', cs.borderTopLeftRadius);
    } catch (e) { }
  }

  function updatePlayerProgress() {
    if (!els.mp || els.mp.hidden) return;
    var dur = (mediaAudio && isFinite(mediaAudio.duration) && mediaAudio.duration > 0) ? mediaAudio.duration : mp.duration;
    var cur = (mediaAudio && mp.id) ? (mediaAudio.currentTime || 0) : mp.time;
    setText(els.mpCur, fmtTime(cur));
    setText(els.mpDur, fmtTime(dur));
    if (els.mpFill) els.mpFill.style.width = (dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0) + '%';
  }

  function updatePlayerUi() {
    if (!els.mp) return;
    if (!mp.id || !trackById(mp.id)) {
      els.mp.hidden = true; els.mp.classList.remove('sp-on', 'sp-playing');
      document.documentElement.classList.remove('sp-mp-open');
      return;
    }
    var t = trackById(mp.id);
    els.mp.hidden = false;
    els.mp.classList.add('sp-on');
    document.documentElement.classList.add('sp-mp-open');
    syncMpDock();
    setText(els.mpTitle, t.title || 'Sans titre');
    setText(els.mpArtist, t.artist || 'Artiste inconnu');
    var cov = coverUrl(t);
    if (els.mpArt) {
      if (cov) { els.mpArt.style.backgroundImage = 'url("' + cov + '")'; els.mpArt.classList.remove('sp-mp-art-ph'); els.mpArt.textContent = ''; }
      else { els.mpArt.style.backgroundImage = ''; els.mpArt.classList.add('sp-mp-art-ph'); els.mpArt.textContent = (String(t.title || '?').trim().charAt(0) || '?').toUpperCase(); }
    }
    var playing = !!(mediaAudio && !mediaAudio.paused && mp.id);
    if (els.mpToggle) { els.mpToggle.innerHTML = playing ? UI.pause : UI.play; els.mpToggle.setAttribute('aria-label', playing ? 'Mettre en pause' : 'Lire'); els.mpToggle.classList.toggle('sp-pulsing', playing); }
    if (els.mpShuffle) { els.mpShuffle.classList.toggle('sp-on', !!mp.shuffle); els.mpShuffle.setAttribute('aria-pressed', mp.shuffle ? 'true' : 'false'); }
    if (els.mpRepeat) {
      els.mpRepeat.classList.toggle('sp-on', mp.repeat !== 'off');
      els.mpRepeat.classList.toggle('sp-one', mp.repeat === 'one');
      els.mpRepeat.setAttribute('aria-label', mp.repeat === 'one' ? 'Répéter le titre' : (mp.repeat === 'all' ? 'Répéter la file' : 'Répétition désactivée'));
      els.mpRepeat.title = els.mpRepeat.getAttribute('aria-label');
    }
    if (els.mpVol) { var vv = Math.round(mp.volume * 100); if (document.activeElement !== els.mpVol) els.mpVol.value = String(vv); els.mpVol.style.setProperty('--vol', vv + '%'); }
    els.mp.classList.toggle('sp-playing', playing);
    updatePlayerProgress();
  }

  function updateMediaSession(t) {
    try {
      if (!('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') return;
      if (!t) { navigator.mediaSession.metadata = null; return; }
      var cov = coverUrl(t);
      var art = [];
      if (cov) art.push({ src: cov, sizes: '320x320', type: 'image/jpeg' });
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: t.title || 'Sans titre', artist: t.artist || 'Artiste inconnu', album: 'Ma musique · Spotify Portable', artwork: art });
    } catch (e) { }
  }

  function clearMediaSession() {
    try { if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch (e) { }
  }

  function setupMediaSession() {
    try {
      if (!('mediaSession' in navigator)) return;
      navigator.mediaSession.playbackState = (mediaAudio && !mediaAudio.paused) ? 'playing' : 'paused';
      if (navMediaHooked) return;
      navMediaHooked = true;
      navigator.mediaSession.setActionHandler('play', function () { if (mediaAudio && mediaAudio.paused) togglePlayLocal(); });
      navigator.mediaSession.setActionHandler('pause', function () { if (mediaAudio && !mediaAudio.paused) mediaAudio.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { skipLocal(-1, true); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { skipLocal(1, true); });
    } catch (e) { }
  }
  var navMediaHooked = false;

  function playPlaylist(id, shuffle) {
    var pl = playlistById(id);
    if (!pl) return;
    var ids = pl.trackIds.filter(function (x) { return !!trackById(x); });
    if (!ids.length) { setMediaNote('Cette playlist est vide : ajoute des titres avec ＋ depuis la bibliothèque.'); return; }
    if (shuffle) {
      for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp; }
      mp.shuffle = true;
    } else {
      mp.shuffle = false;
    }
    savePlayerPrefs();
    playTrack(ids[0], ids);
    setMediaNote((shuffle ? 'Lecture aléatoire de « ' : 'Lecture de « ') + pl.name + ' » (' + ids.length + ' titre' + (ids.length > 1 ? 's' : '') + ').');
  }

  function playFromLibraryOrPlaylist(id) {
    if (mp.id === id) { togglePlayLocal(); return; }
    playTrack(id, queueForTrack(id));
  }

  /* ------------------------------- Onglets du studio ------------------------ */

  var activeTab = 'look';

  function loadTabPref() {
    try {
      var t = window.localStorage.getItem(TAB_KEY);
      for (var i = 0; i < TABS.length; i++) if (TABS[i].id === t) activeTab = t;
    } catch (e) { }
  }

  function positionTabInk(animate) {
    if (!els.tabbar || !els.tabInk) return;
    var btn = els.tabbar.querySelector('[data-sp-tab="' + activeTab + '"]');
    if (!btn) return;
    var w = btn.offsetWidth;
    if (!w) return;
    if (!animate) els.tabInk.classList.add('sp-no-anim');
    els.tabInk.style.width = w + 'px';
    els.tabInk.style.transform = 'translateX(' + btn.offsetLeft + 'px)';
    if (!animate) { void els.tabInk.offsetWidth; els.tabInk.classList.remove('sp-no-anim'); }
  }

  function setTab(id, user) {
    var ok = false;
    for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) ok = true;
    if (!ok) id = 'look';
    activeTab = id;
    try { window.localStorage.setItem(TAB_KEY, id); } catch (e) { }
    if (!els.panelRoot) return;
    var tabs = els.panelRoot.querySelectorAll('[data-sp-tab]');
    for (var t = 0; t < tabs.length; t++) {
      var on = tabs[t].getAttribute('data-sp-tab') === id;
      tabs[t].classList.toggle('sp-on', on);
      tabs[t].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[t].setAttribute('tabindex', on ? '0' : '-1');
    }
    var panels = els.panelRoot.querySelectorAll('[data-sp-tabpanel]');
    for (var p = 0; p < panels.length; p++) panels[p].hidden = panels[p].getAttribute('data-sp-tabpanel') !== id;
    if (els.body) els.body.scrollTop = 0;
    positionTabInk(!!user);
    if (id === 'music' && panelOpen) refreshMedia(false);
    if (id === 'look') updateStage();
    if (id === 'tools') { refreshCacheSize(); syncMaintUi(); syncAboutUi(); }
    if (id === 'presets') syncAutoBackupUi();
  }

  /* ------------------------------------------------------------------ */
  /* Paroles : panneau latéral (lecteur « Ma musique » ou Spotify)       */
  /* ------------------------------------------------------------------ */
  var lyrics = {
    open: false, key: '', loading: false, found: false, status: 'idle', reason: '',
    source: '', cached: false, synced: false, lines: [], active: -1, lastActive: -2,
    instrumental: false, track: null, reqSeq: 0, online: true, timer: null,
    note: '', error: '', sig: ''
  };

  function loadLyricsOnline() {
    try { lyrics.online = window.localStorage.getItem(LYRICS_ONLINE_KEY) !== '0'; }
    catch (e) { lyrics.online = true; }
  }

  function saveLyricsOnline() {
    try { window.localStorage.setItem(LYRICS_ONLINE_KEY, lyrics.online ? '1' : '0'); } catch (e) { }
  }

  function setLyricsOnline(v) {
    lyrics.online = !!v;
    saveLyricsOnline();
    syncLyricsUi();
    if (lyrics.open) loadLyrics(true);
  }

  function localTrackActive() {
    return !!(mp.id && els.mp && !els.mp.hidden && trackById(mp.id));
  }

  /* Infos du morceau Spotify en cours de lecture (lus dans la barre de lecture native). */
  function spotifyNowPlayingInfo() {
    try {
      var w = document.querySelector('aside[data-testid="now-playing-bar"] [data-testid="now-playing-widget"]') || document.querySelector('[data-testid="now-playing-widget"]');
      if (!w) return null;
      var titleEl = w.querySelector('[data-testid="context-item-link"]');
      var title = titleEl ? String(titleEl.textContent || '').trim() : '';
      if (!title) return null;
      var artistEls = w.querySelectorAll('[data-testid="context-item-info-artist"]');
      var names = [];
      for (var i = 0; i < artistEls.length; i++) {
        var t = String(artistEls[i].textContent || '').trim();
        if (t && names.indexOf(t) < 0) names.push(t);
      }
      var dur = 0;
      var dEl = document.querySelector('[data-testid="playback-duration"]');
      if (dEl) dur = parseClock(dEl.textContent);
      return { title: title, artist: names.join(', '), duration: dur > 0 ? dur : 0 };
    } catch (e) { return null; }
  }

  function lyricsCurrentTrack() {
    if (localTrackActive()) {
      var tr = trackById(mp.id);
      return { kind: 'local', id: tr.id, title: String(tr.title || ''), artist: String(tr.artist || ''), duration: Number(tr.duration) || 0 };
    }
    var sp = spotifyNowPlayingInfo();
    if (sp) return { kind: 'spotify', id: '', title: sp.title, artist: sp.artist, duration: sp.duration || 0 };
    return null;
  }

  function lyricsTrackKeyOf(tr) {
    return tr ? (tr.kind === 'local' ? 'L:' + tr.id : 'S:' + lyricsTrackKey(tr)) : '';
  }

  function lyricsPosition() {
    if (localTrackActive()) {
      var a = mediaAudio;
      if (a && isFinite(a.currentTime)) return a.currentTime || 0;
      return mp.time || 0;
    }
    var pEl = document.querySelector('[data-testid="playback-position"]');
    if (pEl) { var p = parseClock(pEl.textContent); if (p >= 0) return p; }
    return 0;
  }

  function lyricsSourceLabel() {
    if (lyrics.status !== 'ready') return '';
    if (lyrics.source === 'fichier') return 'fichier local';
    if (lyrics.source === 'tags') return 'tags du fichier';
    if (lyrics.source === 'lrclib') return lyrics.cached ? 'LRCLIB · cache' : 'LRCLIB';
    return lyrics.source || '';
  }

  function loadLyrics(force) {
    if (!lyrics.open) return;
    var tr = lyricsCurrentTrack();
    var key = lyricsTrackKeyOf(tr);
    var seq = ++lyrics.reqSeq;
    if (!tr) {
      lyrics.track = null; lyrics.key = ''; lyrics.loading = false; lyrics.found = false; lyrics.status = 'empty';
      lyrics.reason = 'no_track'; lyrics.lines = []; lyrics.active = -1; lyrics.lastActive = -2; lyrics.synced = false;
      lyrics.source = ''; lyrics.note = ''; lyrics.sig = '';
      renderLyrics();
      return;
    }
    var changed = key !== lyrics.key;
    lyrics.track = tr; lyrics.key = key; lyrics.loading = true; lyrics.status = 'loading'; lyrics.found = false;
    lyrics.lines = []; lyrics.active = -1; lyrics.lastActive = -2; lyrics.synced = false; lyrics.source = ''; lyrics.cached = false;
    lyrics.instrumental = false; lyrics.reason = ''; lyrics.error = ''; lyrics.sig = '';
    if (changed) lyrics.note = '';
    renderLyrics();
    var qs = tr.kind === 'local'
      ? 'track=' + encodeURIComponent(tr.id)
      : 'title=' + encodeURIComponent(tr.title) + '&artist=' + encodeURIComponent(tr.artist) + '&duration=' + encodeURIComponent(String(Math.round(tr.duration || 0)));
    qs += '&online=' + (lyrics.online ? '1' : '0');
    if (force) qs += '&refresh=1';
    mediaFetch('/lyrics?' + qs, {}, 20000).then(function (j) {
      if (seq !== lyrics.reqSeq || !lyrics.open) return;
      if (lyricsTrackKeyOf(lyricsCurrentTrack()) !== key) return; // morceau changé entre-temps : le tick rechargera
      lyrics.loading = false;
      if (j && j.found) {
        var txt = (j.syncedLyrics && String(j.syncedLyrics).trim()) ? String(j.syncedLyrics) : String(j.plainLyrics || '');
        var lrc = parseLrc(txt);
        lyrics.found = true; lyrics.status = 'ready'; lyrics.synced = !!lrc.synced; lyrics.lines = lrc.lines;
        lyrics.instrumental = !!j.instrumental; lyrics.source = String(j.source || 'lrclib'); lyrics.cached = !!j.cached;
        lyrics.reason = ''; lyrics.error = ''; lyrics.sig = ''; lyrics.lastActive = -2;
      } else {
        lyrics.found = false; lyrics.status = 'empty'; lyrics.reason = (j && j.reason) || 'notfound';
        lyrics.error = (j && j.message) || ''; lyrics.lines = []; lyrics.active = -1; lyrics.lastActive = -2; lyrics.synced = false; lyrics.sig = '';
      }
      renderLyrics();
    }, function (e) {
      if (seq !== lyrics.reqSeq) return;
      lyrics.loading = false; lyrics.found = false; lyrics.status = 'empty'; lyrics.reason = 'error';
      lyrics.error = (e && e.message) ? e.message : 'serveur local injoignable.'; lyrics.sig = '';
      renderLyrics();
    });
  }

  function setLyricsActive(idx) {
    if (!els.lyricsLines) return;
    if (idx === lyrics.lastActive) return;
    var old = els.lyricsLines.querySelector('.sp-lyr-line.sp-on');
    if (old) old.classList.remove('sp-on');
    lyrics.lastActive = idx; lyrics.active = idx;
    if (idx < 0) return;
    var el = els.lyricsLines.querySelector('[data-sp-lyr-i="' + idx + '"]');
    if (!el) return;
    el.classList.add('sp-on');
    try {
      var body = els.lyricsBody;
      var target = el.offsetTop - body.clientHeight * 0.34 + el.offsetHeight / 2;
      if (target < 0) target = 0;
      var reduce = !!(state && state.reduceMotion) || document.documentElement.classList.contains('sp-reduce-motion');
      if (typeof body.scrollTo === 'function') body.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' });
      else body.scrollTop = target;
    } catch (e) { }
  }

  function renderLyrics() {
    if (!els.lyrics) return;
    var tr = lyrics.track;
    setText(els.lyricsTitle, tr ? (tr.title || 'Sans titre') : 'Aucun morceau');
    var sub = '';
    if (tr) sub = (tr.artist || (tr.kind === 'local' ? 'Ma musique' : 'Spotify')) + (tr.kind === 'local' ? ' · Ma musique' : ' · Spotify');
    setText(els.lyricsArtist, sub);
    setText(els.lyricsSrc, lyricsSourceLabel());
    var linesEl = els.lyricsLines, stateEl = els.lyricsState, body = els.lyricsBody;
    var stateMsg = '';
    if (lyrics.loading) stateMsg = 'Recherche des paroles…';
    else if (!tr) stateMsg = 'Aucun morceau en cours. Lance un titre dans Spotify ou dans « Ma musique » pour voir ses paroles.';
    else if (lyrics.status === 'empty') {
      if (lyrics.reason === 'offline_disabled') stateMsg = 'Recherche de paroles en ligne désactivée (onglet Outils → Paroles).' + (tr.kind === 'local' ? ' Tu peux importer un fichier .lrc ou .txt pour ce morceau.' : '');
      else if (lyrics.reason === 'offline') stateMsg = 'Paroles indisponibles : LRCLIB injoignable (pas de connexion ?).';
      else if (lyrics.reason === 'error') stateMsg = 'Paroles indisponibles : ' + (lyrics.error || 'serveur local injoignable.');
      else stateMsg = 'Paroles introuvables pour ce morceau.' + (tr.kind === 'local' ? ' Tu peux importer un fichier .lrc ou .txt (bouton en haut à droite).' : '');
    }
    var showLines = lyrics.status === 'ready' && lyrics.lines.length > 0 && !lyrics.instrumental;
    if (!showLines) {
      if (stateMsg) { stateEl.hidden = false; stateEl.textContent = stateMsg; }
      else if (lyrics.status === 'ready' && lyrics.instrumental) { stateEl.hidden = false; stateEl.textContent = 'Morceau instrumental (pas de paroles).'; }
      else { stateEl.hidden = true; stateEl.textContent = ''; }
      if (linesEl.firstChild) linesEl.innerHTML = '';
      lyrics.sig = '';
      lyrics.lastActive = -2; lyrics.active = -1;
    } else {
      stateEl.hidden = true; stateEl.textContent = '';
      var first = lyrics.lines[0], last = lyrics.lines[lyrics.lines.length - 1];
      var sig = lyrics.key + '|' + (lyrics.synced ? 's' : 'p') + '|' + lyrics.lines.length + '|' + (first ? first.t + ':' + first.text : '') + '|' + (last ? last.t + ':' + last.text : '');
      if (sig !== lyrics.sig) {
        var html = '';
        for (var i = 0; i < lyrics.lines.length; i++) {
          var ln = lyrics.lines[i];
          html += '<div class="sp-lyr-line' + (lyrics.synced ? ' sp-lyr-sync' : '') + (lyrics.synced && tr && tr.kind === 'local' ? ' sp-lyr-click' : '') + (ln.text ? '' : ' sp-lyr-gap') + '"' +
            (lyrics.synced ? ' data-sp-lyr-t="' + ln.t + '" data-sp-lyr-i="' + i + '"' : '') + '>' + esc(ln.text || '') + '</div>';
        }
        linesEl.innerHTML = html;
        lyrics.sig = sig;
        lyrics.lastActive = -2;
        body.scrollTop = 0;
      }
      if (lyrics.synced) setLyricsActive(lyricsLineAt(lyrics.lines, lyricsPosition()));
      else lyrics.active = -1;
    }
    if (els.lyricsNote) {
      if (lyrics.note) { els.lyricsNote.hidden = false; els.lyricsNote.textContent = lyrics.note; }
      else { els.lyricsNote.hidden = true; els.lyricsNote.textContent = ''; }
    }
    var foot = '';
    if (lyrics.status === 'ready' && showLines) {
      if (lyrics.synced) foot = (tr && tr.kind === 'local') ? 'Paroles synchronisées : clique une ligne pour y aller.' : 'Paroles synchronisées avec la lecture en cours.';
      else foot = 'Paroles non synchronisées.';
    }
    setText(els.lyricsFoot, foot);
    if (els.lyricsImport) {
      var canImport = !!(tr && tr.kind === 'local');
      els.lyricsImport.disabled = !canImport;
      els.lyricsImport.title = canImport ? 'Importer un fichier .lrc ou .txt pour ce morceau' : 'Disponible pour les morceaux du lecteur « Ma musique »';
    }
  }

  function lyricsTick() {
    if (!lyrics.open) return;
    var key = lyricsTrackKeyOf(lyricsCurrentTrack());
    if (key !== lyrics.key) { loadLyrics(false); return; }
    if (lyrics.status === 'ready' && lyrics.synced) setLyricsActive(lyricsLineAt(lyrics.lines, lyricsPosition()));
  }

  function openLyrics() {
    if (!els.lyrics) return;
    if (lyrics.open) { loadLyrics(false); return; }
    lyrics.open = true;
    els.lyrics.hidden = false;
    if (document.documentElement) document.documentElement.classList.add('sp-lyrics-open');
    if (lyrics.timer) clearInterval(lyrics.timer);
    lyrics.timer = setInterval(function () { if (!document.hidden) { try { lyricsTick(); } catch (e) { } } }, 500);
    syncLyricsUi();
    loadLyrics(false);
  }

  function closeLyrics() {
    if (!els.lyrics) return;
    lyrics.open = false;
    els.lyrics.hidden = true;
    if (document.documentElement) document.documentElement.classList.remove('sp-lyrics-open');
    if (lyrics.timer) { clearInterval(lyrics.timer); lyrics.timer = null; }
    syncLyricsUi();
  }

  function toggleLyrics() { if (lyrics.open) closeLyrics(); else openLyrics(); }

  function syncLyricsUi() {
    if (els.lyricsOnline) els.lyricsOnline.checked = !!lyrics.online;
    var pressed = lyrics.open ? 'true' : 'false';
    if (els.lyricsFab) els.lyricsFab.setAttribute('aria-pressed', pressed);
    if (els.mpLyrics) {
      els.mpLyrics.setAttribute('aria-pressed', pressed);
      if (lyrics.open) els.mpLyrics.classList.add('sp-on'); else els.mpLyrics.classList.remove('sp-on');
    }
    if (els.lyricsImport) els.lyricsImport.disabled = !(lyrics.track && lyrics.track.kind === 'local');
  }

  function pickLyricsFile() {
    var tr = lyrics.track || lyricsCurrentTrack();
    if (!(tr && tr.kind === 'local')) {
      lyrics.note = 'L\'import de paroles (fichier .lrc ou .txt) concerne les morceaux du lecteur « Ma musique ».';
      renderLyrics();
      return;
    }
    if (els.lyricsFile) { try { els.lyricsFile.value = ''; els.lyricsFile.click(); } catch (e) { } }
  }

  function importLyricsFile(file) {
    var tr = lyrics.track;
    if (!file || !(tr && tr.kind === 'local')) return;
    var id = tr.id;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      if (!text.trim()) { lyrics.note = 'Fichier de paroles vide.'; renderLyrics(); return; }
      if (text.length > 200000) { lyrics.note = 'Fichier de paroles trop long (200 Ko maximum).'; renderLyrics(); return; }
      lyrics.note = 'Enregistrement des paroles…'; renderLyrics();
      mediaFetch('/lyrics/' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text }) }, 15000).then(function () {
        lyrics.note = 'Paroles enregistrées pour ce morceau (fichier local).';
        if (lyrics.open) loadLyrics(true); else renderLyrics();
      }, function (e) {
        lyrics.note = 'Import des paroles impossible : ' + ((e && e.message) || 'erreur');
        renderLyrics();
      });
    };
    reader.onerror = function () { lyrics.note = 'Lecture du fichier impossible.'; renderLyrics(); };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------ */
  /* Bouton flottant + coquille                                          */
  /* ------------------------------------------------------------------ */
  function ensureShell() {
    if (!document.body) return;
    var fab = document.getElementById('sp-fab');
    if (!fab) {
      fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'sp-fab';
      fab.title = "Personnaliser l'apparence";
      fab.setAttribute('aria-label', "Personnaliser l'apparence");
      fab.innerHTML = '<span class="sp-fab-ico">' + ICONS.tune + '</span><span class="sp-fab-label">Personnaliser</span>';
      var fabEvents = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'keydown', 'keyup'];
      for (var i = 0; i < fabEvents.length; i++) fab.addEventListener(fabEvents[i], stop, false);
      fab.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (panelOpen) closePanel(); else openPanel();
      });
      document.body.appendChild(fab);
    }
    els.fab = fab;

    // Bouton « Paroles » (à gauche du bouton Personnaliser) + panneau latéral des paroles.
    var lfab = document.getElementById('sp-lyrics-fab');
    if (!lfab) {
      lfab = document.createElement('button');
      lfab.type = 'button';
      lfab.id = 'sp-lyrics-fab';
      lfab.title = 'Afficher les paroles';
      lfab.setAttribute('aria-label', 'Afficher les paroles');
      lfab.setAttribute('aria-pressed', 'false');
      lfab.innerHTML = '<span class="sp-lyrics-fab-ico" aria-hidden="true">' + UI.lyrics + '</span><span class="sp-lyrics-fab-label">Paroles</span>';
      var lfabEvents = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'keydown', 'keyup', 'wheel', 'contextmenu'];
      for (var lf = 0; lf < lfabEvents.length; lf++) lfab.addEventListener(lfabEvents[lf], stop, false);
      lfab.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggleLyrics();
      });
      document.body.appendChild(lfab);
    }
    els.lyricsFab = lfab;

    var lyrEl = document.getElementById('sp-lyrics');
    if (!lyrEl) {
      lyrEl = document.createElement('aside');
      lyrEl.id = 'sp-lyrics';
      lyrEl.className = 'sp-lyrics';
      lyrEl.hidden = true;
      lyrEl.setAttribute('role', 'region');
      lyrEl.setAttribute('aria-label', 'Paroles');
      lyrEl.innerHTML =
        '<div class="sp-lyr-head">' +
          '<div class="sp-lyr-head-txt">' +
            '<div class="sp-lyr-kicker"><span>Paroles</span><span class="sp-lyr-src" data-sp-lyr-src></span></div>' +
            '<div class="sp-lyr-title" data-sp-lyr-title>Aucun morceau</div>' +
            '<div class="sp-lyr-artist" data-sp-lyr-artist></div>' +
          '</div>' +
          '<div class="sp-lyr-actions">' +
            '<button type="button" class="sp-lyr-btn" data-sp-lyr-import title="Importer un fichier .lrc ou .txt" aria-label="Importer des paroles (.lrc ou .txt)">' + UI.down + '</button>' +
            '<button type="button" class="sp-lyr-btn" data-sp-lyr-refresh title="Rechercher à nouveau" aria-label="Rechercher à nouveau les paroles">' + UI.refresh + '</button>' +
            '<button type="button" class="sp-lyr-btn sp-lyr-close" data-sp-lyr-close title="Fermer les paroles" aria-label="Fermer les paroles">' + UI.x + '</button>' +
          '</div>' +
        '</div>' +
        '<input type="file" accept=".lrc,.txt,text/plain" data-sp-lyr-file hidden>' +
        '<div class="sp-lyr-body" data-sp-lyr-body>' +
          '<div class="sp-lyr-state" data-sp-lyr-state hidden></div>' +
          '<div class="sp-lyr-lines" data-sp-lyr-lines></div>' +
          '<div class="sp-lyr-note" data-sp-lyr-note hidden></div>' +
        '</div>' +
        '<div class="sp-lyr-foot" data-sp-lyr-foot></div>';
      document.body.appendChild(lyrEl);
      var stopLyr = ['mousedown', 'mouseup', 'pointerdown', 'dblclick', 'wheel', 'contextmenu'];
      for (var lk = 0; lk < stopLyr.length; lk++) lyrEl.addEventListener(stopLyr[lk], stop, false);
      lyrEl.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('[data-sp-lyr-close]')) { e.preventDefault(); e.stopPropagation(); closeLyrics(); return; }
        if (t.closest('[data-sp-lyr-refresh]')) { e.preventDefault(); e.stopPropagation(); lyrics.note = ''; loadLyrics(true); return; }
        if (t.closest('[data-sp-lyr-import]')) { e.preventDefault(); e.stopPropagation(); pickLyricsFile(); return; }
        var line = t.closest('.sp-lyr-line[data-sp-lyr-t]');
        if (line && localTrackActive() && mediaAudio) {
          var sec = parseFloat(line.getAttribute('data-sp-lyr-t'));
          if (isFinite(sec)) {
            try { mediaAudio.currentTime = Math.max(0, sec); mp.time = mediaAudio.currentTime; updatePlayerProgress(); } catch (er) { }
          }
        }
      });
      lyrEl.querySelector('[data-sp-lyr-file]').addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        try { e.target.value = ''; } catch (e2) { }
        if (f) importLyricsFile(f);
      });
    }
    els.lyrics = lyrEl;
    els.lyricsTitle = lyrEl.querySelector('[data-sp-lyr-title]');
    els.lyricsArtist = lyrEl.querySelector('[data-sp-lyr-artist]');
    els.lyricsSrc = lyrEl.querySelector('[data-sp-lyr-src]');
    els.lyricsBody = lyrEl.querySelector('[data-sp-lyr-body]');
    els.lyricsLines = lyrEl.querySelector('[data-sp-lyr-lines]');
    els.lyricsState = lyrEl.querySelector('[data-sp-lyr-state]');
    els.lyricsNote = lyrEl.querySelector('[data-sp-lyr-note]');
    els.lyricsFoot = lyrEl.querySelector('[data-sp-lyr-foot]');
    els.lyricsFile = lyrEl.querySelector('[data-sp-lyr-file]');
    els.lyricsImport = lyrEl.querySelector('[data-sp-lyr-import]');
    els.lyricsRefresh = lyrEl.querySelector('[data-sp-lyr-refresh]');
    if (lyrics.open && lyrEl.hidden) { lyrEl.hidden = false; }

    // Pastille de sommeil flottante (visible quand le minuteur tourne, hors panneau).
    var spill = document.getElementById('sp-sleep-pill');
    if (!spill) {
      spill = document.createElement('button');
      spill.type = 'button';
      spill.id = 'sp-sleep-pill';
      spill.hidden = true;
      spill.title = 'Minuteur de sommeil : ouvrir les outils';
      spill.innerHTML = '<span class="sp-sleep-pill-ico" aria-hidden="true">' + ICONS.clock + '</span><span data-sp-sleep-pill-label>Pause dans 0:00</span>';
      var pillEvents = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'keydown', 'keyup'];
      for (var pi = 0; pi < pillEvents.length; pi++) spill.addEventListener(pillEvents[pi], stop, false);
      spill.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setTab('tools', false);
        openPanel();
      });
      document.body.appendChild(spill);
    }
    els.sleepPill = spill;
    els.sleepPillLabel = spill.querySelector('[data-sp-sleep-pill-label]');

    // Mini-lecteur « Ma musique » (créé une seule fois, hors du panneau).
    var mpEl = document.getElementById('sp-mp');
    if (!mpEl) {
      mpEl = document.createElement('div');
      mpEl.id = 'sp-mp';
      mpEl.className = 'sp-mp';
      mpEl.hidden = true;
      mpEl.setAttribute('role', 'region');
      mpEl.setAttribute('aria-label', 'Lecteur Ma musique');
      mpEl.innerHTML =
        '<div class="sp-mp-left">' +
          '<div class="sp-mp-art" data-sp-mp-art aria-hidden="true"></div>' +
          '<div class="sp-mp-info">' +
            '<span class="sp-mp-title" data-sp-mp-title></span>' +
            '<span class="sp-mp-sub"><span class="sp-mp-artist" data-sp-mp-artist></span><span class="sp-mp-src">Ma musique</span></span>' +
          '</div>' +
        '</div>' +
        '<div class="sp-mp-center">' +
          '<div class="sp-mp-ctl">' +
            '<button type="button" class="sp-mp-btn sp-mp-opt" data-sp-mp="shuffle" title="Aléatoire" aria-label="Aléatoire" aria-pressed="false">' + UI.shuffle + '</button>' +
            '<button type="button" class="sp-mp-btn" data-sp-mp="prev" title="Précédent" aria-label="Précédent">' + UI.prev + '</button>' +
            '<button type="button" class="sp-mp-btn sp-mp-play" data-sp-mp="toggle" title="Lecture / pause" aria-label="Lire">' + UI.play + '</button>' +
            '<button type="button" class="sp-mp-btn" data-sp-mp="next" title="Suivant" aria-label="Suivant">' + UI.next + '</button>' +
            '<button type="button" class="sp-mp-btn sp-mp-opt" data-sp-mp="repeat" title="Répétition désactivée" aria-label="Répétition désactivée">' + UI.repeat + '</button>' +
          '</div>' +
          '<div class="sp-mp-seek"><span class="sp-mp-time" data-sp-mp-cur>0:00</span><div class="sp-mp-bar" data-sp-mp-bar role="slider" aria-label="Position dans le morceau"><i data-sp-mp-fill></i><b></b></div><span class="sp-mp-time" data-sp-mp-dur>0:00</span></div>' +
        '</div>' +
        '<div class="sp-mp-side">' +
          '<button type="button" class="sp-mp-btn sp-mp-lyr" data-sp-mp="lyrics" title="Paroles" aria-label="Paroles" aria-pressed="false">' + UI.lyrics + '</button>' +
          '<label class="sp-mp-vol"><span class="sp-mp-vol-ico" aria-hidden="true">' + UI.music + '</span><input type="range" data-sp-mp-vol min="0" max="100" step="1" value="80" aria-label="Volume du lecteur local"></label>' +
          '<button type="button" class="sp-mp-btn sp-mp-close" data-sp-mp="close" title="Arrêter le lecteur local" aria-label="Arrêter le lecteur local">' + UI.x + '</button>' +
        '</div>';
      document.body.appendChild(mpEl);
      window.addEventListener('resize', function () { try { syncMpDock(); } catch (eR) { } });
      var stopEv = ['mousedown', 'mouseup', 'pointerdown', 'dblclick', 'wheel', 'contextmenu'];
      for (var k = 0; k < stopEv.length; k++) mpEl.addEventListener(stopEv[k], stop, false);
      mpEl.addEventListener('click', function (e) {
        var t = e.target;
        if (t && t.closest && t.closest('[data-sp-mp-bar]')) { seekLocalFromEvent(e); return; }
        var b = t && t.closest ? t.closest('[data-sp-mp]') : null;
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        var act = b.getAttribute('data-sp-mp');
        if (act === 'toggle') togglePlayLocal();
        else if (act === 'prev') skipLocal(-1, true);
        else if (act === 'next') skipLocal(1, true);
        else if (act === 'shuffle') toggleShuffle();
        else if (act === 'repeat') cycleRepeat();
        else if (act === 'lyrics') toggleLyrics();
        else if (act === 'close') stopLocal();
      });
      var dragging = false;
      mpEl.addEventListener('pointerdown', function (e) {
        if (e.target && e.target.closest && e.target.closest('[data-sp-mp-bar]')) { dragging = true; seekLocalFromEvent(e); }
      });
      document.addEventListener('pointermove', function (e) { if (dragging) seekLocalFromEvent(e); });
      document.addEventListener('pointerup', function () { dragging = false; });
      mpEl.addEventListener('input', function (e) {
        var t = e.target;
        if (t && t.matches && t.matches('[data-sp-mp-vol]')) {
          var v = Math.max(0, Math.min(100, toInt(t.value, 80)));
          mp.volume = v / 100;
          if (mediaAudio) mediaAudio.volume = mp.volume;
          t.style.setProperty('--vol', v + '%');
          savePlayerPrefs();
        }
      });
      // Un clic sur Lecture/Pause de Spotify rend la main à Spotify : on met le lecteur local en pause.
      document.addEventListener('click', function (e) {
        var t = e.target;
        if (mediaAudio && !mediaAudio.paused && t && t.closest && t.closest('[data-testid="control-button-playpause"]')) {
          try { mediaAudio.pause(); } catch (er) { }
        }
      }, true);
    }
    els.mp = mpEl;
    els.mpArt = mpEl.querySelector('[data-sp-mp-art]');
    els.mpTitle = mpEl.querySelector('[data-sp-mp-title]');
    els.mpArtist = mpEl.querySelector('[data-sp-mp-artist]');
    els.mpCur = mpEl.querySelector('[data-sp-mp-cur]');
    els.mpDur = mpEl.querySelector('[data-sp-mp-dur]');
    els.mpBar = mpEl.querySelector('[data-sp-mp-bar]');
    els.mpFill = mpEl.querySelector('[data-sp-mp-fill]');
    els.mpToggle = mpEl.querySelector('[data-sp-mp="toggle"]');
    els.mpShuffle = mpEl.querySelector('[data-sp-mp="shuffle"]');
    els.mpRepeat = mpEl.querySelector('[data-sp-mp="repeat"]');
    els.mpVol = mpEl.querySelector('[data-sp-mp-vol]');
    els.mpLyrics = mpEl.querySelector('[data-sp-mp="lyrics"]');

    var root = document.getElementById('sp-panel-root');
    if (!root) {
      root = buildPanel();
      document.body.appendChild(root);
      els._shellBuilt = false;
    }
    els.panelRoot = root;
    els.panel = root.querySelector('#sp-panel');
    els.body = root.querySelector('[data-sp-body]');
    els.tabbar = root.querySelector('[data-sp-tabbar]');
    els.tabInk = root.querySelector('[data-sp-tab-ink]');
    els.pseudoInput = root.querySelector('[data-sp-pseudo]');
    els.memoryHint = root.querySelector('[data-sp-memory-hint]');
    els.wrappedLabel = root.querySelector('[data-sp-wrapped-label]');
    els.topLabel = root.querySelector('[data-sp-top-label]');
    els.wrappedHint = root.querySelector('[data-sp-wrapped-hint]');
    els.wrappedYear = root.querySelector('[data-sp-wrapped-year]');
    els.wallNote = root.querySelector('[data-sp-wall-note]');
    els.wallFile = root.querySelector('[data-sp-wall-file]');
    els.wallPick = root.querySelector('[data-sp-wall-pick]');
    els.wallPreview = root.querySelector('[data-sp-wall-preview]');
    els.wallCurrent = root.querySelector('[data-sp-wall-current]');
    els.wallCurrentSub = root.querySelector('[data-sp-wall-current-sub]');
    els.rotateState = root.querySelector('[data-sp-rotate-state]');
    els.rotateEvery = root.querySelector('[data-sp-rotate-every]');
    els.rotateToggle = root.querySelector('[data-sp-toggle="wallRotate"]');
    els.rotateHint = root.querySelector('[data-sp-rotate-hint]');
    els.opacity = root.querySelector('[data-sp-opacity]');
    els.opacityVal = root.querySelector('[data-sp-opacity-val]');
    els.wallDim = root.querySelector('[data-sp-walldim]');
    els.wallDimVal = root.querySelector('[data-sp-walldim-val]');
    els.wallBlur = root.querySelector('[data-sp-wallblur]');
    els.wallBlurVal = root.querySelector('[data-sp-wallblur-val]');
    els.glass = root.querySelector('[data-sp-glass]');
    els.glassVal = root.querySelector('[data-sp-glass-val]');
    els.customColor = root.querySelector('[data-sp-custom-color]');
    els.accentVal = root.querySelector('[data-sp-accent-val]');
    els.autoHint = root.querySelector('[data-sp-auto-hint]');
    els.subTogglesWrap = root.querySelector('[data-sp-subtoggles]');
    els.presetSelect = root.querySelector('[data-sp-preset-select]');
    els.presetName = root.querySelector('[data-sp-preset-name]');
    els.presetNote = root.querySelector('[data-sp-preset-note]');
    els.transferWrap = root.querySelector('[data-sp-transfer]');
    els.transferText = root.querySelector('[data-sp-transfer-text]');
    els.transferBtn = root.querySelector('[data-sp-preset-transfer]');
    els.backupNote = root.querySelector('[data-sp-backup-note]');
    els.backupFile = root.querySelector('[data-sp-backup-file]');
    els.sleepNote = root.querySelector('[data-sp-sleep-note]');
    els.sleepBadge = root.querySelector('[data-sp-sleep-badge]');
    els.headSleep = root.querySelector('[data-sp-head-sleep]');
    els.headZen = root.querySelector('[data-sp-head-zen]');
    els.stage = root.querySelector('[data-sp-stage]');
    els.stageBg = root.querySelector('[data-sp-stage-bg]');
    els.stageTitle = root.querySelector('[data-sp-stage-title]');
    els.stageSub = root.querySelector('[data-sp-stage-sub]');
    els.stageSwatch = root.querySelector('[data-sp-stage-swatch]');
    els.stageDot = root.querySelector('[data-sp-stage-dot]');
    // Ma musique
    els.mediaStatusbar = root.querySelector('[data-sp-media-statusbar]');
    els.mediaStatus = root.querySelector('[data-sp-media-status]');
    els.mediaDot = root.querySelector('[data-sp-media-dot]');
    els.mediaUrl = root.querySelector('[data-sp-media-url]');
    els.mediaMode = root.querySelector('[data-sp-media-mode]');
    els.mediaTarget = root.querySelector('[data-sp-media-target]');
    els.mediaTitle = root.querySelector('[data-sp-media-title]');
    els.mediaArtist = root.querySelector('[data-sp-media-artist]');
    els.mediaPlaylist = root.querySelector('[data-sp-media-playlist]');
    els.job = root.querySelector('[data-sp-job]');
    els.mediaHint = root.querySelector('[data-sp-media-hint]');
    els.mediaFileBtn = root.querySelector('[data-sp-media-files]');
    els.mediaFile = root.querySelector('[data-sp-media-file-input]');
    els.mediaFolderBtn = root.querySelector('[data-sp-media-folder]');
    els.mediaFolder = root.querySelector('[data-sp-media-folder-input]');
    els.mediaRefresh = root.querySelector('[data-sp-media-refresh]');
    els.search = root.querySelector('[data-sp-search]');
    els.ytdlpVersion = root.querySelector('[data-sp-ytdlp-version]');
    els.ytdlpUpdate = root.querySelector('[data-sp-ytdlp-update]');
    els.plImportBtn = root.querySelector('[data-sp-pl-import]');
    els.m3uFile = root.querySelector('[data-sp-m3u-file]');
    // v1.5 : auto-réparation, entretien, À propos, sauvegarde automatique
    els.repairBanner = root.querySelector('[data-sp-repair]');
    els.updateBanner = root.querySelector('[data-sp-update-banner]');
    els.updateBannerTitle = root.querySelector('[data-sp-update-banner-title]');
    els.updateBannerSub = root.querySelector('[data-sp-update-banner-sub]');
    els.discordKeep = root.querySelector('[data-sp-discord-keep]');
    els.discordCount = root.querySelector('[data-sp-discord-count]');
    els.lyricsOnline = root.querySelector('[data-sp-lyrics-online]');
    els.cacheSize = root.querySelector('[data-sp-cache-size]');
    els.clearCache = root.querySelector('[data-sp-clear-cache]');
    els.openFolder = root.querySelector('[data-sp-open-folder]');
    els.clearConfirm = root.querySelector('[data-sp-clear-confirm]');
    els.clearConfirmText = root.querySelector('[data-sp-clear-confirm-text]');
    els.clearOk = root.querySelector('[data-sp-clear-ok]');
    els.maintNote = root.querySelector('[data-sp-maint-note]');
    els.aboutLauncher = root.querySelector('[data-sp-about-launcher]');
    els.aboutUi = root.querySelector('[data-sp-about-ui]');
    els.aboutServer = root.querySelector('[data-sp-about-server]');
    els.aboutSpotify = root.querySelector('[data-sp-about-spotify]');
    els.aboutNews = root.querySelector('[data-sp-about-news]');
    els.aboutUpdate = root.querySelector('[data-sp-about-update]');
    els.aboutAvail = root.querySelector('[data-sp-about-avail]');
    els.aboutAvailText = root.querySelector('[data-sp-about-avail-text]');
    els.aboutDownload = root.querySelector('[data-sp-about-download]');
    els.aboutNewsList = root.querySelector('[data-sp-about-news-list]');
    els.aboutUpdateNote = root.querySelector('[data-sp-about-update-note]');
    els.autobakState = root.querySelector('[data-sp-autobak-state]');
    els.autobakEvery = root.querySelector('[data-sp-autobak-every]');
    els.autobakNow = root.querySelector('[data-sp-autobak-now]');
    els.autobakNote = root.querySelector('[data-sp-autobak-note]');
    els.plNewRow = root.querySelector('[data-sp-pl-new-row]');
    els.plNewName = root.querySelector('[data-sp-pl-new-name]');
    els.plList = root.querySelector('[data-sp-pl-list]');
    els.plDetail = root.querySelector('[data-sp-pl-detail]');
    els.libFilter = root.querySelector('[data-sp-lib-filter]');
    els.libSort = root.querySelector('[data-sp-lib-sort]');
    els.lib = root.querySelector('[data-sp-lib]');
    els.libCount = root.querySelector('[data-sp-lib-count]');

    // Glisser-déposer des fichiers audio/vidéo directement dans l'onglet « Ma musique ».
    var musicTab = root.querySelector('[data-sp-tabpanel="music"]');
    if (musicTab && !musicTab.__spDropHooked) {
      musicTab.__spDropHooked = true;
      var dragDepth = 0;
      musicTab.addEventListener('dragenter', function (e) {
        e.preventDefault(); e.stopPropagation();
        dragDepth++;
        musicTab.classList.add('sp-drag');
      });
      musicTab.addEventListener('dragover', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      });
      musicTab.addEventListener('dragleave', function (e) {
        e.preventDefault(); e.stopPropagation();
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) musicTab.classList.remove('sp-drag');
      });
      musicTab.addEventListener('drop', function (e) {
        e.preventDefault(); e.stopPropagation();
        dragDepth = 0;
        musicTab.classList.remove('sp-drag');
        collectDropEntries(e.dataTransfer).then(function (files) {
          if (files.length) importMediaFiles(files);
        });
      });
    }

    if (!els.trCoverInput) {
      var ci = document.createElement('input');
      ci.type = 'file'; ci.accept = 'image/*'; ci.hidden = true;
      ci.setAttribute('data-sp-tr-cover-input', '');
      els.panel.appendChild(ci);
      els.trCoverInput = ci;
    }

    if (!els._shellInit) {
      els._shellInit = true;
      loadTabPref();
      loadPlaylists();
      loadSortPref();
      loadPlayerPrefs();
      setupMediaSession();
      setTab(activeTab, false);
      syncPresetUi();
      ensureSleepTicker();
      // Le dernier morceau écouté (mp.pendingId) est restauré en pause dès que la bibliothèque est chargée.
      syncMediaUi();
    }
    if (mediaAudio) mediaAudio.volume = mp.volume;
  }

  /* Pose des classes sur les conteneurs React (barre de lecture, colonne de droite)
     pour éviter les sélecteurs CSS :has(), coûteux à recalculer. */
  function tagLayout() {
    var bar = document.querySelector('aside[data-testid="now-playing-bar"]');
    if (bar && bar.parentElement && !bar.parentElement.classList.contains('sp-bar-wrap')) {
      bar.parentElement.classList.add('sp-bar-wrap');
    }
    var rs = document.querySelector('aside.NowPlayingView');
    if (rs) {
      // Remonte jusqu'à la colonne de droite (enfant direct de la grille .Root > div)
      // pour rendre transparent le conteneur opaque qui l'enveloppe.
      var cur = rs, wrap = null;
      for (var i = 0; i < 8 && cur && cur.parentElement && cur.parentElement.parentElement; i++) {
        if (cur.parentElement.parentElement.classList && cur.parentElement.parentElement.classList.contains('Root')) { wrap = cur; break; }
        cur = cur.parentElement;
      }
      if (wrap && wrap !== rs) wrap.classList.add('sp-rs-wrap');
      else if (wrap === rs) rs.classList.add('sp-rs-wrap');
    }
    var grid = document.querySelector('.Root > div');
    if (grid && !grid.classList.contains('sp-grid')) grid.classList.add('sp-grid');
    var home = document.querySelector('#main-view section[data-testid="home-page"]');
    if (home && home.parentElement && !home.parentElement.classList.contains('sp-home-parent')) home.parentElement.classList.add('sp-home-parent');
  }

  /* ------------------------------------------------------------------ */
  /* Boucle de surveillance (légère)                                     */
  /* ------------------------------------------------------------------ */
  function onMutations() {
    scheduleEnsure(110);
    if (state.cleanHome) scheduleFilter();
  }

  function ensureObserver() {
    var target = document.getElementById('main-view') || document.body;
    if (!target || observedTarget === target) return;
    if (observer) { try { observer.disconnect(); } catch (e) { } }
    observer = new MutationObserver(onMutations);
    observer.observe(target, { childList: true, subtree: true });
    observedTarget = target;
  }

  /* Calque plein écran des fonds animés à étages (Voiles, Pluie d'étoiles, Rétro 3D, Orbes). */
  function ensureFxLayer() {
    if (!document.body || document.getElementById('sp-fx-layer')) return;
    var layer = document.createElement('div');
    layer.id = 'sp-fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    var root = document.getElementById('root');
    if (root && root.parentNode === document.body) document.body.insertBefore(layer, root);
    else document.body.appendChild(layer);
  }

  function ensureAll() {
    if (!document.body) return;
    ensureCss();
    ensureFxLayer();
    ensureShell();
    ensureObserver();
    syncLyricsUi();
    ensureNowPlaying();
    tagLayout();
    refreshAutoTheme();
    refreshArtistTheme();
  }

  function scheduleEnsure(delay) {
    if (ensureTimer) return;
    ensureTimer = setTimeout(function () {
      ensureTimer = null;
      ensureAll();
    }, typeof delay === 'number' ? delay : 90);
  }

  function applyAll() {
    applyTheme();
    updateTexts();
    syncPanel();
    if (state.cleanHome) {
      scheduleFilter();
      setTimeout(function () { if (state.cleanHome) runFilter(); }, 60);
    } else {
      unhideAll();
    }
    scheduleEnsure(30);
  }

  function hookHistory() {
    try {
      var methods = ['pushState', 'replaceState'];
      for (var i = 0; i < methods.length; i++) {
        (function (name) {
          var orig = window.history[name];
          if (typeof orig !== 'function' || orig.__spPortableHooked) return;
          var wrapped = function () {
            var r = orig.apply(this, arguments);
            try { scheduleEnsure(140); if (state.cleanHome) scheduleFilter(); } catch (e) { }
            return r;
          };
          wrapped.__spPortableHooked = true;
          window.history[name] = wrapped;
        })(methods[i]);
      }
    } catch (e) { }
  }

  /* API pure exposée pour les tests (Outils\Tests) */
  try {
    window.SP_PortableCore = {
      version: VERSION,
      normalizeHex: normalizeHex,
      clampOpacity: clampOpacity,
      clampWallDim: clampWallDim,
      clampWallBlur: clampWallBlur,
      clampGlass: clampGlass,
      clampWallEvery: clampWallEvery,
      fadeVolume: fadeVolume,
      fmtTotalDuration: fmtTotalDuration,
      fmtSize: fmtSize,
      normalizeSort: normalizeSort,
      sortTracks: sortTracks,
      libraryStats: libraryStats,
      mediaSorts: function () { return MEDIA_SORTS.slice(); },
      sanitizeBackup: sanitizeBackup,
      fmtTime: fmtTime,
      cleanTrackText: cleanTrackText,
      parseMusicInput: parseMusicInput,
      cleanPlaylistName: cleanPlaylistName,
      sanitizePlaylists: sanitizePlaylists,
      mediaModes: mediaModes,
      wallpapers: function () { return WALLPAPERS.slice(); },
      themeById: themeById,
      normalizeTheme: normalizeTheme,
      normalizeWallpaper: normalizeWallpaper,
      normalizeCleanParts: normalizeCleanParts,
      sanitizePresetSettings: sanitizePresetSettings,
      inkFor: inkFor,
      rgba: rgba,
      hexToRgb: hexToRgb,
      wrappedInfo: wrappedInfo,
      autoThemeId: autoThemeId,
      artistThemeFor: artistThemeFor,
      normalizeArtistName: normalizeArtistName,
      fmtRemaining: fmtRemaining,
      classifyLabel: classifyLabel,
      classifyHref: classifyHref,
      isAdBarAttr: isAdBarAttr,
      fmtAdHits: fmtAdHits,
      cleanPresetName: cleanPresetName,
      /* v1.5 */
      normalizeSearchResults: normalizeSearchResults,
      buildM3U: buildM3U,
      parseM3U: parseM3U,
      matchM3U: matchM3U,
      normalizeAutoBackup: normalizeAutoBackup,
      autoBackupDue: autoBackupDue,
      autoBackupFilename: autoBackupFilename,
      rotateBackupNames: rotateBackupNames,
      compareVersions: compareVersions,
      normalizeRelease: normalizeRelease,
      spotifyVersionLabel: spotifyVersionLabel,
      cleanPartsList: function () { return CLEAN_PARTS.slice(); },
      autoBackupDays: function () { return AUTO_BACKUP_DAYS.slice(); },
      news: function () { return NEWS.map(function (n) { return n.slice(); }); },
      /* v1.5 (finitions) : anti-pause Discord */
      spotifyPlayState: spotifyPlayState,
      parseClock: parseClock,
      /* v1.5 : paroles */
      cleanLyricsText: cleanLyricsText,
      parseLrc: parseLrc,
      lyricsLineAt: lyricsLineAt,
      lyricsTrackKey: lyricsTrackKey
    };
  } catch (e) { }

  /* ------------------------------------------------------------------ */
  /* Démarrage                                                           */
  /* ------------------------------------------------------------------ */
  // 1) Applique le thème immédiatement (avant le premier rendu) pour éviter tout clignotement.
  applyTheme();

  function init() {
    ensureCss();
    ensureFxLayer();
    loadLyricsOnline();
    hookHistory();
    ensureShell();
    ensureObserver();
    ensureAll();
    syncPanel();
    if (state.cleanHome) scheduleFilter();
    startAdGuard();
    startDiscordKeep();

    // Filet de sécurité : vérifie l'état de l'interface régulièrement (coût négligeable).
    setInterval(function () {
      if (!document.hidden) { ensureAll(); if (els.mp && !els.mp.hidden) syncMpDock(); }
    }, 2000);

    // v1.5 : prise de contact avec le serveur local au démarrage (file d'attente en cours, sauvegarde auto due).
    setTimeout(function () {
      try { if (launcherCfg.mediaPort && !mediaUi.online && !mediaUi.checking) refreshMedia(false); } catch (e) { }
    }, 2200);
    // v1.5 : vérification silencieuse des mises à jour GitHub (bannière « Mettre à jour »), puis toutes les 10 min (re-vérifie toutes les 6 h).
    setTimeout(function () { try { maybeAutoUpdateCheck(); } catch (e) { } }, 5200);
    setInterval(function () { if (!document.hidden) { try { maybeAutoUpdateCheck(); } catch (e) { } } }, 600000);

    function syncPageHidden() {
      if (document.documentElement) document.documentElement.classList.toggle('sp-page-hidden', !!document.hidden);
    }
    syncPageHidden();
    document.addEventListener('visibilitychange', function () {
      syncPageHidden();
      if (!document.hidden) ensureAll();
    });

    // API de debug / tests
    try {
      window.SP_Portable = {
        version: VERSION,
        get state() { return state; },
        get tab() { return activeTab; },
        open: openPanel,
        close: closePanel,
        setTab: setTab,
        applyAll: applyAll,
        runFilter: runFilter,
        updateStage: updateStage,
        wrapped: wrappedInfo,
        openWrapped: openWrapped,
        openTopSongs: openTopSongs,
        setTheme: setTheme,
        setWallpaper: setWallpaper,
        nextWallpaper: nextWallpaper,
        syncWallRotation: syncWallRotation,
        toggleZen: toggleZen,
        getArtistTheme: activeArtistTheme,
        setSleepTimer: setSleepTimer,
        getSleep: function () { return sleep; },
        getBackup: buildBackup,
        sanitizeBackup: sanitizeBackup,
        applyBackup: applyBackup,
        downloadBackup: downloadBackup,
        getPresets: loadPresets,
        savePresets: savePresets,
        applyPresetSettings: applyPresetSettings,
        /* Anti-pub */
        getAdGuard: adGuardInfo,
        adGuardTick: adGuardTick,
        /* Ma musique */
        get media() { return mediaUi; },
        get player() { return mp; },
        refreshMedia: refreshMedia,
        loadLibrary: loadLibrary,
        renderMusicTab: renderMusicTab,
        visibleLibrary: visibleLibrary,
        getPlaylists: function () { return mediaUi.playlists; },
        savePlaylists: function (p) { mediaUi.playlists = sanitizePlaylists(p); mediaUi.targetsSig = ''; savePlaylists(); renderMusicTab(); },
        playTrack: function (id) { playTrack(id, queueForTrack(id)); },
        toggleLocal: togglePlayLocal,
        stopLocal: stopLocal,
        skipLocal: skipLocal,
        getAudio: function () { return mediaAudio; },
        /* v1.5 : recherche, file d'attente, M3U, sauvegarde auto, entretien, mises à jour */
        searchYoutube: searchYoutube,
        pickSearchResult: pickSearchResult,
        enqueueDownload: enqueueDownload,
        getJobs: function () { return mediaUi.queue.slice(); },
        pollQueue: pollQueue,
        cancelJob: cancelMediaJob,
        exportPlaylistM3U: exportPlaylistM3U,
        importM3UFile: importM3UFile,
        playlistM3U: function (id) { var p = playlistById(id); return p ? buildM3U(p, mediaUi.tracks) : ''; },
        getAutoBackup: function () { return autoBak; },
        saveAutoBackupNow: manualBackupNow,
        checkAutoBackup: checkAutoBackup,
        checkUpdates: checkPortableUpdate,
        getRelease: function () { return toolUi.release; },
        refreshCacheSize: refreshCacheSize,
        askClearCache: askClearCache,
        clearCacheNow: confirmClearCache,
        openFolder: openFolder,
        updateYtdlp: updateYtdlp,
        getToolUi: function () { return toolUi; },
        isRepairDismissed: function () { return repairDismissed; },
        /* Anti-pause Discord */
        getDiscordKeep: function () {
          return { enabled: discordKeep.enabled, playing: discordKeep.playing, rescues: discordKeep.rescues, lastRescueAt: discordKeep.lastRescueAt, voiceCache: discordKeep.voiceCache, pending: !!discordKeep.pending };
        },
        setDiscordKeep: function (v) { discordKeep.enabled = !!v; saveDiscordKeep(); syncDiscordKeepUi(); },
        setDiscordVoiceForTest: function (v) { discordKeep.voiceOverride = (v === null || v === undefined) ? null : !!v; },
        setDiscordNearEndForTest: function (v) { discordKeep.nearEndOverride = (v === null || v === undefined) ? null : !!v; },
        tickDiscordKeep: function () { try { discordKeepTick(); } catch (e) { } },
        syncMpDock: function () { try { syncMpDock(); } catch (e) { } },
        /* Paroles */
        openLyrics: openLyrics,
        closeLyrics: closeLyrics,
        toggleLyrics: toggleLyrics,
        reloadLyrics: function () { loadLyrics(true); },
        tickLyrics: function () { try { lyricsTick(); } catch (e) { } },
        setLyricsOnline: setLyricsOnline,
        getLyrics: function () {
          return {
            open: lyrics.open, status: lyrics.status, loading: lyrics.loading, found: lyrics.found, reason: lyrics.reason,
            source: lyrics.source, cached: lyrics.cached, synced: lyrics.synced, instrumental: lyrics.instrumental,
            active: lyrics.active, lines: lyrics.lines.slice(), track: lyrics.track, online: lyrics.online,
            note: lyrics.note, error: lyrics.error, key: lyrics.key, position: lyricsPosition()
          };
        }
      };
    } catch (e) { }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
