# -*- coding: utf-8 -*-
import sys, json, time, base64, io, urllib.request, websocket
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
import os
PORT = int(os.environ.get('SP_CDP_PORT', '9223'))

def pages():
    return json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=5))

def sp_page():
    for p in pages():
        if 'xpui.app.spotify.com' in p.get('url', ''):
            return p
    raise RuntimeError('Spotify page introuvable')

def js(expr, awaitp=False, timeout=30):
    p = sp_page()
    ws = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=timeout, suppress_origin=True)
    try:
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': expr, 'returnByValue': True, 'awaitPromise': awaitp}}))
        while True:
            r = json.loads(ws.recv())
            if r.get('id') == 1:
                if 'exceptionDetails' in r.get('result', {}):
                    raise RuntimeError(r['result']['exceptionDetails'])
                return r['result']['result'].get('value')
    finally:
        ws.close()

def cdp(method, params=None, timeout=30):
    p = sp_page()
    ws = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=timeout, suppress_origin=True)
    try:
        ws.send(json.dumps({'id': 1, 'method': method, 'params': params or {}}))
        while True:
            r = json.loads(ws.recv())
            if r.get('id') == 1:
                return r.get('result', {})
    finally:
        ws.close()

def shot(path, full=False):
    res = cdp('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': full})
    open(path, 'wb').write(base64.b64decode(res['data']))
    return path

def click(sel, wait=0.45):
    ok = js("(function(){const e=document.querySelector(%s); if(!e) return false; e.click(); return true;})()" % json.dumps(sel))
    time.sleep(wait)
    return ok

def wait_for(expr, timeout=8, step=0.2):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = js(expr)
        if v:
            return v
        time.sleep(step)
    return None

def crop(src, dst, box=None, scale=1):
    from PIL import Image
    im = Image.open(src)
    w, h = im.size
    if box:
        l, t, r, b = box
        if l < 1: l = int(l * w)
        if r <= 1: r = int(r * w)
        if t < 1: t = int(t * h)
        if b <= 1: b = int(b * h)
        im = im.crop((int(l), int(t), int(r), int(b)))
    if scale != 1:
        im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    im.save(dst)
    return im.size
