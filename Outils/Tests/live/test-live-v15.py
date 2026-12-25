# -*- coding: utf-8 -*-
"""Tests live v1.5 : auto-réparation (bannière), accueil épuré 7 catégories, recherche YouTube
avec choix, file d'attente multi-téléchargements + annulation individuelle, import dossier + tags
(ID3, FLAC, M4A), playlists M3U, sauvegarde auto + rotation 12, entretien (cache, À propos,
mises à jour, yt-dlp), aucun nouveau raccourci clavier."""
import base64, glob, io, json, os, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uihelp import js, cdp, click, shot, wait_for, pages
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
LM = os.path.join(ROOT, 'Data', 'LocalMusic')
BACKUPS = os.path.join(ROOT, 'Data', 'Backups')
MEDIA_DIR = os.path.join(HERE, 'fixtures', 'Album')
LYR_DIR = os.path.join(HERE, 'fixtures', 'Lyrics')
LM_DIR = os.path.join(ROOT, 'Data', 'LocalMusic')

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

def q(v):
    return json.dumps(v, ensure_ascii=False)

def js_json(expr):
    v = js('JSON.stringify(' + expr + ')')
    return json.loads(v) if v is not None else None

def st():
    return js_json('window.SP_Portable.state')

def cfg():
    return js_json('window.SPOTIFY_PORTABLE_CONFIG')

def set_input(sel, value, evt='input', wait=0.08):
    r = js("(()=>{const e=document.querySelector(%s); if(!e) return 'missing'; e.value=%s; e.dispatchEvent(new Event(%s,{bubbles:true})); return 'ok';})()" % (q(sel), q(str(value)), q(evt)))
    if wait:
        time.sleep(wait)
    return r

def api(method, path, obj=None, raw=False, timeout=30):
    c = cfg()
    data = json.dumps(obj, ensure_ascii=False).encode('utf-8') if obj is not None else None
    h = {'X-SP-Token': c['mediaToken']}
    if obj is not None:
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (c['mediaPort'], path), data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read()
        return body if raw else json.loads(body.decode('utf-8'))

def api_status(method, path, obj=None, token=True):
    c = cfg()
    data = json.dumps(obj, ensure_ascii=False).encode('utf-8') if obj is not None else None
    h = {}
    if token:
        h['X-SP-Token'] = c['mediaToken']
    if obj is not None:
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (c['mediaPort'], path), data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')

def lyr():
    return js_json('(function(g){g.n=g.lines.length;return g;})(SP_Portable.getLyrics())')

def import_files(spec):
    files_js = [{'name': n, 'b64': base64.b64encode(open(p, 'rb').read()).decode('ascii')} for n, p in spec]
    return js("""(()=>{const files=%s.map(f=>{const b=atob(f.b64); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); return new File([u], f.name, {type:''});}); const dt=new DataTransfer(); files.forEach(f=>dt.items.add(f)); const inp=document.querySelector('[data-sp-media-folder-input]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return inp.files.length;})()""" % q(files_js))

def backups_list():
    return sorted(os.listdir(BACKUPS)) if os.path.isdir(BACKUPS) else []

def clear_backups():
    for f in backups_list():
        p = os.path.join(BACKUPS, f)
        if os.path.isfile(p):
            try:
                os.remove(p)
            except Exception as e:
                print('  (suppression impossible %s : %s)' % (f, e))

ORIG_SETTINGS = {
    'pseudo': 'Alex', 'accent': '#1ed760', 'background': 'soir', 'compact': False,
    'reduceMotion': True, 'hideCanvas': True, 'cleanHome': True,
    'cleanParts': {'ads': True, 'clips': True, 'concerts': True, 'merch': True, 'podcasts': True, 'onboarding': True, 'legal': True},
    'wallpaper': 'montagne', 'panelOpacity': 50, 'wallDim': 12, 'wallBlur': 0, 'glass': 0,
    'glow': True, 'tilt3d': True, 'autoTheme': False, 'zen': False
}

def cleanup(orig_ls, orig_autobak):
    try:
        js("window.SP_Portable && SP_Portable.stopLocal && SP_Portable.stopLocal(); window.SP_Portable && SP_Portable.closeLyrics && SP_Portable.closeLyrics(); window.SP_Portable && SP_Portable.player && (SP_Portable.player.repeat = 'off', SP_Portable.player.shuffle = false); 'ok'")
    except Exception:
        pass
    try:
        for t in api('GET', '/library').get('tracks', []):
            api('DELETE', '/track/' + t['id'])
    except Exception as e:
        print('  (nettoyage bibliothèque : %s)' % e)
    try:
        js("SP_Portable.savePlaylists({version:1,playlists:[]}); SP_Portable.media.selected=null; SP_Portable.media.search=null; SP_Portable.renderMusicTab(); 'ok'")
        js("(()=>{const ks=[]; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.indexOf('sp_portable')===0) ks.push(k);} ks.forEach(k=>localStorage.removeItem(k)); return ks.length;})()")
        orig_final = dict(orig_ls)
        orig_final.pop('sp_portable_local_playlists_v1', None)
        orig_final.pop('sp_portable_local_player_v1', None)
        orig_final.pop('sp_portable_presets_v1', None)
        orig_final.pop('sp_portable_autobackup_v1', None)
        if orig_final.get('sp_portable_overrides_v2'):
            v2 = json.loads(orig_final['sp_portable_overrides_v2'])
            v2.update(ORIG_SETTINGS)
            orig_final['sp_portable_overrides_v2'] = json.dumps(v2, ensure_ascii=False, separators=(',', ':'))
        orig_final['sp_portable_tab_v1'] = 'look'
        for k, v in orig_final.items():
            js("localStorage.setItem(%s, %s); 'ok'" % (q(k), q(v)))
        js("window.SP_Portable.applyPresetSettings(%s); window.SP_Portable.setTab('look', false); window.SP_Portable.close(); 'ok'" % q(ORIG_SETTINGS))
        js("window.SP_Portable.loadLibrary(); 'ok'")
        wait_for("SP_Portable.media.tracks.length === 0 && !SP_Portable.media.checking", 8)
        clear_backups()
    except Exception as e:
        print('  (nettoyage final : %s)' % e)

orig_ls = {}
try:
    cdp('Page.bringToFront')
    time.sleep(0.6)
    print('[0] Préparation')
    check(js("document.hidden") is False, 'fenêtre visible (Page.bringToFront)')
    ok_sp = wait_for("!!(window.SP_Portable && window.SP_Portable.version === '1.5')", 8)
    check(bool(ok_sp), 'interface v1.5 chargée')
    orig_ls = json.loads(js("(()=>{const o={}; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.indexOf('sp_portable')===0) o[k]=localStorage.getItem(k);} return JSON.stringify(o);})()"))
    print('  clés sp_portable :', sorted(orig_ls.keys()))
    # nettoyage préalable côté serveur + playlists + sauvegardes
    try:
        for t in api('GET', '/library').get('tracks', []):
            api('DELETE', '/track/' + t['id'])
    except Exception as e:
        print('  (nettoyage serveur : %s)' % e)
    js("""(()=>{const p=window.SP_Portable; p.stopLocal(); p.savePlaylists({version:1,playlists:[]}); const m=p.media; m.selected=null; m.editing=null; m.confirmDel=null; m.confirmPl=null; m.renaming=null; m.coverTarget=null; m.filter=''; m.search=null; const pl=p.player; pl.pendingId=null; pl.volume=0.8; pl.shuffle=false; pl.repeat='off'; localStorage.removeItem('sp_portable_local_playlists_v1'); localStorage.removeItem('sp_portable_local_player_v1'); return 'ok';})()""")
    js("window.SP_Portable.applyPresetSettings(%s); 'ok'" % q(ORIG_SETTINGS))
    wait_for("SP_Portable.media.online === true && SP_Portable.media.queue.length === 0", 8)
    time.sleep(0.4)

    print('\n[1] Version 1.5, config lanceur, serveur local')
    check(js("window.SP_Portable.version") == '1.5' and js("window.SP_PortableCore.version") == '1.5', 'version 1.5 (UI + core)')
    js("SP_Portable.open(); 'ok'")
    time.sleep(0.35)
    check(js("document.querySelector('.sp-brand-badge').textContent") == 'Studio' and 'v1.5' in js("document.querySelector('.sp-brand-ver').textContent"), 'marque Studio v1.5', js("document.querySelector('.sp-brand-ver').textContent"))
    c = cfg()
    check(c.get('launcherVersion') == '1.5.1' and c.get('serverVersion') == '1.5.1', 'config.js : launcherVersion 1.5.1 + serverVersion 1.5.1', (c.get('launcherVersion'), c.get('serverVersion')))
    check(len(c.get('spotifyVersion', '')) >= 5 and isinstance(c.get('spaRepaired'), bool), 'config.js : version Spotify + spaRepaired', (c.get('spotifyVersion'), c.get('spaRepaired')))
    check(c.get('spaRepaired') is False, 'pas de réparation xpui.spa sur ce lancement (spaRepaired false)')
    check(js("(()=>{const b=document.querySelector('[data-sp-repair]'); return !!b && b.hidden === true;})()"), 'bannière d\'auto-réparation présente et masquée par défaut')
    p = api('GET', '/ping')
    check(p.get('ok') is True and p.get('version') == '1.5.1' and p.get('server') == '1.5.1', '/ping : serveur 1.5.1', (p.get('version'), p.get('server')))
    check(p.get('ytdlp') is True and len(p.get('ytdlpVersion', '')) >= 6 and p.get('ffmpeg') is True, '/ping : yt-dlp + version + ffmpeg', (p.get('ytdlp'), p.get('ytdlpVersion'), p.get('ffmpeg')))
    check(p.get('jobs') == 0, '/ping : aucun job en cours', p.get('jobs'))
    check(js("SP_Portable.version") == '1.5' and js("Array.from(document.querySelectorAll('[data-sp-tab]')).map(b=>b.getAttribute('data-sp-tab')).join(',')") == 'look,walls,fx,tools,presets,music', '6 onglets inchangés')

    print('\n[2] Aucun nouveau raccourci clavier')
    js("SP_Portable.close(); 'ok'")
    time.sleep(0.25)
    s0 = st()
    js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'p',code:'KeyP',ctrlKey:true,altKey:true,bubbles:true,cancelable:true})); 'ok'")
    time.sleep(0.25)
    check(js("document.getElementById('sp-panel-root').classList.contains('sp-open')") is False and st()['zen'] == s0['zen'], 'Ctrl+Alt+P : aucun effet (pas de raccourci ajouté)')
    check(js("SP_Portable.player.id") is None, 'Ctrl+Alt+P : lecteur local non affecté')
    js("SP_Portable.open(); SP_Portable.setTab('tools'); 'ok'")
    time.sleep(0.5)
    rows = js_json("Array.from(document.querySelectorAll('.sp-keys .sp-key-row')).map(r => r.querySelector('.sp-kbd-group').textContent.replace(/\\s+/g,'') + '|' + r.lastElementChild.textContent)")
    check(len(rows) == 5, 'onglet Outils : 5 raccourcis existants seulement', rows)
    check(rows == ['CtrlAltZ|Basculer le mode Zen', 'CtrlAltEspace|Lire / pause le lecteur local', 'CtrlAlt←→|Morceau précédent / suivant', 'Échap|Fermer ce panneau', 'Tab|Rester dans le panneau'], 'liste des raccourcis inchangée (Z, Espace, flèches, Échap, Tab)', rows)

    print('\n[3] Accueil épuré : 7 catégories séparées')
    js("SP_Portable.setTab('fx'); 'ok'")
    time.sleep(0.35)
    subs = js_json("Array.from(document.querySelectorAll('[data-sp-subtoggle]')).map(e => e.getAttribute('data-sp-subtoggle'))")
    check(subs == ['ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'], '7 sous-options dans l\'ordre', subs)
    check(js("Array.from(document.querySelectorAll('[data-sp-subtoggle]')).every(e => e.checked === true)"), '7 sous-options actives par défaut')
    js("document.querySelector('[data-sp-subtoggle=\"clips\"]').click(); 'ok'")
    time.sleep(0.4)
    cp = st()['cleanParts']
    check(cp == {'ads': True, 'clips': False, 'concerts': True, 'merch': True, 'podcasts': True, 'onboarding': True, 'legal': True}, 'clips décoché : seule la catégorie clips change', cp)
    js("document.querySelector('[data-sp-subtoggle=\"clips\"]').click(); 'ok'")
    time.sleep(0.4)
    check(st()['cleanParts']['clips'] is True, 'clips réactivé')
    mig = js_json("SP_PortableCore.normalizeCleanParts({ads:false})")
    check(mig == {'ads': False, 'clips': False, 'concerts': False, 'merch': False, 'podcasts': True, 'onboarding': True, 'legal': True}, 'migration douce v1.4 -> v1.5 (ads=false -> clips/concerts/merch=false)', mig)

    print('\n[4] Outils : Entretien, À propos, Nouveautés, mise à jour')
    js("SP_Portable.setTab('tools'); 'ok'")
    ok_cache = wait_for("SP_Portable.getToolUi().cacheLoading === false && SP_Portable.getToolUi().cacheSize !== null", 15, 0.25)
    check(bool(ok_cache), 'taille du cache récupérée', js("SP_Portable.getToolUi().cacheSize"))
    cache_api = api('GET', '/cache-size')
    check(cache_api.get('ok') is True and cache_api.get('size') == js("SP_Portable.getToolUi().cacheSize"), 'cache-size UI = API', (cache_api.get('size'), js("SP_Portable.getToolUi().cacheSize")))
    ctxt = js("document.querySelector('[data-sp-cache-size]').textContent")
    check(ctxt.startswith('Cache ') and ctxt != 'Cache —', 'libellé cache affiché', ctxt)
    about = js_json("Array.from(document.querySelectorAll('.sp-about-grid b')).map(b => b.textContent)")
    check(about[0] == 'v1.5.1' and about[1] == 'v1.5' and about[2] == 'v1.5.1', 'À propos : lanceur v1.5.1, interface v1.5, serveur v1.5.1', about)
    check(about[3] == 'v' + c.get('spotifyVersion', ''), 'À propos : version Spotify', about[3])
    # Nouveautés (ouvrir si fermé, vérifier, refermer)
    if js("document.querySelector('[data-sp-about-news-list]').hidden") is True:
        click('[data-sp-about-news]', 0.2)
    check(js("document.querySelector('[data-sp-about-news-list]').hidden") is False and js("document.querySelector('[data-sp-about-news]').getAttribute('aria-expanded')") == 'true', 'bouton Nouveautés : liste ouverte + aria-expanded')
    check(js("document.querySelectorAll('.sp-news-row').length") == 12 and 'v1.5' in js("document.querySelector('.sp-news-title').textContent"), 'Nouveautés v1.5 : 12 lignes', js("document.querySelector('.sp-news-title').textContent"))
    check(js("document.querySelector('[data-sp-about-news]').textContent") == 'Masquer les nouveautés', 'bouton Nouveautés : libellé basculé')
    click('[data-sp-about-news]', 0.2)
    check(js("document.querySelector('[data-sp-about-news-list]').hidden") is True and js("document.querySelector('[data-sp-about-news]').textContent") == 'Nouveautés', 'Nouveautés refermées')
    # Vérification des mises à jour (GitHub)
    click('[data-sp-about-update]', 0.3)
    ok_upd = wait_for("SP_Portable.getToolUi().updateBusy === false && SP_Portable.getRelease() !== null && SP_Portable.getToolUi().updateNote.length > 0", 30, 0.4)
    rel = js_json("SP_Portable.getRelease()")
    note = js("document.querySelector('[data-sp-about-update-note]').textContent")
    avail_hidden = js("document.querySelector('[data-sp-about-avail]').hidden")
    check(bool(ok_upd) and rel is not None and '.' in rel.get('latest', ''), 'vérificateur GitHub : release reçue', rel.get('tag') if rel else note)
    if rel:
        expect_avail = js("SP_PortableCore.compareVersions(%s, '1.5.0') > 0" % q(rel.get('latest')))
        check(rel.get('updateAvailable') == expect_avail and avail_hidden == (not expect_avail), 'updateAvailable cohérent + bandeau adapté', (rel.get('latest'), rel.get('updateAvailable'), expect_avail))
        check(rel.get('url', '').startswith('https://github.com/Code80123/spotify-portable'), 'release : URL limitée au dépôt', rel.get('url'))
        check(('dernière version' in note) if not expect_avail else ('Nouvelle version' in note), 'note de version cohérente', note)
        check(js("document.querySelector('[data-sp-about-download]').hidden") == (not expect_avail), 'bouton Télécharger visible seulement si mise à jour')
    # Vérification automatique silencieuse au démarrage
    check((js("SP_Portable.getToolUi().lastCheckAt") or 0) > 0, 'vérification auto des mises à jour effectuée au démarrage')
    # Bannière « Mettre à jour » : simulation d'une release plus récente (fetch simulé, rien n'est ouvert)
    js("""(()=>{const of=window.fetch; window.__spOrigFetch=of; window.fetch=function(u,o){ if(String(u).indexOf('/latest-release')>=0){ const b={ok:true, tag:'v9.9.9', latest:'9.9.9', updateAvailable:true, name:'Test v9.9.9', url:'https://github.com/Code80123/spotify-portable/releases/tag/v9.9.9', publishedAt:'2026-12-21T00:00:00Z', notes:'test', assets:[]}; return Promise.resolve(new Response(JSON.stringify(b), {status:200, headers:{'Content-Type':'application/json'}})); } return of.apply(this, arguments); }; return 'ok';})()""")
    js("SP_Portable.checkUpdates(); 'ok'")
    ok_fake = wait_for("SP_Portable.getToolUi().updateBusy === false && SP_Portable.getRelease() !== null && SP_Portable.getRelease().latest === '9.9.9'", 8, 0.2)
    check(bool(ok_fake) and js("document.querySelector('[data-sp-update-banner]').hidden") is False, 'bannière Mettre à jour : visible si version GitHub plus récente')
    check(js("document.querySelector('[data-sp-update-banner-title]').textContent") == 'Nouvelle version disponible : v9.9.9', 'bannière : titre avec le tag de la release', js("document.querySelector('[data-sp-update-banner-title]').textContent"))
    check('v1.5.0' in js("document.querySelector('[data-sp-update-banner-sub]').textContent") and 'Test v9.9.9' in js("document.querySelector('[data-sp-update-banner-sub]').textContent"), 'bannière : version actuelle + nom de la release', js("document.querySelector('[data-sp-update-banner-sub]').textContent"))
    check(js("document.querySelector('[data-sp-update-go]').textContent") == 'Mettre à jour' and js("document.querySelector('[data-sp-about-download]').hidden") is False and js("document.querySelector('[data-sp-about-avail]').hidden") is False, 'boutons Mettre à jour / Télécharger visibles')
    js("window.fetch = window.__spOrigFetch; delete window.__spOrigFetch; SP_Portable.checkUpdates(); 'ok'")
    ok_real = wait_for("SP_Portable.getToolUi().updateBusy === false && SP_Portable.getRelease() !== null && SP_Portable.getRelease().latest !== '9.9.9'", 25, 0.3)
    check(bool(ok_real) and js("document.querySelector('[data-sp-update-banner]').hidden") is True, 'bannière masquée quand aucune version plus récente')
    # Bloc Appels Discord (anti-pause)
    check(js("!!document.querySelector('[data-sp-discord-keep]') && document.querySelector('[data-sp-discord-keep]').checked === true"), 'Outils : option anti-pause Discord activée par défaut')
    rc0 = js("SP_Portable.getDiscordKeep().rescues") or 0
    exp_cnt0 = 'Aucune reprise' if rc0 <= 0 else ('%d reprise%s' % (rc0, 's' if rc0 > 1 else ''))
    check(js("document.querySelector('[data-sp-discord-count]').textContent") == exp_cnt0, 'Outils : compteur de reprises cohérent avec les reprises effectuées', (js("document.querySelector('[data-sp-discord-count]').textContent"), rc0))
    click('[data-sp-discord-keep]', 0.15)
    check(js("SP_Portable.getDiscordKeep().enabled") is False and js("localStorage.getItem('sp_portable_discord_keep_v1')") == '0', 'anti-pause Discord : décoché -> désactivé + mémorisé')
    click('[data-sp-discord-keep]', 0.15)
    check(js("SP_Portable.getDiscordKeep().enabled") is True and js("localStorage.getItem('sp_portable_discord_keep_v1')") == '1', 'anti-pause Discord : réactivé + mémorisé')
    dv = api('GET', '/discord-voice')
    check(dv.get('ok') is True and isinstance(dv.get('active'), bool) and isinstance(dv.get('apps'), list), '/discord-voice : état du micro Discord', dv)
    code, body = api_status('GET', '/discord-voice', None, token=False)
    check(code == 403, '/discord-voice sans jeton refusé (403)', code)
    # Entretien : confirmation puis vidage du cache
    size_before = api('GET', '/cache-size').get('size')
    click('[data-sp-clear-cache]', 0.35)
    check(js("document.querySelector('[data-sp-clear-confirm]').hidden") is False, 'Vider le cache : confirmation affichée')
    cftxt = js("document.querySelector('[data-sp-clear-confirm-text]').textContent")
    check('Vider le cache web et graphique' in cftxt and 'Ta session' in cftxt, 'confirmation : texte explicite', cftxt[:80])
    click('[data-sp-clear-cancel]', 0.2)
    check(js("SP_Portable.getToolUi().clearConfirm") is False and js("document.querySelector('[data-sp-clear-confirm]').hidden") is True, 'Annuler : confirmation refermée')
    check(js("document.querySelector('[data-sp-maint-note]').textContent").startswith('Vide le cache web et graphique'), 'Annuler : note d\'entretien par défaut restaurée')
    click('[data-sp-clear-cache]', 0.3)
    click('[data-sp-clear-ok]', 0.3)
    ok_clr = wait_for("SP_Portable.getToolUi().clearBusy === false && SP_Portable.getToolUi().clearConfirm === false && document.querySelector('[data-sp-maint-note]').textContent.indexOf('Cache vidé') === 0", 20, 0.25)
    mn = js("document.querySelector('[data-sp-maint-note]').textContent")
    check(bool(ok_clr), 'cache vidé via le panneau', mn)
    size_after = api('GET', '/cache-size').get('size')
    check(size_after <= size_before and js("SP_Portable.getToolUi().cacheSize") == size_after, 'taille du cache mise à jour après vidage', (size_before, size_after))
    check(js("document.querySelector('[data-sp-open-folder]').disabled") is False, 'bouton Ouvrir le dossier actif')
    # Sécurité des routes /open-url et /open-folder
    code, body = api_status('POST', '/open-url', {'url': 'https://evil.example/x'})
    check(code == 400, '/open-url : domaine étranger refusé (400)', (code, body[:80]))
    code, body = api_status('POST', '/open-folder', None, token=False)
    check(code == 403, '/open-folder sans jeton refusé (403)', code)
    code, body = api_status('GET', '/latest-release', None, token=False)
    check(code == 403, '/latest-release sans jeton refusé (403)', code)

    print('\n[5] Ma musique : yt-dlp et recherche YouTube avec choix')
    click('[data-sp-tab="music"]', 0.4)
    wait_for("SP_Portable.media.online === true && !SP_Portable.media.checking", 8)
    mst = js("SP_Portable.media.status")
    check(mst.startswith('Serveur local v1.5.1 prêt') and 'ffmpeg' in mst, 'statut Ma musique : serveur local v1.5.1 prêt', mst[:60])
    yv = js("SP_Portable.media.ytdlpVersion")
    check(js("document.querySelector('[data-sp-ytdlp-version]').textContent") == 'yt-dlp : ' + yv and len(yv) >= 6, 'ligne yt-dlp : version affichée', (yv, js("document.querySelector('[data-sp-ytdlp-version]').textContent")))
    check(js("document.querySelector('[data-sp-ytdlp-update]').textContent") == 'Mettre à jour yt-dlp' and js("document.querySelector('[data-sp-ytdlp-update]').disabled") is False, 'bouton Mettre à jour yt-dlp actif')
    check(js("document.querySelector('[data-sp-media-folder]').disabled") is False and js("SP_Portable.media.tracks.length === 0"), 'bouton Importer un dossier actif + bibliothèque vide')
    set_input('[data-sp-media-url]', 'Me at the zoo', 'input', 0.05)
    js("document.querySelector('[data-sp-media-mode]').value='m4a'; document.querySelector('[data-sp-media-target]').value=''; 'ok'")
    click('[data-sp-media-go]', 0.3)
    ok_s = wait_for("SP_Portable.media.search && SP_Portable.media.search.searched === true && SP_Portable.media.search.loading === false", 60, 0.3)
    check(bool(ok_s), 'recherche YouTube terminée', js("JSON.stringify(SP_Portable.media.search && SP_Portable.media.search.error)"))
    srch = js_json("SP_Portable.media.search") or {}
    items = srch.get('items', [])
    check(1 <= len(items) <= 5, '1 à 5 résultats proposés (au plus 5)', len(items))
    check(all(it.get('id') and it.get('title') and it.get('url', '').startswith('https://') for it in items), 'résultats : id, titre et URL renseignés')
    check('Me at the zoo' in srch.get('query', ''), 'requête conservée', srch.get('query'))
    dom_items = js("document.querySelectorAll('[data-sp-yt-pick]').length")
    check(dom_items == len(items) and js("document.querySelector('[data-sp-search]').hidden") is False, 'liste des résultats affichée dans le panneau', dom_items)
    first_thumb = js("(document.querySelector('.sp-yt-thumb img')||{}).getAttribute ? document.querySelector('.sp-yt-thumb img').getAttribute('src') : ''")
    check('/ytthumb/' in first_thumb and 't=' in first_thumb, 'vignette : URL /ytthumb avec jeton', first_thumb[:70])
    ok_img = wait_for("(()=>{const im=document.querySelectorAll('.sp-yt-thumb img'); if(!im.length) return false; return Array.from(im).every(i=>i.complete && i.naturalWidth > 0);})()", 25, 0.4)
    check(bool(ok_img), 'vignettes chargées dans le panneau', js("Array.from(document.querySelectorAll('.sp-yt-thumb img')).map(i=>i.naturalWidth)"))
    pick_i = 0
    for i, it in enumerate(items):
        if 'zoo' in (it.get('title') or '').lower():
            pick_i = i; break
    sub_txt = js("document.querySelector('[data-sp-yt-pick=\"%d\"] .sp-yt-item-sub').textContent" % pick_i)
    pick_title = items[pick_i]['title']
    check('·' in sub_txt and len(sub_txt) > 3, 'résultat : chaîne + durée', sub_txt)
    check(js("!!document.querySelector('[data-sp-yt-pick=\"%d\"] .sp-yt-go')" % pick_i), 'résultat : action Télécharger visible')
    js("document.querySelector('[data-sp-yt-pick=\"%d\"]').click(); 'ok'" % pick_i)
    time.sleep(0.5)
    check(js("SP_Portable.media.search === null && document.querySelector('[data-sp-search]').hidden === true"), 'choix validé : résultats refermés')
    check(js("document.querySelector('[data-sp-media-title]').value") == '' and js("SP_Portable.media.online === true"), 'formulaire prêt')
    jobs = js_json("SP_Portable.getJobs()")
    if not jobs or not jobs[0]['id'].startswith('j'):
        wait_for("SP_Portable.getJobs().length === 1 && SP_Portable.getJobs()[0].id.indexOf('j') === 0", 5, 0.1)
        jobs = js_json("SP_Portable.getJobs()")
    check(len(jobs) == 1 and jobs[0]['id'].startswith('j'), 'téléchargement du résultat choisi dans la file', [(j['id'], j['state']) for j in jobs])
    check(js("document.querySelector('[data-sp-job]').hidden") is False and js("document.querySelectorAll('[data-sp-job-item]').length") == 1, 'file d\'attente visible (1 ligne)')
    lbl = js("document.querySelector('[data-sp-job-item] .sp-job-label').textContent")
    check(('zoo' in lbl.lower()) and 'Audio M4A' in lbl, 'file : titre du résultat choisi affiché', lbl)
    check('ajouté à la file' in js("document.querySelector('[data-sp-media-hint]').textContent"), 'note : ajouté à la file d\'attente', js("document.querySelector('[data-sp-media-hint]').textContent"))
    ok_dl = wait_for("SP_Portable.media.tracks.length === 1 && SP_Portable.getJobs().length === 0 && !SP_Portable.media.importing", 90, 0.5)
    check(bool(ok_dl), 'téléchargement M4A terminé (1 titre)', js("JSON.stringify(SP_Portable.getJobs())") + ' | ' + js("document.querySelector('[data-sp-media-hint]').textContent"))
    ok_note = wait_for("document.querySelector('[data-sp-media-hint]').textContent.indexOf('ajouté') >= 0", 5, 0.2)
    check(bool(ok_note) and js("document.querySelector('[data-sp-job]').hidden") is True, 'note d\'ajout + file masquée', js("document.querySelector('[data-sp-media-hint]').textContent"))
    tr0 = js_json("SP_Portable.media.tracks[0]") or {}
    T_YT = tr0.get('id', '')
    check(tr0.get('kind') == 'audio' and tr0.get('ext') == 'm4a' and tr0.get('duration', 0) > 5, 'titre M4A : audio m4a, durée', (tr0.get('kind'), tr0.get('ext'), tr0.get('duration')))
    check(tr0.get('cover') is True and tr0.get('source') == 'url' and len(tr0.get('title', '')) > 0 and len(tr0.get('artist', '')) > 0, 'titre M4A : pochette, source URL (YouTube), titre/auteur auto', (tr0.get('cover'), tr0.get('source'), tr0.get('title'), tr0.get('artist')))

    print('\n[6] File d\'attente : plusieurs téléchargements, annulation individuelle')
    click('[data-sp-pl-new]', 0.15)
    set_input('[data-sp-pl-new-name]', 'File Test', 'input', 0.05)
    click('[data-sp-pl-create]', 0.25)
    pls = js_json("SP_Portable.getPlaylists().playlists")
    PLQ = [p['id'] for p in pls if p['name'] == 'File Test'][0] if pls else ''
    check(PLQ != '', 'playlist « File Test » créée', [p['name'] for p in pls])
    # a) deux liens longs : le 2e est en attente, on l'annule, puis on annule le 1er
    LONG1 = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
    LONG2 = 'https://www.youtube.com/watch?v=ScMzIvxBSi4'  # 1 h
    js("document.querySelector('[data-sp-media-target]').value=''; document.querySelector('[data-sp-media-mode]').value='m4a'; 'ok'")
    set_input('[data-sp-media-url]', LONG1, 'input', 0.05)
    click('[data-sp-media-go]', 0.3)
    set_input('[data-sp-media-url]', LONG2, 'input', 0.05)
    click('[data-sp-media-go]', 0.3)
    ok_2 = wait_for("SP_Portable.getJobs().length === 2 && SP_Portable.getJobs().every(j => j.id.indexOf('j') === 0)", 8, 0.15)
    check(bool(ok_2), 'deux téléchargements en file simultanément', [(j['id'], j['state']) for j in (js_json("SP_Portable.getJobs()") or [])])
    check(js("document.querySelector('[data-sp-job]').hidden") is False and js("document.querySelectorAll('[data-sp-job-item]').length") == 2, 'file : 2 lignes affichées')
    check(js("document.querySelector('[data-sp-media-dot]').classList.contains('sp-busy')"), 'pastille statut : occupée pendant la file')
    js("document.querySelector('[data-sp-media-dot]').classList.contains('sp-busy')")
    ok_run = wait_for("SP_Portable.getJobs().length === 2 && SP_Portable.getJobs().some(j => j.state === 'running') && SP_Portable.getJobs().some(j => j.state !== 'running')", 12, 0.2)
    jobs = js_json("SP_Portable.getJobs()") or []
    running = [j for j in jobs if j['state'] == 'running']
    queued = [j for j in jobs if j['state'] != 'running']
    check(bool(ok_run) and len(queued) == 1 and len(running) == 1, 'un job en cours + un job en attente', [(j['id'], j['state']) for j in jobs])
    qid = queued[0]['id'] if queued else ''
    rid = running[0]['id'] if running else (jobs[0]['id'] if jobs else '')
    if qid and rid:
        check(js("document.querySelector('[data-sp-job-item=\"%s\"] [data-sp-job-cancel]').textContent" % qid) == 'Retirer', 'job en attente : bouton « Retirer »')
        js("document.querySelector('[data-sp-job-item=\"%s\"] [data-sp-job-cancel]').click(); 'ok'" % qid)
        time.sleep(0.45)
        jobs2 = js_json("SP_Portable.getJobs()") or []
        check(len(jobs2) == 1 and jobs2[0]['id'] == rid, 'annulation du job en attente : seul le job en cours reste', [(j['id'], j['state']) for j in jobs2])
        check('retiré' in (js("document.querySelector('[data-sp-media-hint]').textContent") or '').lower(), 'note : retiré de la file', js("document.querySelector('[data-sp-media-hint]').textContent"))
        check(js("document.querySelectorAll('[data-sp-job-item]').length") == 1, 'file : 1 ligne restante')
        wait_for("SP_Portable.getJobs().length === 1 && SP_Portable.getJobs()[0].state === 'running'", 4, 0.15)
        check(js("document.querySelector('[data-sp-job-item=\"%s\"] [data-sp-job-cancel]').textContent" % rid) == 'Annuler', 'job en cours : bouton « Annuler »')
        js("document.querySelector('[data-sp-job-item=\"%s\"] [data-sp-job-cancel]').click(); 'ok'" % rid)
        time.sleep(0.5)
        check(js("SP_Portable.getJobs().length") == 0 and js("document.querySelector('[data-sp-job]').hidden") is True, 'annulation du job en cours : file vide + masquée')
        check(('annulé' in (js("document.querySelector('[data-sp-media-hint]').textContent") or '').lower()), 'note : téléchargement annulé', js("document.querySelector('[data-sp-media-hint]').textContent"))
    else:
        qid = rid = ''
    time.sleep(2.0)
    check(js("SP_Portable.media.tracks.length") == 1, 'aucun morceau fantôme après les annulations', js("SP_Portable.media.tracks.length"))
    tmp_ok = False
    for _ in range(30):
        if len(os.listdir(os.path.join(LM, 'tmp'))) == 0:
            tmp_ok = True; break
        time.sleep(0.25)
    check(tmp_ok, 'dossier tmp nettoyé après annulations', os.listdir(os.path.join(LM, 'tmp')))
    # b) enchaînement : long annulé -> le court (cible File Test) démarre et se termine
    js("document.querySelector('[data-sp-media-target]').value=%s; 'ok'" % q(PLQ))
    set_input('[data-sp-media-url]', LONG1, 'input', 0.05)
    click('[data-sp-media-go]', 0.3)
    set_input('[data-sp-media-url]', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 'input', 0.05)
    click('[data-sp-media-go]', 0.3)
    ok_2b = wait_for("SP_Portable.getJobs().length === 2 && SP_Portable.getJobs().every(j => j.id.indexOf('j') === 0)", 8, 0.15)
    check(bool(ok_2b), 'deuxième vague : 2 jobs en file', [(j['id'], j['state']) for j in (js_json("SP_Portable.getJobs()") or [])])
    wait_for("SP_Portable.getJobs().length === 2 && SP_Portable.getJobs().some(j => j.state === 'running')", 12, 0.2)
    jobs = js_json("SP_Portable.getJobs()") or []
    running = [j for j in jobs if j['state'] == 'running'] or jobs[:1]
    rid2 = running[0]['id']
    js("document.querySelector('[data-sp-job-item=\"%s\"] [data-sp-job-cancel]').click(); 'ok'" % rid2)
    ok_next = wait_for("SP_Portable.getJobs().length === 1 && SP_Portable.getJobs()[0].id !== %s" % q(rid2), 6, 0.15)
    check(bool(ok_next), 'job en cours annulé : le suivant de la file démarre', [(j['id'], j['state']) for j in (js_json("SP_Portable.getJobs()") or [])])
    ok_dl2 = wait_for("SP_Portable.media.tracks.length === 2 && SP_Portable.getJobs().length === 0 && !SP_Portable.media.importing", 120, 0.5)
    check(bool(ok_dl2), 'téléchargement suivant terminé (2 titres)', js("JSON.stringify(SP_Portable.getJobs())") + ' | ' + js("document.querySelector('[data-sp-media-hint]').textContent"))
    lib = js_json("SP_Portable.media.tracks") or []
    T_DL = [t['id'] for t in lib if t['id'] != T_YT][0] if len(lib) > 1 else ''
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    plq = [p for p in pls if p['id'] == PLQ][0] if pls else None
    check(plq is not None and T_DL in plq['trackIds'], 'titre terminé ajouté à la playlist cible « File Test »', plq['trackIds'] if plq else None)
    ok_n2 = wait_for("document.querySelector('[data-sp-media-hint]').textContent.indexOf('ajouté') >= 0", 5, 0.2)
    check(bool(ok_n2) and js("document.querySelector('[data-sp-job]').hidden") is True, 'note d\'ajout + file masquée après le 2e téléchargement', js("document.querySelector('[data-sp-media-hint]').textContent"))

    print('\n[7] Import d\'un dossier : tags MP3 / FLAC / M4A + pochettes')
    # désélectionner la playlist pour ne pas y ajouter les imports
    js("document.querySelector('[data-sp-pl-select=\"%s\"]').click(); 'ok'" % PLQ)
    time.sleep(0.3)
    check(js("SP_Portable.media.selected") is None, 'playlist désélectionnée avant import')
    fspec = [
        ('01 - Tag MP3.mp3', os.path.join(MEDIA_DIR, '01 - Tag MP3.mp3')),
        ('02 - Tag FLAC.flac', os.path.join(MEDIA_DIR, '02 - Tag FLAC.flac')),
        ('03 - Tag M4A.m4a', os.path.join(MEDIA_DIR, 'Sous', '03 - Tag M4A.m4a')),
        ('notes.txt', os.path.join(MEDIA_DIR, 'notes.txt')),
    ]
    files_js = [{'name': n, 'b64': base64.b64encode(open(p, 'rb').read()).decode('ascii')} for n, p in fspec]
    r = js("""(()=>{const files=%s.map(f=>{const b=atob(f.b64); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); return new File([u], f.name, {type:''});}); const dt=new DataTransfer(); files.forEach(f=>dt.items.add(f)); const inp=document.querySelector('[data-sp-media-folder-input]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return inp.files.length;})()""" % q(files_js))
    check(r in (0, 4), 'dossier simulé dans le champ d\'import (4 fichiers)', r)
    ok_imp = wait_for("SP_Portable.media.tracks.length === 5 && !SP_Portable.media.importing", 40, 0.3)
    check(bool(ok_imp), '3 fichiers audio importés (5 titres au total)', js("SP_Portable.media.tracks.length") if not ok_imp else js("SP_Portable.media.tracks.length"))
    wait_for("document.querySelector('[data-sp-media-hint]').textContent.indexOf('importé') >= 0", 5, 0.2)
    hint_imp = js("document.querySelector('[data-sp-media-hint]').textContent")
    check('3 fichiers importés' in hint_imp and 'notes.txt' in hint_imp, 'note d\'import : 3 importés, notes.txt ignoré', hint_imp)
    lib = js_json("SP_Portable.media.tracks") or []
    by_title = {t['title']: t for t in lib}
    t_mp3 = by_title.get('Titre Tag MP3'); t_flac = by_title.get('Titre Tag FLAC'); t_m4a = by_title.get('Titre Tag M4A')
    check(t_mp3 is not None and t_mp3.get('artist') == 'Artiste Tag' and t_mp3.get('ext') == 'mp3' and t_mp3.get('duration', 0) > 1, 'MP3 : titre + artiste lus dans les tags ID3', (t_mp3 or {}).get('title'), )
    check(t_flac is not None and t_flac.get('artist') == 'Artiste Flac' and t_flac.get('ext') == 'flac' and t_flac.get('duration', 0) > 1, 'FLAC : titre + artiste lus dans les tags Vorbis', (t_flac or {}).get('title'))
    check(t_m4a is not None and t_m4a.get('artist') == 'Artiste M4A' and t_m4a.get('ext') == 'm4a' and t_m4a.get('duration', 0) > 1, 'M4A : titre + artiste lus dans les tags iTunes', (t_m4a or {}).get('title'))
    check(all(t is not None and t.get('cover') is True for t in (t_mp3, t_flac, t_m4a)), 'pochettes extraites des 3 fichiers', [(t or {}).get('cover') for t in (t_mp3, t_flac, t_m4a)])
    cover_ok = False
    if t_mp3:
        try:
            im = api('GET', '/cover/' + t_mp3['id'], raw=True)
            cover_ok = len(im) > 200 and im[:2] == b'\xff\xd8'
        except Exception:
            cover_ok = False
    check(cover_ok, 'pochette MP3 servie en JPEG par le serveur')
    check(js("document.querySelectorAll('[data-sp-lib] .sp-tr').length") == 5 and js("document.querySelector('[data-sp-lib-count]').textContent").startswith('5 titres'), 'bibliothèque : 5 lignes affichées')
    T_MP3, T_FLAC, T_M4A = (t_mp3 or {}).get('id', ''), (t_flac or {}).get('id', ''), (t_m4a or {}).get('id', '')

    print('\n[8] Playlists M3U : export et import')
    click('[data-sp-pl-new]', 0.15)
    set_input('[data-sp-pl-new-name]', 'Mes Tags', 'input', 0.05)
    click('[data-sp-pl-create]', 0.25)
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    PLT = [p['id'] for p in pls if p['name'] == 'Mes Tags'][0] if pls else ''
    check(PLT != '' and js("SP_Portable.media.selected") == PLT, 'playlist « Mes Tags » créée + sélectionnée')
    for tid in (T_M4A, T_FLAC, T_MP3):
        js("(()=>{const b=document.querySelector('[data-sp-tr-add=\"%s\"]'); if(b) b.click(); return !!b;})()" % tid)
        time.sleep(0.22)
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    plt = [p for p in pls if p['id'] == PLT][0] if pls else None
    check(plt is not None and plt['trackIds'] == [T_M4A, T_FLAC, T_MP3], '3 titres ajoutés à « Mes Tags »', plt['trackIds'] if plt else None)
    m3u = js("SP_Portable.playlistM3U(%s)" % q(PLT))
    exp_parts = ['#EXTM3U', '#PLAYLIST:Mes Tags', '#EXTINF:3,Artiste M4A - Titre Tag M4A', '#SP-PORTABLE-ID:' + T_M4A,
                 'Data/LocalMusic/files/' + T_M4A + '.m4a', '#EXTINF:3,Artiste Flac - Titre Tag FLAC', '#SP-PORTABLE-ID:' + T_FLAC,
                 'Data/LocalMusic/files/' + T_FLAC + '.flac', '#EXTINF:3,Artiste Tag - Titre Tag MP3', '#SP-PORTABLE-ID:' + T_MP3,
                 'Data/LocalMusic/files/' + T_MP3 + '.mp3']
    check(all(x in (m3u or '') for x in exp_parts), 'export M3U : en-tête, EXTINF, identifiants et chemins relatifs', (m3u or '')[:160])
    rt = js_json("(()=>{const p=SP_PortableCore.parseM3U(SP_Portable.playlistM3U(%s)); return SP_PortableCore.matchM3U(p, SP_Portable.media.tracks);})()" % q(PLT))
    check(rt == {'name': 'Mes Tags', 'trackIds': [T_M4A, T_FLAC, T_MP3], 'missing': 0}, 'export M3U relu et réassocié à l\'identique', rt)
    check(js("document.querySelectorAll('[data-sp-pl-export]').length") >= 2 and js("!!document.querySelector('[data-sp-pl-detail] [data-sp-pl-export=\"%s\"]')" % PLT), 'boutons d\'export M3U présents (ligne + détail)')
    before_pls = len(pls)
    m3u_import = ('#EXTM3U\n#PLAYLIST:Import M3U\n#EXTINF:3,Artiste Flac - Titre Tag FLAC\nC:\\Musique\\ailleurs.flac\n'
                  '#EXTINF:3,Artiste Inconnu - Jamais Vu\nabsent.mp3\n#EXTINF:3,Artiste Inconnu - Autre titre\n'
                  '#SP-PORTABLE-ID:%s\nD:\\x\\z.mp3\n' % T_MP3)
    r = js("""(()=>{const f=new File([%s],'import_test.m3u',{type:'audio/x-mpegurl'}); const dt=new DataTransfer(); dt.items.add(f); const inp=document.querySelector('[data-sp-m3u-file]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return inp.files.length;})()""" % q(m3u_import))
    check(r in (0, 1), 'fichier M3U simulé dans le champ d\'import', r)
    ok_m = wait_for("SP_Portable.getPlaylists().playlists.length === %d" % (before_pls + 1), 6, 0.2)
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    newp = [p for p in pls if p['name'] == 'Import M3U']
    check(bool(ok_m) and len(newp) == 1 and newp[0]['trackIds'] == [T_FLAC, T_MP3], 'M3U importé : playlist « Import M3U » (2 titres associés)', newp[0] if newp else [p['name'] for p in pls])
    hint_m = js("document.querySelector('[data-sp-media-hint]').textContent")
    check('Import M3U' in hint_m and '2 titres' in hint_m and '1 introuvable' in hint_m, 'note d\'import M3U : 2 titres, 1 introuvable', hint_m)
    r = js("""(()=>{const f=new File([%s],'import_test.m3u',{type:'audio/x-mpegurl'}); const dt=new DataTransfer(); dt.items.add(f); const inp=document.querySelector('[data-sp-m3u-file]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return 1;})()""" % q(m3u_import))
    ok_m2 = wait_for("SP_Portable.getPlaylists().playlists.length === %d" % (before_pls + 2), 6, 0.2)
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    check(bool(ok_m2) and any(p['name'] == 'Import M3U (2)' for p in pls), 'réimport M3U : nom dédoublonné « Import M3U (2) »', [p['name'] for p in pls])
    js("""(()=>{const f=new File(['#EXTM3U\\n'],'vide.m3u',{type:'audio/x-mpegurl'}); const dt=new DataTransfer(); dt.items.add(f); const inp=document.querySelector('[data-sp-m3u-file]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return 1;})()""")
    wait_for("document.querySelector('[data-sp-media-hint]').textContent.indexOf('Aucune entrée') >= 0", 5, 0.2)
    check('Aucune entrée' in js("document.querySelector('[data-sp-media-hint]').textContent"), 'M3U vide : message clair', js("document.querySelector('[data-sp-media-hint]').textContent"))

    print('\n[9] Sauvegarde automatique : préférences, manuelle, rotation 12')
    clear_backups()
    check(backups_list() == [], 'dossier Data\\Backups vidé pour le test')
    js("SP_Portable.setTab('presets'); 'ok'")
    time.sleep(0.45)
    opts = js_json("Array.from(document.querySelector('[data-sp-autobak-every]').options).map(o => o.value)")
    check(opts == ['7', '1', '30', 'off'], 'fréquences proposées : semaine, jour, mois, désactivée', opts)
    set_input('[data-sp-autobak-every]', '1', 'change', 0.25)
    ab = js_json("SP_Portable.getAutoBackup()")
    check(ab['enabled'] is True and ab['everyDays'] == 1, 'fréquence « Chaque jour » enregistrée', ab)
    check(json.loads(js("localStorage.getItem('sp_portable_autobackup_v1')") or '{}').get('everyDays') == 1, 'préférence persistée dans localStorage')
    set_input('[data-sp-autobak-every]', 'off', 'change', 0.25)
    check(js("SP_Portable.getAutoBackup().enabled") is False and js("document.querySelector('[data-sp-autobak-state]').textContent") == 'Désactivée', 'option Désactivée : état affiché', js("document.querySelector('[data-sp-autobak-state]').textContent"))
    set_input('[data-sp-autobak-every]', '7', 'change', 0.25)
    check(js("SP_Portable.getAutoBackup().enabled") is True and js("SP_Portable.getAutoBackup().everyDays") == 7, 'retour à « Chaque semaine »')
    # sauvegarde auto due : on remet lastAt à 0 et on déclenche
    js("(()=>{const a=SP_Portable.getAutoBackup(); a.enabled=true; a.everyDays=7; a.lastAt=0; SP_Portable.checkAutoBackup(); return 'ok';})()")
    ok_ab = wait_for("SP_Portable.getAutoBackup().lastAt > 0 && document.querySelector('[data-sp-autobak-note]').textContent.indexOf('Sauvegarde automatique enregistrée') === 0", 12, 0.25)
    ab = js_json("SP_Portable.getAutoBackup()")
    autos = [f for f in backups_list() if f.startswith('auto-')]
    check(bool(ok_ab) and len(autos) == 1 and ab['lastName'] == autos[0], 'sauvegarde auto créée dans Data\\Backups', (autos, ab.get('lastName')))
    check(abs(ab['lastAt'] - int(time.time() * 1000)) < 120000, 'date de dernière sauvegarde enregistrée', ab['lastAt'])
    check('dernière' in js("document.querySelector('[data-sp-autobak-state]').textContent").lower() or 'derni' in js("document.querySelector('[data-sp-autobak-state]').textContent").lower() or 'Derni' in js("document.querySelector('[data-sp-autobak-state]').textContent"), 'état « Dernière : … » affiché', js("document.querySelector('[data-sp-autobak-state]').textContent"))
    autofile = os.path.join(BACKUPS, autos[0]) if autos else ''
    autojson = {}
    if autofile and os.path.isfile(autofile):
        autojson = json.load(open(autofile, encoding='utf-8'))
    check(autojson.get('app') == 'spotify-portable' and autojson.get('state', {}).get('pseudo') == 'Alex' and autojson.get('state', {}).get('accent') == '#1ed760', 'contenu de la sauvegarde auto : réglages utilisateur', list(autojson.keys()))
    check(set(autojson.get('state', {}).get('cleanParts', {}).keys()) == {'ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'}, 'sauvegarde : 7 catégories cleanParts', autojson.get('state', {}).get('cleanParts'))
    check(len(autojson.get('playlists', {}).get('playlists', [])) >= 3, 'sauvegarde : playlists incluses', len(autojson.get('playlists', {}).get('playlists', [])))
    # sauvegarde manuelle depuis le panneau
    click('[data-sp-autobak-now]', 0.3)
    ok_man = wait_for("document.querySelector('[data-sp-autobak-note]').textContent.indexOf('Sauvegarde manuelle enregistrée') === 0", 10, 0.25)
    mans = [f for f in backups_list() if f.startswith('manuel-')]
    check(bool(ok_man) and len(mans) == 1, 'sauvegarde manuelle : fichier manuel-*.json créé', (mans, js("document.querySelector('[data-sp-autobak-note]').textContent")))
    check('manuel-' in js("document.querySelector('[data-sp-autobak-note]').textContent") and 'Data\\Backups' in js("document.querySelector('[data-sp-autobak-note]').textContent"), 'note : sauvegarde manuelle enregistrée', js("document.querySelector('[data-sp-autobak-note]').textContent"))
    # rotation : 13 sauvegardes auto via l'API -> 12 auto conservées
    payload = js_json("SP_Portable.getBackup()")
    created_names = []
    deleted_names = []
    last = None
    for i in range(13):
        last = api('POST', '/backup?kind=auto', payload)
        created_names.append(last.get('name', ''))
        deleted_names += last.get('deleted', [])
        time.sleep(0.02)
    autos2 = [f for f in backups_list() if f.startswith('auto-')]
    mans2 = [f for f in backups_list() if f.startswith('manuel-')]
    check(len(autos2) == 12, 'rotation : 12 sauvegardes auto conservées', len(autos2))
    check(len(mans2) == 1 and len(backups_list()) == 13, 'rotation : sauvegarde manuelle conservée', len(backups_list()))
    check(len(deleted_names) >= 2 and all(d not in autos2 for d in deleted_names) and set(autos2) <= set([autos[0]] + created_names) and all(n in created_names + [autos[0]] for n in autos2),
          'rotation : les plus anciennes auto supprimées, les 12 dernières conservées', (len(deleted_names), deleted_names[:3]))
    bl = api('GET', '/backups')
    check(bl.get('ok') is True and bl.get('maxAuto') == 12 and len(bl.get('backups', [])) == 13, '/backups : liste + maxAuto 12', (bl.get('maxAuto'), len(bl.get('backups', []))))
    code, body = api_status('POST', '/backup?kind=auto', {'x': 1})
    check(code == 400, '/backup : contenu sans marqueur refusé (400)', code)
    # remettre une fréquence propre + note
    set_input('[data-sp-autobak-every]', '7', 'change', 0.2)

    print('\n[10] Mise à jour de yt-dlp (GitHub)')
    before_v = js("SP_Portable.media.ytdlpVersion")
    set_input('[data-sp-media-url]', '', 'input', 0.02)
    click('[data-sp-ytdlp-update]', 0.4)
    check(js("SP_Portable.media.ytdlpBusy") is True and js("document.querySelector('[data-sp-ytdlp-update]').disabled") is True, 'mise à jour yt-dlp : bouton occupé', js("SP_Portable.media.ytdlpBusy"))
    ok_yt = wait_for("SP_Portable.media.ytdlpBusy === false", 200, 0.5)
    hint_yt = js("document.querySelector('[data-sp-media-hint]').textContent")
    after_v = js("SP_Portable.media.ytdlpVersion")
    ok_ytdlp = ('yt-dlp mis à jour' in hint_yt) and bool(after_v) and os.path.isfile(os.path.join(ROOT, 'Bin', 'yt-dlp.previous.exe')) and os.path.getsize(os.path.join(ROOT, 'Bin', 'yt-dlp.exe')) > 5 * 1024 * 1024
    check(bool(ok_yt) and ok_ytdlp, 'yt-dlp mis à jour : %s -> %s (ancien conservé en .previous.exe)' % (before_v, after_v), hint_yt)
    check(js("document.querySelector('[data-sp-ytdlp-update]').disabled") is False and js("document.querySelector('[data-sp-ytdlp-version]').textContent") == 'yt-dlp : ' + (after_v or ''), 'ligne yt-dlp : version et bouton réactivés', js("document.querySelector('[data-sp-ytdlp-version]').textContent"))
    p2 = api('GET', '/ping')
    check(p2.get('ytdlpVersion') == after_v and p2.get('ytdlp') is True, '/ping : nouvelle version yt-dlp', p2.get('ytdlpVersion'))

    print('\n[11] Rechargement de l\'interface (persistance)')
    autos_before = len([f for f in backups_list() if f.startswith('auto-')])
    js("SP_Portable.close(); location.reload(); 'reloading'")
    time.sleep(9)
    cdp('Page.bringToFront')
    time.sleep(1.0)
    check(js("document.hidden") is False, 'fenêtre visible après rechargement')
    ok_rl = wait_for("!!(window.SP_Portable && window.SP_Portable.version === '1.5')", 8)
    check(bool(ok_rl), 'rechargement : v1.5 active')
    ok_on = wait_for("SP_Portable.media.online === true && SP_Portable.media.tracks.length === 5 && SP_Portable.getJobs().length === 0", 12, 0.3)
    check(bool(ok_on), 'rechargement : serveur en ligne, 5 titres restaurés, file vide', (js("SP_Portable.media.tracks.length"), js("SP_Portable.media.online")))
    s = st()
    check(set(s.get('cleanParts', {}).keys()) == {'ads', 'clips', 'concerts', 'merch', 'podcasts', 'onboarding', 'legal'} and s['pseudo'] == 'Alex' and s['accent'] == '#1ed760' and s['background'] == 'soir' and s['wallpaper'] == 'montagne' and s['panelOpacity'] == 50, 'réglages utilisateur conservés (7 catégories, soir, #1ed760, montagne, 50 %)', s.get('cleanParts'))
    pls = js_json("SP_Portable.getPlaylists().playlists") or []
    check(len(pls) == 4 and any(p['name'] == 'Mes Tags' and len(p['trackIds']) == 3 for p in pls), 'playlists conservées après rechargement', [(p['name'], len(p['trackIds'])) for p in pls])
    ab2 = js_json("SP_Portable.getAutoBackup()")
    check(ab2['enabled'] is True and ab2['everyDays'] == 7 and ab2['lastAt'] > 0, 'préférences de sauvegarde auto conservées', ab2)
    time.sleep(1.5)
    autos_after = len([f for f in backups_list() if f.startswith('auto-')])
    check(autos_after == autos_before, 'pas de sauvegarde auto recréée tant qu\'elle n\'est pas due', (autos_before, autos_after))
    js("SP_Portable.open(); 'ok'")
    time.sleep(0.3)
    check(js("(()=>{const b=document.querySelector('[data-sp-repair]'); return !!b && b.hidden === true;})()"), 'bannière d\'auto-réparation toujours masquée (pas de réparation)')

    print('\n[11b] Barre « Ma musique » à la place de la barre Spotify + anti-pause Discord')
    js("SP_Portable.close(); 'ok'")
    tid_loc = js("SP_Portable.media.tracks.length ? SP_Portable.media.tracks[0].id : ''")
    js("SP_Portable.playTrack(%s); 'ok'" % q(tid_loc))
    ok_play = wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && a.currentTime > 0.3;})()", 10, 0.2)
    time.sleep(0.5)
    check(bool(ok_play) and js("document.documentElement.classList.contains('sp-mp-open')") is True, 'lecture locale : classe sp-mp-open posée')
    g = js_json("(()=>{const m=document.querySelector('#sp-mp').getBoundingClientRect(), b=document.querySelector('[data-testid=\"now-playing-bar\"]').getBoundingClientRect(), cs=getComputedStyle(document.querySelector('[data-testid=\"now-playing-bar\"]')); const ms=getComputedStyle(document.querySelector('#sp-mp')); return {mx:Math.round(m.x),my:Math.round(m.y),mw:Math.round(m.width),mh:Math.round(m.height),bx:Math.round(b.x),by:Math.round(b.y),bw:Math.round(b.width),bh:Math.round(b.height),bvis:cs.visibility,mbg:ms.backgroundImage,msh:ms.boxShadow,mrad:ms.borderTopLeftRadius,brad:cs.borderTopLeftRadius,before:getComputedStyle(document.querySelector('#sp-mp'),'::before').content,playBg:getComputedStyle(document.querySelector('#sp-mp [data-sp-mp=\"toggle\"]')).backgroundImage,playShadow:getComputedStyle(document.querySelector('#sp-mp [data-sp-mp=\"toggle\"]')).boxShadow,fillBg:getComputedStyle(document.querySelector('#sp-mp [data-sp-mp-fill]')).backgroundImage,artBg:getComputedStyle(document.querySelector('#sp-mp [data-sp-mp-art]')).backgroundImage};})()")
    check(g['mx'] == g['bx'] and g['my'] == g['by'] and g['mw'] == g['bw'] and g['mh'] == g['bh'], 'barre Ma musique : mêmes coordonnées que la barre Spotify', g)
    check(g['bvis'] == 'hidden', 'barre Spotify masquée pendant la lecture locale', g['bvis'])
    check(g['mbg'] == 'none' and g['msh'] == 'none' and g['before'] == 'none' and g['playBg'] == 'none' and g['playShadow'] == 'none' and g['fillBg'] == 'none', 'barre Ma musique : plate (aucun dégradé, aucune lueur)', {k: g[k] for k in ('mbg', 'msh', 'before', 'playBg', 'playShadow', 'fillBg')})
    check(g['mrad'] == g['brad'], 'barre Ma musique : même arrondi que la barre Spotify', (g['mrad'], g['brad']))
    lab = js_json("Array.from(document.querySelectorAll('#sp-mp .sp-mp-ctl [data-sp-mp]')).map(b => b.getAttribute('data-sp-mp'))")
    check(lab == ['shuffle', 'prev', 'toggle', 'next', 'repeat'], 'barre Ma musique : contrôles au centre (aléatoire, précédent, lecture, suivant, répétition)', lab)
    check(js("!!document.querySelector('#sp-mp .sp-mp-left [data-sp-mp-title]') && !!document.querySelector('#sp-mp .sp-mp-left [data-sp-mp-artist]') && document.querySelector('#sp-mp .sp-mp-src').textContent === 'Ma musique'"), 'barre Ma musique : titre, artiste et mention « Ma musique » à gauche')
    # même emplacement sur la page Recherche de Spotify
    js("""(()=>{const i=document.querySelector('#global-nav-bar input[data-testid="search-input"], input[data-testid="search-input"], input[role="combobox"], input[type="search"]'); if(!i) return 'none'; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; i.focus(); s.call(i,''); i.dispatchEvent(new Event('input',{bubbles:true})); s.call(i,'daft punk'); i.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()""")
    time.sleep(0.4)
    cdp('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'Enter', 'code': 'Enter', 'windowsVirtualKeyCode': 13})
    cdp('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'Enter', 'code': 'Enter', 'windowsVirtualKeyCode': 13})
    time.sleep(1.0)
    ok_srch = wait_for("!!document.querySelector('#main-view button[data-testid=\"play-button\"]') && (document.querySelector('#main-view')||document.body).innerText.toLowerCase().indexOf('daft punk') >= 0", 10, 0.3)
    check(bool(ok_srch), 'page Recherche Spotify : résultats affichés pour « daft punk »')
    g2 = js_json("(()=>{const m=document.querySelector('#sp-mp').getBoundingClientRect(), b=document.querySelector('[data-testid=\"now-playing-bar\"]').getBoundingClientRect(); return {hidden:document.querySelector('#sp-mp').hidden, mx:Math.round(m.x),my:Math.round(m.y),mw:Math.round(m.width),mh:Math.round(m.height),bx:Math.round(b.x),by:Math.round(b.y),bw:Math.round(b.width),bh:Math.round(b.height)};})()")
    check(g2['hidden'] is False and g2['mx'] == g2['bx'] and g2['my'] == g2['by'] and g2['mw'] == g2['bw'] and g2['mh'] == g2['bh'], 'page Recherche Spotify : barre Ma musique toujours en place', g2)
    js("""(()=>{const b=[...document.querySelectorAll('#global-nav-bar button, #global-nav-bar a')].find(e=>/accueil|home/i.test((e.getAttribute('aria-label')||'')+' '+(e.getAttribute('title')||'')+' '+(e.textContent||''))); if(b) b.click(); return 'ok';})()""")
    time.sleep(1.5)
    # le morceau de test (3 s) a pu se terminer pendant la navigation : on le relance avant de tester lecture/pause
    js("SP_Portable.playTrack(%s); 'ok'" % q(tid_loc))
    ok_replay = wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && !a.ended && a.currentTime > 0.2 && a.currentTime < 2.2;})()", 8, 0.1)
    check(bool(ok_replay), 'lecture locale relancée avant le test lecture/pause', js("JSON.stringify({p:SP_Portable.getAudio().paused,t:SP_Portable.getAudio().currentTime,e:SP_Portable.getAudio().ended})"))
    # pause / reprise via la barre
    click('#sp-mp [data-sp-mp="toggle"]', 0.3)
    check(js("SP_Portable.getAudio().paused === true"), 'barre Ma musique : bouton lecture met en pause le lecteur local')
    click('#sp-mp [data-sp-mp="toggle"]', 0.4)
    check(js("SP_Portable.getAudio().paused === false"), 'barre Ma musique : bouton lecture relance le lecteur local')
    click('#sp-mp [data-sp-mp="close"]', 0.35)
    check(js("document.getElementById('sp-mp').hidden === true && !document.documentElement.classList.contains('sp-mp-open') && getComputedStyle(document.querySelector('[data-testid=\"now-playing-bar\"]')).visibility === 'visible'"), 'fermeture : la barre Spotify d\'origine réapparaît')
    # Anti-pause Discord : lecture Spotify réelle, pause « externe » (clic programmé, sans geste souris) puis reprise auto
    js("SP_Portable.setDiscordVoiceForTest(true); 'ok'")
    resc0 = js("SP_Portable.getDiscordKeep().rescues") or 0
    js("""(()=>{const b=document.querySelector('#main-view button[data-testid="play-button"]'); if(b) b.click(); return b ? 'ok' : 'none';})()""")
    ok_sp_play = wait_for("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return b && /pause/i.test(b.getAttribute('aria-label')||'');})()", 8, 0.2)
    check(bool(ok_sp_play), 'Spotify : lecture native démarrée pour le test')
    wait_for("SP_Portable.getDiscordKeep().playing === true", 4, 0.2)
    time.sleep(5.4)
    js("document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    time.sleep(0.3)
    paused_seen = js("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return /lecture/i.test(b.getAttribute('aria-label')||'');})()")
    ok_res = wait_for("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return b && /pause/i.test(b.getAttribute('aria-label')||'');})()", 5, 0.2)
    time.sleep(0.6)
    dk = js_json("SP_Portable.getDiscordKeep()")
    check(paused_seen and bool(ok_res) and dk['rescues'] == resc0 + 1, 'anti-pause Discord : pause externe pendant le vocal -> lecture relancée', (paused_seen, dk))
    exp_cnt1 = '%d reprise%s' % (resc0 + 1, 's' if resc0 + 1 > 1 else '')
    check(js("document.querySelector('[data-sp-discord-count]').textContent") == exp_cnt1, 'compteur de reprises mis à jour dans Outils', (js("document.querySelector('[data-sp-discord-count]').textContent"), exp_cnt1))
    # Pause volontaire (geste souris) : pas de relance
    time.sleep(5.4)
    js("window.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    time.sleep(2.6)
    dk2 = js_json("SP_Portable.getDiscordKeep()")
    paused_ok = js("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return /lecture/i.test(b.getAttribute('aria-label')||'');})()")
    check(paused_ok and dk2['rescues'] == resc0 + 1, 'anti-pause Discord : une pause volontaire (clic) reste respectée', (paused_ok, dk2))
    # Option désactivée : pas de relance non plus
    js("SP_Portable.setDiscordKeep(false); window.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    ok_sp_play2 = wait_for("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return b && /pause/i.test(b.getAttribute('aria-label')||'');})()", 6, 0.2)
    wait_for("SP_Portable.getDiscordKeep().playing === true", 4, 0.2)
    time.sleep(5.4)
    js("document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    time.sleep(2.6)
    dk3 = js_json("SP_Portable.getDiscordKeep()")
    paused_ok3 = js("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return /lecture/i.test(b.getAttribute('aria-label')||'');})()")
    check(bool(ok_sp_play2) and paused_ok3 and dk3['rescues'] == resc0 + 1, 'anti-pause Discord : désactivé -> aucune reprise', (paused_ok3, dk3))
    # Fin de morceau : pas de relance (position proche de la fin)
    js("SP_Portable.setDiscordKeep(true); window.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    ok_sp_play3 = wait_for("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return b && /pause/i.test(b.getAttribute('aria-label')||'');})()", 6, 0.2)
    wait_for("SP_Portable.getDiscordKeep().playing === true", 4, 0.2)
    time.sleep(5.4)
    js("SP_Portable.setDiscordNearEndForTest(true); 'ok'")
    js("document.querySelector('[data-testid=\"control-button-playpause\"]').click(); 'ok'")
    time.sleep(2.6)
    dk4 = js_json("SP_Portable.getDiscordKeep()")
    paused_ok4 = js("(()=>{const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return /lecture/i.test(b.getAttribute('aria-label')||'');})()")
    check(paused_ok4 and dk4['rescues'] == resc0 + 1, 'anti-pause Discord : fin de morceau (position à la fin) -> pas de relance', (paused_ok4, dk4))
    js("SP_Portable.setDiscordNearEndForTest(null); SP_Portable.setDiscordKeep(true); SP_Portable.setDiscordVoiceForTest(null); 'ok'")

    print('\n[11c] Paroles : panneau, fichier local, tags, LRCLIB, synchro, option en ligne')
    js("SP_Portable.setLyricsOnline(true); SP_Portable.closeLyrics(); SP_Portable.close(); 'ok'")
    time.sleep(0.3)
    js("SP_Portable.open(); SP_Portable.setTab('tools', false); 'ok'")
    time.sleep(0.45)
    check(js("!!document.querySelector('#sp-tab-tools [data-sp-lyrics-online]') && document.querySelector('#sp-tab-tools').innerText.indexOf('Rechercher les paroles en ligne (LRCLIB + secours auto)') >= 0 && !!document.querySelector('[data-sp-action=\"lyrics\"]')"), 'Outils : bloc Paroles (bouton Afficher les paroles + case en ligne + secours auto)')
    check(js("document.querySelector('[data-sp-lyrics-online]').checked") is True, 'Paroles : recherche en ligne activée par défaut')
    r = import_files([('04 - Paroles ID3.mp3', os.path.join(LYR_DIR, '04 - Paroles ID3.mp3'))])
    ok_imp = wait_for("SP_Portable.media.tracks.length === 6 && !SP_Portable.media.importing", 30, 0.3)
    check(bool(ok_imp), 'paroles : MP3 à paroles taguées (USLT) importé (6 titres)', js("SP_Portable.media.tracks.length"))
    lib = js_json("SP_Portable.media.tracks") or []
    tag_tr = [t for t in lib if t.get('title') == 'Titre Paroles ID3']
    T_TAG = tag_tr[0]['id'] if tag_tr else ''
    check(T_TAG != '' and tag_tr[0].get('artist') == 'Artiste Paroles', 'MP3 à paroles : titre + artiste relus dans les tags', (T_TAG, (tag_tr[0] if tag_tr else {}).get('artist')))
    js("SP_Portable.close(); 'ok'")
    # Serveur : /lyrics
    code, body = api_status('GET', '/lyrics?track=' + T_TAG, None, token=False)
    check(code == 403, '/lyrics sans jeton refusé (403)', code)
    j = api('GET', '/lyrics?track=' + T_TAG)
    check(j.get('found') is True and j.get('source') == 'tags' and 'Première ligne des paroles taguées' in j.get('plainLyrics', '') and 'Deuxième ligne avec accents' in j.get('plainLyrics', ''), '/lyrics : paroles lues dans les tags USLT du MP3 (accents conservés)', (j.get('source'), j.get('plainLyrics', '')[:50]))
    j = api('GET', '/lyrics?title=' + urllib.request.quote('ZZZ Chanson Inexistante 42') + '&artist=' + urllib.request.quote('Personne') + '&online=0')
    check(j.get('found') is False and j.get('reason') == 'offline_disabled', '/lyrics online=0 : raison offline_disabled', j.get('reason'))
    j = api('GET', '/lyrics?title=' + urllib.request.quote('Get Lucky') + '&artist=' + urllib.request.quote('Daft Punk') + '&duration=367&online=1')
    check(j.get('found') is True and j.get('source') == 'lrclib' and '[00:' in j.get('syncedLyrics', ''), '/lyrics : LRCLIB renvoie les paroles synchronisées de « Get Lucky »', (j.get('source'), j.get('cached'), j.get('syncedLyrics', '')[:20]))
    j = api('GET', '/lyrics?title=99&artist=TizzyT&duration=282&online=1', timeout=40)
    check(j.get('found') is True and j.get('source') in ('lrclib', 'qqmusic', 'netease', 'lyricsovh', 'songsear') and (len(j.get('syncedLyrics', '')) > 50 or len(j.get('plainLyrics', '')) > 50), '/lyrics : secours automatique trouve « 99 » (TizzyT) quand LRCLIB ne l\'a pas', (j.get('source'), j.get('cached'), len(j.get('syncedLyrics', '')), len(j.get('plainLyrics', ''))))
    j = api('GET', '/lyrics?title=99&artist=TizzyT&duration=282&online=1', timeout=40)
    check(j.get('found') is True and j.get('cached') is True and j.get('source') in ('lrclib', 'qqmusic', 'netease', 'lyricsovh', 'songsear'), '/lyrics : secours mis en cache avec sa source', (j.get('source'), j.get('cached')))
    j = api('GET', '/lyrics?title=' + urllib.request.quote('ZZZ Chanson Inexistante 42') + '&artist=' + urllib.request.quote('Personne') + '&online=1', timeout=40)
    check(j.get('found') is False and j.get('reason') == 'notfound' and j.get('source') == 'auto', '/lyrics : introuvable après LRCLIB + secours (reason notfound)', (j.get('reason'), j.get('source')))
    code, body = api_status('POST', '/lyrics/' + T_MP3, {'text': '   '})
    check(code == 400, 'POST /lyrics/{id} : texte vide refusé (400)', code)
    code, body = api_status('POST', '/lyrics/zzzz9999', {'text': 'x'})
    check(code == 404, 'POST /lyrics/{id} : morceau inconnu refusé (404)', code)
    # Lecteur local : bouton Paroles de la barre « Ma musique »
    js("SP_Portable.player.repeat = 'one'; SP_Portable.playTrack(%s); 'ok'" % q(T_MP3))
    ok_pl = wait_for("(()=>{const a=SP_Portable.getAudio(); return a && !a.paused && SP_Portable.player.id === %s && !document.getElementById('sp-mp').hidden;})()" % q(T_MP3), 8, 0.2)
    check(bool(ok_pl), 'paroles : lecture locale du MP3 + barre Ma musique visible')
    check(js("!!document.querySelector('#sp-mp [data-sp-mp=\"lyrics\"]') && document.querySelector('#sp-mp [data-sp-mp=\"lyrics\"]').getAttribute('aria-pressed')") == 'false', 'barre Ma musique : bouton Paroles présent (non enfoncé)')
    click('#sp-mp [data-sp-mp="lyrics"]', 0.5)
    g = lyr()
    check(g['open'] is True and js("document.getElementById('sp-lyrics').hidden") is False and js("document.documentElement.classList.contains('sp-lyrics-open')"), 'bouton Paroles (barre) : panneau latéral ouvert', g['open'])
    check(js("document.getElementById('sp-lyrics-fab').getAttribute('aria-pressed')") == 'true' and js("document.querySelector('#sp-mp [data-sp-mp=\"lyrics\"]').getAttribute('aria-pressed')") == 'true', 'paroles : boutons flottant et barre enfoncés')
    check(g['track'] and g['track'].get('kind') == 'local' and g['track'].get('id') == T_MP3, 'panneau Paroles : morceau local en cours', g['track'])
    ok_st = wait_for("SP_Portable.getLyrics().status !== 'loading'", 25, 0.25)
    g = lyr()
    check(bool(ok_st) and g['status'] == 'empty' and g['reason'] in ('notfound', 'offline'), 'sans paroles : état « introuvables » (LRCLIB)', (g['status'], g['reason']))
    st_txt = js("document.querySelector('[data-sp-lyr-state]').textContent")
    check('introuvables' in st_txt and 'lrc' in st_txt and js("document.querySelector('[data-sp-lyr-import]').disabled") is False, 'message : introuvables + import .lrc/.txt proposé (morceau local)', st_txt[:80])
    check(js("document.querySelector('[data-sp-lyr-body]').offsetHeight") > 150, 'panneau Paroles : corps visible (hauteur)', js("document.querySelector('[data-sp-lyr-body]').offsetHeight"))
    # Import d'un fichier .lrc par le champ du panneau
    LRC_TXT = "[ar:Artiste Tag]\n[ti:Titre Tag MP3]\n[00:00.00]Première ligne chantée\n[00:01.00]Deuxième ligne chantée\n[00:02.00]Troisième ligne chantée\n"
    js("""(()=>{const f=new File([%s],'Titre Tag MP3.lrc',{type:'text/plain'}); const dt=new DataTransfer(); dt.items.add(f); const inp=document.querySelector('#sp-lyrics input[data-sp-lyr-file]'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return true;})()""" % q(LRC_TXT))
    ok_lf = wait_for("SP_Portable.getLyrics().status === 'ready' && SP_Portable.getLyrics().source === 'fichier'", 12, 0.25)
    g = lyr()
    check(bool(ok_lf) and g['synced'] is True and g['n'] == 3, 'import .lrc : 3 lignes synchronisées affichées (source fichier)', (g['status'], g['source'], g['synced'], g['n']))
    check('fichier local' in js("document.querySelector('[data-sp-lyr-src]').textContent") and 'enregistr' in js("document.querySelector('[data-sp-lyr-note]').textContent"), 'panneau : source « fichier local » + note d\'enregistrement', (js("document.querySelector('[data-sp-lyr-src]').textContent"), js("document.querySelector('[data-sp-lyr-note]').textContent")))
    LYR_FILE = os.path.join(LM_DIR, 'lyrics', T_MP3 + '.lrc')
    check(os.path.isfile(LYR_FILE) and 'Première ligne chantée' in open(LYR_FILE, encoding='utf-8').read(), 'fichier Data\\LocalMusic\\lyrics\\<id>.lrc écrit sur le disque')
    j = api('GET', '/lyrics?track=' + T_MP3)
    check(j.get('found') is True and j.get('source') == 'fichier' and '[00:01.00]' in j.get('plainLyrics', ''), '/lyrics : fichier local prioritaire (LRC brut)', j.get('source'))
    check(js("document.querySelectorAll('#sp-lyrics .sp-lyr-line').length") == 3 and js("document.querySelectorAll('#sp-lyrics .sp-lyr-line.sp-lyr-click').length") == 3 and 'clique une ligne' in js("document.querySelector('[data-sp-lyr-foot]').textContent"), 'panneau : 3 lignes cliquables + pied « clique une ligne pour y aller »')
    # Synchro : ligne active + seek au clic
    js("(()=>{const a=SP_Portable.getAudio(); a.pause(); a.currentTime=1.15; return 'ok';})()")
    time.sleep(0.85)
    g = lyr()
    on_txt = js("(document.querySelector('#sp-lyrics .sp-lyr-line.sp-on')||{}).textContent || ''")
    check(g['active'] == 1 and on_txt == 'Deuxième ligne chantée', 'synchro locale : à 1,15 s, la 2e ligne est active', (g['active'], on_txt, js("SP_Portable.getAudio().currentTime")))
    js("document.querySelector('#sp-lyrics .sp-lyr-line[data-sp-lyr-i=\"2\"]').click(); 'ok'")
    time.sleep(0.9)
    g = lyr(); apos = js("SP_Portable.getAudio().currentTime")
    check(apos >= 1.9 and g['active'] == 2, 'clic sur une ligne synchronisée : seek local vers 2 s + ligne 3 active', (apos, g['active']))
    js("(()=>{const a=SP_Portable.getAudio(); a.currentTime=0.05; a.play(); return 'ok';})()")
    seen = set()
    t0 = time.time()
    while time.time() - t0 < 2.9:
        seen.add(js("SP_Portable.getLyrics().active"))
        time.sleep(0.1)
    check(0 in seen and 1 in seen and 2 in seen, 'synchro locale : la ligne active suit la lecture (0 -> 1 -> 2)', sorted(x for x in seen if x is not None))
    # Morceau avec paroles dans les tags (USLT)
    js("SP_Portable.playTrack(%s); 'ok'" % q(T_TAG))
    ok_tag = wait_for("SP_Portable.getLyrics().key === 'L:%s' && SP_Portable.getLyrics().status === 'ready'" % T_TAG, 12, 0.25)
    g = lyr()
    check(bool(ok_tag) and g['source'] == 'tags' and g['synced'] is False and g['n'] == 2, 'tags USLT : 2 lignes non synchronisées affichées', (g['status'], g['source'], g['synced'], g['n']))
    txts = js("Array.from(document.querySelectorAll('#sp-lyrics .sp-lyr-line')).map(e=>e.textContent).join(' | ')")
    check('Première ligne des paroles taguées' in txts and 'Deuxième ligne avec accents éàù.' in txts and js("document.querySelectorAll('#sp-lyrics .sp-lyr-line.sp-on').length") == 0 and js("document.querySelectorAll('#sp-lyrics .sp-lyr-line.sp-lyr-click').length") == 0, 'tags : texte (accents) affiché, aucune ligne active/cliquable', txts)
    check('tags du fichier' in js("document.querySelector('[data-sp-lyr-src]').textContent") and js("document.querySelector('[data-sp-lyr-foot]').textContent") == 'Paroles non synchronisées.', 'panneau : source « tags du fichier » + mention non synchronisées')
    # Option « Rechercher les paroles en ligne » (case dans Outils)
    js("SP_Portable.open(); SP_Portable.setTab('tools', false); 'ok'")
    time.sleep(0.4)
    click('[data-sp-lyrics-online]', 0.35)
    check(js("SP_Portable.getLyrics().online") is False and js("localStorage.getItem('sp_portable_lyrics_online_v1')") == '0' and js("document.querySelector('[data-sp-lyrics-online]').checked") is False, 'case en ligne décochée : recherche désactivée + mémorisée')
    js("SP_Portable.close(); SP_Portable.playTrack(%s); 'ok'" % q(T_FLAC))
    ok_fl = wait_for("SP_Portable.getLyrics().key === 'L:%s' && SP_Portable.getLyrics().status !== 'loading'" % T_FLAC, 20, 0.25)
    click('[data-sp-lyr-refresh]', 0.3)
    ok_off = wait_for("SP_Portable.getLyrics().status !== 'loading' && SP_Portable.getLyrics().reason === 'offline_disabled'", 12, 0.25)
    g = lyr()
    st_txt = js("document.querySelector('[data-sp-lyr-state]').textContent")
    check(bool(ok_off) and g['status'] == 'empty', 'option en ligne désactivée : aucun appel réseau, état offline_disabled', (g['status'], g['reason']))
    check('désactivée' in st_txt and 'Outils' in st_txt and '.lrc' in st_txt and js("document.querySelector('[data-sp-lyr-import]').disabled") is False, 'message : recherche en ligne désactivée (Outils → Paroles) + import toujours possible', st_txt[:100])
    js("SP_Portable.open(); SP_Portable.setTab('tools', false); 'ok'")
    time.sleep(0.4)
    click('[data-sp-lyrics-online]', 0.35)
    check(js("SP_Portable.getLyrics().online") is True and js("localStorage.getItem('sp_portable_lyrics_online_v1')") == '1' and js("document.querySelector('[data-sp-lyrics-online]').checked") is True, 'case en ligne recochée : recherche réactivée')
    ok_re = wait_for("SP_Portable.getLyrics().status !== 'loading' && SP_Portable.getLyrics().online === true", 25, 0.3)
    check(bool(ok_re) and lyr()['status'] in ('ready', 'empty'), 'réactivation : morceau local rechargé', (lyr()['status'], lyr()['reason']))
    js("SP_Portable.close(); 'ok'")
    # Morceau Spotify en cours : LRCLIB + synchro
    js("SP_Portable.stopLocal(); 'ok'")
    ok_sp = wait_for("SP_Portable.getLyrics().track && SP_Portable.getLyrics().track.kind === 'spotify'", 4, 0.2)
    check(bool(ok_sp), 'panneau : bascule sur le morceau Spotify en cours quand le lecteur local s\'arrête')
    js("""(()=>{const i=document.querySelector('#global-nav-bar input[data-testid="search-input"], input[data-testid="search-input"]'); if(!i) return 'none'; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; i.focus(); s.call(i,''); i.dispatchEvent(new Event('input',{bubbles:true})); s.call(i,'Get Lucky Daft Punk'); i.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()""")
    ok_res = wait_for("!!document.querySelector('#main-view button[data-testid=\"play-button\"]') && (document.querySelector('#main-view')||document.body).innerText.indexOf('Get Lucky') >= 0", 12, 0.3)
    check(bool(ok_res), 'Spotify : résultats « Get Lucky Daft Punk » affichés')
    js("window.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); (()=>{const b=document.querySelector('#main-view button[data-testid=\"play-button\"]'); if(b) b.click(); return 'ok';})()")
    ok_gl = wait_for("(function(){const e=document.querySelector('[data-testid=\"context-item-link\"]'); const b=document.querySelector('[data-testid=\"control-button-playpause\"]'); return e && /get lucky/i.test(e.textContent||'') && b && /pause/i.test(b.getAttribute('aria-label')||'');})()", 12, 0.25)
    check(bool(ok_gl), 'Spotify : « Get Lucky » (Daft Punk) en lecture', js("(document.querySelector('[data-testid=\"context-item-link\"]')||{}).textContent"))
    ok_sy = wait_for("SP_Portable.getLyrics().status !== 'loading' && SP_Portable.getLyrics().track && SP_Portable.getLyrics().track.kind === 'spotify' && /get lucky/i.test(SP_Portable.getLyrics().track.title)", 30, 0.3)
    g = lyr()
    check(bool(ok_sy) and g['status'] == 'ready' and g['synced'] is True and g['n'] > 10, 'Spotify : paroles synchronisées LRCLIB chargées', (g['status'], g['source'], g['synced'], g['n']))
    check('LRCLIB' in js("document.querySelector('[data-sp-lyr-src]').textContent") and js("document.querySelectorAll('#sp-lyrics .sp-lyr-line.sp-lyr-click').length") == 0, 'Spotify : source LRCLIB, lignes non cliquables (pas de seek)', js("document.querySelector('[data-sp-lyr-src]').textContent"))
    check(js("document.querySelector('[data-sp-lyr-title]').textContent") == js("(document.querySelector('[data-testid=\"context-item-link\"]')||{}).textContent.trim()") and 'Spotify' in js("document.querySelector('[data-sp-lyr-artist]').textContent") and js("!!document.querySelector('[data-testid=\"lyrics-button\"]')"), 'panneau : titre/artiste du morceau Spotify + bouton Paroles natif de Spotify conservé')
    p0 = js("(document.querySelector('[data-testid=\"playback-position\"]')||{}).textContent || ''")
    ok_act = wait_for("SP_Portable.getLyrics().active >= 0", 50, 0.4)
    p1 = js("(document.querySelector('[data-testid=\"playback-position\"]')||{}).textContent || ''")
    g = lyr()
    on_txt = js("(document.querySelector('#sp-lyrics .sp-lyr-line.sp-on')||{}).textContent || ''")
    exp_act = js("(function(g){const p=document.querySelector('[data-testid=\"playback-position\"]'); return SP_PortableCore.lyricsLineAt(g.lines, SP_PortableCore.parseClock(p?p.textContent:''));})(SP_Portable.getLyrics())")
    okay_on = g['active'] >= 0 and g['active'] < g['n'] and on_txt == g['lines'][g['active']]['text']
    check(p0 != p1, 'Spotify : la lecture avance pendant le test', (p0, p1))
    check(bool(ok_act) and okay_on, 'Spotify : ligne active surlignée (.sp-on) au fil de la lecture', (g['active'], on_txt[:40]))
    check(isinstance(exp_act, int) and g['active'] >= 0 and abs(g['active'] - exp_act) <= 1, 'Spotify : ligne active cohérente avec la position affichée par Spotify', (g['active'], exp_act))
    check('avec la lecture en cours' in js("document.querySelector('[data-sp-lyr-foot]').textContent"), 'panneau : pied « Paroles synchronisées avec la lecture en cours »', js("document.querySelector('[data-sp-lyr-foot]').textContent"))
    # Fermeture / réouverture : croix, bouton flottant, Outils
    click('[data-sp-lyr-close]', 0.4)
    check(lyr()['open'] is False and js("document.getElementById('sp-lyrics').hidden") is True and not js("document.documentElement.classList.contains('sp-lyrics-open')") and js("document.getElementById('sp-lyrics-fab').getAttribute('aria-pressed')") == 'false', 'croix : panneau fermé, classes et bouton flottant réinitialisés')
    click('#sp-lyrics-fab', 0.5)
    ok_fb = wait_for("SP_Portable.getLyrics().open === true && SP_Portable.getLyrics().status !== 'loading'", 25, 0.25)
    check(bool(ok_fb) and js("SP_Portable.getLyrics().track.kind") == 'spotify', 'bouton flottant « Paroles » : rouverte + rechargement du morceau Spotify', lyr()['status'])
    click('[data-sp-lyr-close]', 0.35)
    js("SP_Portable.open(); SP_Portable.setTab('tools', false); 'ok'")
    time.sleep(0.45)
    click('[data-sp-action="lyrics"]', 0.55)
    ok_oa = wait_for("SP_Portable.getLyrics().open === true && SP_Portable.getLyrics().status !== 'loading'", 25, 0.25)
    check(bool(ok_oa) and js("document.getElementById('sp-panel-root').classList.contains('sp-open')") is False, 'bouton « Afficher les paroles » (Outils) : referme le panneau et ouvre les paroles')
    click('[data-sp-lyr-close]', 0.35)
    # Suppression d'un morceau : son fichier de paroles locales est effacé
    js("SP_Portable.player.repeat = 'one'; SP_Portable.playTrack(%s); SP_Portable.openLyrics(); 'ok'" % q(T_MP3))
    ok_ld = wait_for("SP_Portable.getLyrics().status === 'ready' && SP_Portable.getLyrics().source === 'fichier' && SP_Portable.getLyrics().key === 'L:%s'" % T_MP3, 12, 0.25)
    check(bool(ok_ld), 'paroles locales rechargées à la réouverture du panneau')
    js("SP_Portable.closeLyrics(); SP_Portable.stopLocal(); 'ok'")
    time.sleep(0.3)
    api('DELETE', '/track/' + T_MP3)
    check(not os.path.exists(LYR_FILE), 'suppression du morceau : fichier de paroles locales effacé')
    js("SP_Portable.player.repeat = 'off'; SP_Portable.closeLyrics(); SP_Portable.stopLocal(); SP_Portable.close(); 'ok'")
    time.sleep(0.3)

except Exception as ex:
    import traceback
    traceback.print_exc()
    failed += 1
    print('EXCEPTION :', ex)
finally:
    try:
        print('\n[12] Nettoyage et restauration')
        cleanup(orig_ls, orig_ls.get('sp_portable_autobackup_v1'))
        js("SP_Portable.applyAll(); 'ok'")
        time.sleep(0.5)
        check(js("SP_Portable.media.tracks.length") == 0, 'bibliothèque vide après nettoyage')
        check(js("document.querySelector('[data-sp-job]').hidden") is True and js("SP_Portable.getJobs().length") == 0, 'file d\'attente vide')
        check(js("localStorage.getItem('sp_portable_local_playlists_v1')") is None and js("localStorage.getItem('sp_portable_autobackup_v1')") is None, 'stockage de test nettoyé (playlists, sauvegarde auto)')
        check(backups_list() == [], 'Data\\Backups vidé des fichiers de test', backups_list())
        s = st()
        check(all(s.get(k) == v for k, v in ORIG_SETTINGS.items()), 'réglages d\'origine restaurés', {k: s.get(k) for k in ('pseudo', 'accent', 'background', 'wallpaper', 'panelOpacity', 'cleanParts')})
        check(js("document.getElementById('sp-panel-root').classList.contains('sp-open')") is False, 'panneau refermé')
        check(js("SP_Portable.state.cleanHome") is True and all(st().get('cleanParts', {}).values()), 'accueil épuré réactivé (7 catégories actives)')
    except Exception as ex2:
        import traceback
        traceback.print_exc()
        failed += 1

print('\nRésultat : %d réussi(s), %d échec(s).' % (passed, failed))
sys.exit(1 if failed else 0)
