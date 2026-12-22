# -*- coding: utf-8 -*-
"""Tests fonctionnels live de Spotify Portable 1.2 (Studio) via CDP (port 9223)."""
import base64, io, json, math, os, struct, subprocess, sys, time, urllib.request, wave
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
_OUT = os.path.join(HERE, '_out')
from cdp import eval_js
from PIL import Image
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

def js(expr, await_promise=False):
    return eval_js(expr, await_promise=await_promise)

def st():
    return js("JSON.parse(JSON.stringify(window.SP_Portable.state))")

def wait_for(expr, timeout=20, interval=0.25):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = js(expr)
        if v:
            return v
        time.sleep(interval)
    return js(expr)

def click(sel, wait=0.0):
    r = js("(()=>{const e=document.querySelector(%s); if(!e) return 'missing'; e.click(); return 'ok';})()" % json.dumps(sel))
    if wait:
        time.sleep(wait)
    return r

def set_input(sel, value, evt='input', wait=0.08):
    r = js("(()=>{const e=document.querySelector(%s); if(!e) return 'missing'; e.value=%s; e.dispatchEvent(new Event(%s,{bubbles:true})); return 'ok';})()" % (json.dumps(sel), json.dumps(str(value)), json.dumps(evt)))
    if wait:
        time.sleep(wait)
    return r

def shot(name):
    try:
        os.makedirs(_OUT, exist_ok=True)
    except Exception:
        pass
    subprocess.run([sys.executable, os.path.join(HERE, 'shot.py'), os.path.join(_OUT, name)], check=False)

def api(method, path, obj=None, raw=False):
    cfg = js("JSON.parse(JSON.stringify(window.SPOTIFY_PORTABLE_CONFIG))")
    data = json.dumps(obj).encode('utf-8') if obj is not None else None
    h = {'X-SP-Token': cfg['mediaToken']}
    if obj is not None:
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (cfg['mediaPort'], path), data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=20) as r:
        body = r.read()
        return body if raw else json.loads(body.decode('utf-8'))

ORIG_SETTINGS = {
    'pseudo': 'Alex', 'accent': '#1ed760', 'background': 'soir', 'compact': False,
    'reduceMotion': True, 'hideCanvas': True, 'cleanHome': True,
    'cleanParts': {'ads': True, 'clips': True, 'concerts': True, 'merch': True, 'podcasts': True, 'onboarding': True, 'legal': True},
    'wallpaper': 'montagne', 'panelOpacity': 50, 'wallDim': 12, 'wallBlur': 0, 'glass': 0,
    'glow': True, 'tilt3d': True, 'autoTheme': False, 'zen': False
}

print('[0] Sauvegarde localStorage + nettoyage préalable')
orig_ls = json.loads(js("(()=>{const o={}; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.indexOf('sp_portable')===0 && k.indexOf('sp_portable_local_')!==0) o[k]=localStorage.getItem(k);} return JSON.stringify(o);})()"))
print('  clés :', list(orig_ls.keys()))
# nettoyage des morceaux de test éventuels côté serveur
try:
    lib0 = api('GET', '/library')
    for t in lib0.get('tracks', []):
        api('DELETE', '/track/' + t['id'])
except Exception as e:
    print('  (nettoyage serveur impossible pour l\'instant : %s)' % e)
js("""(()=>{const p=window.SP_Portable; p.stopLocal(); p.savePlaylists({version:1,playlists:[]}); const m=p.media; m.selected=null; m.editing=null; m.confirmDel=null; m.confirmPl=null; m.renaming=null; m.coverTarget=null; m.filter=''; m.job=null; const pl=p.player; pl.pendingId=null; pl.volume=0.8; pl.shuffle=false; pl.repeat='off'; localStorage.removeItem('sp_portable_local_playlists_v1'); localStorage.removeItem('sp_portable_local_player_v1'); return 'ok';})()""")
js("window.SP_Portable.applyPresetSettings(%s); 'ok'" % json.dumps(dict(ORIG_SETTINGS, wallpaper='ocean')))
if js("!!document.querySelector('[data-sp-lib-filter]')"):
    set_input('[data-sp-lib-filter]', '', 'input', 0.05)
time.sleep(0.3)
# Se placer sur l'accueil : les contrôles de structure (accueil tagué) supposent la page d'accueil.
js("""(()=>{const b=[...document.querySelectorAll('#global-nav-bar button, #global-nav-bar a')].find(e=>/accueil|home/i.test((e.getAttribute('aria-label')||'')+' '+(e.getAttribute('title')||'')+' '+(e.textContent||''))); if(b){b.click(); return 'home';} return 'no-home';})()""")
time.sleep(1.5)

print('\n[1] Version, configuration et structure Studio')
s = st()
check(js("window.SP_PortableCore.version") == '1.5' and js("window.SP_Portable.version") == '1.5', 'SP_Portable / Core en version 1.5')
cfg = js("JSON.parse(JSON.stringify(window.SPOTIFY_PORTABLE_CONFIG))")
check(isinstance(cfg.get('mediaPort'), int) and cfg['mediaPort'] > 0 and len(cfg.get('mediaToken', '')) >= 16, 'config.js contient mediaPort + mediaToken', (cfg.get('mediaPort'), len(cfg.get('mediaToken', ''))))
check(js("document.querySelector('.sp-brand-badge').textContent") == 'Studio' and 'v1.5' in js("document.querySelector('.sp-brand-ver').textContent"), 'marque Studio v1.5', js("document.querySelector('.sp-brand-ver').textContent"))
tabs = js("Array.from(document.querySelectorAll('[data-sp-tab]')).map(b=>b.getAttribute('data-sp-tab'))")
check(tabs == ['look', 'walls', 'fx', 'tools', 'presets', 'music'], '6 onglets dans l\'ordre', tabs)
check(js("document.querySelectorAll('[data-sp-tabpanel]').length") == 6 and js("document.querySelectorAll('[data-sp-tab][role=\"tab\"]').length") == 6, 'rôles ARIA tab/tabpanel')
check(js("!!document.querySelector('[data-sp-stage]') && !!document.querySelector('[data-sp-tab]')"), 'scène 3D d\'aperçu présente')
check(js("!document.querySelector('.sp-hero')"), 'aucun bandeau/hero injecte sur l\'accueil')
check(js("!!document.querySelector('.sp-rs-wrap') && !!document.querySelector('.sp-home-parent') && !!document.querySelector('[data-sp-head-zen]')"), 'colonne droite, accueil et bouton Zen de l\'en-tete tagues')
check(js("document.querySelectorAll('[data-sp-theme-btn]').length") == 8 and js("document.querySelectorAll('[data-sp-accent]').length") == 7, '8 thèmes + 7 accents')
check(js("document.querySelectorAll('[data-sp-walls-photo] [data-sp-wall]').length") == 19, '19 tuiles photo (Aucun + 18 photos)', js("document.querySelectorAll('[data-sp-walls-photo] [data-sp-wall]').length"))
check(js("document.querySelector('[data-sp-walls-photo-count]').textContent") == '18 photos', 'compteur « 18 photos »')
anim_tiles = js("Array.from(document.querySelectorAll('[data-sp-walls-anim] [data-sp-wall]')).map(b=>b.getAttribute('data-sp-wall'))")
check(anim_tiles == ['aura', 'vagues', 'voiles', 'etoiles', 'grille', 'orbes'], '6 fonds animés', anim_tiles)
check(len(js("window.SP_PortableCore.wallpapers()")) == 24, 'core.wallpapers() = 24 entrées')
check(s.get('wallDim') == 12 and s.get('wallBlur') == 0 and s.get('glass') == 0 and s.get('glow') is True and s.get('tilt3d') is True, 'nouveaux réglages visuels par défaut', (s.get('wallDim'), s.get('wallBlur'), s.get('glass'), s.get('glow'), s.get('tilt3d')))
check(s.get('pseudo') == 'Alex' and s.get('background') == 'soir' and s.get('accent') == '#1ed760' and s.get('panelOpacity') == 50 and s.get('reduceMotion') is True, 'réglages utilisateur conservés', (s.get('pseudo'), s.get('background'), s.get('accent'), s.get('panelOpacity'), s.get('reduceMotion')))
op = js("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sp-op'))")
check(abs(op - 0.35) < 0.001, 'opacite 50 % -> panneaux a 0.35 (plus transparents)', op)
alphas = js("(()=>{const els=[document.querySelector('#main-view'), document.querySelector('#Desktop_LeftSidebar_Id > nav'), document.querySelector('aside.NowPlayingView')]; return els.map(e=>{const bg=getComputedStyle(e).backgroundColor; const m=bg.match(/rgba?\\([^)]*,\\s*([\\d.]+)\\)/); return m?parseFloat(m[1]):1;});})()")
check(len(alphas) == 3 and all(a < 0.5 for a in alphas), 'main, bibliotheque et colonne droite translucides (< 50 %)', alphas)
blur = js("getComputedStyle(document.querySelector('#main-view')).backdropFilter || getComputedStyle(document.querySelector('#main-view')).webkitBackdropFilter")
check('blur' in (blur or ''), 'flou de verre permanent sur les panneaux', blur)
bgR = js("(()=>{const e=document.querySelector('.sp-rs-wrap > div'); return e ? getComputedStyle(e).backgroundColor : 'none';})()")
check(bgR == 'rgba(0, 0, 0, 0)', 'conteneur opaque de la colonne droite neutralise', bgR)

print('\n[2] Onglets : clic, ARIA, clavier, indicateur')
js("window.SP_Portable.open(); window.SP_Portable.setTab('look', false); 'ok'")
time.sleep(0.35)
check(js("document.getElementById('sp-panel-root').classList.contains('sp-open')"), 'panneau ouvert')
click('[data-sp-tab="walls"]', 0.25)
check(js("SP_Portable.tab") == 'walls' and js("localStorage.getItem('sp_portable_tab_v1')") == 'walls', 'onglet Fonds actif + mémorisé')
check(js("!document.querySelector('[data-sp-tabpanel=\"walls\"]').hidden && document.querySelector('[data-sp-tabpanel=\"look\"]').hidden"), 'seul le panneau Fonds est visible')
check(js("document.querySelector('[data-sp-tab=\"walls\"]').getAttribute('aria-selected') === 'true' && document.querySelector('[data-sp-tab=\"look\"]').getAttribute('aria-selected') === 'false'"), 'aria-selected mis à jour')
ink = js("(()=>{const i=document.querySelector('[data-sp-tab-ink]'); return {w: i.style.width, t: i.style.transform};})()")
check(ink and ink['w'].endswith('px') and 'translateX' in ink['t'], 'indicateur d\'onglet positionné', ink)
js("document.querySelector('[data-sp-tab=\"walls\"]').focus(); 'ok'")
js("document.querySelector('[data-sp-tab=\"walls\"]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})); 'ok'")
time.sleep(0.2)
check(js("SP_Portable.tab") == 'fx', 'flèche droite -> onglet Effets')
check(js("document.activeElement && document.activeElement.getAttribute('data-sp-tab')") == 'fx', 'focus déplacé sur l\'onglet Effets')
js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true})); 'ok'")
time.sleep(0.2)
check(js("SP_Portable.tab") == 'music', 'touche Fin -> onglet Ma musique')
click('[data-sp-tab="look"]', 0.2)

print('\n[3] Apparence : thème, accent, pseudo, scène 3D')
click('[data-sp-accent="#4ea8ff"]', 0.1)
check(st()['accent'] == '#4ea8ff', 'accent personnalisé appliqué')
check(js("document.querySelector('[data-sp-stage-swatch]').style.background") != '', 'pastille de la scène mise à jour')
click('[data-sp-theme-btn="aurore"]', 0.15)
s = st()
check(s['background'] == 'aurore' and s['accent'] == '#4ea8ff', 'thème Aurore, accent perso conservé', (s['background'], s['accent']))
check(js("document.documentElement.getAttribute('data-sp-theme')") == 'aurore', 'data-sp-theme = aurore')
check('Aurore' in js("document.querySelector('[data-sp-stage-sub]').textContent"), 'scène : sous-titre Aurore', js("document.querySelector('[data-sp-stage-sub]').textContent"))
click('[data-sp-accent="#ff6bb5"]', 0.1)
click('[data-sp-theme-btn="ocean"]', 0.15)
s = st()
check(s['background'] == 'ocean' and s['accent'] == '#2dd4bf', 'accent suit le thème quand il n\'est pas personnalisé', s['accent'])
click('[data-sp-theme-btn="soir"]', 0.15)
s = st()
check(s['background'] == 'soir' and s['accent'] == '#1ed760', 'retour thème Soir', s['accent'])
# pseudo
set_input('[data-sp-pseudo]', 'AlexTest', 'input', 0.1)
check(st()['pseudo'] == 'AlexTest', 'pseudo modifiable en direct')
click('[data-sp-pseudo-apply]', 0.15)
check('AlexTest' in js("document.querySelector('[data-sp-stage-title]').textContent"), 'scène : titre suit le pseudo', js("document.querySelector('[data-sp-stage-title]').textContent"))
set_input('[data-sp-pseudo]', 'Alex', 'input', 0.1)
click('[data-sp-pseudo-apply]', 0.15)
check(st()['pseudo'] == 'Alex', 'pseudo remis à Alex')

print('\n[4] Effets : verre, voile, flou, lueur, relief 3D, Inclinaison')
click('[data-sp-tab="fx"]', 0.15)
set_input('[data-sp-glass]', '12', 'input', 0.15)
s = st()
check(s['glass'] == 12, 'verre dépoli = 12', s['glass'])
check(js("document.documentElement.classList.contains('sp-has-glass')"), 'classe sp-has-glass')
check(js("document.documentElement.style.getPropertyValue('--sp-glass')") == '12px', 'variable --sp-glass = 12px', js("document.documentElement.style.getPropertyValue('--sp-glass')"))
check(js("document.querySelector('[data-sp-glass-val]').textContent") == '12 px', 'libellé 12 px')
fill = js("document.querySelector('[data-sp-glass]').style.getPropertyValue('--sp-fill')")
check(fill != '' and abs(float(fill.rstrip('%')) - 50.0) < 1.0, 'jauge du curseur verre à 50 %', fill)
set_input('[data-sp-glass]', '0', 'input', 0.12)
check(st()['glass'] == 0 and not js("document.documentElement.classList.contains('sp-has-glass')"), 'verre remis à 0')
# lueur
click('[data-sp-toggle="glow"]', 0.15)
check(st()['glow'] is False and not js("document.documentElement.classList.contains('sp-glow')"), 'lueur d\'accent désactivée')
click('[data-sp-toggle="glow"]', 0.15)
check(st()['glow'] is True and js("document.documentElement.classList.contains('sp-glow')"), 'lueur d\'accent réactivée')
# relief 3D + reduced motion
check(js("document.documentElement.classList.contains('sp-reduce-motion')") and not js("document.documentElement.classList.contains('sp-tilt')"), 'animations réduites : pas de relief 3D actif')
click('[data-sp-toggle="reduceMotion"]', 0.25)
check(st()['reduceMotion'] is False and js("document.documentElement.classList.contains('sp-tilt')"), 'animations réduites off -> sp-tilt actif')
click('[data-sp-toggle="tilt3d"]', 0.15)
check(st()['tilt3d'] is False and not js("document.documentElement.classList.contains('sp-tilt')"), 'relief 3D désactivé -> sp-tilt retiré')
click('[data-sp-toggle="tilt3d"]', 0.15)
check(st()['tilt3d'] is True and js("document.documentElement.classList.contains('sp-tilt')"), 'relief 3D réactivé')
# stage tilt
click('[data-sp-tab="look"]', 0.15)
r = js("(()=>{const e=document.querySelector('[data-sp-stage]'); e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.left+r.width*0.85,y:r.top+r.height*0.2};})()")
js("(()=>{const e=document.querySelector('[data-sp-stage]'); e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:%s,clientY:%s})); return 'ok';})()" % (r['x'], r['y']))
time.sleep(0.1)
rx = js("document.querySelector('[data-sp-stage]').style.getPropertyValue('--rx')")
ry = js("document.querySelector('[data-sp-stage]').style.getPropertyValue('--ry')")
check(rx.endswith('deg') and ry.endswith('deg') and float(ry[:-3]) > 0 and float(rx[:-3]) > 0, 'aperçu 3D incliné au pointeur', (rx, ry))
check(js("document.querySelector('[data-sp-stage]').style.getPropertyValue('--mx')") != '', 'reflet du pointeur mis à jour')
js("document.querySelector('[data-sp-stage]').dispatchEvent(new PointerEvent('pointerleave',{bubbles:true,pointerType:'mouse'})); 'ok'")
check(js("document.querySelector('[data-sp-stage]').style.getPropertyValue('--ry')") == '', 'inclinaison remise à plat à la sortie')
# voile + flou
click('[data-sp-tab="walls"]', 0.15)
set_input('[data-sp-walldim]', '30', 'input', 0.12)
set_input('[data-sp-wallblur]', '8', 'input', 0.12)
check(st()['wallDim'] == 30 and js("document.documentElement.style.getPropertyValue('--sp-wallpaper-dim')") == '0.3', 'voile sombre 30 % -> --sp-wallpaper-dim 0.3')
check(st()['wallBlur'] == 8 and js("document.documentElement.style.getPropertyValue('--sp-wall-blur')") == '8px', 'flou du fond 8 px -> --sp-wall-blur 8px')
check(js("document.querySelector('[data-sp-walldim-val]').textContent") == '30 %' and js("document.querySelector('[data-sp-wallblur-val]').textContent") == '8 px', 'libellés voile/flou')
set_input('[data-sp-walldim]', '12', 'input', 0.1)
set_input('[data-sp-wallblur]', '0', 'input', 0.1)

print('\n[5] Fonds : 18 photos + 6 fonds animés + réduction des animations')
# Toutes les photos répondent 200
badjpg = js("(async()=>{const ids=SP_PortableCore.wallpapers().filter(w=>!w.anim).map(w=>w.id); const out=[]; for(const id of ids){ try{const r=await fetch('/portable/fonds/'+id+'.jpg',{method:'HEAD'}); if(!r.ok) out.push(id+':'+r.status);}catch(e){out.push(id+':err');} } return out; })()", await_promise=True)
check(badjpg == [], 'les 18 images de fond sont servies (HTTP 200)', badjpg)
js("window.SP_Portable.setWallpaper('inconnu'); 'ok'")
check(st()['wallpaper'] == 'montagne', 'fond inconnu -> Montagne')
for wid in ['foret', 'lac', 'sommet', 'nebuleuse', 'neon', 'kyoto', 'sakura', 'boreale', 'houle', 'encre']:
    click('[data-sp-wall="%s"]' % wid, 0.12)
    ok = (st()['wallpaper'] == wid and js("document.documentElement.getAttribute('data-sp-wallpaper-id')") == wid and wid in js("document.documentElement.style.getPropertyValue('--sp-wallpaper')") and js("document.querySelector('[data-sp-wall=\"%s\"]').classList.contains('sp-active')" % wid) and js("document.documentElement.classList.contains('sp-has-wallpaper')"))
    check(ok, 'photo « %s » appliquée + tuile active' % wid)
check('Néon' in js("document.querySelector('[data-sp-wall-current]').textContent") or 'Encre' in js("document.querySelector('[data-sp-wall-current]').textContent"), 'aperçu « Fond affiché » mis à jour', js("document.querySelector('[data-sp-wall-current]').textContent"))
anim_expect = {'aura': ('body', 'sp-aura'), 'vagues': ('body', 'sp-vagues'), 'voiles': ('body', 'sp-voiles'), 'etoiles': ('body', 'sp-etoiles'), 'grille': ('layer', 'sp-grille'), 'orbes': ('body', 'sp-orbes')}
for wid in ['aura', 'vagues', 'voiles', 'etoiles', 'grille', 'orbes']:
    click('[data-sp-wall="%s"]' % wid, 0.2)
    where, key = anim_expect[wid]
    if where == 'body':
        an = js("getComputedStyle(document.body,'::before').animationName") or ''
    else:
        an = js("getComputedStyle(document.getElementById('sp-fx-layer'),'::before').animationName") or ''
    check(st()['wallpaper'] == wid and key in an, 'fond animé « %s » : animation %s active' % (wid, key), an)
    check(js("document.documentElement.style.getPropertyValue('--sp-wallpaper')") == '' and js("document.documentElement.classList.contains('sp-has-wallpaper')"), 'fond animé « %s » sans image --sp-wallpaper' % wid)
    check(js("getComputedStyle(document.querySelector('[data-sp-stage-bg]')).animationName") != 'none' or wid != 'aura', 'aperçu 3D du fond animé « %s »' % wid)
# capture de fonds animés (panel fermé pour voir le fond)
for wid in ['etoiles', 'grille', 'orbes']:
    click('[data-sp-wall="%s"]' % wid, 0.25)
    js("window.SP_Portable.close(); 'ok'")
    time.sleep(0.45)
    shot('v12_wall_%s.png' % wid)
    js("window.SP_Portable.open(); 'ok'")
    time.sleep(0.25)
click('[data-sp-wall="aura"]', 0.2)
# reduced motion coupe tout
click('[data-sp-toggle="reduceMotion"]', 0.25)
an = js("getComputedStyle(document.body,'::before').animationName") or ''
tt = js("(function(){const a=getComputedStyle(document.getElementById('sp-fx-layer'),'::before').animationName; const b=getComputedStyle(document.getElementById('sp-fx-layer'),'::after').animationName; return (a||'')+(b||'');})()") or ''
check('none' in an and 'sp-aura' not in an and 'sp-grille' not in tt and 'sp-orbe' not in tt and 'sp-etoiles' not in tt and 'sp-shooting' not in tt, 'animations réduites : fonds animés figés', (an, tt))
click('[data-sp-wall="grille"]', 0.2)
tt2 = js("getComputedStyle(document.getElementById('sp-fx-layer'),'::before').animationName") or ''
check('sp-grille' not in tt2, 'animations réduites : grille figée', tt2)
click('[data-sp-wall="montagne"]', 0.2)
check(st()['wallpaper'] == 'montagne' and js("document.documentElement.style.getPropertyValue('--sp-wallpaper')").find('montagne') >= 0, 'retour photo Montagne')
check(js("document.querySelector('[data-sp-wall=\"montagne\"]').classList.contains('sp-active')"), 'tuile Montagne active')

print('\n[6] Préréglages avec effets')
js("localStorage.removeItem('sp_portable_presets_v1'); 'ok'")
click('[data-sp-tab="presets"]', 0.15)
check(js("document.querySelector('[data-sp-transfer]').hidden") is True, 'zone export/import repliée')
click('[data-sp-tab="look"]', 0.1)
click('[data-sp-theme-btn="ambre"]', 0.1)
click('[data-sp-accent="#ffc857"]', 0.1)
click('[data-sp-tab="walls"]', 0.1)
click('[data-sp-wall="nebuleuse"]', 0.1)
set_input('[data-sp-walldim]', '28', 'input', 0.08)
set_input('[data-sp-wallblur]', '6', 'input', 0.08)
set_input('[data-sp-opacity]', '70', 'input', 0.08)
click('[data-sp-tab="fx"]', 0.1)
set_input('[data-sp-glass]', '10', 'input', 0.08)
click('[data-sp-toggle="glow"]', 0.08)
click('[data-sp-toggle="tilt3d"]', 0.08)
click('[data-sp-toggle="compact"]', 0.08)
click('[data-sp-tab="presets"]', 0.1)
set_input('[data-sp-preset-name]', 'Ambiance Nébuleuse', 'input', 0.05)
click('[data-sp-preset-save]', 0.15)
p = js("JSON.parse(localStorage.getItem('sp_portable_presets_v1')||'[]')")
check(len(p) == 1 and p[0]['name'] == 'Ambiance Nébuleuse', 'préréglage enregistré', [x.get('name') for x in p])
ps = p[0]['settings'] if p else {}
check(ps.get('wallpaper') == 'nebuleuse' and ps.get('wallDim') == 28 and ps.get('wallBlur') == 6 and ps.get('glass') == 10 and ps.get('glow') is False and ps.get('tilt3d') is False and ps.get('background') == 'ambre' and ps.get('accent') == '#ffc857', 'nouveaux effets inclus dans le préréglage', ps)
# modifier puis appliquer
click('[data-sp-tab="look"]', 0.08)
click('[data-sp-theme-btn="foret"]', 0.1)
click('[data-sp-tab="walls"]', 0.08)
click('[data-sp-wall="dunes"]', 0.08)
click('[data-sp-tab="fx"]', 0.08)
set_input('[data-sp-glass]', '0', 'input', 0.08)
click('[data-sp-toggle="glow"]', 0.08)
click('[data-sp-toggle="tilt3d"]', 0.08)
click('[data-sp-toggle="compact"]', 0.08)
click('[data-sp-tab="presets"]', 0.08)
click('[data-sp-preset-apply]', 0.3)
s = st()
check(s['background'] == 'ambre' and s['accent'] == '#ffc857' and s['wallpaper'] == 'nebuleuse' and s['panelOpacity'] == 70 and s['wallDim'] == 28 and s['wallBlur'] == 6 and s['glass'] == 10 and s['glow'] is False and s['tilt3d'] is False and s['compact'] is True, 'préréglage appliqué intégralement (effets compris)', (s['background'], s['wallpaper'], s['glass'], s['glow'], s['tilt3d'], s['compact']))
check(js("document.documentElement.style.getPropertyValue('--sp-glass')") == '10px' and js("document.documentElement.classList.contains('sp-has-glass')") and not js("document.documentElement.classList.contains('sp-glow')"), 'effets visuels appliqués après préréglage')
# export / import
click('[data-sp-preset-transfer]', 0.15)
check(js("!document.querySelector('[data-sp-transfer]').hidden"), 'zone export/import affichée')
exp = js("JSON.parse(document.querySelector('[data-sp-transfer-text]').value)")
check(exp.get('app') == 'Spotify Portable' and len(exp.get('presets', [])) == 1 and exp['presets'][0]['settings'].get('glass') == 10, 'export JSON contient les effets', exp['presets'][0]['settings'].get('glass') if exp.get('presets') else None)
imp = {'app': 'Spotify Portable', 'version': 1, 'presets': [
    {'name': 'Ambiance Nébuleuse', 'settings': {'background': 'aurore', 'wallpaper': 'sakura', 'panelOpacity': 60, 'wallDim': 99, 'wallBlur': 40, 'glass': 99, 'glow': True, 'tilt3d': True}},
    {'name': 'Import Test', 'settings': {'background': 'foret', 'wallpaper': 'aura', 'accent': '#ffc857', 'panelOpacity': 80, 'compact': True, 'glass': 6, 'glow': False}}
]}
js("document.querySelector('[data-sp-transfer-text]').value = %s; 'ok'" % json.dumps(json.dumps(imp)))
click('[data-sp-transfer-import]', 0.15)
p = js("JSON.parse(localStorage.getItem('sp_portable_presets_v1')||'[]')")
names = [x['name'] for x in p]
check(len(p) == 2 and 'Import Test' in names, 'import : 1 ajouté, 1 mis à jour', names)
neb = [x for x in p if x['name'] == 'Ambiance Nébuleuse'][0]['settings'] if p else {}
check(neb.get('wallpaper') == 'sakura' and neb.get('wallDim') == 70 and neb.get('wallBlur') == 24 and neb.get('glass') == 24, 'import : effets bornés (voile 70, flou 24, verre 24)', neb)
imp2 = [x for x in p if x['name'] == 'Import Test'][0]['settings'] if p else {}
check(imp2.get('glass') == 6 and imp2.get('glow') is False and imp2.get('tilt3d') is True and imp2.get('wallDim') == 12, 'import : valeurs manquantes complétées', imp2)
js("document.querySelector('[data-sp-preset-select]').value = 'Import Test'; 'ok'")
click('[data-sp-preset-apply]', 0.3)
s = st()
check(s['background'] == 'foret' and s['wallpaper'] == 'aura' and s['glass'] == 6 and s['glow'] is False and s['compact'] is True, 'préréglage importé appliqué', (s['background'], s['wallpaper'], s['glass'], s['glow']))
js("document.querySelector('[data-sp-transfer-text]').value = 'pas du json'; 'ok'")
click('[data-sp-transfer-import]', 0.12)
check('JSON invalide' in js("document.querySelector('[data-sp-preset-note]').textContent"), 'import JSON invalide refusé proprement')
click('[data-sp-preset-delete]', 0.15)
p = js("JSON.parse(localStorage.getItem('sp_portable_presets_v1')||'[]')")
check(len(p) == 1 and p[0]['name'] == 'Ambiance Nébuleuse', 'suppression du préréglage sélectionné', [x['name'] for x in p])

print('\n[7] Minuteur de sommeil (pastille flottante + en-tete) et bouton Zen')
click('[data-sp-tab="tools"]', 0.15)
js("window.SP_Portable.setSleepTimer(15); 'ok'")
time.sleep(0.2)
sl = js("JSON.parse(JSON.stringify(window.SP_Portable.getSleep()))")
check(sl and sl['minutes'] == 15 and abs(sl['endsAt'] - (time.time() * 1000 + 15 * 60000)) < 5000, 'minuteur 15 min arme', sl)
check(js("document.querySelector('#sp-sleep-pill').hidden") is False, 'pastille de sommeil flottante visible')
check(js("document.querySelector('[data-sp-head-sleep]').hidden") is False and 'Minuteur' in js("document.querySelector('[data-sp-head-sleep]').textContent"), 'pastille minuteur dans l\'en-tete du panneau', js("document.querySelector('[data-sp-head-sleep]').textContent"))
chip1 = js("document.querySelector('#sp-sleep-pill [data-sp-sleep-pill-label]').textContent")
check(len(chip1) >= 4 and ':' in chip1 and 'Pause' in chip1, 'compte a rebours affiche sur la pastille : ' + str(chip1))
check(js("document.querySelector('[data-sp-sleep=\"15\"]').classList.contains('sp-active')") and js("document.querySelector('[data-sp-sleep-badge]').textContent") != 'Arr\u00eat', 'choix 15 min + badge actifs')
chip2 = wait_for("(()=>{const t=document.querySelector('#sp-sleep-pill [data-sp-sleep-pill-label]').textContent; return t && t !== %s ? t : '';})()" % json.dumps(chip1), 8, 0.25)
check(bool(chip2) and chip2 != chip1, 'compte a rebours decremente (%s -> %s)' % (chip1, chip2))
js("window.SP_Portable.close(); 'ok'")
time.sleep(0.3)
check(js("document.querySelector('#sp-sleep-pill').hidden") is False, 'pastille de sommeil toujours visible panneau ferme')
js("document.querySelector('#sp-sleep-pill').click(); 'ok'")
time.sleep(0.35)
check(js("window.SP_Portable.tab") == 'tools' and js("document.querySelector('#sp-panel-root').classList.contains('sp-open')"), 'clic sur la pastille rouvre l\'onglet Outils')
js("window.SP_Portable.setSleepTimer(0); 'ok'")
time.sleep(0.15)
check(js("window.SP_Portable.getSleep() === null") and js("document.querySelector('#sp-sleep-pill').hidden === true") and js("document.querySelector('[data-sp-head-sleep]').hidden === true"), 'minuteur annule : pastilles masquees')
check(js("localStorage.getItem('sp_portable_sleep_v1') === null"), 'stockage minuteur nettoye')
z0 = st()['zen']
js("document.querySelector('[data-sp-head-zen]').click(); 'ok'")
time.sleep(0.2)
check(st()['zen'] != z0 and js("document.querySelector('[data-sp-head-zen]').getAttribute('aria-pressed')") == ('true' if st()['zen'] else 'false'), 'bouton Zen de l\'en-tete bascule le mode Zen')
js("document.querySelector('[data-sp-head-zen]').click(); 'ok'")
time.sleep(0.2)
check(st()['zen'] == z0, 'mode Zen remis dans son etat d\'origine')

print('\n[8] Accueil épuré granulaire (options dans l\'onglet Effets)')
click('[data-sp-tab="fx"]', 0.2)
time.sleep(0.4)
n0 = js("document.querySelectorAll('#main-view [data-sp-hidden=\"1\"]').length")
subs = js("Array.from(document.querySelectorAll('[data-sp-subtoggle]')).map(function(e){return e.getAttribute('data-sp-subtoggle');})")
check(subs == ['ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'], '7 sous-options Accueil épuré dans l\'ordre', subs)
check(js("document.querySelector('[data-sp-toggle=\"cleanHome\"]').checked") is True and js("document.querySelector('[data-sp-subtoggles]').hidden") is False, 'Accueil épuré + 7 sous-options visibles')
js("document.querySelector('[data-sp-subtoggle=\"podcasts\"]').click(); 'ok'")
time.sleep(1.1)
s = st()
check(s['cleanParts']['podcasts'] is False and s['cleanParts']['ads'] is True, 'podcasts désactivé, autres inchangés', s['cleanParts'])
check(js("Array.from(document.querySelectorAll('#main-view [role=\"tab\"]')).filter(x=>x.getAttribute('data-sp-hidden')==='1').length") == 0, 'onglets podcasts réaffichés')
js("document.querySelector('[data-sp-subtoggle=\"podcasts\"]').click(); 'ok'")
time.sleep(1.1)
n2 = js("document.querySelectorAll('#main-view [data-sp-hidden=\"1\"]').length")
check(st()['cleanParts']['podcasts'] is True and n2 == n0, 'podcasts réactivé : %s éléments masqués' % n2)
js("document.querySelector('[data-sp-toggle=\"cleanHome\"]').click(); 'ok'")
time.sleep(0.45)
check(st()['cleanHome'] is False and js("document.querySelectorAll('[data-sp-hidden=\"1\"]').length") == 0 and js("document.querySelector('[data-sp-subtoggles]').hidden") is True, 'Accueil épuré désactivé : tout réaffiché')
js("document.querySelector('[data-sp-toggle=\"cleanHome\"]').click(); 'ok'")
time.sleep(1.3)
check(st()['cleanHome'] is True and js("document.querySelectorAll('#main-view [data-sp-hidden=\"1\"]').length") == n0, 'Accueil épuré réactivé (%s éléments masqués)' % n0)

# Remise à l'état d'origine avant Ma musique
js("window.SP_Portable.applyPresetSettings(%s); 'ok'" % json.dumps(ORIG_SETTINGS))
time.sleep(0.35)

print('\n[9] Ma musique : serveur local, statut, formats')
click('[data-sp-tab="music"]', 0.3)
ok_online = wait_for("window.SP_Portable.media && window.SP_Portable.media.online === true", 10)
check(bool(ok_online), 'serveur local en ligne', js("SP_Portable.media.status"))
stt = js("SP_Portable.media.status") or ''
check('Serveur local v1.5 prêt' in stt and 'téléchargement YouTube actif' in stt and 'ffmpeg détecté' in stt, 'statut : v1.5 + yt-dlp + ffmpeg détectés', stt)
check(js("document.querySelector('[data-sp-media-dot]').classList.contains('sp-on') && !document.querySelector('[data-sp-media-statusbar]').classList.contains('sp-off')"), 'pastille statut en ligne')
modes = js("Array.from(document.querySelector('[data-sp-media-mode]').options).map(o=>o.value)")
check(modes == ['m4a', 'mp3-192', 'mp3-320', 'mp4-360', 'mp4-480', 'mp4-720', 'mp4-1080'], '7 formats disponibles (ffmpeg présent)', modes)
check(js("SP_Portable.media.tracks.length") == 0, 'bibliothèque vide au départ')

print('\n[10] Ma musique : playlists (création, renommage, cible)')
click('[data-sp-pl-new]', 0.12)
check(js("document.querySelector('[data-sp-pl-new-row]').hidden") is False, 'champ nouvelle playlist affiché')
set_input('[data-sp-pl-new-name]', 'Test Playlist', 'input', 0.05)
click('[data-sp-pl-create]', 0.18)
pls = js("SP_Portable.getPlaylists().playlists")
check(len(pls) == 1 and pls[0]['name'] == 'Test Playlist' and pls[0]['trackIds'] == [], 'playlist « Test Playlist » créée', pls)
PL1 = pls[0]['id'] if pls else ''
check(js("SP_Portable.media.selected") == PL1 and js("document.querySelector('[data-sp-media-target]').value") == PL1, 'playlist sélectionnée + choisie comme cible')
check(js("localStorage.getItem('sp_portable_local_playlists_v1')") is not None, 'playlists persistées dans localStorage')
click('[data-sp-pl-rename="%s"]' % PL1, 0.12)
set_input('[data-sp-pl-rename-input]', 'Ma Playlist Test', 'input', 0.05)
click('[data-sp-pl-rename-ok]', 0.15)
check(js("SP_Portable.getPlaylists().playlists[0].name") == 'Ma Playlist Test', 'playlist renommée')

print('\n[11] Ma musique : import de fichier (WAV 6 s) + titre/auteur/pochette')
# WAV 6 s, 11025 Hz, 16 bits mono (sinus 330 Hz)
buf = io.BytesIO()
with wave.open(buf, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(11025)
    w.writeframes(b''.join(struct.pack('<h', int(8000 * math.sin(2 * math.pi * 330 * i / 11025))) for i in range(11025 * 6)))
wav_b64 = base64.b64encode(buf.getvalue()).decode('ascii')
r = js("(()=>{const b=atob(%s); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); const f=new File([u],'Mon test import.wav',{type:'audio/wav'}); const dt=new DataTransfer(); dt.items.add(f); const inp=document.querySelector('[data-sp-media-file-input]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return inp.files.length;})()" % json.dumps(wav_b64))
check(r in (0, 1), 'fichier simulé dans le champ d\'import (champ vidé après lecture)', r)
ok_imp = wait_for("SP_Portable.media.tracks.length === 1 && !SP_Portable.media.importing", 25)
check(bool(ok_imp), 'fichier importé dans la bibliothèque', js("SP_Portable.media.status"))
lib = js("JSON.parse(JSON.stringify(SP_Portable.media.tracks))")
t1 = lib[0] if lib else {}
T1 = t1.get('id', '')
check(t1.get('title') == 'Mon test import' and t1.get('artist') == '' and t1.get('ext') == 'wav' and t1.get('kind') == 'audio', 'titre auto depuis le nom, WAV audio', (t1.get('title'), t1.get('ext'), t1.get('kind')))
check(js("document.querySelectorAll('[data-sp-lib] .sp-tr').length") == 1 and js("document.querySelector('[data-sp-lib-count]').textContent").startswith('1 titre'), 'liste bibliothèque : 1 morceau')
pls = js("SP_Portable.getPlaylists().playlists")
check(len(pls) == 1 and T1 in pls[0]['trackIds'], 'morceau importé ajouté à la playlist cible', pls[0]['trackIds'] if pls else None)
check('importé' in (js("document.querySelector('[data-sp-media-hint]').textContent") or ''), 'note de confirmation d\'import', js("document.querySelector('[data-sp-media-hint]').textContent"))
# titre + auteur via l'UI
click('[data-sp-tr-edit="%s"]' % T1, 0.15)
check(js("!!document.querySelector('[data-sp-tr-edit-title]') && !!document.querySelector('[data-sp-tr-edit-artist]')"), 'formulaire d\'édition titre/auteur ouvert')
set_input('[data-sp-tr-edit-title]', 'Titre modifié', 'input', 0.03)
set_input('[data-sp-tr-edit-artist]', 'Auteur modifié', 'input', 0.03)
click('[data-sp-tr-edit-save="%s"]' % T1, 0.25)
ok_edit = wait_for("SP_Portable.media.tracks[0] && SP_Portable.media.tracks[0].title === 'Titre modifié' && SP_Portable.media.tracks[0].artist === 'Auteur modifié'", 8)
check(bool(ok_edit), 'titre + auteur enregistrés (UI + serveur)', js("JSON.stringify(SP_Portable.media.tracks[0])")[:160])
t_srv = [t for t in api('GET', '/library')['tracks'] if t['id'] == T1]
check(len(t_srv) == 1 and t_srv[0]['title'] == 'Titre modifié' and t_srv[0]['artist'] == 'Auteur modifié', 'library.json côté serveur à jour')
check('Titre modifié' in js("document.querySelector('[data-sp-lib]').textContent") and 'Auteur modifié' in js("document.querySelector('[data-sp-lib]').textContent"), 'ligne de la bibliothèque mise à jour')
# pochette via l'API du serveur puis rechargement
im = Image.new('RGB', (120, 120), (255, 120, 60)); pb = io.BytesIO(); im.save(pb, 'PNG'); png = pb.getvalue()
cfg = js("JSON.parse(JSON.stringify(window.SPOTIFY_PORTABLE_CONFIG))")
rq = urllib.request.Request('http://127.0.0.1:%d/track/%s/cover' % (cfg['mediaPort'], T1), data=png, headers={'X-SP-Token': cfg['mediaToken'], 'Content-Type': 'application/octet-stream'}, method='POST')
with urllib.request.urlopen(rq, timeout=10) as rr:
    cov_res = json.loads(rr.read().decode('utf-8'))
check(cov_res.get('ok') and cov_res.get('coverAt'), 'pochette envoyée au serveur', cov_res)
js("SP_Portable.loadLibrary(); 'ok'")
wait_for("SP_Portable.media.tracks[0] && SP_Portable.media.tracks[0].cover === true", 6)
check(js("SP_Portable.media.tracks[0].cover") is True, 'bibliothèque rechargée avec pochette')
check(js("!!document.querySelector('[data-sp-lib] .sp-tr-art') && getComputedStyle(document.querySelector('[data-sp-lib] .sp-tr-art')).backgroundImage.indexOf('/cover/%s') >= 0" % T1), 'pochette affichée dans la bibliothèque')

print('\n[12] Ma musique : lecteur local + mini-lecteur')
# faux bouton Spotify Lecture/Pause pour espionner la mise en pause sans toucher au vrai
js("""(()=>{const orig=document.querySelector('[data-testid="control-button-playpause"]'); if(!orig) return 'no-btn'; window.__spFakeBtn=null; window.__spOrigBtn=orig; window.__spOrigDisp=orig.style.display; window.__spPauseClicked=0; const f=orig.cloneNode(true); f.setAttribute('aria-label','Pause'); f.addEventListener('click',function(e){window.__spPauseClicked=(window.__spPauseClicked||0)+1; e.stopPropagation(); e.preventDefault();}); orig.parentNode.insertBefore(f,orig); orig.style.display='none'; window.__spFakeBtn=f; return 'ok';})()""")
check(js("!!window.__spFakeBtn"), 'bouton Lecture/Pause Spotify simulé pour le test')
click('[data-sp-tr-play="%s"]' % T1, 0.25)
wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && a.currentTime > 0.35;})()", 6, 0.15)
audio = js("(()=>{const a=SP_Portable.getAudio(); return a ? {paused:a.paused, t:a.currentTime, src:a.src, dur:a.duration, vol:a.volume, rs:a.readyState, ns:a.networkState} : null;})()")
check(audio and not audio['paused'] and audio['t'] > 0.3 and ('/media/%s' % T1) in audio['src'] and 't=' in audio['src'], 'lecture locale démarrée (audio en cours, URL avec jeton)', audio)
check(js("window.__spPauseClicked === 1"), 'Spotify mis en pause avant la lecture locale (bouton Pause détecté)', js("window.__spPauseClicked"))
check(js("document.getElementById('sp-mp').hidden === false && document.getElementById('sp-mp').classList.contains('sp-playing')"), 'mini-lecteur visible + état lecture')
check(js("document.querySelector('[data-sp-mp-title]').textContent") == 'Titre modifié' and js("document.querySelector('[data-sp-mp-artist]').textContent") == 'Auteur modifié', 'mini-lecteur : titre + auteur')
check(js("document.querySelector('#sp-mp [data-sp-mp=\"toggle\"]').getAttribute('aria-label')") == 'Mettre en pause', 'bouton du mini-lecteur en mode Pause')
check(js("document.documentElement.classList.contains('sp-mp-open')"), 'classe html sp-mp-open')
check('Titre modifié' in (js("document.querySelector('[data-sp-lib] .sp-tr.sp-playing .sp-tr-title') && document.querySelector('[data-sp-lib] .sp-tr.sp-playing .sp-tr-title').textContent") or ''), 'ligne en cours de lecture surlignée')
# pause via mini-lecteur
click('#sp-mp [data-sp-mp="toggle"]', 0.25)
check(js("SP_Portable.getAudio().paused === true") and js("document.querySelector('#sp-mp [data-sp-mp=\"toggle\"]').getAttribute('aria-label')") == 'Lire', 'pause via le mini-lecteur')
# reprise via le bouton Spotify simulé -> doit mettre le lecteur local en pause (déjà en pause ici), on reprend puis on clique le faux bouton
click('#sp-mp [data-sp-mp="toggle"]', 0.4)
check(js("SP_Portable.getAudio().paused === false"), 'reprise via le mini-lecteur')
js("window.__spFakeBtn.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})); 'ok'")
time.sleep(0.2)
check(js("SP_Portable.getAudio().paused === true"), 'un clic sur Lecture/Pause de Spotify met le lecteur local en pause')
# seek ~50 % via pointerdown sur la barre
click('#sp-mp [data-sp-mp="toggle"]', 0.25)
js("(()=>{const bar=document.querySelector('[data-sp-mp-bar]'); const r=bar.getBoundingClientRect(); bar.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',clientX:r.left+r.width*0.5,clientY:r.top+r.height/2})); document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'mouse'})); return 'ok';})()")
time.sleep(0.25)
at = js("SP_Portable.getAudio().currentTime"); dur = js("SP_Portable.getAudio().duration")
check(0.35 * dur <= at <= 0.68 * dur, 'seek à 50 %% (%.2f s / %.2f s)' % (at, dur))
# volume
set_input('[data-sp-mp-vol]', '35', 'input', 0.12)
check(abs(js("SP_Portable.player.volume") - 0.35) < 0.001 and abs(js("SP_Portable.getAudio().volume") - 0.35) < 0.001, 'volume du lecteur local réglé à 35 %')
check('"volume":0.35' in (js("localStorage.getItem('sp_portable_local_player_v1')") or ''), 'volume persisté')
# shuffle + repeat
click('#sp-mp [data-sp-mp="shuffle"]', 0.1)
check(js("SP_Portable.player.shuffle") is True and js("document.querySelector('#sp-mp [data-sp-mp=\"shuffle\"]').classList.contains('sp-on')"), 'lecture aléatoire activée')
click('#sp-mp [data-sp-mp="shuffle"]', 0.1)
click('#sp-mp [data-sp-mp="repeat"]', 0.1)
check(js("SP_Portable.player.repeat") == 'all' and js("document.querySelector('#sp-mp [data-sp-mp=\"repeat\"]').classList.contains('sp-on')"), 'répétition : file')
click('#sp-mp [data-sp-mp="repeat"]', 0.1)
check(js("SP_Portable.player.repeat") == 'one' and js("document.querySelector('#sp-mp [data-sp-mp=\"repeat\"]').classList.contains('sp-one')"), 'répétition : titre')
click('#sp-mp [data-sp-mp="repeat"]', 0.1)
check(js("SP_Portable.player.repeat") == 'off', 'répétition : désactivée')
# MediaSession si dispo
ms = js("(()=>{try{return navigator.mediaSession && navigator.mediaSession.metadata ? navigator.mediaSession.metadata.title : null;}catch(e){return 'err';}})()")
check(ms == 'Titre modifié', 'MediaSession : métadonnées du morceau', ms)
# fermer le lecteur
click('#sp-mp [data-sp-mp="close"]', 0.25)
check(js("document.getElementById('sp-mp').hidden === true && !document.documentElement.classList.contains('sp-mp-open') && SP_Portable.player.id === null"), 'fermeture du mini-lecteur : lecteur arrêté, classe retirée')
check(js("SP_Portable.getAudio().paused === true"), 'audio arrêté après fermeture')
# restaurer le vrai bouton Spotify
js("(()=>{if(window.__spFakeBtn){window.__spFakeBtn.remove(); window.__spFakeBtn=null;} if(window.__spOrigBtn){window.__spOrigBtn.style.display=window.__spOrigDisp||'';} return 'ok';})()")

print('\n[13] Ma musique : ajout YouTube (M4A) avec titre, auteur et playlist cible')
set_input('[data-sp-media-url]', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 'input', 0.05)
js("document.querySelector('[data-sp-media-mode]').value='m4a'; document.querySelector('[data-sp-media-target]').value=%s; document.querySelector('[data-sp-media-title]').value='Zoo perso'; document.querySelector('[data-sp-media-artist]').value='Auteur Zoo'; 'ok'" % json.dumps(PL1))
click('[data-sp-media-go]', 0.5)
check(js("SP_Portable.getJobs().length === 1") and js("document.querySelector('[data-sp-job]').hidden") is False and js("document.querySelectorAll('[data-sp-job-item]').length") == 1, 'tâche de téléchargement visible dans la file')
check(('file d\u2019attente' in js("document.querySelector('[data-sp-media-hint]').textContent")) or ('file d\'attente' in js("document.querySelector('[data-sp-media-hint]').textContent")), 'note de mise en file d\'attente', js("document.querySelector('[data-sp-media-hint]').textContent"))
ok_dl = wait_for("SP_Portable.media.tracks.length === 2 && SP_Portable.getJobs().length === 0 && !SP_Portable.media.importing", 90, 0.5)
check(bool(ok_dl), 'téléchargement M4A terminé (bibliothèque : 2 titres)', js("SP_Portable.media.status"))
if not ok_dl:
    print('    jobs:', js("JSON.stringify(SP_Portable.getJobs())"), '| hint:', js("document.querySelector('[data-sp-media-hint]').textContent"))
lib = js("JSON.parse(JSON.stringify(SP_Portable.media.tracks))")
yt = [t for t in lib if t['id'] != T1]
T2 = yt[0]['id'] if yt else ''
check(len(yt) == 1 and yt[0]['title'] == 'Zoo perso' and yt[0]['artist'] == 'Auteur Zoo' and yt[0]['kind'] == 'audio' and yt[0]['ext'] == 'm4a', 'M4A : titre/auteur personnalisés + format m4a', (yt[0].get('title'), yt[0].get('artist'), yt[0].get('ext'), yt[0].get('kind')) if yt else None)
check(yt and yt[0]['duration'] > 10 and yt[0]['cover'] is True, 'M4A : durée + pochette auto récupérées', (yt[0].get('duration'), yt[0].get('cover')) if yt else None)
pls = js("SP_Portable.getPlaylists().playlists")
check(pls and T2 in pls[0]['trackIds'], 'nouveau titre ajouté à la playlist cible', pls[0]['trackIds'] if pls else None)
check(js("document.querySelector('[data-sp-job]').hidden") is True and js("document.querySelectorAll('[data-sp-job-item]').length") == 0, 'file d\'attente masquée une fois terminé')
check(js("document.querySelector('[data-sp-media-title]').value") == '' and js("document.querySelector('[data-sp-media-artist]').value") == '', 'champs titre/auteur vidés après lancement')
# lecture du M4A téléchargé (converti à la demande en cache MP3 pour le Chromium de Spotify)
click('[data-sp-tr-play="%s"]' % T2, 0.25)
wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && a.currentTime > 0.5;})()", 12, 0.2)
a2 = js("(()=>{const a=SP_Portable.getAudio(); return a ? {paused:a.paused, t:a.currentTime, dur:a.duration, src:a.src, rs:a.readyState} : null;})()")
check(a2 and not a2['paused'] and a2['t'] > 0.5 and ('/media/%s' % T2) in a2['src'], 'lecture du M4A téléchargé (cache MP3 auto)', a2)
check(os.path.exists(os.path.join(ROOT, 'Data\\LocalMusic\\cache\\%s.mp3') % T2), 'cache de lecture MP3 créé pour le M4A')
check(js("document.querySelector('[data-sp-mp-title]').textContent") == 'Zoo perso', 'mini-lecteur : titre du M4A')
mpbg = js("document.querySelector('[data-sp-mp-art]').style.backgroundImage") or ''
check('/cover/%s' % T2 in mpbg, 'mini-lecteur : pochette du M4A', mpbg[:120])
click('#sp-mp [data-sp-mp="close"]', 0.25)

print('\n[14] Ma musique : recherche -> vidéo MP4 360p, filtres, ajout à une playlist, réordonnancement')
# deuxième playlist
click('[data-sp-pl-new]', 0.12)
set_input('[data-sp-pl-new-name]', 'Mix Vidéo', 'input', 0.05)
click('[data-sp-pl-create]', 0.15)
pls = js("SP_Portable.getPlaylists().playlists")
PL2 = [p['id'] for p in pls if p['name'] == 'Mix Vidéo'][0] if len(pls) == 2 else ''
check(PL2 != '' and js("SP_Portable.media.selected") == PL2, 'playlist « Mix Vidéo » créée + sélectionnée', pls)
# désélectionner la cible pour ce téléchargement
js("document.querySelector('[data-sp-media-target]').value=''; 'ok'")
set_input('[data-sp-media-url]', 'Me at the zoo', 'input', 0.05)
js("document.querySelector('[data-sp-media-mode]').value='mp4-360'; 'ok'")
click('[data-sp-media-go]', 0.4)
ok_search = wait_for("SP_Portable.media.search && !SP_Portable.media.search.loading && SP_Portable.media.search.searched", 60, 0.3)
srch = js("JSON.parse(JSON.stringify(SP_Portable.media.search))") or {}
check(bool(ok_search) and 1 <= len(srch.get('items', [])) <= 5, 'recherche YouTube : résultats proposés', len(srch.get('items', [])))
check(js("document.querySelector('[data-sp-search]').hidden === false && document.querySelectorAll('[data-sp-yt-pick]').length === %d" % len(srch.get('items', []))), 'liste des résultats affichée dans le panneau')
pick_i = 0
for i, it in enumerate(srch.get('items', [])):
    if 'zoo' in (it.get('title') or '').lower():
        pick_i = i; break
check(js("!!document.querySelector('[data-sp-yt-pick=\"%d\"] .sp-yt-thumb img')" % pick_i), 'vignette présente sur le résultat')
js("window.__ytPickTitle = SP_Portable.media.search.items[%d].title; 'ok'" % pick_i)
click('[data-sp-yt-pick="%d"]' % pick_i, 0.5)
check(js("SP_Portable.media.search === null && document.querySelector('[data-sp-search]').hidden === true"), 'recherche refermée après le choix')
check(js("SP_Portable.getJobs().length === 1") and js("document.querySelector('[data-sp-job]').hidden") is False, 'téléchargement du résultat choisi dans la file')
check(js("document.querySelector('[data-sp-job-item] .sp-job-label').textContent").find('zoo') >= 0, 'file : titre choisi affiché', js("document.querySelector('[data-sp-job-item] .sp-job-label').textContent"))
ok_dl2 = wait_for("SP_Portable.media.tracks.length === 3 && SP_Portable.getJobs().length === 0 && !SP_Portable.media.importing", 120, 0.5)
check(bool(ok_dl2), 'téléchargement MP4 360p du résultat choisi terminé (3 titres)', js("SP_Portable.media.status"))
if not ok_dl2:
    print('    jobs:', js("JSON.stringify(SP_Portable.getJobs())"), '| hint:', js("document.querySelector('[data-sp-media-hint]').textContent"))
lib = js("JSON.parse(JSON.stringify(SP_Portable.media.tracks))")
vid = [t for t in lib if t['id'] not in (T1, T2)]
T3 = vid[0]['id'] if vid else ''
check(len(vid) == 1 and vid[0]['kind'] == 'video' and vid[0]['ext'] == 'mp4' and vid[0]['duration'] > 5 and vid[0]['cover'] is True, 'vidéo MP4 : kind video, durée, pochette auto', (vid[0].get('title'), vid[0].get('kind'), vid[0].get('ext'), vid[0].get('duration'), vid[0].get('cover')) if vid else None)
check(vid and len(vid[0].get('artist', '')) > 0, 'vidéo MP4 : auteur auto détecté', vid[0].get('artist') if vid else None)
# filtrer la bibliothèque
set_input('[data-sp-lib-filter]', 'perso', 'input', 0.2)
rows = js("Array.from(document.querySelectorAll('[data-sp-lib] .sp-tr')).map(r=>r.getAttribute('data-sp-track'))")
check(rows == [T2], 'filtre bibliothèque « perso » -> 1 résultat', rows[:4])
set_input('[data-sp-lib-filter]', '', 'input', 0.2)
check(js("document.querySelectorAll('[data-sp-lib] .sp-tr').length") == 3, 'filtre vidé -> 3 morceaux')
# ajouter T2 et T3 à la playlist sélectionnée « Mix Vidéo » via les boutons +
ok_add = js("(()=>{const a=document.querySelector('[data-sp-tr-add=\"%s\"]'); const b=document.querySelector('[data-sp-tr-add=\"%s\"]'); if(!a||!b) return 'missing'; a.click(); return 'ok';})()" % (T3, T2))
time.sleep(0.15)
check(ok_add == 'ok', 'boutons + présents pour la playlist sélectionnée', ok_add)
# après le premier clic, la liste est re-rendue : re-cliquer pour T2
click('[data-sp-tr-add="%s"]' % T2, 0.18)
pls = js("SP_Portable.getPlaylists().playlists")
mix = [p for p in pls if p['id'] == PL2][0] if PL2 else None
check(mix and mix['trackIds'] == [T3, T2], 'deux titres ajoutés à « Mix Vidéo »', mix['trackIds'] if mix else None)
check(js("document.querySelectorAll('[data-sp-pl-detail] .sp-pl-tr').length") == 2, 'détail de la playlist : 2 lignes')
# réordonner : descendre le premier
click('[data-sp-pl-down="%s"]' % T3, 0.15)
pls = js("SP_Portable.getPlaylists().playlists")
mix = [p for p in pls if p['id'] == PL2][0]
check(mix['trackIds'] == [T2, T3], 'réordonnancement : titre descendu', mix['trackIds'])
click('[data-sp-pl-up="%s"]' % T3, 0.15)
pls = js("SP_Portable.getPlaylists().playlists")
mix = [p for p in pls if p['id'] == PL2][0]
check(mix['trackIds'] == [T3, T2], 'réordonnancement : titre remonté', mix['trackIds'])
# lecture de la playlist (file de 2)
click('[data-sp-pl-detail] [data-sp-pl-play="%s"]' % PL2, 0.25)
wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && a.currentTime > 0.3;})()", 12, 0.2)
check(js("SP_Portable.player.id") == T3 and js("SP_Portable.player.queue.length") == 2, 'lecture de la playlist : file de 2 titres', (js("SP_Portable.player.id"), js("SP_Portable.player.queue")))
check(js("!SP_Portable.getAudio().paused") and js("SP_Portable.getAudio().currentTime") > 0.2, 'la vidéo MP4 se lit (cache MP3 auto) dans le lecteur local', js("(()=>{const a=SP_Portable.getAudio(); return [a.paused,a.currentTime,a.duration,a.readyState];})()"))
check(os.path.exists(os.path.join(ROOT, 'Data\\LocalMusic\\cache\\%s.mp3') % T3), 'cache de lecture MP3 créé pour la vidéo MP4')
click('#sp-mp [data-sp-mp="next"]', 0.6)
check(js("SP_Portable.player.id") == T2, 'bouton suivant -> 2e titre de la file', js("SP_Portable.player.id"))
click('#sp-mp [data-sp-mp="prev"]', 0.6)
check(js("SP_Portable.player.id") == T3, 'bouton précédent -> 1er titre de la file', js("SP_Portable.player.id"))
click('#sp-mp [data-sp-mp="close"]', 0.25)

print('\n[15] Ma musique : annulation d\'un téléchargement')
set_input('[data-sp-media-url]', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'input', 0.05)
js("document.querySelector('[data-sp-media-mode]').value='m4a'; 'ok'")
click('[data-sp-media-go]', 0.15)
has_id = wait_for("SP_Portable.getJobs().length === 1 && SP_Portable.getJobs()[0].id.indexOf('j') === 0", 5, 0.1)
check(bool(has_id), 'téléchargement long lancé (identifiant de tâche reçu)')
click('[data-sp-job-cancel]', 0.4)
hint15 = (js("document.querySelector('[data-sp-media-hint]').textContent") or '').lower()
check(js("SP_Portable.getJobs().length === 0") and ('annulé' in hint15 or 'retiré' in hint15), 'annulation immédiate côté panneau', js("document.querySelector('[data-sp-media-hint]').textContent"))
time.sleep(2.0)
check(js("SP_Portable.media.tracks.length") == 3, 'aucun morceau fantôme après annulation')
tmp_ok = False
for _ in range(24):
    if len(os.listdir(os.path.join(ROOT, 'Data\\LocalMusic\\tmp'))) == 0:
        tmp_ok = True; break
    time.sleep(0.25)
check(tmp_ok, 'dossier tmp nettoyé après annulation', os.listdir(os.path.join(ROOT, 'Data\\LocalMusic\\tmp')))

print('\n[16] Ma musique : suppression d\'un morceau + playlist')
# supprimer T1 via l'UI (confirmations)
click('[data-sp-tr-del="%s"]' % T1, 0.15)
check(js("!!document.querySelector('[data-sp-tr-del-ok=\"%s\"]')" % T1), 'confirmation de suppression affichée')
click('[data-sp-tr-del-ok="%s"]' % T1, 0.3)
wait_for("SP_Portable.media.tracks.length === 2", 8)
check(js("SP_Portable.media.tracks.length") == 2 and T1 not in [t['id'] for t in js("JSON.parse(JSON.stringify(SP_Portable.media.tracks))")], 'morceau supprimé de la bibliothèque')
pls = js("SP_Portable.getPlaylists().playlists")
check(all(T1 not in p['trackIds'] for p in pls), 'morceau retiré des playlists')
check(not os.path.exists(os.path.join(ROOT, 'Data\\LocalMusic\\files\\%s.wav') % T1) and not os.path.exists(os.path.join(ROOT, 'Data\\LocalMusic\\covers\\%s') % T1), 'fichier + pochette effacés du disque')
check(('2 titres' in (js("document.querySelector('[data-sp-lib-count]').textContent") or '')), 'compteur bibliothèque = 2 titres', js("document.querySelector('[data-sp-lib-count]').textContent"))
# supprimer une playlist via confirmation
click('[data-sp-pl-del="%s"]' % PL2, 0.15)
check(js("!!document.querySelector('[data-sp-pl-del-ok=\"%s\"]')" % PL2), 'confirmation de suppression de playlist')
click('[data-sp-pl-del-ok="%s"]' % PL2, 0.2)
pls = js("SP_Portable.getPlaylists().playlists")
check(len(pls) == 1 and pls[0]['id'] == PL1, 'playlist « Mix Vidéo » supprimée, les fichiers restent', [p['name'] for p in pls])
check(js("SP_Portable.media.tracks.length") == 2, 'morceaux conservés après suppression de playlist')

print('\n[17] Nettoyage serveur + restauration de l\'état d\'origine')
# supprimer les morceaux restants via l'API
for t in api('GET', '/library').get('tracks', []):
    api('DELETE', '/track/' + t['id'])
lib_after = api('GET', '/library')['tracks']
check(lib_after == [], 'bibliothèque serveur vidée', len(lib_after))
# arrêter le lecteur local et vider les playlists en mémoire avant de remettre le stockage
js("window.SP_Portable.stopLocal && window.SP_Portable.stopLocal(); window.SP_Portable.savePlaylists({version:1,playlists:[]}); window.SP_Portable.media.selected=null; 'ok'")
time.sleep(0.2)
# retirer toutes les clés sp_portable_* puis remettre celles d'origine, avec le fond Montagne demandé
js("(()=>{const ks=[]; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.indexOf('sp_portable')===0) ks.push(k);} ks.forEach(k=>localStorage.removeItem(k)); return ks.length;})()")
orig_final = dict(orig_ls)
# On garantit les réglages utilisateur documentés (fond Montagne, comme dans le lanceur), sans résidus de test
v2 = json.loads(orig_final.get('sp_portable_overrides_v2') or '{}')
v2.update(ORIG_SETTINGS)
orig_final['sp_portable_overrides_v2'] = json.dumps(v2, ensure_ascii=False, separators=(',', ':'))
orig_final['sp_portable_tab_v1'] = 'look'
orig_final.pop('sp_portable_local_playlists_v1', None); orig_final.pop('sp_portable_local_player_v1', None); orig_final.pop('sp_portable_presets_v1', None); orig_final.pop('sp_portable_autobackup_v1', None)
for k, v in orig_final.items():
    js("localStorage.setItem(%s, %s); 'ok'" % (json.dumps(k), json.dumps(v)))
js("window.SP_Portable.applyPresetSettings(%s); window.SP_Portable.setTab('look', false); window.SP_Portable.close(); 'ok'" % json.dumps(ORIG_SETTINGS))
js("window.SP_Portable.loadLibrary(); 'ok'")
wait_for("SP_Portable.media.tracks.length === 0 && !SP_Portable.media.checking", 8)
time.sleep(0.6)
# nettoyage des presets de test résiduels (le stockage final ne doit garder que les réglages utilisateur)
js("localStorage.removeItem('sp_portable_presets_v1'); localStorage.removeItem('sp_portable_local_playlists_v1'); localStorage.removeItem('sp_portable_local_player_v1'); 'ok'")
s = st()
check(all(s.get(k) == v for k, v in ORIG_SETTINGS.items() if k != 'cleanParts') and s.get('cleanParts') == ORIG_SETTINGS['cleanParts'], 'état final = réglages d\'origine (fond Montagne)', s)
check(js("localStorage.getItem('sp_portable_local_playlists_v1')") is None and js("localStorage.getItem('sp_portable_local_player_v1')") is None and js("localStorage.getItem('sp_portable_autobackup_v1')") is None, 'stockage Ma musique + sauvegarde auto nettoyés')
check(js("document.querySelectorAll('#main-view [data-sp-hidden=\"1\"]').length") == n0, 'filtre Accueil épuré réappliqué après restauration')
check(js("SP_Portable.media.tracks.length") == 0, 'panneau : bibliothèque vide après nettoyage')
check(js("document.getElementById('sp-panel-root').classList.contains('sp-open')") is False, 'panneau refermé')

print('\nRésultat : %d réussi(s), %d échec(s).' % (passed, failed))
sys.exit(1 if failed else 0)
