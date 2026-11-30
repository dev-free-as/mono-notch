import Foundation

struct Song: Codable, Identifiable, Equatable {
  let id: String
  let title: String
  let artist: String
  let album: String
  let duration: Double
  var position: Double?
  var playing: Bool?
  var albumId: String?
  var albumArtist: String?
  var trackNumber: Int?
}
struct LyricRow: Codable, Identifiable {
  var id: String { "\(t ?? -1)-\(text)" }
  let t: Double?
  let text: String
  let tr: String?
  let words: [LyricWord]?
}
struct QueueItem: Codable, Identifiable {
  let id: String
  let track: Song
}
struct RemoteQueue: Codable {
  var items: [QueueItem]
  var error: String
}
struct Playback: Codable {
  var connected: Bool
  var macName: String
  var track: Song?
  var queue: RemoteQueue
  var volume: Double
  var lyricRevision: String
  var rows: [LyricRow]?
  var index: Int
  var timed: Bool
  var artworkRevision: String
  var sentAt: Double
}
struct PairReply: Decodable {
  let token: String
  let name: String
  let deviceId: String
}
struct SearchReply: Decodable { let tracks: [Song] }
struct APIError: Decodable { let error: String }
struct PairConnection: Codable {
  let host: String
  let pin: String
  let token: String
  let name: String
}

struct LyricWord: Codable {
  let t: Double
  let d: Double
  let w: String
}
struct Album: Codable, Identifiable {
  let id: String
  let title: String
  let artist: String
  let count: Int
  let duration: Double
  let artworkId: String
}
struct MusicPlaylist: Codable, Identifiable {
  let id: String
  let title: String
  let count: Int
  let artworkId: String
}
struct LibraryCatalog: Codable {
  let albums: [Album]
  let playlists: [MusicPlaylist]
  let trackCount: Int
}

struct ImportSong: Decodable, Identifiable {
  let id: String
  let title: String
  let artist: String
  let duration: Double
  let live: Bool
  let thumbnail: String
  let provider: String?
}
struct ImportPreview: Decodable {
  let results: [ImportSong]
  let title: String
  let isPlaylist: Bool
  let truncated: Bool
}
struct ImportSummary: Decodable {
  let queued: Int
  let skipped: Int
  let errors: [String]
}
struct ImportReply: Decodable {
  let ok: Bool
  let result: ImportSummary
}
