#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Spotify Portable Studio — version Linux & macOS (bêta).

Studio de musique local dans le navigateur : même interface que la version Android/Windows
(verre dépoli, 18 fonds, accent, paroles synchronisées, bibliothèque « Ma musique »),
lecture audio HTML5, et lecture du morceau Spotify en cours via MPRIS/playerctl (Linux)
ou AppleScript (macOS) quand c'est disponible.

Tout reste en local : le serveur n'écoute que sur 127.0.0.1 et les seuls accès réseau sortants
sont la recherche de paroles (LRCLIB, QQ Music, NetEase, Lyrics.ovh, Songsear) et la pochette
Spotify. Aucune dépendance Python externe (stdlib uniquement) ; ffprobe/ffmpeg et playerctl
sont optionnels et détectés automatiquement.

Lancement :  python3 spotify_portable_studio.py [--music DOSSIER]... [--port 8765] [--no-browser]
"""
import argparse
import base64
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from lyrics import LyricsService  # noqa: E402

APP_NAME = "Spotify Portable Studio"
VERSION = "1.0-beta.1"
IS_WIN = platform.system() == "Windows"
IS_MAC = platform.system() == "Darwin"
NO_WINDOW = 0x08000000 if IS_WIN else 0

AUDIO_EXTS = {".mp3", ".m4a", ".aac", ".flac", ".ogg", ".oga", ".opus", ".wav", ".aiff", ".aif",
              ".wma", ".mp4", ".webm"}
MIME = {".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".flac": "audio/flac",
        ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg", ".wav": "audio/wav",
        ".aiff": "audio/aiff", ".aif": "audio/aiff", ".wma": "audio/x-ms-wma", ".mp4": "audio/mp4",
        ".webm": "audio/webm"}

try:
    import mutagen  # type: ignore  # optionnel : lecture des tags si ffprobe est absent
except Exception:  # pragma: no cover
    mutagen = None


# --------------------------------------------------------------------------- #
# Chemins
# --------------------------------------------------------------------------- #

def app_home():
    env = os.environ.get("SP_STUDIO_HOME")
    if env:
        return os.path.abspath(os.path.expanduser(env))
    if IS_WIN:
        base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
        return os.path.join(base, "SpotifyPortableStudio")
    if IS_MAC:
        return os.path.expanduser("~/Library/Application Support/SpotifyPortableStudio")
    base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.join(base, "SpotifyPortableStudio")


def find_www():
    cands = []
    if os.environ.get("SP_STUDIO_WWW"):
        cands.append(os.environ["SP_STUDIO_WWW"])
    cands.append(os.path.join(HERE, "www"))
    cands.append(os.path.abspath(os.path.join(HERE, "..", "Android", "app", "src", "main", "assets", "www")))
    for c in cands:
        if os.path.isfile(os.path.join(c, "index.html")):
            return c
    raise SystemExit("Interface web introuvable (dossier www/). Lancez le script depuis le dépôt ou le paquet complet.")


def find_fonds(www):
    for c in (os.path.join(www, "Fonds"),
              os.path.abspath(os.path.join(HERE, "..", "Personnalisation", "Fonds"))):
        if os.path.isdir(c):
            return c
    return os.path.join(www, "Fonds")


def _atomic_write(path, text):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def _id_for(path):
    return hashlib.sha1(path.encode("utf-8")).hexdigest()[:12]


# --------------------------------------------------------------------------- #
# Bibliothèque locale
# --------------------------------------------------------------------------- #

class Library(object):
    def __init__(self, data_dir, music_dirs):
        self.data_dir = data_dir
        self.covers_dir = os.path.join(data_dir, "covers")
        os.makedirs(self.covers_dir, exist_ok=True)
        self.index_file = os.path.join(data_dir, "library.json")
        self.ignored_file = os.path.join(data_dir, "ignored.json")
        self.music_dirs = music_dirs
        self.lock = threading.RLock()
        self.tracks = []
        self.ignored = set()
        self._cover_cache = {}
        self._load()

    def _load(self):
        try:
            if os.path.exists(self.ignored_file):
                with open(self.ignored_file, "r", encoding="utf-8") as f:
                    self.ignored = set(json.load(f) or [])
        except Exception:
            self.ignored = set()
        try:
            if os.path.exists(self.index_file):
                with open(self.index_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, list):
                    self.tracks = [t for t in data if isinstance(t, dict) and t.get("id") and t.get("path")]
        except Exception:
            self.tracks = []

    def _save(self):
        try:
            _atomic_write(self.index_file, json.dumps(self.tracks, ensure_ascii=False))
            _atomic_write(self.ignored_file, json.dumps(sorted(self.ignored)))
        except Exception:
            pass

    # -- interrogation
    def snapshot(self, stats=None):
        with self.lock:
            arr = []
            for t in self.tracks:
                arr.append({"id": t["id"], "title": t.get("title") or "Sans titre",
                            "artist": t.get("artist") or "Artiste inconnu", "album": t.get("album") or "",
                            "duration": t.get("duration") or 0, "size": t.get("size") or 0,
                            "addedAt": t.get("addedAt") or 0,
                            "cover": os.path.exists(self._cover_path(t["id"]))})
            root = {"ok": True, "tracks": arr}
            if stats:
                root.update(stats)
            return json.dumps(root, ensure_ascii=False)

    def _cover_path(self, track_id):
        return os.path.join(self.covers_dir, track_id + ".jpg")

    def track(self, track_id):
        with self.lock:
            for t in self.tracks:
                if t["id"] == track_id:
                    return dict(t)
        return None

    def cover_data_url(self, track_id):
        with self.lock:
            if track_id in self._cover_cache:
                return self._cover_cache[track_id]
            p = self._cover_path(track_id)
            if not os.path.isfile(p):
                return ""
            try:
                with open(p, "rb") as f:
                    raw = f.read()
                if len(raw) > 600 * 1024:
                    return ""
                url = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
                self._cover_cache[track_id] = url
                return url
            except Exception:
                return ""

    # -- scan / import
    def scan(self):
        with self.lock:
            old = {t["path"]: t for t in self.tracks}
            found = []
            seen = set()
            for root in self.music_dirs:
                if not os.path.isdir(root):
                    continue
                for dirpath, dirnames, filenames in os.walk(root):
                    dirnames[:] = sorted(d for d in dirnames if not d.startswith("."))
                    for fn in sorted(filenames):
                        if os.path.splitext(fn)[1].lower() not in AUDIO_EXTS:
                            continue
                        full = os.path.abspath(os.path.join(dirpath, fn))
                        if full in seen or full in self.ignored:
                            continue
                        seen.add(full)
                        found.append(full)
            found.sort(key=lambda p: p.lower())
            tracks, added, skipped, failed = [], 0, 0, 0
            for full in found:
                prev = old.get(full)
                try:
                    st = os.stat(full)
                except OSError:
                    failed += 1
                    continue
                if prev and prev.get("size") == st.st_size and prev.get("mtime") == int(st.st_mtime):
                    tracks.append(prev)
                    skipped += 1
                    continue
                t = self._probe(full, st, prev)
                if t is None:
                    failed += 1
                    continue
                tracks.append(t)
                added += 1
            self.tracks = tracks
            self._save()
            return {"added": added, "skipped": skipped, "failed": failed, "total": len(tracks)}

    def remove(self, track_id):
        with self.lock:
            keep = []
            for t in self.tracks:
                if t["id"] == track_id:
                    self.ignored.add(t["path"])
                    try:
                        p = self._cover_path(track_id)
                        if os.path.exists(p):
                            os.remove(p)
                    except Exception:
                        pass
                    self._cover_cache.pop(track_id, None)
                else:
                    keep.append(t)
            self.tracks = keep
            self._save()
        return self.snapshot()

    def _probe(self, full, st, prev):
        tid = _id_for(full)
        name = os.path.basename(full)
        meta = self._read_meta(full)
        title = (meta.get("title") or "").strip()
        artist = (meta.get("artist") or "").strip()
        album = (meta.get("album") or "").strip()
        duration = meta.get("duration") or 0
        if not title:
            base = os.path.splitext(name)[0]
            if " - " in base:
                a, b = base.split(" - ", 1)
                if not artist:
                    artist = a.strip()
                title = b.strip()
            else:
                title = base.strip()
        title = title or "Sans titre"
        artist = artist or "Artiste inconnu"
        cover_path = self._cover_path(tid)
        had_cover = prev is not None and os.path.exists(cover_path)
        if not had_cover and meta.get("has_cover"):
            self._extract_cover(full, cover_path)
        if not os.path.exists(cover_path) and meta.get("cover_bytes"):
            try:
                with open(cover_path, "wb") as f:
                    f.write(meta["cover_bytes"])
            except Exception:
                pass
        return {"id": tid, "path": full, "fileName": name, "title": title, "artist": artist,
                "album": album, "duration": duration, "size": st.st_size, "mtime": int(st.st_mtime),
                "addedAt": (prev or {}).get("addedAt") or int(time.time() * 1000)}

    def _read_meta(self, full):
        info = self._ffprobe(full)
        if info is not None:
            return info
        if mutagen is not None:
            try:
                f = mutagen.File(full, easy=True)
                if f is not None:
                    dur = 0.0
                    if getattr(f, "info", None) is not None:
                        dur = float(getattr(f.info, "length", 0) or 0)
                    return {"title": (f.get("title") or [""])[0], "artist": (f.get("artist") or [""])[0],
                            "album": (f.get("album") or [""])[0], "duration": int(round(dur * 1000)),
                            "has_cover": False}
            except Exception:
                pass
        return {}

    def _ffprobe(self, full):
        exe = shutil.which("ffprobe")
        if not exe:
            return None
        try:
            r = subprocess.run([exe, "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", full],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=20, creationflags=NO_WINDOW)
            data = json.loads(r.stdout.decode("utf-8", "replace") or "{}")
        except Exception:
            return None
        fmt = data.get("format") or {}
        tags = {str(k).lower(): str(v) for k, v in (fmt.get("tags") or {}).items()}
        try:
            dur = float(fmt.get("duration") or 0)
        except Exception:
            dur = 0.0
        has_cover = any(s.get("codec_type") == "video" and (s.get("disposition") or {}).get("attached_pic")
                        for s in (data.get("streams") or []))
        return {"title": tags.get("title") or "", "artist": tags.get("artist") or tags.get("album_artist") or "",
                "album": tags.get("album") or "", "duration": int(round(dur * 1000)), "has_cover": has_cover}

    def _extract_cover(self, full, out_jpg):
        exe = shutil.which("ffmpeg")
        if not exe:
            return False
        try:
            r = subprocess.run([exe, "-v", "quiet", "-y", "-i", full, "-map", "0:v:0", "-frames:v", "1",
                                "-vf", "scale='min(480,iw)':-2", "-q:v", "4", out_jpg],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=25,
                               creationflags=NO_WINDOW)
            return r.returncode == 0 and os.path.isfile(out_jpg) and os.path.getsize(out_jpg) > 0
        except Exception:
            return False


# --------------------------------------------------------------------------- #
# Spotify (MPRIS sur Linux, AppleScript sur macOS)
# --------------------------------------------------------------------------- #

class SpotifyNowPlaying(object):
    def __init__(self):
        self.lock = threading.Lock()
        self.cache_at = 0.0
        self.cache_val = self._empty()
        self.last_title = ""
        self.art_url = ""
        self.art_cache = {}

    @staticmethod
    def _empty():
        return {"hasAccess": True, "available": False, "package": "spotify", "title": "", "artist": "",
                "album": "", "playing": False, "position": 0, "duration": 0, "artAt": 0}

    def snapshot(self):
        with self.lock:
            now = time.time()
            if now - self.cache_at < 0.55:
                return dict(self.cache_val)
            try:
                v = self._query()
            except Exception:
                v = self._empty()
            if not v:
                v = self._empty()
            if v.get("title") != self.last_title:
                self.last_title = v.get("title") or ""
                v["artAt"] = int(now * 1000)
            elif not v.get("artAt"):
                v["artAt"] = int(self.cache_val.get("artAt") or (now * 1000))
            self.cache_at = now
            self.cache_val = v
            return dict(v)

    def cover_data_url(self):
        with self.lock:
            url = self.art_url or self.cache_val.get("_art", "")
        if not url:
            return ""
        now = time.time()
        hit = self.art_cache.get(url)
        if hit and now - hit[0] < 600:
            return hit[1]
        data_url = ""
        try:
            if url.startswith("file://"):
                p = urllib.parse.unquote(urllib.parse.urlparse(url).path)
                with open(p, "rb") as f:
                    raw = f.read(600 * 1024)
                data_url = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
            elif url.startswith("http://") or url.startswith("https://"):
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 SpotifyPortableStudio"})
                with urllib.request.urlopen(req, timeout=2.5) as r:
                    raw = r.read(600 * 1024)
                if raw:
                    data_url = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
        except Exception:
            data_url = ""
        self.art_cache[url] = (now, data_url)
        return data_url

    def _query(self):
        if IS_MAC:
            return self._query_macos()
        if IS_WIN:
            return None
        return self._query_playerctl()

    def _query_playerctl(self):
        exe = shutil.which("playerctl")
        if not exe:
            return None
        fmt = "{{status}}\t{{title}}\t{{artist}}\t{{album}}\t{{mpris:length}}\t{{position}}\t{{mpris:artUrl}}"
        try:
            r = subprocess.run([exe, "-p", "spotify", "metadata", "--format", fmt],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=3)
        except Exception:
            return None
        if r.returncode != 0:
            # Anciennes versions de playerctl sans {{position}} / {{mpris:artUrl}}
            fmt2 = "{{status}}\t{{title}}\t{{artist}}\t{{album}}\t{{mpris:length}}"
            try:
                r = subprocess.run([exe, "-p", "spotify", "metadata", "--format", fmt2],
                                   stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=3)
            except Exception:
                return None
            if r.returncode != 0:
                return None
        parts = (r.stdout.decode("utf-8", "replace").rstrip("\n").split("\t") + [""] * 7)[:7]
        status, title, artist, album, length, pos, art = parts
        if not title.strip():
            return None
        # {{position}} (format) est en microsecondes ; `playerctl position` renvoie des secondes.
        pos_is_micro = bool(pos.strip())
        if not pos_is_micro:
            try:
                rp = subprocess.run([exe, "-p", "spotify", "position"], stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, timeout=2)
                pos = rp.stdout.decode("utf-8", "replace").strip()
            except Exception:
                pos = "0"
        try:
            duration = int(float(length) / 1000.0)
        except Exception:
            duration = 0
        try:
            position = int(float(pos) / 1000.0) if pos_is_micro else int(float(pos) * 1000.0)
        except Exception:
            position = 0
        self.art_url = art.strip()
        return {"hasAccess": True, "available": True, "package": "spotify", "title": title.strip(),
                "artist": artist.strip(), "album": album.strip(), "playing": status.strip().lower() == "playing",
                "position": max(0, position), "duration": max(0, duration), "artAt": 0}

    def _osascript(self, script):
        try:
            r = subprocess.run(["osascript", "-e", script], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=4)
            if r.returncode != 0:
                return None
            return r.stdout.decode("utf-8", "replace").strip()
        except Exception:
            return None

    def _query_macos(self):
        script = ('tell application "Spotify"\n'
                  ' if it is running then\n'
                  '  return (player state as string) & linefeed & (name of current track) & linefeed & '
                  '(artist of current track) & linefeed & (album of current track) & linefeed & '
                  '(duration of current track) & linefeed & (player position) & linefeed & '
                  '(artwork url of current track)\n'
                  ' else\n  return "stopped"\n end if\nend tell')
        out = self._osascript(script)
        if not out or out == "stopped":
            return None
        parts = (out.split("\n") + [""] * 7)[:7]
        state, title, artist, album, dur, pos, art = parts
        if not title.strip():
            return None
        try:
            duration = int(float(dur))
        except Exception:
            duration = 0
        try:
            position = int(float(pos) * 1000)
        except Exception:
            position = 0
        self.art_url = art.strip()
        return {"hasAccess": True, "available": True, "package": "spotify", "title": title.strip(),
                "artist": artist.strip(), "album": album.strip(), "playing": state.strip().lower() == "playing",
                "position": max(0, position), "duration": max(0, duration), "artAt": 0}

    # -- commandes
    def media_command(self, cmd):
        if IS_MAC:
            amap = {"play": "play", "pause": "pause", "next": "next track", "prev": "previous track",
                    "stop": "pause", "playpause": "playpause"}
            act = amap.get(cmd or "playpause", "playpause")
            script = 'tell application "Spotify"\n if it is running then\n'
            if act == "playpause":
                script += '  if player state is playing then\n   pause\n  else\n   play\n  end if\n'
            else:
                script += '  %s\n' % act
            script += ' end if\nend tell'
            return self._osascript(script) is not None
        if IS_WIN:
            return False
        exe = shutil.which("playerctl")
        if not exe:
            return False
        amap = {"play": "play", "pause": "pause", "next": "next", "prev": "previous", "stop": "stop",
                "playpause": "play-pause"}
        try:
            r = subprocess.run([exe, "-p", "spotify", amap.get(cmd or "playpause", "play-pause")],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
            return r.returncode == 0
        except Exception:
            return False

    def seek(self, ms):
        sec = max(0.0, float(ms) / 1000.0)
        if IS_MAC:
            script = 'tell application "Spotify"\n if it is running then set player position to %s\nend tell' % sec
            return self._osascript(script) is not None
        if IS_WIN:
            return False
        exe = shutil.which("playerctl")
        if not exe:
            return False
        try:
            r = subprocess.run([exe, "-p", "spotify", "position", "%.3f" % sec],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
            return r.returncode == 0
        except Exception:
            return False

    def open_spotify(self):
        try:
            if IS_MAC:
                subprocess.Popen(["open", "-a", "Spotify"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return True
            if IS_WIN:
                os.startfile("spotify:")  # type: ignore[attr-defined]
                return True
            opener = shutil.which("xdg-open") or shutil.which("gio")
            if opener:
                args = [opener, "spotify:"] if os.path.basename(opener) == "xdg-open" else [opener, "open", "spotify:"]
                subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return True
            webbrowser.open("https://open.spotify.com")
            return True
        except Exception:
            try:
                webbrowser.open("https://open.spotify.com")
            except Exception:
                pass
            return False


# --------------------------------------------------------------------------- #
# Contexte partagé et serveur HTTP local
# --------------------------------------------------------------------------- #

class Ctx(object):
    def __init__(self, www, fonds, data_dir, library, lyrics, nowplaying):
        self.www = www
        self.fonds = fonds
        self.data_dir = data_dir
        self.library = library
        self.lyrics = lyrics
        self.nowplaying = nowplaying
        self.device = {"platform": "linux" if platform.system() == "Linux" else ("macos" if IS_MAC else platform.system().lower()),
                       "sdk": platform.release(), "model": "%s %s" % (platform.system(), platform.machine()),
                       "version": VERSION}


def _js_json(obj):
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


class StudioHandler(BaseHTTPRequestHandler):
    server_version = "SpotifyPortableStudio/" + VERSION

    def log_message(self, fmt, *args):
        pass

    # -- outils de réponse
    def _send_bytes(self, status, ctype, data, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _send_json(self, obj, status=200):
        if not isinstance(obj, (str, bytes)):
            obj = json.dumps(obj, ensure_ascii=False)
        if isinstance(obj, str):
            obj = obj.encode("utf-8")
        self._send_bytes(status, "application/json; charset=utf-8", obj)

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
        return host in ("127.0.0.1", "localhost", "[::1]")

    # -- GET
    def do_GET(self):
        if not self._host_ok():
            self._send_json({"error": "forbidden"}, 403)
            return
        ctx = self.server.ctx
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path in ("/", "/index.html"):
            self._serve_index(ctx)
        elif path in ("/app.js", "/style.css"):
            self._serve_static(os.path.join(ctx.www, os.path.basename(path)), "application/javascript; charset=utf-8" if path.endswith(".js") else "text/css; charset=utf-8")
        elif path == "/bridge-web.js":
            self._serve_static(os.path.join(HERE, "bridge-web.js"), "application/javascript; charset=utf-8")
        elif path.startswith("/Fonds/") and path.lower().endswith(".jpg"):
            name = os.path.basename(path)
            self._serve_static(os.path.join(ctx.fonds, name), "image/jpeg")
        elif path == "/favicon.ico":
            self._send_bytes(204, "image/x-icon", b"")
        elif path == "/api/nowplaying":
            self._send_json(ctx.nowplaying.snapshot())
        elif path == "/api/spotify-cover":
            self._send_json({"data": ctx.nowplaying.cover_data_url()})
        elif path == "/api/cover":
            tid = (query.get("id") or [""])[0]
            self._send_json({"data": ctx.library.cover_data_url(tid) if tid else ""})
        elif path.startswith("/api/stream/"):
            tid = urllib.parse.unquote(path[len("/api/stream/"):])
            self._serve_audio(ctx, tid)
        elif path == "/api/library":
            self._send_json(ctx.library.snapshot())
        else:
            self._send_json({"error": "not found"}, 404)

    def do_HEAD(self):
        self.do_GET()

    # -- POST
    def do_POST(self):
        if not self._host_ok():
            self._send_json({"error": "forbidden"}, 403)
            return
        ctx = self.server.ctx
        path = urllib.parse.urlsplit(self.path).path
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except Exception:
            length = 0
        if length > 256 * 1024:
            self._send_json({"error": "too large"}, 413)
            return
        raw = self.rfile.read(length) if length > 0 else b""
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
            if not isinstance(body, dict):
                body = {}
        except Exception:
            body = {}

        if path == "/api/pick":
            stats = ctx.library.scan()
            self._send_json(ctx.library.snapshot(stats))
        elif path == "/api/remove":
            self._send_json(ctx.library.remove(str(body.get("id") or "")))
        elif path == "/api/lyrics":
            out = ctx.lyrics.fetch(body.get("title") or "", body.get("artist") or "",
                                   body.get("duration") or 0, bool(body.get("online", True)),
                                   bool(body.get("force", False)))
            self._send_json(out)
        elif path == "/api/media":
            ok = ctx.nowplaying.media_command(str(body.get("cmd") or "playpause"))
            self._send_json({"ok": bool(ok)})
        elif path == "/api/seek-spotify":
            ok = ctx.nowplaying.seek(float(body.get("ms") or 0))
            self._send_json({"ok": bool(ok)})
        elif path == "/api/open-spotify":
            self._send_json({"ok": bool(ctx.nowplaying.open_spotify())})
        else:
            self._send_json({"error": "not found"}, 404)

    # -- fichiers
    def _serve_static(self, fpath, ctype):
        try:
            with open(fpath, "rb") as f:
                data = f.read()
            self._send_bytes(200, ctype, data)
        except Exception:
            self._send_json({"error": "not found"}, 404)

    def _serve_index(self, ctx):
        try:
            with open(os.path.join(ctx.www, "index.html"), "r", encoding="utf-8") as f:
                html_text = f.read()
        except Exception:
            self._send_json({"error": "index introuvable"}, 500)
            return
        bootstrap = {"device": ctx.device, "library": json.loads(ctx.library.snapshot()),
                     "nowPlaying": ctx.nowplaying.snapshot()}
        inject = ("<script>window.__SP_BOOTSTRAP = " + _js_json(bootstrap) + ";</script>\n"
                  '<script src="bridge-web.js"></script>\n')
        needle = '<script src="app.js"></script>'
        if needle in html_text:
            html_text = html_text.replace(needle, inject + needle)
        self._send_bytes(200, "text/html; charset=utf-8", html_text.encode("utf-8"))

    def _serve_audio(self, ctx, tid):
        t = ctx.library.track(tid)
        if not t or not os.path.isfile(t["path"]):
            self._send_json({"error": "not found"}, 404)
            return
        path = t["path"]
        size = os.path.getsize(path)
        ext = os.path.splitext(path)[1].lower()
        ctype = MIME.get(ext, "application/octet-stream")
        start, end, status = 0, size - 1, 200
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes=") and size > 0:
            try:
                a, b = rng[6:].split(",")[0].split("-")
                if a.strip() == "":
                    n = int(b)
                    start = max(0, size - n)
                    end = size - 1
                else:
                    start = int(a)
                    end = int(b) if b.strip() else size - 1
                start = max(0, min(start, size - 1))
                end = max(start, min(end, size - 1))
                status = 206
            except Exception:
                start, end, status = 0, size - 1, 200
        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        if status == 206:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.end_headers()
        if self.command == "HEAD":
            return
        try:
            with open(path, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass


def build_server(args):
    data_dir = app_home()
    os.makedirs(data_dir, exist_ok=True)
    default_music = os.path.join(data_dir, "Music")
    os.makedirs(default_music, exist_ok=True)
    music_dirs = [default_music]
    for m in list(args.music or []) + [p for p in os.environ.get("SP_STUDIO_MUSIC", "").split(os.pathsep) if p.strip()]:
        m = os.path.abspath(os.path.expanduser(m))
        if m not in music_dirs:
            music_dirs.append(m)
    www = find_www()
    fonds = find_fonds(www)
    library = Library(data_dir, music_dirs)
    if not args.no_scan:
        library.scan()
    lyrics = LyricsService(data_dir)
    nowplaying = SpotifyNowPlaying()
    ctx = Ctx(www, fonds, data_dir, library, lyrics, nowplaying)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), StudioHandler)
    server.daemon_threads = True
    server.ctx = ctx
    return server, ctx, music_dirs


def main(argv=None):
    ap = argparse.ArgumentParser(description="Spotify Portable Studio — Linux / macOS (bêta)")
    ap.add_argument("--music", action="append", default=[], help="dossier de musique à scanner (répétable)")
    ap.add_argument("--port", type=int, default=8765, help="port local (défaut 8765, 0 = automatique)")
    ap.add_argument("--no-browser", action="store_true", help="ne pas ouvrir le navigateur")
    ap.add_argument("--no-scan", action="store_true", help="ne pas rescanner la bibliothèque au démarrage")
    ap.add_argument("--version", action="version", version="%(prog)s " + VERSION)
    args = ap.parse_args(argv)
    try:
        server, ctx, music_dirs = build_server(args)
    except OSError as e:
        if "Address already in use" in str(e) or getattr(e, "errno", None) in (48, 98, 10048):
            print("Le port %d est déjà utilisé. Relancez avec --port 0 (port automatique)." % args.port, flush=True)
            return 2
        raise
    port = server.server_address[1]
    url = "http://127.0.0.1:%d/" % port
    print("%s %s (bêta)" % (APP_NAME, VERSION), flush=True)
    print("Données : " + ctx.data_dir, flush=True)
    print("Dossiers musique : " + " ; ".join(music_dirs), flush=True)
    print("URL: " + url, flush=True)
    print("Ctrl+C pour arrêter.", flush=True)
    if not args.no_browser:
        try:
            webbrowser.open(url)
        except Exception:
            pass
    try:
        server.serve_forever(poll_interval=0.3)
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
