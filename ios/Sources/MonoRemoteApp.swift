import SwiftUI

@main struct MonoRemoteApp: App {
  @StateObject private var client = RemoteClient()
  @Environment(\.scenePhase) private var phase
  var body: some Scene {
    WindowGroup {
      RootView().environmentObject(client).onOpenURL { url in
        NotificationCenter.default.post(name: .pairLink, object: url.absoluteString)
      }.onChange(of: phase) { _, value in value == .active ? client.start() : client.suspend() }
    }
  }
}
extension Notification.Name { static let pairLink = Notification.Name("MonoPairLink") }
