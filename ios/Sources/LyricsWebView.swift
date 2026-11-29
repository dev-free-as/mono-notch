import SwiftUI
import WebKit

struct LyricsWebView: UIViewRepresentable {
  @EnvironmentObject var client: RemoteClient
  @Environment(\.colorScheme) var scheme
  var translation: Bool
  func makeCoordinator() -> Coordinator { Coordinator(client: client) }
  func makeUIView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.userContentController.add(context.coordinator, name: "seek")
    let view = WKWebView(frame: .zero, configuration: config)
    view.isOpaque = false
    view.backgroundColor = .clear
    view.scrollView.backgroundColor = .clear
    view.scrollView.isScrollEnabled = false
    view.navigationDelegate = context.coordinator
    context.coordinator.webView = view
    if let url = Bundle.main.url(
      forResource: "index", withExtension: "html", subdirectory: "Lyrics")
    {
      view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }
    return view
  }
  func updateUIView(_ uiView: WKWebView, context: Context) {
    context.coordinator.state = client.playback
    context.coordinator.rows = client.lyrics
    context.coordinator.position = client.position()
    context.coordinator.translation = translation
    context.coordinator.theme = scheme == .dark ? "dark" : "light"
    context.coordinator.push()
  }
  static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
    uiView.configuration.userContentController.removeScriptMessageHandler(forName: "seek")
    uiView.stopLoading()
    uiView.navigationDelegate = nil
  }
  final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    let client: RemoteClient
    weak var webView: WKWebView?
    var ready = false
    var state: Playback?
    var rows: [LyricRow] = []
    var position = 0.0
    var translation = true
    var theme = "light"
    var revision = ""
    init(client: RemoteClient) { self.client = client }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      ready = true
      revision = ""
      push()
    }
    func webView(
      _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) { decisionHandler(navigationAction.request.url?.isFileURL == true ? .allow : .cancel) }
    func userContentController(
      _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
    ) {
      guard message.frameInfo.isMainFrame, message.name == "seek",
        let time = message.body as? Double, time.isFinite, time >= 0
      else { return }
      Task { @MainActor in await client.send("seek", time) }
    }
    func push() {
      guard ready, let webView, let state else { return }
      var payload: [String: Any] = [
        "revision": state.lyricRevision,
        "track": [
          "position": position, "duration": state.track?.duration ?? 0,
          "playing": state.track?.playing ?? false,
        ], "timed": state.timed, "translation": translation, "theme": theme,
        "sentAt": Date().timeIntervalSince1970 * 1000,
      ]
      if revision != state.lyricRevision, let encoded = try? JSONEncoder().encode(rows),
        let data = try? JSONSerialization.jsonObject(with: encoded)
      {
        payload["rows"] = data
        revision = state.lyricRevision
      }
      guard let data = try? JSONSerialization.data(withJSONObject: payload),
        let text = String(data: data, encoding: .utf8)
      else { return }
      webView.evaluateJavaScript("window.monoLyrics?.receive(\(text));", completionHandler: nil)
    }
  }
}
