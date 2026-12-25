package com.spotifyportable.android;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Recherche automatique des paroles : LRCLIB d'abord, puis QQ Music, NetEase, Lyrics.ovh et
 * Songsear en parallèle. Portage Java de la logique de Outils/Source/MediaServer.cs (v1.5.1),
 * avec cache local dans filesDir/lyrics-cache.json.
 */
public final class LyricsClient {
    private static final int MAX_LYRICS_CHARS = 200 * 1024;
    private static final int MAX_PROVIDER_CHARS = 512 * 1024;
    private static final String UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

    private static final Pattern QQ_MID = Pattern.compile("^[A-Za-z0-9]{6,24}$");
    private static final Pattern LRC_META = Pattern.compile("^\\s*\\[[a-zA-Z#]+:[^\\]]*\\]\\s*$");
    private static final Pattern LRC_STAMP = Pattern.compile("^(?:\\s*\\[\\d{1,3}:\\d{1,2}(?:[.:]\\d{1,3})?\\])+\\s*");
    private static final Pattern LRC_HAS_STAMP = Pattern.compile("\\[\\d{1,3}:\\d{1,2}(?:[.:]\\d{1,3})?\\]");
    private static final Pattern HTML_BR = Pattern.compile("<br\\s*/?>", Pattern.CASE_INSENSITIVE);
    private static final Pattern HTML_TAG = Pattern.compile("<[^>]+>");
    private static final Pattern TITLE_DASH = Pattern.compile("\\s+[-\\u2013\\u2014]\\s+.*$");
    private static final Pattern WS = Pattern.compile("\\s+");
    private static final Pattern ARTIST_SPLIT = Pattern.compile("\\s*(?:,|;|/|&|\\bfeat\\.?\\b|\\bft\\.?\\b|\\bwith\\b)\\s*", Pattern.CASE_INSENSITIVE);
    private static final Pattern ENTITY = Pattern.compile("&(#x?[0-9a-fA-F]+|[a-zA-Z]+);");

    private static final Object CACHE_LOCK = new Object();
    private static boolean cacheLoaded = false;
    private static final java.util.HashMap<String, JSONObject> cache = new java.util.HashMap<String, JSONObject>();

    private LyricsClient() { }

    /* ------------------------------ API publique ------------------------------ */

    public static String fetch(Context ctx, String rawTitle, String rawArtist, double duration, boolean online, boolean force) {
        String title = cleanText(rawTitle, 160);
        String artist = cleanText(rawArtist, 120);
        if (title.length() == 0) {
            return lyricsJson(false, "", false, "no_track", "Aucun morceau en cours.", false, "", "", "", 0, "", "");
        }
        double dur = duration > 0 ? duration : 0;
        String key = cacheKey(title, artist, dur);
        JSONObject entry = cacheGet(ctx, key);
        if (entry != null) {
            boolean found = entry.optBoolean("found", false);
            if (found && !force) {
                String src = js(entry, "source");
                if (src.length() == 0) src = "lrclib";
                return lyricsJson(true, src, true, "", "", entry.optBoolean("instrumental", false),
                        title, artist, js(entry, "album"), jn(entry, "duration"),
                        js(entry, "synced"), js(entry, "plain"));
            }
            if (!found && !force && online && cacheFresh(entry)) {
                return lyricsJson(false, "auto", true, "notfound", "Paroles introuvables pour ce morceau.", false, title, artist, "", 0, "", "");
            }
        }
        if (!online) {
            return lyricsJson(false, "", false, "offline_disabled", "Recherche de paroles en ligne désactivée (onglet Ambiance).", false, title, artist, "", 0, "", "");
        }
        boolean[] netErr = new boolean[] { false };
        Result res = fetchAuto(title, artist, dur, netErr);
        if (res == null) {
            if (netErr[0]) {
                return lyricsJson(false, "auto", false, "offline", "Aucune source de paroles joignable (pas de connexion ?).", false, title, artist, "", 0, "", "");
            }
            cachePut(ctx, key, false, false, title, artist, "", 0, "", "", "auto");
            return lyricsJson(false, "auto", false, "notfound", "Paroles introuvables pour ce morceau.", false, title, artist, "", 0, "", "");
        }
        String rTitle = res.title.length() > 0 ? res.title : title;
        String rArtist = res.artist.length() > 0 ? res.artist : artist;
        double rDur = res.duration > 0 ? res.duration : dur;
        cachePut(ctx, key, true, res.instrumental, rTitle, rArtist, res.album, rDur, res.synced, res.plain, res.source);
        return lyricsJson(true, res.source, false, "", "", res.instrumental, rTitle, rArtist, res.album, rDur, res.synced, res.plain);
    }

    /* ------------------------------ Cache local ------------------------------- */

    private static File cacheFile(Context ctx) {
        return new File(ctx.getFilesDir(), "lyrics-cache.json");
    }

    private static void loadCache(Context ctx) {
        synchronized (CACHE_LOCK) {
            if (cacheLoaded) return;
            cacheLoaded = true;
            try {
                File f = cacheFile(ctx);
                if (!f.exists() || f.length() <= 0) return;
                String txt = readFile(f, 8 * 1024 * 1024);
                JSONObject root = new JSONObject(txt);
                Iterator<String> it = root.keys();
                while (it.hasNext()) {
                    String k = it.next();
                    JSONObject e = root.optJSONObject(k);
                    if (e == null) continue;
                    // Anciennes entrées « introuvable » sans source : ignorées pour relancer la recherche.
                    if (!e.optBoolean("found", false) && js(e, "source").length() == 0) continue;
                    cache.put(k, e);
                }
            } catch (Exception ignored) { }
        }
    }

    private static void saveCache(Context ctx) {
        synchronized (CACHE_LOCK) {
            try {
                JSONObject root = new JSONObject();
                for (Map.Entry<String, JSONObject> kv : cache.entrySet()) root.put(kv.getKey(), kv.getValue());
                File f = cacheFile(ctx);
                File tmp = new File(f.getAbsolutePath() + ".tmp");
                writeFile(tmp, root.toString());
                if (f.exists() && !f.delete()) {
                    // Remplacement direct si le rename échoue.
                    writeFile(f, root.toString());
                    tmp.delete();
                    return;
                }
                if (!tmp.renameTo(f)) {
                    writeFile(f, root.toString());
                    tmp.delete();
                }
            } catch (Exception ignored) { }
        }
    }

    private static boolean cacheFresh(JSONObject entry) {
        long at = (long) jn(entry, "at");
        long ttl = entry.optBoolean("found", false) ? 30L * 24 * 3600 * 1000 : 24L * 3600 * 1000;
        return System.currentTimeMillis() - at < ttl;
    }

    private static JSONObject cacheGet(Context ctx, String key) {
        loadCache(ctx);
        synchronized (CACHE_LOCK) {
            JSONObject e = cache.get(key);
            return e == null ? null : e;
        }
    }

    private static void cachePut(Context ctx, String key, boolean found, boolean instrumental, String title, String artist,
                                 String album, double duration, String synced, String plain, String source) {
        loadCache(ctx);
        synchronized (CACHE_LOCK) {
            try {
                JSONObject e = new JSONObject();
                e.put("at", System.currentTimeMillis());
                e.put("found", found);
                e.put("instrumental", instrumental);
                e.put("title", title == null ? "" : title);
                e.put("artist", artist == null ? "" : artist);
                e.put("album", album == null ? "" : album);
                e.put("duration", duration);
                e.put("source", source == null ? "" : source);
                e.put("synced", synced == null ? "" : synced);
                e.put("plain", plain == null ? "" : plain);
                cache.put(key, e);
                if (cache.size() > 500) {
                    List<Map.Entry<String, JSONObject>> all = new ArrayList<Map.Entry<String, JSONObject>>(cache.entrySet());
                    Collections.sort(all, new Comparator<Map.Entry<String, JSONObject>>() {
                        @Override public int compare(Map.Entry<String, JSONObject> a, Map.Entry<String, JSONObject> b) {
                            return Long.compare((long) jn(a.getValue(), "at"), (long) jn(b.getValue(), "at"));
                        }
                    });
                    for (int i = 0; i < 100 && i < all.size(); i++) cache.remove(all.get(i).getKey());
                }
                saveCache(ctx);
            } catch (Exception ignored) { }
        }
    }

    /* ------------------------------ Normalisation ----------------------------- */

    /** Vrai pour les lettres latines (ASCII et blocs Latin Extended) : seules celles-ci sont décomposées (é -> e). */
    private static boolean isLatin(int cp) {
        if (cp < 0x80) return true;
        return (cp >= 0x00C0 && cp <= 0x024F)        // Latin-1 (lettres) + Latin Extended-A/B
                || (cp >= 0x1E00 && cp <= 0x1EFF)    // Latin Extended Additional
                || (cp >= 0x2C60 && cp <= 0x2C7F)    // Latin Extended-C
                || (cp >= 0xA720 && cp <= 0xA7FF)    // Latin Extended-D
                || (cp >= 0xAB30 && cp <= 0xAB6F);   // Latin Extended-E
    }

    static String normalizeLoose(String s) {
        if (s == null || s.length() == 0) return "";
        StringBuilder sb = new StringBuilder();
        boolean sp = false;
        for (int i = 0; i < s.length(); ) {
            int cp = s.codePointAt(i);
            i += Character.charCount(cp);
            int type = Character.getType(cp);
            if (type == Character.NON_SPACING_MARK || type == Character.COMBINING_SPACING_MARK
                    || type == Character.ENCLOSING_MARK) continue;
            if (isLatin(cp)) {
                // Décomposition NFD uniquement pour le latin (é -> e + accent, l'accent est retiré).
                // Les écritures non latines (japonais ゴ, coréen, cyrillique, arabe, CJK…) sont gardées telles quelles :
                // les décomposer puis retirer les marques transformerait par exemple ゴ en コ.
                String d;
                try { d = Normalizer.normalize(new String(Character.toChars(cp)), Normalizer.Form.NFD); }
                catch (Exception e) { d = new String(Character.toChars(cp)); }
                for (int j = 0; j < d.length(); ) {
                    int c2 = d.codePointAt(j);
                    j += Character.charCount(c2);
                    if (Character.getType(c2) == Character.NON_SPACING_MARK) continue;
                    if (Character.isLetterOrDigit(c2)) { sb.appendCodePoint(Character.toLowerCase(c2)); sp = false; }
                    else if (!sp && sb.length() > 0) { sb.append(' '); sp = true; }
                }
            } else if (Character.isLetterOrDigit(cp)) {
                // Lettres et chiffres de tous les alphabets (grec, cyrillique, arabe, CJK, japonais, coréen…)
                sb.appendCodePoint(Character.toLowerCase(cp));
                sp = false;
            } else if (!sp && sb.length() > 0) {
                sb.append(' ');
                sp = true;
            }
        }
        return sb.toString().trim();
    }

    private static String stripTitleExtras(String title) {
        if (title == null || title.length() == 0) return "";
        String s = title.replaceAll("\\s*[\\(\\[\\{][^\\)\\]\\}]*[\\)\\]\\}]", " ");
        s = WS.matcher(s).replaceAll(" ").trim();
        return s.length() > 0 ? s : title;
    }

    private static String firstArtist(String artist) {
        if (artist == null || artist.length() == 0) return "";
        String[] parts = ARTIST_SPLIT.split(artist);
        for (String p : parts) {
            String t = p.trim();
            if (t.length() > 0) return t;
        }
        return artist.trim();
    }

    private static String cleanText(String v, int max) {
        if (v == null || v.length() == 0) return "";
        StringBuilder sb = new StringBuilder(v.length());
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c < 32 || c == 127) { sb.append(' '); continue; }
            sb.append(c);
        }
        String s = WS.matcher(sb.toString()).replaceAll(" ").trim();
        if (s.length() > max) s = s.substring(0, max).trim();
        return s;
    }

    private static String cleanLyrics(String s) {
        if (s == null || s.length() == 0) return "";
        s = s.replace("\r\n", "\n").replace('\r', '\n').replace("\0", "").trim();
        if (s.length() > MAX_LYRICS_CHARS) s = s.substring(0, MAX_LYRICS_CHARS);
        return s;
    }

    private static String sha12(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] h = md.digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 12; i++) sb.append(String.format(Locale.ROOT, "%02x", h[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }

    private static String cacheKey(String title, String artist, double duration) {
        int dur = duration > 0 ? (int) Math.round(duration) : 0;
        return sha12(normalizeLoose(title) + "|" + normalizeLoose(artist) + "|" + dur);
    }

    /* ------------------------------ Correspondance ---------------------------- */

    private static String titleCore(String title) {
        String s = stripTitleExtras(title == null ? "" : title);
        s = TITLE_DASH.matcher(s).replaceAll(" ");
        return normalizeLoose(s);
    }

    private static String[] infoTokens(String normalized) {
        if (normalized == null || normalized.length() == 0) return new String[0];
        return normalized.split(" ");
    }

    private static boolean tokensContained(String[] small, String[] big) {
        if (small.length == 0 || big.length == 0) return false;
        for (String s : small) {
            boolean hit = false;
            for (String b : big) { if (s.equals(b)) { hit = true; break; } }
            if (!hit) return false;
        }
        return true;
    }

    /* 4 = identique (hors parenthèses / suffixe « - … »), 2 = proche, 0 = différent. */
    static int titleMatchScore(String queryTitle, String candTitle) {
        String qt = titleCore(queryTitle), ct = titleCore(candTitle);
        if (qt.length() == 0 || ct.length() == 0) return 0;
        if (qt.equals(ct)) return 4;
        if (qt.length() >= 3 && ct.length() >= 3 && (qt.contains(ct) || ct.contains(qt))) return 2;
        String[] qa = infoTokens(qt), ca = infoTokens(ct);
        if (qa.length >= 2 && ca.length >= 2 && (tokensContained(qa, ca) || tokensContained(ca, qa))) return 2;
        return 0;
    }

    static boolean artistMatch(String queryArtist, String candArtist) {
        String qa = normalizeLoose(firstArtist(queryArtist));
        if (qa.length() == 0) return true;
        String ca = normalizeLoose(candArtist);
        if (ca.length() == 0) return false;
        if (qa.equals(ca)) return true;
        String[] qt = infoTokens(qa), ct = infoTokens(ca);
        return tokensContained(qt, ct) || tokensContained(ct, qt);
    }

    private static final class Candidate {
        String id = "", title = "", artist = "", album = "";
        double duration = 0, score = 0;
    }

    private static double scoreCandidate(String title, String artist, double duration, String cTitle, String cArtist, double cDur, int index) {
        int ts = titleMatchScore(title, cTitle);
        if (ts == 0) return -1;
        if (!artistMatch(artist, cArtist)) return -1;
        double sc = ts + 3;
        if (duration > 0 && cDur > 0) {
            double diff = Math.abs(cDur - duration);
            if (diff <= 2.5) sc += 3;
            else if (diff <= 6) sc += 1.5;
            else if (diff <= 15) sc -= 0.5;
            else sc -= 3;
        }
        sc -= index * 0.02;
        return sc;
    }

    private static void sortCandidates(List<Candidate> list) {
        Collections.sort(list, new Comparator<Candidate>() {
            @Override public int compare(Candidate a, Candidate b) { return Double.compare(b.score, a.score); }
        });
    }

    private static String lyricsPlainFromLrc(String lrc) {
        if (lrc == null || lrc.length() == 0) return "";
        String[] lines = lrc.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
        StringBuilder sb = new StringBuilder();
        int blanks = 0;
        for (String l : lines) {
            if (LRC_META.matcher(l).matches()) continue;
            l = LRC_STAMP.matcher(l).replaceFirst("");
            int end = l.length();
            while (end > 0 && Character.isWhitespace(l.charAt(end - 1))) end--;
            l = l.substring(0, end);
            if (l.trim().length() == 0) {
                blanks++;
                if (sb.length() > 0 && blanks <= 1) sb.append('\n');
                continue;
            }
            blanks = 0;
            sb.append(l).append('\n');
        }
        return cleanLyrics(sb.toString());
    }

    /* ------------------------------ Résultat interne --------------------------- */

    private static final class Result {
        String source = "", synced = "", plain = "", title = "", artist = "", album = "";
        double duration = 0;
        boolean instrumental = false;
    }

    private static Result pick(String source, String synced, String plain, String title, String artist, String album, double duration, boolean instrumental) {
        synced = cleanLyrics(synced);
        plain = cleanLyrics(plain);
        if (synced.length() > 0 && plain.length() == 0) plain = lyricsPlainFromLrc(synced);
        if (synced.length() == 0 && plain.length() == 0 && !instrumental) return null;
        Result r = new Result();
        r.source = source;
        r.instrumental = instrumental;
        r.synced = synced;
        r.plain = plain;
        r.title = cleanText(title, 160);
        r.artist = cleanText(artist, 160);
        r.album = cleanText(album, 160);
        r.duration = duration;
        return r;
    }

    private static Result lrclibPick(JSONObject o) {
        if (o == null) return null;
        String synced = cleanLyrics(js(o, "syncedLyrics"));
        String plain = cleanLyrics(js(o, "plainLyrics"));
        boolean instr = o.optBoolean("instrumental", false);
        if (synced.length() == 0 && plain.length() == 0 && !instr) return null;
        Result r = new Result();
        r.instrumental = instr;
        r.synced = synced;
        r.plain = plain;
        r.title = cleanText(js(o, "trackName"), 160);
        r.artist = cleanText(js(o, "artistName"), 160);
        r.album = cleanText(js(o, "albumName"), 160);
        r.duration = jn(o, "duration");
        r.source = "lrclib";
        return r;
    }

    private static Result lrclibPickBest(JSONArray arr, String title, String artist, double duration) {
        if (arr == null) return null;
        double bestScore = -1;
        Result best = null;
        for (int i = 0; i < arr.length() && i < 40; i++) {
            JSONObject o = arr.optJSONObject(i);
            Result p = lrclibPick(o);
            if (p == null) continue;
            int ts = titleMatchScore(title, js(o, "trackName"));
            if (ts == 0) continue;
            if (!artistMatch(artist, js(o, "artistName"))) continue;
            double sc = ts + 3;
            double cd = p.duration;
            if (duration > 0 && cd > 0) {
                double diff = Math.abs(cd - duration);
                if (diff <= 2.5) sc += 3;
                else if (diff <= 6) sc += 1;
                else if (diff <= 15) sc -= 1;
                else sc -= 3;
            }
            if (p.synced.length() > 0) sc += 1.5;
            sc -= i * 0.01;
            if (sc > bestScore) { bestScore = sc; best = p; }
        }
        return best;
    }

    /* ------------------------------ Requêtes HTTP ----------------------------- */

    private static final class HttpRes {
        int status;
        String text;
    }

    private static String readBounded(InputStream is, int maxChars) throws Exception {
        InputStreamReader r = new InputStreamReader(is, StandardCharsets.UTF_8);
        char[] buf = new char[8192];
        StringBuilder sb = new StringBuilder();
        int n;
        while ((n = r.read(buf)) > 0) {
            int room = maxChars - sb.length();
            if (room <= 0) break;
            sb.append(buf, 0, Math.min(n, room));
            if (sb.length() >= maxChars) break;
        }
        return sb.toString();
    }

    private static HttpRes httpGet(String urlStr, int timeoutMs, String referer, String accept) {
        HttpRes res = new HttpRes();
        HttpURLConnection c = null;
        try {
            URL u = new URL(urlStr);
            c = (HttpURLConnection) u.openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", UA);
            if (referer != null && referer.length() > 0) c.setRequestProperty("Referer", referer);
            if (accept != null && accept.length() > 0) c.setRequestProperty("Accept", accept);
            res.status = c.getResponseCode();
            InputStream is = (res.status >= 200 && res.status < 400) ? c.getInputStream() : c.getErrorStream();
            if (is != null) res.text = readBounded(is, MAX_PROVIDER_CHARS);
        } catch (Exception e) {
            res.status = 0;
            res.text = null;
        } finally {
            if (c != null) c.disconnect();
        }
        return res;
    }

    private static String enc(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; }
    }

    /* ------------------------------ LRCLIB ------------------------------------ */

    private static Result lrclibFetch(String title, String artist, double duration, boolean[] netErr) {
        List<String> titles = new ArrayList<String>();
        String ct = stripTitleExtras(title);
        titles.add(title);
        if (ct.length() > 0 && !ct.equals(title)) titles.add(ct);
        List<String> artists = new ArrayList<String>();
        String fa = firstArtist(artist);
        if (artist.length() > 0) artists.add(artist);
        if (fa.length() > 0 && !fa.equals(artist)) artists.add(fa);
        if (artists.isEmpty()) artists.add("");
        int intDur = duration > 0 ? (int) Math.round(duration) : 0;
        int tries = 0;
        for (int ti = 0; ti < titles.size() && tries < 4; ti++) {
            for (int ai = 0; ai < artists.size() && tries < 4; ai++) {
                String aa = artists.get(ai), tt = titles.get(ti);
                if (aa.length() == 0) continue;
                String baseUrl = "https://lrclib.net/api/get?artist_name=" + enc(aa) + "&track_name=" + enc(tt);
                if (intDur > 0) {
                    tries++;
                    HttpRes r = httpGet(baseUrl + "&duration=" + intDur, 9000, null, "application/json");
                    if (r.status == 200 && r.text != null) {
                        try {
                            Result p = lrclibPick(new JSONObject(r.text));
                            if (p != null) return p;
                        } catch (Exception ignored) { }
                    }
                    if (r.status == 0) { netErr[0] = true; return null; }
                }
                tries++;
                HttpRes r = httpGet(baseUrl, 9000, null, "application/json");
                if (r.status == 200 && r.text != null) {
                    try {
                        Result p = lrclibPick(new JSONObject(r.text));
                        if (p != null) return p;
                    } catch (Exception ignored) { }
                }
                if (r.status == 0) { netErr[0] = true; return null; }
            }
        }
        String st = ct.length() > 0 ? ct : title;
        String sa = fa.length() > 0 ? fa : artist;
        String surl = sa.length() > 0
                ? "https://lrclib.net/api/search?track_name=" + enc(st) + "&artist_name=" + enc(sa)
                : "https://lrclib.net/api/search?q=" + enc(st);
        HttpRes r = httpGet(surl, 12000, null, "application/json");
        if (r.status == 0) { netErr[0] = true; return null; }
        if (r.status == 200 && r.text != null) {
            try {
                String trimmed = r.text.trim();
                if (trimmed.startsWith("[")) {
                    Result best = lrclibPickBest(new JSONArray(trimmed), st, sa, duration);
                    if (best != null) return best;
                }
            } catch (Exception ignored) { }
        }
        return null;
    }

    /* ------------------------------ QQ Music ---------------------------------- */

    private static String decodeHtml(String s) {
        if (s == null || s.length() == 0) return "";
        Matcher m = ENTITY.matcher(s);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String e = m.group(1);
            String rep = m.group(0);
            if (e.startsWith("#")) {
                try {
                    int cp = (e.length() > 1 && (e.charAt(1) == 'x' || e.charAt(1) == 'X'))
                            ? Integer.parseInt(e.substring(2), 16)
                            : Integer.parseInt(e.substring(1));
                    rep = new String(Character.toChars(cp));
                } catch (Exception ignored) { }
            } else if (e.equals("amp")) rep = "&";
            else if (e.equals("lt")) rep = "<";
            else if (e.equals("gt")) rep = ">";
            else if (e.equals("quot")) rep = "\"";
            else if (e.equals("apos")) rep = "'";
            else if (e.equals("nbsp")) rep = " ";
            m.appendReplacement(sb, Matcher.quoteReplacement(rep));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static boolean splitProviderLyrics(String raw, Result out) {
        String txt = cleanLyrics(decodeHtml(raw));
        if (txt.length() == 0) return false;
        if (LRC_HAS_STAMP.matcher(txt).find()) {
            out.synced = txt;
            out.plain = lyricsPlainFromLrc(txt);
        } else {
            out.synced = "";
            out.plain = txt;
        }
        return out.synced.length() > 0 || out.plain.length() > 0;
    }

    private static Result qqMusicFetch(String title, String artist, double duration, boolean[] netErr) {
        List<String> queries = new ArrayList<String>();
        String q1 = cleanText(title + " " + firstArtist(artist), 160).trim();
        if (q1.length() > 0) queries.add(q1);
        String q2 = cleanText(stripTitleExtras(title), 160).trim();
        if (q2.length() > 0 && !q2.equalsIgnoreCase(q1)) queries.add(q2);
        boolean anyResponse = false;
        for (int qi = 0; qi < queries.size() && qi < 2; qi++) {
            String url = "https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=" + enc(queries.get(qi)) + "&format=json&p=1&n=8";
            HttpRes r = httpGet(url, 5000, "https://y.qq.com/", "application/json");
            if (r.status == 0) { netErr[0] = true; return null; }
            anyResponse = true;
            if (r.text == null || r.status != 200) continue;
            List<Candidate> cands = new ArrayList<Candidate>();
            try {
                JSONObject root = new JSONObject(r.text);
                JSONObject data = root.optJSONObject("data");
                JSONObject song = data != null ? data.optJSONObject("song") : null;
                JSONArray list = song != null ? song.optJSONArray("list") : null;
                if (list == null) continue;
                for (int i = 0; i < list.length() && i < 12; i++) {
                    JSONObject o = list.optJSONObject(i);
                    if (o == null) continue;
                    String mid = js(o, "songmid").trim();
                    if (!QQ_MID.matcher(mid).matches()) continue;
                    String st = decodeHtml(js(o, "songname"));
                    StringBuilder names = new StringBuilder();
                    JSONArray singers = o.optJSONArray("singer");
                    if (singers != null) {
                        for (int k = 0; k < singers.length() && k < 8; k++) {
                            JSONObject sg = singers.optJSONObject(k);
                            String nm = sg != null ? decodeHtml(js(sg, "name")) : "";
                            if (nm.length() > 0) {
                                if (names.length() > 0) names.append(", ");
                                names.append(nm);
                            }
                        }
                    }
                    String sa = names.toString();
                    double cd = jn(o, "interval");
                    double sc = scoreCandidate(title, artist, duration, st, sa, cd, i);
                    if (sc < 0) continue;
                    Candidate c = new Candidate();
                    c.id = mid; c.title = st; c.artist = sa; c.album = decodeHtml(js(o, "albumname")); c.duration = cd; c.score = sc;
                    cands.add(c);
                }
            } catch (Exception e) {
                continue;
            }
            sortCandidates(cands);
            int tried = 0;
            for (int i = 0; i < cands.size() && tried < 3; i++) {
                Candidate c = cands.get(i);
                tried++;
                String lurl = "https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=" + enc(c.id)
                        + "&format=json&nobase64=1&g_tk=5381&loginUin=0&hostUin=0&platform=yqq&needNewCode=0";
                HttpRes lr = httpGet(lurl, 5000, "https://y.qq.com/portal/player.html", "application/json");
                if (lr.status == 0) { netErr[0] = true; return null; }
                anyResponse = true;
                if (lr.text == null || lr.status != 200) continue;
                try {
                    JSONObject lo = new JSONObject(lr.text);
                    if (lo.optDouble("retcode", 0) != 0) continue;
                    Result parsed = new Result();
                    if (!splitProviderLyrics(js(lo, "lyric"), parsed)) continue;
                    Result res = pick("qqmusic", parsed.synced, parsed.plain, c.title, c.artist, c.album, c.duration, false);
                    if (res != null) return res;
                } catch (Exception ignored) { }
            }
        }
        if (!anyResponse) netErr[0] = false;
        return null;
    }

    /* ------------------------------ NetEase ----------------------------------- */

    private static Result netEaseFetch(String title, String artist, double duration, boolean[] netErr) {
        List<String> queries = new ArrayList<String>();
        String q1 = cleanText(title + " " + firstArtist(artist), 160).trim();
        if (q1.length() > 0) queries.add(q1);
        String q2 = cleanText(stripTitleExtras(title), 160).trim();
        if (q2.length() > 0 && !q2.equalsIgnoreCase(q1)) queries.add(q2);
        boolean anyResponse = false;
        for (int qi = 0; qi < queries.size() && qi < 2; qi++) {
            String url = "https://music.163.com/api/search/get?s=" + enc(queries.get(qi)) + "&type=1&limit=8&offset=0";
            HttpRes r = httpGet(url, 5000, "https://music.163.com/", "application/json");
            if (r.status == 0) { netErr[0] = true; return null; }
            anyResponse = true;
            if (r.text == null || r.status != 200) continue;
            List<Candidate> cands = new ArrayList<Candidate>();
            try {
                JSONObject root = new JSONObject(r.text);
                JSONObject result = root.optJSONObject("result");
                JSONArray songs = result != null ? result.optJSONArray("songs") : null;
                if (songs == null) continue;
                for (int i = 0; i < songs.length() && i < 12; i++) {
                    JSONObject o = songs.optJSONObject(i);
                    if (o == null) continue;
                    long id = (long) jn(o, "id");
                    if (id <= 0) continue;
                    String st = decodeHtml(js(o, "name"));
                    StringBuilder names = new StringBuilder();
                    JSONArray artists = o.optJSONArray("artists");
                    if (artists != null) {
                        for (int k = 0; k < artists.length() && k < 8; k++) {
                            JSONObject ar = artists.optJSONObject(k);
                            String nm = ar != null ? decodeHtml(js(ar, "name")) : "";
                            if (nm.length() > 0) {
                                if (names.length() > 0) names.append(", ");
                                names.append(nm);
                            }
                        }
                    }
                    String sa = names.toString();
                    double cd = jn(o, "duration") / 1000.0;
                    JSONObject alb = o.optJSONObject("album");
                    String al = alb != null ? decodeHtml(js(alb, "name")) : "";
                    double sc = scoreCandidate(title, artist, duration, st, sa, cd, i);
                    if (sc < 0) continue;
                    Candidate c = new Candidate();
                    c.id = String.valueOf(id); c.title = st; c.artist = sa; c.album = al; c.duration = cd; c.score = sc;
                    cands.add(c);
                }
            } catch (Exception e) {
                continue;
            }
            sortCandidates(cands);
            int tried = 0;
            for (int i = 0; i < cands.size() && tried < 3; i++) {
                Candidate c = cands.get(i);
                tried++;
                String lurl = "https://music.163.com/api/song/lyric?id=" + c.id + "&lv=1&kv=1&tv=-1";
                HttpRes lr = httpGet(lurl, 5000, "https://music.163.com/", "application/json");
                if (lr.status == 0) { netErr[0] = true; return null; }
                anyResponse = true;
                if (lr.text == null || lr.status != 200) continue;
                try {
                    JSONObject lo = new JSONObject(lr.text);
                    JSONObject lrcObj = lo.optJSONObject("lrc");
                    String raw = lrcObj != null ? js(lrcObj, "lyric") : "";
                    if (raw.trim().length() == 0) continue;
                    Result parsed = new Result();
                    if (!splitProviderLyrics(raw, parsed)) continue;
                    Result res = pick("netease", parsed.synced, parsed.plain, c.title, c.artist, c.album, c.duration, false);
                    if (res != null) return res;
                } catch (Exception ignored) { }
            }
        }
        if (!anyResponse) netErr[0] = false;
        return null;
    }

    /* ------------------------------ Lyrics.ovh -------------------------------- */

    private static Result lyricsOvhFetch(String title, String artist, double duration, boolean[] netErr) {
        if (artist.length() == 0) return null;
        List<String> titles = new ArrayList<String>();
        titles.add(title);
        String st = stripTitleExtras(title);
        if (st.length() > 0 && !st.equals(title)) titles.add(st);
        List<String> artists = new ArrayList<String>();
        artists.add(artist);
        String fa = firstArtist(artist);
        if (fa.length() > 0 && !fa.equals(artist)) artists.add(fa);
        boolean anyResponse = false;
        int tries = 0;
        for (int ti = 0; ti < titles.size() && tries < 3; ti++) {
            for (int ai = 0; ai < artists.size() && tries < 3; ai++) {
                String ua = artists.get(ai), ut = titles.get(ti);
                if (ua.trim().length() == 0 || ut.trim().length() == 0) continue;
                tries++;
                String url = "https://api.lyrics.ovh/v1/" + enc(ua) + "/" + enc(ut);
                HttpRes r = httpGet(url, 5000, "https://api.lyrics.ovh/", "application/json");
                if (r.status == 0) { netErr[0] = true; return null; }
                anyResponse = true;
                if (r.text == null || r.status != 200) continue;
                try {
                    JSONObject o = new JSONObject(r.text);
                    String raw = js(o, "lyrics");
                    String plain = cleanLyrics(decodeHtml(raw));
                    if (plain.length() == 0) continue;
                    Result res = pick("lyricsovh", "", plain, title, artist, "", duration, false);
                    if (res != null) return res;
                } catch (Exception ignored) { }
            }
        }
        if (!anyResponse) netErr[0] = false;
        return null;
    }

    /* ------------------------------ Songsear ---------------------------------- */

    private static String songsearPlain(String html) {
        if (html == null || html.length() == 0) return "";
        String s = HTML_BR.matcher(html).replaceAll("\n");
        s = s.replaceAll("(?i)</p\\s*>", "\n");
        s = HTML_TAG.matcher(s).replaceAll("");
        return cleanLyrics(decodeHtml(s));
    }

    private static Result songsearFetch(String title, String artist, double duration, boolean[] netErr) {
        String q = cleanText(title + " " + firstArtist(artist), 160).trim();
        if (q.length() == 0) return null;
        HttpRes r = httpGet("https://songsear.ch/api/search?q=" + enc(q), 5000, "https://songsear.ch/", "application/json");
        if (r.status == 0) { netErr[0] = true; return null; }
        if (r.text == null || r.status != 200) return null;
        List<Candidate> cands = new ArrayList<Candidate>();
        try {
            JSONObject root = new JSONObject(r.text);
            JSONArray results = root.optJSONArray("results");
            if (results == null) return null;
            for (int i = 0; i < results.length() && i < 12; i++) {
                JSONObject o = results.optJSONObject(i);
                if (o == null) continue;
                long id = (long) jn(o, "id");
                if (id <= 0) continue;
                String st = decodeHtml(js(o, "name"));
                JSONObject ar = o.optJSONObject("artist");
                String sa = ar != null ? decodeHtml(js(ar, "name")) : "";
                double sc = scoreCandidate(title, artist, duration, st, sa, 0, i);
                if (sc < 0) continue;
                Candidate c = new Candidate();
                c.id = String.valueOf(id); c.title = st; c.artist = sa; c.score = sc;
                cands.add(c);
            }
        } catch (Exception e) {
            return null;
        }
        sortCandidates(cands);
        int tried = 0;
        for (int i = 0; i < cands.size() && tried < 2; i++) {
            Candidate c = cands.get(i);
            tried++;
            HttpRes dr = httpGet("https://songsear.ch/api/song/" + c.id, 5000, "https://songsear.ch/", "application/json");
            if (dr.status == 0) { netErr[0] = true; continue; }
            if (dr.text == null || dr.status != 200) continue;
            try {
                JSONObject o = new JSONObject(dr.text);
                JSONObject song = o.optJSONObject("song");
                String raw = song != null ? js(song, "text_html") : "";
                String plain = songsearPlain(raw);
                if (plain.length() == 0) continue;
                Result res = pick("songsear", "", plain, c.title, c.artist, "", duration, false);
                if (res != null) return res;
            } catch (Exception ignored) { }
        }
        return null;
    }

    /* ------------------------------ Orchestration ----------------------------- */

    private static Result fetchAuto(final String title, final String artist, final double duration, boolean[] netErr) {
        boolean[] lrNet = new boolean[] { false };
        Result res = lrclibFetch(title, artist, duration, lrNet);
        if (res != null) { netErr[0] = false; return res; }

        final Result[] out = new Result[4];
        final boolean[] nets = new boolean[] { true, true, true, true };
        Thread[] threads = new Thread[] {
                new Thread(new Runnable() { @Override public void run() { boolean[] n = new boolean[1]; try { out[0] = qqMusicFetch(title, artist, duration, n); } catch (Exception e) { n[0] = true; } nets[0] = n[0]; } }),
                new Thread(new Runnable() { @Override public void run() { boolean[] n = new boolean[1]; try { out[1] = netEaseFetch(title, artist, duration, n); } catch (Exception e) { n[0] = true; } nets[1] = n[0]; } }),
                new Thread(new Runnable() { @Override public void run() { boolean[] n = new boolean[1]; try { out[2] = lyricsOvhFetch(title, artist, duration, n); } catch (Exception e) { n[0] = true; } nets[2] = n[0]; } }),
                new Thread(new Runnable() { @Override public void run() { boolean[] n = new boolean[1]; try { out[3] = songsearFetch(title, artist, duration, n); } catch (Exception e) { n[0] = true; } nets[3] = n[0]; } })
        };
        for (Thread t : threads) { t.setDaemon(true); t.start(); }
        for (int i = 0; i < threads.length; i++) {
            try { threads[i].join(); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
            if (out[i] != null) { netErr[0] = false; return out[i]; }
        }
        netErr[0] = lrNet[0] && nets[0] && nets[1] && nets[2] && nets[3];
        return null;
    }

    /* ------------------------------ JSON -------------------------------------- */

    private static String lyricsJson(boolean found, String source, boolean cached, String reason, String message,
                                     boolean instrumental, String title, String artist, String album, double duration,
                                     String synced, String plain) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", true);
            o.put("found", found);
            o.put("source", source == null ? "" : source);
            o.put("cached", cached);
            if (!found) {
                o.put("reason", reason == null ? "notfound" : reason);
                o.put("message", message == null ? "" : message);
                return o.toString();
            }
            o.put("instrumental", instrumental);
            o.put("title", title == null ? "" : title);
            o.put("artist", artist == null ? "" : artist);
            o.put("album", album == null ? "" : album);
            o.put("duration", duration > 0 ? duration : 0);
            o.put("syncedLyrics", synced == null ? "" : synced);
            o.put("plainLyrics", plain == null ? "" : plain);
        } catch (Exception ignored) { }
        return o.toString();
    }

    private static String js(JSONObject o, String key) {
        if (o == null || !o.has(key) || o.isNull(key)) return "";
        Object v = o.opt(key);
        return v == null ? "" : String.valueOf(v);
    }

    private static double jn(JSONObject o, String key) {
        if (o == null || !o.has(key) || o.isNull(key)) return 0;
        return o.optDouble(key, 0);
    }

    private static String readFile(File f, int maxBytes) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n, total = 0;
            while ((n = in.read(buf)) > 0 && total < maxBytes) {
                int take = Math.min(n, maxBytes - total);
                bos.write(buf, 0, take);
                total += take;
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            try { in.close(); } catch (Exception ignored) { }
        }
    }

    private static void writeFile(File f, String text) throws Exception {
        OutputStreamWriter w = new OutputStreamWriter(new FileOutputStream(f), StandardCharsets.UTF_8);
        try { w.write(text); } finally { try { w.close(); } catch (Exception ignored) { } }
    }
}
