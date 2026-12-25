package android.content;

import java.io.File;

/**
 * Faux Context pour les tests JVM hors Android : LyricsClient n'utilise que getFilesDir().
 * Ce fichier n'est jamais compilé dans l'APK (dossier Android/tests séparé de app/src).
 */
public class Context {
    private final File filesDir;

    public Context(File filesDir) {
        this.filesDir = filesDir;
    }

    public File getFilesDir() {
        return filesDir;
    }
}
