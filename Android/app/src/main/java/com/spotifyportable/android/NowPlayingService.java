package com.spotifyportable.android;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.List;

/**
 * Écoute les notifications Spotify : récupère le morceau en cours (titre, artiste, album, pochette)
 * et pilote la session média (position, lecture/pause, seek, suivant/précédent).
 */
public final class NowPlayingService extends NotificationListenerService {
    private static final List<String> SPOTIFY_PKGS = Arrays.asList("com.spotify.music", "com.spotify.lite");
    private static final Object LOCK = new Object();

    private static volatile Context appCtx;
    private static volatile boolean connected = false;
    private static volatile boolean available = false;
    private static volatile String title = "", artist = "", album = "", pkg = "";
    private static volatile long durationMs = 0;
    private static volatile boolean playing = false;
    private static volatile PlaybackState playbackState;
    private static volatile MediaMetadata metadata;
    private static volatile long fallbackPosMs = 0, fallbackAt = 0, fallbackDurMs = 0;
    private static volatile String artData = "";
    private static volatile long artAt = 0;
    private static volatile String lastKey = "";
    private static volatile MediaSession.Token controllerToken;
    private static volatile MediaController controller;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static final MediaController.Callback CB = new MediaController.Callback() {
        @Override public void onPlaybackStateChanged(PlaybackState state) {
            synchronized (LOCK) {
                if (state != null) playbackState = state;
            }
        }

        @Override public void onMetadataChanged(MediaMetadata md) {
            synchronized (LOCK) {
                if (md == null) return;
                metadata = md;
                applyMetadataLocked(md, false);
            }
        }

        @Override public void onSessionDestroyed() {
            synchronized (LOCK) { clearLocked(); }
        }
    };

    /* ------------------------------ Cycle de vie ------------------------------ */

    public static void setAppContext(Context ctx) {
        if (ctx != null) appCtx = ctx.getApplicationContext();
    }

    @Override public void onCreate() {
        super.onCreate();
        appCtx = getApplicationContext();
    }

    @Override public void onListenerConnected() {
        super.onListenerConnected();
        appCtx = getApplicationContext();
        connected = true;
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active != null) {
                for (StatusBarNotification sbn : active) {
                    if (sbn != null && isSpotify(sbn.getPackageName())) {
                        handleNotification(sbn);
                        break;
                    }
                }
            }
        } catch (Exception ignored) { }
    }

    @Override public void onListenerDisconnected() {
        connected = false;
        super.onListenerDisconnected();
    }

    @Override public void onDestroy() {
        connected = false;
        MediaController c = controller;
        if (c != null) {
            try { c.unregisterCallback(CB); } catch (Exception ignored) { }
        }
        controller = null;
        controllerToken = null;
        super.onDestroy();
    }

    @Override public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || !isSpotify(sbn.getPackageName())) return;
        handleNotification(sbn);
    }

    @Override public void onNotificationRemoved(StatusBarNotification sbn) {
        if (sbn == null || !isSpotify(sbn.getPackageName())) return;
        synchronized (LOCK) {
            if (sbn.getKey() != null && sbn.getKey().equals(lastKey)) clearLocked();
        }
    }

    /* ------------------------------ Lecture notification ---------------------- */

    private static boolean isSpotify(String p) {
        return p != null && SPOTIFY_PKGS.contains(p);
    }

    private void handleNotification(StatusBarNotification sbn) {
        try {
            Notification n = sbn.getNotification();
            Bundle ex = n.extras;
            if (ex == null) return;
            String nt = charSeq(ex.getCharSequence(Notification.EXTRA_TITLE));
            String na = charSeq(ex.getCharSequence(Notification.EXTRA_TEXT));
            // Clés NotificationCompat (pas exposées sur Notification) : « android.subText » et « android.playing ».
            String nsub = charSeq(ex.getCharSequence("android.subText"));
            boolean nPlaying = ex.containsKey("android.playing")
                    ? ex.getBoolean("android.playing")
                    : (n.flags & Notification.FLAG_ONGOING_EVENT) != 0;

            MediaSession.Token token = mediaToken(ex);
            Bitmap art = null;
            if (Build.VERSION.SDK_INT >= 33) art = ex.getParcelable(Notification.EXTRA_LARGE_ICON, Bitmap.class);
            if (art == null) {
                Object o = ex.getParcelable(Notification.EXTRA_LARGE_ICON);
                if (o instanceof Bitmap) art = (Bitmap) o;
            }

            synchronized (LOCK) {
                lastKey = sbn.getKey() == null ? "" : sbn.getKey();
                pkg = sbn.getPackageName();
                available = true;
                boolean trackChanged = (nt.length() > 0 && !nt.equals(title)) || (na.length() > 0 && !na.equals(artist));
                if (nt.length() > 0) title = nt;
                if (na.length() > 0) artist = na;
                album = nsub.length() > 0 && !nsub.equals(artist) ? nsub : album;
                playing = nPlaying;
                if (playbackState == null) {
                    fallbackPosMs = 0;
                    fallbackAt = SystemClock.elapsedRealtime();
                }
                if (art != null) {
                    if (trackChanged || artData.length() == 0) {
                        String newArt = bitmapToDataUrl(art, 320);
                        if (newArt.length() > 0 && !newArt.equals(artData)) {
                            artData = newArt;
                            artAt = System.currentTimeMillis();
                        }
                    }
                } else if (trackChanged) {
                    // Nouveau morceau sans grande icône : ne pas garder la pochette du précédent.
                    artData = "";
                    artAt = System.currentTimeMillis();
                }
                if (trackChanged) {
                    fallbackPosMs = 0;
                    fallbackAt = SystemClock.elapsedRealtime();
                    // La durée de la nouvelle piste vient des métadonnées de session si elles sont déjà là.
                    long mdDur = metadata != null ? metadata.getLong(MediaMetadata.METADATA_KEY_DURATION) : 0;
                    if (mdDur > 0) { durationMs = mdDur; fallbackDurMs = mdDur; }
                    else { durationMs = 0; fallbackDurMs = 0; }
                }
            }

            if (token != null) attachController(token);
        } catch (Exception ignored) { }
    }

    /** Met à jour titre/artiste/album/durée depuis les métadonnées de la session (plus fiables que la notification). */
    private static void applyMetadataLocked(MediaMetadata md, boolean onlyIfEmpty) {
        if (md == null) return;
        long d = md.getLong(MediaMetadata.METADATA_KEY_DURATION);
        if (d > 0) {
            durationMs = d;
            fallbackDurMs = d;
        }
        String t = md.getString(MediaMetadata.METADATA_KEY_TITLE);
        if (t != null && t.length() > 0 && (!onlyIfEmpty || title.length() == 0)) {
            if (!t.equals(title)) {
                fallbackPosMs = 0;
                fallbackAt = SystemClock.elapsedRealtime();
            }
            title = t;
        }
        String a = md.getString(MediaMetadata.METADATA_KEY_ARTIST);
        if (a != null && a.length() > 0 && (!onlyIfEmpty || artist.length() == 0)) artist = a;
        String al = md.getString(MediaMetadata.METADATA_KEY_ALBUM);
        if (al != null && al.length() > 0 && (!onlyIfEmpty || album.length() == 0)) album = al;
        if (title.length() > 0) available = true;
    }

    private static String charSeq(CharSequence cs) {
        return cs == null ? "" : cs.toString().trim();
    }

    private static MediaSession.Token mediaToken(Bundle ex) {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                return ex.getParcelable(Notification.EXTRA_MEDIA_SESSION, MediaSession.Token.class);
            }
        } catch (Exception ignored) { }
        try {
            Object o = ex.getParcelable(Notification.EXTRA_MEDIA_SESSION);
            if (o instanceof MediaSession.Token) return (MediaSession.Token) o;
        } catch (Exception ignored) { }
        return null;
    }

    private static void attachController(final MediaSession.Token token) {
        if (token == null) return;
        final Context app = appCtx;
        if (app == null) return;
        final MediaController c;
        synchronized (LOCK) {
            MediaSession.Token cur = controllerToken;
            if (cur != null && cur.equals(token) && controller != null) return;
            MediaController old = controller;
            if (old != null) {
                try { old.unregisterCallback(CB); } catch (Exception ignored) { }
            }
            c = new MediaController(app, token);
            controllerToken = token;
            controller = c;
        }
        MAIN.post(new Runnable() {
            @Override public void run() {
                try {
                    c.registerCallback(CB);
                    refreshFromController(c);
                } catch (Exception ignored) { }
            }
        });
    }

    private static void refreshFromController(MediaController c) {
        if (c == null) return;
        try {
            PlaybackState ps = c.getPlaybackState();
            MediaMetadata md = c.getMetadata();
            synchronized (LOCK) {
                if (ps != null) playbackState = ps;
                if (md != null) {
                    metadata = md;
                    applyMetadataLocked(md, false);
                }
            }
        } catch (Exception ignored) { }
    }

    private static void clearLocked() {
        available = false;
        title = ""; artist = ""; album = ""; pkg = "";
        playing = false;
        durationMs = 0;
        fallbackPosMs = 0; fallbackAt = 0; fallbackDurMs = 0;
        playbackState = null;
        metadata = null;
        artData = "";
        artAt = System.currentTimeMillis();
        lastKey = "";
    }

    private static String bitmapToDataUrl(Bitmap src, int maxPx) {
        if (src == null) return "";
        try {
            int w = src.getWidth(), h = src.getHeight();
            if (w <= 0 || h <= 0) return "";
            int max = Math.max(w, h);
            Bitmap bm = src;
            if (max > maxPx) {
                float s = (float) maxPx / (float) max;
                bm = Bitmap.createScaledBitmap(src, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), true);
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bm.compress(Bitmap.CompressFormat.JPEG, 82, bos);
            if (bm != src) bm.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    /* ------------------------------ API statique ------------------------------ */

    public static boolean isConnected() { return connected; }

    public static boolean hasPermission(Context ctx) {
        if (ctx == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= 27) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    return nm.isNotificationListenerAccessGranted(new ComponentName(ctx, NowPlayingService.class));
                }
            }
            String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
            if (flat == null || flat.length() == 0) return false;
            String mine = new ComponentName(ctx, NowPlayingService.class).flattenToString();
            String mineShort = new ComponentName(ctx, NowPlayingService.class).flattenToShortString();
            for (String part : flat.split(":")) {
                if (part.equalsIgnoreCase(mine) || part.equalsIgnoreCase(mineShort)) return true;
            }
            return flat.contains(ctx.getPackageName() + "/");
        } catch (Exception e) {
            return false;
        }
    }

    public static void requestRebindIfNeeded(Context ctx) {
        if (ctx == null) return;
        try {
            if (hasPermission(ctx) && !connected) {
                requestRebind(new ComponentName(ctx, NowPlayingService.class));
            }
        } catch (Exception ignored) { }
    }

    public static String spotifyCover() { return artData; }

    /** Pilote la session Spotify via son MediaController ; renvoie false s'il n'y en a pas. */
    public static boolean mediaCommand(String cmd) {
        final MediaController c = controller;
        if (c == null) return false;
        final String action = cmd == null ? "playpause" : cmd;
        MAIN.post(new Runnable() {
            @Override public void run() {
                try {
                    MediaController.TransportControls tc = c.getTransportControls();
                    if (tc == null) return;
                    if ("next".equals(action)) tc.skipToNext();
                    else if ("prev".equals(action)) tc.skipToPrevious();
                    else if ("play".equals(action)) tc.play();
                    else if ("pause".equals(action)) tc.pause();
                    else if ("stop".equals(action)) tc.stop();
                    else {
                        PlaybackState ps = c.getPlaybackState();
                        if (ps != null && ps.getState() == PlaybackState.STATE_PLAYING) tc.pause();
                        else tc.play();
                    }
                } catch (Exception ignored) { }
            }
        });
        return true;
    }

    public static JSONObject snapshot(Context ctx) {
        JSONObject o = new JSONObject();
        try {
            o.put("hasAccess", hasPermission(ctx));
            MediaController c = controller;
            synchronized (LOCK) {
                if (c != null && (playbackState == null || metadata == null)) refreshFromController(c);
                PlaybackState ps = playbackState;
                boolean isPlaying = playing;
                long pos = fallbackPosMs;
                long dur = durationMs > 0 ? durationMs : fallbackDurMs;
                if (ps != null) {
                    int st = ps.getState();
                    if (st == PlaybackState.STATE_PLAYING || st == PlaybackState.STATE_FAST_FORWARDING) isPlaying = true;
                    else if (st == PlaybackState.STATE_PAUSED || st == PlaybackState.STATE_STOPPED || st == PlaybackState.STATE_NONE) isPlaying = false;
                    pos = ps.getPosition();
                    float speed = ps.getPlaybackSpeed();
                    if (isPlaying && speed > 0) {
                        long dt = SystemClock.elapsedRealtime() - ps.getLastPositionUpdateTime();
                        if (dt > 0) pos += (long) (dt * speed);
                    }
                } else if (isPlaying && fallbackAt > 0) {
                    long dt = SystemClock.elapsedRealtime() - fallbackAt;
                    if (dt > 0) pos = fallbackPosMs + dt;
                }
                if (dur > 0 && pos > dur) pos = dur;
                if (pos < 0) pos = 0;
                o.put("available", available && title.length() > 0);
                o.put("package", pkg);
                o.put("title", title);
                o.put("artist", artist);
                o.put("album", album);
                o.put("playing", isPlaying);
                o.put("position", pos);
                o.put("duration", dur);
                o.put("artAt", artAt);
            }
        } catch (Exception ignored) { }
        return o;
    }

    public static void seek(Context ctx, final long ms) {
        final MediaController c = controller;
        if (c == null) return;
        MAIN.post(new Runnable() {
            @Override public void run() {
                try {
                    MediaController.TransportControls tc = c.getTransportControls();
                    if (tc != null) tc.seekTo(Math.max(0, ms));
                } catch (Exception ignored) { }
            }
        });
    }
}
