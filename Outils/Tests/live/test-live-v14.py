# -*- coding: utf-8 -*-
"""Tests live v1.4 : anti-pub permanent (masquage, filet de sécurité, panneau),
intégrité du paquet Spotify (xpui.spa patché SpotX + portable, xpui.bak, App complet)."""
import json, os, sys, time, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uihelp import js, cdp, click, shot, wait_for, pages
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
HERE = os.path.dirname(os.path.abspath(__file__))
SPA = os.path.join(ROOT, 'App', 'Apps', 'xpui.spa')
BAK = os.path.join(ROOT, 'App', 'Apps', 'xpui.bak')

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

def guard():
    return json.loads(js("JSON.stringify(SP_Portable.getAdGuard())"))

cdp('Page.bringToFront')
time.sleep(0.6)
print('[0] Préparation')
print('  hidden =', js('document.hidden'), '| version =', js('window.SP_Portable && SP_Portable.version'))
check(js("document.hidden") is False, 'fenêtre visible (Page.bringToFront)')

print('\n[1] Version 1.5 et panneau Publicités')
check(js("window.SP_Portable.version") == '1.5' and js("window.SP_PortableCore.version") == '1.5', 'version 1.5 (UI + core)')
check('v1.5' in js("document.querySelector('.sp-brand-ver').textContent"), 'badge v1.5 dans le panneau', js("document.querySelector('.sp-brand-ver').textContent"))
js("SP_Portable.open(); SP_Portable.setTab('fx'); 'ok'")
time.sleep(0.45)
check(js("!!document.querySelector('[data-sp-ad-guard]') && document.querySelectorAll('[data-sp-ad-guard] .sp-ad-row').length === 3"), 'bloc Publicités présent (3 lignes) dans l\'onglet Effets')
g0 = guard()
check(g0['permanent'] is True and g0['spotx'] is True and g0['active'] is False, 'getAdGuard : permanent + SpotX détecté + inactif', g0)
check(js("document.querySelector('[data-sp-ad-badge]').textContent") == 'Bloquées', 'badge « Bloquées »', js("document.querySelector('[data-sp-ad-badge]').textContent"))
check('SpotX actif' in js("document.querySelector('[data-sp-ad-spotx]').textContent"), 'ligne SpotX : « Patch SpotX actif »', js("document.querySelector('[data-sp-ad-spotx]').textContent"))
check(js("document.querySelector('[data-sp-ad-row=\"spotx\"]').getAttribute('data-sp-ad-warn')") == '0', 'ligne SpotX en état normal (vert)')
txt = js("document.querySelector('[data-sp-ad-guard]').textContent")
check(all(k in txt for k in ['Coupures audio', 'Bannières', 'Filet de sécurité', 'même si « Accueil épuré » est désactivé']), 'textes du bloc Publicités complets')

print('\n[2] Masquage permanent des pubs (même sans Accueil épuré)')
ads_state = js("(()=>{const a=document.querySelector('[data-testid=\"home-ads-container\"]'); return a?getComputedStyle(a).display:'absent';})()")
check(ads_state in ('none', 'absent'), 'conteneur de pubs de l\'accueil masqué', ads_state)
js("""(()=>{
  const m=document.querySelector('#main-view')||document.body;
  const mk=(tag,id,attr)=>{const e=document.createElement(tag); e.id=id; if(attr) e.setAttribute('data-testid',attr); e.textContent='pub test'; m.appendChild(e);};
  mk('div','sp-ad-fake1','home-ads-container');
  mk('button','sp-ad-fake2','upgrade-button');
  mk('section','sp-ad-fake3','scroll-card-ad');
  const w=document.createElement('div'); w.id='sp-ad-fake-wrap'; const f=document.createElement('iframe'); f.id='leaderboard-ad-element'; w.appendChild(f); m.appendChild(w);
  return 'ok';
})()""")
time.sleep(0.15)
fake_disp = json.loads(js("JSON.stringify(['sp-ad-fake1','sp-ad-fake2','sp-ad-fake3','leaderboard-ad-element','sp-ad-fake-wrap'].map(id=>{const e=document.getElementById(id); return e?getComputedStyle(e).display:null;}))"))
check(all(v == 'none' for v in fake_disp), 'fausses pubs (bannière, bouton Premium, carte sponsorisée, leaderboard) masquées par le CSS', fake_disp)
time.sleep(0.7)
g1 = guard()
check(g1['hidden'] >= g0['hidden'] + 4, 'adGuardTick marque les blocs publicitaires (data-sp-ad-hidden)', g1)
check(js("['sp-ad-fake1','sp-ad-fake2','sp-ad-fake3'].every(id=>document.getElementById(id).getAttribute('data-sp-ad-hidden')==='1')"), 'attribut data-sp-ad-hidden posé sur les blocs')
# Désactive « Accueil épuré » : les pubs doivent rester masquées
click('[data-sp-toggle="cleanHome"]', 0.45)
check(state()['cleanHome'] is False, 'Accueil épuré désactivé (test)')
hidden_attr = js("document.querySelectorAll('[data-testid=\"home-ads-container\"][data-sp-hidden=\"1\"]').length")
fake_disp2 = json.loads(js("JSON.stringify(['sp-ad-fake1','sp-ad-fake2','sp-ad-fake3','leaderboard-ad-element','sp-ad-fake-wrap'].map(id=>{const e=document.getElementById(id); return e?getComputedStyle(e).display:null;}))"))
check(all(v == 'none' for v in fake_disp2), 'Accueil épuré désactivé : pubs toujours masquées (CSS permanent)', fake_disp2)
# Réactive « Accueil épuré »
click('[data-sp-toggle="cleanHome"]', 0.45)
check(state()['cleanHome'] is True, 'Accueil épuré réactivé (état d\'origine)')
js("['sp-ad-fake1','sp-ad-fake2','sp-ad-fake3','sp-ad-fake-wrap'].forEach(id=>{const e=document.getElementById(id); if(e) e.remove();}); 'ok'")
check(js("document.getElementById('sp-ad-fake1') === null"), 'faux blocs de test retirés')

print('\n[3] Filet de sécurité anti-pub (simulation d\'une publicité en cours)')
bar_sel = '[data-testid="now-playing-bar"]'
orig_attr = js("document.querySelector('%s').getAttribute('data-testadtype')" % bar_sel)
pp_label = js("(document.querySelector('[data-testid=\"control-button-playpause\"]')||{getAttribute:()=>''}).getAttribute('aria-label') || ''")
paused_by_test = False
if pp_label and not any(k in pp_label.lower() for k in ('lecture', 'play', 'lire')):
    # La lecture est en cours : on met en pause pour ne pas perturber la musique de l'utilisateur.
    click('[data-testid="control-button-playpause"]', 0.5)
    paused_by_test = True
js("""(()=>{
  window.__adStub = { skip: 0, mute: 0 };
  const next = document.querySelector('[data-testid="control-button-skip-forward"]');
  const mute = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
  next.click = function () { window.__adStub.skip++; };
  mute.click = function () {
    window.__adStub.mute++;
    const l = this.getAttribute('aria-label') || '';
    this.setAttribute('aria-label', /désactiver le son/i.test(l) ? 'Activer le son' : 'Désactiver le son');
  };
  return 'ok';
})()""")
before = guard()
mute_before = js("document.querySelector('[data-testid=\"volume-bar-toggle-mute-button\"]').getAttribute('aria-label')")
# 3.1 Pub simulée → saut du morceau suivant
js("document.querySelector('%s').setAttribute('data-testadtype','ad-type-ad'); SP_Portable.adGuardTick(); 'ok'" % bar_sel)
g = guard()
check(g['active'] is True and g['skipped'] == before['skipped'] + 1, 'pub simulée : filet actif + saut déclenché', g)
check(js("window.__adStub.skip") == 1, 'filet : clic sur « morceau suivant »')
check(js("document.querySelector('[data-sp-ad-badge]').textContent") == 'Pub interceptée', 'badge panneau : « Pub interceptée »')
check(js("document.querySelector('[data-sp-ad-row=\"guard\"]').getAttribute('data-sp-ad-warn')") == '1', 'ligne Filet de sécurité en alerte')
check(js("document.querySelector('[data-sp-ad-stats]').textContent") == '1 pub interceptée', 'compteur : « 1 pub interceptée »', js("document.querySelector('[data-sp-ad-stats]').textContent"))
# 3.2 Toujours en pub après 1,4 s → coupure du son
time.sleep(1.65)
js("SP_Portable.adGuardTick(); 'ok'")
g = guard()
check(g['muted'] == before['muted'] + 1 and g['mutedByUs'] is True, 'pub toujours là après 1,4 s : coupure du son', g)
check(js("window.__adStub.mute") == 1, 'filet : clic sur muet (une fois)')
check(js("document.querySelector('[data-testid=\"volume-bar-toggle-mute-button\"]').getAttribute('aria-label')") == 'Activer le son', 'bouton muet passé à « Activer le son »')
js("SP_Portable.adGuardTick(); 'ok'")
check(js("window.__adStub.mute") == 1 and guard()['muted'] == before['muted'] + 1, 'pas de second clic muet tant que la pub dure')
# 3.3 Fin de la pub → son rétabli
js("document.querySelector('%s').setAttribute('data-testadtype','ad-type-none'); SP_Portable.adGuardTick(); 'ok'" % bar_sel)
g = guard()
check(g['active'] is False and g['mutedByUs'] is False and g['muted'] == before['muted'] + 1, 'fin de pub : filet réarmé', g)
check(js("window.__adStub.mute") == 2 and js("document.querySelector('[data-testid=\"volume-bar-toggle-mute-button\"]').getAttribute('aria-label')") == mute_before, 'fin de pub : son rétabli (clic muet inverse)', js("document.querySelector('[data-testid=\"volume-bar-toggle-mute-button\"]').getAttribute('aria-label')"))
check(js("document.querySelector('[data-sp-ad-badge]').textContent") == 'Bloquées', 'badge panneau revenu à « Bloquées »')
check(js("document.querySelector('[data-sp-ad-row=\"guard\"]').getAttribute('data-sp-ad-warn')") == '0', 'ligne Filet de sécurité revenue à l\'état normal')
# 3.4 Sans bouton « suivant » → coupure du son immédiate
js("document.querySelector('[data-testid=\"control-button-skip-forward\"]').disabled = true; document.querySelector('%s').setAttribute('data-testadtype','ad-type-ad'); SP_Portable.adGuardTick(); 'ok'" % bar_sel)
g = guard()
check(g['skipped'] == before['skipped'] + 2 and g['muted'] == before['muted'] + 2 and g['mutedByUs'] is True, 'sans bouton suivant : coupure du son immédiate', g)
check(js("window.__adStub.skip") == 1 and js("window.__adStub.mute") == 3, 'sans bouton suivant : aucun saut cliqué, muet cliqué')
check(js("document.querySelector('[data-sp-ad-stats]').textContent") == '2 pubs interceptées', 'compteur : « 2 pubs interceptées »', js("document.querySelector('[data-sp-ad-stats]').textContent"))
js("document.querySelector('%s').setAttribute('data-testadtype','ad-type-none'); SP_Portable.adGuardTick(); document.querySelector('[data-testid=\"control-button-skip-forward\"]').disabled = false; 'ok'" % bar_sel)
g = guard()
check(g['active'] is False and g['mutedByUs'] is False and js("window.__adStub.mute") == 4, 'sans bouton suivant : fin de pub, son rétabli', g)
# Nettoyage des stubs
js("""(()=>{
  delete document.querySelector('[data-testid="control-button-skip-forward"]').click;
  delete document.querySelector('[data-testid="volume-bar-toggle-mute-button"]').click;
  const bar=document.querySelector('[data-testid="now-playing-bar"]');
  var o=%s; if(o===null) bar.removeAttribute('data-testadtype'); else bar.setAttribute('data-testadtype', o);
  return 'ok';
})()""" % json.dumps(orig_attr))
check(js("document.querySelector('%s').getAttribute('data-testadtype')" % bar_sel) == 'ad-type-none' and guard()['active'] is False, 'barre « En cours de lecture » restaurée (ad-type-none)')
if paused_by_test:
    click('[data-testid="control-button-playpause"]', 0.4)
    check(True, 'lecture Spotify remise dans son état initial (pause)')

print('\n[4] Intégrité du paquet Spotify (xpui.spa, xpui.bak, App complet)')
z = zipfile.ZipFile(SPA)
names = set(z.namelist())
html = z.read('index.html').decode('utf-8', 'replace')
xjs = z.read('xpui.js').decode('utf-8', 'replace')
pjs = z.read('portable/portable.js').decode('utf-8', 'replace')
pcss = z.read('portable/portable.css').decode('utf-8', 'replace')
check("var VERSION = '1.5';" in pjs and 'adGuardTick' in pjs and 'data-sp-ad-guard' in pjs, 'xpui.spa : portable.js v1.5 + anti-pub injectés')
check('v1.4 — Anti-pub permanent' in pcss and 'v1.5 — Auto-réparation' in pcss and '[data-testid="home-ads-container"]' in pcss and '.sp-ad-row' in pcss, 'xpui.spa : portable.css v1.4 anti-pub + bloc v1.5')
check('Portable — logique' in pjs or 'portable.js' in pjs, 'xpui.spa : portable.js complet')
check('Patched by SpotX' in xjs and 'adsEnabled:!0' not in xjs, 'xpui.js : patch SpotX anti-pub (adsEnabled:!0 supprimé)')
check("putOverridesValues?.({pairs:{ads:'0',catalogue:'premium',product:'premium',type:'premium'" in xjs, 'xpui.js : productState forcé premium (ads=0)')
check('.withPath("/localhost/list")' in xjs and '.withPath("/mock/list")' not in xjs and xjs.count('/localhost/') >= 10, 'xpui.js : endpoints pub redirigés vers /localhost/ (%d)' % xjs.count('/localhost/'))
check('allSponsorships' not in xjs, 'xpui.js : parrainages (sponsored) neutralisés')
check(all(t in html for t in ['/portable/portable.css', '/portable/config.js', '/portable/portable.js']), 'index.html : balises portable présentes')
check('checkVersion.js' not in html, 'index.html : script SpotX checkVersion.js retiré')
check(len([n for n in names if n.startswith('portable/fonds/')]) == 18, 'xpui.spa : 18 fonds embarqués')
check(any(n.startswith('spotx-helper/') for n in names), 'xpui.spa : modules SpotX présents')
zb = zipfile.ZipFile(BAK)
xb = zb.read('xpui.js').decode('utf-8', 'replace')
check('Patched by SpotX' not in xb and 'adsEnabled:!0' in xb and os.path.getsize(BAK) == 13165837, 'xpui.bak : original Spotify non patché conservé (13,16 Mo)')
for f in ('Spotify.exe', 'Spotify.dll', 'libcef.dll', 'resources.pak', 'Spotify.bak', 'Spotify.dll.bak', 'chrome_elf.dll.bak', 'Apps/login.spa', 'Apps/xpui.spa', 'Apps/xpui.bak'):
    check(os.path.isfile(os.path.join(ROOT, 'App', f.replace('/', os.sep))), 'App/' + f + ' présent')
def prog_files(root):
    out = set()
    for base, dirs, files in os.walk(root):
        for f in files:
            rel = os.path.relpath(os.path.join(base, f), root).replace('\\', '/')
            if rel.startswith('Users/') or rel in ('debug.log', 'prefs'):
                continue
            out.add(rel)
    return out
app_files = prog_files(os.path.join(ROOT, 'App'))
roam = os.path.join(os.environ['APPDATA'], 'Spotify')
missing = sorted(prog_files(roam) - app_files) if os.path.isdir(roam) else []
check(not missing and len(app_files) >= 108, 'App/ contient tous les fichiers programme de Spotify (%d fichiers)' % len(app_files), missing[:6])
check(len(os.listdir(os.path.join(ROOT, 'App', 'locales'))) == 76, 'App/locales complet (76 langues)')
ini = open(os.path.join(ROOT, 'Data', 'portable.ini'), encoding='utf-8', errors='replace').read()
check('pseudo=Alex' in ini and 'wallpaper=montagne' in ini and 'accent=#1ed760' in ini, 'Data/portable.ini : réglages utilisateur intacts')

print('\n[5] Rechargement de l\'interface')
js("SP_Portable.close(); location.reload(); 'reloading'")
time.sleep(9)
cdp('Page.bringToFront')
time.sleep(1.0)
check(js("document.hidden") is False, 'fenêtre visible après rechargement')
check(js("window.SP_Portable && SP_Portable.version") == '1.5', 'rechargement : v1.5 active')
ok_wait = wait_for("window.SP_Portable && SP_Portable.getAdGuard && SP_Portable.getAdGuard().spotx === true", timeout=8)
check(bool(ok_wait), 'rechargement : SpotX détecté (getAdGuard().spotx)')
g = guard()
check(g['permanent'] is True and g['active'] is False and g['skipped'] == 0 and g['muted'] == 0, 'rechargement : filet anti-pub actif, compteurs à zéro', g)
js("SP_Portable.open(); SP_Portable.setTab('fx'); 'ok'")
time.sleep(0.45)
check(js("document.querySelector('[data-sp-ad-badge]').textContent") == 'Bloquées' and 'SpotX actif' in js("document.querySelector('[data-sp-ad-spotx]').textContent"), 'panneau après rechargement : statut anti-pub OK')
js("SP_Portable.close(); 'ok'")
time.sleep(0.3)
s = state()
check(s['cleanHome'] is True and s['accent'] == '#1ed760' and s['background'] == 'soir' and s['wallpaper'] == 'montagne' and s['panelOpacity'] == 50, 'réglages d\'origine intacts (soir, #1ed760, montagne, 50 %, accueil épuré)', (s['cleanHome'], s['accent'], s['background'], s['wallpaper'], s['panelOpacity']))

print('\nRésultat : %d réussi(s), %d échec(s).' % (passed, failed))
sys.exit(1 if failed else 0)
