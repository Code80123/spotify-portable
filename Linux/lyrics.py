# -*- coding: utf-8 -*-
"""Recherche de paroles pour Spotify Portable Studio (Linux / macOS bêta).

Portage Python de Outils/Source/MediaServer.cs (v1.5.1) et de LyricsClient.java :
LRCLIB d'abord, puis QQ Music, NetEase, Lyrics.ovh et Songsear en parallèle.
Cache local JSON (30 jours si trouvé, 24 h sinon, 500 entrées max).
"""
import hashlib
import html
import json
import os
import re
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/124.0 Safari/537.36")
MAX_LYRICS_CHARS = 200 * 1024
MAX_PROVIDER_CHARS = 512 * 1024

QQ_MID = re.compile(r"^[A-Za-z0-9]{6,24}$")
LRC_META = re.compile(r"^\s*\[[a-zA-Z#]+:[^\]]*\]\s*$")
LRC_STAMP = re.compile(r"^(?:\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+\s*")
LRC_HAS_STAMP = re.compile(r"\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]")
HTML_BR = re.compile(r"<br\s*/?>", re.I)
HTML_P = re.compile(r"</p\s*>", re.I)
HTML_TAG = re.compile(r"<[^>]+>")
TITLE_DASH = re.compile(r"\s+[-–—]\s+.*$")
WS = re.compile(r"\s+")
TITLE_PARENS = re.compile(r"\s*[\(\[\{][^\)\]\}]*[\)\]\}]")
ARTIST_SPLIT = re.compile(r"\s*(?:,|;|/|&|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*", re.I)
ENTITY = re.compile(r"&(#x?[0-9a-fA-F]+|[a-zA-Z]+);")


# --------------------------------------------------------------------------- #
# Normalisation / correspondance (mêmes règles que les versions Windows/Android)
# --------------------------------------------------------------------------- #

def _is_latin(ch):
    cp = ord(ch)
    return (cp < 0x80 or 0xC0 <= cp <= 0x24F or 0x1E00 <= cp <= 0x1EFF
            or 0x2C60 <= cp <= 0x2C7F or 0xA720 <= cp <= 0xA7FF or 0xAB30 <= cp <= 0xAB6F)


def normalize_loose(s):
    if not s:
        return ""
    out, sp = [], False
    for ch in s:
        if _is_latin(ch):
            for c in unicodedata.normalize("NFD", ch):
                if unicodedata.category(c) == "Mn":
                    continue
                if c.isalnum() or unicodedata.category(c).startswith("L") or unicodedata.category(c).startswith("N"):
                    out.append(c.lower()); sp = False
                elif not sp and out:
                    out.append(" "); sp = True
        elif ch.isalnum():
            out.append(ch.lower()); sp = False
        elif not sp and out:
            out.append(" "); sp = True
    return "".join(out).strip()


def clean_text(v, max_len):
    if not v:
        return ""
    s = "".join(" " if (ord(c) < 32 or ord(c) == 127) else c for c in str(v))
    s = WS.sub(" ", s).strip()
    return s[:max_len].strip() if len(s) > max_len else s


def clean_lyrics(s):
    if not s:
        return ""
    s = s.replace("\r\n", "\n").replace("\r", "\n").replace("\0", "").strip()
    return s[:MAX_LYRICS_CHARS]


def strip_title_extras(title):
    if not title:
        return ""
    s = WS.sub(" ", TITLE_PARENS.sub(" ", title)).strip()
    return s if s else title


def first_artist(artist):
    if not artist:
        return ""
    for p in ARTIST_SPLIT.split(artist):
        t = p.strip()
        if t:
            return t
    return artist.strip()


def title_core(title):
    return normalize_loose(TITLE_DASH.sub(" ", strip_title_extras(title or "")))


def title_match_score(query, cand):
    qt, ct = title_core(query), title_core(cand)
    if not qt or not ct:
        return 0
    if qt == ct:
        return 4
    if len(qt) >= 3 and len(ct) >= 3 and (qt in ct or ct in qt):
        return 2
    qa, ca = qt.split(" "), ct.split(" ")
    if len(qa) >= 2 and len(ca) >= 2:
        if all(x in ca for x in qa) or all(x in qa for x in ca):
            return 2
    return 0


def _tokens_contained(small, big):
    return bool(small) and bool(big) and all(s in big for s in small)


def artist_match(query_artist, cand_artist):
    qa = normalize_loose(first_artist(query_artist))
    if not qa:
        return True
    ca = normalize_loose(cand_artist)
    if not ca:
        return False
    if qa == ca:
        return True
    qt, ct = qa.split(" "), ca.split(" ")
    return _tokens_contained(qt, ct) or _tokens_contained(ct, qt)


def score_candidate(title, artist, duration, c_title, c_artist, c_dur, index):
    ts = title_match_score(title, c_title)
    if ts == 0:
        return -1
    if not artist_match(artist, c_artist):
        return -1
    sc = ts + 3.0
    if duration > 0 and c_dur > 0:
        diff = abs(c_dur - duration)
        if diff <= 2.5:
            sc += 3
        elif diff <= 6:
            sc += 1.5
        elif diff <= 15:
            sc -= 0.5
        else:
            sc -= 3
    return sc - index * 0.02


def plain_from_lrc(lrc):
    if not lrc:
        return ""
    out, blanks = [], 0
    for line in lrc.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if LRC_META.match(line):
            continue
        line = LRC_STAMP.sub("", line, count=1).rstrip()
        if not line.strip():
            blanks += 1
            if out and blanks <= 1:
                out.append("")
            continue
        blanks = 0
        out.append(line)
    return clean_lyrics("\n".join(out))


def _hash_key(title, artist, duration):
    dur = int(round(duration)) if duration > 0 else 0
    raw = "%s|%s|%d" % (normalize_loose(title), normalize_loose(artist), dur)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:12]


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #

def http_get(url, timeout=5, referer=None, accept="application/json"):
    headers = {"User-Agent": UA, "Accept": accept}
    if referer:
        headers["Referer"] = referer
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(MAX_PROVIDER_CHARS).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        try:
            body = e.read(MAX_PROVIDER_CHARS).decode("utf-8", "replace")
        except Exception:
            body = ""
        return e.code, body
    except Exception:
        return 0, None


def _enc(s):
    return urllib.parse.quote(s, safe="")


def _loads(text):
    try:
        return json.loads(text)
    except Exception:
        return None


def decode_html(s):
    if not s:
        return ""

    def repl(m):
        e = m.group(1)
        if e.startswith("#"):
            try:
                cp = int(e[2:], 16) if e[1:2] in ("x", "X") else int(e[1:])
                return chr(cp)
            except Exception:
                return m.group(0)
        return {"amp": "&", "lt": "<", "gt": ">", "quot": '"', "apos": "'", "nbsp": " "}.get(e, m.group(0))

    return ENTITY.sub(repl, s)


# --------------------------------------------------------------------------- #
# Fournisseurs
# --------------------------------------------------------------------------- #

class _Result(object):
    def __init__(self, source, synced, plain, title="", artist="", album="", duration=0.0, instrumental=False):
        self.source, self.synced, self.plain = source, clean_lyrics(synced), clean_lyrics(plain)
        self.title, self.artist, self.album = clean_text(title, 160), clean_text(artist, 160), clean_text(album, 160)
        self.duration, self.instrumental = duration, instrumental


def _pick(source, synced, plain, title, artist, album, duration, instrumental):
    synced, plain = clean_lyrics(synced), clean_lyrics(plain)
    if synced and not plain:
        plain = plain_from_lrc(synced)
    if not synced and not plain and not instrumental:
        return None
    return _Result(source, synced, plain, title, artist, album, duration, instrumental)


def _lrclib_pick(o):
    if not isinstance(o, dict):
        return None
    synced = clean_lyrics(o.get("syncedLyrics") or "")
    plain = clean_lyrics(o.get("plainLyrics") or "")
    instr = bool(o.get("instrumental"))
    if not synced and not plain and not instr:
        return None
    return _Result("lrclib", synced, plain, o.get("trackName") or "", o.get("artistName") or "",
                   o.get("albumName") or "", _num(o.get("duration")), instr)


def _num(v):
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def lrclib_fetch(title, artist, duration, net):
    titles = [title]
    st = strip_title_extras(title)
    if st and st != title:
        titles.append(st)
    artists = []
    fa = first_artist(artist)
    if artist:
        artists.append(artist)
    if fa and fa != artist:
        artists.append(fa)
    if not artists:
        artists.append("")
    int_dur = int(round(duration)) if duration > 0 else 0
    tries = 0
    for tt in titles:
        for aa in artists:
            if tries >= 4:
                break
            if not aa:
                continue
            base = "https://lrclib.net/api/get?artist_name=%s&track_name=%s" % (_enc(aa), _enc(tt))
            if int_dur > 0:
                tries += 1
                status, text = http_get(base + "&duration=%d" % int_dur, 9)
                if status == 0:
                    net[0] = True
                elif status == 200 and text:
                    p = _lrclib_pick(_loads(text))
                    if p:
                        return p
            tries += 1
            status, text = http_get(base, 9)
            if status == 0:
                net[0] = True
            elif status == 200 and text:
                p = _lrclib_pick(_loads(text))
                if p:
                    return p
    st = st or title
    sa = fa or artist
    if sa:
        url = "https://lrclib.net/api/search?track_name=%s&artist_name=%s" % (_enc(st), _enc(sa))
    else:
        url = "https://lrclib.net/api/search?q=%s" % _enc(st)
    status, text = http_get(url, 12)
    if status == 0:
        net[0] = True
        return None
    if status == 200 and text:
        arr = _loads(text)
        if isinstance(arr, list):
            best, best_sc = None, -1.0
            for i, o in enumerate(arr[:40]):
                p = _lrclib_pick(o)
                if not p:
                    continue
                ts = title_match_score(st, o.get("trackName") or "")
                if ts == 0 or not artist_match(sa, o.get("artistName") or ""):
                    continue
                sc = ts + 3.0
                if duration > 0 and p.duration > 0:
                    diff = abs(p.duration - duration)
                    if diff <= 2.5:
                        sc += 3
                    elif diff <= 6:
                        sc += 1
                    elif diff <= 15:
                        sc -= 1
                    else:
                        sc -= 3
                if p.synced:
                    sc += 1.5
                sc -= i * 0.01
                if sc > best_sc:
                    best_sc, best = sc, p
            return best
    return None


def _split_provider_lyrics(raw):
    txt = clean_lyrics(decode_html(raw or ""))
    if not txt:
        return None
    if LRC_HAS_STAMP.search(txt):
        return txt, plain_from_lrc(txt)
    return "", txt


def qq_music_fetch(title, artist, duration, net):
    queries = []
    q1 = clean_text(title + " " + first_artist(artist), 160).strip()
    if q1:
        queries.append(q1)
    q2 = clean_text(strip_title_extras(title), 160).strip()
    if q2 and q2.lower() != q1.lower():
        queries.append(q2)
    for q in queries[:2]:
        url = ("https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=" + _enc(q) +
               "&format=json&p=1&n=8")
        status, text = http_get(url, 5, "https://y.qq.com/")
        if status == 0:
            net[0] = True
            return None
        if status != 200 or not text:
            continue
        root = _loads(text) or {}
        lst = (((root.get("data") or {}).get("song") or {}).get("list")) or []
        cands = []
        for i, o in enumerate(lst[:12]):
            if not isinstance(o, dict):
                continue
            mid = str(o.get("songmid") or "").strip()
            if not QQ_MID.match(mid):
                continue
            st = decode_html(o.get("songname") or "")
            sa = ", ".join(decode_html(sg.get("name") or "") for sg in (o.get("singer") or [])[:8]
                           if isinstance(sg, dict) and sg.get("name"))
            cd = _num(o.get("interval"))
            sc = score_candidate(title, artist, duration, st, sa, cd, i)
            if sc < 0:
                continue
            cands.append((sc, mid, st, sa, decode_html(o.get("albumname") or ""), cd))
        cands.sort(key=lambda c: -c[0])
        for sc, mid, st, sa, al, cd in cands[:3]:
            lurl = ("https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=" + _enc(mid) +
                    "&format=json&nobase64=1&g_tk=5381&loginUin=0&hostUin=0&platform=yqq&needNewCode=0")
            ls, lt = http_get(lurl, 5, "https://y.qq.com/portal/player.html")
            if ls == 0:
                net[0] = True
                return None
            if ls != 200 or not lt:
                continue
            lo = _loads(lt) or {}
            if _num(lo.get("retcode")) != 0:
                continue
            parsed = _split_provider_lyrics(lo.get("lyric") or "")
            if not parsed:
                continue
            res = _pick("qqmusic", parsed[0], parsed[1], st, sa, al, cd, False)
            if res:
                return res
    return None


def netease_fetch(title, artist, duration, net):
    queries = []
    q1 = clean_text(title + " " + first_artist(artist), 160).strip()
    if q1:
        queries.append(q1)
    q2 = clean_text(strip_title_extras(title), 160).strip()
    if q2 and q2.lower() != q1.lower():
        queries.append(q2)
    for q in queries[:2]:
        url = "https://music.163.com/api/search/get?s=%s&type=1&limit=8&offset=0" % _enc(q)
        status, text = http_get(url, 5, "https://music.163.com/")
        if status == 0:
            net[0] = True
            return None
        if status != 200 or not text:
            continue
        root = _loads(text) or {}
        songs = (root.get("result") or {}).get("songs") or []
        cands = []
        for i, o in enumerate(songs[:12]):
            if not isinstance(o, dict):
                continue
            sid = int(_num(o.get("id")))
            if sid <= 0:
                continue
            st = decode_html(o.get("name") or "")
            sa = ", ".join(decode_html(ar.get("name") or "") for ar in (o.get("artists") or [])[:8]
                           if isinstance(ar, dict) and ar.get("name"))
            cd = _num(o.get("duration")) / 1000.0
            al = decode_html((o.get("album") or {}).get("name") or "")
            sc = score_candidate(title, artist, duration, st, sa, cd, i)
            if sc < 0:
                continue
            cands.append((sc, sid, st, sa, al, cd))
        cands.sort(key=lambda c: -c[0])
        for sc, sid, st, sa, al, cd in cands[:3]:
            ls, lt = http_get("https://music.163.com/api/song/lyric?id=%d&lv=1&kv=1&tv=-1" % sid, 5,
                              "https://music.163.com/")
            if ls == 0:
                net[0] = True
                return None
            if ls != 200 or not lt:
                continue
            lo = _loads(lt) or {}
            raw = (lo.get("lrc") or {}).get("lyric") or ""
            if not raw.strip():
                continue
            parsed = _split_provider_lyrics(raw)
            if not parsed:
                continue
            res = _pick("netease", parsed[0], parsed[1], st, sa, al, cd, False)
            if res:
                return res
    return None


def lyrics_ovh_fetch(title, artist, duration, net):
    if not artist:
        return None
    titles = [title]
    st = strip_title_extras(title)
    if st and st != title:
        titles.append(st)
    artists = [artist]
    fa = first_artist(artist)
    if fa and fa != artist:
        artists.append(fa)
    tries = 0
    for tt in titles[:2]:
        for aa in artists[:2]:
            if tries >= 3:
                break
            if not aa.strip() or not tt.strip():
                continue
            tries += 1
            status, text = http_get("https://api.lyrics.ovh/v1/%s/%s" % (_enc(aa), _enc(tt)), 5,
                                    "https://api.lyrics.ovh/")
            if status == 0:
                net[0] = True
                return None
            if status != 200 or not text:
                continue
            o = _loads(text) or {}
            plain = clean_lyrics(decode_html(o.get("lyrics") or ""))
            if not plain:
                continue
            res = _pick("lyricsovh", "", plain, title, artist, "", duration, False)
            if res:
                return res
    return None


def _songsear_plain(html_text):
    if not html_text:
        return ""
    s = HTML_BR.sub("\n", html_text)
    s = HTML_P.sub("\n", s)
    s = HTML_TAG.sub("", s)
    return clean_lyrics(decode_html(s))


def songsear_fetch(title, artist, duration, net):
    q = clean_text(title + " " + first_artist(artist), 160).strip()
    if not q:
        return None
    status, text = http_get("https://songsear.ch/api/search?q=" + _enc(q), 5, "https://songsear.ch/")
    if status == 0:
        net[0] = True
        return None
    if status != 200 or not text:
        return None
    root = _loads(text) or {}
    cands = []
    for i, o in enumerate((root.get("results") or [])[:12]):
        if not isinstance(o, dict):
            continue
        sid = int(_num(o.get("id")))
        if sid <= 0:
            continue
        st = decode_html(o.get("name") or "")
        sa = decode_html((o.get("artist") or {}).get("name") or "")
        sc = score_candidate(title, artist, duration, st, sa, 0, i)
        if sc < 0:
            continue
        cands.append((sc, sid, st, sa))
    cands.sort(key=lambda c: -c[0])
    for sc, sid, st, sa in cands[:2]:
        ds, dt = http_get("https://songsear.ch/api/song/%d" % sid, 5, "https://songsear.ch/")
        if ds == 0:
            net[0] = True
            continue
        if ds != 200 or not dt:
            continue
        o = _loads(dt) or {}
        raw = (o.get("song") or {}).get("text_html") or ""
        plain = _songsear_plain(raw)
        if not plain:
            continue
        res = _pick("songsear", "", plain, st, sa, "", duration, False)
        if res:
            return res
    return None


def fetch_auto(title, artist, duration, net):
    lr_net = [False]
    res = lrclib_fetch(title, artist, duration, lr_net)
    if res:
        return res
    providers = [qq_music_fetch, netease_fetch, lyrics_ovh_fetch, songsear_fetch]
    nets = [[False] for _ in providers]
    ex = ThreadPoolExecutor(max_workers=4)
    try:
        futures = [ex.submit(fn, title, artist, duration, nets[i]) for i, fn in enumerate(providers)]
        for fut in futures:
            try:
                r = fut.result(timeout=25)
            except Exception:
                r = None
            if r:
                return r
    finally:
        ex.shutdown(wait=False)
    net[0] = bool(lr_net[0] and all(n[0] for n in nets))
    return None


# --------------------------------------------------------------------------- #
# Service avec cache
# --------------------------------------------------------------------------- #

class LyricsService(object):
    def __init__(self, data_dir):
        self.cache_file = os.path.join(data_dir, "lyrics-cache.json")
        self.lock = threading.Lock()
        self.cache = {}
        self.loaded = False

    # -- cache
    def _load(self):
        if self.loaded:
            return
        self.loaded = True
        try:
            if os.path.exists(self.cache_file) and os.path.getsize(self.cache_file) > 0:
                with open(self.cache_file, "r", encoding="utf-8") as f:
                    root = json.load(f)
                for k, e in (root or {}).items():
                    if not isinstance(e, dict):
                        continue
                    if not e.get("found") and not e.get("source"):
                        continue
                    self.cache[k] = e
        except Exception:
            self.cache = {}

    def _save(self):
        try:
            tmp = self.cache_file + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.cache, f, ensure_ascii=False)
            os.replace(tmp, self.cache_file)
        except Exception:
            pass

    def _fresh(self, e):
        ttl = 30 * 86400 * 1000 if e.get("found") else 86400 * 1000
        return time.time() * 1000 - _num(e.get("at")) < ttl

    def _put(self, key, res, title, artist, duration):
        with self.lock:
            self._load()
            if res:
                self.cache[key] = {"at": time.time() * 1000, "found": True, "instrumental": res.instrumental,
                                   "title": res.title or title, "artist": res.artist or artist,
                                   "album": res.album, "duration": res.duration if res.duration > 0 else duration,
                                   "source": res.source, "synced": res.synced, "plain": res.plain}
            else:
                self.cache[key] = {"at": time.time() * 1000, "found": False, "instrumental": False,
                                   "title": title, "artist": artist, "album": "", "duration": duration,
                                   "source": "auto", "synced": "", "plain": ""}
            if len(self.cache) > 500:
                old = sorted(self.cache.items(), key=lambda kv: _num(kv[1].get("at")))[:100]
                for k, _ in old:
                    self.cache.pop(k, None)
            self._save()

    # -- API
    def fetch(self, raw_title, raw_artist, duration, online=True, force=False):
        title = clean_text(raw_title or "", 160)
        artist = clean_text(raw_artist or "", 120)
        if not title:
            return _json_not_found("no_track", "Aucun morceau en cours.")
        try:
            duration = float(duration or 0)
        except Exception:
            duration = 0.0
        key = _hash_key(title, artist, duration)
        with self.lock:
            self._load()
            e = self.cache.get(key)
        if e:
            if e.get("found") and not force:
                return _json_found(e.get("source") or "lrclib", True, bool(e.get("instrumental")),
                                   e.get("title") or title, e.get("artist") or artist, e.get("album") or "",
                                   _num(e.get("duration")), e.get("synced") or "", e.get("plain") or "")
            if not e.get("found") and not force and online and self._fresh(e):
                return _json_not_found("notfound", "Paroles introuvables pour ce morceau.")
        if not online:
            return _json_not_found("offline_disabled", "Recherche de paroles en ligne désactivée (onglet Ambiance).")
        net = [False]
        res = fetch_auto(title, artist, duration, net)
        if res:
            self._put(key, res, title, artist, duration)
            return _json_found(res.source, False, res.instrumental, res.title or title, res.artist or artist,
                               res.album, res.duration if res.duration > 0 else duration, res.synced, res.plain)
        if net[0]:
            return _json_not_found("offline", "Aucune source de paroles joignable (pas de connexion ?).")
        self._put(key, None, title, artist, duration)
        return _json_not_found("notfound", "Paroles introuvables pour ce morceau.")


def _json_found(source, cached, instrumental, title, artist, album, duration, synced, plain):
    if not plain and synced:
        plain = plain_from_lrc(synced)
    return json.dumps({"ok": True, "found": True, "source": source, "cached": bool(cached),
                       "instrumental": bool(instrumental), "title": title, "artist": artist,
                       "album": album, "duration": duration, "syncedLyrics": synced,
                       "plainLyrics": plain}, ensure_ascii=False)


def _json_not_found(reason, message):
    return json.dumps({"ok": True, "found": False, "source": "auto", "cached": False,
                       "reason": reason, "message": message}, ensure_ascii=False)
