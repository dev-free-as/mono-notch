import SwiftUI

func clock(_ value: Double) -> String {
  let n = max(0, Int(value))
  return "\(n/60):\(String(format:"%02d",n%60))"
}
struct ConnectionView: View {
  @EnvironmentObject var client: RemoteClient
  @Binding var link: String
  @State private var code = ""
  @State private var scanner = false
  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 28) {
          Image(systemName: "hifispeaker.and.homepod.fill").font(.system(size: 40)).padding(
            .top, 36)
          VStack(alignment: .leading, spacing: 10) {
            Text("Mac 연결").font(.largeTitle.bold())
            Text("Mac → Mono Notch → 설정에서 아이폰 원격 연결을 켜세요.").foregroundStyle(.secondary).lineSpacing(
              4)
          }
          Button {
            scanner = true
          } label: {
            Label(link.isEmpty ? "QR 코드 스캔" : "QR 코드 다시 스캔", systemImage: "qrcode.viewfinder")
              .frame(maxWidth: .infinity).padding(12)
          }.buttonStyle(.borderedProminent).tint(.primary)
          VStack(alignment: .leading, spacing: 14) {
            TextField("연결 QR 링크 붙여넣기", text: $link, axis: .vertical).font(.caption)
              .textInputAutocapitalization(.never).autocorrectionDisabled().lineLimit(2...4)
              .padding(14).background(.quaternary, in: RoundedRectangle(cornerRadius: 12))
            TextField("Mac의 6자리 코드", text: $code).keyboardType(.numberPad).font(
              .title2.monospacedDigit()
            ).padding(14).background(.quaternary, in: RoundedRectangle(cornerRadius: 12))
            Button {
              Task { await client.pair(link: link, code: code) }
            } label: {
              HStack {
                Text("연결")
                if client.connecting { ProgressView() }
              }.frame(maxWidth: .infinity).padding(12)
            }.buttonStyle(.borderedProminent).tint(.primary).disabled(
              link.isEmpty || code.count != 6 || client.connecting)
          }
          Text("아이폰과 Mac을 같은 Wi-Fi에 연결하세요.").font(.footnote).foregroundStyle(.secondary)
        }.padding(28)
      }.navigationTitle("Mono Remote").navigationBarTitleDisplayMode(.inline).sheet(
        isPresented: $scanner
      ) {
        QRScanner { value in
          link = value
          scanner = false
        }.ignoresSafeArea().overlay(alignment: .topTrailing) {
          Button("닫기") { scanner = false }.padding().background(.ultraThinMaterial, in: Capsule())
            .padding()
        }
      }
    }
  }
}
struct TransportButton: View {
  @EnvironmentObject var client: RemoteClient
  let symbol: String
  let label: String
  let action: String
  var size: CGFloat = 25
  @State private var busy = false
  var body: some View {
    Button {
      guard !busy else { return }
      busy = true
      Task {
        await client.send("transport", action)
        busy = false
      }
    } label: {
      Image(systemName: symbol).font(.system(size: size)).frame(width: 48, height: 48)
    }.disabled(busy).accessibilityLabel(label)
  }
}
