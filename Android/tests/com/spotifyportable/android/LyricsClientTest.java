package com.spotifyportable.android;

import android.content.Context;

import org.json.JSONObject;

import java.io.File;
import java.nio.file.Files;

/**
 * Tests JVM de LyricsClient (hors Android) : normalisation Unicode, correspondance titre/artiste,
 * cache local et, avec --live, recherche réseau réelle (LRCLIB + secours).
 *
 * Compilation / exécution : voir Android/tests/Lancer les tests Lyrics.cmd
 */
public final class LyricsClientTest {
    private static int passed = 0;
    private static int failed = 0;

    private static void check(String name, boolean ok) {
        if (ok) { passed++; System.out.println("  OK   " + name); }
        else { failed++; System.out.println("  FAIL " + name); }
    }

    private static JSONObject json(String s) {
        try { return new JSONObject(s); } catch (Exception e) { return new JSONObject(); }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("[1] Normalisation Unicode");
        check("accents latins", LyricsClient.normalizeLoose("Beyoncé – Déjà Vu").equals("beyonce deja vu"));
        check("ponctuation", LyricsClient.normalizeLoose("  L'Été   (2024)! ").equals("l ete 2024"));
        check("cyrillique conservé", LyricsClient.normalizeLoose("Кино — Группа крови").equals("кино группа крови"));
        check("japonais conservé", LyricsClient.normalizeLoose("あいみょん マリーゴールド").equals("あいみょん マリーゴールド"));
        check("chinois conservé", LyricsClient.normalizeLoose("周杰伦 晴天").equals("周杰伦 晴天"));
        check("arabe conservé", LyricsClient.normalizeLoose("فيروز").equals("فيروز"));
        check("vide", LyricsClient.normalizeLoose("").equals("") && LyricsClient.normalizeLoose(null).equals(""));

        System.out.println("[2] Correspondance des titres");
        check("parenthèses ignorées", LyricsClient.titleMatchScore("Déjà Vu (feat. Jay-Z)", "Deja Vu") == 4);
        check("suffixe - Remastered ignoré", LyricsClient.titleMatchScore("Sicko Mode - Remastered", "Sicko Mode") == 4);
        check("casse/accents", LyricsClient.titleMatchScore("ÉTÉ 2024", "ete 2024") == 4);
        check("chinois identique", LyricsClient.titleMatchScore("晴天 (Live)", "晴天") == 4);
        check("japonais identique", LyricsClient.titleMatchScore("マリーゴールド", "マリーゴールド") == 4);
        check("titres différents", LyricsClient.titleMatchScore("Petit Génie", "Blinding Lights") == 0);
        check("proche par inclusion", LyricsClient.titleMatchScore("Blinding Lights Radio Edit", "Blinding Lights") == 2);

        System.out.println("[3] Correspondance des artistes");
        check("artiste simple", LyricsClient.artistMatch("The Weeknd", "The Weeknd"));
        check("artiste multiple avec feat", LyricsClient.artistMatch("Jungeli, Imen Es, Alonzo", "Jungeli"));
        check("tous les mots présents", LyricsClient.artistMatch("The Weeknd", "The Weeknd, Ariana Grande"));
        check("artiste différent", !LyricsClient.artistMatch("The Weeknd", "Daft Punk"));
        check("artiste requête vide", LyricsClient.artistMatch("", "Qui que ce soit"));
        check("artiste candidat vide", !LyricsClient.artistMatch("The Weeknd", ""));

        File dir = Files.createTempDirectory("sp-lyrics-test").toFile();
        Context ctx = new Context(dir);
        System.out.println("[4] Hors ligne / sans titre");
        JSONObject noTrack = json(LyricsClient.fetch(ctx, "", "X", 0, true, false));
        check("sans titre -> no_track", "no_track".equals(noTrack.optString("reason")) && !noTrack.optBoolean("found"));
        JSONObject offline = json(LyricsClient.fetch(ctx, "Petit Génie", "Jungeli", 217, false, false));
        check("en ligne désactivé -> offline_disabled", "offline_disabled".equals(offline.optString("reason")));

        if (args.length > 0 && "--offline".equals(args[0])) {
            System.out.println("Tests réseau ignorés (--offline).");
        } else {
            System.out.println("[5] Réseau réel (LRCLIB + secours)");
            long t0 = System.currentTimeMillis();
            JSONObject fr = json(LyricsClient.fetch(ctx, "Petit Génie", "Jungeli", 217, true, false));
            System.out.println("     Petit Génie : found=" + fr.optBoolean("found") + " source=" + fr.optString("source")
                    + " synced=" + (fr.optString("syncedLyrics").length() > 0) + " (" + (System.currentTimeMillis() - t0) + " ms)");
            check("chanson française trouvée", fr.optBoolean("found") && fr.optString("source").length() > 0);
            check("paroles non vides", fr.optString("syncedLyrics").length() + fr.optString("plainLyrics").length() > 20);

            JSONObject cached = json(LyricsClient.fetch(ctx, "Petit Génie", "Jungeli", 217, false, false));
            check("cache relu hors ligne", cached.optBoolean("found") && cached.optBoolean("cached"));
            check("source mémorisée", cached.optString("source").equals(fr.optString("source")));

            t0 = System.currentTimeMillis();
            JSONObject zh = json(LyricsClient.fetch(ctx, "晴天", "周杰伦", 269, true, false));
            System.out.println("     晴天 : found=" + zh.optBoolean("found") + " source=" + zh.optString("source")
                    + " synced=" + (zh.optString("syncedLyrics").length() > 0) + " (" + (System.currentTimeMillis() - t0) + " ms)");
            check("chanson chinoise trouvée (Unicode)", zh.optBoolean("found"));

            t0 = System.currentTimeMillis();
            JSONObject en = json(LyricsClient.fetch(ctx, "Blinding Lights", "The Weeknd", 200, true, false));
            System.out.println("     Blinding Lights : found=" + en.optBoolean("found") + " source=" + en.optString("source")
                    + " synced=" + (en.optString("syncedLyrics").length() > 0) + " (" + (System.currentTimeMillis() - t0) + " ms)");
            check("chanson anglaise trouvée", en.optBoolean("found"));

            JSONObject bad = json(LyricsClient.fetch(ctx, "Titre Totalement Inexistant 98765", "Artiste Inconnu 43210", 123, true, false));
            System.out.println("     titre inconnu : found=" + bad.optBoolean("found") + " reason=" + bad.optString("reason"));
            check("titre inconnu non trouvé", !bad.optBoolean("found"));
            check("fichier cache écrit", new File(dir, "lyrics-cache.json").exists());
        }

        System.out.println();
        System.out.println(passed + " test(s) réussi(s), " + failed + " échec(s).");
        if (failed > 0) System.exit(1);
    }
}
