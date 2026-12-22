# -*- coding: utf-8 -*-
"""Réinjecte Personnalisation\\ (portable.css, portable.js, Fonds\\) dans App\\Apps\\xpui.spa.

- Idempotent : peut être relancé autant de fois que nécessaire.
- Conserve le fichier portable/config.js déjà présent (réglages du lanceur).
- Désactive le script SpotX checkVersion.js (qui contactait un serveur tiers).
- Si xpui.spa est utilisé par Spotify, affiche un message clair : ferme Spotify puis relance.

Usage : python Outils\\AppliquerPersonnalisation.py   (ou double-clic sur AppliquerPersonnalisation.cmd)
"""
import os
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPA = os.path.join(ROOT, 'App', 'Apps', 'xpui.spa')
REF_SPA = os.path.join(ROOT, 'App', 'Apps', 'xpui.portable.spa')
PERSO = os.path.join(ROOT, 'Personnalisation')
BACKUP_DIR = os.path.join(ROOT, 'Outils', 'Backups')

HEAD_TAGS = ('<link href="/portable/portable.css" rel="stylesheet">'
             '<script src="/portable/config.js"></script>'
             '<script src="/portable/portable.js"></script>')
DEFAULT_CONFIG = ('window.SPOTIFY_PORTABLE_CONFIG = {"pseudo":"Moi","accent":"#1ed760","background":"soir",'
                  '"compact":false,"reduceMotion":true,"hideCanvas":true,"cleanHome":true,"memoryMode":true,'
                  '"wallpaper":"montagne","panelOpacity":50,"launcherRev":0,"mediaPort":0,"mediaToken":""};')
OLD_TAGS = (
    '<link href="/portable/portable.css" rel="stylesheet">',
    '<script src="/portable/config.js"></script>',
    '<script src="/portable/portable.js"></script>',
    '<link rel="stylesheet" href="/portable/portable.css">',
    '<script defer src="/portable/config.js"></script>',
    '<script defer src="/portable/portable.js"></script>',
    '<script defer="defer" src="/spotx-helper/checkVersion.js"></script>',
    '<script defer src="/spotx-helper/checkVersion.js"></script>',
)


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
    if not os.path.isfile(SPA):
        print('xpui.spa introuvable :', SPA)
        return 1
    with open(os.path.join(PERSO, 'portable.css'), 'rb') as f:
        css = f.read()
    with open(os.path.join(PERSO, 'portable.js'), 'rb') as f:
        js = f.read()

    # Sauvegarde de secours (une seule fois) avant toute modification par ce script.
    try:
        os.makedirs(BACKUP_DIR, exist_ok=True)
        bak = os.path.join(BACKUP_DIR, 'xpui.avant-portable.spa')
        if not os.path.exists(bak):
            shutil.copy2(SPA, bak)
    except Exception as exc:
        print('Avertissement sauvegarde :', exc)

    tmp = SPA + '.new'
    try:
        with zipfile.ZipFile(SPA, 'r') as zin:
            infos = zin.infolist()
            names = [i.filename for i in infos]
            data = {i.filename: zin.read(i.filename) for i in infos}
            order_base = [n for n in names if not n.startswith('portable/')]

            html = data['index.html'].decode('utf-8')
            for tag in OLD_TAGS:
                html = html.replace(tag, '')
            if '</head>' not in html:
                raise SystemExit('index.html : balise </head> introuvable')
            html = html.replace('</head>', HEAD_TAGS + '</head>', 1)
            data['index.html'] = html.encode('utf-8')

            if 'portable/config.js' not in data or not data['portable/config.js'].strip():
                data['portable/config.js'] = DEFAULT_CONFIG.encode('utf-8')
            data['portable/portable.css'] = css
            data['portable/portable.js'] = js

            fonds_dir = os.path.join(PERSO, 'Fonds')
            fonds = {}
            if os.path.isdir(fonds_dir):
                for fn in sorted(os.listdir(fonds_dir)):
                    if fn.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')) and not fn.startswith('_'):
                        wid = os.path.splitext(fn)[0].lower()
                        with open(os.path.join(fonds_dir, fn), 'rb') as f:
                            fonds[wid] = f.read()
            for wid, blob in fonds.items():
                data['portable/fonds/' + wid + '.jpg'] = blob

            order = list(order_base)
            order += ['portable/config.js', 'portable/portable.css', 'portable/portable.js']
            for wid in fonds:
                order.append('portable/fonds/' + wid + '.jpg')

            with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
                for n in order:
                    zi = zipfile.ZipInfo(n, date_time=(2026, 8, 30, 1, 50, 30))
                    zi.compress_type = zipfile.ZIP_DEFLATED
                    zi.external_attr = 0o600 << 16
                    zout.writestr(zi, data[n])
        os.replace(tmp, SPA)
        # Référence d'auto-réparation : copie conforme de xpui.spa patché (utilisée si Spotify remplace xpui.spa).
        ref_tmp = REF_SPA + '.new'
        shutil.copyfile(SPA, ref_tmp)
        os.replace(ref_tmp, REF_SPA)
    except PermissionError:
        try:
            os.remove(tmp)
        except OSError:
            pass
        print('xpui.spa est utilisé par Spotify. Ferme Spotify Portable puis relance ce script.')
        return 2
    except Exception as exc:
        try:
            os.remove(tmp)
        except OSError:
            pass
        print('Échec de l\'application :', exc)
        return 1

    with zipfile.ZipFile(SPA, 'r') as z:
        zi = z.getinfo('portable/portable.js')
        zc = z.getinfo('portable/portable.css')
    print('Personnalisation appliquée à xpui.spa :')
    print('  portable.js  :', zi.file_size, 'octets')
    print('  portable.css :', zc.file_size, 'octets')
    print('  fonds        :', len(fonds), 'fichier(s)')
    print('  checkVersion.js (SpotX) : désactivé' if 'checkVersion.js' not in html else '  checkVersion.js : toujours présent !')
    return 0


if __name__ == '__main__':
    sys.exit(main())
