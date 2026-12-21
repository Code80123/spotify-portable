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

/* normalizeCleanParts */
eq(core.normalizeCleanParts(undefined), { ads: true, podcasts: true, onboarding: true, legal: true }, 'cleanParts défaut');
eq(core.normalizeCleanParts({ ads: false }), { ads: false, podcasts: true, onboarding: true, legal: true }, 'cleanParts partiel');
eq(core.normalizeCleanParts({ ads: 'non' }, { ads: false, podcasts: false, onboarding: true, legal: true }), { ads: false, podcasts: false, onboarding: true, legal: true }, 'cleanParts fallback');

/* classifyLabel */
eq(core.classifyLabel('Podcasts pour toi'), 'podcasts', 'classify podcasts');
eq(core.classifyLabel('Livres audio'), 'podcasts', 'classify livres audio');
eq(core.classifyLabel('Concerts près de chez vous'), 'ads', 'classify concerts');
eq(core.classifyLabel('Pour commencer'), 'onboarding', 'classify onboarding');
eq(core.classifyLabel('Wrapped 2026'), null, 'classify wrapped protégé');
eq(core.classifyLabel('Top titres 2026'), null, 'classify top titres protégé');

/* sanitizePresetSettings */
const ps = core.sanitizePresetSettings({ wallpaper: 'aura', panelOpacity: 5, accent: '4EA8FF', cleanParts: { podcasts: false } });
eq(ps.accent, '#4ea8ff', 'preset accent normalisé');
eq(ps.wallpaper, 'aura', 'preset wallpaper animé conservé');
eq(ps.panelOpacity, 25, 'preset opacité bornée');
eq(ps.cleanParts, { ads: true, podcasts: false, onboarding: true, legal: true }, 'preset cleanParts fusionnés');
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

console.log(passed + ' test(s) réussi(s), ' + failed + ' échec(s).');
process.exit(failed ? 1 : 0);
