package com.spotifyportable.android;

import android.app.Activity;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_PICK_MUSIC = 4101;

    private WebView web;
    private Library library;
    private LocalPlayer player;
    private boolean pageReady = false;
    private final List<String> pendingJs = new ArrayList<String>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        NowPlayingService.setAppContext(this);
        library = new Library(this);
        player = new LocalPlayer(this, new LocalPlayer.Listener() {
            @Override
            public void onState(JSONObject state) {
                runJs("window.__spPlayerState && window.__spPlayerState(" + state.toString() + ")");
            }
        });

        web = new WebView(this);
        web.setBackgroundColor(0xFF050506);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                synchronized (pendingJs) {
                    for (String js : pendingJs) view.evaluateJavascript(js, null);
                    pendingJs.clear();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    openExternal(url);
                    return true;
                }
                return false;
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "SPAndroid");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void runJs(final String js) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                if (!pageReady) {
                    synchronized (pendingJs) {
                        if (pendingJs.size() < 64) pendingJs.add(js);
                    }
                    return;
                }
                web.evaluateJavascript(js, null);
            }
        });
    }

    /**
     * Bouton retour : si l'interface n'est pas sur l'onglet « En cours », on revient d'abord
     * dessus (window.__spHandleBack renvoie true) au lieu de quitter l'application.
     */
    @Override
    public void onBackPressed() {
        if (web == null || !pageReady) {
            super.onBackPressed();
            return;
        }
        try {
            web.evaluateJavascript("(window.__spHandleBack && window.__spHandleBack()) ? true : false", new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (!"true".equals(value)) {
                        try { MainActivity.super.onBackPressed(); } catch (Exception ignored) { }
                    }
                }
            });
        } catch (Exception e) {
            super.onBackPressed();
        }
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            toast("Lien impossible à ouvrir");
        }
    }

    private void toast(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); } catch (Exception e) { }
            }
        });
    }

    private boolean hasNotifAccess() {
        return NowPlayingService.hasPermission(this);
    }

    private void sendMediaKey(String cmd) {
        // 1) Session média Spotify (MediaController) : fonctionne même si Spotify n'est pas
        //    la session « active » du système.
        try {
            if (NowPlayingService.mediaCommand(cmd)) return;
        } catch (Exception ignored) { }
        // 2) Repli : touches média système.
        int code;
        if ("next".equals(cmd)) code = KeyEvent.KEYCODE_MEDIA_NEXT;
        else if ("prev".equals(cmd)) code = KeyEvent.KEYCODE_MEDIA_PREVIOUS;
        else if ("play".equals(cmd)) code = KeyEvent.KEYCODE_MEDIA_PLAY;
        else if ("pause".equals(cmd)) code = KeyEvent.KEYCODE_MEDIA_PAUSE;
        else code = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) { toast("Commande média impossible"); return; }
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
        } catch (Exception e) {
            toast("Commande média impossible");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_MUSIC && resultCode == RESULT_OK && data != null) {
            final Intent picked = data;
            runJs("window.__spToast && window.__spToast('Import en cours…')");
            new Thread(new Runnable() {
                @Override
                public void run() {
                    final String json = library.importFromIntent(picked);
                    runJs("window.__spLibrary && window.__spLibrary(" + JSONObject.quote(json) + ")");
                }
            }).start();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        NowPlayingService.requestRebindIfNeeded(this);
        runJs("window.__spResume && window.__spResume()");
    }

    @Override
    protected void onDestroy() {
        try { if (player != null) player.release(); } catch (Exception e) { }
        try {
            if (web != null) {
                web.removeJavascriptInterface("SPAndroid");
                web.destroy();
            }
        } catch (Exception e) { }
        super.onDestroy();
    }

    private class Bridge {
        @JavascriptInterface
        public String deviceInfo() {
            JSONObject o = new JSONObject();
            try {
                o.put("platform", "android");
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
                o.put("version", appVersion());
            } catch (Exception e) { }
            return o.toString();
        }

        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "1.1.0";
            }
        }

        @JavascriptInterface
        public void toastMessage(String msg) {
            toast(msg == null ? "" : msg);
        }

        @JavascriptInterface
        public String getLibrary() {
            return library.json();
        }

        @JavascriptInterface
        public void pickMusic() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("audio/*");
                        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(i, REQ_PICK_MUSIC);
                    } catch (Exception e) {
                        toast("Sélecteur de fichiers indisponible");
                    }
                }
            });
        }

        @JavascriptInterface
        public void removeTrack(String id) {
            if (id == null) return;
            final boolean wasCurrent = id.equals(player.currentId());
            library.remove(id);
            if (wasCurrent) player.stop();
        }

        @JavascriptInterface
        public void playTrack(String id) {
            if (id == null) return;
            String uri = library.uriFor(id);
            if (uri == null) { toast("Morceau introuvable"); return; }
            player.play(id, Uri.parse(uri));
        }

        @JavascriptInterface
        public void toggle() { player.toggle(); }

        @JavascriptInterface
        public void pause() { player.pause(); }

        @JavascriptInterface
        public void stop() { player.stop(); }

        @JavascriptInterface
        public void seekTo(double ms) { player.seekTo((long) ms); }

        @JavascriptInterface
        public void setVolume(double v) { player.setVolume((float) v); }

        @JavascriptInterface
        public String playerState() {
            return player.stateJson().toString();
        }

        @JavascriptInterface
        public void getCover(final String id) {
            if (id == null) {
                runJs("window.__spCover && window.__spCover('', '')");
                return;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String data = "";
                    try { data = library.coverDataUrl(id, 320); } catch (Exception ignored) { }
                    runJs("window.__spCover && window.__spCover(" + JSONObject.quote(id) + "," + JSONObject.quote(data) + ")");
                }
            }).start();
        }

        @JavascriptInterface
        public void lyrics(final int reqId, final String title, final String artist, final double duration, final boolean online, final boolean force) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String json = null;
                    try {
                        json = LyricsClient.fetch(MainActivity.this, title, artist, duration, online, force);
                    } catch (Exception e) {
                        json = "{\"ok\":true,\"found\":false,\"reason\":\"notfound\",\"message\":\"Recherche de paroles impossible.\"}";
                    }
                    runJs("window.__spLyrics && window.__spLyrics(" + reqId + "," + JSONObject.quote(json) + ")");
                }
            }).start();
        }

        @JavascriptInterface
        public String nowPlaying() {
            return NowPlayingService.snapshot(MainActivity.this).toString();
        }

        @JavascriptInterface
        public void mediaCommand(String cmd) {
            sendMediaKey(cmd == null ? "playpause" : cmd);
        }

        @JavascriptInterface
        public void seekSpotify(double ms) {
            NowPlayingService.seek(MainActivity.this, (long) ms);
        }

        @JavascriptInterface
        public boolean hasNotificationAccess() {
            return hasNotifAccess();
        }

        @JavascriptInterface
        public void openNotificationAccess() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                    } catch (Exception e) {
                        try {
                            startActivity(new Intent(Settings.ACTION_SETTINGS));
                        } catch (Exception e2) {
                            toast("Réglage des notifications introuvable");
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) openExternal(url);
        }

        @JavascriptInterface
        public void openSpotify() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent li = getPackageManager().getLaunchIntentForPackage("com.spotify.music");
                        if (li == null) li = getPackageManager().getLaunchIntentForPackage("com.spotify.lite");
                        if (li == null) { toast("Spotify n'est pas installé sur cet appareil"); return; }
                        li.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(li);
                    } catch (Exception e) {
                        toast("Impossible d'ouvrir Spotify");
                    }
                }
            });
        }
    }
}
