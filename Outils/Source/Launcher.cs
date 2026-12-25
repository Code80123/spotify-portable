using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace SpotifyPortable
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            // Processus caché : serveur local « Ma musique » (lancé automatiquement par le lanceur).
            if (args.Length >= 1 && args[0] == "--media-server")
            {
                string srvBase = args.Length >= 2 ? args[1] : AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
                MediaServer.Run(srvBase);
                return 0;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            string configPath = Path.Combine(baseDir, @"Data\portable.ini");
            Config cfg = Config.Load(configPath);

            bool forceConfig = false;
            bool noLaunch = false;
            bool devMode = false;
            bool fresh = false;
            List<string> passArgs = new List<string>();
            string pseudoArg = null;

            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--config" || a == "-c") forceConfig = true;
                else if (a == "--no-launch") noLaunch = true;
                else if (a == "--dev") devMode = true;
                else if (a == "--fresh") fresh = true;
                else if (a == "--pseudo" && i + 1 < args.Length) pseudoArg = args[++i];
                else if (a == "--help" || a == "-h" || a == "/?")
                {
                    string help = "Spotify Portable - Studio v" + Launcher.AppVersion + "\n\nDouble-clique simplement sur Spotify Portable.exe pour lancer Spotify.\nUn serveur local (127.0.0.1) est démarré automatiquement pour « Ma musique » :\nimport de fichiers et de dossiers (tags et pochettes lus), téléchargements YouTube\n(yt-dlp) avec choix parmi les résultats et file d'attente, playlists M3U et lecture intégrée.\nSi Spotify remplace xpui.spa lors d'une mise à jour, le paquet est réparé automatiquement.\n\nOptions :\n  --config        Rouvrir les réglages (pseudo, thème, mémoire, outils)\n  --pseudo NOM    Changer rapidement de pseudo\n  --no-launch     Enregistrer les réglages sans lancer Spotify\n  --fresh         Réinitialiser la session Spotify portable (reconnexion requise)\n  --dev           Activer le débogage local (port 9223, réservé aux tests)\n  --help          Afficher cette aide\n\nLes options inconnues sont transmises telles quelles à Spotify.exe.";
                    MessageBox.Show(help, "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return 0;
                }
                else passArgs.Add(a);
            }

            if (pseudoArg != null)
            {
                cfg.Pseudo = CleanPseudo(pseudoArg);
                if (!cfg.HasProfile) cfg.Pseudo = "Moi";
                cfg.LauncherRev++;
                cfg.Save(configPath);
            }

            if (forceConfig || !cfg.HasProfile)
            {
                using (SettingsForm form = new SettingsForm(cfg, !cfg.HasProfile, baseDir))
                {
                    if (form.ShowDialog() != DialogResult.OK) return 0;
                    cfg = form.Result;
                    cfg.LauncherRev++;
                    cfg.Save(configPath);
                }
            }

            if (noLaunch) return 0;

            try
            {
                // Serveur local « Ma musique » : réutilisé s'il tourne déjà, sinon démarré dans un processus caché.
                MediaServerInfo media = MediaServer.Ensure(baseDir);
                Launcher.Launch(baseDir, cfg, passArgs.ToArray(), devMode, fresh, media);
                return 0;
            }
            catch (Exception ex)
            {
                Launcher.Log(baseDir, "ERREUR lancement: " + ex);
                MessageBox.Show("Impossible de lancer Spotify Portable :\n\n" + ex.Message + "\n\nVérifie que le dossier App est complet.",
                    "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }

        internal static string CleanPseudo(string s)
        {
            if (s == null) return "";
            s = s.Trim();
            if (s.Length > 24) s = s.Substring(0, 24);
            return s;
        }
    }

    internal class Config
    {
        public string Pseudo = "";
        public string Accent = "#1ed760";
        public string Background = "soir";
        public bool Compact = false;
        public bool ReduceMotion = true;
        public bool HideCanvas = true;
        public bool CleanHome = true;
        public bool MemoryMode = true;
        public string Wallpaper = "montagne";
        public int PanelOpacity = 50;
        public int RamLimit = 256;
        public int LauncherRev = 0;

        public bool HasProfile { get { return !string.IsNullOrWhiteSpace(Pseudo); } }

        public static Config Load(string path)
        {
            Config c = new Config();
            if (!File.Exists(path)) return c;
            try
            {
                foreach (string raw in File.ReadAllLines(path, Encoding.UTF8))
                {
                    string line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith("#") || line.StartsWith(";")) continue;
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string k = line.Substring(0, eq).Trim().ToLowerInvariant();
                    string v = line.Substring(eq + 1).Trim();
                    switch (k)
                    {
                        case "pseudo": c.Pseudo = Program.CleanPseudo(v); break;
                        case "accent": c.Accent = NormalizeColor(v, "#1ed760"); break;
                        case "background": c.Background = NormalizeBackground(v); break;
                        case "compact": c.Compact = ParseBool(v, false); break;
                        case "reduce_motion": c.ReduceMotion = ParseBool(v, true); break;
                        case "hide_canvas": c.HideCanvas = ParseBool(v, true); break;
                        case "clean_home": c.CleanHome = ParseBool(v, true); break;
                        case "memory_mode": c.MemoryMode = ParseBool(v, true); break;
                        case "wallpaper": c.Wallpaper = NormalizeWallpaper(v); break;
                        case "panel_opacity": int.TryParse(v, out c.PanelOpacity); break;
                        case "ram_limit": int.TryParse(v, out c.RamLimit); break;
                        case "launcher_rev": int.TryParse(v, out c.LauncherRev); break;
                    }
                }
            }
            catch { }
            if (c.RamLimit < 128) c.RamLimit = 128;
            if (c.RamLimit > 512) c.RamLimit = 512;
            if (c.PanelOpacity < 25) c.PanelOpacity = 25;
            if (c.PanelOpacity > 100) c.PanelOpacity = 100;
            return c;
        }

        public void Save(string path)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                StringBuilder sb = new StringBuilder();
                sb.AppendLine("# Réglages de Spotify Portable (modifiables aussi dans l'application)");
                sb.AppendLine("pseudo=" + (Pseudo ?? ""));
                sb.AppendLine("accent=" + Accent);
                sb.AppendLine("background=" + Background);
                sb.AppendLine("compact=" + (Compact ? "1" : "0"));
                sb.AppendLine("reduce_motion=" + (ReduceMotion ? "1" : "0"));
                sb.AppendLine("hide_canvas=" + (HideCanvas ? "1" : "0"));
                sb.AppendLine("clean_home=" + (CleanHome ? "1" : "0"));
                sb.AppendLine("memory_mode=" + (MemoryMode ? "1" : "0"));
                sb.AppendLine("wallpaper=" + Wallpaper);
                sb.AppendLine("panel_opacity=" + PanelOpacity);
                sb.AppendLine("ram_limit=" + RamLimit);
                sb.AppendLine("launcher_rev=" + LauncherRev);
                File.WriteAllText(path, sb.ToString(), new UTF8Encoding(false));
            }
            catch (Exception ex) { Launcher.Log(Path.GetDirectoryName(Path.GetDirectoryName(Path.GetDirectoryName(path))), "Config.Save: " + ex.Message); }
        }

        private static bool ParseBool(string v, bool def)
        {
            if (v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase) || v.Equals("oui", StringComparison.OrdinalIgnoreCase)) return true;
            if (v == "0" || v.Equals("false", StringComparison.OrdinalIgnoreCase) || v.Equals("non", StringComparison.OrdinalIgnoreCase)) return false;
            return def;
        }

        public static string NormalizeColor(string v, string def)
        {
            if (string.IsNullOrEmpty(v)) return def;
            v = v.Trim();
            if (!v.StartsWith("#")) v = "#" + v;
            if (v.Length == 4) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
            if (v.Length != 7) return def;
            try
            {
                ColorTranslator.FromHtml(v);
                return v.ToLowerInvariant();
            }
            catch { return def; }
        }

        public static readonly string[] ThemeIds = new string[] { "soir", "nuit", "aurore", "ocean", "foret", "ambre", "mono", "noir" };
        public static readonly string[] ThemeNames = new string[] { "Soir", "Nuit", "Aurore", "Océan", "Forêt", "Ambre", "Mono", "Noir" };
        public static readonly string[] WallpaperIds = new string[] {
            "none", "montagne", "nuit", "brume", "pluie", "aurore", "ocean", "dunes", "mono",
            "foret", "lac", "sommet", "nebuleuse", "neon", "kyoto", "sakura", "boreale", "houle", "encre",
            "aura", "vagues", "voiles", "etoiles", "grille", "orbes"
        };
        public static readonly string[] WallpaperNames = new string[] {
            "Aucun (fond uni)", "Montagne", "Nuit", "Brume", "Pluie", "Aurore", "Océan", "Dunes", "Mono",
            "Forêt", "Lac", "Sommet", "Nébuleuse", "Néon", "Kyoto", "Sakura", "Aurore boréale", "Houle", "Encre",
            "Aura (animé)", "Vagues (animé)", "Voiles (animé)", "Pluie d’étoiles (animé)", "Rétro 3D (animé)", "Orbes (animé)"
        };

        public static string NormalizeBackground(string v)
        {
            v = (v ?? "").Trim().ToLowerInvariant();
            if (v == "aube" || v == "verre" || v == "brume") return "soir";
            if (v == "minuit" || v == "ardoise") return "nuit";
            if (v == "oled") return "noir";
            foreach (string t in ThemeIds) if (t == v) return v;
            return "soir";
        }

        public static string NormalizeWallpaper(string v)
        {
            v = (v ?? "").Trim().ToLowerInvariant();
            if (v == "custom") return v;
            foreach (string t in WallpaperIds) if (t == v) return v;
            return "montagne";
        }
    }

    internal static class Launcher
    {
        public const string AppVersion = "1.5.1";
        public const string ReferenceSpaName = "xpui.portable.spa";

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool CreateProcessW(string lpApplicationName, StringBuilder lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes,
            bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory, ref STARTUPINFO lpStartupInfo, out PROCESS_INFORMATION lpProcessInformation);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr VirtualAllocEx(IntPtr hProcess, IntPtr lpAddress, IntPtr dwSize, uint flAllocationType, uint flProtect);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool WriteProcessMemory(IntPtr hProcess, IntPtr lpBaseAddress, byte[] lpBuffer, IntPtr nSize, out IntPtr lpNumberOfBytesWritten);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr CreateRemoteThread(IntPtr hProcess, IntPtr lpThreadAttributes, IntPtr dwStackSize, IntPtr lpStartAddress, IntPtr lpParameter, uint dwCreationFlags, out IntPtr lpThreadId);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetExitCodeThread(IntPtr hThread, out IntPtr lpExitCode);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern uint ResumeThread(IntPtr hThread);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern IntPtr GetModuleHandleW(string lpModuleName);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
        private static extern IntPtr GetProcAddress(IntPtr hModule, string lpProcName);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool VirtualFreeEx(IntPtr hProcess, IntPtr lpAddress, IntPtr dwSize, uint dwFreeType);

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct STARTUPINFO
        {
            public int cb; public string lpReserved; public string lpDesktop; public string lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

        private const uint CREATE_SUSPENDED = 0x00000004;
        private const uint CREATE_UNICODE_ENVIRONMENT = 0x00000400;

        public static void Log(string baseDir, string message)
        {
            try
            {
                string dir = Path.Combine(baseDir, @"Data\logs");
                Directory.CreateDirectory(dir);
                string logPath = Path.Combine(dir, "launcher.log");
                try
                {
                    // Rotation simple : au-delà de 256 Ko, l'ancien journal est conservé dans launcher.log.old.
                    FileInfo fi = new FileInfo(logPath);
                    if (fi.Exists && fi.Length > 256 * 1024)
                    {
                        string old = Path.Combine(dir, "launcher.log.old");
                        if (File.Exists(old)) File.Delete(old);
                        File.Move(logPath, old);
                    }
                }
                catch { }
                File.AppendAllText(logPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + message + Environment.NewLine, Encoding.UTF8);
            }
            catch { }
        }

        private static void EnsureProfile(string baseDir, Config cfg, bool fresh)
        {
            string data = Path.Combine(baseDir, "Data");
            string roaming = Path.Combine(data, @"Roaming\Spotify");
            string cache = Path.Combine(data, "Cache");
            string local = Path.Combine(data, "Local");
            string prefsPath = Path.Combine(roaming, "prefs");

            // --fresh : oublie la session Spotify portable (la reconnexion sera demandée),
            // sans toucher aux réglages, préréglages ni au cache de l'application.
            if (fresh)
            {
                try
                {
                    if (Directory.Exists(roaming)) Directory.Delete(roaming, true);
                    Log(baseDir, "Profil portable réinitialisé (--fresh)");
                }
                catch (Exception ex) { Log(baseDir, "Reset profil: " + ex.Message); }
            }

            Directory.CreateDirectory(roaming);
            Directory.CreateDirectory(cache);
            Directory.CreateDirectory(local);

            if (!fresh && !File.Exists(prefsPath))
            {
                // Première initialisation : importe la session Spotify déjà connectée sur ce PC (si elle existe).
                string realRoaming = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Spotify");
                string realPrefs = Path.Combine(realRoaming, "prefs");
                if (File.Exists(realPrefs))
                {
                    try
                    {
                        File.Copy(realPrefs, prefsPath, true);
                        string realUsers = Path.Combine(realRoaming, "Users");
                        string dstUsers = Path.Combine(roaming, "Users");
                        if (Directory.Exists(realUsers) && !Directory.Exists(dstUsers)) CopyDirectory(realUsers, dstUsers);
                        Log(baseDir, "Profil importé depuis " + realRoaming);
                    }
                    catch (Exception ex) { Log(baseDir, "Import profil: " + ex.Message); }
                }
            }

            // Limite le cache disque pour garder le dossier portable léger.
            try
            {
                if (File.Exists(prefsPath))
                {
                    string[] lines = File.ReadAllLines(prefsPath, Encoding.UTF8);
                    bool hasSize = false, hasAuto = false;
                    foreach (string l in lines)
                    {
                        if (l.StartsWith("storage.size=")) hasSize = true;
                        if (l.StartsWith("app.autostart-configured=")) hasAuto = true;
                    }
                    if (!hasSize || !hasAuto)
                    {
                        List<string> outLines = new List<string>(lines);
                        if (!hasSize) outLines.Add("storage.size=512");
                        if (!hasAuto) outLines.Add("app.autostart-configured=true");
                        File.WriteAllLines(prefsPath, outLines.ToArray(), new UTF8Encoding(false));
                    }
                }
            }
            catch (Exception ex) { Log(baseDir, "Prefs: " + ex.Message); }
        }

        private static void CopyDirectory(string src, string dst)
        {
            Directory.CreateDirectory(dst);
            foreach (string dir in Directory.GetDirectories(src, "*", SearchOption.AllDirectories))
            {
                Directory.CreateDirectory(dir.Replace(src, dst));
            }
            foreach (string file in Directory.GetFiles(src, "*", SearchOption.AllDirectories))
            {
                File.Copy(file, file.Replace(src, dst), true);
            }
        }

        private static string JsonEscape(string s)
        {
            if (s == null) return "";
            StringBuilder sb = new StringBuilder();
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
                        if (c < 32) sb.Append("\\u" + ((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            return sb.ToString();
        }

        private static string ReadEntryText(ZipArchive zip, string name)
        {
            ZipArchiveEntry e = zip.GetEntry(name);
            if (e == null) return null;
            using (StreamReader sr = new StreamReader(e.Open(), Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }

        private static void WriteEntryText(ZipArchive zip, string name, string text)
        {
            ZipArchiveEntry entry = zip.GetEntry(name);
            if (entry != null) entry.Delete();
            entry = zip.CreateEntry(name, CompressionLevel.Optimal);
            using (StreamWriter sw = new StreamWriter(entry.Open(), new UTF8Encoding(false)))
            {
                sw.Write(text);
            }
        }

        /* Remplace une entrée du zip par le contenu d'un fichier local, uniquement si elle diffère. */
        private static bool UpdateEntryFromFile(ZipArchive zip, string entryName, string filePath)
        {
            if (!File.Exists(filePath)) return false;
            byte[] bytes = File.ReadAllBytes(filePath);
            ZipArchiveEntry entry = zip.GetEntry(entryName);
            if (entry != null)
            {
                try
                {
                    if (entry.Length == bytes.Length)
                    {
                        using (Stream s = entry.Open())
                        {
                            byte[] cur = new byte[bytes.Length];
                            int off = 0, r;
                            while (off < cur.Length && (r = s.Read(cur, off, cur.Length - off)) > 0) off += r;
                            if (off == bytes.Length)
                            {
                                bool same = true;
                                for (int i = 0; i < bytes.Length; i++) { if (cur[i] != bytes[i]) { same = false; break; } }
                                if (same) return false;
                            }
                        }
                    }
                }
                catch { }
                entry.Delete();
            }
            entry = zip.CreateEntry(entryName, CompressionLevel.Optimal);
            using (Stream s = entry.Open()) s.Write(bytes, 0, bytes.Length);
            return true;
        }

        /* Synchronise Personnalisation\ (portable.css, portable.js, Fonds\) dans xpui.spa
           et retire le script SpotX checkVersion.js (qui contactait un serveur tiers). */
        private static void SyncPortableAssets(string baseDir)
        {
            string spa = Path.Combine(baseDir, @"App\Apps\xpui.spa");
            string perso = Path.Combine(baseDir, "Personnalisation");
            if (!File.Exists(spa) || !Directory.Exists(perso)) return;
            string error = null;
            for (int attempt = 0; attempt < 3; attempt++)
            {
                try
                {
                    bool changed = false;
                    using (FileStream fs = new FileStream(spa, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite))
                    using (ZipArchive zip = new ZipArchive(fs, ZipArchiveMode.Update))
                    {
                        string html = ReadEntryText(zip, "index.html");
                        if (html != null)
                        {
                            string orig = html;
                            html = html.Replace("<script defer=\"defer\" src=\"/spotx-helper/checkVersion.js\"></script>", "");
                            html = html.Replace("<script defer src=\"/spotx-helper/checkVersion.js\"></script>", "");
                            const string tags = "<link href=\"/portable/portable.css\" rel=\"stylesheet\"><script src=\"/portable/config.js\"></script><script src=\"/portable/portable.js\"></script>";
                            html = html.Replace(tags, "");
                            int head = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
                            if (head >= 0) html = html.Insert(head, tags);
                            if (html != orig)
                            {
                                WriteEntryText(zip, "index.html", html);
                                changed = true;
                            }
                        }
                        changed |= UpdateEntryFromFile(zip, "portable/portable.css", Path.Combine(perso, "portable.css"));
                        changed |= UpdateEntryFromFile(zip, "portable/portable.js", Path.Combine(perso, "portable.js"));
                        string fonds = Path.Combine(perso, "Fonds");
                        if (Directory.Exists(fonds))
                        {
                            foreach (string file in Directory.GetFiles(fonds, "*.*"))
                            {
                                string ext = Path.GetExtension(file).ToLowerInvariant();
                                if (ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp") continue;
                                string name = Path.GetFileNameWithoutExtension(file).ToLowerInvariant();
                                if (name.StartsWith("_")) continue;
                                changed |= UpdateEntryFromFile(zip, "portable/fonds/" + name + ".jpg", file);
                            }
                        }
                    }
                    if (changed) Log(baseDir, "Personnalisation synchronisée dans xpui.spa");
                    return;
                }
                catch (Exception ex)
                {
                    error = ex.Message;
                    if (attempt < 2) Thread.Sleep(350);
                }
            }
            Log(baseDir, "Synchro personnalisation (xpui.spa occupé ?): " + error);
        }

        private class SpaState
        {
            public bool Open = false;
            public bool HasPortableJs = false;
            public bool HasPortableCss = false;
            public bool HasHtmlTags = false;
            public bool HasConfig = false;
            public bool HasPatch = false;
            public bool HasAdsOn = false;
            public bool HasLocalhost = false;
        }

        private static SpaState InspectSpa(string spaPath)
        {
            SpaState st = new SpaState();
            try
            {
                if (!File.Exists(spaPath)) return st;
                using (FileStream fs = new FileStream(spaPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (ZipArchive zip = new ZipArchive(fs, ZipArchiveMode.Read))
                {
                    st.Open = true;
                    st.HasPortableJs = zip.GetEntry("portable/portable.js") != null;
                    st.HasPortableCss = zip.GetEntry("portable/portable.css") != null;
                    st.HasConfig = zip.GetEntry("portable/config.js") != null;
                    string html = ReadEntryText(zip, "index.html");
                    if (html != null && html.IndexOf("/portable/portable.js", StringComparison.Ordinal) >= 0 && html.IndexOf("/portable/portable.css", StringComparison.Ordinal) >= 0) st.HasHtmlTags = true;
                    ZipArchiveEntry entry = zip.GetEntry("xpui.js");
                    if (entry != null)
                    {
                        string tail = "";
                        using (StreamReader sr = new StreamReader(entry.Open(), Encoding.UTF8))
                        {
                            char[] buf = new char[65536];
                            int n;
                            while ((n = sr.Read(buf, 0, buf.Length)) > 0)
                            {
                                string chunk = tail + new string(buf, 0, n);
                                if (!st.HasPatch && chunk.IndexOf("Patched by SpotX", StringComparison.Ordinal) >= 0) st.HasPatch = true;
                                if (!st.HasAdsOn && chunk.IndexOf("adsEnabled:!0", StringComparison.Ordinal) >= 0) st.HasAdsOn = true;
                                if (!st.HasLocalhost && chunk.IndexOf("/localhost/", StringComparison.Ordinal) >= 0) st.HasLocalhost = true;
                                tail = chunk.Length > 64 ? chunk.Substring(chunk.Length - 64) : chunk;
                            }
                        }
                    }
                }
            }
            catch { st.Open = false; }
            return st;
        }

        private static bool SpaIsHealthy(SpaState st)
        {
            return st.Open && st.HasPortableJs && st.HasPortableCss && st.HasHtmlTags && st.HasConfig && st.HasPatch && !st.HasAdsOn && st.HasLocalhost;
        }

        /* Auto-réparation : quand Spotify est mis à jour, il remplace App\Apps\xpui.spa par l'original
           (sans personnalisation ni patch anti-pub). On restaure alors la référence patchée du paquet. */
        private static bool RepairSpaIfNeeded(string baseDir)
        {
            try
            {
                string apps = Path.Combine(baseDir, @"App\Apps");
                string spa = Path.Combine(apps, "xpui.spa");
                string refSpa = Path.Combine(apps, ReferenceSpaName);
                SpaState current = InspectSpa(spa);
                if (SpaIsHealthy(current)) return false;
                if (!File.Exists(refSpa))
                {
                    Log(baseDir, "Auto-réparation impossible : référence " + ReferenceSpaName + " absente du dossier App\\Apps");
                    return false;
                }
                SpaState reference = InspectSpa(refSpa);
                if (!SpaIsHealthy(reference))
                {
                    Log(baseDir, "Auto-réparation impossible : la référence " + ReferenceSpaName + " est invalide");
                    return false;
                }
                // Conserve une copie du fichier remplacé par Spotify (écrasée à chaque réparation).
                if (File.Exists(spa))
                {
                    try { File.Copy(spa, Path.Combine(apps, "xpui.replaced.bak"), true); } catch { }
                }
                Exception last = null;
                for (int attempt = 0; attempt < 5; attempt++)
                {
                    try { File.Copy(refSpa, spa, true); last = null; break; }
                    catch (Exception ex) { last = ex; Thread.Sleep(350); }
                }
                if (!SpaIsHealthy(InspectSpa(spa)))
                {
                    Log(baseDir, "Auto-réparation xpui.spa échouée" + (last != null ? " : " + last.Message : ""));
                    return false;
                }
                Log(baseDir, "Auto-réparation : xpui.spa remplacé (mise à jour Spotify ?) -> référence " + ReferenceSpaName + " restaurée");
                return true;
            }
            catch (Exception ex)
            {
                Log(baseDir, "Auto-réparation xpui.spa : " + ex.Message);
                return false;
            }
        }

        private static string GetSpotifyVersion(string baseDir)
        {
            try
            {
                string exe = Path.Combine(baseDir, @"App\Spotify.exe");
                if (!File.Exists(exe)) return "";
                FileVersionInfo vi = FileVersionInfo.GetVersionInfo(exe);
                string v = (vi.ProductVersion ?? "").Trim();
                if (v.Length == 0) v = (vi.FileVersion ?? "").Trim();
                if (v.Length > 40) v = v.Substring(0, 40);
                return v;
            }
            catch { return ""; }
        }

        /* Vérifie au lancement que le patch anti-pub SpotX est bien présent dans xpui.js
           (adsEnabled:!0 supprimé + marqueur « Patched by SpotX »). Journal uniquement. */
        private static void LogAdBlockStatus(string baseDir)
        {
            try
            {
                SpaState st = InspectSpa(Path.Combine(baseDir, @"App\Apps\xpui.spa"));
                if (!st.Open) return;
                if (st.HasPatch && !st.HasAdsOn && st.HasLocalhost)
                    Log(baseDir, "Anti-pub : patch SpotX actif dans xpui.js (pubs audio coupées à la source)");
                else
                    Log(baseDir, "Anti-pub : patch SpotX incomplet dans xpui.js (marqueur=" + st.HasPatch + ", adsEnabled:!0=" + st.HasAdsOn + ", endpoints=" + st.HasLocalhost + ")");
            }
            catch (Exception ex) { Log(baseDir, "Anti-pub : vérification impossible (" + ex.Message + ")"); }
        }

        private static void WriteConfigJs(string baseDir, Config cfg, MediaServerInfo media, bool spaRepaired)
        {
            string spa = Path.Combine(baseDir, @"App\Apps\xpui.spa");
            if (!File.Exists(spa)) return;
            string js = "window.SPOTIFY_PORTABLE_CONFIG = {" +
                "\"pseudo\":\"" + JsonEscape(cfg.Pseudo) + "\"," +
                "\"accent\":\"" + JsonEscape(cfg.Accent) + "\"," +
                "\"background\":\"" + JsonEscape(cfg.Background) + "\"," +
                "\"compact\":" + (cfg.Compact ? "true" : "false") + "," +
                "\"reduceMotion\":" + (cfg.ReduceMotion ? "true" : "false") + "," +
                "\"hideCanvas\":" + (cfg.HideCanvas ? "true" : "false") + "," +
                "\"cleanHome\":" + (cfg.CleanHome ? "true" : "false") + "," +
                "\"memoryMode\":" + (cfg.MemoryMode ? "true" : "false") + "," +
                "\"wallpaper\":\"" + JsonEscape(cfg.Wallpaper) + "\"," +
                "\"panelOpacity\":" + cfg.PanelOpacity + "," +
                "\"launcherRev\":" + cfg.LauncherRev + "," +
                "\"mediaPort\":" + (media != null ? media.Port : 0) + "," +
                "\"mediaToken\":\"" + JsonEscape(media != null ? media.Token : "") + "\"," +
                "\"launcherVersion\":\"" + JsonEscape(AppVersion) + "\"," +
                "\"serverVersion\":\"" + JsonEscape(MediaServer.ServerVersion) + "\"," +
                "\"spotifyVersion\":\"" + JsonEscape(GetSpotifyVersion(baseDir)) + "\"," +
                "\"spaRepaired\":" + (spaRepaired ? "true" : "false") + "};";
            Exception last = null;
            for (int attempt = 0; attempt < 15; attempt++)
            {
                try
                {
                    using (FileStream fs = new FileStream(spa, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite))
                    using (ZipArchive zip = new ZipArchive(fs, ZipArchiveMode.Update))
                    {
                        string existing = ReadEntryText(zip, "portable/config.js");
                        if (existing == js) return;
                        WriteEntryText(zip, "portable/config.js", js);
                    }
                    return;
                }
                catch (IOException ex) { last = ex; Thread.Sleep(400); }
                catch (Exception ex) { last = ex; break; }
            }
            Log(baseDir, "Config JS (xpui.spa occupé ?): " + (last != null ? last.Message : "inconnu"));
        }

        private static string BuildEnvironmentBlock(string baseDir)
        {
            SortedDictionary<string, string> env = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (System.Collections.DictionaryEntry de in Environment.GetEnvironmentVariables())
            {
                env[(string)de.Key] = (string)de.Value;
            }
            env["SPOTIFY_PORTABLE_ROOT"] = baseDir;
            env["APPDATA"] = Path.Combine(baseDir, @"Data\Roaming");
            env["LOCALAPPDATA"] = Path.Combine(baseDir, @"Data\Local");
            StringBuilder sb = new StringBuilder();
            foreach (KeyValuePair<string, string> kv in env)
            {
                sb.Append(kv.Key).Append('=').Append(kv.Value).Append('\0');
            }
            sb.Append('\0');
            return sb.ToString();
        }

        public static void Launch(string baseDir, Config cfg, string[] extraArgs, bool devMode, bool fresh, MediaServerInfo media)
        {
            string appDir = Path.Combine(baseDir, "App");
            string appExe = Path.Combine(appDir, "Spotify.exe");
            if (!File.Exists(appExe)) throw new FileNotFoundException("Spotify.exe est introuvable dans le dossier App.", appExe);

            EnsureProfile(baseDir, cfg, fresh);
            bool spaRepaired = RepairSpaIfNeeded(baseDir);
            SyncPortableAssets(baseDir);
            LogAdBlockStatus(baseDir);
            WriteConfigJs(baseDir, cfg, media, spaRepaired);

            string cache = Path.Combine(baseDir, @"Data\Cache");
            StringBuilder cmd = new StringBuilder();
            cmd.Append('"').Append(appExe).Append('"');
            cmd.Append(" --cache-path=\"").Append(cache).Append('"');
            if (cfg.MemoryMode)
            {
                cmd.Append(" --enable-low-end-device-mode");
                int limit = cfg.RamLimit; if (limit < 128) limit = 128; if (limit > 512) limit = 512;
                cmd.Append(" --js-flags=--max-old-space-size=").Append(limit);
            }
            if (devMode)
            {
                // Débogage local uniquement (--dev) : jamais activé par défaut.
                cmd.Append(" --remote-debugging-port=9223 --remote-allow-origins=http://localhost:9223");
            }
            foreach (string a in extraArgs)
            {
                if (a.IndexOf(' ') >= 0) cmd.Append(" \"").Append(a.Replace("\"", "")).Append('"');
                else cmd.Append(' ').Append(a);
            }

            string envBlock = BuildEnvironmentBlock(baseDir);
            IntPtr envPtr = Marshal.StringToHGlobalUni(envBlock);
            try
            {
                STARTUPINFO si = new STARTUPINFO();
                si.cb = Marshal.SizeOf(typeof(STARTUPINFO));
                PROCESS_INFORMATION pi;
                bool ok = CreateProcessW(appExe, cmd, IntPtr.Zero, IntPtr.Zero, false,
                    CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT, envPtr, appDir, ref si, out pi);
                if (!ok) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());

                Log(baseDir, "Lancement PID " + pi.dwProcessId + " | pseudo=" + cfg.Pseudo + " | flags=" + cmd.ToString());

                // Injecte le petit crochet qui redirige le dossier de préférences (prefs/Users) vers Data\Roaming.
                string hookDll = Path.Combine(baseDir, @"Bin\PortableHook.dll");
                if (File.Exists(hookDll))
                {
                    try
                    {
                        IntPtr k32 = GetModuleHandleW("kernel32.dll");
                        IntPtr loadLibrary = GetProcAddress(k32, "LoadLibraryW");
                        byte[] bytes = Encoding.Unicode.GetBytes(hookDll + "\0");
                        IntPtr mem = VirtualAllocEx(pi.hProcess, IntPtr.Zero, (IntPtr)bytes.Length, 0x3000, 0x04);
                        if (mem != IntPtr.Zero && loadLibrary != IntPtr.Zero)
                        {
                            IntPtr written;
                            if (WriteProcessMemory(pi.hProcess, mem, bytes, (IntPtr)bytes.Length, out written))
                            {
                                IntPtr tid;
                                IntPtr th = CreateRemoteThread(pi.hProcess, IntPtr.Zero, IntPtr.Zero, loadLibrary, mem, 0, out tid);
                                if (th != IntPtr.Zero)
                                {
                                    WaitForSingleObject(th, 8000);
                                    IntPtr code;
                                    GetExitCodeThread(th, out code);
                                    CloseHandle(th);
                                    Log(baseDir, "Hook chargé (0x" + code.ToInt64().ToString("X") + ")");
                                }
                                else Log(baseDir, "CreateRemoteThread a échoué: " + Marshal.GetLastWin32Error());
                            }
                            VirtualFreeEx(pi.hProcess, mem, IntPtr.Zero, 0x8000);
                        }
                    }
                    catch (Exception ex) { Log(baseDir, "Injection hook: " + ex.Message); }
                }
                else Log(baseDir, "PortableHook.dll introuvable");

                ResumeThread(pi.hThread);
                CloseHandle(pi.hThread);
                CloseHandle(pi.hProcess);
            }
            finally
            {
                Marshal.FreeHGlobal(envPtr);
            }
        }
    }

    internal static class Theme
    {
        public static readonly Color Bg = Color.FromArgb(10, 11, 14);
        public static readonly Color Panel = Color.FromArgb(20, 22, 27);
        public static readonly Color Panel2 = Color.FromArgb(27, 30, 37);
        public static readonly Color Border = Color.FromArgb(46, 50, 60);
        public static readonly Color Text = Color.FromArgb(244, 246, 250);
        public static readonly Color Sub = Color.FromArgb(158, 166, 180);
        public static readonly Color Muted = Color.FromArgb(108, 116, 130);

        public static GraphicsPath Round(Rectangle r, int radius)
        {
            int d = radius * 2;
            if (d > r.Width) d = r.Width;
            if (d > r.Height) d = r.Height;
            GraphicsPath p = new GraphicsPath();
            if (d <= 0) { p.AddRectangle(r); return p; }
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        public static Color Lighten(Color c, float amt)
        {
            return Color.FromArgb(c.A,
                (int)Math.Min(255, c.R + (255 - c.R) * amt),
                (int)Math.Min(255, c.G + (255 - c.G) * amt),
                (int)Math.Min(255, c.B + (255 - c.B) * amt));
        }
        public static Color Darken(Color c, float amt)
        {
            return Color.FromArgb(c.A, (int)(c.R * (1 - amt)), (int)(c.G * (1 - amt)), (int)(c.B * (1 - amt)));
        }
        public static Color Alpha(Color c, int a) { return Color.FromArgb(Math.Max(0, Math.Min(255, a)), c.R, c.G, c.B); }
    }

    internal class RoundPanel : Panel
    {
        public int Radius = 22;
        public Color Fill = Theme.Panel;
        public Color BorderColor = Theme.Border;
        public bool Gradient = false;
        public Color Fill2 = Theme.Panel2;
        public RoundPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
            BackColor = Color.Transparent;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = Theme.Round(r, Radius))
            using (SolidBrush b = new SolidBrush(Fill))
            {
                if (Gradient)
                {
                    using (LinearGradientBrush lb = new LinearGradientBrush(r, Fill, Fill2, 25f)) e.Graphics.FillPath(lb, p);
                }
                else e.Graphics.FillPath(b, p);
                if (BorderColor != Color.Transparent)
                {
                    using (Pen pen = new Pen(BorderColor, 1f)) e.Graphics.DrawPath(pen, p);
                }
            }
        }
    }

    internal class AccentButton : Button
    {
        public Color Accent = Color.FromArgb(30, 215, 96);
        public int Radius = 10;
        public bool Ghost = false;
        private bool hover = false;
        private bool down = false;
        public AccentButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            Font = new Font("Segoe UI Semibold", 10.5f, FontStyle.Bold);
            Cursor = Cursors.Hand;
            BackColor = Color.Transparent;
            MouseEnter += delegate { hover = true; Invalidate(); };
            MouseLeave += delegate { hover = false; down = false; Invalidate(); };
            MouseDown += delegate { down = true; Invalidate(); };
            MouseUp += delegate { down = false; Invalidate(); };
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.Clear(Parent != null ? Parent.BackColor : Theme.Bg);
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = Theme.Round(r, Radius))
            {
                if (Ghost)
                {
                    Color fill = down ? Color.FromArgb(46, 48, 56) : hover ? Color.FromArgb(38, 40, 47) : Color.FromArgb(28, 30, 35);
                    using (SolidBrush b = new SolidBrush(fill)) e.Graphics.FillPath(b, p);
                    using (Pen pen = new Pen(hover ? Color.FromArgb(62, 65, 76) : Theme.Border, 1f)) e.Graphics.DrawPath(pen, p);
                    TextRenderer.DrawText(e.Graphics, Text, Font, r, hover ? Theme.Text : Color.FromArgb(226, 228, 234), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
                }
                else
                {
                    Color c = down ? Theme.Darken(Accent, 0.12f) : hover ? Theme.Lighten(Accent, 0.08f) : Accent;
                    using (SolidBrush b = new SolidBrush(c)) e.Graphics.FillPath(b, p);
                    Color tc = (Accent.R * 299 + Accent.G * 587 + Accent.B * 114) > 150000 ? Color.FromArgb(10, 12, 14) : Color.White;
                    TextRenderer.DrawText(e.Graphics, Text, Font, r, tc, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
                }
            }
        }
    }

    internal class SwatchButton : Button
    {
        public Color Swatch = Color.White;
        public bool Selected = false;
        private bool hover = false;
        public SwatchButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
            FlatStyle = FlatStyle.Flat; FlatAppearance.BorderSize = 0; Cursor = Cursors.Hand; BackColor = Color.Transparent;
            Size = new Size(32, 32);
            MouseEnter += delegate { hover = true; Invalidate(); };
            MouseLeave += delegate { hover = false; Invalidate(); };
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.Clear(Parent != null ? Parent.BackColor : Theme.Bg);
            if (Selected)
            {
                using (Pen p = new Pen(Color.FromArgb(236, 238, 242), 1.8f)) e.Graphics.DrawEllipse(p, 1.6f, 1.6f, Width - 4.2f, Height - 4.2f);
            }
            else if (hover)
            {
                using (Pen p = new Pen(Color.FromArgb(100, 255, 255, 255), 1.4f)) e.Graphics.DrawEllipse(p, 1.6f, 1.6f, Width - 4.2f, Height - 4.2f);
            }
            using (SolidBrush b = new SolidBrush(Swatch)) e.Graphics.FillEllipse(b, 5f, 5f, Width - 11f, Height - 11f);
        }
    }

    internal class ToggleSwitch : Control
    {
        private bool isChecked = false;
        public event EventHandler CheckedChanged;
        public bool Checked
        {
            get { return isChecked; }
            set { if (isChecked != value) { isChecked = value; Invalidate(); } }
        }
        public Color Accent = Color.FromArgb(30, 215, 96);
        public ToggleSwitch()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            Size = new Size(38, 20); Cursor = Cursors.Hand; BackColor = Color.Transparent;
            Click += delegate { Checked = !Checked; if (CheckedChanged != null) CheckedChanged(this, EventArgs.Empty); };
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.Clear(Parent != null ? Parent.BackColor : Theme.Panel);
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = Theme.Round(r, (Height - 1) / 2))
            using (SolidBrush b = new SolidBrush(isChecked ? Accent : Color.FromArgb(58, 62, 73))) e.Graphics.FillPath(b, p);
            int d = Height - 6;
            int x = isChecked ? Width - d - 3 : 3;
            using (SolidBrush kb = new SolidBrush(Color.White)) e.Graphics.FillEllipse(kb, x, 3, d, d);
        }
    }

    internal class DarkMenuColors : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground { get { return Theme.Panel; } }
        public override Color ImageMarginGradientBegin { get { return Theme.Panel; } }
        public override Color ImageMarginGradientMiddle { get { return Theme.Panel; } }
        public override Color ImageMarginGradientEnd { get { return Theme.Panel; } }
        public override Color MenuBorder { get { return Theme.Border; } }
        public override Color MenuItemBorder { get { return Color.FromArgb(60, 63, 74); } }
        public override Color MenuItemSelected { get { return Color.FromArgb(42, 45, 54); } }
        public override Color MenuItemSelectedGradientBegin { get { return Color.FromArgb(42, 45, 54); } }
        public override Color MenuItemSelectedGradientEnd { get { return Color.FromArgb(42, 45, 54); } }
        public override Color CheckBackground { get { return Theme.Panel; } }
        public override Color CheckSelectedBackground { get { return Color.FromArgb(42, 45, 54); } }
        public override Color CheckPressedBackground { get { return Color.FromArgb(42, 45, 54); } }
    }

    internal class DarkMenuRenderer : ToolStripProfessionalRenderer
    {
        public Color AccentColor = Color.FromArgb(30, 215, 96);
        public DarkMenuRenderer() : base(new DarkMenuColors()) { RoundedEdges = false; }
        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            bool sel = e.Item.Selected || e.Item.Pressed;
            using (SolidBrush b = new SolidBrush(sel ? Color.FromArgb(42, 45, 54) : Theme.Panel))
                e.Graphics.FillRectangle(b, new Rectangle(0, 0, e.Item.Width, e.Item.Height));
        }
        protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e)
        {
            Rectangle r = e.ImageRectangle;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (Pen p = new Pen(AccentColor, 1.8f))
            {
                p.StartCap = LineCap.Round; p.EndCap = LineCap.Round;
                int cx = r.X + r.Width / 2, cy = r.Y + r.Height / 2;
                e.Graphics.DrawLines(p, new Point[] { new Point(cx - 4, cy), new Point(cx - 1, cy + 3), new Point(cx + 4, cy - 3) });
            }
        }
    }

    /* Liste déroulante sombre et plate, cohérente avec les champs du panneau. */
    internal class FlatSelect : Control
    {
        private readonly List<string> items = new List<string>();
        private int selectedIndex = -1;
        private bool hover = false;
        private ContextMenuStrip menu;
        public Color AccentColor = Color.FromArgb(30, 215, 96);
        public event EventHandler SelectedIndexChanged;

        public FlatSelect()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            BackColor = Theme.Bg;
            Font = new Font("Segoe UI", 9.5f);
            Cursor = Cursors.Hand;
            TabStop = true;
            Size = new Size(200, 32);
            MouseEnter += delegate { hover = true; Invalidate(); };
            MouseLeave += delegate { hover = false; Invalidate(); };
            MouseDown += delegate { Focus(); OpenMenu(); };
            KeyDown += delegate(object s, KeyEventArgs e)
            {
                if (e.KeyCode == Keys.Down || e.KeyCode == Keys.Right)
                {
                    e.Handled = true;
                    if (e.Alt) OpenMenu(); else Step(1);
                }
                else if (e.KeyCode == Keys.Up || e.KeyCode == Keys.Left) { e.Handled = true; Step(-1); }
                else if (e.KeyCode == Keys.Enter || e.KeyCode == Keys.Space) { e.Handled = true; OpenMenu(); }
            };
            GotFocus += delegate { Invalidate(); };
            LostFocus += delegate { Invalidate(); };
        }

        public List<string> Items { get { return items; } }
        public int SelectedIndex
        {
            get { return selectedIndex; }
            set
            {
                int v = value;
                if (v < -1) v = -1;
                if (v >= items.Count) v = items.Count - 1;
                if (v != selectedIndex)
                {
                    selectedIndex = v;
                    Invalidate();
                    if (SelectedIndexChanged != null) SelectedIndexChanged(this, EventArgs.Empty);
                }
            }
        }

        private void Step(int d)
        {
            if (items.Count == 0) return;
            int n = selectedIndex + d;
            if (n < 0) n = items.Count - 1;
            if (n >= items.Count) n = 0;
            SelectedIndex = n;
        }

        private void OpenMenu()
        {
            if (items.Count == 0) return;
            if (menu != null) { try { menu.Close(); menu.Dispose(); } catch { } }
            menu = new ContextMenuStrip();
            menu.ShowImageMargin = false;
            menu.ShowCheckMargin = true;
            menu.Font = new Font("Segoe UI", 9.5f);
            menu.BackColor = Theme.Panel;
            menu.ForeColor = Theme.Text;
            menu.Renderer = new DarkMenuRenderer { AccentColor = AccentColor };
            menu.MinimumSize = new Size(Width, 0);
            menu.MaximumSize = new Size(Width, 460);
            for (int i = 0; i < items.Count; i++)
            {
                int idx = i;
                ToolStripMenuItem mi = new ToolStripMenuItem(items[i]);
                mi.ForeColor = Theme.Text;
                mi.BackColor = Theme.Panel;
                mi.Padding = new Padding(4, 4, 4, 4);
                mi.Checked = (i == selectedIndex);
                mi.Click += delegate { SelectedIndex = idx; };
                menu.Items.Add(mi);
            }
            menu.Closed += delegate { Invalidate(); };
            menu.Show(this, new Point(0, Height + 2));
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = Theme.Round(r, 8))
            {
                using (SolidBrush b = new SolidBrush(Theme.Panel)) e.Graphics.FillPath(b, p);
                Color bc = Focused ? AccentColor : hover ? Color.FromArgb(62, 65, 76) : Theme.Border;
                using (Pen pen = new Pen(bc, 1f)) e.Graphics.DrawPath(pen, p);
            }
            string txt = (selectedIndex >= 0 && selectedIndex < items.Count) ? items[selectedIndex] : "";
            Rectangle tr = new Rectangle(12, 0, Width - 44, Height);
            TextRenderer.DrawText(e.Graphics, txt, Font, tr, Color.FromArgb(232, 234, 238), TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.EndEllipsis);
            using (Pen cp = new Pen(Theme.Sub, 1.6f))
            {
                cp.StartCap = LineCap.Round; cp.EndCap = LineCap.Round;
                int cx = Width - 22, cy = Height / 2 - 1;
                e.Graphics.DrawLines(cp, new Point[] { new Point(cx - 4, cy - 2), new Point(cx, cy + 2), new Point(cx + 4, cy - 2) });
            }
        }
    }

    internal class SettingsForm : Form
    {
        public Config Result;
        private readonly bool firstRun;
        private readonly Config original;
        private readonly string baseDir;
        private readonly List<AccentButton> accentButtons = new List<AccentButton>();
        private Color accent;
        private string background;
        private string wallpaper;
        private int panelOpacity;
        private bool reduceMotion, cleanHome, memoryMode, hideCanvas;
        private TextBox pseudoBox;
        private Label errorLabel;
        private FlatSelect wallpaperBox;
        private List<string> wallpaperIds = new List<string>();
        private List<SwatchButton> swatches = new List<SwatchButton>();
        private List<Panel> ambienceTiles = new List<Panel>();
        private AccentButton launchBtn;
        private AccentButton customColorBtn;

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

        private static readonly string[] Palette = new string[] { "#1ed760", "#ff7a59", "#ff4f8b", "#9b7bff", "#4ea8ff", "#ffc857" };

        public SettingsForm(Config cfg, bool first, string baseDirPath)
        {
            firstRun = first;
            original = cfg;
            baseDir = baseDirPath;
            accent = ColorTranslator.FromHtml(Config.NormalizeColor(cfg.Accent, "#1ed760"));
            background = Config.NormalizeBackground(cfg.Background);
            wallpaper = Config.NormalizeWallpaper(cfg.Wallpaper);
            panelOpacity = cfg.PanelOpacity;
            reduceMotion = cfg.ReduceMotion; cleanHome = cfg.CleanHome; memoryMode = cfg.MemoryMode; hideCanvas = cfg.HideCanvas;

            Text = firstRun ? "Spotify Portable" : "Réglages Spotify Portable";
            ClientSize = new Size(560, 734);
            StartPosition = FormStartPosition.CenterScreen;
            int maxH = Screen.PrimaryScreen.WorkingArea.Height - 60;
            if (ClientSize.Height > maxH) { ClientSize = new Size(560, Math.Max(460, maxH)); AutoScroll = true; }
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            BackColor = Theme.Bg;
            ForeColor = Theme.Text;
            Font = new Font("Segoe UI", 9.5f);
            DoubleBuffered = true;

            // En-tête sobre : une marque discrète, un titre, une ligne de contexte.
            Panel mark = new Panel();
            mark.Location = new Point(24, 18); mark.Size = new Size(34, 34); mark.BackColor = Theme.Bg;
            mark.Tag = "accent-mark";
            mark.Paint += delegate(object s, PaintEventArgs pe)
            {
                pe.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle rr = new Rectangle(0, 0, 33, 33);
                using (GraphicsPath gp = Theme.Round(rr, 8))
                {
                    using (SolidBrush b = new SolidBrush(Color.FromArgb(24, 26, 31))) pe.Graphics.FillPath(b, gp);
                    using (Pen pen = new Pen(Theme.Border, 1f)) pe.Graphics.DrawPath(pen, gp);
                }
                using (Font nf = new Font("Segoe UI Symbol", 13f, FontStyle.Regular))
                    TextRenderer.DrawText(pe.Graphics, "♪", nf, rr, accent, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            };
            Controls.Add(mark);

            Label title = new Label();
            title.Text = firstRun ? "Bienvenue sur Spotify Portable" : "Réglages Spotify Portable";
            title.Font = new Font("Segoe UI Semibold", 14.5f, FontStyle.Bold); title.ForeColor = Theme.Text; title.AutoSize = false;
            title.Location = new Point(70, 13); title.Size = new Size(466, 27); title.BackColor = Theme.Bg;
            Controls.Add(title);

            Label sub = new Label();
            sub.Text = firstRun
                ? "Choisis juste ton pseudo pour commencer. Aucun compte Spotify n'est requis."
                : "Aucun compte requis. La session Spotify de ce PC est reprise si elle existe.";
            sub.Font = new Font("Segoe UI", 9f); sub.ForeColor = Theme.Sub; sub.AutoSize = false;
            sub.Location = new Point(71, 40); sub.Size = new Size(465, 18); sub.BackColor = Theme.Bg;
            Controls.Add(sub);

            Panel rule = new Panel();
            rule.Location = new Point(24, 68); rule.Size = new Size(512, 1); rule.BackColor = Theme.Border;
            Controls.Add(rule);

            // Pseudo
            Controls.Add(MakeSection("Pseudo", 24, 80));
            RoundPanel pseudoWrap = new RoundPanel();
            pseudoWrap.Radius = 10; pseudoWrap.Fill = Theme.Panel; pseudoWrap.BorderColor = Theme.Border;
            pseudoWrap.Location = new Point(24, 102); pseudoWrap.Size = new Size(512, 40);
            Controls.Add(pseudoWrap);
            pseudoBox = new TextBox();
            pseudoBox.BorderStyle = BorderStyle.None; pseudoBox.BackColor = Theme.Panel; pseudoBox.ForeColor = Theme.Text;
            pseudoBox.Font = new Font("Segoe UI", 11.5f);
            pseudoBox.Location = new Point(12, 7); pseudoBox.Size = new Size(488, 26); pseudoBox.MaxLength = 24;
            pseudoBox.Text = cfg.Pseudo ?? "";
            pseudoWrap.Controls.Add(pseudoBox);
            pseudoWrap.Click += delegate { pseudoBox.Focus(); };
            pseudoBox.Enter += delegate { pseudoWrap.BorderColor = accent; pseudoWrap.Invalidate(); };
            pseudoBox.Leave += delegate { pseudoWrap.BorderColor = Theme.Border; pseudoWrap.Invalidate(); };
            SendMessage(pseudoBox.Handle, 0x1501, 1, "Ton pseudo…");

            errorLabel = new Label();
            errorLabel.Text = ""; errorLabel.ForeColor = Color.FromArgb(255, 130, 134); errorLabel.Font = new Font("Segoe UI", 8.5f);
            errorLabel.Location = new Point(26, 146); errorLabel.Size = new Size(508, 16); errorLabel.BackColor = Theme.Bg;
            Controls.Add(errorLabel);

            // Accent
            Controls.Add(MakeSection("Couleur d'accent", 24, 172));
            int sx = 24;
            foreach (string hex in Palette)
            {
                Color c = ColorTranslator.FromHtml(hex);
                SwatchButton sb = new SwatchButton();
                sb.Swatch = c; sb.Location = new Point(sx, 194); sb.Selected = (SameColor(c, accent));
                sb.Click += delegate(object s, EventArgs e)
                {
                    accent = ((SwatchButton)s).Swatch;
                    foreach (SwatchButton b in swatches) { b.Selected = SameColor(b.Swatch, accent); b.Invalidate(); }
                    RefreshAccentUi();
                };
                swatches.Add(sb); Controls.Add(sb); sx += 38;
            }
            customColorBtn = new AccentButton();
            customColorBtn.Ghost = true; customColorBtn.Radius = 8; customColorBtn.Text = "Personnalisée…";
            customColorBtn.Font = new Font("Segoe UI", 9f, FontStyle.Regular);
            customColorBtn.Location = new Point(256, 194); customColorBtn.Size = new Size(150, 32);
            customColorBtn.Click += delegate
            {
                using (ColorDialog cd = new ColorDialog())
                {
                    cd.Color = accent; cd.FullOpen = true;
                    if (cd.ShowDialog() == DialogResult.OK)
                    {
                        accent = cd.Color;
                        foreach (SwatchButton b in swatches) { b.Selected = SameColor(b.Swatch, accent); b.Invalidate(); }
                        RefreshAccentUi();
                    }
                }
            };
            Controls.Add(customColorBtn);

            // Thèmes (8 tuiles sur 2 rangées)
            Controls.Add(MakeSection("Thème", 24, 242));
            for (int i = 0; i < Config.ThemeIds.Length; i++)
            {
                string key = Config.ThemeIds[i];
                Panel tile = new Panel();
                tile.Location = new Point(24 + (i % 4) * 130, 264 + (i / 4) * 50); tile.Size = new Size(122, 42); tile.Cursor = Cursors.Hand; tile.BackColor = Theme.Bg;
                tile.Tag = key;
                tile.Paint += delegate(object s, PaintEventArgs pe)
                {
                    Panel t = (Panel)s; string k = (string)t.Tag; bool sel = k == background;
                    pe.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                    Rectangle rr = new Rectangle(0, 0, t.Width - 1, t.Height - 1);
                    using (GraphicsPath gp = Theme.Round(rr, 8))
                    {
                        Color c1, c2;
                        ThemeColors(k, out c1, out c2);
                        using (LinearGradientBrush lb = new LinearGradientBrush(rr, c1, c2, 35f)) pe.Graphics.FillPath(lb, gp);
                        using (Pen pen = new Pen(sel ? accent : Theme.Alpha(Color.White, 22), sel ? 1.8f : 1f)) pe.Graphics.DrawPath(pen, gp);
                    }
                    using (GraphicsPath bp = Theme.Round(new Rectangle(10, 9, 12, 3), 1))
                    using (SolidBrush ab = new SolidBrush(ThemeAccentColor(k))) pe.Graphics.FillPath(ab, bp);
                    if (sel)
                    {
                        using (SolidBrush db = new SolidBrush(accent)) pe.Graphics.FillEllipse(db, t.Width - 16, 8, 6, 6);
                    }
                    using (Font f = new Font("Segoe UI Semibold", 8.5f, FontStyle.Bold))
                        TextRenderer.DrawText(pe.Graphics, ThemeName(k), f, new Rectangle(9, t.Height - 21, t.Width - 28, 16), Color.White, TextFormatFlags.Left | TextFormatFlags.VerticalCenter);
                };
                tile.Click += delegate(object s, EventArgs e)
                {
                    background = (string)((Panel)s).Tag;
                    foreach (Panel p in ambienceTiles) p.Invalidate();
                };
                ambienceTiles.Add(tile); Controls.Add(tile);
            }

            // Fond d'écran
            Controls.Add(MakeSection("Fond d'écran", 24, 372));
            wallpaperBox = new FlatSelect();
            wallpaperBox.Font = new Font("Segoe UI", 9.5f);
            wallpaperBox.Location = new Point(24, 394); wallpaperBox.Size = new Size(512, 32);
            wallpaperBox.AccentColor = accent;
            wallpaperBox.Tag = "accent-select";
            for (int i = 0; i < Config.WallpaperIds.Length; i++)
            {
                wallpaperIds.Add(Config.WallpaperIds[i]);
                wallpaperBox.Items.Add(Config.WallpaperNames[i]);
            }
            if (wallpaper == "custom")
            {
                wallpaperIds.Add("custom");
                wallpaperBox.Items.Add("Mon image (définie dans l'application)");
            }
            int wsel = wallpaperIds.IndexOf(wallpaper);
            if (wsel < 0) wsel = 1;
            wallpaperBox.SelectedIndex = wsel;
            Controls.Add(wallpaperBox);

            // Options
            Controls.Add(MakeSection("Options", 24, 442));
            RoundPanel optPanel = new RoundPanel();
            optPanel.Radius = 10; optPanel.Fill = Theme.Panel; optPanel.BorderColor = Theme.Border;
            optPanel.Location = new Point(24, 464); optPanel.Size = new Size(512, 126);
            Controls.Add(optPanel);

            AddToggleRow(optPanel, 0, "Mode économie de mémoire", "Moins de RAM, même son (recommandé)", memoryMode, delegate(bool v) { memoryMode = v; });
            AddToggleRow(optPanel, 42, "Accueil épuré", "Masque pubs, podcasts, onboarding et liens inutiles", cleanHome, delegate(bool v) { cleanHome = v; });
            AddToggleRow(optPanel, 84, "Réduire les animations", "Interface plus directe et plus fluide", reduceMotion, delegate(bool v) { reduceMotion = v; });
            for (int si = 1; si < 3; si++)
            {
                Panel sep = new Panel();
                sep.BackColor = Theme.Border; sep.Location = new Point(14, si * 42); sep.Size = new Size(484, 1);
                optPanel.Controls.Add(sep);
            }

            // Outils : raccourci Bureau, vidage du cache, dossier
            Controls.Add(MakeSection("Outils", 24, 604));
            AccentButton shortcutBtn = MakeToolButton("Raccourci Bureau", 24, 626, 165);
            shortcutBtn.Click += delegate { CreateDesktopShortcut(); };
            Controls.Add(shortcutBtn);

            AccentButton cacheBtn = MakeToolButton("Vider le cache…", 197, 626, 165);
            cacheBtn.Click += delegate { ClearCacheWithConfirm(); };
            Controls.Add(cacheBtn);

            AccentButton folderBtn = MakeToolButton("Ouvrir le dossier", 370, 626, 166);
            folderBtn.Click += delegate { try { Process.Start("explorer.exe", baseDir); } catch { } };
            Controls.Add(folderBtn);

            launchBtn = new AccentButton();
            launchBtn.Accent = accent; launchBtn.Radius = 10; launchBtn.Text = "Lancer Spotify";
            launchBtn.Font = new Font("Segoe UI Semibold", 11f, FontStyle.Bold);
            launchBtn.Location = new Point(24, 674); launchBtn.Size = new Size(512, 42);
            launchBtn.Click += delegate { TryLaunch(); };
            Controls.Add(launchBtn);
            accentButtons.Add(launchBtn);
            accentButtons.Add(customColorBtn);
            accentButtons.Add(shortcutBtn);
            accentButtons.Add(cacheBtn);
            accentButtons.Add(folderBtn);

            AcceptButton = launchBtn;
            Shown += delegate
            {
                pseudoBox.Focus(); pseudoBox.SelectAll();
                int dark = 1;
                try { DwmSetWindowAttribute(this.Handle, 20, ref dark, sizeof(int)); } catch { }
            };
            pseudoBox.KeyDown += delegate(object s, KeyEventArgs e) { if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; TryLaunch(); } };
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, string lParam);

        private Label MakeSection(string text, int x, int y)
        {
            Label l = new Label();
            l.Text = text; l.ForeColor = Theme.Text; l.Font = new Font("Segoe UI Semibold", 10f, FontStyle.Bold);
            l.Location = new Point(x, y); l.AutoSize = false; l.Size = new Size(512, 18); l.BackColor = Theme.Bg;
            return l;
        }

        private void AddToggleRow(RoundPanel parent, int y, string title, string desc, bool value, Action<bool> setter)
        {
            Label t = new Label();
            t.Text = title; t.ForeColor = Theme.Text; t.Font = new Font("Segoe UI Semibold", 9.5f, FontStyle.Bold);
            t.Location = new Point(14, y + 5); t.Size = new Size(410, 18); t.BackColor = parent.Fill;
            parent.Controls.Add(t);
            Label d = new Label();
            d.Text = desc; d.ForeColor = Theme.Sub; d.Font = new Font("Segoe UI", 8.25f);
            d.Location = new Point(14, y + 22); d.Size = new Size(420, 16); d.BackColor = parent.Fill;
            parent.Controls.Add(d);
            ToggleSwitch ts = new ToggleSwitch();
            ts.Accent = accent; ts.Checked = value; ts.Location = new Point(parent.Width - 38 - 14, y + 11);
            ts.CheckedChanged += delegate { setter(ts.Checked); };
            parent.Controls.Add(ts);
            ts.Tag = "toggle";
        }

        private AccentButton MakeToolButton(string text, int x, int y, int w)
        {
            AccentButton b = new AccentButton();
            b.Ghost = true; b.Radius = 8; b.Text = text; b.Font = new Font("Segoe UI", 9f, FontStyle.Regular);
            b.Location = new Point(x, y); b.Accent = accent; b.Size = new Size(w, 32);
            return b;
        }

        /* Crée un raccourci « Spotify Portable.lnk » sur le Bureau via WScript.Shell (PowerShell masqué). */
        private void CreateDesktopShortcut()
        {
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string lnk = Path.Combine(desktop, "Spotify Portable.lnk");
                string exe = Path.Combine(baseDir, "Spotify Portable.exe");
                if (!File.Exists(exe)) { MessageBox.Show(this, "Spotify Portable.exe est introuvable dans :\n" + baseDir, "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
                string q = "'";
                string ps = "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(" + q + lnk.Replace(q, q + q) + q + ");" +
                            "$s.TargetPath=" + q + exe.Replace(q, q + q) + q + ";" +
                            "$s.WorkingDirectory=" + q + baseDir.Replace(q, q + q) + q + ";" +
                            "$s.IconLocation=" + q + exe.Replace(q, q + q) + ",0" + q + ";" +
                            "$s.Save()";
                ProcessStartInfo psi = new ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command \"" + ps + "\"");
                psi.CreateNoWindow = true; psi.UseShellExecute = false; psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process p = Process.Start(psi);
                if (p != null) p.WaitForExit(8000);
                if (File.Exists(lnk)) MessageBox.Show(this, "Raccourci créé sur le Bureau :\n" + lnk, "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Information);
                else MessageBox.Show(this, "Impossible de créer le raccourci sur le Bureau.", "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "Impossible de créer le raccourci :\n" + ex.Message, "Spotify Portable", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private static readonly string[] CacheDirNames = new string[] { "Cache", "Code Cache", "GPUCache", "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "ShaderCache", "GrShaderCache", "GraphiteDawnCache", "AutofillAiModelCache" };

        private static long DirSize(string dir)
        {
            long total = 0;
            try
            {
                foreach (string f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories)) { try { total += new FileInfo(f).Length; } catch { } }
            }
            catch { }
            return total;
        }

        private static string FormatSize(long bytes)
        {
            if (bytes >= 1024L * 1024 * 1024) return (bytes / (1024.0 * 1024 * 1024)).ToString("0.0") + " Go";
            if (bytes >= 1024L * 1024) return (bytes / (1024.0 * 1024)).ToString("0.0") + " Mo";
            if (bytes >= 1024) return (bytes / 1024.0).ToString("0") + " Ko";
            return bytes + " o";
        }

        private static long MeasureSafeCache(string cacheRoot)
        {
            long total = 0;
            if (!Directory.Exists(cacheRoot)) return 0;
            foreach (string name in CacheDirNames)
            {
                string p = Path.Combine(cacheRoot, name);
                if (Directory.Exists(p)) total += DirSize(p);
                string p2 = Path.Combine(Path.Combine(cacheRoot, "Default"), name);
                if (Directory.Exists(p2)) total += DirSize(p2);
            }
            return total;
        }

        /* Vide uniquement les caches web/graphiques : réglages, préréglages et session sont conservés. */
        private void ClearCacheWithConfirm()
        {
            try
            {
                string cacheRoot = Path.Combine(baseDir, @"Data\Cache");
                long before = MeasureSafeCache(cacheRoot);
                if (before <= 0)
                {
                    MessageBox.Show(this, "Aucun cache à vider pour le moment.", "Vider le cache", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (MessageBox.Show(this, "Vider le cache web et graphique (" + FormatSize(before) + ") ?\n\nTes réglages, préréglages et ta session sont conservés.\nSi Spotify Portable est ouvert, ferme-le d'abord (sinon certains fichiers seront ignorés).",
                        "Vider le cache", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
                foreach (string name in CacheDirNames)
                {
                    DeleteCacheDir(Path.Combine(cacheRoot, name));
                    DeleteCacheDir(Path.Combine(Path.Combine(cacheRoot, "Default"), name));
                }
                long after = MeasureSafeCache(cacheRoot);
                long freed = Math.Max(0, before - after);
                MessageBox.Show(this, "Cache vidé : " + FormatSize(freed) + " libérés." + (after > 0 ? "\n" + FormatSize(after) + " encore utilisés (probablement par Spotify s'il est ouvert)." : ""),
                    "Vider le cache", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "Erreur pendant le vidage du cache :\n" + ex.Message, "Vider le cache", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private static void DeleteCacheDir(string dir)
        {
            try
            {
                if (Directory.Exists(dir)) Directory.Delete(dir, true);
            }
            catch { }
        }

        private void RefreshAccentUi()
        {
            for (int i = 0; i < accentButtons.Count; i++) { accentButtons[i].Accent = accent; accentButtons[i].Invalidate(); }
            foreach (Control c in Controls)
            {
                RoundPanel rp = c as RoundPanel;
                if (rp != null && rp.Gradient) { rp.Fill2 = Theme.Alpha(accent, 55); rp.BorderColor = Theme.Alpha(accent, 70); rp.Invalidate(); }
                if ("accent-mark".Equals(c.Tag)) c.Invalidate();
                FlatSelect fsel = c as FlatSelect;
                if (fsel != null) { fsel.AccentColor = accent; fsel.Invalidate(); }
                if (pseudoBox != null && pseudoBox.Focused && rp != null && rp.Controls.Contains(pseudoBox)) { rp.BorderColor = accent; rp.Invalidate(); }
                UpdateToggles(c, accent);
            }
        }
        private void UpdateToggles(Control parent, Color a)
        {
            foreach (Control c in parent.Controls)
            {
                ToggleSwitch ts = c as ToggleSwitch;
                if (ts != null) { ts.Accent = a; ts.Invalidate(); }
                if (c.HasChildren) UpdateToggles(c, a);
            }
        }

        private void TryLaunch()
        {
            string pseudo = Program.CleanPseudo(pseudoBox.Text);
            if (pseudo.Length == 0)
            {
                errorLabel.Text = "Choisis un pseudo pour continuer (2 lettres minimum, pas de mot de passe).";
                pseudoBox.Focus();
                return;
            }
            if (pseudo.Length < 2)
            {
                errorLabel.Text = "Le pseudo doit faire au moins 2 caractères.";
                pseudoBox.Focus();
                return;
            }
            Result = new Config();
            Result.Pseudo = pseudo;
            Result.Accent = string.Format("#{0:x2}{1:x2}{2:x2}", accent.R, accent.G, accent.B);
            Result.Background = background;
            Result.Compact = false;
            Result.ReduceMotion = reduceMotion;
            Result.CleanHome = cleanHome;
            Result.HideCanvas = hideCanvas;
            Result.MemoryMode = memoryMode;
            Result.Wallpaper = wallpaperIds.Count > 0 ? wallpaperIds[Math.Max(0, wallpaperBox.SelectedIndex)] : "montagne";
            Result.PanelOpacity = panelOpacity;
            Result.RamLimit = 256;
            Result.LauncherRev = original.LauncherRev;
            DialogResult = DialogResult.OK;
            Close();
        }

        private static bool SameColor(Color a, Color b)
        {
            return Math.Abs(a.R - b.R) < 6 && Math.Abs(a.G - b.G) < 6 && Math.Abs(a.B - b.B) < 6;
        }

        public static string ThemeName(string key)
        {
            for (int i = 0; i < Config.ThemeIds.Length; i++) if (Config.ThemeIds[i] == key) return Config.ThemeNames[i];
            return "Soir";
        }

        public static Color ThemeAccentColor(string key)
        {
            if (key == "nuit") return Color.FromArgb(122, 162, 255);
            if (key == "aurore") return Color.FromArgb(255, 107, 181);
            if (key == "ocean") return Color.FromArgb(45, 212, 191);
            if (key == "foret") return Color.FromArgb(74, 222, 128);
            if (key == "ambre") return Color.FromArgb(251, 146, 60);
            if (key == "mono") return Color.FromArgb(229, 229, 229);
            return Color.FromArgb(30, 215, 96);
        }

        public static void ThemeColors(string key, out Color c1, out Color c2)
        {
            int r = 16, g = 16, b = 18;
            if (key == "nuit") { r = 11; g = 15; b = 25; }
            else if (key == "aurore") { r = 26; g = 13; b = 30; }
            else if (key == "ocean") { r = 8; g = 18; b = 25; }
            else if (key == "foret") { r = 11; g = 19; b = 15; }
            else if (key == "ambre") { r = 24; g = 16; b = 10; }
            else if (key == "mono") { r = 18; g = 18; b = 18; }
            else if (key == "noir") { r = 0; g = 0; b = 0; }
            c1 = Color.FromArgb(Math.Min(255, (int)(r * 2.1) + 10), Math.Min(255, (int)(g * 2.1) + 10), Math.Min(255, (int)(b * 2.1) + 12));
            c2 = Color.FromArgb(Math.Min(255, (int)(r * 0.7) + 3), Math.Min(255, (int)(g * 0.7) + 3), Math.Min(255, (int)(b * 0.7) + 4));
        }
    }
}
