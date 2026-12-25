package com.spotifyportable.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONObject;

/**
 * Lecture des morceaux locaux de la bibliothèque : MediaPlayer, priorité audio (AudioFocus),
 * pause automatique quand le casque est débranché, maintien de l'écran éteint et drapeau « ended »
 * pour l'enchaînement automatique des pistes côté interface.
 */
public final class LocalPlayer {
    public interface Listener {
        void onState(JSONObject state);
    }

    private static final long TICK_MS = 260;

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Listener listener;
    private final AudioManager audio;

    private MediaPlayer mp;
    private boolean prepared = false;
    private volatile boolean playing = false;
    private volatile boolean ended = false;
    private volatile String currentId = "";
    private volatile long durationMs = 0;
    private volatile long basePosMs = 0;
    private volatile long baseAtMs = 0;
    private volatile long lastPosMs = 0;
    private volatile float volume = 1f;
    private volatile String error = "";
    private volatile int generation = 0;

    private AudioFocusRequest focusRequest;
    private boolean focusRequested = false;
    private boolean resumeOnFocusGain = false;
    private boolean noisyRegistered = false;

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (intent != null && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                // Casque débranché / Bluetooth perdu : on met en pause (pas de reprise automatique).
                resumeOnFocusGain = false;
                pauseInternal();
            }
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int change) {
            if (change == AudioManager.AUDIOFOCUS_LOSS) {
                resumeOnFocusGain = false;
                abandonFocus();
                pauseInternal();
            } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                boolean wasPlaying = playing;
                pauseInternal();
                resumeOnFocusGain = wasPlaying;
            } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                applyVolume(volume * 0.3f);
            } else if (change == AudioManager.AUDIOFOCUS_GAIN) {
                applyVolume(volume);
                if (resumeOnFocusGain && prepared && !playing && !ended) {
                    resumeOnFocusGain = false;
                    startInternal();
                }
            }
        }
    };

    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            if (!playing) return;
            refreshBasePosition();
            emit();
            main.postDelayed(this, TICK_MS);
        }
    };

    public LocalPlayer(Context ctx, Listener listener) {
        this.ctx = ctx.getApplicationContext();
        this.listener = listener;
        this.audio = (AudioManager) this.ctx.getSystemService(Context.AUDIO_SERVICE);
    }

    public String currentId() { return currentId; }

    public void play(final String id, final Uri uri) {
        currentId = id;
        error = "";
        ended = false;
        resumeOnFocusGain = false;
        main.post(new Runnable() {
            @Override public void run() {
                int myGen = ++generation;
                main.removeCallbacks(ticker);
                releasePlayer();
                playing = false;
                prepared = false;
                durationMs = 0;
                basePosMs = 0;
                lastPosMs = 0;
                ended = false;
                error = "";
                baseAtMs = SystemClock.elapsedRealtime();
                registerNoisy();
                requestFocus();
                try {
                    MediaPlayer p = new MediaPlayer();
                    p.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build());
                    try { p.setWakeMode(ctx, PowerManager.PARTIAL_WAKE_LOCK); } catch (Exception ignored) { }
                    p.setDataSource(ctx, uri);
                    p.setVolume(volume, volume);
                    p.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                        @Override public void onPrepared(MediaPlayer m) {
                            if (myGen != generation) return;
                            prepared = true;
                            durationMs = m.getDuration() > 0 ? m.getDuration() : 0;
                            try { m.start(); } catch (Exception e) {
                                playing = false;
                                error = "Lecture impossible";
                                emit();
                                return;
                            }
                            playing = true;
                            ended = false;
                            basePosMs = 0;
                            lastPosMs = 0;
                            baseAtMs = SystemClock.elapsedRealtime();
                            emit();
                            main.removeCallbacks(ticker);
                            main.postDelayed(ticker, TICK_MS);
                        }
                    });
                    p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                        @Override public void onCompletion(MediaPlayer m) {
                            if (myGen != generation) return;
                            playing = false;
                            ended = true;
                            lastPosMs = durationMs;
                            basePosMs = durationMs;
                            baseAtMs = SystemClock.elapsedRealtime();
                            resumeOnFocusGain = false;
                            abandonFocus();
                            emit();
                        }
                    });
                    p.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                        @Override public boolean onError(MediaPlayer m, int what, int extra) {
                            if (myGen != generation) return true;
                            playing = false;
                            prepared = false;
                            ended = false;
                            resumeOnFocusGain = false;
                            abandonFocus();
                            error = "Lecture impossible";
                            releasePlayer();
                            emit();
                            return true;
                        }
                    });
                    mp = p;
                    p.prepareAsync();
                    emit();
                } catch (Exception e) {
                    playing = false;
                    prepared = false;
                    ended = false;
                    abandonFocus();
                    error = "Fichier illisible";
                    releasePlayer();
                    emit();
                }
            }
        });
    }

    public void toggle() {
        main.post(new Runnable() {
            @Override public void run() {
                if (mp == null || !prepared) return;
                if (playing) {
                    resumeOnFocusGain = false;
                    pauseInternal();
                    return;
                }
                if (ended || (durationMs > 0 && lastPosMs >= durationMs - 250)) {
                    resetToStart();
                }
                requestFocus();
                startInternal();
            }
        });
    }

    public void pause() {
        main.post(new Runnable() {
            @Override public void run() {
                resumeOnFocusGain = false;
                pauseInternal();
            }
        });
    }

    public void stop() {
        main.post(new Runnable() {
            @Override public void run() {
                generation++;
                main.removeCallbacks(ticker);
                releasePlayer();
                playing = false;
                prepared = false;
                ended = false;
                currentId = "";
                durationMs = 0;
                basePosMs = 0;
                lastPosMs = 0;
                error = "";
                resumeOnFocusGain = false;
                abandonFocus();
                emit();
            }
        });
    }

    public void seekTo(final long ms) {
        main.post(new Runnable() {
            @Override public void run() {
                if (mp == null || !prepared) return;
                try {
                    long target = Math.max(0, ms);
                    if (durationMs > 0 && target > durationMs) target = durationMs;
                    mp.seekTo((int) target);
                    basePosMs = target;
                    lastPosMs = target;
                    baseAtMs = SystemClock.elapsedRealtime();
                    ended = false;
                    emit();
                } catch (Exception ignored) { }
            }
        });
    }

    public void setVolume(final float v) {
        volume = Math.max(0f, Math.min(1f, v));
        main.post(new Runnable() {
            @Override public void run() {
                applyVolume(volume);
            }
        });
    }

    public JSONObject stateJson() {
        JSONObject o = new JSONObject();
        try {
            long pos = currentPositionMs();
            o.put("id", currentId);
            o.put("playing", playing);
            o.put("ready", prepared);
            o.put("ended", ended);
            o.put("pos", pos);
            o.put("dur", durationMs);
            o.put("volume", volume);
            o.put("error", error);
        } catch (Exception ignored) { }
        return o;
    }

    public void release() {
        generation++;
        main.removeCallbacks(ticker);
        unregisterNoisy();
        abandonFocus();
        try { releasePlayer(); } catch (Exception ignored) { }
        playing = false;
        prepared = false;
        ended = false;
    }

    /* ------------------------------ Interne ----------------------------------- */

    private void pauseInternal() {
        if (mp == null || !prepared || !playing) return;
        try {
            refreshBasePosition();
            mp.pause();
            playing = false;
            main.removeCallbacks(ticker);
            emit();
        } catch (Exception ignored) { }
    }

    private void startInternal() {
        if (mp == null || !prepared || playing) return;
        try {
            baseAtMs = SystemClock.elapsedRealtime();
            mp.start();
            playing = true;
            ended = false;
            emit();
            main.removeCallbacks(ticker);
            main.postDelayed(ticker, TICK_MS);
        } catch (Exception e) {
            playing = false;
            error = "Lecture impossible";
            emit();
        }
    }

    private void resetToStart() {
        try {
            lastPosMs = 0;
            basePosMs = 0;
            baseAtMs = SystemClock.elapsedRealtime();
            ended = false;
            if (mp != null) mp.seekTo(0);
        } catch (Exception ignored) { }
    }

    private void applyVolume(float v) {
        try { if (mp != null) mp.setVolume(v, v); } catch (Exception ignored) { }
    }

    private void requestFocus() {
        if (audio == null || focusRequested) return;
        try {
            int r;
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusRequest == null) {
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                    .build())
                            .setOnAudioFocusChangeListener(focusListener, main)
                            .setWillPauseWhenDucked(false)
                            .build();
                }
                r = audio.requestAudioFocus(focusRequest);
            } else {
                r = audio.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
            focusRequested = (r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
        } catch (Exception ignored) { }
    }

    private void abandonFocus() {
        if (audio == null || !focusRequested) return;
        try {
            if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) audio.abandonAudioFocusRequest(focusRequest);
            else audio.abandonAudioFocus(focusListener);
        } catch (Exception ignored) { }
        focusRequested = false;
    }

    private void registerNoisy() {
        if (noisyRegistered) return;
        try {
            IntentFilter f = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(noisyReceiver, f, Context.RECEIVER_NOT_EXPORTED);
            else ctx.registerReceiver(noisyReceiver, f);
            noisyRegistered = true;
        } catch (Exception ignored) { }
    }

    private void unregisterNoisy() {
        if (!noisyRegistered) return;
        try { ctx.unregisterReceiver(noisyReceiver); } catch (Exception ignored) { }
        noisyRegistered = false;
    }

    private long currentPositionMs() {
        if (!playing) return lastPosMs;
        long pos = basePosMs + (SystemClock.elapsedRealtime() - baseAtMs);
        if (durationMs > 0 && pos > durationMs) pos = durationMs;
        return Math.max(0, pos);
    }

    private void refreshBasePosition() {
        if (!playing) return;
        long pos = basePosMs + (SystemClock.elapsedRealtime() - baseAtMs);
        if (durationMs > 0 && pos > durationMs) pos = durationMs;
        basePosMs = Math.max(0, pos);
        baseAtMs = SystemClock.elapsedRealtime();
        lastPosMs = basePosMs;
    }

    private void releasePlayer() {
        if (mp != null) {
            try { mp.reset(); } catch (Exception ignored) { }
            try { mp.release(); } catch (Exception ignored) { }
            mp = null;
        }
    }

    private void emit() {
        if (listener != null) {
            try { listener.onState(stateJson()); } catch (Exception ignored) { }
        }
    }
}
