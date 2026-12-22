import json, os, sys, urllib.request, websocket

def get_ws(port=None):
    if port is None:
        port = int(os.environ.get('SP_CDP_PORT', '9223'))
    data = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
    pages = [p for p in data if p.get("type") == "page"]
    return pages[0]["webSocketDebuggerUrl"]

def eval_js(expr, port=None, await_promise=False):
    ws = websocket.create_connection(get_ws(port), timeout=30, suppress_origin=True)
    try:
        msg = {"id": 1, "method": "Runtime.evaluate", "params": {"expression": expr, "returnByValue": True, "awaitPromise": await_promise}}
        ws.send(json.dumps(msg))
        while True:
            res = json.loads(ws.recv())
            if res.get("id") == 1:
                if "exceptionDetails" in res:
                    raise RuntimeError(res["exceptionDetails"])
                return res["result"]["result"].get("value")
    finally:
        ws.close()

if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    expr = sys.stdin.read() if len(sys.argv) < 2 else sys.argv[1]
    val = eval_js(expr)
    if isinstance(val, (dict, list)):
        print(json.dumps(val, ensure_ascii=False, indent=2))
    else:
        print(val)
