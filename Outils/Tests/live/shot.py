import sys, json, base64, time
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cdp import get_ws
import websocket

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shot_portable.png')
port = int(sys.argv[2]) if len(sys.argv) > 2 else int(os.environ.get('SP_CDP_PORT', '9223'))
ws = websocket.create_connection(get_ws(port), timeout=30, suppress_origin=True)
ws.send(json.dumps({'id': 1, 'method': 'Page.captureScreenshot', 'params': {'format': 'png', 'captureBeyondViewport': False}}))
while True:
    res = json.loads(ws.recv())
    if res.get('id') == 1:
        if 'result' in res and 'data' in res['result']:
            with open(out, 'wb') as f:
                f.write(base64.b64decode(res['result']['data']))
            print('saved', out)
        else:
            print('ERR', res)
        break
ws.close()
