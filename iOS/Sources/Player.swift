import Foundation
import AVFoundation
import MediaPlayer
import UIKit

/// Lecteur local iOS (AVAudioPlayer) : lecture en arrière-plan (session audio « playback »),
/// contrôles de l'écran verrouillé (lecture/pause/position) et état JSON poussé vers l'interface.
final class AudioPlayer: NSObject, AVAudioPlayerDelegate {
    var onState: ((String) -> Void)?

    private var player: AVAudioPlayer?
    private var currentId = ""
    private var currentTitle = ""
    private var currentArtist = ""
    private var prepared = false
    private var playing = false
    private var ended = false
    private var volume: Float = 1
    private var error = ""
    private var timer: Timer?
    private var sessionReady = false

    override init() {
        super.init()
        setupRemoteCommands()
    }

    var currentTrackId: String { currentId }

    // MARK: - API (appelable depuis n'importe quel thread)

    func activateSession() {
        if sessionReady { return }
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playback, mode: .default, options: [])
        try? s.setActive(true)
        sessionReady = true
        UIApplication.shared.beginReceivingRemoteControlEvents()
    }

    func play(id: String, title: String, artist: String, url: URL) {
        DispatchQueue.main.async {
            self.stopTimer()
            self.activateSession()
            self.currentId = id
            self.currentTitle = title
            self.currentArtist = artist
            self.error = ""
            self.ended = false
            self.prepared = false
            self.playing = false
            self.player?.stop()
            self.player = nil
            do {
                let p = try AVAudioPlayer(contentsOf: url)
                p.delegate = self
                p.volume = self.volume
                p.prepareToPlay()
                self.player = p
                self.prepared = true
                if p.play() { self.playing = true }
                else { self.error = "Lecture impossible" }
            } catch {
                self.error = "Format audio non pris en charge (convertissez en MP3, M4A ou WAV)"
            }
            self.updateNowPlaying()
            self.emit()
            if self.playing { self.startTimer() }
        }
    }

    func toggle() {
        DispatchQueue.main.async {
            guard let p = self.player, self.prepared else { return }
            if self.playing {
                p.pause()
                self.playing = false
                self.stopTimer()
            } else {
                if self.ended {
                    p.currentTime = 0
                    self.ended = false
                }
                if p.play() {
                    self.playing = true
                    self.startTimer()
                } else {
                    self.error = "Lecture impossible"
                }
            }
            self.updateNowPlaying()
            self.emit()
        }
    }

    func pause() {
        DispatchQueue.main.async {
            guard let p = self.player, self.prepared, self.playing else { return }
            p.pause()
            self.playing = false
            self.stopTimer()
            self.updateNowPlaying()
            self.emit()
        }
    }

    func stop() {
        DispatchQueue.main.async {
            self.stopTimer()
            self.player?.stop()
            self.player = nil
            self.currentId = ""
            self.currentTitle = ""
            self.currentArtist = ""
            self.prepared = false
            self.playing = false
            self.ended = false
            self.error = ""
            self.emit()
            self.updateNowPlaying()
        }
    }

    func seek(ms: Double) {
        DispatchQueue.main.async {
            guard let p = self.player, self.prepared else { return }
            let t = max(0, min(p.duration, ms / 1000))
            p.currentTime = t
            self.ended = false
            self.updateNowPlaying()
            self.emit()
        }
    }

    func setVolume(_ v: Float) {
        volume = max(0, min(1, v))
        DispatchQueue.main.async {
            self.player?.volume = self.volume
            self.emit()
        }
    }

    func initialState() -> String {
        return stateJson()
    }

    // MARK: - AVAudioPlayerDelegate

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        playing = false
        ended = true
        stopTimer()
        updateNowPlaying()
        emit()
    }

    // MARK: - État JSON

    private func stateJson() -> String {
        let obj: [String: Any] = [
            "id": currentId,
            "playing": playing,
            "ready": prepared,
            "ended": ended,
            "pos": currentPosMs(),
            "dur": durationMs(),
            "volume": volume,
            "error": error
        ]
        return LibraryStore.jsonString(obj)
    }

    private func durationMs() -> Double {
        guard let p = player else { return 0 }
        return Double(p.duration) * 1000
    }

    private func currentPosMs() -> Double {
        guard let p = player, prepared else { return 0 }
        if ended { return Double(p.duration) * 1000 }
        return max(0, Double(p.currentTime) * 1000)
    }

    private func emit() {
        guard Thread.isMainThread else {
            DispatchQueue.main.async { self.emit() }
            return
        }
        onState?(stateJson())
    }

    // MARK: - Minuterie, écran verrouillé

    private func startTimer() {
        stopTimer()
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            self?.emit()
        }
        if let t = timer { RunLoop.main.add(t, forMode: .common) }
    }

    private func stopTimer() {
        timer?.invalidate()
        timer = nil
    }

    private func setupRemoteCommands() {
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            if !self.playing { self.toggle() }
            return .success
        }
        c.pauseCommand.addTarget { [weak self] _ in
            self?.pause()
            return .success
        }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in
            self?.toggle()
            return .success
        }
        c.changePlaybackPositionCommand.isEnabled = true
        c.changePlaybackPositionCommand.addTarget { [weak self] ev in
            guard let e = ev as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            self?.seek(ms: e.positionTime * 1000)
            return .success
        }
        c.nextTrackCommand.isEnabled = false
        c.previousTrackCommand.isEnabled = false
    }

    private func updateNowPlaying() {
        guard !currentId.isEmpty else {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: currentTitle,
            MPMediaItemPropertyArtist: currentArtist,
            MPMediaItemPropertyPlaybackDuration: durationMs() / 1000.0,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentPosMs() / 1000.0,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0
        ]
        if let img = coverImage() { info[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: img.size) { _ in img } }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    private func coverImage() -> UIImage? {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let f = docs.appendingPathComponent("Covers").appendingPathComponent(currentId + ".jpg")
        guard let data = try? Data(contentsOf: f) else { return nil }
        return UIImage(data: data)
    }
}
