import CryptoKit
import Foundation
import Security
import SwiftUI

final class PinnedSession: NSObject, URLSessionDelegate, @unchecked Sendable {
  let pin: String
  init(pin: String) { self.pin = pin }
  func urlSession(
    _ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
      let trust = challenge.protectionSpace.serverTrust,
      let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
      let certificate = chain.first
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    let digest = SHA256.hash(data: SecCertificateCopyData(certificate) as Data).map {
      String(format: "%02x", $0)
    }.joined()
    guard digest == pin else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) { completionHandler(nil) }
}
enum Vault {
  static let service = "dev.mono.remote.connection"
  static func save(_ data: Data) {
    SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service] as CFDictionary)
    SecItemAdd(
      [
        kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: "mac",
        kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      ] as CFDictionary, nil)
  }
  static func load() -> Data? {
    var item: CFTypeRef?
    SecItemCopyMatching(
      [
        kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecReturnData: true,
        kSecMatchLimit: kSecMatchLimitOne,
      ] as CFDictionary, &item)
    return item as? Data
  }
  static func clear() {
    SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service] as CFDictionary)
  }
}
@MainActor final class RemoteClient: ObservableObject {
  @Published var connection: PairConnection?
  @Published var playback: Playback?
  @Published var lyrics: [LyricRow] = []
  @Published var artwork: UIImage?
  @Published var results: [Song] = []
  @Published var status = "Mac에 연결하세요"
  @Published var error: String?
  @Published var connecting = false
  @Published var searching = false
  private var session: URLSession?
  private var task: Task<Void, Never>?
  private var searchTask: Task<Void, Never>?
  private var artworkRevision = ""
  private var receivedAt = Date()
  init() {
    if let data = Vault.load(), let c = try? JSONDecoder().decode(PairConnection.self, from: data) {
      connection = c
      configure(pin: c.pin)
    }
  }
  func configure(pin: String) {
    session?.invalidateAndCancel()
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 8
    config.timeoutIntervalForResource = 12
    config.waitsForConnectivity = false
    session = URLSession(
      configuration: config, delegate: PinnedSession(pin: pin), delegateQueue: nil)
  }
  func validate(link: String) throws -> (String, String) {
    guard let c = URLComponents(string: link), c.scheme == "mononotch", c.host == "pair",
      let host = c.queryItems?.first(where: { $0.name == "host" })?.value,
      let pin = c.queryItems?.first(where: { $0.name == "pin" })?.value,
      let u = URLComponents(string: host), u.scheme == "https", u.user == nil, u.password == nil,
      u.query == nil, u.path == "" || u.path == "/", let h = u.host,
      h.split(separator: ".").count == 4,
      h.split(separator: ".").allSatisfy({ Int($0).map { (0...255).contains($0) } ?? false }),
      pin.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil
    else { throw URLError(.badURL) }
    return (host.trimmingCharacters(in: CharacterSet(charactersIn: "/")), pin)
  }
  func pair(link: String, code: String) async {
    guard !connecting else { return }
    connecting = true
    defer { connecting = false }
    do {
      let (host, pin) = try validate(link: link)
      guard code.count == 6 && code.allSatisfy(\.isNumber) else {
        throw NSError(
          domain: "Mono", code: 1, userInfo: [NSLocalizedDescriptionKey: "Mac의 6자리 코드를 입력하세요."])
      }
      configure(pin: pin)
      let reply: PairReply = try await request(
        host: host, path: "/v1/pair", body: ["code": code, "name": UIDevice.current.name],
        token: nil)
      let c = PairConnection(host: host, pin: pin, token: reply.token, name: reply.name)
      Vault.save(try JSONEncoder().encode(c))
      connection = c
      status = "연결됨"
      error = nil
      start()
    } catch { self.error = message(error) }
  }
  func request<T: Decodable>(host: String, path: String, body: [String: Any]? = nil, token: String?)
    async throws -> T
  {
    let data = try await raw(host: host, path: path, body: body, token: token)
    return try JSONDecoder().decode(T.self, from: data)
  }
  func raw(host: String, path: String, body: [String: Any]? = nil, token: String?) async throws
    -> Data
  {
    guard let url = URL(string: host + path), let session else { throw URLError(.badURL) }
    var req = URLRequest(url: url)
    if let token { req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
    if let body {
      req.httpMethod = "POST"
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let (data, response) = try await session.data(for: req)
    guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
    guard (200...299).contains(response.statusCode) else {
      let text = (try? JSONDecoder().decode(APIError.self, from: data).error) ?? "Mac 연결을 확인하세요."
      throw NSError(
        domain: "Mono", code: response.statusCode, userInfo: [NSLocalizedDescriptionKey: text])
    }
    return data
  }
  func message(_ e: Error) -> String {
    if (e as NSError).domain == NSURLErrorDomain {
      return "Mac이 켜져 있고 같은 Wi-Fi인지 확인하세요. 인증서가 바뀌었다면 QR로 다시 연결하세요."
    }
    return e.localizedDescription
  }
  func start() {
    guard connection != nil else { return }
    task?.cancel()
    task = Task {
      while !Task.isCancelled {
        await refresh()
        do { try await Task.sleep(for: .seconds(1)) } catch { break }
      }
    }
  }
  func suspend() {
    task?.cancel()
    task = nil
  }
  func refresh() async {
    guard let c = connection else { return }
    do {
      let rev = playback?.lyricRevision ?? ""
      let s: Playback = try await request(
        host: c.host, path: "/v1/state?revision=" + rev, token: c.token)
      if let rows = s.rows { lyrics = rows }
      playback = s
      receivedAt = Date()
      status = s.connected ? "연결됨" : "Music 다시 연결 중"
      if artworkRevision != s.artworkRevision {
        artworkRevision = s.artworkRevision
        artwork = nil
        if !s.artworkRevision.isEmpty,
          let data = try? await raw(host: c.host, path: "/v1/artwork", token: c.token)
        {
          artwork = UIImage(data: data)
        }
      }
    } catch { if !Task.isCancelled { status = "재연결 중" } }
  }
  func position(now: Date = Date()) -> Double {
    guard let t = playback?.track else { return 0 }
    return min(
      t.duration,
      max(
        0, (t.position ?? 0) + (t.playing == true ? min(3, now.timeIntervalSince(receivedAt)) : 0)))
  }
  func send(_ action: String, _ value: Any = NSNull()) async {
    guard let c = connection else { return }
    do {
      _ = try await raw(
        host: c.host, path: "/v1/action",
        body: ["action": action, "value": value, "requestId": UUID().uuidString], token: c.token)
      error = nil
      await refresh()
    } catch { self.error = message(error) }
  }
  func search(_ query: String) {
    searchTask?.cancel()
    guard let c = connection else { return }
    searchTask = Task {
      do {
        try await Task.sleep(for: .milliseconds(350))
        searching = true
        defer { searching = false }
        var components = URLComponents()
        components.queryItems = [URLQueryItem(name: "q", value: query)]
        let r: SearchReply = try await request(
          host: c.host, path: "/v1/search?" + (components.percentEncodedQuery ?? ""), token: c.token
        )
        guard !Task.isCancelled else { return }
        results = r.tracks
      } catch { if !Task.isCancelled { self.error = message(error) } }
    }
  }
  func disconnect() {
    suspend()
    searchTask?.cancel()
    session?.invalidateAndCancel()
    connection = nil
    playback = nil
    lyrics = []
    artwork = nil
    artworkRevision = ""
    Vault.clear()
    status = "Mac에 연결하세요"
  }
}
