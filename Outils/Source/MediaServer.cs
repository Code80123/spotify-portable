using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace SpotifyPortable
{
    internal class MediaServerInfo
    {
        public int Port;
        public string Token;
        public string Ver;
        public int Pid;
    }

    internal class MediaTrack
    {
        public string Id = "";
        public string Title = "";
        public string Artist = "";
        public string Kind = "audio";
        public string Ext = "m4a";
        public string File = "";
        public string Source = "";
        public string SourceUrl = "";
        public bool Cover = false;
        public double Duration = 0;
        public long Size = 0;
        public long AddedAt = 0;
        public long CoverAt = 0;
    }

    internal class MediaJob
    {
        public string Id = "";
        public string State = "queued";
        public string Stage = "";
        public string Title = "";
        public string Error = "";
        public string Target = "";
        public string Mode = "";
        public string Source = "";
        public string Input = "";
        public string CustomTitle = "";
        public string CustomArtist = "";
        public string TargetPlaylist = "";
        public string WorkDir = "";
        public string YtdlpTarget = "";
        public bool Playlist = false;
        public bool Cancel = false;
        public double Progress = 0;
        public int PlaylistIndex = 0;
        public int PlaylistCount = 0;
        public long CreatedAt = 0;
        public long Seq = 0;
        public List<string> Tracks = new List<string>();
        public Process Proc = null;
    }

    internal class AudioTags
    {
        public string Title = "";
        public string Artist = "";
        public string Album = "";
        public byte[] Cover = null;
        public string Lyrics = "";
    }

    /* Petit analyseur JSON (objets, tableaux, chaînes, nombres, booléens, null). */
    internal static class MiniJson
    {
        public static object Parse(string s)
        {
            if (s == null) throw new FormatException("JSON vide");
            int i = 0;
            object v = ParseValue(s, ref i);
            SkipWs(s, ref i);
            if (i != s.Length) throw new FormatException("JSON invalide");
            return v;
        }

        private static void SkipWs(string s, ref int i)
        {
            while (i < s.Length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++;
        }

        private static object ParseValue(string s, ref int i)
        {
            SkipWs(s, ref i);
            if (i >= s.Length) throw new FormatException("JSON incomplet");
            char c = s[i];
            if (c == '{') return ParseObject(s, ref i);
            if (c == '[') return ParseArray(s, ref i);
            if (c == '"') return ParseString(s, ref i);
            if (c == 't' && string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return true; }
            if (c == 'f' && string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return false; }
            if (c == 'n' && string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return null; }
            int start = i;
            if (c == '-') i++;
            while (i < s.Length && ((s[i] >= '0' && s[i] <= '9') || s[i] == '.' || s[i] == 'e' || s[i] == 'E' || s[i] == '+' || s[i] == '-')) i++;
            if (i == start) throw new FormatException("JSON invalide");
            double d;
            if (!double.TryParse(s.Substring(start, i - start), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) throw new FormatException("Nombre JSON invalide");
            return d;
        }

        private static Dictionary<string, object> ParseObject(string s, ref int i)
        {
            Dictionary<string, object> o = new Dictionary<string, object>(StringComparer.Ordinal);
            i++;
            SkipWs(s, ref i);
            if (i < s.Length && s[i] == '}') { i++; return o; }
            while (true)
            {
                SkipWs(s, ref i);
                if (i >= s.Length || s[i] != '"') throw new FormatException("Clé JSON invalide");
                string k = ParseString(s, ref i);
                SkipWs(s, ref i);
                if (i >= s.Length || s[i] != ':') throw new FormatException("JSON invalide");
                i++;
                o[k] = ParseValue(s, ref i);
                SkipWs(s, ref i);
                if (i >= s.Length) throw new FormatException("JSON incomplet");
                if (s[i] == ',') { i++; continue; }
                if (s[i] == '}') { i++; return o; }
                throw new FormatException("JSON invalide");
            }
        }

        private static List<object> ParseArray(string s, ref int i)
        {
            List<object> a = new List<object>();
            i++;
            SkipWs(s, ref i);
            if (i < s.Length && s[i] == ']') { i++; return a; }
            while (true)
            {
                a.Add(ParseValue(s, ref i));
                SkipWs(s, ref i);
                if (i >= s.Length) throw new FormatException("JSON incomplet");
                if (s[i] == ',') { i++; continue; }
                if (s[i] == ']') { i++; return a; }
                throw new FormatException("JSON invalide");
            }
        }

        private static string ParseString(string s, ref int i)
        {
            StringBuilder sb = new StringBuilder();
            i++;
            while (i < s.Length)
            {
                char c = s[i++];
                if (c == '"') return sb.ToString();
                if (c != '\\') { sb.Append(c); continue; }
                if (i >= s.Length) break;
                char e = s[i++];
                if (e == '"' || e == '\\' || e == '/') sb.Append(e);
                else if (e == 'b') sb.Append('\b');
                else if (e == 'f') sb.Append('\f');
                else if (e == 'n') sb.Append('\n');
                else if (e == 'r') sb.Append('\r');
                else if (e == 't') sb.Append('\t');
                else if (e == 'u')
                {
                    if (i + 4 > s.Length) throw new FormatException("Échappement unicode invalide");
                    int code = int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                    sb.Append((char)code);
                    i += 4;
                }
                else throw new FormatException("Échappement JSON invalide");
            }
            throw new FormatException("Chaîne JSON non terminée");
        }

        public static string Str(Dictionary<string, object> o, string key)
        {
            object v;
            if (o != null && o.TryGetValue(key, out v) && v != null) return Convert.ToString(v, CultureInfo.InvariantCulture);
            return "";
        }

        public static double Num(object v, double def)
        {
            if (v == null) return def;
            if (v is double) return (double)v;
            double d;
            if (double.TryParse(Convert.ToString(v, CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return d;
            return def;
        }

        public static bool Bool(Dictionary<string, object> o, string key, bool def)
        {
            object v;
            if (o != null && o.TryGetValue(key, out v) && v is bool) return (bool)v;
            return def;
        }
    }

    internal static class MediaServer
    {
        public const string ServerVersion = "1.5.1";
        public const int MaxAutoBackups = 12;
        private const int MaxJsonBody = 65536;
        private const int MaxCoverBytes = 8 * 1024 * 1024;
        private const long MaxImportBytes = 510L * 1024 * 1024;
        private const long MaxBackupBytes = 40L * 1024 * 1024;
        private const string ReleasesApi = "https://api.github.com/repos/Code80123/spotify-portable/releases/latest";
        private const string ProjectUrl = "https://github.com/Code80123/spotify-portable";

        private static readonly string[] MediaExts = new string[] { "mp3", "m4a", "mp4", "m4v", "webm", "ogg", "oga", "opus", "wav", "flac", "aac", "mov" };
        private static readonly string[] ImageExts = new string[] { "jpg", "jpeg", "png", "webp", "gif" };
        private static readonly string[] CacheDirNames = new string[] { "Cache", "Code Cache", "GPUCache", "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "ShaderCache", "GrShaderCache", "GraphiteDawnCache", "AutofillAiModelCache" };
        private static readonly Regex IdRx = new Regex("^[a-z0-9]{4,24}$", RegexOptions.Compiled);
        private static readonly Regex PctRx = new Regex(@"(\d+(?:[.,]\d+)?)%", RegexOptions.Compiled);
        private static readonly Regex ItemRx = new Regex(@"Downloading item (\d+) of (\d+)", RegexOptions.Compiled);
        private static readonly Regex WsRx = new Regex(@"\s+", RegexOptions.Compiled);
        private static readonly Regex DurationRx = new Regex(@"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", RegexOptions.Compiled);
        private static readonly Regex YtIdRx = new Regex("^[A-Za-z0-9_-]{6,20}$", RegexOptions.Compiled);
        private static readonly Regex YtUrlIdRx = new Regex(@"(?:[?&]v=|youtu\.be/|/shorts/|/embed/|/live/)([A-Za-z0-9_-]{6,20})", RegexOptions.Compiled);
        private static readonly Regex AutoBackupRx = new Regex(@"^auto-\d{8}-\d{6}(?:-\d+)?\.json$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
        private static readonly Regex QqMidRx = new Regex("^[A-Za-z0-9]{6,24}$", RegexOptions.Compiled);
        private static readonly Regex LrcMetaRx = new Regex(@"^\s*\[[a-zA-Z#]+:[^\]]*\]\s*$", RegexOptions.Compiled);
        private static readonly Regex LrcStampRx = new Regex(@"^(?:\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+\s*", RegexOptions.Compiled);
        private static readonly Regex LrcHasStampRx = new Regex(@"\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]", RegexOptions.Compiled);
        private static readonly Regex HtmlBrRx = new Regex(@"<br\s*/?>", RegexOptions.Compiled | RegexOptions.IgnoreCase);
        private static readonly Regex HtmlTagRx = new Regex(@"<[^>]+>", RegexOptions.Compiled);
        private static readonly Regex TitleDashRx = new Regex(@"\s+[-\u2013\u2014]\s+.*$", RegexOptions.Compiled);

        private static string baseDir = "";
        private static string musicDir = "";
        private static string filesDir = "";
        private static string coversDir = "";
        private static string cacheDir = "";
        private static string tmpDir = "";
        private static string backupsDir = "";
        private static string lyricsDir = "";
        private static string lyricsCacheDir = "";
        private const int MaxLyricsBytes = 200 * 1024;
        private static readonly object lyricsCacheLock = new object();
        private static readonly Dictionary<string, Dictionary<string, object>> lyricsCache = new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
        private static bool lyricsCacheLoaded = false;
        private static readonly object cacheLock = new object();
        private static readonly object backupLock = new object();
        private static readonly object thumbLock = new object();
        private static readonly object ytdlpLock = new object();
        private static string libPath = "";
        private static string statePath = "";
        private static string ytdlpPath = "";
        private static string ytdlpVersion = "";
        private static bool ytdlpVersionAsked = false;
        private static string ffmpegPath = "";
        private static string ffmpegDir = "";
        private static bool hasYtdlp = false;
        private static bool hasFfmpeg = false;
        private static volatile bool updatingYtdlp = false;
        private static readonly object updateLock = new object();
        private static readonly object releaseLock = new object();
        private static readonly object searchLock = new object();
        private static string token = "";
        private static int port = 0;
        private static readonly object libLock = new object();
        private static readonly object jobsLock = new object();
        private static readonly List<MediaTrack> library = new List<MediaTrack>();
        private static readonly Dictionary<string, MediaJob> jobs = new Dictionary<string, MediaJob>(StringComparer.Ordinal);
        private static readonly Random rnd = new Random();
        private static Thread workerThread = null;
        private static readonly AutoResetEvent jobSignal = new AutoResetEvent(false);
        private static long jobSeq = 0;
        private static readonly Dictionary<string, SearchEntry> searchCache = new Dictionary<string, SearchEntry>(StringComparer.Ordinal);
        private static readonly Dictionary<string, ThumbEntry> thumbCache = new Dictionary<string, ThumbEntry>(StringComparer.Ordinal);
        private static string releaseCacheJson = "";
        private static long releaseCacheAt = 0;

        private class YtSearchItem
        {
            public string Id = "";
            public string Title = "";
            public string Channel = "";
            public string Url = "";
            public double Duration = 0;
        }

        private class SearchEntry
        {
            public List<YtSearchItem> Items;
            public long At;
        }

        private class ThumbEntry
        {
            public byte[] Data;
            public string Mime;
            public long At;
        }

        /* ------------------------------------------------------------------ */
        /* Cycle de vie                                                        */
        /* ------------------------------------------------------------------ */

        public static MediaServerInfo Ensure(string baseDirPath)
        {
            string bd = (baseDirPath ?? "").TrimEnd('\\');
            string md = Path.Combine(bd, @"Data\LocalMusic");
            string sp = Path.Combine(md, "server.json");
            string exe = "";
            try { exe = Process.GetCurrentProcess().MainModule.FileName; } catch { }
            if (string.IsNullOrEmpty(exe)) exe = System.Windows.Forms.Application.ExecutablePath;
            MediaServerInfo stale = ReadState(sp);
            if (stale != null && stale.Ver == ServerVersion && TryPing(stale)) return stale;
            // Serveur d'une ancienne version encore en vie : on l'arrête pour laisser démarrer le nouveau.
            if (stale != null && stale.Ver != ServerVersion) KillStaleServer(stale, exe);
            try
            {
                Directory.CreateDirectory(md);
                ProcessStartInfo psi = new ProcessStartInfo(exe, "--media-server " + QuoteArg(bd));
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.WorkingDirectory = bd;
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                Launcher.Log(bd, "MediaServer.Ensure (lancement): " + ex.Message);
                return null;
            }
            for (int i = 0; i < 60; i++)
            {
                Thread.Sleep(150);
                MediaServerInfo s = ReadState(sp);
                if (s == null) continue;
                if (s.Ver != ServerVersion) continue;
                if (stale != null && stale.Port == s.Port && stale.Token == s.Token) continue;
                if (TryPing(s))
                {
                    Launcher.Log(bd, "Serveur média local prêt sur 127.0.0.1:" + s.Port);
                    return s;
                }
            }
            Launcher.Log(bd, "MediaServer.Ensure : le serveur local n'a pas répondu à temps");
            return null;
        }

        private static void KillStaleServer(MediaServerInfo stale, string exe)
        {
            if (stale == null || stale.Pid <= 0) return;
            try
            {
                Process p = Process.GetProcessById(stale.Pid);
                string path = "";
                try { path = p.MainModule.FileName; } catch { }
                if (!string.IsNullOrEmpty(path) && !string.IsNullOrEmpty(exe) && string.Equals(Path.GetFullPath(path), Path.GetFullPath(exe), StringComparison.OrdinalIgnoreCase))
                {
                    try { p.Kill(); p.WaitForExit(2500); } catch { }
                }
            }
            catch { }
        }

        private static MediaServerInfo ReadState(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                Dictionary<string, object> o = MiniJson.Parse(File.ReadAllText(path, Encoding.UTF8)) as Dictionary<string, object>;
                if (o == null) return null;
                int p = (int)MiniJson.Num(o.ContainsKey("port") ? o["port"] : null, 0);
                string t = MiniJson.Str(o, "token");
                if (p <= 0 || p > 65535 || string.IsNullOrEmpty(t)) return null;
                MediaServerInfo s = new MediaServerInfo();
                s.Port = p; s.Token = t;
                s.Ver = MiniJson.Str(o, "ver");
                s.Pid = (int)MiniJson.Num(o.ContainsKey("pid") ? o["pid"] : null, 0);
                return s;
            }
            catch { return null; }
        }

        private static bool TryPing(MediaServerInfo s)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + s.Port + "/ping");
                req.Method = "GET";
                req.Proxy = null;
                req.Timeout = 900;
                req.ReadWriteTimeout = 900;
                req.KeepAlive = false;
                req.Headers["X-SP-Token"] = s.Token;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    return (int)resp.StatusCode == 200;
                }
            }
            catch { return false; }
        }

        /* Processus caché « --media-server » : un seul par dossier portable (mutex). */
        public static void Run(string baseDirPath)
        {
            baseDir = (baseDirPath ?? "").TrimEnd('\\');
            string mutexName = "Local\\SpotifyPortableMedia_" + ShortHash(baseDir.ToLowerInvariant());
            bool created = false;
            Mutex mutex = null;
            try
            {
                mutex = new Mutex(true, mutexName, out created);
                if (!created) return;

                musicDir = Path.Combine(baseDir, @"Data\LocalMusic");
                filesDir = Path.Combine(musicDir, "files");
                coversDir = Path.Combine(musicDir, "covers");
                cacheDir = Path.Combine(musicDir, "cache");
                tmpDir = Path.Combine(musicDir, "tmp");
                libPath = Path.Combine(musicDir, "library.json");
                statePath = Path.Combine(musicDir, "server.json");
                Directory.CreateDirectory(musicDir);
                Directory.CreateDirectory(filesDir);
                Directory.CreateDirectory(coversDir);
                Directory.CreateDirectory(cacheDir);
                Directory.CreateDirectory(tmpDir);

                ytdlpPath = Path.Combine(baseDir, @"Bin\yt-dlp.exe");
                hasYtdlp = File.Exists(ytdlpPath);
                ffmpegPath = FindFfmpeg(baseDir);
                hasFfmpeg = !string.IsNullOrEmpty(ffmpegPath);
                ffmpegDir = hasFfmpeg ? Path.GetDirectoryName(ffmpegPath) : "";
                backupsDir = Path.Combine(baseDir, @"Data\Backups");
                try { Directory.CreateDirectory(backupsDir); } catch { }
                lyricsDir = Path.Combine(musicDir, "lyrics");
                try { Directory.CreateDirectory(lyricsDir); } catch { }
                lyricsCacheDir = Path.Combine(baseDir, @"Data\Lyrics");

                LoadLibrary();
                CleanupTmp();
                EnsureWorker();

                TcpListener listener = null;
                for (int attempt = 0; attempt < 12; attempt++)
                {
                    int p = FindFreePort();
                    try
                    {
                        TcpListener l = new TcpListener(IPAddress.Loopback, p);
                        l.Start();
                        listener = l; port = p;
                        break;
                    }
                    catch { listener = null; }
                }
                if (listener == null)
                {
                    Launcher.Log(baseDir, "[media] impossible d'ouvrir un port local");
                    return;
                }
                token = RandomToken();
                WriteStateFile();
                Launcher.Log(baseDir, "[media] serveur local démarré sur 127.0.0.1:" + port + " (yt-dlp=" + hasYtdlp + ", ffmpeg=" + hasFfmpeg + ")");

                while (true)
                {
                    TcpClient client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate(object st) { HandleClient((TcpClient)st); }, client);
                }
            }
            catch (Exception ex)
            {
                Launcher.Log(baseDir, "[media] erreur serveur: " + ex);
            }
            finally
            {
                try { if (mutex != null && created) mutex.ReleaseMutex(); } catch { }
                try { if (mutex != null) mutex.Close(); } catch { }
            }
        }

        private static string ShortHash(string s)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] h = sha.ComputeHash(Encoding.UTF8.GetBytes(s));
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < 12; i++) sb.Append(h[i].ToString("x2"));
                return sb.ToString();
            }
        }

        private static int FindFreePort()
        {
            TcpListener l = new TcpListener(IPAddress.Loopback, 0);
            l.Start();
            int p = ((IPEndPoint)l.LocalEndpoint).Port;
            l.Stop();
            return p;
        }

        private static string RandomToken()
        {
            byte[] b = new byte[16];
            using (RNGCryptoServiceProvider rng = new RNGCryptoServiceProvider()) rng.GetBytes(b);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < b.Length; i++) sb.Append(b[i].ToString("x2"));
            return sb.ToString();
        }

        private static string FindFfmpeg(string bd)
        {
            string local = Path.Combine(bd, @"Bin\ffmpeg.exe");
            if (File.Exists(local)) return local;
            try
            {
                string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
                foreach (string dir in pathEnv.Split(';'))
                {
                    if (string.IsNullOrWhiteSpace(dir)) continue;
                    string cand = Path.Combine(dir.Trim().Trim('"'), "ffmpeg.exe");
                    if (File.Exists(cand)) return cand;
                }
            }
            catch { }
            return "";
        }

        private static void WriteStateFile()
        {
            try
            {
                string js = "{\"port\":" + port + ",\"token\":\"" + token + "\",\"ver\":\"" + ServerVersion + "\",\"pid\":" + Process.GetCurrentProcess().Id + "}";
                string tmp = statePath + ".new";
                File.WriteAllText(tmp, js, new UTF8Encoding(false));
                File.Copy(tmp, statePath, true);
                try { File.Delete(tmp); } catch { }
            }
            catch (Exception ex) { Launcher.Log(baseDir, "[media] état serveur: " + ex.Message); }
        }

        private static string QuoteArg(string s)
        {
            if (s == null) return "\"\"";
            StringBuilder sb = new StringBuilder();
            sb.Append('"');
            int bs = 0;
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '\\') { bs++; continue; }
                if (c == '"')
                {
                    sb.Append('\\', bs * 2 + 1);
                    sb.Append('"');
                    bs = 0;
                    continue;
                }
                if (bs > 0) { sb.Append('\\', bs); bs = 0; }
                sb.Append(c);
            }
            if (bs > 0) sb.Append('\\', bs * 2);
            sb.Append('"');
            return sb.ToString();
        }

        private static string JoinArgs(List<string> args)
        {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < args.Count; i++)
            {
                if (i > 0) sb.Append(' ');
                sb.Append(QuoteArg(args[i]));
            }
            return sb.ToString();
        }

        /* ------------------------------------------------------------------ */
        /* Bibliothèque (library.json)                                         */
        /* ------------------------------------------------------------------ */

        private static void LoadLibrary()
        {
            lock (libLock)
            {
                library.Clear();
                try
                {
                    if (!File.Exists(libPath)) return;
                    Dictionary<string, object> root = MiniJson.Parse(File.ReadAllText(libPath, Encoding.UTF8)) as Dictionary<string, object>;
                    if (root == null) return;
                    object arrObj;
                    if (!root.TryGetValue("tracks", out arrObj)) return;
                    List<object> arr = arrObj as List<object>;
                    if (arr == null) return;
                    foreach (object item in arr)
                    {
                        Dictionary<string, object> o = item as Dictionary<string, object>;
                        if (o == null) continue;
                        MediaTrack t = new MediaTrack();
                        t.Id = SafeId(MiniJson.Str(o, "id"));
                        if (t.Id.Length < 4) continue;
                        t.Title = CleanText(MiniJson.Str(o, "title"), 120);
                        if (t.Title.Length == 0) t.Title = "Sans titre";
                        t.Artist = CleanText(MiniJson.Str(o, "artist"), 80);
                        t.Kind = MiniJson.Str(o, "kind") == "video" ? "video" : "audio";
                        t.Ext = SafeExt(MiniJson.Str(o, "ext"));
                        t.File = SafeFileName(MiniJson.Str(o, "file"));
                        if (t.File.Length == 0) t.File = t.Id + "." + t.Ext;
                        t.Source = CleanText(MiniJson.Str(o, "source"), 24);
                        t.SourceUrl = MiniJson.Str(o, "sourceUrl");
                        if (t.SourceUrl.Length > 2000) t.SourceUrl = t.SourceUrl.Substring(0, 2000);
                        t.Cover = MiniJson.Bool(o, "cover", false);
                        t.Duration = Math.Max(0, MiniJson.Num(o.ContainsKey("duration") ? o["duration"] : null, 0));
                        t.Size = (long)Math.Max(0, MiniJson.Num(o.ContainsKey("size") ? o["size"] : null, 0));
                        t.AddedAt = (long)Math.Max(0, MiniJson.Num(o.ContainsKey("addedAt") ? o["addedAt"] : null, 0));
                        t.CoverAt = (long)Math.Max(0, MiniJson.Num(o.ContainsKey("coverAt") ? o["coverAt"] : null, 0));
                        if (!File.Exists(Path.Combine(filesDir, t.File))) continue;
                        library.Add(t);
                    }
                }
                catch (Exception ex) { Launcher.Log(baseDir, "[media] lecture bibliothèque: " + ex.Message); }
            }
        }

        private static void SaveLibrary()
        {
            // Le verrou libLock doit être tenu par l'appelant.
            try
            {
                StringBuilder sb = new StringBuilder();
                sb.Append("{\"version\":1,\"tracks\":[");
                for (int i = 0; i < library.Count; i++)
                {
                    if (i > 0) sb.Append(',');
                    sb.Append(TrackJson(library[i], true));
                }
                sb.Append("]}");
                string tmp = libPath + ".new";
                File.WriteAllText(tmp, sb.ToString(), new UTF8Encoding(false));
                File.Copy(tmp, libPath, true);
                try { File.Delete(tmp); } catch { }
            }
            catch (Exception ex) { Launcher.Log(baseDir, "[media] écriture bibliothèque: " + ex.Message); }
        }

        private static MediaTrack FindTrack(string id)
        {
            lock (libLock)
            {
                for (int i = 0; i < library.Count; i++) if (library[i].Id == id) return library[i];
                return null;
            }
        }

        private static string TrackJson(MediaTrack t, bool internalFields)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"id\":\"").Append(J(t.Id)).Append("\"");
            sb.Append(",\"title\":\"").Append(J(t.Title)).Append("\"");
            sb.Append(",\"artist\":\"").Append(J(t.Artist)).Append("\"");
            sb.Append(",\"kind\":\"").Append(J(t.Kind)).Append("\"");
            sb.Append(",\"ext\":\"").Append(J(t.Ext)).Append("\"");
            sb.Append(",\"duration\":").Append(t.Duration.ToString("0.###", CultureInfo.InvariantCulture));
            sb.Append(",\"size\":").Append(t.Size);
            sb.Append(",\"cover\":").Append(t.Cover ? "true" : "false");
            sb.Append(",\"coverAt\":").Append(t.CoverAt);
            sb.Append(",\"addedAt\":").Append(t.AddedAt);
            sb.Append(",\"source\":\"").Append(J(t.Source)).Append("\"");
            if (internalFields)
            {
                sb.Append(",\"file\":\"").Append(J(t.File)).Append("\"");
                if (!string.IsNullOrEmpty(t.SourceUrl)) sb.Append(",\"sourceUrl\":\"").Append(J(t.SourceUrl)).Append("\"");
            }
            sb.Append('}');
            return sb.ToString();
        }

        private static string J(string s)
        {
            if (s == null) return "";
            StringBuilder sb = new StringBuilder(s.Length + 8);
            foreach (char c in s)
            {
                switch (c)
                {
                    case '\\': sb.Append("\\\\"); break;
                    case '"': sb.Append("\\\""); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 32) sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            return sb.ToString();
        }

        private static string CleanText(string v, int max)
        {
            if (string.IsNullOrEmpty(v)) return "";
            StringBuilder sb = new StringBuilder(v.Length);
            foreach (char c in v)
            {
                if (c < 32 || c == 127) { sb.Append(' '); continue; }
                sb.Append(c);
            }
            string s = WsRx.Replace(sb.ToString(), " ").Trim();
            if (s.Length > max) s = s.Substring(0, max).Trim();
            return s;
        }

        private static string SafeId(string v)
        {
            v = (v ?? "").Trim().ToLowerInvariant();
            return IdRx.IsMatch(v) ? v : "";
        }

        private static string SafeExt(string v)
        {
            v = (v ?? "").Trim().ToLowerInvariant().TrimStart('.');
            if (v == "jpeg") v = "jpg";
            foreach (string e in MediaExts) if (e == v) return v;
            return "";
        }

        private static string SafeFileName(string v)
        {
            v = v ?? "";
            if (v.IndexOfAny(new char[] { '/', '\\', ':' }) >= 0) return "";
            if (v == "." || v == "..") return "";
            return v.Length > 120 ? "" : v;
        }

        private static bool IsMediaExt(string ext)
        {
            ext = (ext ?? "").ToLowerInvariant().TrimStart('.');
            return ext.Length > 0 && SafeExt(ext).Length > 0;
        }

        private static bool IsImageExt(string ext)
        {
            ext = (ext ?? "").ToLowerInvariant().TrimStart('.');
            if (ext == "jpeg") ext = "jpg";
            return ext == "jpg" || ext == "png" || ext == "webp" || ext == "gif";
        }

        private static string NewId(string prefix)
        {
            string chars = "abcdefghijklmnopqrstuvwxyz0123456789";
            StringBuilder sb = new StringBuilder(prefix);
            long ms = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds;
            long n = ms;
            string ts = "";
            while (n > 0) { int r = (int)(n % 36); ts = chars[r] + ts; n /= 36; }
            sb.Append(ts);
            lock (rnd)
            {
                for (int i = 0; i < 3; i++) sb.Append(chars[rnd.Next(chars.Length)]);
            }
            return sb.ToString();
        }

        private static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds;
        }

        private static void CleanupTmp()
        {
            try
            {
                if (!Directory.Exists(tmpDir)) return;
                foreach (string d in Directory.GetDirectories(tmpDir))
                {
                    try { Directory.Delete(d, true); } catch { }
                }
                foreach (string f in Directory.GetFiles(tmpDir))
                {
                    try { File.Delete(f); } catch { }
                }
            }
            catch { }
        }

        /* Durée d'un fichier importé, lue dans l'en-tête par ffmpeg (sans ffprobe) ; 0 si indisponible. */
        private static double ProbeDuration(string path)
        {
            if (!hasFfmpeg || string.IsNullOrEmpty(ffmpegPath) || string.IsNullOrEmpty(path)) return 0;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(ffmpegPath, "-hide_banner -i " + QuoteArg(path));
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.WorkingDirectory = baseDir;
                psi.RedirectStandardError = true;
                psi.RedirectStandardOutput = true;
                Process p = Process.Start(psi);
                string err = p.StandardError.ReadToEnd();
                string o = p.StandardOutput.ReadToEnd();
                p.WaitForExit(8000);
                try { p.Dispose(); } catch { }
                Match m = DurationRx.Match(err ?? "");
                if (!m.Success) return 0;
                double h = double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture);
                double mn = double.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture);
                double s = double.Parse(m.Groups[3].Value, CultureInfo.InvariantCulture);
                double total = h * 3600 + mn * 60 + s;
                return (total > 0 && total < 86400) ? Math.Round(total, 3) : 0;
            }
            catch { return 0; }
        }

        private static string DetectImageMime(byte[] b)
        {
            if (b == null || b.Length < 4) return null;
            if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "image/jpeg";
            if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return "image/png";
            if (b.Length >= 6 && b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x38) return "image/gif";
            if (b.Length >= 12 && b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50) return "image/webp";
            return null;
        }

        private static string MimeForExt(string ext)
        {
            switch ((ext ?? "").ToLowerInvariant())
            {
                case "mp3": return "audio/mpeg";
                case "m4a": return "audio/mp4";
                case "aac": return "audio/aac";
                case "mp4": return "video/mp4";
                case "m4v": return "video/mp4";
                case "mov": return "video/quicktime";
                case "webm": return "video/webm";
                case "ogg":
                case "oga":
                case "opus": return "audio/ogg";
                case "wav": return "audio/wav";
                case "flac": return "audio/flac";
                default: return "application/octet-stream";
            }
        }

        /* ------------------------------------------------------------------ */
        /* Serveur HTTP minimal sur TcpListener loopback (aucun droit admin)   */
        /* ------------------------------------------------------------------ */

        private class HttpReq
        {
            public string Method = "";
            public string Target = "";
            public string Path = "";
            public Dictionary<string, string> Query = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            public long ContentLength = 0;
            public NetworkStream Stream = null;
        }

        private static void HandleClient(TcpClient client)
        {
            try
            {
                client.NoDelay = true;
                using (client)
                using (NetworkStream ns = client.GetStream())
                {
                    ns.ReadTimeout = 30000;
                    ns.WriteTimeout = 120000;
                    HttpReq req = ReadRequest(ns);
                    if (req == null) return;
                    HandleRequest(ns, req);
                }
            }
            catch (IOException) { /* client parti */ }
            catch (ObjectDisposedException) { }
            catch (Exception ex) { Launcher.Log(baseDir, "[media] requête: " + ex.Message); }
        }

        private static HttpReq ReadRequest(NetworkStream ns)
        {
            MemoryStream ms = new MemoryStream();
            int match = 0;
            byte[] one = new byte[1];
            while (ms.Length < 65536)
            {
                int r = ns.Read(one, 0, 1);
                if (r <= 0) return null;
                ms.WriteByte(one[0]);
                // Détecte la fin des en-têtes (\r\n\r\n).
                long len = ms.Length;
                if (len >= 4)
                {
                    byte[] buf = ms.GetBuffer();
                    if (buf[len - 4] == 13 && buf[len - 3] == 10 && buf[len - 2] == 13 && buf[len - 1] == 10) { match = 1; break; }
                }
            }
            if (match != 1) return null;
            string head = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
            string[] lines = head.Split(new string[] { "\r\n" }, StringSplitOptions.None);
            if (lines.Length == 0) return null;
            string[] rl = lines[0].Split(' ');
            if (rl.Length < 2) return null;
            HttpReq req = new HttpReq();
            req.Method = rl[0].ToUpperInvariant();
            req.Target = rl[1];
            req.Stream = ns;
            for (int i = 1; i < lines.Length; i++)
            {
                string l = lines[i];
                if (l.Length == 0) continue;
                int c = l.IndexOf(':');
                if (c <= 0) continue;
                req.Headers[l.Substring(0, c).Trim().ToLowerInvariant()] = l.Substring(c + 1).Trim();
            }
            string target = req.Target;
            int q = target.IndexOf('?');
            string rawPath = q >= 0 ? target.Substring(0, q) : target;
            string rawQuery = q >= 0 ? target.Substring(q + 1) : "";
            try { req.Path = Uri.UnescapeDataString(rawPath); } catch { req.Path = rawPath; }
            if (req.Path.Length > 1 && req.Path.EndsWith("/")) req.Path = req.Path.TrimEnd('/');
            if (rawQuery.Length > 0)
            {
                foreach (string part in rawQuery.Split('&'))
                {
                    if (part.Length == 0) continue;
                    int eq = part.IndexOf('=');
                    string k = eq >= 0 ? part.Substring(0, eq) : part;
                    string v = eq >= 0 ? part.Substring(eq + 1) : "";
                    try { k = Uri.UnescapeDataString(k.Replace('+', ' ')); } catch { }
                    try { v = Uri.UnescapeDataString(v.Replace('+', ' ')); } catch { }
                    req.Query[k] = v;
                }
            }
            long cl = 0;
            string clv;
            if (req.Headers.TryGetValue("content-length", out clv))
            {
                long.TryParse(clv, NumberStyles.Integer, CultureInfo.InvariantCulture, out cl);
                if (cl < 0) cl = 0;
            }
            req.ContentLength = cl;
            return req;
        }

        private static string Q(HttpReq req, string key)
        {
            string v;
            return req.Query.TryGetValue(key, out v) ? (v ?? "") : "";
        }

        private static bool TokenOk(HttpReq req)
        {
            if (string.IsNullOrEmpty(token)) return false;
            string given = Q(req, "t");
            string h;
            if (string.IsNullOrEmpty(given) && req.Headers.TryGetValue("x-sp-token", out h)) given = h;
            if (given == null) return false;
            if (given.Length != token.Length) return false;
            int diff = 0;
            for (int i = 0; i < token.Length; i++) diff |= (token[i] ^ given[i]);
            return diff == 0;
        }

        private static void SendHead(NetworkStream ns, int status, string mime, long contentLength, string extra)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("HTTP/1.1 ").Append(status).Append(' ').Append(StatusText(status)).Append("\r\n");
            sb.Append("Content-Type: ").Append(mime ?? "application/json; charset=utf-8").Append("\r\n");
            if (status != 204) sb.Append("Content-Length: ").Append(contentLength).Append("\r\n");
            sb.Append("Access-Control-Allow-Origin: *\r\n");
            sb.Append("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\n");
            sb.Append("Access-Control-Allow-Headers: Content-Type, X-SP-Token\r\n");
            sb.Append("Access-Control-Expose-Headers: Content-Range, Accept-Ranges, Content-Length\r\n");
            sb.Append("Access-Control-Allow-Private-Network: true\r\n");
            sb.Append("Access-Control-Max-Age: 600\r\n");
            sb.Append("Cache-Control: no-store\r\n");
            sb.Append("X-Content-Type-Options: nosniff\r\n");
            sb.Append("Connection: close\r\n");
            if (!string.IsNullOrEmpty(extra)) sb.Append(extra);
            sb.Append("\r\n");
            byte[] hb = Encoding.ASCII.GetBytes(sb.ToString());
            ns.Write(hb, 0, hb.Length);
        }

        private static string StatusText(int s)
        {
            switch (s)
            {
                case 200: return "OK";
                case 204: return "No Content";
                case 206: return "Partial Content";
                case 400: return "Bad Request";
                case 403: return "Forbidden";
                case 404: return "Not Found";
                case 405: return "Method Not Allowed";
                case 409: return "Conflict";
                case 411: return "Length Required";
                case 413: return "Payload Too Large";
                case 416: return "Range Not Satisfiable";
                case 502: return "Bad Gateway";
                default: return s >= 500 ? "Internal Server Error" : "Error";
            }
        }

        private static void SendJson(NetworkStream ns, int status, string json)
        {
            byte[] b = Encoding.UTF8.GetBytes(json ?? "{}");
            SendHead(ns, status, "application/json; charset=utf-8", b.Length, null);
            ns.Write(b, 0, b.Length);
        }

        private static void SendError(NetworkStream ns, int status, string message)
        {
            SendJson(ns, status, "{\"ok\":false,\"error\":\"" + J(message) + "\"}");
        }

        private static void SendEmpty(NetworkStream ns, int status)
        {
            SendHead(ns, status, "text/plain", 0, null);
        }

        private static byte[] ReadBody(HttpReq req, int max)
        {
            long len = req.ContentLength;
            if (len <= 0) return new byte[0];
            if (len > max) throw new PayloadTooLargeException();
            byte[] buf = new byte[len];
            int off = 0;
            while (off < len)
            {
                int r = req.Stream.Read(buf, off, (int)len - off);
                if (r <= 0) break;
                off += r;
            }
            if (off == len) return buf;
            byte[] cut = new byte[off];
            Array.Copy(buf, cut, off);
            return cut;
        }

        private class PayloadTooLargeException : Exception { }

        private static void HandleRequest(NetworkStream ns, HttpReq req)
        {
            if (req.Method == "OPTIONS")
            {
                SendEmpty(ns, 204);
                return;
            }
            if (!TokenOk(req))
            {
                SendError(ns, 403, "Jeton local invalide : relance Spotify depuis Spotify Portable.exe.");
                return;
            }
            string m = req.Method, p = req.Path;
            try
            {
                if (m == "GET" && p == "/ping") { HandlePing(ns); return; }
                if (m == "GET" && p == "/library") { HandleLibrary(ns); return; }
                if (m == "POST" && p == "/add-url") { HandleAddUrl(ns, req); return; }
                if (m == "POST" && p == "/import") { HandleImport(ns, req); return; }
                if (m == "POST" && p == "/search") { HandleSearch(ns, req); return; }
                if (m == "GET" && p == "/jobs") { HandleJobs(ns); return; }
                if (m == "POST" && p == "/update-ytdlp") { HandleUpdateYtdlp(ns); return; }
                if (m == "GET" && p == "/latest-release") { HandleLatestRelease(ns); return; }
                if (m == "POST" && p == "/open-folder") { HandleOpenFolder(ns, req); return; }
                if (m == "POST" && p == "/open-url") { HandleOpenUrl(ns, req); return; }
                if (m == "GET" && p == "/cache-size") { HandleCacheSize(ns); return; }
                if (m == "GET" && p == "/discord-voice") { HandleDiscordVoice(ns); return; }
                if (m == "GET" && p == "/lyrics") { HandleLyrics(ns, req); return; }
                if (m == "POST" && p == "/clear-cache") { HandleClearCache(ns); return; }
                if (m == "GET" && p == "/backups") { HandleBackupsList(ns); return; }
                if (m == "POST" && p == "/backup") { HandleBackupPost(ns, req); return; }

                Match mm;
                mm = Regex.Match(p, "^/ytthumb/([A-Za-z0-9_-]{6,20})$");
                if (m == "GET" && mm.Success) { HandleYtThumb(ns, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/job/([a-z0-9]+)$");
                if (m == "GET" && mm.Success) { HandleJob(ns, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/job/([a-z0-9]+)/cancel$");
                if (m == "POST" && mm.Success) { HandleJobCancel(ns, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/media/([a-z0-9]+)$");
                if ((m == "GET" || m == "HEAD") && mm.Success) { HandleMedia(ns, req, mm.Groups[1].Value, m == "HEAD"); return; }
                mm = Regex.Match(p, "^/cover/([a-z0-9]+)$");
                if ((m == "GET" || m == "HEAD") && mm.Success) { HandleCoverGet(ns, mm.Groups[1].Value, m == "HEAD"); return; }
                mm = Regex.Match(p, "^/lyrics/([a-z0-9]+)$");
                if (m == "POST" && mm.Success) { HandleLyricsPost(ns, req, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/track/([a-z0-9]+)/cover$");
                if (m == "POST" && mm.Success) { HandleCoverPost(ns, req, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/track/([a-z0-9]+)$");
                if (m == "POST" && mm.Success) { HandleTrackUpdate(ns, req, mm.Groups[1].Value); return; }
                if (m == "DELETE" && mm.Success) { HandleTrackDelete(ns, mm.Groups[1].Value); return; }

                SendError(ns, 404, "Route inconnue.");
            }
            catch (PayloadTooLargeException)
            {
                SendError(ns, 413, "Contenu trop volumineux.");
            }
            catch (Exception ex)
            {
                Launcher.Log(baseDir, "[media] " + m + " " + p + " : " + ex.Message);
                try { SendError(ns, 500, "Erreur interne du serveur local."); } catch { }
            }
        }

        /* ------------------------------- /ping, /library ------------------------- */

        private static void HandlePing(NetworkStream ns)
        {
            int count, queued = 0;
            lock (libLock) count = library.Count;
            lock (jobsLock)
            {
                foreach (KeyValuePair<string, MediaJob> kv in jobs)
                {
                    if (kv.Value.State == "queued" || kv.Value.State == "running") queued++;
                }
            }
            SendJson(ns, 200, "{\"ok\":true,\"app\":\"Spotify Portable\",\"version\":\"" + ServerVersion + "\",\"server\":\"" + ServerVersion + "\",\"ytdlp\":" + (hasYtdlp ? "true" : "false") +
                ",\"ytdlpVersion\":\"" + J(YtdlpVersion()) + "\",\"ffmpeg\":" + (hasFfmpeg ? "true" : "false") + ",\"count\":" + count + ",\"jobs\":" + queued + "}");
        }

        private static void HandleLibrary(NetworkStream ns)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"ytdlp\":").Append(hasYtdlp ? "true" : "false").Append(",\"ffmpeg\":").Append(hasFfmpeg ? "true" : "false").Append(",\"tracks\":[");
            lock (libLock)
            {
                // La plus récente en premier.
                List<MediaTrack> sorted = new List<MediaTrack>(library);
                sorted.Sort(delegate(MediaTrack a, MediaTrack b) { return b.AddedAt.CompareTo(a.AddedAt); });
                for (int i = 0; i < sorted.Count; i++)
                {
                    if (i > 0) sb.Append(',');
                    sb.Append(TrackJson(sorted[i], true));
                }
            }
            sb.Append("]}");
            SendJson(ns, 200, sb.ToString());
        }

        /* --------------------------------- /import ------------------------------ */

        /* Vide le corps d'une requête refusée avant de répondre : évite un RST TCP qui masquerait l'erreur côté navigateur. */
        private static void DrainBody(HttpReq req, int maxBytes)
        {
            try
            {
                long remain = Math.Min(req.ContentLength, (long)maxBytes);
                byte[] buf = new byte[65536];
                req.Stream.ReadTimeout = 4000;
                while (remain > 0)
                {
                    int r = req.Stream.Read(buf, 0, (int)Math.Min(buf.Length, remain));
                    if (r <= 0) break;
                    remain -= r;
                }
            }
            catch { }
        }

        private static void RejectWithDrain(NetworkStream ns, HttpReq req, int status, string message, int drainMax)
        {
            if (req.ContentLength > 0) DrainBody(req, drainMax);
            SendError(ns, status, message);
        }

        private static void HandleImport(NetworkStream ns, HttpReq req)
        {
            if (req.ContentLength <= 0) { SendError(ns, 411, "Fichier vide."); return; }
            if (req.ContentLength > MaxImportBytes) { RejectWithDrain(ns, req, 413, "Fichier trop lourd (500 Mo maximum).", 8 * 1024 * 1024); return; }

            string filename = Q(req, "filename");
            filename = Path.GetFileName(filename ?? "").Trim();
            string ext = SafeExt(Path.GetExtension(filename));
            if (ext.Length == 0) { RejectWithDrain(ns, req, 400, "Format non reconnu. Formats acceptés : " + string.Join(", ", MediaExts) + ".", 8 * 1024 * 1024); return; }

            string id = NewId("t");
            string tmpPath = Path.Combine(tmpDir, id + ".part");
            string destPath = Path.Combine(filesDir, id + "." + ext);
            long written = 0;
            try
            {
                byte[] buf = new byte[65536];
                using (FileStream fs = new FileStream(tmpPath, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    while (written < req.ContentLength)
                    {
                        int want = (int)Math.Min(buf.Length, req.ContentLength - written);
                        int r = req.Stream.Read(buf, 0, want);
                        if (r <= 0) break;
                        fs.Write(buf, 0, r);
                        written += r;
                    }
                }
                if (written != req.ContentLength)
                {
                    try { File.Delete(tmpPath); } catch { }
                    SendError(ns, 400, "Import interrompu : fichier incomplet.");
                    return;
                }
                File.Move(tmpPath, destPath);
            }
            catch
            {
                try { File.Delete(tmpPath); } catch { }
                try { File.Delete(destPath); } catch { }
                throw;
            }

            // Tags (titre, artiste, pochette) lus dans le fichier : MP3 (ID3v2/ID3v1), M4A/MP4, FLAC.
            AudioTags tags = ReadAudioTags(destPath, ext);
            string title = CleanText(Q(req, "title"), 120);
            if (title.Length == 0) title = tags.Title;
            if (title.Length == 0) title = CleanText(Path.GetFileNameWithoutExtension(filename).Replace('_', ' '), 120);
            if (title.Length == 0) title = "Sans titre";
            string artist = CleanText(Q(req, "artist"), 80);
            if (artist.Length == 0) artist = tags.Artist;
            MediaTrack t = new MediaTrack();
            t.Id = id; t.Title = title; t.Artist = artist;
            t.Kind = (ext == "mp4" || ext == "m4v" || ext == "webm" || ext == "mov") ? "video" : "audio";
            t.Ext = ext; t.File = id + "." + ext; t.Source = "import"; t.SourceUrl = "";
            t.Size = written; t.AddedAt = NowMs(); t.Duration = ProbeDuration(destPath); t.Cover = false; t.CoverAt = 0;
            if (tags.Cover != null)
            {
                try
                {
                    File.WriteAllBytes(Path.Combine(coversDir, id), tags.Cover);
                    t.Cover = true; t.CoverAt = NowMs();
                }
                catch { t.Cover = false; t.CoverAt = 0; }
            }
            lock (libLock) { library.Add(t); SaveLibrary(); }
            Launcher.Log(baseDir, "[media] import " + t.Id + " (" + ext + ", " + written + " o, tags=" + (tags.Title.Length > 0 || tags.Artist.Length > 0) + ", pochette=" + t.Cover + ")");
            SendJson(ns, 200, "{\"ok\":true,\"trackId\":\"" + t.Id + "\",\"track\":" + TrackJson(t, true) + "}");
        }

        /* ------------------------------------------------------------------ */
        /* Lecture des tags audio (sans dépendance externe)                    */
        /* ------------------------------------------------------------------ */

        private static int SyncSafe(byte[] b, int o)
        {
            return ((b[o] & 0x7F) << 21) | ((b[o + 1] & 0x7F) << 14) | ((b[o + 2] & 0x7F) << 7) | (b[o + 3] & 0x7F);
        }

        private static int Be32(byte[] b, int o) { return (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]; }
        private static int Be24(byte[] b, int o) { return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]; }
        private static int Le32(byte[] b, int o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24); }
        private static long Be64(byte[] b, int o) { return ((long)(uint)Be32(b, o) << 32) | (uint)Be32(b, o + 4); }

        private static byte[] ReadFileRange(FileStream fs, long offset, int count)
        {
            if (count <= 0 || offset < 0 || offset >= fs.Length) return new byte[0];
            if (count > fs.Length - offset) count = (int)(fs.Length - offset);
            byte[] buf = new byte[count];
            fs.Seek(offset, SeekOrigin.Begin);
            int off = 0, r;
            while (off < count && (r = fs.Read(buf, off, count - off)) > 0) off += r;
            if (off == count) return buf;
            byte[] cut = new byte[off];
            Array.Copy(buf, cut, off);
            return cut;
        }

        private static string Latin1(byte[] b, int off, int len)
        {
            if (b == null) return "";
            if (off < 0) off = 0;
            if (off + len > b.Length) len = b.Length - off;
            if (len <= 0) return "";
            return Encoding.GetEncoding(28591).GetString(b, off, len);
        }

        private static string DecodeTagText(byte[] d, int start, int end)
        {
            if (d == null || start >= end || start >= d.Length) return "";
            if (end > d.Length) end = d.Length;
            int enc = d[start];
            int pos = start + 1, len = end - pos;
            string s;
            if (enc == 1)
            {
                if (len >= 2 && d[pos] == 0xFF && d[pos + 1] == 0xFE) { pos += 2; len -= 2; s = Encoding.Unicode.GetString(d, pos, len); }
                else if (len >= 2 && d[pos] == 0xFE && d[pos + 1] == 0xFF) { pos += 2; len -= 2; s = Encoding.BigEndianUnicode.GetString(d, pos, len); }
                else s = Encoding.Unicode.GetString(d, pos, len);
            }
            else if (enc == 2) s = Encoding.BigEndianUnicode.GetString(d, pos, len);
            else if (enc == 3) s = Encoding.UTF8.GetString(d, pos, len);
            else s = Latin1(d, pos, len);
            int z = s.IndexOf('\0');
            if (z >= 0) s = s.Substring(0, z);
            return s.Trim();
        }

        /* Paroles non synchronisées ID3v2 (USLT / ULT) : encodage, langue (3 octets), description, texte. */
        private static string DecodeId3Lyrics(byte[] d, int start, int end)
        {
            if (d == null) return "";
            if (end > d.Length) end = d.Length;
            if (start + 4 > end) return "";
            int enc = d[start];
            int pos = SkipEncodedString(d, start + 4, end, enc);
            if (pos >= end) return "";
            string s;
            if (enc == 1)
            {
                if (end - pos >= 2 && d[pos] == 0xFF && d[pos + 1] == 0xFE) s = Encoding.Unicode.GetString(d, pos + 2, end - pos - 2);
                else if (end - pos >= 2 && d[pos] == 0xFE && d[pos + 1] == 0xFF) s = Encoding.BigEndianUnicode.GetString(d, pos + 2, end - pos - 2);
                else s = Encoding.Unicode.GetString(d, pos, end - pos);
            }
            else if (enc == 2) s = Encoding.BigEndianUnicode.GetString(d, pos, end - pos);
            else if (enc == 3) s = Encoding.UTF8.GetString(d, pos, end - pos);
            else s = Latin1(d, pos, end - pos);
            return CleanLyrics(s);
        }

        private static string CleanLyrics(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            s = s.Replace("\r\n", "\n").Replace('\r', '\n').Replace("\0", "");
            s = s.Trim();
            if (s.Length > MaxLyricsBytes) s = s.Substring(0, MaxLyricsBytes);
            return s;
        }

        private static int SkipEncodedString(byte[] d, int pos, int end, int enc)
        {
            if (enc == 1 || enc == 2)
            {
                while (pos + 1 < end)
                {
                    if (d[pos] == 0 && d[pos + 1] == 0) return pos + 2;
                    pos += 2;
                }
                return end;
            }
            while (pos < end && d[pos] != 0) pos++;
            return pos < end ? pos + 1 : end;
        }

        private static byte[] ExtractId3Picture(byte[] d, int start, int end, int major)
        {
            if (start >= end) return null;
            int enc = d[start];
            int pos = start + 1;
            if (major == 2)
            {
                if (pos + 3 > end) return null;
                pos += 3; // format image (JPG/PNG)
                if (pos >= end) return null;
                pos++; // type de pochette
            }
            else
            {
                while (pos < end && d[pos] != 0) pos++; // mime
                pos++;
                if (pos >= end) return null;
                pos++; // type de pochette
            }
            pos = SkipEncodedString(d, pos, end, enc);
            int len = end - pos;
            if (len <= 8 || len > MaxCoverBytes) return null;
            byte[] img = new byte[len];
            Array.Copy(d, pos, img, 0, len);
            return img;
        }

        private static void ReadId3v2(string path, AudioTags tags)
        {
            using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            {
                byte[] head = ReadFileRange(fs, 0, 10);
                if (head.Length < 10 || head[0] != 'I' || head[1] != 'D' || head[2] != '3') return;
                int major = head[3];
                if (major < 2 || major > 4) return;
                int flags = head[5];
                int size = SyncSafe(head, 6);
                if (size <= 0 || size > 24 * 1024 * 1024) return;
                byte[] tag = ReadFileRange(fs, 10, size);
                int off = 0;
                if ((flags & 0x40) != 0)
                {
                    if (major == 3 && tag.Length >= 4) off = 4 + Be32(tag, 0);
                    else if (major == 4 && tag.Length >= 4) off = SyncSafe(tag, 0);
                }
                while (off >= 0 && off < tag.Length)
                {
                    if (tag[off] == 0) break;
                    string id;
                    int fsize, hdr;
                    if (major == 2)
                    {
                        if (off + 6 > tag.Length) break;
                        id = Latin1(tag, off, 3); fsize = Be24(tag, off + 3); hdr = 6;
                    }
                    else
                    {
                        if (off + 10 > tag.Length) break;
                        id = Latin1(tag, off, 4);
                        fsize = major >= 4 ? SyncSafe(tag, off + 4) : Be32(tag, off + 4);
                        hdr = 10;
                    }
                    if (fsize <= 0 || off + hdr + fsize > tag.Length) break;
                    int ds = off + hdr, de = ds + fsize;
                    if ((id == "TIT2" || id == "TT2") && tags.Title.Length == 0) tags.Title = DecodeTagText(tag, ds, de);
                    else if ((id == "TPE1" || id == "TP1") && tags.Artist.Length == 0) tags.Artist = DecodeTagText(tag, ds, de);
                    else if ((id == "TALB" || id == "TAL") && tags.Album.Length == 0) tags.Album = DecodeTagText(tag, ds, de);
                    else if ((id == "APIC" || id == "PIC") && tags.Cover == null) tags.Cover = ExtractId3Picture(tag, ds, de, major);
                    else if ((id == "USLT" || id == "ULT") && tags.Lyrics.Length == 0) tags.Lyrics = DecodeId3Lyrics(tag, ds, de);
                    off = de;
                }
            }
        }

        private static string CleanId3v1Field(byte[] b, int off, int len)
        {
            string s = Latin1(b, off, len);
            int z = s.IndexOf('\0');
            if (z >= 0) s = s.Substring(0, z);
            return s.Trim();
        }

        private static void ReadId3v1(string path, AudioTags tags)
        {
            using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            {
                if (fs.Length < 128) return;
                byte[] b = ReadFileRange(fs, fs.Length - 128, 128);
                if (b.Length < 128 || b[0] != 'T' || b[1] != 'A' || b[2] != 'G') return;
                if (tags.Title.Length == 0) tags.Title = CleanId3v1Field(b, 3, 30);
                if (tags.Artist.Length == 0) tags.Artist = CleanId3v1Field(b, 33, 30);
                if (tags.Album.Length == 0) tags.Album = CleanId3v1Field(b, 63, 30);
            }
        }

        private static bool FindMp4Atom(FileStream fs, long start, long end, string type, out long cs, out long ce)
        {
            cs = 0; ce = 0;
            long pos = start;
            while (pos + 8 <= end)
            {
                byte[] hdr = ReadFileRange(fs, pos, 16);
                if (hdr.Length < 8) return false;
                long size = (uint)Be32(hdr, 0);
                string t = Latin1(hdr, 4, 4);
                int headerLen = 8;
                if (size == 1)
                {
                    if (hdr.Length < 16) return false;
                    size = Be64(hdr, 8);
                    headerLen = 16;
                }
                else if (size == 0) size = end - pos;
                if (size < headerLen || pos + size > end) return false;
                if (t == type)
                {
                    cs = pos + headerLen;
                    ce = Math.Min(end, pos + size);
                    return true;
                }
                pos += size;
            }
            return false;
        }

        private static string ReadMp4DataAtom(FileStream fs, long itemStart, long itemEnd, out byte[] payload, out int dataType)
        {
            payload = null; dataType = 0;
            long ds, de;
            if (!FindMp4Atom(fs, itemStart, itemEnd, "data", out ds, out de)) return "";
            if (de - ds < 8) return "";
            byte[] head = ReadFileRange(fs, ds, 8);
            if (head.Length < 8) return "";
            dataType = Be32(head, 0) & 0xFFFFFF;
            if (de - ds - 8 > MaxCoverBytes) return "";
            payload = ReadFileRange(fs, ds + 8, (int)(de - ds - 8));
            return "ok";
        }

        private static void ReadMp4Tags(string path, AudioTags tags)
        {
            using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            {
                long len = fs.Length;
                long ms, me, us, ue, ns, ne, isx, ie;
                if (!FindMp4Atom(fs, 0, len, "moov", out ms, out me)) return;
                if (!FindMp4Atom(fs, ms, me, "udta", out us, out ue)) return;
                if (!FindMp4Atom(fs, us, ue, "meta", out ns, out ne)) return;
                // « meta » est une FullBox : 4 octets version/drapeaux avant les enfants.
                if (!FindMp4Atom(fs, ns + 4, ne, "ilst", out isx, out ie)) return;
                long pos = isx;
                while (pos + 8 <= ie)
                {
                    byte[] hdr = ReadFileRange(fs, pos, 16);
                    if (hdr.Length < 8) break;
                    long size = (uint)Be32(hdr, 0);
                    string t = Latin1(hdr, 4, 4);
                    int headerLen = 8;
                    if (size == 1) { if (hdr.Length < 16) break; size = Be64(hdr, 8); headerLen = 16; }
                    else if (size == 0) size = ie - pos;
                    if (size < headerLen) break;
                    long itemStart = pos + headerLen, itemEnd = Math.Min(ie, pos + size);
                    long cs, ce;
                    if (FindMp4Atom(fs, itemStart, itemEnd, "data", out cs, out ce) && ce - cs > 8)
                    {
                        if (t == "\u00A9nam" || t == "\u00A9ART" || t == "\u00A9alb" || t == "aART")
                        {
                            byte[] pl = ReadFileRange(fs, cs + 8, (int)Math.Min(ce - cs - 8, 4096));
                            string val = Encoding.UTF8.GetString(pl).Trim();
                            if (t == "\u00A9nam" && tags.Title.Length == 0) tags.Title = val;
                            else if ((t == "\u00A9ART" || t == "aART") && tags.Artist.Length == 0) tags.Artist = val;
                            else if (t == "\u00A9alb" && tags.Album.Length == 0) tags.Album = val;
                        }
                        else if (t == "\u00A9lyr" && tags.Lyrics.Length == 0)
                        {
                            byte[] pl = ReadFileRange(fs, cs + 8, (int)Math.Min(ce - cs - 8, MaxLyricsBytes));
                            tags.Lyrics = CleanLyrics(Encoding.UTF8.GetString(pl));
                        }
                        else if (t == "covr" && tags.Cover == null && ce - cs - 8 <= MaxCoverBytes)
                        {
                            byte[] img = ReadFileRange(fs, cs + 8, (int)(ce - cs - 8));
                            if (img.Length > 8 && DetectImageMime(img) != null) tags.Cover = img;
                        }
                    }
                    pos += size;
                }
            }
        }

        private static void ReadFlacTags(string path, AudioTags tags)
        {
            using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            {
                byte[] magic = ReadFileRange(fs, 0, 4);
                if (magic.Length < 4 || magic[0] != 'f' || magic[1] != 'L' || magic[2] != 'a' || magic[3] != 'C') return;
                long pos = 4;
                for (int guard = 0; guard < 256; guard++)
                {
                    byte[] bh = ReadFileRange(fs, pos, 4);
                    if (bh.Length < 4) break;
                    bool last = (bh[0] & 0x80) != 0;
                    int type = bh[0] & 0x7F;
                    int blen = Be24(bh, 1);
                    pos += 4;
                    if (blen < 0 || pos + blen > fs.Length) break;
                    if (type == 4 && blen <= 4 * 1024 * 1024)
                    {
                        byte[] c = ReadFileRange(fs, pos, blen);
                        int p = 0;
                        if (p + 4 > c.Length) break;
                        int vlen = Le32(c, p); p += 4 + vlen;
                        if (p + 4 > c.Length) break;
                        int count = Le32(c, p); p += 4;
                        for (int i = 0; i < count && p + 4 <= c.Length; i++)
                        {
                            int clen = Le32(c, p); p += 4;
                            if (clen < 0 || p + clen > c.Length) break;
                            string entry = Encoding.UTF8.GetString(c, p, clen);
                            p += clen;
                            int eq = entry.IndexOf('=');
                            if (eq <= 0) continue;
                            string key = entry.Substring(0, eq).Trim().ToUpperInvariant();
                            string val = entry.Substring(eq + 1).Trim();
                            if (key == "TITLE" && tags.Title.Length == 0) tags.Title = val;
                            else if (key == "ARTIST" && tags.Artist.Length == 0) tags.Artist = val;
                            else if (key == "ALBUM" && tags.Album.Length == 0) tags.Album = val;
                            else if ((key == "LYRICS" || key == "UNSYNCEDLYRICS" || key == "UNSYNCED LYRICS") && tags.Lyrics.Length == 0) tags.Lyrics = CleanLyrics(val);
                        }
                    }
                    else if (type == 6 && blen <= MaxCoverBytes + 4096 && blen > 32)
                    {
                        byte[] c = ReadFileRange(fs, pos, blen);
                        int p = 4;
                        if (p + 4 <= c.Length)
                        {
                            int mlen = Be32(c, p); p += 4;
                            if (mlen >= 0 && mlen < 256 && p + mlen <= c.Length)
                            {
                                p += mlen;
                                if (p + 4 <= c.Length)
                                {
                                    int dlen = Be32(c, p); p += 4;
                                    if (dlen >= 0 && p + dlen <= c.Length)
                                    {
                                        p += dlen + 16;
                                        if (p + 4 <= c.Length)
                                        {
                                            int ilen = Be32(c, p); p += 4;
                                            if (ilen > 8 && p + ilen <= c.Length && ilen <= MaxCoverBytes && tags.Cover == null)
                                            {
                                                byte[] img = new byte[ilen];
                                                Array.Copy(c, p, img, 0, ilen);
                                                if (DetectImageMime(img) != null) tags.Cover = img;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    pos += blen;
                    if (last) break;
                }
            }
        }

        private static AudioTags ReadAudioTags(string path, string ext)
        {
            AudioTags tags = new AudioTags();
            ext = (ext ?? "").ToLowerInvariant();
            try
            {
                if (ext == "mp3") { ReadId3v2(path, tags); if (tags.Title.Length == 0 || tags.Artist.Length == 0) ReadId3v1(path, tags); }
                else if (ext == "m4a" || ext == "mp4" || ext == "m4v" || ext == "mov" || ext == "aac") ReadMp4Tags(path, tags);
                else if (ext == "flac") ReadFlacTags(path, tags);
            }
            catch (Exception ex) { Launcher.Log(baseDir, "[media] tags " + Path.GetFileName(path) + ": " + ex.Message); }
            tags.Title = CleanText(tags.Title, 120);
            tags.Artist = CleanText(tags.Artist, 80);
            tags.Album = CleanText(tags.Album, 120);
            if (tags.Cover != null && (tags.Cover.Length == 0 || tags.Cover.Length > MaxCoverBytes || DetectImageMime(tags.Cover) == null)) tags.Cover = null;
            return tags;
        }

        /* ------------------------------- /add-url, jobs -------------------------- */

        private static bool ModeNeedsFfmpeg(string mode)
        {
            return mode == "mp3-192" || mode == "mp3-320" || mode == "mp4-1080";
        }

        private static bool ModeKnown(string mode)
        {
            return mode == "m4a" || mode == "mp3-192" || mode == "mp3-320" || mode == "mp4-360" || mode == "mp4-480" || mode == "mp4-720" || mode == "mp4-1080";
        }

        private static bool IsActiveJob(MediaJob j)
        {
            return j != null && (j.State == "queued" || j.State == "running");
        }

        private static bool HasActiveJobLocked()
        {
            foreach (KeyValuePair<string, MediaJob> kv in jobs) if (IsActiveJob(kv.Value)) return true;
            return false;
        }

        private static void PruneJobsLocked(long now)
        {
            List<string> old = new List<string>();
            foreach (KeyValuePair<string, MediaJob> kv in jobs)
            {
                MediaJob j = kv.Value;
                if (!IsActiveJob(j) && now - j.CreatedAt > 3600000L) old.Add(kv.Key);
            }
            // Garde au maximum 80 tâches terminées (les plus anciennes d'abord).
            if (jobs.Count - old.Count > 80)
            {
                List<MediaJob> finished = new List<MediaJob>();
                foreach (KeyValuePair<string, MediaJob> kv in jobs)
                {
                    if (!IsActiveJob(kv.Value) && !old.Contains(kv.Key)) finished.Add(kv.Value);
                }
                finished.Sort(delegate(MediaJob a, MediaJob b) { return a.Seq.CompareTo(b.Seq); });
                int extra = jobs.Count - old.Count - 80;
                for (int i = 0; i < finished.Count && extra > 0; i++, extra--) old.Add(finished[i].Id);
            }
            foreach (string k in old) jobs.Remove(k);
        }

        /* File d'attente : chaque demande crée une tâche ; un seul worker les exécute dans l'ordre. */
        private static void HandleAddUrl(NetworkStream ns, HttpReq req)
        {
            byte[] body = ReadBody(req, MaxJsonBody);
            Dictionary<string, object> o;
            try { o = MiniJson.Parse(Encoding.UTF8.GetString(body)) as Dictionary<string, object>; }
            catch { SendError(ns, 400, "Requête JSON invalide."); return; }
            if (o == null) { SendError(ns, 400, "Requête JSON invalide."); return; }

            string input = CleanText(MiniJson.Str(o, "input"), 2000);
            string source = MiniJson.Str(o, "source");
            string mode = MiniJson.Str(o, "mode");
            if (mode.Length == 0) mode = "m4a";
            if (!ModeKnown(mode)) { SendError(ns, 400, "Format de téléchargement inconnu."); return; }
            if (input.Length < 2) { SendError(ns, 400, "Colle un lien YouTube ou tape le nom d'un titre."); return; }
            if (!hasYtdlp && source != "search-fallback") { SendError(ns, 400, "yt-dlp.exe est introuvable dans le dossier Bin du projet."); return; }
            if (ModeNeedsFfmpeg(mode) && !hasFfmpeg) { SendError(ns, 400, "ffmpeg est requis pour ce format (MP3 ou vidéo 1080p). Choisis M4A ou MP4 360/480/720p."); return; }

            string ytTarget;
            string realSource;
            if (source == "url")
            {
                Uri uri;
                if (!Uri.TryCreate(input, UriKind.Absolute, out uri) || (uri.Scheme != "http" && uri.Scheme != "https"))
                {
                    SendError(ns, 400, "Lien invalide : seuls les liens http(s) sont acceptés."); return;
                }
                ytTarget = input; realSource = "url";
            }
            else
            {
                // Recherche YouTube du premier résultat (les choix multiples passent par /search puis une URL).
                ytTarget = "ytsearch1:" + CleanText(input, 160);
                realSource = "search";
            }

            MediaJob job = new MediaJob();
            lock (jobsLock)
            {
                long now = NowMs();
                PruneJobsLocked(now);
                job.Id = NewId("j");
                job.State = "queued"; job.Stage = "Dans la file d'attente…"; job.Mode = mode; job.Source = realSource;
                job.Input = input; job.YtdlpTarget = ytTarget;
                job.Playlist = MiniJson.Bool(o, "playlist", false) && realSource == "url";
                job.CustomTitle = CleanText(MiniJson.Str(o, "title"), 120);
                job.CustomArtist = CleanText(MiniJson.Str(o, "artist"), 80);
                job.TargetPlaylist = CleanText(MiniJson.Str(o, "target"), 40);
                job.Target = CleanText(input, 200);
                job.CreatedAt = NowMs();
                job.Seq = ++jobSeq;
                job.WorkDir = Path.Combine(tmpDir, job.Id);
                jobs[job.Id] = job;
            }
            EnsureWorker();
            jobSignal.Set();
            SendJson(ns, 200, "{\"ok\":true,\"jobId\":\"" + job.Id + "\",\"job\":" + JobJson(job) + "}");
        }

        private static void EnsureWorker()
        {
            lock (jobsLock)
            {
                if (workerThread != null && workerThread.IsAlive) return;
                workerThread = new Thread(WorkerLoop);
                workerThread.IsBackground = true;
                workerThread.Name = "sp-media-worker";
                workerThread.Start();
            }
        }

        private static void WorkerLoop()
        {
            while (true)
            {
                MediaJob next = null;
                lock (jobsLock)
                {
                    if (!updatingYtdlp)
                    {
                        long bestSeq = long.MaxValue;
                        foreach (KeyValuePair<string, MediaJob> kv in jobs)
                        {
                            MediaJob j = kv.Value;
                            if (j.State == "queued" && !j.Cancel && j.Seq < bestSeq) { bestSeq = j.Seq; next = j; }
                        }
                    }
                }
                if (next == null)
                {
                    try { jobSignal.WaitOne(1200); } catch { Thread.Sleep(300); }
                    continue;
                }
                RunJob(next);
            }
        }

        private static void SetJob(MediaJob job, string state, double progress, string stage)
        {
            lock (job)
            {
                // Une tâche annulée ne doit jamais repasser en « running » ou « Terminé ».
                if (job.Cancel) return;
                if (state != null) job.State = state;
                if (progress >= 0) job.Progress = Math.Max(0, Math.Min(100, progress));
                if (stage != null) job.Stage = stage;
            }
        }

        private static string JobJson(MediaJob job)
        {
            lock (job)
            {
                StringBuilder sb = new StringBuilder();
                sb.Append("{\"ok\":true,\"id\":\"").Append(J(job.Id)).Append("\"");
                sb.Append(",\"state\":\"").Append(J(job.State)).Append("\"");
                sb.Append(",\"progress\":").Append(job.Progress.ToString("0.#", CultureInfo.InvariantCulture));
                sb.Append(",\"stage\":\"").Append(J(job.Stage)).Append("\"");
                sb.Append(",\"title\":\"").Append(J(job.Title)).Append("\"");
                sb.Append(",\"error\":\"").Append(J(job.Error)).Append("\"");
                sb.Append(",\"target\":\"").Append(J(job.TargetPlaylist)).Append("\"");
                sb.Append(",\"mode\":\"").Append(J(job.Mode)).Append("\"");
                sb.Append(",\"source\":\"").Append(J(job.Source)).Append("\"");
                sb.Append(",\"label\":\"").Append(J(job.Input.Length > 0 ? job.Input : job.Target)).Append("\"");
                sb.Append(",\"createdAt\":").Append(job.CreatedAt);
                sb.Append(",\"seq\":").Append(job.Seq);
                sb.Append(",\"tracks\":[");
                for (int i = 0; i < job.Tracks.Count; i++) { if (i > 0) sb.Append(','); sb.Append('"').Append(J(job.Tracks[i])).Append('"'); }
                sb.Append("]}");
                return sb.ToString();
            }
        }

        private static void HandleJob(NetworkStream ns, string id)
        {
            MediaJob job = null;
            lock (jobsLock) { jobs.TryGetValue(id, out job); }
            if (job == null) { SendError(ns, 404, "Téléchargement introuvable."); return; }
            SendJson(ns, 200, JobJson(job));
        }

        private static void HandleJobs(NetworkStream ns)
        {
            List<MediaJob> active = new List<MediaJob>();
            long now = NowMs();
            lock (jobsLock)
            {
                PruneJobsLocked(now);
                foreach (KeyValuePair<string, MediaJob> kv in jobs) if (IsActiveJob(kv.Value)) active.Add(kv.Value);
            }
            active.Sort(delegate(MediaJob a, MediaJob b) { return a.Seq.CompareTo(b.Seq); });
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"jobs\":[");
            for (int i = 0; i < active.Count; i++)
            {
                if (i > 0) sb.Append(',');
                sb.Append(JobJson(active[i]));
            }
            sb.Append("]}");
            SendJson(ns, 200, sb.ToString());
        }

        private static void HandleJobCancel(NetworkStream ns, string id)
        {
            MediaJob job = null;
            lock (jobsLock) { jobs.TryGetValue(id, out job); }
            if (job == null) { SendError(ns, 404, "Téléchargement introuvable."); return; }
            bool alreadyDone = false;
            Process proc = null;
            lock (job)
            {
                if (job.State == "done" || job.State == "error" || job.State == "cancelled")
                {
                    alreadyDone = true;
                }
                else
                {
                    job.Cancel = true;
                    job.State = "cancelled"; job.Stage = "Annulé"; job.Progress = 0;
                    proc = job.Proc;
                }
            }
            if (alreadyDone) { SendJson(ns, 200, JobJson(job)); return; }
            KillAndWait(proc);
            SendJson(ns, 200, "{\"ok\":true}");
        }

        private static void KillAndWait(Process proc)
        {
            if (proc == null) return;
            // yt-dlp.exe (PyInstaller) lance un processus enfant qui détient les fichiers et les tubes :
            // tuer uniquement le parent laisserait le téléchargement continuer. On tue donc tout l'arbre.
            int pid = 0;
            try { pid = proc.Id; } catch { }
            if (pid > 0)
            {
                try
                {
                    ProcessStartInfo ki = new ProcessStartInfo("taskkill.exe", "/PID " + pid + " /T /F");
                    ki.UseShellExecute = false;
                    ki.CreateNoWindow = true;
                    ki.WindowStyle = ProcessWindowStyle.Hidden;
                    ki.RedirectStandardOutput = true;
                    ki.RedirectStandardError = true;
                    using (Process k = Process.Start(ki))
                    {
                        if (k != null)
                        {
                            try
                            {
                                k.StandardOutput.ReadToEnd();
                                k.StandardError.ReadToEnd();
                                k.WaitForExit(4000);
                            }
                            catch { }
                        }
                    }
                }
                catch { }
            }
            try { if (!proc.HasExited) proc.Kill(); } catch { }
            try { proc.WaitForExit(4000); } catch { }
        }

        private static void ParseYtdlpLine(MediaJob job, string line)
        {
            if (string.IsNullOrEmpty(line)) return;
            Match im = ItemRx.Match(line);
            if (im.Success)
            {
                int idx = 0, cnt = 0;
                int.TryParse(im.Groups[1].Value, out idx);
                int.TryParse(im.Groups[2].Value, out cnt);
                lock (job) { job.PlaylistIndex = idx; job.PlaylistCount = cnt; job.Stage = "Téléchargement " + idx + "/" + cnt + "…"; }
                return;
            }
            if (line.IndexOf("[download] Downloading playlist", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                SetJob(job, null, -1, "Analyse de la playlist…");
                return;
            }
            if (line.IndexOf("[ExtractAudio]", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                SetJob(job, null, 99, "Conversion audio…");
                return;
            }
            if (line.IndexOf("[Merger]", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                SetJob(job, null, 99, "Assemblage vidéo + audio…");
                return;
            }
            if (line.IndexOf("[Metadata]", StringComparison.OrdinalIgnoreCase) >= 0 || line.IndexOf("[ThumbnailsConvertor]", StringComparison.OrdinalIgnoreCase) >= 0 || line.IndexOf("[MoveFiles]", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                SetJob(job, null, 99, "Finalisation…");
                return;
            }
            if (line.IndexOf("[download] Destination:", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                lock (job) { if (job.Progress <= 0) job.Stage = "Téléchargement…"; }
                return;
            }
            if (line.StartsWith("[download]", StringComparison.OrdinalIgnoreCase))
            {
                Match pm = PctRx.Match(line);
                if (pm.Success)
                {
                    double pct;
                    double.TryParse(pm.Groups[1].Value.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out pct);
                    if (pct < 0) pct = 0; if (pct > 100) pct = 100;
                    lock (job)
                    {
                        double overall = pct;
                        if (job.PlaylistCount > 1 && job.PlaylistIndex > 0)
                        {
                            overall = ((job.PlaylistIndex - 1) + pct / 100.0) / job.PlaylistCount * 100.0;
                            job.Stage = "Téléchargement " + job.PlaylistIndex + "/" + job.PlaylistCount + "…";
                        }
                        else job.Stage = "Téléchargement…";
                        if (overall > job.Progress) job.Progress = Math.Min(98, overall * 0.98);
                    }
                }
                return;
            }
            if (line.IndexOf("Extracting", StringComparison.OrdinalIgnoreCase) >= 0 || line.StartsWith("[youtube", StringComparison.OrdinalIgnoreCase) || line.StartsWith("[generic", StringComparison.OrdinalIgnoreCase))
            {
                lock (job) { if (job.Progress <= 0 && job.PlaylistCount <= 1) job.Stage = "Analyse de la vidéo…"; }
            }
        }

        private static void RunJob(MediaJob job)
        {
            try
            {
                if (job.Cancel) { CleanupWork(job); return; }
                SetJob(job, "running", 0, "Préparation…");
                Directory.CreateDirectory(job.WorkDir);
                string outTpl = Path.Combine(job.WorkDir, "%(id)s.%(ext)s");
                List<string> a = new List<string>();
                a.Add("--newline"); a.Add("--progress"); a.Add("--no-color"); a.Add("--no-warnings");
                a.Add("--no-mtime"); a.Add("--write-info-json"); a.Add("--write-thumbnail");
                a.Add("--socket-timeout"); a.Add("20"); a.Add("--retries"); a.Add("3"); a.Add("--fragment-retries"); a.Add("3");
                a.Add(job.Playlist ? "--yes-playlist" : "--no-playlist");
                if (hasFfmpeg && !string.IsNullOrEmpty(ffmpegDir)) { a.Add("--ffmpeg-location"); a.Add(ffmpegDir); }

                string mode = job.Mode;
                if (mode == "mp3-192" || mode == "mp3-320")
                {
                    a.Add("-f"); a.Add("bestaudio/best"); a.Add("-x"); a.Add("--audio-format"); a.Add("mp3");
                    a.Add("--audio-quality"); a.Add(mode == "mp3-320" ? "320K" : "192K");
                }
                else if (mode == "m4a")
                {
                    a.Add("-f"); a.Add("bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio");
                }
                else
                {
                    string h = mode == "mp4-360" ? "360" : (mode == "mp4-480" ? "480" : (mode == "mp4-720" ? "720" : "1080"));
                    if (hasFfmpeg)
                    {
                        a.Add("-f"); a.Add("bestvideo[height<=" + h + "][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a][acodec^=mp4a]/bestvideo[height<=" + h + "][ext=mp4]+bestaudio[ext=m4a]/best[height<=" + h + "][ext=mp4]/best[height<=" + h + "]");
                        a.Add("--merge-output-format"); a.Add("mp4");
                    }
                    else
                    {
                        // Sans ffmpeg : uniquement un fichier progressif (son + image déjà assemblés).
                        a.Add("-f"); a.Add("best[ext=mp4][height<=" + h + "][acodec!=none][vcodec!=none]/best[height<=" + h + "][ext=mp4][acodec!=none][vcodec!=none]/best[height<=" + h + "][acodec!=none][vcodec!=none]");
                    }
                }
                a.Add("-o"); a.Add(outTpl);
                a.Add("--"); a.Add(job.YtdlpTarget);

                ProcessStartInfo psi = new ProcessStartInfo(ytdlpPath, JoinArgs(a));
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.WorkingDirectory = baseDir;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.StandardOutputEncoding = Encoding.UTF8;
                psi.StandardErrorEncoding = Encoding.UTF8;

                StringBuilder errBuf = new StringBuilder();
                object errLock = new object();
                if (job.Cancel) { CleanupWork(job); return; }
                Process proc = new Process();
                proc.StartInfo = psi;
                proc.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e)
                {
                    if (e.Data == null) return;
                    lock (errLock) { if (errBuf.Length < 6000) errBuf.AppendLine(e.Data); }
                };
                proc.Start();
                bool killNow = false;
                lock (job) { job.Proc = proc; if (job.Cancel) killNow = true; }
                if (killNow)
                {
                    KillAndWait(proc);
                    lock (job) { job.State = "cancelled"; job.Stage = "Annulé"; job.Progress = 0; job.Proc = null; }
                    try { proc.Dispose(); } catch { }
                    CleanupWork(job);
                    return;
                }
                try { proc.BeginErrorReadLine(); } catch { }
                string line;
                while ((line = proc.StandardOutput.ReadLine()) != null)
                {
                    if (job.Cancel) break;
                    if (line.StartsWith("ERROR:", StringComparison.OrdinalIgnoreCase))
                    {
                        lock (errLock) { if (errBuf.Length < 6000) errBuf.AppendLine(line); }
                    }
                    ParseYtdlpLine(job, line);
                }
                if (job.Cancel)
                {
                    KillAndWait(proc);
                }
                else
                {
                    proc.WaitForExit();
                }
                int code = 0;
                try { code = proc.ExitCode; } catch { }
                try { proc.Dispose(); } catch { }

                if (job.Cancel)
                {
                    lock (job) { job.State = "cancelled"; job.Stage = "Annulé"; job.Progress = 0; job.Proc = null; }
                    CleanupWork(job);
                    return;
                }
                if (code != 0)
                {
                    string msg = ExtractYtdlpError(errBuf.ToString());
                    lock (job) { job.State = "error"; job.Stage = "Échec"; job.Error = msg.Length > 0 ? msg : ("yt-dlp a échoué (code " + code + ")."); }
                    CleanupWork(job);
                    return;
                }
                SetJob(job, null, 99, "Ajout à la bibliothèque…");
                int added = CollectDownloads(job);
                if (job.Cancel)
                {
                    // Annulation demandée pendant l'ajout : on retire ce qui vient d'être ajouté.
                    List<string> made = new List<string>();
                    lock (job) { made.AddRange(job.Tracks); job.Tracks.Clear(); }
                    for (int i = 0; i < made.Count; i++) RemoveTrackCompletely(made[i]);
                    lock (job) { job.State = "cancelled"; job.Stage = "Annulé"; job.Progress = 0; }
                    CleanupWork(job);
                    return;
                }
                if (added <= 0)
                {
                    lock (job) { job.State = "error"; job.Stage = "Échec"; job.Error = "Aucun fichier audio ou vidéo exploitable n'a été téléchargé."; }
                    CleanupWork(job);
                    return;
                }
                lock (job) { if (!job.Cancel) { job.State = "done"; job.Stage = "Terminé"; job.Progress = 100; } else { job.State = "cancelled"; job.Stage = "Annulé"; job.Progress = 0; } }
                CleanupWork(job);
            }
            catch (Exception ex)
            {
                bool cancelled;
                lock (job) cancelled = job.Cancel;
                if (!cancelled)
                {
                    lock (job) { job.State = "error"; job.Stage = "Échec"; job.Error = "Erreur interne : " + ex.Message; }
                    Launcher.Log(baseDir, "[media] job " + job.Id + ": " + ex);
                }
                CleanupWork(job);
            }
        }

        private static void CleanupWork(MediaJob job)
        {
            lock (job) { job.Proc = null; }
            for (int attempt = 0; attempt < 24; attempt++)
            {
                try
                {
                    if (!Directory.Exists(job.WorkDir)) return;
                    Directory.Delete(job.WorkDir, true);
                    return;
                }
                catch { Thread.Sleep(250); }
            }
            Launcher.Log(baseDir, "[media] dossier temporaire non supprimé : " + job.WorkDir);
        }

        private static string ExtractYtdlpError(string text)
        {
            if (string.IsNullOrEmpty(text)) return "";
            string[] lines = text.Replace("\r", "").Split('\n');
            string best = "";
            for (int i = 0; i < lines.Length; i++)
            {
                string l = lines[i].Trim();
                if (l.Length == 0) continue;
                if (l.StartsWith("ERROR:", StringComparison.OrdinalIgnoreCase)) { best = l; break; }
                if (l.IndexOf("Unsupported URL", StringComparison.OrdinalIgnoreCase) >= 0 || l.IndexOf(" Video unavailable", StringComparison.OrdinalIgnoreCase) >= 0) best = l;
            }
            if (best.Length == 0)
            {
                for (int i = lines.Length - 1; i >= 0; i--) { if (lines[i].Trim().Length > 0) { best = lines[i].Trim(); break; } }
            }
            best = best.Replace("ERROR:", "").Trim();
            if (best.Length > 400) best = best.Substring(0, 400) + "…";
            return best;
        }

        /* Déplace les fichiers téléchargés vers la bibliothèque et crée les fiches. */
        private static int CollectDownloads(MediaJob job)
        {
            if (job.Cancel) return -1;
            string[] files = Directory.GetFiles(job.WorkDir);
            Array.Sort(files, StringComparer.OrdinalIgnoreCase);
            List<string> mediaFiles = new List<string>();
            foreach (string f in files)
            {
                string ext = Path.GetExtension(f).TrimStart('.').ToLowerInvariant();
                if (IsMediaExt(ext)) mediaFiles.Add(f);
            }
            List<MediaTrack> created = new List<MediaTrack>();
            foreach (string f in mediaFiles)
            {
                string ext = Path.GetExtension(f).TrimStart('.').ToLowerInvariant();
                string baseName = Path.GetFileNameWithoutExtension(f);
                Dictionary<string, object> info = null;
                try
                {
                    string infoPath = Path.Combine(job.WorkDir, baseName + ".info.json");
                    if (File.Exists(infoPath)) info = MiniJson.Parse(File.ReadAllText(infoPath, Encoding.UTF8)) as Dictionary<string, object>;
                }
                catch { info = null; }

                string id = NewId("t");
                string dest = Path.Combine(filesDir, id + "." + ext);
                File.Move(f, dest);

                string title = info != null ? CleanText(MiniJson.Str(info, "title"), 120) : "";
                if (title.Length == 0) title = CleanText(baseName, 120);
                if (title.Length == 0) title = "Sans titre";
                string artist = "";
                if (info != null)
                {
                    artist = CleanText(MiniJson.Str(info, "artist"), 80);
                    if (artist.Length == 0) artist = CleanText(MiniJson.Str(info, "creator"), 80);
                    if (artist.Length == 0) artist = CleanText(MiniJson.Str(info, "uploader"), 80);
                    if (artist.Length == 0) artist = CleanText(MiniJson.Str(info, "channel"), 80);
                }
                if (artist.EndsWith(" - Topic", StringComparison.OrdinalIgnoreCase)) artist = artist.Substring(0, artist.Length - 8).Trim();
                double duration = 0;
                string webpage = "";
                if (info != null)
                {
                    object dv;
                    if (info.TryGetValue("duration", out dv)) duration = Math.Max(0, MiniJson.Num(dv, 0));
                    webpage = MiniJson.Str(info, "webpage_url");
                }
                bool isVideo = job.Mode.StartsWith("mp4", StringComparison.OrdinalIgnoreCase) || ext == "mp4" || ext == "m4v" || ext == "mov" || ext == "webm";
                if (job.Mode == "m4a" || job.Mode.StartsWith("mp3", StringComparison.OrdinalIgnoreCase)) isVideo = ext == "mp4" || ext == "m4v" || ext == "mov";

                bool cover = false; long coverAt = 0;
                string thumb = FindThumbnail(job.WorkDir, baseName);
                if (thumb != null)
                {
                    try
                    {
                        byte[] tb = File.ReadAllBytes(thumb);
                        if (tb.Length > 0 && tb.Length <= MaxCoverBytes && DetectImageMime(tb) != null)
                        {
                            string cdest = Path.Combine(coversDir, id);
                            File.WriteAllBytes(cdest, tb);
                            cover = true; coverAt = NowMs();
                        }
                    }
                    catch { cover = false; }
                }

                MediaTrack t = new MediaTrack();
                t.Id = id; t.Title = title; t.Artist = artist; t.Kind = isVideo ? "video" : "audio";
                t.Ext = ext; t.File = id + "." + ext; t.Source = job.Source;
                t.SourceUrl = webpage.Length > 0 ? webpage : (job.Source == "search" ? "" : job.Input);
                t.Cover = cover; t.CoverAt = coverAt; t.Duration = duration;
                try { t.Size = new FileInfo(dest).Length; } catch { t.Size = 0; }
                t.AddedAt = NowMs();
                created.Add(t);
            }

            if (job.Cancel) { DiscardTracks(created); return -1; }
            if (created.Count == 0) return 0;
            // Titre / auteur personnalisés saisis dans le panneau.
            if (created.Count == 1 && job.CustomTitle.Length > 0) created[0].Title = job.CustomTitle;
            if (job.CustomArtist.Length > 0)
            {
                for (int i = 0; i < created.Count; i++) created[i].Artist = job.CustomArtist;
            }
            bool cancelledBeforeCommit = false;
            lock (libLock)
            {
                if (job.Cancel) cancelledBeforeCommit = true;
                else
                {
                    for (int i = 0; i < created.Count; i++) library.Add(created[i]);
                    SaveLibrary();
                }
            }
            if (cancelledBeforeCommit) { DiscardTracks(created); return -1; }
            lock (job)
            {
                for (int i = 0; i < created.Count; i++) job.Tracks.Add(created[i].Id);
                job.Title = created.Count == 1 ? created[0].Title : (created.Count + " titres");
            }
            Launcher.Log(baseDir, "[media] job " + job.Id + " terminé : " + created.Count + " titre(s)");
            return created.Count;
        }

        /* Efface les fichiers de titres créés mais jamais ajoutés à la bibliothèque (annulation). */
        private static void DiscardTracks(List<MediaTrack> created)
        {
            for (int i = 0; i < created.Count; i++)
            {
                MediaTrack t = created[i];
                try { string f = ResolveTrackFile(t); if (f != null && File.Exists(f)) File.Delete(f); } catch { }
                try { string c = Path.Combine(coversDir, t.Id); if (File.Exists(c)) File.Delete(c); } catch { }
                try { string cc = Path.Combine(cacheDir, t.Id + ".mp3"); if (File.Exists(cc)) File.Delete(cc); } catch { }
            }
        }

        /* Retire complètement un titre (bibliothèque + fichiers), utilisé si l'annulation arrive pendant l'ajout. */
        private static void RemoveTrackCompletely(string id)
        {
            string file = null;
            lock (libLock)
            {
                MediaTrack t = null;
                for (int i = 0; i < library.Count; i++) if (library[i].Id == id) { t = library[i]; break; }
                if (t != null) { library.Remove(t); file = ResolveTrackFile(t); SaveLibrary(); }
            }
            try { if (file != null && File.Exists(file)) File.Delete(file); } catch { }
            try { string c = Path.Combine(coversDir, id); if (File.Exists(c)) File.Delete(c); } catch { }
            try { string cc = Path.Combine(cacheDir, id + ".mp3"); if (File.Exists(cc)) File.Delete(cc); } catch { }
            try { string lf = LocalLyricsPath(id); if (File.Exists(lf)) File.Delete(lf); } catch { }
            Launcher.Log(baseDir, "[media] suppression " + id + " (annulation)");
        }

        private static string FindThumbnail(string dir, string baseName)
        {
            for (int i = 0; i < ImageExts.Length; i++)
            {
                string p = Path.Combine(dir, baseName + "." + ImageExts[i]);
                if (File.Exists(p)) return p;
            }
            // Certains sites nomment la vignette avec un suffixe (ex. .thumb.jpg) : on prend la première image du dossier.
            try
            {
                foreach (string f in Directory.GetFiles(dir))
                {
                    string ext = Path.GetExtension(f).TrimStart('.').ToLowerInvariant();
                    if (IsImageExt(ext) && Path.GetFileName(f).StartsWith(baseName, StringComparison.OrdinalIgnoreCase)) return f;
                }
            }
            catch { }
            return null;
        }

        /* ------------------------------- /media, /cover -------------------------- */

        private static bool NeedsAudioProxy(string ext)
        {
            // Le Chromium de Spotify ne décode ni l'AAC ni le H.264 : ces conteneurs sont lus via un cache audio MP3.
            ext = (ext ?? "").ToLowerInvariant();
            return ext == "m4a" || ext == "mp4" || ext == "m4v" || ext == "mov" || ext == "aac";
        }

        /* Produit (une seule fois) une copie MP3 lisible par le lecteur intégré pour les formats AAC/H.264. */
        private static string EnsurePlayableAudio(MediaTrack t, string origPath)
        {
            if (!NeedsAudioProxy(t.Ext)) return origPath;
            if (!hasFfmpeg || string.IsNullOrEmpty(ffmpegPath)) return origPath;
            string cache = Path.Combine(cacheDir, t.Id + ".mp3");
            try { if (File.Exists(cache) && new FileInfo(cache).Length > 1000) return cache; } catch { }
            lock (cacheLock)
            {
                try { if (File.Exists(cache) && new FileInfo(cache).Length > 1000) return cache; } catch { }
                string tmp = Path.Combine(cacheDir, t.Id + ".part.mp3");
                try { if (File.Exists(tmp)) File.Delete(tmp); } catch { }
                try
                {
                    string args = "-hide_banner -loglevel error -y -i " + QuoteArg(origPath) +
                        " -vn -map 0:a:0 -c:a libmp3lame -b:a 192k -f mp3 " + QuoteArg(tmp);
                    ProcessStartInfo psi = new ProcessStartInfo(ffmpegPath, args);
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    psi.WorkingDirectory = baseDir;
                    psi.RedirectStandardError = true;
                    psi.RedirectStandardOutput = true;
                    Process p = Process.Start(psi);
                    string err = p.StandardError.ReadToEnd();
                    string o = p.StandardOutput.ReadToEnd();
                    p.WaitForExit(120000);
                    if (p.ExitCode == 0 && File.Exists(tmp) && new FileInfo(tmp).Length > 1000)
                    {
                        if (File.Exists(cache)) File.Delete(cache);
                        File.Move(tmp, cache);
                        return cache;
                    }
                    Launcher.Log(baseDir, "[media] conversion lecture échouée (" + t.Id + "): " + (err.Length > 300 ? err.Substring(0, 300) : err));
                }
                catch (Exception ex)
                {
                    Launcher.Log(baseDir, "[media] conversion lecture (" + t.Id + "): " + ex.Message);
                }
                try { if (File.Exists(tmp)) File.Delete(tmp); } catch { }
                return origPath;
            }
        }

        private static void HandleMedia(NetworkStream ns, HttpReq req, string id, bool headOnly)
        {
            MediaTrack t = FindTrack(id);
            if (t == null) { SendError(ns, 404, "Morceau introuvable."); return; }
            string path = ResolveTrackFile(t);
            if (path == null) { SendError(ns, 404, "Fichier introuvable."); return; }
            string mime = MimeForExt(t.Ext);
            if (!headOnly)
            {
                string playable = EnsurePlayableAudio(t, path);
                if (playable != path) { path = playable; mime = "audio/mpeg"; }
            }
            ServeFile(ns, req, path, mime, headOnly);
        }

        private static string ResolveTrackFile(MediaTrack t)
        {
            if (t == null) return null;
            string name = SafeFileName(t.File);
            if (name.Length == 0) name = t.Id + "." + t.Ext;
            string p = Path.Combine(filesDir, name);
            return File.Exists(p) ? p : null;
        }

        private static void HandleCoverGet(NetworkStream ns, string id, bool headOnly)
        {
            MediaTrack t = FindTrack(id);
            if (t == null || !t.Cover) { SendError(ns, 404, "Pochette introuvable."); return; }
            string path = Path.Combine(coversDir, t.Id);
            byte[] b;
            try { b = File.ReadAllBytes(path); } catch { SendError(ns, 404, "Pochette introuvable."); return; }
            string mime = DetectImageMime(b) ?? "image/jpeg";
            SendHead(ns, 200, mime, b.Length, null);
            if (!headOnly) ns.Write(b, 0, b.Length);
        }

        private static void ServeFile(NetworkStream ns, HttpReq req, string path, string mime, bool headOnly)
        {
            FileInfo fi = new FileInfo(path);
            long size = fi.Length;
            long start = 0, end = size - 1;
            bool partial = false;
            string range;
            if (req.Headers.TryGetValue("range", out range) && !string.IsNullOrEmpty(range))
            {
                RangeResult rr = ParseRange(range, size);
                if (rr == null)
                {
                    SendHead(ns, 416, "text/plain", 0, "Content-Range: bytes */" + size + "\r\n");
                    return;
                }
                start = rr.Start; end = rr.End; partial = true;
            }
            long len = end >= start ? (end - start + 1) : 0;
            string extra = "Accept-Ranges: bytes\r\n";
            if (partial) extra += "Content-Range: bytes " + start + "-" + end + "/" + size + "\r\n";
            SendHead(ns, partial ? 206 : 200, mime, len, extra);
            if (headOnly || len <= 0) return;
            using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            {
                fs.Seek(start, SeekOrigin.Begin);
                byte[] buf = new byte[65536];
                long remain = len;
                while (remain > 0)
                {
                    int want = (int)Math.Min(buf.Length, remain);
                    int r = fs.Read(buf, 0, want);
                    if (r <= 0) break;
                    ns.Write(buf, 0, r);
                    remain -= r;
                }
            }
        }

        private class RangeResult { public long Start, End; }

        private static RangeResult ParseRange(string header, long size)
        {
            header = header.Trim();
            if (size <= 0) return null;
            if (!header.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) return null;
            string spec = header.Substring(6).Trim();
            int comma = spec.IndexOf(',');
            if (comma >= 0) spec = spec.Substring(0, comma).Trim();
            int dash = spec.IndexOf('-');
            if (dash < 0) return null;
            string a = spec.Substring(0, dash).Trim(), b = spec.Substring(dash + 1).Trim();
            long start, end;
            if (a.Length == 0)
            {
                long suffix;
                if (!long.TryParse(b, NumberStyles.Integer, CultureInfo.InvariantCulture, out suffix) || suffix <= 0) return null;
                start = Math.Max(0, size - suffix);
                end = size - 1;
            }
            else
            {
                if (!long.TryParse(a, NumberStyles.Integer, CultureInfo.InvariantCulture, out start) || start < 0 || start >= size) return null;
                if (b.Length == 0) end = size - 1;
                else if (!long.TryParse(b, NumberStyles.Integer, CultureInfo.InvariantCulture, out end) || end < start) return null;
                if (end >= size) end = size - 1;
            }
            RangeResult r = new RangeResult(); r.Start = start; r.End = end;
            return r;
        }

        /* ------------------------------------------------------------------ */
        /* Recherche YouTube, vignettes, file d'attente                        */
        /* ------------------------------------------------------------------ */

        private static void EnableTls()
        {
            try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch { }
        }

        private static HttpWebRequest NewHttpRequest(string url, int timeoutMs, string method)
        {
            EnableTls();
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = method;
            req.Proxy = null;
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;
            req.UserAgent = "SpotifyPortable/" + ServerVersion + " (+" + ProjectUrl + ")";
            req.KeepAlive = false;
            req.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            req.AllowAutoRedirect = true;
            return req;
        }

        private static string HttpGetString(string url, int timeoutMs, string accept, out int status)
        {
            status = 0;
            HttpWebRequest rq = NewHttpRequest(url, timeoutMs, "GET");
            if (!string.IsNullOrEmpty(accept)) rq.Accept = accept;
            try
            {
                using (HttpWebResponse rs = (HttpWebResponse)rq.GetResponse())
                using (Stream st = rs.GetResponseStream())
                using (StreamReader sr = new StreamReader(st, Encoding.UTF8))
                {
                    status = (int)rs.StatusCode;
                    return sr.ReadToEnd();
                }
            }
            catch (WebException wex)
            {
                try { if (wex.Response != null) status = (int)((HttpWebResponse)wex.Response).StatusCode; } catch { }
                throw;
            }
        }

        private static bool SafeYoutubeId(string v)
        {
            return !string.IsNullOrEmpty(v) && YtIdRx.IsMatch(v);
        }

        private static string ExtractYoutubeId(string url)
        {
            if (string.IsNullOrEmpty(url)) return "";
            Match m = YtUrlIdRx.Match(url);
            return m.Success ? m.Groups[1].Value : "";
        }

        private static string YtdlpVersion()
        {
            if (!hasYtdlp) return "";
            lock (ytdlpLock)
            {
                if (ytdlpVersionAsked) return ytdlpVersion;
                ytdlpVersionAsked = true;
            }
            string ver = "";
            try
            {
                string so, se;
                List<string> a = new List<string>();
                a.Add("--version");
                if (RunYtdlpCapture(a, 15000, out so, out se))
                {
                    string[] lines = so.Replace("\r", "").Split('\n');
                    foreach (string l in lines)
                    {
                        string t = l.Trim();
                        if (t.Length > 0) { ver = t.Length > 40 ? t.Substring(0, 40) : t; break; }
                    }
                }
            }
            catch { }
            lock (ytdlpLock) { ytdlpVersion = ver; }
            return ver;
        }

        private static bool RunYtdlpCapture(List<string> a, int timeoutMs, out string stdout, out string stderr)
        {
            stdout = ""; stderr = "";
            if (!hasYtdlp) return false;
            ProcessStartInfo psi = new ProcessStartInfo(ytdlpPath, JoinArgs(a));
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.WorkingDirectory = baseDir;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;
            StringBuilder outb = new StringBuilder(), errb = new StringBuilder();
            object ol = new object();
            Process proc = new Process();
            proc.StartInfo = psi;
            proc.OutputDataReceived += delegate(object s, DataReceivedEventArgs e)
            {
                if (e.Data == null) return;
                lock (ol) { if (outb.Length < 4 * 1024 * 1024) outb.AppendLine(e.Data); }
            };
            proc.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e)
            {
                if (e.Data == null) return;
                lock (ol) { if (errb.Length < 16384) errb.AppendLine(e.Data); }
            };
            proc.Start();
            try { proc.BeginOutputReadLine(); } catch { }
            try { proc.BeginErrorReadLine(); } catch { }
            bool exited = false;
            try { exited = proc.WaitForExit(timeoutMs); } catch { }
            if (!exited) { KillAndWait(proc); }
            else { try { proc.WaitForExit(); } catch { } }
            int code = -1;
            try { code = proc.ExitCode; } catch { }
            try { proc.Dispose(); } catch { }
            lock (ol) { stdout = outb.ToString(); stderr = errb.ToString(); }
            return exited && code == 0;
        }

        private static List<YtSearchItem> ParseSearchJson(string json, int limit)
        {
            List<YtSearchItem> outList = new List<YtSearchItem>();
            Dictionary<string, object> root = MiniJson.Parse(json) as Dictionary<string, object>;
            if (root == null) return outList;
            object entObj;
            List<object> entries = root.TryGetValue("entries", out entObj) ? entObj as List<object> : null;
            if (entries == null) return outList;
            foreach (object e in entries)
            {
                if (outList.Count >= limit) break;
                Dictionary<string, object> d = e as Dictionary<string, object>;
                if (d == null) continue;
                string id = MiniJson.Str(d, "id");
                if (!SafeYoutubeId(id)) id = ExtractYoutubeId(MiniJson.Str(d, "url"));
                if (!SafeYoutubeId(id)) continue;
                string title = CleanText(MiniJson.Str(d, "title"), 160);
                if (title.Length == 0) continue;
                string channel = CleanText(MiniJson.Str(d, "channel"), 80);
                if (channel.Length == 0) channel = CleanText(MiniJson.Str(d, "uploader"), 80);
                if (channel.Length == 0) channel = CleanText(MiniJson.Str(d, "creator"), 80);
                if (channel.EndsWith(" - Topic", StringComparison.OrdinalIgnoreCase)) channel = channel.Substring(0, channel.Length - 8).Trim();
                double duration = 0;
                object dv;
                if (d.TryGetValue("duration", out dv)) duration = Math.Max(0, MiniJson.Num(dv, 0));
                YtSearchItem it = new YtSearchItem();
                it.Id = id; it.Title = title; it.Channel = channel; it.Duration = Math.Round(duration, 1);
                it.Url = "https://www.youtube.com/watch?v=" + id;
                outList.Add(it);
            }
            return outList;
        }

        private static void HandleSearch(NetworkStream ns, HttpReq req)
        {
            byte[] body = ReadBody(req, MaxJsonBody);
            Dictionary<string, object> o;
            try { o = MiniJson.Parse(Encoding.UTF8.GetString(body)) as Dictionary<string, object>; }
            catch { SendError(ns, 400, "Requête JSON invalide."); return; }
            if (o == null) { SendError(ns, 400, "Requête JSON invalide."); return; }
            string query = CleanText(MiniJson.Str(o, "query"), 160);
            int limit = (int)MiniJson.Num(o.ContainsKey("limit") ? o["limit"] : null, 5);
            if (limit < 1) limit = 1;
            if (limit > 8) limit = 8;
            if (query.Length < 2) { SendError(ns, 400, "Tape au moins 2 caractères à rechercher."); return; }
            if (!hasYtdlp) { SendError(ns, 400, "yt-dlp.exe est introuvable dans le dossier Bin du projet."); return; }

            string key = limit + "|" + query.ToLowerInvariant();
            List<YtSearchItem> items = null;
            lock (searchLock)
            {
                SearchEntry se;
                if (searchCache.TryGetValue(key, out se) && NowMs() - se.At < 600000L) items = se.Items;
            }
            if (items == null)
            {
                List<string> a = new List<string>();
                a.Add("--ignore-config"); a.Add("--no-warnings"); a.Add("--no-color"); a.Add("--flat-playlist"); a.Add("--skip-download");
                a.Add("--dump-single-json"); a.Add("--socket-timeout"); a.Add("15");
                a.Add("--"); a.Add("ytsearch" + limit + ":" + query);
                string so, se2;
                bool ok = RunYtdlpCapture(a, 40000, out so, out se2);
                if (!ok)
                {
                    string msg = ExtractYtdlpError(se2);
                    SendError(ns, 502, "Recherche YouTube impossible" + (msg.Length > 0 ? " : " + msg : " (vérifie la connexion)."));
                    return;
                }
                try { items = ParseSearchJson(so, limit); }
                catch { SendError(ns, 502, "Réponse YouTube illisible."); return; }
                lock (searchLock)
                {
                    if (searchCache.Count > 60) searchCache.Clear();
                    SearchEntry se3 = new SearchEntry(); se3.Items = items; se3.At = NowMs();
                    searchCache[key] = se3;
                }
            }
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"query\":\"").Append(J(query)).Append("\",\"results\":[");
            for (int i = 0; i < items.Count; i++)
            {
                if (i > 0) sb.Append(',');
                YtSearchItem it = items[i];
                sb.Append("{\"id\":\"").Append(J(it.Id)).Append("\",\"title\":\"").Append(J(it.Title)).Append("\",\"channel\":\"").Append(J(it.Channel));
                sb.Append("\",\"duration\":").Append(it.Duration.ToString("0.###", CultureInfo.InvariantCulture));
                sb.Append(",\"url\":\"").Append(J(it.Url)).Append("\",\"thumb\":\"/ytthumb/").Append(J(it.Id)).Append("\"}");
            }
            sb.Append("]}");
            SendJson(ns, 200, sb.ToString());
        }

        private static void HandleYtThumb(NetworkStream ns, string id)
        {
            if (!SafeYoutubeId(id)) { SendError(ns, 404, "Vignette introuvable."); return; }
            ThumbEntry te = null;
            lock (thumbLock)
            {
                ThumbEntry found;
                if (thumbCache.TryGetValue(id, out found) && NowMs() - found.At < 6 * 3600 * 1000L) te = found;
            }
            if (te == null)
            {
                string[] urls = new string[] { "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg", "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" };
                foreach (string u in urls)
                {
                    try
                    {
                        HttpWebRequest rq = NewHttpRequest(u, 6000, "GET");
                        using (HttpWebResponse rs = (HttpWebResponse)rq.GetResponse())
                        using (Stream st = rs.GetResponseStream())
                        using (MemoryStream ms = new MemoryStream())
                        {
                            byte[] buf = new byte[8192];
                            int r, total = 0;
                            while ((r = st.Read(buf, 0, buf.Length)) > 0)
                            {
                                total += r;
                                if (total > 2 * 1024 * 1024) break;
                                ms.Write(buf, 0, r);
                            }
                            byte[] data = ms.ToArray();
                            string mime = DetectImageMime(data);
                            if (mime != null && data.Length > 500)
                            {
                                te = new ThumbEntry(); te.Data = data; te.Mime = mime; te.At = NowMs();
                                break;
                            }
                        }
                    }
                    catch { }
                }
                if (te != null)
                {
                    lock (thumbLock)
                    {
                        if (thumbCache.Count > 80) thumbCache.Clear();
                        thumbCache[id] = te;
                    }
                }
            }
            if (te == null) { SendError(ns, 404, "Vignette indisponible."); return; }
            SendHead(ns, 200, te.Mime, te.Data.Length, null);
            ns.Write(te.Data, 0, te.Data.Length);
        }

        /* ------------------------------------------------------------------ */
        /* Mise à jour yt-dlp, vérificateur de version du portable            */
        /* ------------------------------------------------------------------ */

        private static int CompareVersions(string a, string b)
        {
            int[] pa = VersionParts(a), pb = VersionParts(b);
            int n = Math.Max(pa.Length, pb.Length);
            for (int i = 0; i < n; i++)
            {
                int x = i < pa.Length ? pa[i] : 0, y = i < pb.Length ? pb[i] : 0;
                if (x != y) return x < y ? -1 : 1;
            }
            return 0;
        }

        private static int[] VersionParts(string v)
        {
            v = (v ?? "").Trim().TrimStart('v', 'V');
            List<int> parts = new List<int>();
            int cur = 0; bool has = false;
            for (int i = 0; i < v.Length; i++)
            {
                char c = v[i];
                if (c >= '0' && c <= '9') { cur = cur * 10 + (c - '0'); has = true; }
                else if (has) { parts.Add(cur); cur = 0; has = false; }
            }
            if (has) parts.Add(cur);
            if (parts.Count == 0) parts.Add(0);
            return parts.ToArray();
        }

        private static string NormalizeVersionTag(string tag)
        {
            tag = (tag ?? "").Trim().TrimStart('v', 'V');
            return tag.Length > 24 ? tag.Substring(0, 24) : tag;
        }

        private static void HandleUpdateYtdlp(NetworkStream ns)
        {
            lock (updateLock)
            {
                bool busy = false;
                lock (jobsLock)
                {
                    if (HasActiveJobLocked()) busy = true;
                    else updatingYtdlp = true;
                }
                if (busy) { SendError(ns, 409, "Des téléchargements sont en cours : attends qu'ils se terminent pour mettre à jour yt-dlp."); return; }
                string newPath = Path.Combine(baseDir, @"Bin\yt-dlp.new.exe");
                string prevPath = Path.Combine(baseDir, @"Bin\yt-dlp.previous.exe");
                try
                {
                    try { Directory.CreateDirectory(Path.GetDirectoryName(ytdlpPath)); } catch { }
                    string url = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe";
                    try
                    {
                        int status;
                        string api = HttpGetString("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest", 15000, "application/vnd.github+json", out status);
                        Dictionary<string, object> root = MiniJson.Parse(api) as Dictionary<string, object>;
                        object assetsObj;
                        List<object> assets = (root != null && root.TryGetValue("assets", out assetsObj)) ? assetsObj as List<object> : null;
                        if (assets != null)
                        {
                            foreach (object ao in assets)
                            {
                                Dictionary<string, object> ad = ao as Dictionary<string, object>;
                                if (ad == null) continue;
                                if (MiniJson.Str(ad, "name") == "yt-dlp.exe")
                                {
                                    string bu = MiniJson.Str(ad, "browser_download_url");
                                    if (bu.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) url = bu;
                                    break;
                                }
                            }
                        }
                    }
                    catch { /* API indisponible : on tente le lien direct de la dernière release */ }

                    if (File.Exists(newPath)) File.Delete(newPath);
                    HttpWebRequest rq = NewHttpRequest(url, 90000, "GET");
                    using (HttpWebResponse rs = (HttpWebResponse)rq.GetResponse())
                    using (Stream st = rs.GetResponseStream())
                    using (FileStream fs = new FileStream(newPath, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        byte[] buf = new byte[65536];
                        int r;
                        while ((r = st.Read(buf, 0, buf.Length)) > 0) fs.Write(buf, 0, r);
                    }
                    long size = new FileInfo(newPath).Length;
                    if (size < 5 * 1024 * 1024) { try { File.Delete(newPath); } catch { } SendError(ns, 502, "Téléchargement incomplet : yt-dlp n'a pas été modifié."); return; }
                    byte[] magic = new byte[2];
                    using (FileStream chk = File.OpenRead(newPath)) { chk.Read(magic, 0, 2); }
                    if (magic[0] != 'M' || magic[1] != 'Z') { try { File.Delete(newPath); } catch { } SendError(ns, 502, "Le fichier téléchargé n'est pas un exécutable valide : yt-dlp n'a pas été modifié."); return; }

                    // Vérifie que le nouvel exécutable démarre avant de remplacer l'ancien.
                    string version = "";
                    try
                    {
                        ProcessStartInfo psi = new ProcessStartInfo(newPath, "--version");
                        psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.WindowStyle = ProcessWindowStyle.Hidden;
                        psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.WorkingDirectory = baseDir;
                        using (Process pv = Process.Start(psi))
                        {
                            string so = pv.StandardOutput.ReadToEnd();
                            pv.WaitForExit(20000);
                            try { if (!pv.HasExited) pv.Kill(); } catch { }
                            string[] lines = so.Replace("\r", "").Split('\n');
                            foreach (string l in lines) { string t = l.Trim(); if (t.Length > 0) { version = t.Length > 40 ? t.Substring(0, 40) : t; break; } }
                        }
                    }
                    catch { }
                    if (version.Length == 0) { try { File.Delete(newPath); } catch { } SendError(ns, 502, "Le nouveau yt-dlp ne répond pas : l'ancienne version est conservée."); return; }

                    if (File.Exists(ytdlpPath))
                    {
                        try { if (File.Exists(prevPath)) File.Delete(prevPath); } catch { }
                        try { File.Move(ytdlpPath, prevPath); } catch { }
                    }
                    File.Move(newPath, ytdlpPath);
                    hasYtdlp = true;
                    lock (ytdlpLock) { ytdlpVersion = version; ytdlpVersionAsked = true; }
                    Launcher.Log(baseDir, "[media] yt-dlp mis à jour : " + version + " (" + size + " o)");
                    SendJson(ns, 200, "{\"ok\":true,\"version\":\"" + J(version) + "\",\"size\":" + size + "}");
                }
                catch (Exception ex)
                {
                    try { if (File.Exists(newPath)) File.Delete(newPath); } catch { }
                    Launcher.Log(baseDir, "[media] mise à jour yt-dlp: " + ex.Message);
                    SendError(ns, 502, "Mise à jour de yt-dlp impossible : " + ex.Message);
                }
                finally
                {
                    lock (jobsLock) { updatingYtdlp = false; }
                    jobSignal.Set();
                }
            }
        }

        private static void HandleLatestRelease(NetworkStream ns)
        {
            try
            {
                string cached = null;
                lock (releaseLock)
                {
                    if (releaseCacheJson.Length > 0 && NowMs() - releaseCacheAt < 300000L) cached = releaseCacheJson;
                }
                if (cached == null)
                {
                    int status;
                    string txt = HttpGetString(ReleasesApi, 15000, "application/vnd.github+json", out status);
                    Dictionary<string, object> root = MiniJson.Parse(txt) as Dictionary<string, object>;
                    if (root == null) throw new FormatException("réponse GitHub illisible");
                    string tag = MiniJson.Str(root, "tag_name");
                    string latest = NormalizeVersionTag(tag);
                    if (latest.Length == 0) latest = "0.0.0";
                    string name = CleanText(MiniJson.Str(root, "name"), 120);
                    string url = MiniJson.Str(root, "html_url");
                    if (!url.StartsWith("https://github.com/Code80123/spotify-portable", StringComparison.OrdinalIgnoreCase)) url = ProjectUrl + "/releases";
                    string published = CleanText(MiniJson.Str(root, "published_at"), 40);
                    string notes = MiniJson.Str(root, "body");
                    if (notes.Length > 6000) notes = notes.Substring(0, 6000) + "…";
                    StringBuilder sb = new StringBuilder();
                    sb.Append("{\"ok\":true,\"tag\":\"").Append(J(tag)).Append("\",\"latest\":\"").Append(J(latest)).Append("\",\"current\":\"").Append(J(ServerVersion));
                    sb.Append("\",\"updateAvailable\":").Append(CompareVersions(latest, ServerVersion) > 0 ? "true" : "false");
                    sb.Append(",\"name\":\"").Append(J(name)).Append("\",\"url\":\"").Append(J(url)).Append("\",\"publishedAt\":\"").Append(J(published));
                    sb.Append("\",\"notes\":\"").Append(J(notes)).Append("\",\"assets\":[");
                    object assetsObj;
                    List<object> assets = root.TryGetValue("assets", out assetsObj) ? assetsObj as List<object> : null;
                    int n = 0;
                    if (assets != null)
                    {
                        foreach (object ao in assets)
                        {
                            Dictionary<string, object> ad = ao as Dictionary<string, object>;
                            if (ad == null) continue;
                            string an = CleanText(MiniJson.Str(ad, "name"), 120);
                            string au = MiniJson.Str(ad, "browser_download_url");
                            if (an.Length == 0 || !au.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) continue;
                            double asz = MiniJson.Num(ad.ContainsKey("size") ? ad["size"] : null, 0);
                            if (n > 0) sb.Append(',');
                            sb.Append("{\"name\":\"").Append(J(an)).Append("\",\"size\":").Append((long)asz).Append(",\"url\":\"").Append(J(au)).Append("\"}");
                            n++;
                        }
                    }
                    sb.Append("]}");
                    cached = sb.ToString();
                    lock (releaseLock) { releaseCacheJson = cached; releaseCacheAt = NowMs(); }
                }
                SendJson(ns, 200, cached);
            }
            catch (Exception ex)
            {
                Launcher.Log(baseDir, "[media] vérification version: " + ex.Message);
                SendError(ns, 502, "Impossible de vérifier les mises à jour (GitHub injoignable : pas de connexion ?).");
            }
        }

        /* ------------------------------------------------------------------ */
        /* Entretien : dossier, cache, sauvegardes automatiques, liens        */
        /* ------------------------------------------------------------------ */

        private static void HandleOpenFolder(NetworkStream ns, HttpReq req)
        {
            string which = Q(req, "which");
            string dir;
            if (which == "music") dir = musicDir;
            else if (which == "backups") dir = backupsDir;
            else if (which == "cache") dir = Path.Combine(baseDir, @"Data\Cache");
            else if (which == "bin") dir = Path.Combine(baseDir, "Bin");
            else if (which == "data") dir = Path.Combine(baseDir, "Data");
            else dir = baseDir;
            try
            {
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                Process.Start("explorer.exe", QuoteArg(dir));
                SendJson(ns, 200, "{\"ok\":true,\"path\":\"" + J(dir) + "\"}");
            }
            catch (Exception ex) { SendError(ns, 500, "Impossible d'ouvrir le dossier : " + ex.Message); }
        }

        private static void HandleOpenUrl(NetworkStream ns, HttpReq req)
        {
            byte[] body = ReadBody(req, MaxJsonBody);
            Dictionary<string, object> o;
            try { o = MiniJson.Parse(Encoding.UTF8.GetString(body)) as Dictionary<string, object>; }
            catch { SendError(ns, 400, "Requête JSON invalide."); return; }
            string url = o != null ? MiniJson.Str(o, "url") : "";
            if (!url.StartsWith(ProjectUrl, StringComparison.OrdinalIgnoreCase)) { SendError(ns, 400, "Lien non autorisé."); return; }
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(url);
                psi.UseShellExecute = true;
                Process.Start(psi);
                SendJson(ns, 200, "{\"ok\":true}");
            }
            catch (Exception ex) { SendError(ns, 500, "Impossible d'ouvrir le navigateur : " + ex.Message); }
        }

        private static long DirSizeSafe(string dir)
        {
            long total = 0;
            try
            {
                foreach (string f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories)) { try { total += new FileInfo(f).Length; } catch { } }
            }
            catch { }
            return total;
        }

        private static long MeasureSafeCache(string cacheRoot)
        {
            long total = 0;
            if (!Directory.Exists(cacheRoot)) return 0;
            foreach (string name in CacheDirNames)
            {
                string p = Path.Combine(cacheRoot, name);
                if (Directory.Exists(p)) total += DirSizeSafe(p);
                string p2 = Path.Combine(Path.Combine(cacheRoot, "Default"), name);
                if (Directory.Exists(p2)) total += DirSizeSafe(p2);
            }
            return total;
        }

        private static void DeleteCacheDirSafe(string dir)
        {
            try { if (Directory.Exists(dir)) Directory.Delete(dir, true); } catch { }
        }

        /* ------------------------------- /discord-voice -------------------------- */
        /* Indique si une application Discord utilise actuellement le microphone (appel vocal en cours). */
        private static void HandleDiscordVoice(NetworkStream ns)
        {
            List<string> apps = DiscordMicUsers();
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"active\":").Append(apps.Count > 0 ? "true" : "false").Append(",\"apps\":[");
            for (int i = 0; i < apps.Count; i++) { if (i > 0) sb.Append(','); sb.Append('"').Append(J(apps[i])).Append('"'); }
            sb.Append("]}");
            SendJson(ns, 200, sb.ToString());
        }

        private static List<string> DiscordMicUsers()
        {
            List<string> result = new List<string>();
            string[] roots = new string[]
            {
                @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged",
                @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\Packaged"
            };
            foreach (string root in roots)
            {
                try
                {
                    using (Microsoft.Win32.RegistryKey key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(root))
                    {
                        if (key == null) continue;
                        string[] names = key.GetSubKeyNames();
                        for (int i = 0; i < names.Length; i++)
                        {
                            string name = names[i];
                            if (name.IndexOf("discord", StringComparison.OrdinalIgnoreCase) < 0) continue;
                            try
                            {
                                using (Microsoft.Win32.RegistryKey sub = key.OpenSubKey(name))
                                {
                                    if (sub == null) continue;
                                    object startObj = sub.GetValue("LastUsedTimeStart");
                                    object stopObj = sub.GetValue("LastUsedTimeStop");
                                    if (startObj == null || stopObj == null) continue;
                                    long start = Convert.ToInt64(startObj);
                                    long stop = Convert.ToInt64(stopObj);
                                    if (start <= 0 || stop != 0) continue;
                                    string label = name;
                                    int hash = label.LastIndexOf('#');
                                    if (hash >= 0 && hash + 1 < label.Length) label = label.Substring(hash + 1);
                                    // Un processus mort peut laisser LastUsedTimeStop à 0 : on vérifie que l'exe tourne encore.
                                    if (label.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                                    {
                                        bool running = false;
                                        try { running = Process.GetProcessesByName(label.Substring(0, label.Length - 4)).Length > 0; } catch { running = true; }
                                        if (!running) continue;
                                    }
                                    if (!result.Contains(label)) result.Add(label);
                                }
                            }
                            catch { }
                        }
                    }
                }
                catch { }
            }
            return result;
        }

        /* ------------------------------- /lyrics -------------------------------- */
        /* Paroles : fichier importé pour le morceau (.lrc/.txt), tags du fichier, puis LRCLIB (cache Data\Lyrics). */

        private static string LocalLyricsPath(string id) { return Path.Combine(lyricsDir, id + ".lrc"); }

        private static string ReadLyricsFileSafe(string path)
        {
            try
            {
                FileInfo fi = new FileInfo(path);
                if (!fi.Exists || fi.Length <= 0) return "";
                int len = (int)Math.Min(fi.Length, (long)MaxLyricsBytes);
                byte[] b = new byte[len];
                using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                {
                    int off = 0, r;
                    while (off < len && (r = fs.Read(b, off, len - off)) > 0) off += r;
                    if (off < len) { byte[] cut = new byte[off]; Array.Copy(b, cut, off); b = cut; }
                }
                string txt = Encoding.UTF8.GetString(b);
                if (txt.Length > 0 && txt[0] == '\uFEFF') txt = txt.Substring(1);
                return CleanLyrics(txt);
            }
            catch { return ""; }
        }

        private static string NormalizeLoose(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            string d;
            try { d = s.Normalize(NormalizationForm.FormD); } catch { d = s; }
            StringBuilder sb = new StringBuilder();
            bool sp = false;
            for (int i = 0; i < d.Length; i++)
            {
                char c = d[i];
                try { if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue; } catch { }
                if (c >= 'a' && c <= 'z') { sb.Append(c); sp = false; }
                else if (c >= 'A' && c <= 'Z') { sb.Append((char)(c + 32)); sp = false; }
                else if (c >= '0' && c <= '9') { sb.Append(c); sp = false; }
                else if (!sp && sb.Length > 0) { sb.Append(' '); sp = true; }
            }
            return sb.ToString().Trim();
        }

        private static string StripTitleExtras(string title)
        {
            if (string.IsNullOrEmpty(title)) return "";
            string s = Regex.Replace(title, @"\s*[\(\[\{][^\)\]\}]*[\)\]\}]", " ");
            s = Regex.Replace(s, @"\s+", " ").Trim();
            return s.Length > 0 ? s : title;
        }

        private static string FirstArtist(string artist)
        {
            if (string.IsNullOrEmpty(artist)) return "";
            string[] parts = Regex.Split(artist, @"\s*(?:,|;|/|&|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*", RegexOptions.IgnoreCase);
            foreach (string p in parts) { string t = p.Trim(); if (t.Length > 0) return t; }
            return artist.Trim();
        }

        private static string LyricsCacheKey(string title, string artist, double duration)
        {
            int dur = duration > 0 ? (int)Math.Round(duration) : 0;
            return ShortHash(NormalizeLoose(title) + "|" + NormalizeLoose(artist) + "|" + dur.ToString(CultureInfo.InvariantCulture));
        }

        private static void LoadLyricsCache()
        {
            lock (lyricsCacheLock)
            {
                if (lyricsCacheLoaded) return;
                lyricsCacheLoaded = true;
                try
                {
                    string p = Path.Combine(lyricsCacheDir, "cache.json");
                    if (File.Exists(p))
                    {
                        Dictionary<string, object> root = MiniJson.Parse(File.ReadAllText(p, Encoding.UTF8)) as Dictionary<string, object>;
                        if (root != null)
                        {
                            foreach (KeyValuePair<string, object> kv in root)
                            {
                                Dictionary<string, object> e = kv.Value as Dictionary<string, object>;
                                if (e == null) continue;
                                // Anciennes entrées « introuvable » d'avant les sources de secours : ignorées pour relancer la recherche.
                                if (!MiniJson.Bool(e, "found", false) && MiniJson.Str(e, "source").Length == 0) continue;
                                lyricsCache[kv.Key] = e;
                            }
                        }
                    }
                }
                catch { }
            }
        }

        /* Appelé sous lyricsCacheLock. */
        private static void SaveLyricsCache()
        {
            try
            {
                Directory.CreateDirectory(lyricsCacheDir);
                StringBuilder sb = new StringBuilder();
                sb.Append('{');
                bool first = true;
                foreach (KeyValuePair<string, Dictionary<string, object>> kv in lyricsCache)
                {
                    Dictionary<string, object> e = kv.Value;
                    if (!first) sb.Append(',');
                    first = false;
                    sb.Append('"').Append(J(kv.Key)).Append("\":{");
                    sb.Append("\"at\":").Append((long)MiniJson.Num(e.ContainsKey("at") ? e["at"] : null, 0));
                    sb.Append(",\"found\":").Append(MiniJson.Bool(e, "found", false) ? "true" : "false");
                    sb.Append(",\"instrumental\":").Append(MiniJson.Bool(e, "instrumental", false) ? "true" : "false");
                    sb.Append(",\"title\":\"").Append(J(MiniJson.Str(e, "title"))).Append('"');
                    sb.Append(",\"artist\":\"").Append(J(MiniJson.Str(e, "artist"))).Append('"');
                    sb.Append(",\"album\":\"").Append(J(MiniJson.Str(e, "album"))).Append('"');
                    sb.Append(",\"duration\":").Append(MiniJson.Num(e.ContainsKey("duration") ? e["duration"] : null, 0).ToString("0.###", CultureInfo.InvariantCulture));
                    sb.Append(",\"source\":\"").Append(J(MiniJson.Str(e, "source"))).Append('"');
                    sb.Append(",\"synced\":\"").Append(J(MiniJson.Str(e, "synced"))).Append('"');
                    sb.Append(",\"plain\":\"").Append(J(MiniJson.Str(e, "plain"))).Append("\"}");
                }
                sb.Append('}');
                string p = Path.Combine(lyricsCacheDir, "cache.json");
                File.WriteAllText(p + ".tmp", sb.ToString(), new UTF8Encoding(false));
                if (File.Exists(p)) File.Delete(p);
                File.Move(p + ".tmp", p);
            }
            catch { }
        }

        private static bool LyricsCacheLookup(string key, out Dictionary<string, object> entry, out bool fresh)
        {
            entry = null; fresh = false;
            LoadLyricsCache();
            lock (lyricsCacheLock)
            {
                if (!lyricsCache.TryGetValue(key, out entry) || entry == null) return false;
                long at = (long)MiniJson.Num(entry.ContainsKey("at") ? entry["at"] : null, 0);
                bool found = MiniJson.Bool(entry, "found", false);
                long ttl = found ? 30L * 24 * 3600 * 1000 : 24L * 3600 * 1000;
                fresh = NowMs() - at < ttl;
                return true;
            }
        }

        private static void LyricsCachePut(string key, bool found, bool instrumental, string title, string artist, string album, double duration, string synced, string plain, string source)
        {
            LoadLyricsCache();
            lock (lyricsCacheLock)
            {
                Dictionary<string, object> e = new Dictionary<string, object>();
                e["at"] = (double)NowMs();
                e["found"] = found;
                e["instrumental"] = instrumental;
                e["title"] = title ?? "";
                e["artist"] = artist ?? "";
                e["album"] = album ?? "";
                e["duration"] = duration;
                e["source"] = source ?? "";
                e["synced"] = synced ?? "";
                e["plain"] = plain ?? "";
                lyricsCache[key] = e;
                if (lyricsCache.Count > 500)
                {
                    List<KeyValuePair<string, long>> all = new List<KeyValuePair<string, long>>();
                    foreach (KeyValuePair<string, Dictionary<string, object>> kv in lyricsCache) all.Add(new KeyValuePair<string, long>(kv.Key, (long)MiniJson.Num(kv.Value.ContainsKey("at") ? kv.Value["at"] : null, 0)));
                    all.Sort(delegate(KeyValuePair<string, long> a, KeyValuePair<string, long> b) { return a.Value.CompareTo(b.Value); });
                    for (int i = 0; i < 100 && i < all.Count; i++) lyricsCache.Remove(all[i].Key);
                }
                SaveLyricsCache();
            }
        }

        private static string HttpTryGetString(string url, int timeoutMs, out int status)
        {
            try { return HttpGetString(url, timeoutMs, "application/json", out status); }
            catch (WebException wex)
            {
                status = 0;
                HttpWebResponse rs = wex.Response as HttpWebResponse;
                if (rs != null) { status = (int)rs.StatusCode; try { rs.Close(); } catch { } }
                return null;
            }
            catch { status = 0; return null; }
        }

        /* Transforme un enregistrement LRCLIB en résultat interne (null si aucune parole exploitable). */
        private static Dictionary<string, object> LrclibPick(Dictionary<string, object> o)
        {
            if (o == null) return null;
            string synced = CleanLyrics(MiniJson.Str(o, "syncedLyrics"));
            string plain = CleanLyrics(MiniJson.Str(o, "plainLyrics"));
            bool instr = MiniJson.Bool(o, "instrumental", false);
            if (synced.Length == 0 && plain.Length == 0 && !instr) return null;
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["instrumental"] = instr;
            r["synced"] = synced;
            r["plain"] = plain;
            r["title"] = CleanText(MiniJson.Str(o, "trackName"), 160);
            r["artist"] = CleanText(MiniJson.Str(o, "artistName"), 160);
            r["album"] = CleanText(MiniJson.Str(o, "albumName"), 160);
            r["duration"] = MiniJson.Num(o.ContainsKey("duration") ? o["duration"] : null, 0);
            r["source"] = "lrclib";
            return r;
        }

        /* ------------------------------------------------------------------ */
        /* Paroles : correspondance intelligente + sources de secours libres   */
        /* ------------------------------------------------------------------ */

        private const string LyricsBrowserUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
        private const int MaxProviderChars = 512 * 1024;

        private static string ReadTextBounded(Stream st, int maxChars)
        {
            if (st == null) return "";
            using (StreamReader sr = new StreamReader(st, Encoding.UTF8))
            {
                char[] buf = new char[8192];
                StringBuilder sb = new StringBuilder();
                int n;
                while ((n = sr.Read(buf, 0, buf.Length)) > 0)
                {
                    int room = maxChars - sb.Length;
                    if (room <= 0) break;
                    sb.Append(buf, 0, Math.Min(n, room));
                    if (sb.Length >= maxChars) break;
                }
                return sb.ToString();
            }
        }

        private static string HttpLyricsGet(string url, int timeoutMs, string referer, string accept, out int status)
        {
            status = 0;
            try
            {
                HttpWebRequest rq = NewHttpRequest(url, timeoutMs, "GET");
                rq.UserAgent = LyricsBrowserUa;
                if (!string.IsNullOrEmpty(referer)) rq.Referer = referer;
                if (!string.IsNullOrEmpty(accept)) rq.Accept = accept;
                using (HttpWebResponse rs = (HttpWebResponse)rq.GetResponse())
                using (Stream st = rs.GetResponseStream())
                {
                    status = (int)rs.StatusCode;
                    return ReadTextBounded(st, MaxProviderChars);
                }
            }
            catch (WebException wex)
            {
                try
                {
                    HttpWebResponse rs = wex.Response as HttpWebResponse;
                    if (rs != null) { status = (int)rs.StatusCode; try { rs.Close(); } catch { } }
                }
                catch { }
                return null;
            }
            catch { status = 0; return null; }
        }

        private static string DecodeHtml(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            try { return WebUtility.HtmlDecode(s); } catch { return s; }
        }

        private static string TitleCore(string title)
        {
            string s = StripTitleExtras(title ?? "");
            s = TitleDashRx.Replace(s, " ");
            return NormalizeLoose(s);
        }

        private static string[] InfoTokens(string normalized)
        {
            if (string.IsNullOrEmpty(normalized)) return new string[0];
            return normalized.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        }

        private static bool TokensContained(string[] small, string[] big)
        {
            if (small.Length == 0 || big.Length == 0) return false;
            for (int i = 0; i < small.Length; i++)
            {
                bool hit = false;
                for (int j = 0; j < big.Length; j++) { if (small[i] == big[j]) { hit = true; break; } }
                if (!hit) return false;
            }
            return true;
        }

        /* Score de titre : 4 = identique (hors mentions entre parenthèses / suffixe « - … »), 2 = proche, 0 = différent. */
        private static int TitleMatchScore(string queryTitle, string candTitle)
        {
            string qt = TitleCore(queryTitle), ct = TitleCore(candTitle);
            if (qt.Length == 0 || ct.Length == 0) return 0;
            if (qt == ct) return 4;
            if (qt.Length >= 3 && ct.Length >= 3 && (qt.Contains(ct) || ct.Contains(qt))) return 2;
            string[] qa = InfoTokens(qt), ca = InfoTokens(ct);
            if (qa.Length >= 2 && ca.Length >= 2 && (TokensContained(qa, ca) || TokensContained(ca, qa))) return 2;
            return 0;
        }

        /* L'artiste doit correspondre (artiste principal, ou tous ses mots présents chez le candidat). */
        private static bool ArtistMatch(string queryArtist, string candArtist)
        {
            string qa = NormalizeLoose(FirstArtist(queryArtist));
            if (qa.Length == 0) return true;
            string ca = NormalizeLoose(candArtist);
            if (ca.Length == 0) return false;
            if (qa == ca) return true;
            string[] qt = InfoTokens(qa), ct = InfoTokens(ca);
            return TokensContained(qt, ct) || TokensContained(ct, qt);
        }

        private class LyricsCandidate
        {
            public string Id = "";
            public string Title = "";
            public string Artist = "";
            public string Album = "";
            public double Duration = 0;
            public double Score = 0;
        }

        /* Un candidat n'est retenu que si le titre ET l'artiste correspondent ; la durée départage les versions. */
        private static double ScoreLyricsCandidate(string title, string artist, double duration, string cTitle, string cArtist, double cDur, int index)
        {
            int ts = TitleMatchScore(title, cTitle);
            if (ts == 0) return -1;
            if (!ArtistMatch(artist, cArtist)) return -1;
            double sc = ts + 3;
            if (duration > 0 && cDur > 0)
            {
                double diff = Math.Abs(cDur - duration);
                if (diff <= 2.5) sc += 3;
                else if (diff <= 6) sc += 1.5;
                else if (diff <= 15) sc -= 0.5;
                else sc -= 3;
            }
            sc -= index * 0.02;
            return sc;
        }

        private static void SortLyricsCandidates(List<LyricsCandidate> list)
        {
            list.Sort(delegate(LyricsCandidate a, LyricsCandidate b) { return b.Score.CompareTo(a.Score); });
        }

        private static string LyricsPlainFromLrc(string lrc)
        {
            if (string.IsNullOrEmpty(lrc)) return "";
            string[] lines = lrc.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n');
            StringBuilder sb = new StringBuilder();
            int blanks = 0;
            for (int i = 0; i < lines.Length; i++)
            {
                string l = lines[i];
                if (LrcMetaRx.IsMatch(l)) continue;
                l = LrcStampRx.Replace(l, "").TrimEnd();
                if (l.Trim().Length == 0)
                {
                    blanks++;
                    if (sb.Length > 0 && blanks <= 1) sb.Append('\n');
                    continue;
                }
                blanks = 0;
                sb.Append(l).Append('\n');
            }
            return CleanLyrics(sb.ToString());
        }

        /* Sépare un texte de source en LRC synchronisé (si horodatages) + texte simple dérivé. */
        private static bool SplitProviderLyrics(string raw, out string synced, out string plain)
        {
            synced = ""; plain = "";
            string txt = CleanLyrics(DecodeHtml(raw));
            if (txt.Length == 0) return false;
            if (LrcHasStampRx.IsMatch(txt))
            {
                synced = txt;
                plain = LyricsPlainFromLrc(txt);
            }
            else plain = txt;
            return synced.Length > 0 || plain.Length > 0;
        }

        private static Dictionary<string, object> LyricsPick(string source, string synced, string plain, string title, string artist, string album, double duration, bool instrumental)
        {
            synced = CleanLyrics(synced);
            plain = CleanLyrics(plain);
            if (synced.Length > 0 && plain.Length == 0) plain = LyricsPlainFromLrc(synced);
            if (synced.Length == 0 && plain.Length == 0 && !instrumental) return null;
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["source"] = source;
            r["instrumental"] = instrumental;
            r["synced"] = synced;
            r["plain"] = plain;
            r["title"] = CleanText(title, 160);
            r["artist"] = CleanText(artist, 160);
            r["album"] = CleanText(album, 160);
            r["duration"] = duration;
            return r;
        }

        private static Dictionary<string, object> LrclibPickBest(List<object> arr, string title, string artist, double duration)
        {
            if (arr == null) return null;
            double bestScore = -1;
            Dictionary<string, object> best = null;
            for (int i = 0; i < arr.Count && i < 40; i++)
            {
                Dictionary<string, object> o = arr[i] as Dictionary<string, object>;
                Dictionary<string, object> p = LrclibPick(o);
                if (p == null) continue;
                int ts = TitleMatchScore(title, MiniJson.Str(o, "trackName"));
                if (ts == 0) continue;
                if (!ArtistMatch(artist, MiniJson.Str(o, "artistName"))) continue;
                double sc = ts + 3;
                double cd = MiniJson.Num(p["duration"], 0);
                if (duration > 0 && cd > 0)
                {
                    double diff = Math.Abs(cd - duration);
                    if (diff <= 2.5) sc += 3;
                    else if (diff <= 6) sc += 1;
                    else if (diff <= 15) sc -= 1;
                    else sc -= 3;
                }
                if (((string)p["synced"]).Length > 0) sc += 1.5;
                sc -= i * 0.01;
                if (sc > bestScore) { bestScore = sc; best = p; }
            }
            return best;
        }

        /* Cherche les paroles sur LRCLIB : /api/get (titre + artiste + durée), puis /api/search en secours. */
        private static Dictionary<string, object> LrclibFetch(string title, string artist, double duration, out bool netErr)
        {
            netErr = false;
            List<string> titles = new List<string>();
            string ct = StripTitleExtras(title);
            titles.Add(title);
            if (ct.Length > 0 && ct != title) titles.Add(ct);
            List<string> artists = new List<string>();
            string fa = FirstArtist(artist);
            if (artist.Length > 0) artists.Add(artist);
            if (fa.Length > 0 && fa != artist) artists.Add(fa);
            if (artists.Count == 0) artists.Add("");
            int intDur = duration > 0 ? (int)Math.Round(duration) : 0;
            int status, tries = 0;
            string txt;
            for (int ti = 0; ti < titles.Count && tries < 4; ti++)
            {
                for (int ai = 0; ai < artists.Count && tries < 4; ai++)
                {
                    string aa = artists[ai], tt = titles[ti];
                    if (aa.Length == 0) continue;
                    string baseUrl = "https://lrclib.net/api/get?artist_name=" + Uri.EscapeDataString(aa) + "&track_name=" + Uri.EscapeDataString(tt);
                    if (intDur > 0)
                    {
                        tries++;
                        txt = HttpTryGetString(baseUrl + "&duration=" + intDur.ToString(CultureInfo.InvariantCulture), 9000, out status);
                        if (txt != null && status == 200)
                        {
                            try { Dictionary<string, object> p = LrclibPick(MiniJson.Parse(txt) as Dictionary<string, object>); if (p != null) return p; } catch { }
                        }
                        if (status == 0) { netErr = true; return null; }
                    }
                    tries++;
                    txt = HttpTryGetString(baseUrl, 9000, out status);
                    if (txt != null && status == 200)
                    {
                        try { Dictionary<string, object> p = LrclibPick(MiniJson.Parse(txt) as Dictionary<string, object>); if (p != null) return p; } catch { }
                    }
                    if (status == 0) { netErr = true; return null; }
                }
            }
            string st = ct.Length > 0 ? ct : title;
            string sa = fa.Length > 0 ? fa : artist;
            string surl = sa.Length > 0
                ? "https://lrclib.net/api/search?track_name=" + Uri.EscapeDataString(st) + "&artist_name=" + Uri.EscapeDataString(sa)
                : "https://lrclib.net/api/search?q=" + Uri.EscapeDataString(st);
            txt = HttpTryGetString(surl, 12000, out status);
            if (status == 0) { netErr = true; return null; }
            if (txt != null && status == 200)
            {
                try
                {
                    List<object> arr = MiniJson.Parse(txt) as List<object>;
                    Dictionary<string, object> best = LrclibPickBest(arr, st, sa, duration);
                    if (best != null) return best;
                }
                catch { }
            }
            return null;
        }

        private static string SafeQqMid(string v)
        {
            v = (v ?? "").Trim();
            return QqMidRx.IsMatch(v) ? v : "";
        }

        /* QQ Music (gratuit, sans clé) : recherche puis paroles LRC synchronisées. */
        private static Dictionary<string, object> QqMusicFetch(string title, string artist, double duration, out bool netErr)
        {
            netErr = false;
            List<string> queries = new List<string>();
            string q1 = CleanText(title + " " + FirstArtist(artist), 160).Trim();
            if (q1.Length > 0) queries.Add(q1);
            string q2 = CleanText(StripTitleExtras(title), 160).Trim();
            if (q2.Length > 0 && !string.Equals(q2, q1, StringComparison.OrdinalIgnoreCase)) queries.Add(q2);
            bool anyResponse = false;
            for (int qi = 0; qi < queries.Count && qi < 2; qi++)
            {
                string url = "https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=" + Uri.EscapeDataString(queries[qi]) + "&format=json&p=1&n=8";
                int status;
                string txt = HttpLyricsGet(url, 5000, "https://y.qq.com/", "application/json", out status);
                if (status == 0) { netErr = true; return null; }
                anyResponse = true;
                if (txt == null || status != 200) continue;
                List<LyricsCandidate> cands = new List<LyricsCandidate>();
                try
                {
                    Dictionary<string, object> root = MiniJson.Parse(txt) as Dictionary<string, object>;
                    Dictionary<string, object> data = root != null && root.ContainsKey("data") ? root["data"] as Dictionary<string, object> : null;
                    Dictionary<string, object> song = data != null && data.ContainsKey("song") ? data["song"] as Dictionary<string, object> : null;
                    List<object> list = song != null && song.ContainsKey("list") ? song["list"] as List<object> : null;
                    if (list == null) continue;
                    for (int i = 0; i < list.Count && i < 12; i++)
                    {
                        Dictionary<string, object> o = list[i] as Dictionary<string, object>;
                        if (o == null) continue;
                        string mid = SafeQqMid(MiniJson.Str(o, "songmid"));
                        if (mid.Length == 0) continue;
                        string st = DecodeHtml(MiniJson.Str(o, "songname"));
                        string sa = "";
                        List<object> singers = o.ContainsKey("singer") ? o["singer"] as List<object> : null;
                        if (singers != null)
                        {
                            List<string> names = new List<string>();
                            for (int k = 0; k < singers.Count && k < 8; k++)
                            {
                                Dictionary<string, object> sg = singers[k] as Dictionary<string, object>;
                                string nm = sg != null ? DecodeHtml(MiniJson.Str(sg, "name")) : "";
                                if (nm.Length > 0) names.Add(nm);
                            }
                            sa = string.Join(", ", names.ToArray());
                        }
                        double cd = MiniJson.Num(o.ContainsKey("interval") ? o["interval"] : null, 0);
                        double sc = ScoreLyricsCandidate(title, artist, duration, st, sa, cd, i);
                        if (sc < 0) continue;
                        LyricsCandidate c = new LyricsCandidate();
                        c.Id = mid; c.Title = st; c.Artist = sa; c.Album = DecodeHtml(MiniJson.Str(o, "albumname")); c.Duration = cd; c.Score = sc;
                        cands.Add(c);
                    }
                }
                catch { continue; }
                SortLyricsCandidates(cands);
                int tried = 0;
                for (int i = 0; i < cands.Count && tried < 3; i++)
                {
                    LyricsCandidate c = cands[i];
                    tried++;
                    string lurl = "https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=" + Uri.EscapeDataString(c.Id) + "&format=json&nobase64=1&g_tk=5381&loginUin=0&hostUin=0&platform=yqq&needNewCode=0";
                    int ls;
                    string lt = HttpLyricsGet(lurl, 5000, "https://y.qq.com/portal/player.html", "application/json", out ls);
                    if (ls == 0) { netErr = true; return null; }
                    anyResponse = true;
                    if (lt == null || ls != 200) continue;
                    try
                    {
                        Dictionary<string, object> lo = MiniJson.Parse(lt) as Dictionary<string, object>;
                        if (lo == null) continue;
                        if (MiniJson.Num(lo.ContainsKey("retcode") ? lo["retcode"] : null, 0) != 0) continue;
                        string synced, plain;
                        if (!SplitProviderLyrics(MiniJson.Str(lo, "lyric"), out synced, out plain)) continue;
                        Dictionary<string, object> res = LyricsPick("qqmusic", synced, plain, c.Title, c.Artist, c.Album, c.Duration, false);
                        if (res != null) return res;
                    }
                    catch { }
                }
            }
            netErr = !anyResponse && netErr;
            return null;
        }

        /* NetEase Cloud Music (gratuit, sans clé) : recherche puis paroles LRC synchronisées. */
        private static Dictionary<string, object> NetEaseFetch(string title, string artist, double duration, out bool netErr)
        {
            netErr = false;
            List<string> queries = new List<string>();
            string q1 = CleanText(title + " " + FirstArtist(artist), 160).Trim();
            if (q1.Length > 0) queries.Add(q1);
            string q2 = CleanText(StripTitleExtras(title), 160).Trim();
            if (q2.Length > 0 && !string.Equals(q2, q1, StringComparison.OrdinalIgnoreCase)) queries.Add(q2);
            bool anyResponse = false;
            for (int qi = 0; qi < queries.Count && qi < 2; qi++)
            {
                string url = "https://music.163.com/api/search/get?s=" + Uri.EscapeDataString(queries[qi]) + "&type=1&limit=8&offset=0";
                int status;
                string txt = HttpLyricsGet(url, 5000, "https://music.163.com/", "application/json", out status);
                if (status == 0) { netErr = true; return null; }
                anyResponse = true;
                if (txt == null || status != 200) continue;
                List<LyricsCandidate> cands = new List<LyricsCandidate>();
                try
                {
                    Dictionary<string, object> root = MiniJson.Parse(txt) as Dictionary<string, object>;
                    Dictionary<string, object> result = root != null && root.ContainsKey("result") ? root["result"] as Dictionary<string, object> : null;
                    List<object> songs = result != null && result.ContainsKey("songs") ? result["songs"] as List<object> : null;
                    if (songs == null) continue;
                    for (int i = 0; i < songs.Count && i < 12; i++)
                    {
                        Dictionary<string, object> o = songs[i] as Dictionary<string, object>;
                        if (o == null) continue;
                        long id = (long)MiniJson.Num(o.ContainsKey("id") ? o["id"] : null, 0);
                        if (id <= 0) continue;
                        string st = DecodeHtml(MiniJson.Str(o, "name"));
                        List<string> names = new List<string>();
                        List<object> artists = o.ContainsKey("artists") ? o["artists"] as List<object> : null;
                        if (artists != null)
                        {
                            for (int k = 0; k < artists.Count && k < 8; k++)
                            {
                                Dictionary<string, object> ar = artists[k] as Dictionary<string, object>;
                                string nm = ar != null ? DecodeHtml(MiniJson.Str(ar, "name")) : "";
                                if (nm.Length > 0) names.Add(nm);
                            }
                        }
                        string sa = string.Join(", ", names.ToArray());
                        double cd = MiniJson.Num(o.ContainsKey("duration") ? o["duration"] : null, 0) / 1000.0;
                        Dictionary<string, object> alb = o.ContainsKey("album") ? o["album"] as Dictionary<string, object> : null;
                        string al = alb != null ? DecodeHtml(MiniJson.Str(alb, "name")) : "";
                        double sc = ScoreLyricsCandidate(title, artist, duration, st, sa, cd, i);
                        if (sc < 0) continue;
                        LyricsCandidate c = new LyricsCandidate();
                        c.Id = id.ToString(CultureInfo.InvariantCulture); c.Title = st; c.Artist = sa; c.Album = al; c.Duration = cd; c.Score = sc;
                        cands.Add(c);
                    }
                }
                catch { continue; }
                SortLyricsCandidates(cands);
                int tried = 0;
                for (int i = 0; i < cands.Count && tried < 3; i++)
                {
                    LyricsCandidate c = cands[i];
                    tried++;
                    string lurl = "https://music.163.com/api/song/lyric?id=" + c.Id + "&lv=1&kv=1&tv=-1";
                    int ls;
                    string lt = HttpLyricsGet(lurl, 5000, "https://music.163.com/", "application/json", out ls);
                    if (ls == 0) { netErr = true; return null; }
                    anyResponse = true;
                    if (lt == null || ls != 200) continue;
                    try
                    {
                        Dictionary<string, object> lo = MiniJson.Parse(lt) as Dictionary<string, object>;
                        if (lo == null) continue;
                        Dictionary<string, object> lrcObj = lo.ContainsKey("lrc") ? lo["lrc"] as Dictionary<string, object> : null;
                        string raw = lrcObj != null ? MiniJson.Str(lrcObj, "lyric") : "";
                        if (raw.Trim().Length == 0) continue;
                        string synced, plain;
                        if (!SplitProviderLyrics(raw, out synced, out plain)) continue;
                        Dictionary<string, object> res = LyricsPick("netease", synced, plain, c.Title, c.Artist, c.Album, c.Duration, false);
                        if (res != null) return res;
                    }
                    catch { }
                }
            }
            netErr = !anyResponse && netErr;
            return null;
        }

        /* Lyrics.ovh (gratuit, sans clé) : paroles simples par artiste + titre. */
        private static Dictionary<string, object> LyricsOvhFetch(string title, string artist, double duration, out bool netErr)
        {
            netErr = false;
            if (artist.Length == 0) return null;
            List<string> titles = new List<string>();
            titles.Add(title);
            string st = StripTitleExtras(title);
            if (st.Length > 0 && st != title) titles.Add(st);
            List<string> artists = new List<string>();
            artists.Add(artist);
            string fa = FirstArtist(artist);
            if (fa.Length > 0 && fa != artist) artists.Add(fa);
            bool anyResponse = false;
            int tries = 0;
            for (int ti = 0; ti < titles.Count && tries < 3; ti++)
            {
                for (int ai = 0; ai < artists.Count && tries < 3; ai++)
                {
                    string ua = artists[ai], ut = titles[ti];
                    if (ua.Trim().Length == 0 || ut.Trim().Length == 0) continue;
                    tries++;
                    string url = "https://api.lyrics.ovh/v1/" + Uri.EscapeDataString(ua) + "/" + Uri.EscapeDataString(ut);
                    int status;
                    string txt = HttpLyricsGet(url, 5000, "https://api.lyrics.ovh/", "application/json", out status);
                    if (status == 0) { netErr = true; return null; }
                    anyResponse = true;
                    if (txt == null || status != 200) continue;
                    try
                    {
                        Dictionary<string, object> o = MiniJson.Parse(txt) as Dictionary<string, object>;
                        string raw = o != null ? MiniJson.Str(o, "lyrics") : "";
                        string plain = CleanLyrics(DecodeHtml(raw));
                        if (plain.Length == 0) continue;
                        Dictionary<string, object> res = LyricsPick("lyricsovh", "", plain, title, artist, "", duration, false);
                        if (res != null) return res;
                    }
                    catch { }
                }
            }
            netErr = !anyResponse && netErr;
            return null;
        }

        private static string SongsearPlain(string html)
        {
            if (string.IsNullOrEmpty(html)) return "";
            string s = HtmlBrRx.Replace(html, "\n");
            s = Regex.Replace(s, @"</p\s*>", "\n", RegexOptions.IgnoreCase);
            s = HtmlTagRx.Replace(s, "");
            return CleanLyrics(DecodeHtml(s));
        }

        /* Songsear (gratuit, sans clé) : recherche + texte des paroles, avec contrôle strict titre + artiste. */
        private static Dictionary<string, object> SongsearFetch(string title, string artist, double duration, out bool netErr)
        {
            netErr = false;
            string q = CleanText(title + " " + FirstArtist(artist), 160).Trim();
            if (q.Length == 0) return null;
            int status;
            string txt = HttpLyricsGet("https://songsear.ch/api/search?q=" + Uri.EscapeDataString(q), 5000, "https://songsear.ch/", "application/json", out status);
            if (status == 0) { netErr = true; return null; }
            if (txt == null || status != 200) return null;
            List<LyricsCandidate> cands = new List<LyricsCandidate>();
            try
            {
                Dictionary<string, object> root = MiniJson.Parse(txt) as Dictionary<string, object>;
                List<object> results = root != null && root.ContainsKey("results") ? root["results"] as List<object> : null;
                if (results == null) return null;
                for (int i = 0; i < results.Count && i < 12; i++)
                {
                    Dictionary<string, object> o = results[i] as Dictionary<string, object>;
                    if (o == null) continue;
                    long id = (long)MiniJson.Num(o.ContainsKey("id") ? o["id"] : null, 0);
                    if (id <= 0) continue;
                    string st = DecodeHtml(MiniJson.Str(o, "name"));
                    Dictionary<string, object> ar = o.ContainsKey("artist") ? o["artist"] as Dictionary<string, object> : null;
                    string sa = ar != null ? DecodeHtml(MiniJson.Str(ar, "name")) : "";
                    double sc = ScoreLyricsCandidate(title, artist, duration, st, sa, 0, i);
                    if (sc < 0) continue;
                    LyricsCandidate c = new LyricsCandidate();
                    c.Id = id.ToString(CultureInfo.InvariantCulture); c.Title = st; c.Artist = sa; c.Score = sc;
                    cands.Add(c);
                }
            }
            catch { return null; }
            SortLyricsCandidates(cands);
            int tried = 0;
            for (int i = 0; i < cands.Count && tried < 2; i++)
            {
                LyricsCandidate c = cands[i];
                tried++;
                int ds;
                string dt = HttpLyricsGet("https://songsear.ch/api/song/" + c.Id, 5000, "https://songsear.ch/", "application/json", out ds);
                if (ds == 0) { netErr = true; continue; }
                if (dt == null || ds != 200) continue;
                try
                {
                    Dictionary<string, object> o = MiniJson.Parse(dt) as Dictionary<string, object>;
                    Dictionary<string, object> song = o != null && o.ContainsKey("song") ? o["song"] as Dictionary<string, object> : null;
                    string raw = song != null ? MiniJson.Str(song, "text_html") : "";
                    string plain = SongsearPlain(raw);
                    if (plain.Length == 0) continue;
                    Dictionary<string, object> res = LyricsPick("songsear", "", plain, c.Title, c.Artist, "", duration, false);
                    if (res != null) return res;
                }
                catch { }
            }
            return null;
        }

        /* Recherche automatique : LRCLIB d'abord, puis sources libres de secours en parallèle
           (QQ Music, NetEase, Lyrics.ovh, Songsear) ; la meilleure source disponible gagne. */
        private static Dictionary<string, object> LyricsFetchAuto(string title, string artist, double duration, out bool netErr)
        {
            bool lrNet;
            Dictionary<string, object> res = LrclibFetch(title, artist, duration, out lrNet);
            if (res != null) { netErr = false; return res; }
            Dictionary<string, object> qqRes = null, neRes = null, ovhRes = null, ssRes = null;
            bool qqNet = true, neNet = true, ovhNet = true, ssNet = true;
            Thread tQq = new Thread(delegate() { try { qqRes = QqMusicFetch(title, artist, duration, out qqNet); } catch { } });
            Thread tNe = new Thread(delegate() { try { neRes = NetEaseFetch(title, artist, duration, out neNet); } catch { } });
            Thread tOvh = new Thread(delegate() { try { ovhRes = LyricsOvhFetch(title, artist, duration, out ovhNet); } catch { } });
            Thread tSs = new Thread(delegate() { try { ssRes = SongsearFetch(title, artist, duration, out ssNet); } catch { } });
            tQq.IsBackground = true; tNe.IsBackground = true; tOvh.IsBackground = true; tSs.IsBackground = true;
            tQq.Start(); tNe.Start(); tOvh.Start(); tSs.Start();
            tQq.Join();
            if (qqRes != null) { netErr = false; return qqRes; }
            tNe.Join();
            if (neRes != null) { netErr = false; return neRes; }
            tOvh.Join();
            if (ovhRes != null) { netErr = false; return ovhRes; }
            tSs.Join();
            if (ssRes != null) { netErr = false; return ssRes; }
            netErr = lrNet && qqNet && neNet && ovhNet && ssNet;
            return null;
        }

        private static string LyricsJson(bool found, string source, bool cached, string reason, string message,
            bool instrumental, string title, string artist, string album, double duration, string synced, string plain)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"found\":").Append(found ? "true" : "false");
            sb.Append(",\"source\":\"").Append(J(source ?? "")).Append('"');
            sb.Append(",\"cached\":").Append(cached ? "true" : "false");
            if (!found)
            {
                sb.Append(",\"reason\":\"").Append(J(reason ?? "notfound")).Append("\",\"message\":\"").Append(J(message ?? "")).Append("\"}");
                return sb.ToString();
            }
            sb.Append(",\"instrumental\":").Append(instrumental ? "true" : "false");
            sb.Append(",\"title\":\"").Append(J(title ?? "")).Append("\",\"artist\":\"").Append(J(artist ?? "")).Append("\",\"album\":\"").Append(J(album ?? "")).Append('"');
            sb.Append(",\"duration\":").Append(duration > 0 ? duration.ToString("0.###", CultureInfo.InvariantCulture) : "0");
            sb.Append(",\"syncedLyrics\":\"").Append(J(synced ?? "")).Append("\",\"plainLyrics\":\"").Append(J(plain ?? "")).Append("\"}");
            return sb.ToString();
        }

        private static void HandleLyrics(NetworkStream ns, HttpReq req)
        {
            string trackId = SafeId(Q(req, "track"));
            string title = CleanText(Q(req, "title"), 160);
            string artist = CleanText(Q(req, "artist"), 120);
            double duration = 0;
            double.TryParse(Q(req, "duration") ?? "", NumberStyles.Float, CultureInfo.InvariantCulture, out duration);
            bool refresh = Q(req, "refresh") == "1";
            bool online = Q(req, "online") != "0";
            MediaTrack t = null;
            if (trackId.Length > 0)
            {
                t = FindTrack(trackId);
                if (t == null) { SendError(ns, 404, "Morceau introuvable."); return; }
                title = CleanText(t.Title, 160);
                artist = CleanText(t.Artist, 120);
                duration = t.Duration;
            }
            if (title.Length == 0)
            {
                SendJson(ns, 200, LyricsJson(false, "", false, "no_track", "Aucun morceau en cours.", false, "", "", "", 0, "", ""));
                return;
            }
            if (t != null)
            {
                // 1) fichier de paroles importé pour ce morceau (Data\LocalMusic\lyrics\<id>.lrc)
                string lp = LocalLyricsPath(t.Id);
                if (File.Exists(lp))
                {
                    string txt = ReadLyricsFileSafe(lp);
                    if (txt.Length > 0)
                    {
                        SendJson(ns, 200, LyricsJson(true, "fichier", false, "", "", false, t.Title, t.Artist, "", t.Duration, "", txt));
                        return;
                    }
                }
                // 2) paroles intégrées aux tags du fichier (USLT, ©lyr, LYRICS)
                string file = ResolveTrackFile(t);
                if (file != null && File.Exists(file))
                {
                    AudioTags tags = ReadAudioTags(file, t.Ext);
                    if (tags.Lyrics.Length > 0)
                    {
                        SendJson(ns, 200, LyricsJson(true, "tags", false, "", "", false, t.Title, t.Artist, tags.Album, t.Duration, "", tags.Lyrics));
                        return;
                    }
                }
            }
            string key = LyricsCacheKey(title, artist, duration);
            Dictionary<string, object> entry;
            bool fresh;
            if (LyricsCacheLookup(key, out entry, out fresh) && entry != null)
            {
                bool f = MiniJson.Bool(entry, "found", false);
                if (f && !refresh)
                {
                    string csrc = MiniJson.Str(entry, "source");
                    if (csrc.Length == 0) csrc = "lrclib";
                    SendJson(ns, 200, LyricsJson(true, csrc, true, "", "", MiniJson.Bool(entry, "instrumental", false),
                        title, artist, MiniJson.Str(entry, "album"), MiniJson.Num(entry.ContainsKey("duration") ? entry["duration"] : null, 0),
                        MiniJson.Str(entry, "synced"), MiniJson.Str(entry, "plain")));
                    return;
                }
                if (!f && fresh && !refresh)
                {
                    SendJson(ns, 200, LyricsJson(false, "auto", true, "notfound", "Paroles introuvables pour ce morceau.", false, title, artist, "", 0, "", ""));
                    return;
                }
            }
            if (!online)
            {
                SendJson(ns, 200, LyricsJson(false, "", false, "offline_disabled", "Recherche de paroles en ligne désactivée (onglet Outils).", false, title, artist, "", 0, "", ""));
                return;
            }
            bool netErr;
            Dictionary<string, object> res = LyricsFetchAuto(title, artist, duration, out netErr);
            if (res == null)
            {
                if (netErr)
                {
                    SendJson(ns, 200, LyricsJson(false, "auto", false, "offline", "Aucune source de paroles joignable (pas de connexion ?).", false, title, artist, "", 0, "", ""));
                }
                else
                {
                    LyricsCachePut(key, false, false, title, artist, "", 0, "", "", "auto");
                    SendJson(ns, 200, LyricsJson(false, "auto", false, "notfound", "Paroles introuvables pour ce morceau.", false, title, artist, "", 0, "", ""));
                }
                return;
            }
            string source = (string)res["source"];
            string synced = (string)res["synced"], plain = (string)res["plain"];
            bool instr = (bool)res["instrumental"];
            string rTitle = (string)res["title"]; if (rTitle.Length == 0) rTitle = title;
            string rArtist = (string)res["artist"]; if (rArtist.Length == 0) rArtist = artist;
            string rAlbum = (string)res["album"];
            double rDur = (double)res["duration"]; if (rDur <= 0) rDur = duration;
            LyricsCachePut(key, true, instr, rTitle, rArtist, rAlbum, rDur, synced, plain, source);
            SendJson(ns, 200, LyricsJson(true, source, false, "", "", instr, rTitle, rArtist, rAlbum, rDur, synced, plain));
        }

        private static void HandleLyricsPost(NetworkStream ns, HttpReq req, string id)
        {
            MediaTrack t = FindTrack(id);
            if (t == null) { RejectWithDrain(ns, req, 404, "Morceau introuvable.", 262144); return; }
            if (req.ContentLength > 300 * 1024) { RejectWithDrain(ns, req, 413, "Paroles trop longues (200 Ko maximum).", 262144); return; }
            byte[] body = ReadBody(req, 300 * 1024);
            Dictionary<string, object> o;
            try { o = MiniJson.Parse(Encoding.UTF8.GetString(body)) as Dictionary<string, object>; }
            catch { SendError(ns, 400, "Requête JSON invalide."); return; }
            string text = CleanLyrics(MiniJson.Str(o, "text"));
            if (text.Length == 0) { SendError(ns, 400, "Fichier de paroles vide."); return; }
            if (Encoding.UTF8.GetByteCount(text) > MaxLyricsBytes) { SendError(ns, 400, "Paroles trop longues (200 Ko maximum)."); return; }
            try
            {
                Directory.CreateDirectory(lyricsDir);
                File.WriteAllText(LocalLyricsPath(id), text, new UTF8Encoding(false));
            }
            catch (Exception ex) { SendError(ns, 500, "Impossible d'enregistrer les paroles : " + ex.Message); return; }
            SendJson(ns, 200, "{\"ok\":true}");
        }

        private static void HandleCacheSize(NetworkStream ns)
        {
            long size = MeasureSafeCache(Path.Combine(baseDir, @"Data\Cache"));
            SendJson(ns, 200, "{\"ok\":true,\"size\":" + size + "}");
        }

        private static void HandleClearCache(NetworkStream ns)
        {
            string cacheRoot = Path.Combine(baseDir, @"Data\Cache");
            long before = MeasureSafeCache(cacheRoot);
            foreach (string name in CacheDirNames)
            {
                DeleteCacheDirSafe(Path.Combine(cacheRoot, name));
                DeleteCacheDirSafe(Path.Combine(Path.Combine(cacheRoot, "Default"), name));
            }
            long after = MeasureSafeCache(cacheRoot);
            long freed = Math.Max(0, before - after);
            Launcher.Log(baseDir, "[media] cache vidé : " + freed + " o libérés (" + after + " o restants)");
            SendJson(ns, 200, "{\"ok\":true,\"before\":" + before + ",\"after\":" + after + ",\"freed\":" + freed + "}");
        }

        private static void HandleBackupsList(NetworkStream ns)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"maxAuto\":").Append(MaxAutoBackups).Append(",\"backups\":[");
            List<string> names = new List<string>();
            try
            {
                if (Directory.Exists(backupsDir))
                {
                    foreach (string f in Directory.GetFiles(backupsDir, "*.json")) names.Add(Path.GetFileName(f));
                }
            }
            catch { }
            names.Sort(delegate(string a, string b) { return string.CompareOrdinal(b.ToLowerInvariant(), a.ToLowerInvariant()); });
            int n = 0;
            foreach (string name in names)
            {
                if (n >= 50) break;
                long size = 0, at = 0;
                try { FileInfo fi = new FileInfo(Path.Combine(backupsDir, name)); size = fi.Length; at = (long)(fi.LastWriteTimeUtc - new DateTime(1970, 1, 1)).TotalMilliseconds; } catch { }
                if (n > 0) sb.Append(',');
                sb.Append("{\"name\":\"").Append(J(name)).Append("\",\"size\":").Append(size).Append(",\"at\":").Append(at).Append('}');
                n++;
            }
            sb.Append("]}");
            SendJson(ns, 200, sb.ToString());
        }

        private static void HandleBackupPost(NetworkStream ns, HttpReq req)
        {
            string kind = Q(req, "kind");
            if (kind.Length == 0) kind = "manuel";
            if (kind != "auto" && kind != "manuel") { RejectWithDrain(ns, req, 400, "Type de sauvegarde inconnu.", 4 * 1024 * 1024); return; }
            byte[] body = ReadBody(req, (int)MaxBackupBytes);
            if (body.Length < 32) { SendError(ns, 400, "Sauvegarde vide ou invalide."); return; }
            string head = Encoding.UTF8.GetString(body, 0, Math.Min(body.Length, 256));
            if (head.IndexOf("spotify-portable", StringComparison.Ordinal) < 0 || head.TrimStart().IndexOf('{') < 0)
            {
                SendError(ns, 400, "Ce fichier n'est pas une sauvegarde Spotify Portable.");
                return;
            }
            lock (backupLock)
            {
                try
                {
                    if (!Directory.Exists(backupsDir)) Directory.CreateDirectory(backupsDir);
                    string stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
                    string prefix = kind == "auto" ? "auto-" : "manuel-";
                    string name = prefix + stamp + ".json";
                    int n = 2;
                    while (File.Exists(Path.Combine(backupsDir, name))) { name = prefix + stamp + "-" + n + ".json"; n++; }
                    string tmp = Path.Combine(backupsDir, name + ".tmp");
                    File.WriteAllBytes(tmp, body);
                    File.Move(tmp, Path.Combine(backupsDir, name));

                    List<string> deleted = new List<string>();
                    if (kind == "auto")
                    {
                        List<string> autos = new List<string>();
                        foreach (string f in Directory.GetFiles(backupsDir, "auto-*.json"))
                        {
                            string bn = Path.GetFileName(f);
                            if (AutoBackupRx.IsMatch(bn)) autos.Add(bn);
                        }
                        autos.Sort(delegate(string a, string b) { return string.CompareOrdinal(b.ToLowerInvariant(), a.ToLowerInvariant()); });
                        for (int i = MaxAutoBackups; i < autos.Count; i++)
                        {
                            try { File.Delete(Path.Combine(backupsDir, autos[i])); deleted.Add(autos[i]); } catch { }
                        }
                    }
                    StringBuilder sb = new StringBuilder();
                    sb.Append("{\"ok\":true,\"name\":\"").Append(J(name)).Append("\",\"size\":").Append(body.Length).Append(",\"deleted\":[");
                    for (int i = 0; i < deleted.Count; i++) { if (i > 0) sb.Append(','); sb.Append('"').Append(J(deleted[i])).Append('"'); }
                    sb.Append("]}");
                    Launcher.Log(baseDir, "[media] sauvegarde " + kind + " : " + name + " (" + body.Length + " o)" + (deleted.Count > 0 ? ", " + deleted.Count + " ancienne(s) supprimée(s)" : ""));
                    SendJson(ns, 200, sb.ToString());
                }
                catch (Exception ex)
                {
                    Launcher.Log(baseDir, "[media] sauvegarde: " + ex.Message);
                    SendError(ns, 500, "Sauvegarde impossible : " + ex.Message);
                }
            }
        }

        /* ------------------------------- /track/* -------------------------------- */

        private static void HandleTrackUpdate(NetworkStream ns, HttpReq req, string id)
        {
            MediaTrack t = FindTrack(id);
            if (t == null) { SendError(ns, 404, "Morceau introuvable."); return; }
            byte[] body = ReadBody(req, MaxJsonBody);
            Dictionary<string, object> o;
            try { o = MiniJson.Parse(Encoding.UTF8.GetString(body)) as Dictionary<string, object>; }
            catch { SendError(ns, 400, "Requête JSON invalide."); return; }
            if (o == null) { SendError(ns, 400, "Requête JSON invalide."); return; }
            string title = CleanText(MiniJson.Str(o, "title"), 120);
            if (title.Length == 0) title = "Sans titre";
            string artist = CleanText(MiniJson.Str(o, "artist"), 80);
            lock (libLock)
            {
                t.Title = title; t.Artist = artist;
                SaveLibrary();
            }
            SendJson(ns, 200, "{\"ok\":true,\"track\":" + TrackJson(t, true) + "}");
        }

        private static void HandleCoverPost(NetworkStream ns, HttpReq req, string id)
        {
            MediaTrack t = FindTrack(id);
            if (t == null) { SendError(ns, 404, "Morceau introuvable."); return; }
            if (req.ContentLength <= 0) { SendError(ns, 400, "Image vide."); return; }
            if (req.ContentLength > MaxCoverBytes) { SendError(ns, 413, "Pochette trop lourde (8 Mo maximum)."); return; }
            byte[] b = ReadBody(req, MaxCoverBytes);
            if (b.Length == 0 || DetectImageMime(b) == null) { SendError(ns, 400, "Image non reconnue (JPG, PNG, WebP ou GIF)."); return; }
            string dest = Path.Combine(coversDir, t.Id);
            string tmp = dest + ".new";
            File.WriteAllBytes(tmp, b);
            if (File.Exists(dest)) File.Delete(dest);
            File.Move(tmp, dest);
            long at = NowMs();
            lock (libLock)
            {
                t.Cover = true; t.CoverAt = at;
                SaveLibrary();
            }
            SendJson(ns, 200, "{\"ok\":true,\"coverAt\":" + at + "}");
        }

        private static void HandleTrackDelete(NetworkStream ns, string id)
        {
            MediaTrack t = FindTrack(id);
            if (t == null) { SendError(ns, 404, "Morceau introuvable."); return; }
            string file;
            lock (libLock)
            {
                library.Remove(t);
                SaveLibrary();
                file = ResolveTrackFile(t);
            }
            // Arrête le lecteur côté client s'il jouait ce morceau (le client s'en charge), puis efface les fichiers.
            try { if (file != null && File.Exists(file)) File.Delete(file); } catch { }
            try { string c = Path.Combine(coversDir, t.Id); if (File.Exists(c)) File.Delete(c); } catch { }
            try { string cc = Path.Combine(cacheDir, t.Id + ".mp3"); if (File.Exists(cc)) File.Delete(cc); } catch { }
            try { string lf = LocalLyricsPath(t.Id); if (File.Exists(lf)) File.Delete(lf); } catch { }
            Launcher.Log(baseDir, "[media] suppression " + t.Id);
            SendJson(ns, 200, "{\"ok\":true}");
        }
    }
}
