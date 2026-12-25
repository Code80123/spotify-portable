/* Tests unitaires des fonctions pures de portable.js (aucune dépendance).
   Lancement : node Outils\Tests\test-core.js   (ou double-clic sur Lancer les tests.cmd) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const srcPath = path.join(__dirname, '..', '..', 'Personnalisation', 'portable.js');
const code = fs.readFileSync(srcPath, 'utf8');

/* Faux DOM minimal : portable.js s'évalue sans lancer init() (readyState = 'loading'). */
function makeEl() {
  return {
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, removeAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, appendChild() {}
  };
}
const store = {};
const documentStub = {
  readyState: 'loading',
  hidden: false,
  documentElement: makeEl(),
  head: null,
  body: null,
  addEventListener() {},
  createElement() { return makeEl(); },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  getElementById() { return null; }
};
const windowStub = {
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  },
  matchMedia() { return { matches: false }; }
};
windowStub.window = windowStub;
const sandbox = {
  window: windowStub,
  document: documentStub,
  navigator: {},
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  Date, Math, JSON, Array, Object, String, Number, RegExp, parseInt, isNaN
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'portable.js' });
const core = windowStub.SP_PortableCore;
if (!core) { console.error('ECHEC : SP_PortableCore non exposé'); process.exit(1); }

let passed = 0, failed = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passed++; }
  else { failed++; console.error('ECHEC  ' + label + '\n       attendu : ' + e + '\n       obtenu  : ' + a); }
}

/* normalizeHex */
eq(core.normalizeHex('#1ED760'), '#1ed760', 'normalizeHex majuscules');
eq(core.normalizeHex('abc'), '#aabbcc', 'normalizeHex court sans #');
eq(core.normalizeHex('zzz'), null, 'normalizeHex invalide');
eq(core.normalizeHex(123), null, 'normalizeHex non-chaîne');
eq(core.normalizeHex('  #FF6BB5 '), '#ff6bb5', 'normalizeHex espaces');

/* clampOpacity */
eq(core.clampOpacity(10), 25, 'clampOpacity min');
eq(core.clampOpacity(101), 100, 'clampOpacity max');
eq(core.clampOpacity('abc'), 50, 'clampOpacity défaut');
eq(core.clampOpacity('74'), 74, 'clampOpacity chaîne');

/* normalizeTheme */
eq(core.normalizeTheme('minuit'), 'nuit', 'normalizeTheme legacy minuit');
eq(core.normalizeTheme('inconnu'), 'soir', 'normalizeTheme inconnu');
eq(core.normalizeTheme('OCEAN'), 'ocean', 'normalizeTheme casse');

/* normalizeWallpaper (photos + fonds animés) */
eq(core.normalizeWallpaper('aura'), 'aura', 'normalizeWallpaper aura');
eq(core.normalizeWallpaper('vagues'), 'vagues', 'normalizeWallpaper vagues');
eq(core.normalizeWallpaper('none'), 'none', 'normalizeWallpaper none');
eq(core.normalizeWallpaper('custom'), 'custom', 'normalizeWallpaper custom');
eq(core.normalizeWallpaper('xxx'), 'montagne', 'normalizeWallpaper inconnu');

/* wrappedInfo : année en cours à partir de novembre, année précédente de janvier à octobre */
eq(core.wrappedInfo(new Date(2026, 9, 15, 12)).year, 2025, 'wrapped 15 oct 2026 -> 2025');
eq(core.wrappedInfo(new Date(2026, 9, 15, 12)).inSeason, false, 'wrapped octobre hors saison');
eq(core.wrappedInfo(new Date(2026, 10, 1, 12)).year, 2026, 'wrapped 1 nov 2026 -> 2026');
eq(core.wrappedInfo(new Date(2026, 10, 1, 12)).inSeason, true, 'wrapped novembre en saison');
eq(core.wrappedInfo(new Date(2027, 0, 10, 12)).year, 2026, 'wrapped janvier 2027 -> 2026');
eq(core.wrappedInfo(new Date(2027, 0, 10, 12)).inSeason, true, 'wrapped janvier en saison');
eq(core.wrappedInfo(new Date(2027, 9, 31, 12)).year, 2026, 'wrapped 31 oct 2027 -> 2026');
eq(core.wrappedInfo(new Date(2027, 10, 2, 12)).year, 2027, 'wrapped 2 nov 2027 -> 2027');

/* autoThemeId : Océan de 7 h à 19 h, Nuit sinon */
eq(core.autoThemeId(new Date(2026, 11, 20, 6, 59)), 'nuit', 'auto 6h59 -> nuit');
eq(core.autoThemeId(new Date(2026, 11, 20, 7, 0)), 'ocean', 'auto 7h00 -> ocean');
eq(core.autoThemeId(new Date(2026, 11, 20, 18, 59)), 'ocean', 'auto 18h59 -> ocean');
eq(core.autoThemeId(new Date(2026, 11, 20, 19, 0)), 'nuit', 'auto 19h00 -> nuit');

/* artistThemeFor : thème automatique des profils d'artiste */
const wa = core.artistThemeFor('Werenoi');
eq(wa.id, 'werenoi', 'artiste Werenoi -> thème dédié');
eq(wa.accent, '#ffc72c', 'Werenoi : accent jaune/or');
eq(wa.emblem, 'trident', 'Werenoi : emblème trident');
eq(wa.rgb.r, 255, 'Werenoi : composante rgb');
eq(wa.rgb.g, 199, 'Werenoi : composante rgb');
eq(core.artistThemeFor('  wErEnOi  ').id, 'werenoi', 'Werenoi : insensible casse/espaces');
eq(core.artistThemeFor("Werenoi & invités").id, 'werenoi', 'Werenoi : nom suivi');
const otherArtist = core.artistThemeFor('BORO700');
eq(otherArtist.emblem, '', 'autre artiste : pas de trident');
eq(/^#[0-9a-f]{6}$/.test(otherArtist.accent), true, 'autre artiste : accent hexadécimal');
eq(core.artistThemeFor('BORO700').accent, otherArtist.accent, 'autre artiste : palette déterministe');
eq(core.artistThemeFor(''), null, 'artiste vide -> null');
eq(core.artistThemeFor(null), null, 'artiste null -> null');
eq(core.normalizeArtistName('  Éléonore  DÜ  '), 'eleonore du', 'normalizeArtistName : accents/espaces');
eq(core.sanitizePresetSettings({}).artistTheme, true, 'preset artistTheme par défaut');
eq(core.sanitizePresetSettings({ artistTheme: false }).artistTheme, false, 'preset artistTheme désactivé');

/* normalizeCleanParts (v1.5 : 7 catégories + migration douce depuis { ads }) */
eq(core.normalizeCleanParts(undefined), { ads: true, clips: true, concerts: true, merch: true, podcasts: true, onboarding: true, legal: true }, 'cleanParts défaut');
eq(core.normalizeCleanParts({ ads: false }), { ads: false, clips: false, concerts: false, merch: false, podcasts: true, onboarding: true, legal: true }, 'cleanParts migration v1.4 (ads -> clips/concerts/merch)');
eq(core.normalizeCleanParts({ ads: true, clips: false, concerts: true, merch: false, podcasts: false, onboarding: true, legal: false }),
  { ads: true, clips: false, concerts: true, merch: false, podcasts: false, onboarding: true, legal: false }, 'cleanParts 7 catégories explicites');
eq(core.normalizeCleanParts({ clips: false, merch: false }),
  { ads: true, clips: false, concerts: true, merch: false, podcasts: true, onboarding: true, legal: true }, 'cleanParts partiel v1.5');
eq(core.normalizeCleanParts({ ads: 'non' }, { ads: false, clips: true, concerts: false, merch: false, podcasts: false, onboarding: true, legal: true }),
  { ads: false, clips: true, concerts: false, merch: false, podcasts: false, onboarding: true, legal: true }, 'cleanParts fallback');
eq(core.cleanPartsList(), ['ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'], 'cleanParts : ordre des 7 catégories');

/* classifyLabel */
eq(core.classifyLabel('Podcasts pour toi'), 'podcasts', 'classify podcasts');
eq(core.classifyLabel('Livres audio'), 'podcasts', 'classify livres audio');
eq(core.classifyLabel('Concerts près de chez vous'), 'concerts', 'classify concerts');
eq(core.classifyLabel('Festivals et billetterie'), 'concerts', 'classify festivals');
eq(core.classifyLabel('Clips vidéo'), 'clips', 'classify clips');
eq(core.classifyLabel('Merch des artistes'), 'merch', 'classify merch');
eq(core.classifyLabel('Offre Premium'), 'ads', 'classify offre Premium');
eq(core.classifyLabel('Pour commencer'), 'onboarding', 'classify onboarding');
eq(core.classifyLabel('Wrapped 2026'), null, 'classify wrapped protégé');
eq(core.classifyLabel('Top titres 2026'), null, 'classify top titres protégé');
eq(core.classifyLabel(''), null, 'classify vide');

/* classifyHref (v1.5 : catégories séparées) */
eq(core.classifyHref('/section/concerts'), 'concerts', 'classifyHref concerts');
eq(core.classifyHref('/genre/merch'), 'merch', 'classifyHref merch');
eq(core.classifyHref('/section/clips'), 'clips', 'classifyHref clips');
eq(core.classifyHref('/premium'), 'ads', 'classifyHref premium');
eq(core.classifyHref('/show/abc?si=1'), 'podcasts', 'classifyHref podcast');
eq(core.classifyHref('/album/abc'), null, 'classifyHref album ignoré');
eq(core.classifyHref(''), null, 'classifyHref vide');
eq(core.classifyHref('/concert/123#top'), 'concerts', 'classifyHref concert au singulier');

/* sanitizePresetSettings */
const ps = core.sanitizePresetSettings({ wallpaper: 'aura', panelOpacity: 5, accent: '4EA8FF', cleanParts: { podcasts: false } });
eq(ps.accent, '#4ea8ff', 'preset accent normalisé');
eq(ps.wallpaper, 'aura', 'preset wallpaper animé conservé');
eq(ps.panelOpacity, 25, 'preset opacité bornée');
eq(ps.cleanParts, { ads: true, clips: true, concerts: true, merch: true, podcasts: false, onboarding: true, legal: true }, 'preset cleanParts fusionnés');
eq(ps.background, 'soir', 'preset thème par défaut');
eq(core.sanitizePresetSettings(null).reduceMotion, true, 'preset null -> défauts');

/* fmtRemaining */
eq(core.fmtRemaining(65000), '1:05', 'fmt 1:05');
eq(core.fmtRemaining(59000), '0:59', 'fmt 0:59');
eq(core.fmtRemaining(0), '0:00', 'fmt 0:00');
eq(core.fmtRemaining(-5000), '0:00', 'fmt négatif');
eq(core.fmtRemaining(3600000), '60:00', 'fmt 60:00');

/* inkFor */
eq(core.inkFor(core.hexToRgb('#1ed760')), '#08120b', 'inkFor vert');
eq(core.inkFor(core.hexToRgb('#0b0f19')), '#ffffff', 'inkFor sombre');

/* cleanPresetName */
eq(core.cleanPresetName('  Mon   préréglage  '), 'Mon préréglage', 'cleanPresetName espaces');
eq(core.cleanPresetName('x'.repeat(50)).length, 28, 'cleanPresetName 28 max');
eq(core.cleanPresetName(42), '', 'cleanPresetName non-chaîne');

/* ===================== Nouveautés v1.2 ===================== */

/* Bornes des effets visuels */
eq(core.clampWallDim(-5), 0, 'clampWallDim min');
eq(core.clampWallDim(85), 70, 'clampWallDim max');
eq(core.clampWallDim('abc'), 12, 'clampWallDim défaut');
eq(core.clampWallDim('40'), 40, 'clampWallDim chaîne');
eq(core.clampWallBlur(-1), 0, 'clampWallBlur min');
eq(core.clampWallBlur(99), 24, 'clampWallBlur max');
eq(core.clampWallBlur(undefined), 0, 'clampWallBlur défaut');
eq(core.clampGlass(30), 24, 'clampGlass max');
eq(core.clampGlass('12'), 12, 'clampGlass chaîne');
eq(core.clampGlass(undefined), 0, 'clampGlass défaut');

/* Fonds v1.2 : 24 entrées (18 photos + 6 fonds animés) */
const walls = core.wallpapers();
eq(walls.length, 24, 'wallpapers : 24 entrées');
eq(walls.filter(w => !w.anim).map(w => w.id), ['montagne', 'nuit', 'brume', 'pluie', 'aurore', 'ocean', 'dunes', 'mono', 'foret', 'lac', 'sommet', 'nebuleuse', 'neon', 'kyoto', 'sakura', 'boreale', 'houle', 'encre'], 'wallpapers : 18 photos dans l\'ordre');
eq(walls.filter(w => w.anim).map(w => w.id), ['aura', 'vagues', 'voiles', 'etoiles', 'grille', 'orbes'], 'wallpapers : 6 fonds animés');
eq(core.normalizeWallpaper('KYOTO'), 'kyoto', 'normalizeWallpaper kyoto');
eq(core.normalizeWallpaper('nebuleuse'), 'nebuleuse', 'normalizeWallpaper nebuleuse');
eq(core.normalizeWallpaper('etoiles'), 'etoiles', 'normalizeWallpaper etoiles');
eq(core.normalizeWallpaper('grille'), 'grille', 'normalizeWallpaper grille');
eq(core.normalizeWallpaper('orbes'), 'orbes', 'normalizeWallpaper orbes');
eq(core.normalizeWallpaper('  encre '), 'encre', 'normalizeWallpaper encre');
eq(core.normalizeWallpaper(''), 'montagne', 'normalizeWallpaper vide');

/* Préréglages : nouveaux effets */
const fxPreset = core.sanitizePresetSettings({ wallpaper: 'nebuleuse', wallDim: 33, wallBlur: 8, glass: 14, glow: false, tilt3d: false });
eq(fxPreset.wallDim, 33, 'preset wallDim conservé');
eq(fxPreset.wallBlur, 8, 'preset wallBlur conservé');
eq(fxPreset.glass, 14, 'preset glass conservé');
eq(fxPreset.glow, false, 'preset glow=false conservé');
eq(fxPreset.tilt3d, false, 'preset tilt3d=false conservé');
eq(fxPreset.wallpaper, 'nebuleuse', 'preset wallpaper nébuleuse');
const fxClamp = core.sanitizePresetSettings({ wallDim: 500, wallBlur: -10, glass: 999 });
eq(fxClamp.wallDim, 70, 'preset wallDim borné à 70');
eq(fxClamp.wallBlur, 0, 'preset wallBlur borné à 0');
eq(fxClamp.glass, 24, 'preset glass borné à 24');
const fxDef = core.sanitizePresetSettings({});
eq([fxDef.wallDim, fxDef.wallBlur, fxDef.glass, fxDef.glow, fxDef.tilt3d], [12, 0, 0, true, true], 'preset : effets par défaut');
eq(core.sanitizePresetSettings({ glow: 0, tilt3d: 'non' }).glow, true, 'preset glow non booléen -> true');
eq(core.sanitizePresetSettings({ glow: 0, tilt3d: 'non' }).tilt3d, true, 'preset tilt3d non booléen -> true');

/* Ma musique : formats & durées */
eq(core.fmtTime(0), '0:00', 'fmtTime 0');
eq(core.fmtTime(65), '1:05', 'fmtTime 65');
eq(core.fmtTime(600), '10:00', 'fmtTime 600');
eq(core.fmtTime(3661), '1:01:01', 'fmtTime 3661');
eq(core.fmtTime(-4), '0:00', 'fmtTime négatif');
eq(core.fmtTime('abc'), '0:00', 'fmtTime non numérique');
eq(core.mediaModes(false), ['m4a', 'mp4-360', 'mp4-480', 'mp4-720'], 'mediaModes sans ffmpeg');
eq(core.mediaModes(true), ['m4a', 'mp3-192', 'mp3-320', 'mp4-360', 'mp4-480', 'mp4-720', 'mp4-1080'], 'mediaModes avec ffmpeg');

/* Ma musique : nettoyage des textes */
eq(core.cleanTrackText('  Mon   titre\navec\tcontrôle\u0007  ', 120), 'Mon titre avec contrôle', 'cleanTrackText espaces + contrôle');
eq(core.cleanTrackText('x'.repeat(200), 120).length, 120, 'cleanTrackText 120 max');
eq(core.cleanTrackText('x'.repeat(200), 80).length, 80, 'cleanTrackText 80 max');
eq(core.cleanTrackText(123, 80), '', 'cleanTrackText non-chaîne');
eq(core.cleanTrackText(null, 80), '', 'cleanTrackText null');
eq(core.cleanPlaylistName('  Ma   playlist\u0001  '), 'Ma playlist', 'cleanPlaylistName espaces + contrôle');
eq(core.cleanPlaylistName('z'.repeat(80)).length, 40, 'cleanPlaylistName 40 max');
eq(core.cleanPlaylistName(42), '', 'cleanPlaylistName non-chaîne');

/* Ma musique : analyse de la saisie */
eq(core.parseMusicInput(''), null, 'parseMusicInput vide');
eq(core.parseMusicInput('   '), null, 'parseMusicInput espaces');
eq(core.parseMusicInput(null), null, 'parseMusicInput null');
eq(core.parseMusicInput('https://www.youtube.com/watch?v=abc'), { type: 'url', source: 'url', value: 'https://www.youtube.com/watch?v=abc' }, 'parseMusicInput URL https');
eq(core.parseMusicInput('http://example.com/video'), { type: 'url', source: 'url', value: 'http://example.com/video' }, 'parseMusicInput URL http');
eq(core.parseMusicInput('www.youtube.com/watch?v=abc'), { type: 'url', source: 'url', value: 'https://www.youtube.com/watch?v=abc' }, 'parseMusicInput www.youtube');
eq(core.parseMusicInput('youtu.be/abc'), { type: 'url', source: 'url', value: 'https://youtu.be/abc' }, 'parseMusicInput youtu.be');
eq(core.parseMusicInput('music.youtube.com/watch?v=abc'), { type: 'url', source: 'url', value: 'https://music.youtube.com/watch?v=abc' }, 'parseMusicInput music.youtube');
eq(core.parseMusicInput('  Me at the zoo  '), { type: 'search', source: 'search', value: 'Me at the zoo' }, 'parseMusicInput recherche');
eq(core.parseMusicInput('x'.repeat(300)).value.length, 160, 'parseMusicInput recherche 160 max');
eq(core.parseMusicInput('Daft Punk - Veridis Quo').type, 'search', 'parseMusicInput titre avec tirets');
eq(core.parseMusicInput('ftp://exemple.com/fichier').type, 'search', 'parseMusicInput ftp -> recherche');

/* Ma musique : playlists */
eq(core.sanitizePlaylists(null), { version: 1, playlists: [] }, 'sanitizePlaylists null');
eq(core.sanitizePlaylists({ playlists: 'non' }), { version: 1, playlists: [] }, 'sanitizePlaylists invalide');
const pls = core.sanitizePlaylists({ playlists: [
  { id: 'pl1', name: '  Soirée  ', trackIds: ['t1', 't2', 't1', 'mauvais id!', ''] },
  { id: 'pl1', name: '', trackIds: [] },
  null,
  { id: 'pl2', name: 'x'.repeat(60), trackIds: 'non' }
] });
eq(pls.version, 1, 'sanitizePlaylists version 1');
eq(pls.playlists.length, 3, 'sanitizePlaylists : 3 playlists valides');
eq(pls.playlists[0], { id: 'pl1', name: 'Soirée', trackIds: ['t1', 't2', 'mauvaisid'] }, 'sanitizePlaylists : titres nettoyés + dédupliqués');
eq(pls.playlists[1].name, 'Playlist 2', 'sanitizePlaylists : nom par défaut');
eq(pls.playlists[1].id !== 'pl1', true, 'sanitizePlaylists : identifiant dupliqué remplacé');
eq(pls.playlists[2].name.length, 40, 'sanitizePlaylists : nom 40 max');
eq(pls.playlists[2].trackIds, [], 'sanitizePlaylists : trackIds non tableau -> vide');
const many = core.sanitizePlaylists({ playlists: Array.from({ length: 80 }, (_, i) => ({ id: 'p' + i, name: 'P' + i, trackIds: [] })) });
eq(many.playlists.length, 60, 'sanitizePlaylists : 60 playlists maximum');
const manyTracks = core.sanitizePlaylists({ playlists: [{ id: 'p1', name: 'P', trackIds: Array.from({ length: 600 }, (_, i) => 't' + i) }] });
eq(manyTracks.playlists[0].trackIds.length, 500, 'sanitizePlaylists : 500 titres maximum par playlist');

/* v1.3 : diaporama */
eq(core.clampWallEvery(0), 1, 'clampWallEvery min');
eq(core.clampWallEvery(5), 5, 'clampWallEvery 5');
eq(core.clampWallEvery('30'), 30, 'clampWallEvery chaine');
eq(core.clampWallEvery(999), 120, 'clampWallEvery max');
eq(core.clampWallEvery('abc'), 5, 'clampWallEvery defaut');

/* v1.3 : fondu du minuteur */
eq(core.fadeVolume(1, 20000, 20000), 1, 'fadeVolume debut');
eq(core.fadeVolume(1, 10000, 20000), 0.5, 'fadeVolume milieu');
eq(core.fadeVolume(0.8, 5000, 20000), 0.2, 'fadeVolume 5 s');
eq(core.fadeVolume(0.8, 0, 20000), 0, 'fadeVolume fin');
eq(core.fadeVolume(0.8, -5, 20000), 0, 'fadeVolume negatif');
eq(core.fadeVolume(2, 20000, 20000), 1, 'fadeVolume volume borne');

/* v1.3 : durees et tailles */
eq(core.fmtTotalDuration(0), '0 s', 'fmtTotalDuration 0');
eq(core.fmtTotalDuration(59), '59 s', 'fmtTotalDuration 59 s');
eq(core.fmtTotalDuration(60), '1 min', 'fmtTotalDuration 1 min');
eq(core.fmtTotalDuration(3660), '1 h 01', 'fmtTotalDuration 1 h 01');
eq(core.fmtTotalDuration(7200), '2 h 00', 'fmtTotalDuration 2 h 00');
eq(core.fmtSize(0), '0 o', 'fmtSize 0');
eq(core.fmtSize(1024), '1 Ko', 'fmtSize Ko');
eq(core.fmtSize(1048576), '1 Mo', 'fmtSize Mo');
eq(core.fmtSize(1610612736), '1,5 Go', 'fmtSize Go');

/* v1.3 : tri de la bibliotheque */
eq(core.normalizeSort('inconnu'), 'recent', 'normalizeSort inconnu');
eq(core.normalizeSort('title'), 'title', 'normalizeSort title');
const sortable = [
  { id: 'a', title: 'Bravo', artist: 'Zoe', duration: 200, addedAt: 100 },
  { id: 'b', title: 'Alpha', artist: 'Yann', duration: 90, addedAt: 300 },
  { id: 'c', title: 'Charlie', artist: 'Ana', duration: 120, addedAt: 200 }
];
eq(core.sortTracks(sortable, 'recent').map(t => t.id), ['b', 'c', 'a'], 'sortTracks recent');
eq(core.sortTracks(sortable, 'oldest').map(t => t.id), ['a', 'c', 'b'], 'sortTracks ancien');
eq(core.sortTracks(sortable, 'title').map(t => t.id), ['b', 'a', 'c'], 'sortTracks titre');
eq(core.sortTracks(sortable, 'artist').map(t => t.id), ['c', 'b', 'a'], 'sortTracks artiste');
eq(core.sortTracks(sortable, 'duration').map(t => t.id), ['b', 'c', 'a'], 'sortTracks duree');
eq(core.sortTracks(null, 'title'), [], 'sortTracks null');
eq(core.libraryStats(sortable), { count: 3, duration: 410, size: 0 }, 'libraryStats totaux');
eq(core.libraryStats(null), { count: 0, duration: 0, size: 0 }, 'libraryStats null');

/* v1.3 : sauvegarde complete */
eq(core.sanitizeBackup(null), null, 'sanitizeBackup null');
eq(core.sanitizeBackup({ app: 'autre' }), null, 'sanitizeBackup mauvaise app');
const bak = core.sanitizeBackup({
  app: 'spotify-portable',
  state: { pseudo: 'Alex', accent: '#FF6BB5', wallpaper: 'lac', wallRotate: true, wallEvery: 15, sleepFade: false },
  presets: [{ name: 'Soir', settings: { accent: '#1ED760', wallpaper: 'nuit' } }, { name: '' }],
  playlists: { playlists: [{ id: 'p1', name: 'Mix', trackIds: ['t1'] }] },
  player: { volume: 2, shuffle: true, repeat: 'one' },
  customWallpaper: 'data:image/png;base64,AAAA'
});
eq(bak.state.pseudo, 'Alex', 'backup pseudo');
eq(bak.state.accent, '#ff6bb5', 'backup accent normalise');
eq([bak.state.wallRotate, bak.state.wallEvery, bak.state.sleepFade], [true, 15, false], 'backup diaporama + fondu');
eq(bak.presets.length, 1, 'backup prereglages valides');
eq(bak.presets[0].name, 'Soir', 'backup nom prereglage');
eq(bak.playlists.playlists.length, 1, 'backup playlist');
eq(bak.player, { volume: 1, shuffle: true, repeat: 'one' }, 'backup lecteur borne');
eq(bak.customWallpaper, 'data:image/png;base64,AAAA', 'backup image perso');
eq(core.sanitizeBackup({ app: 'spotify-portable', player: { volume: 'abc', repeat: 'x' } }).player, { volume: 0.8, shuffle: false, repeat: 'off' }, 'backup lecteur defaut');
eq(core.sanitizeBackup({ app: 'spotify-portable', customWallpaper: 'javascript:alert(1)' }).customWallpaper, null, 'backup image invalide');

/* v1.4 : anti-pub */
eq(core.isAdBarAttr('ad-type-ad'), true, 'anti-pub : barre en publicité');
eq(core.isAdBarAttr('ad-type-none'), false, 'anti-pub : barre normale');
eq(core.isAdBarAttr(null), false, 'anti-pub : attribut absent');
eq(core.isAdBarAttr('AD-TYPE-AD'), true, 'anti-pub : casse ignorée');
eq(core.fmtAdHits(0), '0 pub interceptée', 'anti-pub : 0 interception');
eq(core.fmtAdHits(1), '1 pub interceptée', 'anti-pub : 1 interception');
eq(core.fmtAdHits(3), '3 pubs interceptées', 'anti-pub : 3 interceptions');
eq(core.fmtAdHits(-2), '0 pub interceptée', 'anti-pub : compteur négatif');
eq(core.fmtAdHits('4'), '4 pubs interceptées', 'anti-pub : chaîne numérique');

/* ===================== Nouveautés v1.5 ===================== */

/* Migration douce des sauvegardes v1.4 (4 catégories) vers les 7 catégories */
const bakLegacy = core.sanitizeBackup({ app: 'spotify-portable', state: { cleanParts: { ads: false, podcasts: true, onboarding: true, legal: true } } });
eq(bakLegacy.state.cleanParts, { ads: false, clips: false, concerts: false, merch: false, podcasts: true, onboarding: true, legal: true }, 'backup v1.4 : cleanParts migrés');

/* Recherche YouTube : normalisation des résultats */
const sr = core.normalizeSearchResults({ results: [
  { id: 'dQw4w9WgXcQ', title: '  Rick   Astley - Never Gonna Give You Up  ', channel: 'Rick Astley', duration: 213, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  { id: 'abc', title: 'identifiant trop court' },
  { id: 'abcdefghijk', title: '' },
  { id: 'abcdefghijk', title: 'Sans URL', channel: '', duration: '42' },
  null
] }, '  rick  ');
eq(sr.query, 'rick', 'search : requête nettoyée');
eq(sr.items.length, 2, 'search : résultats invalides filtrés');
eq(sr.items[0], { id: 'dQw4w9WgXcQ', title: 'Rick Astley - Never Gonna Give You Up', channel: 'Rick Astley', duration: 213, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }, 'search : premier résultat');
eq(sr.items[1], { id: 'abcdefghijk', title: 'Sans URL', channel: '', duration: 42, url: 'https://www.youtube.com/watch?v=abcdefghijk' }, 'search : URL reconstruite');
eq(core.normalizeSearchResults({ results: Array.from({ length: 12 }, (_, i) => ({ id: 'vid' + String(i).padStart(8, '0'), title: 'Titre ' + i, duration: i })) }, 'x').items.length, 8, 'search : 8 résultats maximum');
eq(core.normalizeSearchResults(null, ''), { query: '', items: [] }, 'search : réponse vide');
eq(core.normalizeSearchResults([{ id: 'abcdefgh', title: 'Tableau direct', duration: -5 }], 'q').items[0].duration, 0, 'search : durée négative bornée');

/* Playlists M3U : export, import, association */
const trs = [
  { id: 't1', title: 'Titre Un', artist: 'Artiste A', duration: 200, ext: 'mp3' },
  { id: 't2', title: 'Titre Deux', artist: '', duration: 65.4, ext: 'm4a' },
  { id: 't3', title: 'Éléonore', artist: 'DÜ', duration: 0, ext: 'FLAC' }
];
const m3u = core.buildM3U({ name: 'Ma Playlist', trackIds: ['t2', 't1', 'inconnu', 't3'] }, trs);
eq(m3u, '#EXTM3U\n#PLAYLIST:Ma Playlist\n#EXTINF:65,Titre Deux\n#SP-PORTABLE-ID:t2\nData/LocalMusic/files/t2.m4a\n#EXTINF:200,Artiste A - Titre Un\n#SP-PORTABLE-ID:t1\nData/LocalMusic/files/t1.mp3\n#EXTINF:0,DÜ - Éléonore\n#SP-PORTABLE-ID:t3\nData/LocalMusic/files/t3.flac\n', 'M3U : export complet');
eq(core.buildM3U(null, null), '#EXTM3U\n', 'M3U : playlist vide');
const pm = core.parseM3U(m3u);
eq(pm.name, 'Ma Playlist', 'M3U : nom de playlist relu');
eq(pm.entries.length, 3, 'M3U : 3 entrées relues');
eq(pm.entries[0], { id: 't2', title: 'Titre Deux', artist: '', duration: 65, location: 'Data/LocalMusic/files/t2.m4a' }, 'M3U : entrée sans artiste');
eq(pm.entries[1], { id: 't1', title: 'Titre Un', artist: 'Artiste A', duration: 200, location: 'Data/LocalMusic/files/t1.mp3' }, 'M3U : entrée avec artiste');
eq(pm.entries[2].artist, 'DÜ', 'M3U : accents conservés');
eq(core.matchM3U(pm, trs), { name: 'Ma Playlist', trackIds: ['t2', 't1', 't3'], missing: 0 }, 'M3U : aller-retour complet');
const extM3u = '\uFEFF#EXTM3U\r\n#PLAYLIST:"Soirée"\r\n#EXTINF:123,Artiste A - Autre titre\r\nC:\\Musique\\t1.mp3\r\n#EXTINF:99,DÜ - Éléonore\r\nfile.flac\r\n#EXTINF:10,Inconnu - Nope\r\nnope.mp3\r\njuste_un_chemin.mp3\r\n';
const pe = core.parseM3U(extM3u);
eq(pe.name, 'Soirée', 'M3U externe : nom sans guillemets');
eq(pe.entries.length, 4, 'M3U externe : 4 entrées');
eq(core.matchM3U(pe, trs), { name: 'Soirée', trackIds: ['t1', 't3'], missing: 2 }, 'M3U externe : association par titre/artiste/fichier + manquants');
const dupM3u = core.parseM3U('#EXTM3U\n#EXTINF:1,Artiste A - Titre Un\n/chemin/t1.mp3\n#SP-PORTABLE-ID:t1\n/t1.mp3\n');
eq(core.matchM3U(dupM3u, trs).trackIds, ['t1'], 'M3U : doublons ignorés');
eq(core.parseM3U('').entries, [], 'M3U : texte vide');
eq(core.parseM3U(null).name, '', 'M3U : null');

/* Sauvegarde automatique : préférences, échéance, noms, rotation */
eq(core.normalizeAutoBackup(undefined), { enabled: true, everyDays: 7, lastAt: 0, lastName: '' }, 'auto backup : défauts');
eq(core.normalizeAutoBackup({ enabled: false, everyDays: 1, lastAt: '123', lastName: 'auto-x.json' }), { enabled: false, everyDays: 1, lastAt: 123, lastName: 'auto-x.json' }, 'auto backup : valeurs conservées');
eq(core.normalizeAutoBackup({ everyDays: 5 }).everyDays, 7, 'auto backup : fréquence invalide -> 7 j');
eq(core.normalizeAutoBackup({ everyDays: '30' }).everyDays, 30, 'auto backup : chaîne numérique');
eq(core.normalizeAutoBackup({ everyDays: '1' }).everyDays, 1, 'auto backup : chaque jour');
eq(core.autoBackupDays(), [1, 7, 30], 'auto backup : fréquences proposées');
eq(core.autoBackupDue({}, 1000), true, 'auto backup : jamais faite -> due');
eq(core.autoBackupDue({ enabled: false, lastAt: 0 }, 1000), false, 'auto backup : désactivée');
eq(core.autoBackupDue({ everyDays: 7, lastAt: 1000 }, 1000 + 7 * 86400000 - 1), false, 'auto backup : pas encore due');
eq(core.autoBackupDue({ everyDays: 7, lastAt: 1000 }, 1000 + 7 * 86400000), true, 'auto backup : due à 7 jours');
eq(core.autoBackupDue({ everyDays: 1, lastAt: 1000 }, 1000 + 86400000), true, 'auto backup : due à 1 jour');
eq(core.autoBackupFilename(new Date(2026, 11, 21, 9, 5, 7), 'auto'), 'auto-20261221-090507.json', 'auto backup : nom auto');
eq(core.autoBackupFilename(new Date(2026, 0, 2, 23, 59, 1), 'manuel'), 'manuel-20260102-235901.json', 'auto backup : nom manuel');
eq(core.autoBackupFilename(new Date(2027, 5, 10, 0, 0, 0)), 'auto-20270610-000000.json', 'auto backup : type par défaut');
const autoNames = Array.from({ length: 14 }, (_, i) => 'auto-202611' + String(10 + i).padStart(2, '0') + '-120000.json');
eq(core.rotateBackupNames(autoNames.concat(['manuel-20261205-101010.json', 'autre.json']), 12), ['auto-20261111-120000.json', 'auto-20261110-120000.json'], 'auto backup : rotation des 2 plus anciennes');
eq(core.rotateBackupNames(autoNames.slice(0, 12), 12), [], 'auto backup : 12 sauvegardes conservées');
eq(core.rotateBackupNames(autoNames, undefined).length, 2, 'auto backup : rotation par défaut à 12');

/* Versions, releases GitHub, version Spotify */
eq(core.compareVersions('1.5', '1.5.0'), 0, 'versions : 1.5 == 1.5.0');
eq(core.compareVersions('v1.5.0', '1.5'), 0, 'versions : préfixe v ignoré');
eq(core.compareVersions('1.6.0', '1.5.0'), 1, 'versions : 1.6 > 1.5');
eq(core.compareVersions('v1.4.9', '1.5'), -1, 'versions : 1.4.9 < 1.5');
eq(core.compareVersions('1.10', '1.9'), 1, 'versions : comparaison numérique 1.10 > 1.9');
eq(core.compareVersions('2', '1.9.9'), 1, 'versions : 2 > 1.9.9');
eq(core.compareVersions('1.5.1', '1.5'), 1, 'versions : correctif 1.5.1 > 1.5');
eq(core.normalizeRelease(null), null, 'release : null');
eq(core.normalizeRelease({ latest: 'abc' }), null, 'release : version invalide');
eq(core.normalizeRelease({ tag: 'v1.6.0', latest: '1.6.0', url: 'https://evil.example/x', name: ' Version 1.6 ', publishedAt: '2026-12-20T10:00:00Z', notes: 'Nouveautés' }),
  { tag: 'v1.6.0', latest: '1.6.0', url: 'https://github.com/Code80123/spotify-portable/releases', name: 'Version 1.6', publishedAt: '2026-12-20T10:00:00Z', notes: 'Nouveautés' }, 'release : URL forcée vers le dépôt');
eq(core.normalizeRelease({ tag: 'v1.6.0' }).latest, '1.6.0', 'release : tag seul -> latest');
eq(core.normalizeRelease({ latest: '1.6.0', url: 'https://github.com/Code80123/spotify-portable/releases/tag/v1.6.0' }).url, 'https://github.com/Code80123/spotify-portable/releases/tag/v1.6.0', 'release : URL du dépôt conservée');
eq(core.spotifyVersionLabel('1.2.67.449', ''), '1.2.67.449', 'version Spotify : config prioritaire');
eq(core.spotifyVersionLabel('', 'Mozilla/5.0 Spotify/1.2.80.g1234 Windows'), '1.2.80', 'version Spotify : extraite du User-Agent');
eq(core.spotifyVersionLabel('', 'Mozilla/5.0'), '', 'version Spotify : absente');

/* Nouveautés listées dans À propos */
eq(core.news().length, 12, 'À propos : nouveautés v1.5 (12 entrées, dont Paroles)');
eq(core.news()[0][0], 'Paroles', 'À propos : première nouveauté (Paroles)');
eq(core.news()[1][0], 'Barre « Ma musique » repensée', 'À propos : nouveauté barre Ma musique');
eq(core.news()[2][0], 'Anti-pause Discord', 'À propos : nouveauté anti-pause Discord');
eq(core.news()[3][0], 'Mise à jour GitHub', 'À propos : nouveauté bouton Mise à jour');


/* Anti-pause Discord : état du bouton lecture/pause et horloge de lecture */
eq(core.spotifyPlayState('Pause'), true, 'anti-pause : libellé Pause -> en lecture');
eq(core.spotifyPlayState('Mettre en pause'), true, 'anti-pause : « Mettre en pause » -> en lecture');
eq(core.spotifyPlayState('Lecture'), false, 'anti-pause : libellé Lecture -> en pause');
eq(core.spotifyPlayState('Lire'), false, 'anti-pause : libellé Lire -> en pause');
eq(core.spotifyPlayState('Play'), false, 'anti-pause : libellé Play -> en pause');
eq(core.spotifyPlayState(''), null, 'anti-pause : libellé vide -> inconnu');
eq(core.spotifyPlayState('Autre chose'), null, 'anti-pause : libellé inconnu -> inconnu');
eq(core.parseClock('1:23'), 83, 'horloge : 1:23 -> 83 s');
eq(core.parseClock('0:05'), 5, 'horloge : 0:05 -> 5 s');
eq(core.parseClock('12:00'), 720, 'horloge : 12:00 -> 720 s');
eq(core.parseClock('abc'), -1, 'horloge : texte invalide -> -1');
eq(core.parseClock(''), -1, 'horloge : vide -> -1');

/* Paroles : nettoyage, analyse LRC, ligne active */
eq(core.cleanLyricsText('\uFEFF  [00:01.00]Salut  \r\n\r\n\r\nLigne deux\r\n'), '[00:01.00]Salut\n\nLigne deux', 'paroles : BOM, CRLF, espaces finaux et lignes vides en trop nettoyés');
eq(core.cleanLyricsText(null), '', 'paroles : null -> texte vide');
eq(core.cleanLyricsText('   \n  '), '', 'paroles : espaces seulement -> texte vide');
let lrc = core.parseLrc('[00:10.00]Bonjour\n[00:12.50]Le monde\n');
eq(lrc.synced, true, 'LRC : texte horodaté -> synchronisé');
eq(lrc.lines.length, 2, 'LRC : 2 lignes');
eq(lrc.lines[0].t, 10, 'LRC : première ligne à 10 s');
eq(lrc.lines[0].text, 'Bonjour', 'LRC : texte de la première ligne');
eq(lrc.lines[1].t, 12.5, 'LRC : deuxième ligne à 12,5 s');
eq(lrc.lines[1].text, 'Le monde', 'LRC : texte de la deuxième ligne');
lrc = core.parseLrc('[ar:Artiste]\n[ti:Titre]\n[00:05.00]Un\n[00:03.00]Deux');
eq(lrc.synced === true && lrc.lines.length === 2, true, 'LRC : métadonnées ignorées, 2 lignes');
eq(lrc.lines[0].text, 'Deux', 'LRC : lignes triées par horodatage');
eq(lrc.lines[0].t, 3, 'LRC : horodatage le plus petit en premier');
lrc = core.parseLrc('[00:10.00][01:00.00]Refrain');
eq(lrc.synced === true && lrc.lines.length === 2, true, 'LRC : plusieurs horodatages sur une ligne -> 2 lignes');
eq(lrc.lines[1].t, 60, 'LRC : deuxième horodatage (1:00) -> 60 s');
eq(lrc.lines[1].text, 'Refrain', 'LRC : même texte pour les deux horodatages');
lrc = core.parseLrc('[offset:500]\n[00:10.00]Décalée');
eq(Math.round(lrc.lines[0].t * 100) / 100, 9.5, 'LRC : [offset:500] retire 0,5 s');
lrc = core.parseLrc('[offset:-200]\n[00:10.00]Avancée');
eq(Math.round(lrc.lines[0].t * 100) / 100, 10.2, 'LRC : offset négatif ajoute 0,2 s');
lrc = core.parseLrc('[00:10.00]');
eq(lrc.lines[0].t, 10, 'LRC : ligne vide horodatée conservée (silence)');
eq(lrc.lines[0].text, '', 'LRC : ligne de silence sans texte');
lrc = core.parseLrc('[01:02.5]Minute et demie\n[00:01.25]Début');
eq(Math.round(lrc.lines[1].t * 100) / 100, 62.5, 'LRC : centièmes/dixièmes [01:02.5] -> 62,5 s');
eq(Math.round(lrc.lines[0].t * 100) / 100, 1.25, 'LRC : fractions [00:01.25] -> 1,25 s');
lrc = core.parseLrc('\n\nPremière ligne\nDeuxième ligne\n\n');
eq(lrc.synced, false, 'paroles simples : non synchronisées');
eq(lrc.lines.length === 2 && lrc.lines[0].text === 'Première ligne' && lrc.lines[0].t === null, true, 'paroles simples : lignes sans horodatage, bords vides retirés');
lrc = core.parseLrc('[ar:Artiste]\n[ti:Titre]');
eq(lrc.synced === false && lrc.lines.length === 0, true, 'LRC : métadonnées seules -> aucune ligne');
lrc = core.parseLrc('');
eq(lrc.synced === false && lrc.lines.length === 0, true, 'LRC : texte vide -> aucune ligne');
lrc = core.parseLrc('texte avant [00:10.00]pas un horodatage');
eq(lrc.synced === false && lrc.lines.length === 1, true, 'LRC : horodatage en milieu de ligne ignoré (paroles simples)');
const L3 = [{ t: 0, text: 'a' }, { t: 1, text: 'b' }, { t: 2.5, text: 'c' }];
eq(core.lyricsLineAt(L3, -1), -1, 'ligne active : avant la première -> -1');
eq(core.lyricsLineAt(L3, 0), 0, 'ligne active : pile à 0 s -> ligne 1');
eq(core.lyricsLineAt(L3, 0.9), 0, 'ligne active : 0,9 s -> ligne 1');
eq(core.lyricsLineAt(L3, 1), 1, 'ligne active : pile à 1 s -> ligne 2');
eq(core.lyricsLineAt(L3, 2.4), 1, 'ligne active : 2,4 s -> ligne 2');
eq(core.lyricsLineAt(L3, 2.5), 2, 'ligne active : 2,5 s -> ligne 3');
eq(core.lyricsLineAt(L3, 999), 2, 'ligne active : après la dernière -> dernière ligne');
eq(core.lyricsLineAt([{ t: 10, text: 'x' }], 9.96), 0, 'ligne active : tolérance de 50 ms');
eq(core.lyricsLineAt([], 5), -1, 'ligne active : liste vide -> -1');
eq(core.lyricsLineAt(L3, null), -1, 'ligne active : position nulle -> -1');
eq(core.lyricsLineAt(L3, NaN), -1, 'ligne active : position NaN -> -1');
eq(core.lyricsTrackKey({ title: '  Get Lucky ', artist: 'Daft Punk' }), 'get lucky|daft punk', 'clé de morceau : titre + artiste normalisés');
eq(core.lyricsTrackKey(null), '|', 'clé de morceau : morceau absent -> "|"');
eq(core.lyricsSourceName('lrclib', false), 'LRCLIB', 'source paroles : LRCLIB');
eq(core.lyricsSourceName('lrclib', true), 'LRCLIB · cache', 'source paroles : LRCLIB en cache');
eq(core.lyricsSourceName('qqmusic', false), 'QQ Music', 'source paroles : secours QQ Music');
eq(core.lyricsSourceName('netease', true), 'NetEase · cache', 'source paroles : secours NetEase en cache');
eq(core.lyricsSourceName('lyricsovh', false), 'Lyrics.ovh', 'source paroles : secours Lyrics.ovh');
eq(core.lyricsSourceName('songsear', false), 'Songsear', 'source paroles : secours Songsear');
eq(core.lyricsSourceName('fichier', true), 'fichier local', 'source paroles : fichier local');
eq(core.lyricsSourceName('tags', false), 'tags du fichier', 'source paroles : tags du fichier');
eq(core.lyricsSourceName('inconnue', false), 'inconnue', 'source paroles : source inconnue conservée');

console.log(passed + ' test(s) réussi(s), ' + failed + ' échec(s).');
process.exit(failed ? 1 : 0);
