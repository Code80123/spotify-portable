package com.spotifyportable.android;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Bibliothèque locale : morceaux choisis via SAF (Storage Access Framework), métadonnées et pochettes extraites sur l'appareil. */
public final class Library {
    public static final class Track {
        public String id = "", uri = "", title = "", artist = "", album = "", fileName = "";
        public long duration = 0, size = 0, addedAt = 0;
        public boolean cover = false;
    }

    private final Context ctx;
    private final File file;
    private final File coversDir;
    private final List<Track> tracks = new ArrayList<Track>();
    private final Map<String, String> coverCache = new LinkedHashMap<String, String>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, String> eldest) { return size() > 40; }
    };
    private boolean loaded = false;

    public Library(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        this.file = new File(this.ctx.getFilesDir(), "library.json");
        this.coversDir = new File(this.ctx.getFilesDir(), "covers");
    }

    private synchronized void load() {
        if (loaded) return;
        loaded = true;
        try {
            if (!file.exists() || file.length() <= 0) return;
            StringBuilder sb = new StringBuilder();
            InputStreamReader r = new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8);
            try {
                char[] buf = new char[4096];
                int n;
                while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
            } finally { try { r.close(); } catch (Exception ignored) { } }
            JSONArray arr = new JSONArray(sb.toString());
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                Track t = new Track();
                t.id = o.optString("id", "");
                t.uri = o.optString("uri", "");
                t.title = o.optString("title", "");
                t.artist = o.optString("artist", "");
                t.album = o.optString("album", "");
                t.fileName = o.optString("fileName", "");
                t.duration = o.optLong("duration", 0);
                t.size = o.optLong("size", 0);
                t.addedAt = o.optLong("addedAt", 0);
                t.cover = o.optBoolean("cover", false);
                if (t.id.length() > 0 && t.uri.length() > 0) tracks.add(t);
            }
        } catch (Exception ignored) {
            tracks.clear();
        }
    }

    private synchronized void save() {
        try {
            JSONArray arr = new JSONArray();
            for (Track t : tracks) {
                JSONObject o = new JSONObject();
                o.put("id", t.id);
                o.put("uri", t.uri);
                o.put("title", t.title);
                o.put("artist", t.artist);
                o.put("album", t.album);
                o.put("fileName", t.fileName);
                o.put("duration", t.duration);
                o.put("size", t.size);
                o.put("addedAt", t.addedAt);
                o.put("cover", t.cover);
                arr.put(o);
            }
            File tmp = new File(file.getAbsolutePath() + ".tmp");
            OutputStreamWriter w = new OutputStreamWriter(new FileOutputStream(tmp), StandardCharsets.UTF_8);
            try { w.write(arr.toString()); } finally { try { w.close(); } catch (Exception ignored) { } }
            if (file.exists() && !file.delete()) {
                OutputStreamWriter w2 = new OutputStreamWriter(new FileOutputStream(file), StandardCharsets.UTF_8);
                try { w2.write(arr.toString()); } finally { try { w2.close(); } catch (Exception ignored) { } }
                tmp.delete();
                return;
            }
            if (!tmp.renameTo(file)) {
                OutputStreamWriter w2 = new OutputStreamWriter(new FileOutputStream(file), StandardCharsets.UTF_8);
                try { w2.write(arr.toString()); } finally { try { w2.close(); } catch (Exception ignored) { } }
                tmp.delete();
            }
        } catch (Exception ignored) { }
    }

    public String importFromIntent(Intent data) {
        load();
        ContentResolver cr = ctx.getContentResolver();
        int added = 0, skipped = 0, failed = 0;
        int grantFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION;
        if (data != null) {
            int f = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if ((f & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0) grantFlags = f;
        }
        List<Uri> uris = new ArrayList<Uri>();
        if (data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) uris.add(u);
                }
            }
            Uri single = data.getData();
            if (single != null && !uris.contains(single)) uris.add(single);
        }
        for (Uri uri : uris) {
            try {
                try {
                    cr.takePersistableUriPermission(uri, grantFlags & Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (Exception ignored) { }
                String uriStr = uri.toString();
                String id = sha12(uriStr);
                synchronized (this) {
                    boolean dup = false;
                    for (Track t : tracks) { if (t.id.equals(id)) { dup = true; break; } }
                    if (dup) { skipped++; continue; }
                }
                String displayName = "", mime = cr.getType(uri);
                long size = 0;
                Cursor c = null;
                try {
                    c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null);
                    if (c != null && c.moveToFirst()) {
                        int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        int si = c.getColumnIndex(OpenableColumns.SIZE);
                        if (ni >= 0) displayName = c.getString(ni) == null ? "" : c.getString(ni);
                        if (si >= 0 && !c.isNull(si)) size = c.getLong(si);
                    }
                } catch (Exception ignored) { } finally { if (c != null) { try { c.close(); } catch (Exception ignored) { } } }

                Track t = new Track();
                t.id = id;
                t.uri = uriStr;
                t.fileName = displayName;
                t.size = size;
                t.addedAt = System.currentTimeMillis();

                MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                try {
                    mmr.setDataSource(ctx, uri);
                    t.title = nz(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE));
                    t.artist = nz(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST));
                    if (t.artist.length() == 0) t.artist = nz(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUMARTIST));
                    t.album = nz(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM));
                    String d = nz(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
                    try { t.duration = Long.parseLong(d.trim()); } catch (Exception ignored) { t.duration = 0; }
                    byte[] pic = mmr.getEmbeddedPicture();
                    if (pic != null && pic.length > 0) {
                        Bitmap bm = decodeScaled(pic, 72000, 480);
                        if (bm != null) {
                            if (!coversDir.exists()) coversDir.mkdirs();
                            FileOutputStream fo = new FileOutputStream(new File(coversDir, t.id + ".jpg"));
                            try { bm.compress(Bitmap.CompressFormat.JPEG, 86, fo); } finally { try { fo.close(); } catch (Exception ignored) { } }
                            bm.recycle();
                            t.cover = true;
                        }
                    }
                } catch (Exception e) {
                    // Métadonnées illisibles (format exotique, fichier distant…) : on ne perd pas le
                    // morceau, il sera ajouté avec le nom du fichier comme titre.
                    t.title = "";
                    t.artist = "";
                    t.album = "";
                    t.duration = 0;
                } finally {
                    try { mmr.release(); } catch (Exception ignored) { }
                }

                String base = stripExt(displayName);
                if (t.title.length() == 0) {
                    // « Artiste - Titre » ou juste le nom du fichier.
                    int dash = base.indexOf(" - ");
                    if (dash > 0 && t.artist.length() == 0) {
                        t.artist = base.substring(0, dash).trim();
                        t.title = base.substring(dash + 3).trim();
                    } else {
                        t.title = base.trim();
                    }
                }
                if (t.title.length() == 0) t.title = "Sans titre";
                if (t.artist.length() == 0) t.artist = "Artiste inconnu";
                synchronized (this) {
                    tracks.add(t);
                    save();
                    added++;
                }
            } catch (Exception ignored) {
                failed++;
            }
        }
        try {
            JSONObject root = new JSONObject(json());
            root.put("added", added);
            root.put("skipped", skipped);
            root.put("failed", failed);
            return root.toString();
        } catch (Exception e) {
            return json();
        }
    }

    public synchronized String json() {
        load();
        JSONObject root = new JSONObject();
        try {
            root.put("ok", true);
            JSONArray arr = new JSONArray();
            for (Track t : tracks) {
                JSONObject o = new JSONObject();
                o.put("id", t.id);
                o.put("title", t.title);
                o.put("artist", t.artist);
                o.put("album", t.album);
                o.put("duration", t.duration);
                o.put("size", t.size);
                o.put("addedAt", t.addedAt);
                o.put("cover", t.cover);
                arr.put(o);
            }
            root.put("tracks", arr);
        } catch (Exception ignored) { }
        return root.toString();
    }

    public synchronized String uriFor(String id) {
        load();
        for (Track t : tracks) { if (t.id.equals(id)) return t.uri; }
        return null;
    }

    public synchronized Track trackFor(String id) {
        load();
        for (Track t : tracks) { if (t.id.equals(id)) return t; }
        return null;
    }

    public synchronized String titleFor(String id) {
        Track t = trackFor(id);
        return t == null ? "" : t.title;
    }

    public synchronized void remove(String id) {
        load();
        Iterator<Track> it = tracks.iterator();
        while (it.hasNext()) {
            Track t = it.next();
            if (t.id.equals(id)) { it.remove(); break; }
        }
        try { File f = new File(coversDir, id + ".jpg"); if (f.exists()) f.delete(); } catch (Exception ignored) { }
        synchronized (coverCache) { coverCache.remove(id); }
        save();
    }

    /** Pochette encodée en data URL JPEG (ou "" si le morceau n'a pas de pochette intégrée). */
    public String coverDataUrl(String id, int maxPx) {
        String ck = id + "@" + maxPx;
        synchronized (coverCache) {
            String hit = coverCache.get(ck);
            if (hit != null) return hit;
        }
        File f = new File(coversDir, id + ".jpg");
        if (!f.exists() || f.length() <= 0) return "";
        String out = "";
        try {
            byte[] bytes = readAll(f);
            Bitmap bm = decodeScaled(bytes, 200000, maxPx);
            if (bm != null) {
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                bm.compress(Bitmap.CompressFormat.JPEG, 82, bos);
                bm.recycle();
                out = "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            }
        } catch (Exception ignored) { }
        synchronized (coverCache) { coverCache.put(ck, out); }
        return out;
    }

    /* ------------------------------ Utilitaires ------------------------------- */

    private static String nz(String s) { return s == null ? "" : s.trim(); }

    private static String stripExt(String name) {
        if (name == null) return "";
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) : name;
    }

    private static byte[] readAll(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toByteArray();
        } finally { try { in.close(); } catch (Exception ignored) { } }
    }

    private static Bitmap decodeScaled(byte[] bytes, int maxBytes, int maxPx) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        int w = bounds.outWidth, h = bounds.outHeight;
        if (w <= 0 || h <= 0) return null;
        int sample = 1;
        while (w / (sample * 2) >= maxPx && h / (sample * 2) >= maxPx) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        Bitmap bm = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
        if (bm == null) return null;
        int cw = bm.getWidth(), ch = bm.getHeight();
        int max = Math.max(cw, ch);
        if (max > maxPx) {
            float scale = (float) maxPx / (float) max;
            int nw = Math.max(1, Math.round(cw * scale)), nh = Math.max(1, Math.round(ch * scale));
            Bitmap scaled = Bitmap.createScaledBitmap(bm, nw, nh, true);
            if (scaled != bm) bm.recycle();
            bm = scaled;
        }
        return bm;
    }

    private static String sha12(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] h = md.digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 6; i++) sb.append(String.format(Locale.ROOT, "%02x", h[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }
}
