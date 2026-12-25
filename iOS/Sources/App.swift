import SwiftUI
import Combine
import WebKit
import UniformTypeIdentifiers

@main
struct SpotifyPortableApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            WebContainer(model: model)
                .ignoresSafeArea(.all)
                .preferredColorScheme(.dark)
        }
    }
}

struct WebContainer: UIViewRepresentable {
    let model: AppModel
    func makeUIView(context: Context) -> WKWebView { model.makeWebView() }
    func updateUIView(_ uiView: WKWebView, context: Context) { }
}

/// Cœur de l'application iOS : héberge la WebView (interface commune avec Android, bridge.js),
/// la bibliothèque locale, le lecteur audio et la recherche de paroles.
final class AppModel: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate, UIDocumentPickerDelegate {
    let library = LibraryStore()
    let player = AudioPlayer()
    let lyrics = LyricsService()
    private(set) var webView: WKWebView?

    override init() {
        super.init()
        player.onState = { [weak self] json in
            let q = LibraryStore.jsQuote(json)
            self?.eval("window.__spNative && window.__spNative.player(\(q))")
        }
    }

    func makeWebView() -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(self, name: "sp")
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.backgroundColor = UIColor(red: 5.0 / 255.0, green: 5.0 / 255.0, blue: 8.0 / 255.0, alpha: 1)
        wv.isOpaque = false
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.bounces = false
        wv.navigationDelegate = self
        webView = wv
        if let dir = Bundle.main.url(forResource: "www", withExtension: nil) {
            let index = dir.appendingPathComponent("index.html")
            wv.loadFileURL(index, allowingReadAccessTo: dir)
        }
        return wv
    }

    func eval(_ js: String) {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    // MARK: - Messages du pont JavaScript

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        switch action {
        case "ready":
            pushInitial()
        case "pickMusic":
            presentPicker()
        case "play":
            guard let id = body["id"] as? String, let t = library.track(for: id), let url = library.urlFor(id) else {
                eval("window.__spToast && window.__spToast('Morceau introuvable')")
                return
            }
            player.play(id: id, title: t.title, artist: t.artist, url: url)
        case "toggle":
            player.toggle()
        case "pause":
            player.pause()
        case "stop":
            player.stop()
        case "seek":
            player.seek(ms: (body["ms"] as? NSNumber)?.doubleValue ?? 0)
        case "volume":
            player.setVolume((body["v"] as? NSNumber)?.floatValue ?? 1)
        case "remove":
            guard let id = body["id"] as? String else { return }
            if player.currentTrackId == id { player.stop() }
            library.remove(id) { [weak self] json in self?.pushLibrary(json) }
        case "cover":
            let id = body["id"] as? String ?? ""
            let data = id.isEmpty ? "" : library.coverDataURL(id)
            eval("window.__spCover && window.__spCover(\(LibraryStore.jsQuote(id)),\(LibraryStore.jsQuote(data)))")
        case "lyrics":
            let reqId = (body["reqId"] as? NSNumber)?.intValue ?? 0
            let title = body["title"] as? String ?? ""
            let artist = body["artist"] as? String ?? ""
            let duration = (body["duration"] as? NSNumber)?.doubleValue ?? 0
            let online = (body["online"] as? Bool) ?? true
            let force = (body["force"] as? Bool) ?? false
            lyrics.fetch(title: title, artist: artist, duration: duration, online: online, force: force) { [weak self] json in
                self?.eval("window.__spLyrics && window.__spLyrics(\(reqId),\(LibraryStore.jsQuote(json)))")
            }
        case "openUrl":
            if let s = body["url"] as? String, let u = URL(string: s), s.hasPrefix("http") {
                UIApplication.shared.open(u)
            }
        case "openSpotify":
            openSpotify()
        default:
            break
        }
    }

    // MARK: - Pousser l'état vers l'interface

    private func appVersion() -> String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.1.0"
    }

    private func pushInitial() {
        let device: [String: Any] = [
            "platform": "ios",
            "sdk": UIDevice.current.systemVersion,
            "model": UIDevice.current.model,
            "version": appVersion()
        ]
        eval("window.__spNative && window.__spNative.device(\(LibraryStore.jsQuote(LibraryStore.jsonString(device))))")
        pushLibrary(library.jsonSnapshot())
        eval("window.__spNative && window.__spNative.player(\(LibraryStore.jsQuote(player.initialState())))")
    }

    private func pushLibrary(_ json: String) {
        let q = LibraryStore.jsQuote(json)
        eval("window.__spNative && window.__spNative.library(\(q))")
    }

    // MARK: - Sélecteur de fichiers (application Fichiers d'iOS)

    private func presentPicker() {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.audio], asCopy: true)
        picker.allowsMultipleSelection = true
        picker.delegate = self
        topViewController()?.present(picker, animated: true)
    }

    private func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first
        var vc = window?.rootViewController
        while let p = vc?.presentedViewController { vc = p }
        return vc
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if urls.isEmpty { return }
        eval("window.__spToast && window.__spToast('Import en cours…')")
        library.importFiles(urls) { [weak self] json in
            self?.pushLibrary(json)
        }
    }

    private func openSpotify() {
        guard let appURL = URL(string: "spotify://") else { return }
        UIApplication.shared.open(appURL, options: [:]) { ok in
            if !ok, let web = URL(string: "https://open.spotify.com") {
                UIApplication.shared.open(web)
            }
        }
    }
}
