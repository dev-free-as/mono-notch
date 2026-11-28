import SwiftUI

func clock(_ value: Double) -> String {
  let n = max(0, Int(value))
  return "\(n/60):\(String(format:"%02d",n%60))"
}
struct RootView: View {
  @EnvironmentObject var client: RemoteClient
  @State private var tab = 0
  @State private var connectionSheet = false
  @State private var link = ""
  var body: some View {
    Group {
      if client.connection == nil {
        ConnectionView(link: $link)
      } else {
        TabView(selection: $tab) {
          PlayerView().tabItem { Label("재생", systemImage: "play.circle") }.tag(0)
          LibraryView().tabItem { Label("보관함", systemImage: "magnifyingglass") }.tag(1)
          QueueView().tabItem { Label("대기열", systemImage: "list.bullet") }.tag(2)
          NavigationStack {
            Form {
              Section("Mac") {
                LabeledContent(client.connection?.name ?? "Mac", value: client.status)
                Button("다시 연결") { client.start() }
                Button("다른 Mac 연결") { connectionSheet = true }
                Button("연결 해제", role: .destructive) { client.disconnect() }
              }
              Section {
                Text("Mac의 Mono Notch가 켜져 있어야 합니다. 같은 Wi-Fi에서 연결할 수 있어요.").foregroundStyle(
                  .secondary)
              }
            }.navigationTitle("설정")
          }.tabItem { Label("설정", systemImage: "gearshape") }.tag(3)
        }
      }
    }.tint(.primary).sheet(isPresented: $connectionSheet) { ConnectionView(link: $link) }.alert(
      "확인",
      isPresented: Binding(get: { client.error != nil }, set: { if !$0 { client.error = nil } })
    ) {
      Button("확인") { client.error = nil }
    } message: {
      Text(client.error ?? "")
    }.onReceive(NotificationCenter.default.publisher(for: .pairLink)) { n in
      if let value = n.object as? String {
        link = value
        connectionSheet = client.connection != nil
      }
    }.onChange(of: client.connection?.token) { _, _ in connectionSheet = false }
  }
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
          Image(systemName: "hifispeaker.and.homepod.fill").font(.system(size: 50)).padding(
            .top, 36)
          VStack(alignment: .leading, spacing: 10) {
            Text("Mac의 음악을\n손 안에서.").font(.largeTitle.bold())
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
struct PlayerView: View {
  @EnvironmentObject var client: RemoteClient
  @State private var lyrics = false
  @State private var seek = 0.0
  @State private var editing = false
  @State private var volume = 50.0
  @State private var volumeEditing = false
  var body: some View {
    NavigationStack {
      GeometryReader { geo in
        ScrollView {
          VStack(alignment: .leading, spacing: 22) {
            HStack {
              Image(systemName: "laptopcomputer")
              Text(client.status)
              Spacer()
              Text("MONO REMOTE").font(.caption2.weight(.semibold)).tracking(1.5)
            }.font(.caption).foregroundStyle(.secondary)
            Group {
              if let image = client.artwork {
                Image(uiImage: image).resizable().scaledToFill()
              } else {
                ZStack {
                  Color.secondary.opacity(0.1)
                  Image(systemName: "music.note").font(.system(size: 64)).foregroundStyle(
                    .secondary)
                }
              }
            }.frame(width: min(geo.size.width - 48, 340), height: min(geo.size.width - 48, 340))
              .clipShape(RoundedRectangle(cornerRadius: 18)).shadow(
                color: .black.opacity(0.12), radius: 22, y: 10
              ).frame(maxWidth: .infinity).padding(.vertical, 8)
            VStack(alignment: .leading, spacing: 5) {
              Text(client.playback?.track?.title ?? "재생 중인 곡 없음").font(.title2.bold()).lineLimit(2)
              Text(client.playback?.track?.artist ?? "Mac에서 음악을 선택하세요").foregroundStyle(.secondary)
                .lineLimit(1)
            }
            TimelineView(.periodic(from: .now, by: 0.5)) { context in
              VStack(spacing: 5) {
                Slider(
                  value: Binding(
                    get: { editing ? seek : client.position(now: context.date) }, set: { seek = $0 }
                  ), in: 0...max(1, client.playback?.track?.duration ?? 1)
                ) { on in
                  editing = on
                  if !on { Task { await client.send("seek", seek) } }
                }.disabled(client.playback?.track == nil).accessibilityLabel("재생 위치")
                HStack {
                  Text(clock(editing ? seek : client.position(now: context.date)))
                  Spacer()
                  Text(
                    "−"
                      + clock(
                        (client.playback?.track?.duration ?? 0)
                          - (editing ? seek : client.position(now: context.date))))
                }.font(.caption.monospacedDigit()).foregroundStyle(.secondary)
              }
            }
            HStack(spacing: 50) {
              TransportButton(symbol: "backward.end.fill", label: "이전 곡", action: "previoustrack")
              TransportButton(
                symbol: client.playback?.track?.playing == true ? "pause.fill" : "play.fill",
                label: "재생 또는 일시정지", action: "toggle", size: 42)
              TransportButton(symbol: "forward.end.fill", label: "다음 곡", action: "nexttrack")
            }.frame(maxWidth: .infinity).padding(.vertical, 8).disabled(
              client.playback?.track == nil)
            HStack {
              Image(systemName: "speaker.fill")
              Slider(value: $volume, in: 0...100) { on in
                volumeEditing = on
                if !on { Task { await client.send("volume", volume) } }
              }.accessibilityLabel("Mac Music 음량")
              Image(systemName: "speaker.wave.3.fill")
            }.font(.caption).foregroundStyle(.secondary)
            HStack {
              Button {
                lyrics = true
              } label: {
                Label("가사", systemImage: "quote.bubble")
              }
              Spacer()
              Text(client.playback?.macName ?? "Mac").font(.caption).foregroundStyle(.secondary)
            }.padding(.bottom, 16)
          }.padding(24)
        }
      }.navigationBarHidden(true).sheet(isPresented: $lyrics) { LyricsView() }.onChange(
        of: client.playback?.volume
      ) { _, value in if !volumeEditing { volume = value ?? 50 } }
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
struct LyricsView: View {
  @EnvironmentObject var client: RemoteClient
  @Environment(\.dismiss) var dismiss
  @State private var translation = true
  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        ScrollView {
          LazyVStack(alignment: .leading, spacing: 28) {
            if client.lyrics.isEmpty {
              ContentUnavailableView(
                "가사 없음", systemImage: "quote.bubble", description: Text("Mac에서 가사를 가져오면 여기에 표시됩니다.")
              )
            } else {
              ForEach(Array(client.lyrics.enumerated()), id: \.offset) { i, row in
                VStack(alignment: .leading, spacing: 8) {
                  Text(row.text).font(.system(size: 30, weight: .bold)).foregroundStyle(
                    client.playback?.timed != true || i == client.playback?.index
                      ? .primary : .secondary)
                  if translation, let tr = row.tr, !tr.isEmpty {
                    Text(tr).font(.body).foregroundStyle(.secondary)
                  }
                }.frame(maxWidth: .infinity, alignment: .leading).id(i).onTapGesture {
                  if let t = row.t, client.playback?.timed == true {
                    Task { await client.send("seek", t) }
                  }
                }
              }
            }
          }.padding(28)
        }.onChange(of: client.playback?.index) { _, i in
          if let i, i >= 0 { withAnimation(.smooth) { proxy.scrollTo(i, anchor: .center) } }
        }.onAppear {
          if let i = client.playback?.index, i >= 0 { proxy.scrollTo(i, anchor: .center) }
        }
      }.navigationTitle("가사").navigationBarTitleDisplayMode(.inline).toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("닫기") { dismiss() } }
        ToolbarItem(placement: .topBarTrailing) {
          Toggle("번역", isOn: $translation).toggleStyle(.button)
        }
      }
    }
  }
}
struct LibraryView: View {
  @EnvironmentObject var client: RemoteClient
  @State private var query = ""
  var body: some View {
    NavigationStack {
      List {
        if client.searching { ProgressView().frame(maxWidth: .infinity) }
        if !client.searching && client.results.isEmpty {
          ContentUnavailableView(
            "검색 결과 없음", systemImage: "music.note.list",
            description: Text("Mac의 Music 보관함에서 곡을 찾아보세요."))
        }
        ForEach(client.results) { song in
          HStack(spacing: 14) {
            Image(systemName: "music.note").foregroundStyle(.secondary).frame(width: 32, height: 42)
              .background(.quaternary, in: RoundedRectangle(cornerRadius: 6))
            VStack(alignment: .leading, spacing: 4) {
              Text(song.title).font(.body.weight(.medium))
              Text(song.artist).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Menu {
              Button("지금 재생", systemImage: "play.fill") {
                Task { await client.send("playNow", song.id) }
              }
              Button("다음 곡으로 추가", systemImage: "text.line.first.and.arrowtriangle.forward") {
                Task { await client.send("queueAdd", ["id": song.id, "next": true]) }
              }
              Button("대기열에 추가", systemImage: "text.append") {
                Task { await client.send("queueAdd", ["id": song.id, "next": false]) }
              }
            } label: {
              Image(systemName: "plus.circle").font(.title2).padding(6)
            }.accessibilityLabel(song.title + " 재생 또는 대기열 추가")
          }
        }
      }.listStyle(.plain).navigationTitle("보관함").searchable(text: $query, prompt: "곡명, 가수, 앨범")
        .onChange(of: query) { _, q in client.search(q) }.onAppear { client.search(query) }
    }
  }
}
struct QueueView: View {
  @EnvironmentObject var client: RemoteClient
  var items: [QueueItem] { client.playback?.queue.items ?? [] }
  var body: some View {
    NavigationStack {
      List {
        if let song = client.playback?.track {
          Section("지금 재생 중") {
            VStack(alignment: .leading, spacing: 5) {
              Text(song.title).font(.headline)
              Text(song.artist).font(.caption).foregroundStyle(.secondary)
            }
          }
        }
        Section("다음 재생") {
          if items.isEmpty {
            ContentUnavailableView(
              "대기열이 비어 있어요", systemImage: "text.badge.plus", description: Text("보관함에서 곡을 추가하세요."))
          }
          ForEach(items) { item in
            VStack(alignment: .leading, spacing: 5) {
              Text(item.track.title)
              Text(item.track.artist).font(.caption).foregroundStyle(.secondary)
            }
          }.onDelete { offsets in
            let ids = offsets.map { items[$0].id }
            Task { for id in ids { await client.send("queueRemove", id) } }
          }.onMove { from, to in
            var moved = items
            moved.move(fromOffsets: from, toOffset: to)
            guard let original = from.first else { return }
            let id = items[original].id
            let position = moved.firstIndex(where: { $0.id == id })!
            let before = position + 1 < moved.count ? moved[position + 1].id : ""
            Task { await client.send("queueMove", ["id": id, "before": before]) }
          }
        }
        if let e = client.playback?.queue.error, !e.isEmpty {
          Section { Text(e).foregroundStyle(.secondary) }
        }
      }.navigationTitle("대기열").toolbar {
        ToolbarItem(placement: .topBarTrailing) { EditButton() }
        ToolbarItem(placement: .bottomBar) {
          Button("대기열 다음 곡 재생") { Task { await client.send("queueStart") } }.disabled(items.isEmpty)
        }
        ToolbarItem(placement: .topBarLeading) {
          Button("비우기") { Task { await client.send("queueClear") } }.disabled(items.isEmpty)
        }
      }
    }
  }

}
