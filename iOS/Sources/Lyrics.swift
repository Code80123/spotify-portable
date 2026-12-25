import Foundation
import CryptoKit

/// Recherche des paroles pour iOS : LRCLIB, puis Lyrics.ovh et Songsear en secours,
/// avec cache local (Documents/lyrics-cache.json). Portage de LyricsClient.java (sans QQ Music
/// ni NetEase dans cette première version bêta).
final class LyricsService {
    private let queue = DispatchQueue(label: "com.spotifyportable.lyrics", qos: .userInitiated)
    private let cacheURL: URL
    private var cache: [String: [String: Any]] = [:]
    private var loaded = false
    private let ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    private let maxLyricsChars = 200 * 1024

    init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        cacheURL = docs.appendingPathComponent("lyrics-cache.json")
    }

    // MARK: - API

    func fetch(title rawTitle: String, artist rawArtist: String, duration: Double,
               online: Bool, force: Bool, completion: @escaping (String) -> Void) {
        let title = cleanText(rawTitle, 160)
        let artist = cleanText(rawArtist, 120)
        queue.async {
            let out = self.compute(title: title, artist: artist, duration: duration, online: online, force: force)
            DispatchQueue.main.async { completion(out) }
        }
    }

    private func compute(title: String, artist: String, duration: Double, online: Bool, force: Bool) -> String {
        if title.isEmpty { return notFoundJson("no_track", "Aucun morceau en cours.") }
        let dur = duration > 0 ? duration : 0
        let key = cacheKey(title, artist, dur)
        loadCache()
        if let e = cache[key] {
            let found = (e["found"] as? Bool) ?? false
            if found && !force {
                let src = (e["source"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "lrclib"
                return foundJson(source: src, cached: true, instrumental: (e["instrumental"] as? Bool) ?? false,
                                 title: title, artist: artist, album: (e["album"] as? String) ?? "",
                                 duration: num(e["duration"]), synced: (e["synced"] as? String) ?? "",
                                 plain: (e["plain"] as? String) ?? "")
            }
            if !found && !force && online && cacheFresh(e) {
                return notFoundJson("notfound", "Paroles introuvables pour ce morceau.")
            }
        }
        if !online {
            return notFoundJson("offline_disabled", "Recherche de paroles en ligne désactivée (onglet Ambiance).")
        }

        var reachable = false
        if let r = lrclibFetch(title: title, artist: artist, duration: dur, reachable: &reachable) {
            cachePut(key, found: true, instrumental: r.instrumental, title: r.title.isEmpty ? title : r.title,
                     artist: r.artist.isEmpty ? artist : r.artist, album: r.album,
                     duration: r.duration > 0 ? r.duration : dur, synced: r.synced, plain: r.plain, source: r.source)
            return foundJson(source: r.source, cached: false, instrumental: r.instrumental,
                             title: r.title.isEmpty ? title : r.title, artist: r.artist.isEmpty ? artist : r.artist,
                             album: r.album, duration: r.duration > 0 ? r.duration : dur, synced: r.synced, plain: r.plain)
        }
        if let r = ovhFetch(title: title, artist: artist, duration: dur, reachable: &reachable) {
            cachePut(key, found: true, instrumental: false, title: title, artist: artist, album: "",
                     duration: dur, synced: "", plain: r.plain, source: "lyricsovh")
            return foundJson(source: "lyricsovh", cached: false, instrumental: false, title: title, artist: artist,
                             album: "", duration: dur, synced: "", plain: r.plain)
        }
        if let r = songsearFetch(title: title, artist: artist, duration: dur, reachable: &reachable) {
            cachePut(key, found: true, instrumental: false, title: r.title.isEmpty ? title : r.title,
                     artist: r.artist.isEmpty ? artist : r.artist, album: "", duration: r.duration > 0 ? r.duration : dur,
                     synced: "", plain: r.plain, source: "songsear")
            return foundJson(source: "songsear", cached: false, instrumental: false,
                             title: r.title.isEmpty ? title : r.title, artist: r.artist.isEmpty ? artist : r.artist,
                             album: "", duration: r.duration > 0 ? r.duration : dur, synced: "", plain: r.plain)
        }
        if !reachable {
            return notFoundJson("offline", "Aucune source de paroles joignable (pas de connexion ?).")
        }
        cachePut(key, found: false, instrumental: false, title: title, artist: artist, album: "",
                 duration: dur, synced: "", plain: "", source: "auto")
        return notFoundJson("notfound", "Paroles introuvables pour ce morceau.")
    }

    // MARK: - Cache

    private func loadCache() {
        if loaded { return }
        loaded = true
        guard let data = try? Data(contentsOf: cacheURL),
              let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        for (k, v) in root {
            if let e = v as? [String: Any] { cache[k] = e }
        }
    }

    private func saveCache() {
        if let data = try? JSONSerialization.data(withJSONObject: cache, options: []) {
            try? data.write(to: cacheURL, options: .atomic)
        }
    }

    private func cacheFresh(_ e: [String: Any]) -> Bool {
        let at = num(e["at"])
        let ttl: Double = ((e["found"] as? Bool) ?? false) ? 30 * 24 * 3600 * 1000 : 24 * 3600 * 1000
        return Date().timeIntervalSince1970 * 1000 - at < ttl
    }

    private func cachePut(_ key: String, found: Bool, instrumental: Bool, title: String, artist: String,
                          album: String, duration: Double, synced: String, plain: String, source: String) {
        cache[key] = ["at": Date().timeIntervalSince1970 * 1000, "found": found, "instrumental": instrumental,
                      "title": title, "artist": artist, "album": album, "duration": duration,
                      "source": source, "synced": synced, "plain": plain]
        if cache.count > 500 {
            let old = cache.sorted { num($0.value["at"]) < num($1.value["at"]) }.prefix(100).map { $0.key }
            old.forEach { cache.removeValue(forKey: $0) }
        }
        saveCache()
    }

    // MARK: - Normalisation et correspondance

    static func isLatin(_ s: Unicode.Scalar) -> Bool {
        let v = s.value
        if v < 0x80 { return true }
        return (v >= 0x00C0 && v <= 0x024F) || (v >= 0x1E00 && v <= 0x1EFF)
            || (v >= 0x2C60 && v <= 0x2C7F) || (v >= 0xA720 && v <= 0xA7FF) || (v >= 0xAB30 && v <= 0xAB6F)
    }

    /// Minuscules, sans accents latins ni ponctuation ; les écritures non latines (japonais, chinois,
    /// coréen, cyrillique, arabe…) sont conservées telles quelles.
    static func normalizeLoose(_ s: String) -> String {
        var out = ""
        var sp = false
        let latinLocale = Locale(identifier: "en_US_POSIX")
        for ch in s {
            if let first = ch.unicodeScalars.first, isLatin(first) {
                let folded = String(ch).folding(options: [.diacriticInsensitive, .caseInsensitive], locale: latinLocale)
                for u in folded.unicodeScalars {
                    if CharacterSet.alphanumerics.contains(u) {
                        out.unicodeScalars.append(u); sp = false
                    } else if !sp && !out.isEmpty {
                        out.append(" "); sp = true
                    }
                }
            } else if ch.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) }) {
                out.append(contentsOf: ch.lowercased()); sp = false
            } else if !sp && !out.isEmpty {
                out.append(" "); sp = true
            }
        }
        return out.trimmingCharacters(in: .whitespaces)
    }

    private func stripTitleExtras(_ title: String) -> String {
        if title.isEmpty { return "" }
        let s = title.replacingOccurrences(of: "\\s*[\\(\\[\\{][^\\)\\]\\}]*[\\)\\]\\}]", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
        return s.isEmpty ? title : s
    }

    private func titleCore(_ title: String) -> String {
        var s = stripTitleExtras(title)
        s = s.replacingOccurrences(of: "\\s+[-–—]\\s+.*$", with: " ", options: .regularExpression)
        return LyricsService.normalizeLoose(s)
    }

    private func firstArtist(_ artist: String) -> String {
        if artist.isEmpty { return "" }
        let parts = artist.components(separatedBy: CharacterSet(charactersIn: ",;/&"))
        for p in parts {
            let t = p.trimmingCharacters(in: .whitespaces)
            if !t.isEmpty { return t }
        }
        return artist
    }

    private func tokens(_ s: String) -> [String] {
        s.isEmpty ? [] : s.split(separator: " ").map(String.init)
    }

    private func contained(_ small: [String], _ big: [String]) -> Bool {
        if small.isEmpty || big.isEmpty { return false }
        for s in small { if !big.contains(s) { return false } }
        return true
    }

    func titleMatchScore(_ query: String, _ candidate: String) -> Int {
        let a = titleCore(query), b = titleCore(candidate)
        if a.isEmpty || b.isEmpty { return 0 }
        if a == b { return 4 }
        if a.count >= 3 && b.count >= 3 && (a.contains(b) || b.contains(a)) { return 2 }
        let qa = tokens(a), cb = tokens(b)
        if qa.count >= 2 && cb.count >= 2 && (contained(qa, cb) || contained(cb, qa)) { return 2 }
        return 0
    }

    func artistMatch(_ query: String, _ candidate: String) -> Bool {
        let qa = LyricsService.normalizeLoose(firstArtist(query))
        if qa.isEmpty { return true }
        let ca = LyricsService.normalizeLoose(candidate)
        if ca.isEmpty { return false }
        if qa == ca { return true }
        let qt = tokens(qa), ct = tokens(ca)
        return contained(qt, ct) || contained(ct, qt)
    }

    private func scoreCandidate(_ title: String, _ artist: String, _ duration: Double,
                                _ cTitle: String, _ cArtist: String, _ cDur: Double, _ index: Int) -> Double {
        let ts = titleMatchScore(title, cTitle)
        if ts == 0 { return -1 }
        if !artistMatch(artist, cArtist) { return -1 }
        var sc = Double(ts) + 3
        if duration > 0 && cDur > 0 {
            let diff = abs(cDur - duration)
            if diff <= 2.5 { sc += 3 } else if diff <= 6 { sc += 1.5 } else if diff <= 15 { sc -= 0.5 } else { sc -= 3 }
        }
        return sc - Double(index) * 0.02
    }

    private func cleanText(_ v: String, _ maxLen: Int) -> String {
        let filtered = String(v.unicodeScalars.map { ($0.value < 32 || $0.value == 127) ? " " : String($0) }.joined())
        let s = filtered.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
        return s.count > maxLen ? String(s.prefix(maxLen)).trimmingCharacters(in: .whitespaces) : s
    }

    private func cleanLyrics(_ s: String) -> String {
        var t = s.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
            .replacingOccurrences(of: "\0", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        if t.count > maxLyricsChars { t = String(t.prefix(maxLyricsChars)) }
        return t
    }

    private func cacheKey(_ title: String, _ artist: String, _ duration: Double) -> String {
        let dur = duration > 0 ? Int(duration.rounded()) : 0
        let s = LyricsService.normalizeLoose(title) + "|" + LyricsService.normalizeLoose(artist) + "|" + String(dur)
        return String(SHA256.hash(data: Data(s.utf8)).prefix(6).map { String(format: "%02x", Int($0)) }.joined())
    }

    private func num(_ v: Any?) -> Double {
        if let d = v as? Double { return d }
        if let i = v as? Int { return Double(i) }
        if let n = v as? NSNumber { return n.doubleValue }
        if let s = v as? String { return Double(s) ?? 0 }
        return 0
    }

    private func str(_ d: [String: Any], _ k: String) -> String {
        if let s = d[k] as? String { return s }
        if let n = d[k] as? NSNumber { return n.stringValue }
        return ""
    }

    private func bool(_ d: [String: Any], _ k: String) -> Bool {
        if let b = d[k] as? Bool { return b }
        if let n = d[k] as? NSNumber { return n.boolValue }
        return false
    }

    // MARK: - HTTP

    private func enc(_ s: String) -> String {
        var set = CharacterSet.urlQueryAllowed
        set.remove(charactersIn: "&+=?#")
        return s.addingPercentEncoding(withAllowedCharacters: set) ?? s
    }

    private struct HttpResult { let status: Int; let text: String }

    private func httpGet(_ urlString: String, _ timeout: TimeInterval, _ referer: String? = nil) -> HttpResult? {
        guard let url = URL(string: urlString) else { return nil }
        var req = URLRequest(url: url, timeoutInterval: timeout)
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
        if let r = referer { req.setValue(r, forHTTPHeaderField: "Referer") }
        let sem = DispatchSemaphore(value: 0)
        var result: HttpResult?
        let task = URLSession.shared.dataTask(with: req) { data, resp, _ in
            if let http = resp as? HTTPURLResponse {
                let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
                result = HttpResult(status: http.statusCode, text: text)
            }
            sem.signal()
        }
        task.resume()
        _ = sem.wait(timeout: .now() + timeout + 2)
        return result
    }

    private func jsonObject(_ text: String) -> [String: Any]? {
        guard let d = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private func jsonArray(_ text: String) -> [[String: Any]]? {
        guard let d = text.data(using: .utf8),
              let arr = (try? JSONSerialization.jsonObject(with: d)) as? [Any] else { return nil }
        return arr.compactMap { $0 as? [String: Any] }
    }

    // MARK: - Résultat

    private struct Result {
        var source = ""
        var synced = ""
        var plain = ""
        var title = ""
        var artist = ""
        var album = ""
        var duration: Double = 0
        var instrumental = false
    }

    private func decodeHtml(_ s: String) -> String {
        var t = s
        let named: [(String, String)] = [("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""),
                                         ("&apos;", "'"), ("&#39;", "'"), ("&nbsp;", " ")]
        for (k, v) in named { t = t.replacingOccurrences(of: k, with: v) }
        if let rx = try? NSRegularExpression(pattern: "&#(x?)([0-9a-fA-F]+);") {
            let ns = t as NSString
            let matches = rx.matches(in: t, range: NSRange(location: 0, length: ns.length))
            for m in matches.reversed() {
                let hex = ns.substring(with: m.range(at: 1)) == "x"
                let digits = ns.substring(with: m.range(at: 2))
                if let cp = UInt32(digits, radix: hex ? 16 : 10), let scalar = Unicode.Scalar(cp) {
                    let r = Range(m.range, in: t)!
                    t.replaceSubrange(r, with: String(Character(scalar)))
                }
            }
        }
        return t
    }

    private func lrclibPick(_ obj: [String: Any]) -> Result? {
        let synced = cleanLyrics(str(obj, "syncedLyrics"))
        let plain = cleanLyrics(str(obj, "plainLyrics"))
        let instr = bool(obj, "instrumental")
        if synced.isEmpty && plain.isEmpty && !instr { return nil }
        return Result(source: "lrclib", synced: synced, plain: plain, title: cleanText(str(obj, "trackName"), 160),
                      artist: cleanText(str(obj, "artistName"), 160), album: cleanText(str(obj, "albumName"), 160),
                      duration: num(obj["duration"]), instrumental: instr)
    }

    private func lrclibFetch(title: String, artist: String, duration: Double, reachable: inout Bool) -> Result? {
        var titles: [String] = [title]
        let st = stripTitleExtras(title)
        if !st.isEmpty && st != title { titles.append(st) }
        var artists: [String] = []
        if !artist.isEmpty { artists.append(artist) }
        let fa = firstArtist(artist)
        if !fa.isEmpty && fa != artist { artists.append(fa) }
        if artists.isEmpty { artists.append("") }
        let intDur = duration > 0 ? Int(duration.rounded()) : 0
        var tries = 0
        for tt in titles {
            for aa in artists where tries < 4 {
                if aa.isEmpty { continue }
                let base = "https://lrclib.net/api/get?artist_name=" + enc(aa) + "&track_name=" + enc(tt)
                if intDur > 0 {
                    tries += 1
                    if let r = httpGet(base + "&duration=\(intDur)", 8) {
                        reachable = true
                        if r.status == 200, let o = jsonObject(r.text), let p = lrclibPick(o) { return p }
                    }
                }
                tries += 1
                if let r = httpGet(base, 8) {
                    reachable = true
                    if r.status == 200, let o = jsonObject(r.text), let p = lrclibPick(o) { return p }
                }
            }
        }
        let searchTitle = st.isEmpty ? title : st
        let searchArtist = fa.isEmpty ? artist : fa
        let encTitle = enc(searchTitle)
        let url = searchArtist.isEmpty
            ? "https://lrclib.net/api/search?q=" + encTitle
            : "https://lrclib.net/api/search?track_name=" + encTitle + "&artist_name=" + enc(searchArtist)
        if let r = httpGet(url, 10) {
            reachable = true
            if r.status == 200, let arr = jsonArray(r.text) {
                var best: (Double, Result)?
                for (i, o) in arr.prefix(40).enumerated() {
                    guard let p = lrclibPick(o) else { continue }
                    let ts = titleMatchScore(searchTitle, str(o, "trackName"))
                    if ts == 0 { continue }
                    if !artistMatch(searchArtist, str(o, "artistName")) { continue }
                    var sc = Double(ts) + 3
                    if duration > 0 && p.duration > 0 {
                        let diff = abs(p.duration - duration)
                        if diff <= 2.5 { sc += 3 } else if diff <= 6 { sc += 1 } else if diff <= 15 { sc -= 1 } else { sc -= 3 }
                    }
                    if !p.synced.isEmpty { sc += 1.5 }
                    sc -= Double(i) * 0.01
                    if best == nil || sc > best!.0 { best = (sc, p) }
                }
                if let b = best { return b.1 }
            }
        }
        return nil
    }

    // MARK: - Secours : Lyrics.ovh

    private func ovhFetch(title: String, artist: String, duration: Double, reachable: inout Bool) -> Result? {
        if artist.isEmpty { return nil }
        var titles = [title]
        let st = stripTitleExtras(title)
        if !st.isEmpty && st != title { titles.append(st) }
        var artists = [artist]
        let fa = firstArtist(artist)
        if !fa.isEmpty && fa != artist { artists.append(fa) }
        var tries = 0
        for tt in titles {
            for aa in artists where tries < 3 {
                if aa.trimmingCharacters(in: .whitespaces).isEmpty || tt.trimmingCharacters(in: .whitespaces).isEmpty { continue }
                tries += 1
                guard let r = httpGet("https://api.lyrics.ovh/v1/" + enc(aa) + "/" + enc(tt), 5) else { continue }
                reachable = true
                if r.status != 200 { continue }
                guard let o = jsonObject(r.text) else { continue }
                let plain = cleanLyrics(decodeHtml(str(o, "lyrics")))
                if plain.isEmpty { continue }
                return Result(source: "lyricsovh", synced: "", plain: plain, title: title, artist: artist,
                              album: "", duration: duration, instrumental: false)
            }
        }
        return nil
    }

    // MARK: - Secours : Songsear

    private func stripHtml(_ html: String) -> String {
        var s = html.replacingOccurrences(of: "(?i)<br\\s*/?>", with: "\n", options: .regularExpression)
        s = s.replacingOccurrences(of: "(?i)</p\\s*>", with: "\n", options: .regularExpression)
        s = s.replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
        return cleanLyrics(decodeHtml(s))
    }

    private func songsearFetch(title: String, artist: String, duration: Double, reachable: inout Bool) -> Result? {
        let q = cleanText(title + " " + firstArtist(artist), 160)
        if q.isEmpty { return nil }
        guard let r = httpGet("https://songsear.ch/api/search?q=" + enc(q), 5, "https://songsear.ch/") else { return nil }
        reachable = true
        if r.status != 200 { return nil }
        guard let root = jsonObject(r.text), let results = root["results"] as? [[String: Any]] else { return nil }
        var cands: [(Double, Int, String, String)] = []
        for (i, o) in results.prefix(12).enumerated() {
            let id = Int(num(o["id"]))
            if id <= 0 { continue }
            let name = decodeHtml(str(o, "name"))
            let ar = (o["artist"] as? [String: Any]).map { decodeHtml(str($0, "name")) } ?? ""
            let sc = scoreCandidate(title, artist, duration, name, ar, 0, i)
            if sc < 0 { continue }
            cands.append((sc, id, name, ar))
        }
        cands.sort { $0.0 > $1.0 }
        for (_, id, name, ar) in cands.prefix(2) {
            guard let dr = httpGet("https://songsear.ch/api/song/\(id)", 5, "https://songsear.ch/") else { continue }
            reachable = true
            if dr.status != 200 { continue }
            guard let o = jsonObject(dr.text), let song = o["song"] as? [String: Any] else { continue }
            let plain = stripHtml(str(song, "text_html"))
            if plain.isEmpty { continue }
            return Result(source: "songsear", synced: "", plain: plain, title: name, artist: ar,
                          album: "", duration: duration, instrumental: false)
        }
        return nil
    }

    // MARK: - JSON de réponse

    private func foundJson(source: String, cached: Bool, instrumental: Bool, title: String, artist: String,
                           album: String, duration: Double, synced: String, plain: String) -> String {
        var plainOut = plain
        if plainOut.isEmpty && !synced.isEmpty { plainOut = plainFromLrc(synced) }
        let obj: [String: Any] = [
            "ok": true, "found": true, "source": source, "cached": cached, "instrumental": instrumental,
            "title": title, "artist": artist, "album": album, "duration": duration,
            "syncedLyrics": synced, "plainLyrics": plainOut
        ]
        return LibraryStore.jsonString(obj)
    }

    private func notFoundJson(_ reason: String, _ message: String) -> String {
        let obj: [String: Any] = ["ok": true, "found": false, "source": "auto", "cached": false,
                                  "reason": reason, "message": message]
        return LibraryStore.jsonString(obj)
    }

    private func plainFromLrc(_ lrc: String) -> String {
        var out: [String] = []
        for raw in lrc.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n") {
            let line = raw.replacingOccurrences(of: "^\\s*\\[[a-zA-Z#]+:[^\\]]*\\]\\s*$", with: "", options: .regularExpression)
            if line.isEmpty && raw.contains("[") { continue }
            let stripped = raw.replacingOccurrences(of: "^(?:\\s*\\[\\d{1,3}:\\d{1,2}(?:[.:]\\d{1,3})?\\])+\\s*", with: "", options: .regularExpression)
            let t = stripped.trimmingCharacters(in: .whitespaces)
            if !t.isEmpty { out.append(t) }
        }
        return cleanLyrics(out.joined(separator: "\n"))
    }
}
