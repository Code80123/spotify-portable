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
        public List<string> Tracks = new List<string>();
        public Process Proc = null;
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
        private const string ServerVersion = "1.4";
        private const int MaxJsonBody = 65536;
        private const int MaxCoverBytes = 8 * 1024 * 1024;
        private const long MaxImportBytes = 510L * 1024 * 1024;

        private static readonly string[] MediaExts = new string[] { "mp3", "m4a", "mp4", "m4v", "webm", "ogg", "oga", "opus", "wav", "flac", "aac", "mov" };
        private static readonly string[] ImageExts = new string[] { "jpg", "jpeg", "png", "webp", "gif" };
        private static readonly Regex IdRx = new Regex("^[a-z0-9]{4,24}$", RegexOptions.Compiled);
        private static readonly Regex PctRx = new Regex(@"(\d+(?:[.,]\d+)?)%", RegexOptions.Compiled);
        private static readonly Regex ItemRx = new Regex(@"Downloading item (\d+) of (\d+)", RegexOptions.Compiled);
        private static readonly Regex WsRx = new Regex(@"\s+", RegexOptions.Compiled);
        private static readonly Regex DurationRx = new Regex(@"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", RegexOptions.Compiled);

        private static string baseDir = "";
        private static string musicDir = "";
        private static string filesDir = "";
        private static string coversDir = "";
        private static string cacheDir = "";
        private static string tmpDir = "";
        private static readonly object cacheLock = new object();
        private static string libPath = "";
        private static string statePath = "";
        private static string ytdlpPath = "";
        private static string ffmpegPath = "";
        private static string ffmpegDir = "";
        private static bool hasYtdlp = false;
        private static bool hasFfmpeg = false;
        private static string token = "";
        private static int port = 0;
        private static readonly object libLock = new object();
        private static readonly object jobsLock = new object();
        private static readonly List<MediaTrack> library = new List<MediaTrack>();
        private static readonly Dictionary<string, MediaJob> jobs = new Dictionary<string, MediaJob>(StringComparer.Ordinal);
        private static readonly Random rnd = new Random();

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

                LoadLibrary();
                CleanupTmp();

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

                Match mm;
                mm = Regex.Match(p, "^/job/([a-z0-9]+)$");
                if (m == "GET" && mm.Success) { HandleJob(ns, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/job/([a-z0-9]+)/cancel$");
                if (m == "POST" && mm.Success) { HandleJobCancel(ns, mm.Groups[1].Value); return; }
                mm = Regex.Match(p, "^/media/([a-z0-9]+)$");
                if ((m == "GET" || m == "HEAD") && mm.Success) { HandleMedia(ns, req, mm.Groups[1].Value, m == "HEAD"); return; }
                mm = Regex.Match(p, "^/cover/([a-z0-9]+)$");
                if ((m == "GET" || m == "HEAD") && mm.Success) { HandleCoverGet(ns, mm.Groups[1].Value, m == "HEAD"); return; }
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
            int count;
            lock (libLock) count = library.Count;
            SendJson(ns, 200, "{\"ok\":true,\"app\":\"Spotify Portable\",\"version\":\"" + ServerVersion + "\",\"server\":\"" + ServerVersion + "\",\"ytdlp\":" + (hasYtdlp ? "true" : "false") +
                ",\"ffmpeg\":" + (hasFfmpeg ? "true" : "false") + ",\"count\":" + count + "}");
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

            string title = CleanText(Q(req, "title"), 120);
            if (title.Length == 0) title = CleanText(Path.GetFileNameWithoutExtension(filename).Replace('_', ' '), 120);
            if (title.Length == 0) title = "Sans titre";
            MediaTrack t = new MediaTrack();
            t.Id = id; t.Title = title; t.Artist = CleanText(Q(req, "artist"), 80);
            t.Kind = (ext == "mp4" || ext == "m4v" || ext == "webm" || ext == "mov") ? "video" : "audio";
            t.Ext = ext; t.File = id + "." + ext; t.Source = "import"; t.SourceUrl = "";
            t.Size = written; t.AddedAt = NowMs(); t.Duration = ProbeDuration(destPath); t.Cover = false; t.CoverAt = 0;
            lock (libLock) { library.Add(t); SaveLibrary(); }
            Launcher.Log(baseDir, "[media] import " + t.Id + " (" + ext + ", " + written + " o)");
            SendJson(ns, 200, "{\"ok\":true,\"trackId\":\"" + t.Id + "\",\"track\":" + TrackJson(t, true) + "}");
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
                // Recherche YouTube du premier résultat.
                ytTarget = "ytsearch1:" + CleanText(input, 160);
                realSource = "search";
            }

            MediaJob job = new MediaJob();
            lock (jobsLock)
            {
                long now = NowMs();
                List<string> old = new List<string>();
                foreach (KeyValuePair<string, MediaJob> kv in jobs)
                {
                    if (kv.Value.State == "queued" || kv.Value.State == "running")
                    {
                        SendError(ns, 409, "Un téléchargement est déjà en cours : patiente ou annule-le.");
                        return;
                    }
                    if (now - kv.Value.CreatedAt > 3600000L) old.Add(kv.Key);
                }
                foreach (string k in old) jobs.Remove(k);

                job.Id = NewId("j");
                job.State = "queued"; job.Stage = "Mise en file d'attente…"; job.Mode = mode; job.Source = realSource;
                job.Input = input; job.YtdlpTarget = ytTarget;
                job.Playlist = MiniJson.Bool(o, "playlist", false) && realSource == "url";
                job.CustomTitle = CleanText(MiniJson.Str(o, "title"), 120);
                job.CustomArtist = CleanText(MiniJson.Str(o, "artist"), 80);
                job.TargetPlaylist = CleanText(MiniJson.Str(o, "target"), 40);
                job.Target = CleanText(input, 200);
                job.CreatedAt = NowMs();
                job.WorkDir = Path.Combine(tmpDir, job.Id);
                jobs[job.Id] = job;
            }
            Thread th = new Thread(delegate(object st) { RunJob((MediaJob)st); });
            th.IsBackground = true;
            th.Name = "sp-media-job";
            th.Start(job);
            SendJson(ns, 200, "{\"ok\":true,\"jobId\":\"" + job.Id + "\"}");
        }

        private static void SetJob(MediaJob job, string state, double progress, string stage)
        {
            lock (job)
            {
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
                if (added <= 0)
                {
                    lock (job) { job.State = "error"; job.Stage = "Échec"; job.Error = "Aucun fichier audio ou vidéo exploitable n'a été téléchargé."; }
                    CleanupWork(job);
                    return;
                }
                lock (job) { job.State = "done"; job.Stage = "Terminé"; job.Progress = 100; }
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
                lock (job) { job.Tracks.Add(id); }
            }

            if (created.Count == 0) return 0;
            // Titre / auteur personnalisés saisis dans le panneau.
            if (created.Count == 1 && job.CustomTitle.Length > 0) created[0].Title = job.CustomTitle;
            if (job.CustomArtist.Length > 0)
            {
                for (int i = 0; i < created.Count; i++) created[i].Artist = job.CustomArtist;
            }
            lock (libLock)
            {
                for (int i = 0; i < created.Count; i++) library.Add(created[i]);
                SaveLibrary();
            }
            lock (job)
            {
                job.Title = created.Count == 1 ? created[0].Title : (created.Count + " titres");
            }
            Launcher.Log(baseDir, "[media] job " + job.Id + " terminé : " + created.Count + " titre(s)");
            return created.Count;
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
            Launcher.Log(baseDir, "[media] suppression " + t.Id);
            SendJson(ns, 200, "{\"ok\":true}");
        }
    }
}
