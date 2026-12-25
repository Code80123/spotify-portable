import Foundation
import AVFoundation
import UIKit
import CryptoKit

struct Track: Codable {
    var id: String
    var file: String
    var title: String
    var artist: String
    var album: String
    var duration: Double   // millisecondes
    var size: Int64
    var addedAt: Double    // millisecondes (epoch)
    var cover: Bool
}

/// Bibliothèque locale iOS : les fichiers choisis via l'app Fichiers sont copiés dans Documents/Music
/// (l'app reste propriétaire de ses fichiers), les pochettes sont extraites dans Documents/Covers.
final class LibraryStore {
    private let fm = FileManager.default
    private let docs: URL
    private let musicDir: URL
    private let coversDir: URL
    private let libFile: URL
    private let queue = DispatchQueue(label: "com.spotifyportable.library", qos: .userInitiated)
    private var tracks: [Track] = []
    private var coverCache: [String: String] = [:]

    init() {
        docs = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
        musicDir = docs.appendingPathComponent("Music", isDirectory: true)
        coversDir = docs.appendingPathComponent("Covers", isDirectory: true)
        libFile = docs.appendingPathComponent("library.json")
        try? fm.createDirectory(at: musicDir, withIntermediateDirectories: true)
        try? fm.createDirectory(at: coversDir, withIntermediateDirectories: true)
        load()
    }

    // MARK: - Persistance

    private func load() {
        guard let data = try? Data(contentsOf: libFile),
              let arr = try? JSONDecoder().decode([Track].self, from: data) else { return }
        tracks = arr.filter { fm.fileExists(atPath: musicDir.appendingPathComponent($0.file).path) }
    }

    private func save() {
        if let data = try? JSONEncoder().encode(tracks) {
            try? data.write(to: libFile, options: .atomic)
        }
    }

    // MARK: - Accès (thread principal)

    func jsonSnapshot() -> String {
        queue.sync { jsonUnsafe(added: nil, skipped: nil, failed: nil) }
    }

    func urlFor(_ id: String) -> URL? {
        queue.sync {
            guard let t = tracks.first(where: { $0.id == id }) else { return nil }
            let u = musicDir.appendingPathComponent(t.file)
            return fm.fileExists(atPath: u.path) ? u : nil
        }
    }

    func track(for id: String) -> Track? {
        queue.sync { tracks.first(where: { $0.id == id }) }
    }

    func coverDataURL(_ id: String) -> String {
        queue.sync {
            if let hit = coverCache[id] { return hit }
            let f = coversDir.appendingPathComponent(id + ".jpg")
            guard let data = try? Data(contentsOf: f), !data.isEmpty else { return "" }
            let out = "data:image/jpeg;base64," + data.base64EncodedString()
            coverCache[id] = out
            return out
        }
    }

    // MARK: - Import / suppression

    /// Importe des fichiers audio (copies temporaires fournies par UIDocumentPicker) dans Documents/Music.
    func importFiles(_ urls: [URL], completion: @escaping (String) -> Void) {
        queue.async {
            var added = 0, skipped = 0, failed = 0
            for src in urls {
                do {
                    let access = src.startAccessingSecurityScopedResource()
                    defer { if access { src.stopAccessingSecurityScopedResource() } }
                    let name = src.lastPathComponent
                    let size = (try? self.fm.attributesOfItem(atPath: src.path)[.size] as? Int64) ?? 0
                    let id = LibraryStore.sha12(name + "|" + String(size))
                    if self.tracks.contains(where: { $0.id == id }) { skipped += 1; continue }

                    let ext = LibraryStore.safeExt(src.pathExtension)
                    let fileName = id + "." + ext
                    let dest = self.musicDir.appendingPathComponent(fileName)
                    if self.fm.fileExists(atPath: dest.path) { try self.fm.removeItem(at: dest) }
                    try self.fm.copyItem(at: src, to: dest)

                    var t = Track(id: id, file: fileName, title: "", artist: "", album: "",
                                  duration: 0, size: size, addedAt: Date().timeIntervalSince1970 * 1000, cover: false)
                    self.readMetadata(dest: dest, track: &t)
                    self.fallbackFromFileName(&t, name: name)

                    self.tracks.append(t)
                    self.save()
                    added += 1
                } catch {
                    failed += 1
                }
            }
            let json = self.jsonUnsafe(added: added, skipped: skipped, failed: failed)
            DispatchQueue.main.async { completion(json) }
        }
    }

    func remove(_ id: String, completion: @escaping (String) -> Void) {
        queue.async {
            if let idx = self.tracks.firstIndex(where: { $0.id == id }) {
                let t = self.tracks[idx]
                try? self.fm.removeItem(at: self.musicDir.appendingPathComponent(t.file))
                try? self.fm.removeItem(at: self.coversDir.appendingPathComponent(id + ".jpg"))
                self.tracks.remove(at: idx)
                self.coverCache.removeValue(forKey: id)
                self.save()
            }
            let json = self.jsonUnsafe(added: nil, skipped: nil, failed: nil)
            DispatchQueue.main.async { completion(json) }
        }
    }

    // MARK: - Interne

    private func readMetadata(dest: URL, track: inout Track) {
        let asset = AVURLAsset(url: dest)
        let dur = CMTimeGetSeconds(asset.duration)
        if dur.isFinite && dur > 0 { track.duration = dur * 1000 }
        for item in asset.commonMetadata {
            guard let key = item.commonKey?.rawValue else { continue }
            let value = item.stringValue ?? ""
            switch key {
            case AVMetadataKey.commonKeyTitle.rawValue: if !value.isEmpty { track.title = value }
            case AVMetadataKey.commonKeyArtist.rawValue: if !value.isEmpty { track.artist = value }
            case AVMetadataKey.commonKeyAlbumName.rawValue: if !value.isEmpty { track.album = value }
            default: break
            }
        }
        if let art = asset.commonMetadata.first(where: { $0.commonKey == .commonKeyArtwork }),
           let data = art.dataValue, let img = UIImage(data: data) {
            let out = coversDir.appendingPathComponent(track.id + ".jpg")
            if LibraryStore.saveCover(img, to: out) { track.cover = true }
        }
    }

    private func fallbackFromFileName(_ t: inout Track, name: String) {
        if t.title.isEmpty {
            let base = (name as NSString).deletingPathExtension
            if let r = base.range(of: " - ") {
                if t.artist.isEmpty { t.artist = String(base[..<r.lowerBound]).trimmingCharacters(in: .whitespaces) }
                t.title = String(base[r.upperBound...]).trimmingCharacters(in: .whitespaces)
            } else {
                t.title = base.trimmingCharacters(in: .whitespaces)
            }
        }
        if t.title.isEmpty { t.title = "Sans titre" }
        if t.artist.isEmpty { t.artist = "Artiste inconnu" }
    }

    private static func saveCover(_ image: UIImage, to url: URL) -> Bool {
        let maxSide: CGFloat = 480
        let w = image.size.width, h = image.size.height
        guard w > 0, h > 0 else { return false }
        let scale = min(1, maxSide / max(w, h))
        let size = CGSize(width: max(1, (w * scale).rounded()), height: max(1, (h * scale).rounded()))
        let renderer = UIGraphicsImageRenderer(size: size)
        let resized = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let data = resized.jpegData(compressionQuality: 0.85) else { return false }
        do { try data.write(to: url, options: .atomic); return true } catch { return false }
    }

    private func jsonUnsafe(added: Int?, skipped: Int?, failed: Int?) -> String {
        var root: [String: Any] = ["ok": true]
        var arr: [[String: Any]] = []
        for t in tracks {
            arr.append([
                "id": t.id, "title": t.title, "artist": t.artist, "album": t.album,
                "duration": t.duration, "size": t.size, "addedAt": t.addedAt, "cover": t.cover
            ])
        }
        root["tracks"] = arr
        if let a = added { root["added"] = a }
        if let s = skipped { root["skipped"] = s }
        if let f = failed { root["failed"] = f }
        return LibraryStore.jsonString(root)
    }

    static func jsonString(_ obj: Any) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: obj, options: []),
           let s = String(data: data, encoding: .utf8) { return s }
        return "{}"
    }

    /// Échappe une chaîne en littéral JavaScript (guillemets compris).
    static func jsQuote(_ s: String) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: [s], options: []),
           let arr = String(data: data, encoding: .utf8), arr.count >= 2 {
            return String(arr.dropFirst().dropLast())
        }
        return "\"\""
    }

    private static func safeExt(_ ext: String) -> String {
        let cleaned = ext.lowercased().filter { $0.isLetter || $0.isNumber }
        return cleaned.isEmpty ? "audio" : cleaned
    }

    private static func sha12(_ s: String) -> String {
        let digest = SHA256.hash(data: Data(s.utf8))
        return digest.prefix(6).map { String(format: "%02x", Int($0)) }.joined()
    }
}
