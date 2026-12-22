# -*- coding: utf-8 -*-
"""Tests live v1.3 (diaporama, minuteur+fondu, sauvegarde complète, tri bibliothèque, drag&drop, lecteur)."""
import base64, io, json, math, os, struct, sys, time, urllib.request, wave
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uihelp import js, cdp, click, shot, wait_for, pages
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

passed = 0
failed = 0
def check(cond, label, extra=''):
    global passed, failed
    if cond:
        passed += 1
        print('  OK   ' + label)
    else:
        failed += 1
        print('  FAIL ' + label + ((' -> ' + str(extra)) if extra != '' else ''))

def state():
    return js("JSON.parse(JSON.stringify(window.SP_Portable.state))")

def cfg():
    return js("JSON.parse(JSON.stringify(window.SPOTIFY_PORTABLE_CONFIG))")

def api(method, path, obj=None, raw=None, ctype=None):
    c = cfg()
    data = None
    headers = {'X-SP-Token': c['mediaToken']}
    if raw is not None:
        data = raw
        headers['Content-Type'] = ctype or 'application/octet-stream'
    elif obj is not None:
        data = json.dumps(obj).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (c['mediaPort'], path), data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        return json.loads(body.decode('utf-8'))

def make_wav(seconds=4.0, freq=440.0, rate=44100):
    n = int(seconds * rate)
    frames = bytearray()
    for i in range(n):
        v = int(6000 * math.sin(2 * math.pi * freq * i / rate))
        frames += struct.pack('<h', v)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(bytes(frames))
    return buf.getvalue()

WAV = make_wav(4.0, 440.0)
WAV_B64 = base64.b64encode(WAV).decode('ascii')
PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lv3lAAAAAElFTkSuQmCC'

cdp('Page.bringToFront')
time.sleep(0.6)
print('[0] Préparation')
print('  hidden =', js('document.hidden'), '| version =', js('window.SP_Portable && SP_Portable.version'))
orig_ls = js("JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k=>k.indexOf('sp_portable')===0).map(k=>[k,localStorage.getItem(k)])))")
orig_backup = js("JSON.stringify(SP_Portable.getBackup())")
try:
    before_lib = api('GET', '/library')
    before_ids = [t['id'] for t in before_lib.get('tracks', [])]
except Exception as e:
    before_ids = []
    print('  (lib non lisible: %s)' % e)
print('  clés localStorage:', list(json.loads(orig_ls).keys()), '| morceaux existants:', before_ids)
js("SP_Portable.open(); 'ok'")
time.sleep(0.3)

print('\n[1] Version et nouveaux contrôles')
check(js("window.SP_Portable.version") == '1.5' and js("window.SP_PortableCore.version") == '1.5', 'version 1.5 (UI + core)')
check('v1.5' in js("document.querySelector('.sp-brand-ver').textContent"), 'badge v1.5 dans le panneau')
check(js("!!document.querySelector('[data-sp-rotate-every]') && !!document.querySelector('[data-sp-toggle=\"wallRotate\"]') && !!document.querySelector('[data-sp-wall-next]')"), 'contrôles diaporama présents')
check(js("!!document.querySelector('[data-sp-backup-download]') && !!document.querySelector('[data-sp-backup-file]')"), 'contrôles sauvegarde présents')
check(js("!!document.querySelector('[data-sp-lib-sort]') && !!document.querySelector('[data-sp-lib-play]') && !!document.querySelector('[data-sp-lib-shuffle]')"), 'outils bibliothèque présents')
check(js("Array.from(document.querySelectorAll('[data-sp-sleep]')).map(b=>b.getAttribute('data-sp-sleep')).join(',')") == '15,30,45,60,90,120,0', 'minuteur : 15/30/45/60/90/120 + Arrêter')
check(js("!!document.querySelector('[data-sp-toggle=\"sleepFade\"]') && document.querySelector('[data-sp-toggle=\"sleepFade\"]').checked"), 'option fondu de fin présente et active')
check(js("/Espace/.test(document.querySelector('[data-sp-tabpanel=\"tools\"]').textContent) && /précédent/.test(document.querySelector('[data-sp-tabpanel=\"tools\"]').textContent)"), 'raccourcis lecteur listés')
check(not js("document.documentElement.classList.contains('sp-page-hidden')"), 'classe sp-page-hidden absente quand la fenêtre est visible')

print('\n[2] Diaporama')
js("SP_Portable.setTab('walls'); SP_Portable.setWallpaper('montagne'); 'ok'")
time.sleep(0.2)
if js("document.querySelector('[data-sp-toggle=\"wallShuffle\"]').checked"):
    click('[data-sp-toggle="wallShuffle"]', 0.15)
js("(function(){var e=document.querySelector('[data-sp-rotate-every]'); e.value='15'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()")
time.sleep(0.15)
click('[data-sp-toggle="wallRotate"]', 0.25)
s = state()
check(s['wallRotate'] is True and s['wallEvery'] == 15 and s['wallShuffle'] is False, 'diaporama activé : 15 min, dans l\'ordre', (s['wallRotate'], s['wallEvery'], s['wallShuffle']))
check(js("document.querySelector('[data-sp-rotate-state]').textContent") == 'Toutes les 15 min', 'badge « Toutes les 15 min »', js("document.querySelector('[data-sp-rotate-state]').textContent"))
check('dans l\u2019ordre' in js("document.querySelector('[data-sp-rotate-hint]').textContent"), 'aide : ordre séquentiel')
ls = json.loads(js("localStorage.getItem('sp_portable_overrides_v2')"))
check(ls.get('wallRotate') is True and ls.get('wallEvery') == 15 and ls.get('wallShuffle') is False, 'réglages diaporama persistés', (ls.get('wallRotate'), ls.get('wallEvery'), ls.get('wallShuffle')))
click('[data-sp-wall-next]', 0.35)
check(state()['wallpaper'] == 'nuit', 'Fond suivant : Montagne -> Nuit', state()['wallpaper'])
check(js("document.documentElement.getAttribute('data-sp-wallpaper-id')") == 'nuit', 'fond appliqué (data-sp-wallpaper-id=nuit)')
check(js("document.querySelector('[data-sp-wall-note]').textContent").startswith('Diaporama : « Nuit »'), 'note du diaporama', js("document.querySelector('[data-sp-wall-note]').textContent"))
click('[data-sp-wall-next]', 0.35)
check(state()['wallpaper'] == 'brume', 'Fond suivant : Nuit -> Brume', state()['wallpaper'])
js("(function(){var e=document.querySelector('[data-sp-rotate-every]'); e.value='30'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()")
time.sleep(0.2)
check(state()['wallEvery'] == 30 and js("document.querySelector('[data-sp-rotate-state]').textContent") == 'Toutes les 30 min', 'intervalle modifiable en direct (30 min)')
click('[data-sp-toggle="wallRotate"]', 0.25)
check(state()['wallRotate'] is False and js("document.querySelector('[data-sp-rotate-state]').textContent") == 'Désactivé', 'diaporama désactivé')
js("SP_Portable.setWallpaper('montagne'); 'ok'")
click('[data-sp-toggle="wallShuffle"]', 0.15)
js("(function(){var e=document.querySelector('[data-sp-rotate-every]'); e.value='5'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()")
time.sleep(0.2)
s = state()
check(s['wallpaper'] == 'montagne' and s['wallRotate'] is False and s['wallEvery'] == 5 and s['wallShuffle'] is True, 'état diaporama remis par défaut', (s['wallpaper'], s['wallRotate'], s['wallEvery'], s['wallShuffle']))

print('\n[3] Minuteur de sommeil + fondu')
js("SP_Portable.setTab('tools'); 'ok'")
time.sleep(0.2)
click('[data-sp-sleep="15"]', 0.25)
sl = js("JSON.stringify(SP_Portable.getSleep())")
check(sl and json.loads(sl)['minutes'] == 15, 'minuteur 15 min armé', sl)
check('fondu de 20 s' in js("document.querySelector('[data-sp-sleep-note]').textContent"), 'note : fondu de 20 s sur le lecteur local', js("document.querySelector('[data-sp-sleep-note]').textContent"))
check(not js("document.getElementById('sp-sleep-pill').hidden"), 'pastille de sommeil visible')
click('[data-sp-sleep="0"]', 0.2)
check(js("SP_Portable.getSleep()") is None, 'minuteur annulé')
click('[data-sp-toggle="sleepFade"]', 0.2)
click('[data-sp-sleep="15"]', 0.25)
check(state()['sleepFade'] is False and 'fondu' not in js("document.querySelector('[data-sp-sleep-note]').textContent"), 'fondu désactivé : note sans fondu', js("document.querySelector('[data-sp-sleep-note]').textContent"))
click('[data-sp-sleep="0"]', 0.2)
click('[data-sp-toggle="sleepFade"]', 0.2)
check(state()['sleepFade'] is True, 'fondu réactivé')

print('\n[4] Bibliothèque : tri, statistiques, filtre, glisser-déposer')
js("SP_Portable.setTab('music'); 'ok'")
time.sleep(0.6)
if not js("SP_Portable.media.online"):
    js("SP_Portable.refreshMedia(true); 'ok'")
    time.sleep(1.5)
check(js("SP_Portable.media.online") is True, 'serveur local en ligne', js("SP_Portable.media.status"))
Fake = [
    {'id': 'aa1', 'title': 'Bravo', 'artist': 'Zoe', 'duration': 200, 'size': 3000000, 'addedAt': 100, 'ext': 'mp3', 'kind': 'audio'},
    {'id': 'bb2', 'title': 'Alpha', 'artist': 'Yann', 'duration': 90, 'size': 1048576, 'addedAt': 300, 'ext': 'm4a', 'kind': 'audio'},
    {'id': 'cc3', 'title': 'Charlie', 'artist': 'Ana', 'duration': 4200, 'size': 50000000, 'addedAt': 200, 'ext': 'mp4', 'kind': 'video'}
]
js("(function(){var m=SP_Portable.media; m.tracks=%s; m.filter=''; m.sort='recent'; SP_Portable.renderMusicTab(); return 'ok';})()" % json.dumps(Fake))
time.sleep(0.25)
check(js("document.querySelector('[data-sp-lib-count]').textContent") == '3 titres · 1 h 15 · 52 Mo', 'statistiques : 3 titres · 1 h 15 · 52 Mo', js("document.querySelector('[data-sp-lib-count]').textContent"))
check(js("Array.from(document.querySelectorAll('[data-sp-lib] .sp-tr-title')).map(e=>e.textContent).join(',')") == 'Alpha,Charlie,Bravo', 'tri par défaut : ajout récent')
expected = {'title': 'Alpha,Bravo,Charlie', 'artist': 'Charlie,Alpha,Bravo', 'duration': 'Alpha,Bravo,Charlie', 'oldest': 'Bravo,Charlie,Alpha'}
for mode, exp in expected.items():
    js("(function(){var e=document.querySelector('[data-sp-lib-sort]'); e.value='%s'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()" % mode)
    time.sleep(0.15)
    got = js("Array.from(document.querySelectorAll('[data-sp-lib] .sp-tr-title')).map(e=>e.textContent).join(',')")
    check(got == exp and state() is not None and js("localStorage.getItem('sp_portable_lib_sort_v1')") == mode, 'tri ' + mode + ' -> ' + exp, got)
js("(function(){var e=document.querySelector('[data-sp-lib-sort]'); e.value='recent'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()")
time.sleep(0.15)
js("(function(){var e=document.querySelector('[data-sp-lib-filter]'); e.value='alpha'; e.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()")
time.sleep(0.15)
check(js("document.querySelectorAll('[data-sp-lib] .sp-tr').length") == 1 and js("document.querySelector('[data-sp-lib] .sp-tr-title').textContent") == 'Alpha', 'filtre « alpha » -> 1 résultat')
js("(function(){var e=document.querySelector('[data-sp-lib-filter]'); e.value='zzz'; e.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()")
time.sleep(0.15)
check('Aucun résultat' in js("document.querySelector('[data-sp-lib]').textContent"), 'filtre sans résultat : message Aucun résultat')
click('[data-sp-lib-play]', 0.2)
check('Aucun titre à lire' in js("document.querySelector('[data-sp-media-hint]').textContent"), 'Tout lire avec filtre vide : note explicite', js("document.querySelector('[data-sp-media-hint]').textContent"))
js("(function(){var e=document.querySelector('[data-sp-lib-filter]'); e.value=''; e.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()")
time.sleep(0.2)
check(js("document.querySelectorAll('[data-sp-lib] .sp-tr').length") == 3, 'filtre vidé -> 3 lignes')
check(js("!!document.querySelector('[data-sp-tabpanel=\"music\"]').__spDropHooked"), 'zone de dépôt initialisée')
check(js("(function(){var m=document.querySelector('[data-sp-tabpanel=\"music\"]'); m.dispatchEvent(new DragEvent('dragenter',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()})); var on=m.classList.contains('sp-drag'); m.dispatchEvent(new DragEvent('dragleave',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()})); return on && !m.classList.contains('sp-drag');})()"), 'survol de dépôt : classe sp-drag ajoutée puis retirée')
js("(function(){var m=SP_Portable.media; m.tracks=[]; m.filter=''; m.sort='recent'; SP_Portable.renderMusicTab(); return 'ok';})()")
time.sleep(0.2)

print('\n[5] Sauvegarde complète (export, téléchargement, import)')
js("SP_Portable.setTab('presets'); 'ok'")
time.sleep(0.2)
js("(function(){var e=document.querySelector('[data-sp-preset-name]'); e.value='SauvegardeTest'; e.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()")
click('[data-sp-preset-save]', 0.25)
check('SauvegardeTest' in js("JSON.stringify(SP_Portable.getPresets().map(p=>p.name))"), 'préréglage SauvegardeTest enregistré')
js("SP_Portable.savePlaylists({version:1,playlists:[{id:'plbak',name:'MixBak',trackIds:['aa1','bb2']}]}); 'ok'")
js("SP_Portable.setTab('look'); 'ok'")
time.sleep(0.15)
click('[data-sp-theme-btn="ocean"]', 0.2)
click('[data-sp-accent="#ff6bb5"]', 0.2)
js("SP_Portable.setWallpaper('lac'); SP_Portable.player.volume=0.5; 'ok'")
js("SP_Portable.setTab('walls'); 'ok'")
time.sleep(0.15)
click('[data-sp-toggle="wallRotate"]', 0.2)
js("(function(){var e=document.querySelector('[data-sp-rotate-every]'); e.value='15'; e.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';})()")
time.sleep(0.15)
js("SP_Portable.setTab('tools'); 'ok'")
time.sleep(0.15)
click('[data-sp-toggle="sleepFade"]', 0.2)
time.sleep(0.2)
b = js("JSON.stringify(SP_Portable.getBackup())")
bj = json.loads(b)
check(bj.get('app') == 'spotify-portable' and bj.get('version') == 1, 'getBackup : app + version')
check(bj['state']['background'] == 'ocean' and bj['state']['accent'] == '#ff6bb5' and bj['state']['wallpaper'] == 'lac', 'backup : thème/accents/fond', (bj['state']['background'], bj['state']['accent'], bj['state']['wallpaper']))
check(bj['state']['wallRotate'] is True and bj['state']['wallEvery'] == 15 and bj['state']['sleepFade'] is False, 'backup : diaporama + fondu', (bj['state']['wallRotate'], bj['state']['wallEvery'], bj['state']['sleepFade']))
check(any(p['name'] == 'SauvegardeTest' for p in bj['presets']), 'backup : préréglages inclus')
check(bj['playlists']['playlists'][0]['name'] == 'MixBak' and bj['playlists']['playlists'][0]['trackIds'] == ['aa1', 'bb2'], 'backup : playlists incluses', bj['playlists'])
check(abs(bj['player']['volume'] - 0.5) < 1e-6, 'backup : volume lecteur', bj['player'])
sb = js("(function(){var b=JSON.parse(%s); b.state.pseudo='TestPseudo'; b.state.accent='#AABBCC'; b.player.volume=9; var r=SP_Portable.sanitizeBackup(b); return JSON.stringify(r);})()" % json.dumps(b))
sbj = json.loads(sb)
check(sbj['state']['pseudo'] == 'TestPseudo' and sbj['state']['accent'] == '#aabbcc' and sbj['player']['volume'] == 1, 'sanitizeBackup : normalisation + bornes')
js("SP_Portable.applyPresetSettings(%s); SP_Portable.savePlaylists({version:1,playlists:[]}); 'ok'" % json.dumps({'background': 'soir', 'accent': '#1ed760', 'wallpaper': 'montagne'}))
time.sleep(0.2)
js("(function(){var b=JSON.parse(%s); SP_Portable.applyBackup(SP_Portable.sanitizeBackup(b)); return 'ok';})()" % json.dumps(b))
time.sleep(0.35)
s = state()
check(s['background'] == 'ocean' and s['accent'] == '#ff6bb5' and s['wallpaper'] == 'lac', 'applyBackup : thème/accents/fond restaurés', (s['background'], s['accent'], s['wallpaper']))
check(s['wallRotate'] is True and s['wallEvery'] == 15 and s['sleepFade'] is False, 'applyBackup : diaporama + fondu restaurés')
check(js("JSON.stringify(SP_Portable.getPlaylists().playlists.map(p=>p.name))") == '["MixBak"]', 'applyBackup : playlist restaurée')
check(any(p['name'] == 'SauvegardeTest' for p in js("SP_Portable.getPresets()")), 'applyBackup : préréglage restauré')
check(abs(js("SP_Portable.player.volume") - 0.5) < 1e-6, 'applyBackup : volume restauré')
check(js("document.querySelector('[data-sp-theme-btn].sp-active').getAttribute('data-sp-theme-btn')") == 'ocean' and js("document.querySelector('[data-sp-wall].sp-active').getAttribute('data-sp-wall')") == 'lac', 'applyBackup : UI synchronisée')
dl = js("""(function(){
  var created=null, clicked=null, revoked=false;
  var o1=URL.createObjectURL, o2=URL.revokeObjectURL, o3=HTMLAnchorElement.prototype.click;
  URL.createObjectURL=function(b){created=b; return 'blob:test';};
  URL.revokeObjectURL=function(u){revoked=true;};
  HTMLAnchorElement.prototype.click=function(){clicked={name:this.download, href:this.href};};
  var err='';
  try { SP_Portable.downloadBackup(); } catch(e){ err=e.message; }
  URL.createObjectURL=o1; URL.revokeObjectURL=o2; HTMLAnchorElement.prototype.click=o3;
  return JSON.stringify({clicked:clicked, size: created?created.size:0, note: document.querySelector('[data-sp-backup-note]').textContent, err:err});
})()""")
dlj = json.loads(dl)
check(not dlj['err'] and dlj['clicked'] and dlj['clicked']['name'].startswith('spotify-portable-sauvegarde-') and dlj['clicked']['name'].endswith('.json'), 'téléchargement : nom de fichier .json', dlj)
check(dlj['size'] > 200 and 'Sauvegarde téléchargée' in dlj['note'], 'téléchargement : contenu + note', (dlj['size'], dlj['note']))
# Import via le champ fichier du panneau (parcours réel)
imp = json.loads(b)
imp['state'].update({'background': 'foret', 'accent': '#4ade80', 'wallpaper': 'custom', 'wallRotate': False, 'sleepFade': True})
imp['presets'] = [{'name': 'ImportTest', 'settings': {'accent': '#4ade80', 'wallpaper': 'kyoto', 'background': 'foret'}}]
imp['playlists'] = {'version': 1, 'playlists': [{'id': 'plimp', 'name': 'ImportMix', 'trackIds': ['x1']}]}
imp['player'] = {'volume': 0.4, 'shuffle': False, 'repeat': 'one'}
imp['customWallpaper'] = PNG1
js("""(function(){
  var txt=%s;
  var f=new File([txt],'sauvegarde-test.json',{type:'application/json'});
  var dt=new DataTransfer(); dt.items.add(f);
  var inp=document.querySelector('[data-sp-backup-file]');
  inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true}));
  return 'ok';
})()""" % json.dumps(json.dumps(imp)))
time.sleep(0.8)
s = state()
check(s['background'] == 'foret' and s['accent'] == '#4ade80' and s['wallpaper'] == 'custom', 'import fichier : thème/accents/fond perso', (s['background'], s['accent'], s['wallpaper']))
check(s['wallRotate'] is False and s['sleepFade'] is True, 'import fichier : options', (s['wallRotate'], s['sleepFade']))
check(js("JSON.stringify(SP_Portable.getPresets().map(p=>p.name))") == '["ImportTest"]', 'import fichier : préréglages remplacés')
check(js("JSON.stringify(SP_Portable.getPlaylists().playlists.map(p=>p.name))") == '["ImportMix"]', 'import fichier : playlists remplacées')
check(js("SP_Portable.player.repeat") == 'one' and abs(js("SP_Portable.player.volume") - 0.4) < 1e-6, 'import fichier : lecteur (volume + répétition)')
check(js("document.documentElement.getAttribute('data-sp-wallpaper-id')") == 'custom' and (js("localStorage.getItem('sp_portable_custom_wallpaper_v1')") or '').startswith('data:image/png'), 'import fichier : image perso restaurée + active')
check('Sauvegarde restaurée' in js("document.querySelector('[data-sp-backup-note]').textContent"), 'import fichier : note de confirmation', js("document.querySelector('[data-sp-backup-note]').textContent"))
# Fichier invalide
js("""(function(){
  var f=new File(['pas du json'],'mauvais.json',{type:'application/json'});
  var dt=new DataTransfer(); dt.items.add(f);
  var inp=document.querySelector('[data-sp-backup-file]'); inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true})); return 'ok';
})()""")
time.sleep(0.4)
check('invalide' in js("document.querySelector('[data-sp-backup-note]').textContent"), 'fichier invalide : message clair', js("document.querySelector('[data-sp-backup-note]').textContent"))
# Restaure l'état de départ avant les tests musique
orig_b = json.loads(orig_backup)
js("(function(){var b=%s; SP_Portable.applyBackup(SP_Portable.sanitizeBackup(b)); return 'ok';})()" % json.dumps(orig_b))
time.sleep(0.3)

print('\n[6] Ma musique live : import, lecture, raccourci, fondu, dépôt')
js("SP_Portable.media.selected = null; SP_Portable.media.filter = ''; SP_Portable.media.sort = 'recent'; 'ok'")
r = api('POST', '/import?filename=test-v13.wav&title=Test%20v13&artist=Testeur&target=', raw=WAV, ctype='audio/wav')
tid = r.get('trackId')
check(bool(tid), 'import serveur du WAV de test', r)
js("SP_Portable.loadLibrary()", awaitp=True)
time.sleep(0.3)
check(js("SP_Portable.media.tracks.length") == 1 and js("SP_Portable.media.tracks[0].id") == tid, 'bibliothèque rechargée : 1 morceau', js("JSON.stringify(SP_Portable.media.tracks.map(t=>t.id))"))
check(js("document.querySelector('[data-sp-lib-count]').textContent").startswith('1 titre'), 'compteur bibliothèque mis à jour', js("document.querySelector('[data-sp-lib-count]').textContent"))
js("SP_Portable.setTab('music'); 'ok'")
time.sleep(0.4)
js("SP_Portable.playTrack('%s'); 'ok'" % tid)
ok = wait_for("SP_Portable.getAudio() && !SP_Portable.getAudio().paused && SP_Portable.getAudio().duration > 0", timeout=8)
check(bool(ok), 'lecture locale démarrée', js("(function(){var a=SP_Portable.getAudio(); return JSON.stringify({paused:a&&a.paused,dur:a&&a.duration,vol:a&&a.volume});})()"))
check(not js("document.getElementById('sp-mp').hidden"), 'mini-lecteur visible')
# Raccourci Ctrl+Alt+Espace
def key(code, key, vk, mods=3):
    for typ in ('keyDown', 'keyUp'):
        cdp('Input.dispatchKeyEvent', {'type': typ, 'modifiers': mods, 'key': key, 'code': code, 'windowsVirtualKeyCode': vk, 'nativeVirtualKeyCode': vk})
key('Space', ' ', 32)
time.sleep(0.35)
check(js("SP_Portable.getAudio().paused") is True, 'Ctrl+Alt+Espace : met en pause le lecteur local', js("SP_Portable.getAudio().paused"))
key('Space', ' ', 32)
time.sleep(0.45)
check(js("SP_Portable.getAudio().paused") is False, 'Ctrl+Alt+Espace : relance la lecture locale', js("SP_Portable.getAudio().paused"))
# Fondu de fin du minuteur
js("SP_Portable.setSleepTimer(15); 'ok'")
pos = js("(function(){var s=SP_Portable.getSleep(); s.endsAt=Date.now()+6500; return s.endsAt-Date.now();})()")
wait_for("(function(){var a=SP_Portable.getAudio(); return a && !a.paused && a.volume < 0.7;})()", 2.6, 0.1)
mid = js("(function(){var a=SP_Portable.getAudio(); return JSON.stringify({paused:a.paused, vol:a.volume, sleep:!!SP_Portable.getSleep(), t:a.currentTime});})()")
mj = json.loads(mid)
check(mj['sleep'] and not mj['paused'] and 0 < mj['vol'] < 0.7, 'fondu : volume abaissé pendant les 20 dernières secondes', mj)
time.sleep(6.6)
end = js("(function(){var a=SP_Portable.getAudio(); return JSON.stringify({paused:a.paused, vol:a.volume, sleep:SP_Portable.getSleep(), note:document.querySelector('[data-sp-sleep-note]').textContent});})()")
ej = json.loads(end)
check(ej['sleep'] is None and ej['paused'] is True and abs(ej['vol'] - js("SP_Portable.player.volume")) < 1e-6, 'fondu terminé : lecture en pause + volume restauré', ej)
check('Minuteur terminé' in ej['note'], 'note de fin du minuteur', ej['note'])
# Dépôt réel d'un fichier WAV dans l'onglet Ma musique
js("SP_Portable.media.selected = null; 'ok'")
js("""(function(){
  var bin=atob(%s); var arr=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
  var f=new File([arr],'drop-v13.wav',{type:'audio/wav'});
  var dt=new DataTransfer(); dt.items.add(f);
  var m=document.querySelector('[data-sp-tabpanel="music"]');
  m.dispatchEvent(new DragEvent('dragenter',{bubbles:true,cancelable:true,dataTransfer:dt}));
  m.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
  return 'ok';
})()""" % json.dumps(WAV_B64))
ok2 = wait_for("SP_Portable.media.tracks.length === 2 && !SP_Portable.media.importing", timeout=15)
check(bool(ok2), 'glisser-déposer : 2e morceau importé', js("JSON.stringify(SP_Portable.media.tracks.map(t=>t.title))"))
check('1 fichier importé' in js("document.querySelector('[data-sp-media-hint]').textContent"), 'glisser-déposer : note de confirmation', js("document.querySelector('[data-sp-media-hint]').textContent"))
check(not js("document.querySelector('[data-sp-tabpanel=\"music\"]').classList.contains('sp-drag')"), 'classe sp-drag retirée après dépôt')
# Nettoyage serveur
try:
    lib = api('GET', '/library')
    for t in lib.get('tracks', []):
        if t['id'] not in before_ids:
            api('DELETE', '/track/' + t['id'])
except Exception as e:
    print('  (nettoyage serveur : %s)' % e)
js("SP_Portable.stopLocal(); SP_Portable.setSleepTimer(0); 'ok'")
js("SP_Portable.loadLibrary()", awaitp=True)
time.sleep(0.3)

print('\n[7] Restauration de l\'état d\'origine')
js("(function(){var orig=%s; Object.keys(localStorage).filter(k=>k.indexOf('sp_portable')===0).forEach(k=>localStorage.removeItem(k)); Object.keys(orig).forEach(k=>localStorage.setItem(k,orig[k])); return 'ok';})()" % orig_ls)
js("location.reload(); 'reloading'")
time.sleep(9)
cdp('Page.bringToFront')
time.sleep(1.0)
s = state()
check(js("window.SP_Portable && SP_Portable.version") == '1.5', 'rechargement : v1.5 active')
check(s['background'] == 'soir' and s['accent'] == '#1ed760' and s['wallpaper'] == 'montagne' and s['wallRotate'] is False and s['wallEvery'] == 5 and s['sleepFade'] is True, 'réglages d\'origine restaurés', (s['background'], s['accent'], s['wallpaper'], s['wallRotate'], s['wallEvery'], s['sleepFade']))
check(js("SP_Portable.getPresets().length") == 0 and js("SP_Portable.getPlaylists().playlists.length") == 0, 'préréglages + playlists d\'origine restaurés')
check(js("SP_Portable.media.tracks.length") == 0, 'bibliothèque vide après nettoyage', js("SP_Portable.media.tracks.length"))

print('\nRésultat : %d réussi(s), %d échec(s).' % (passed, failed))
sys.exit(1 if failed else 0)
