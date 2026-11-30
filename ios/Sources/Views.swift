import SwiftUI

struct RootView: View {
  @EnvironmentObject var client: RemoteClient
  @State private var tab = 0
  @State private var connectionSheet = false
  @State private var link = ""
  @AppStorage("appearance") private var appearance = "system"
  var body: some View {
    Group {
      if client.connection == nil {
        ConnectionView(link: $link)
      } else {
        TabView(selection: $tab) {
          PlayerView(onQueue: { tab = 2 }).tabItem { Label("재생", systemImage: "play.circle.fill") }
            .tag(0)
          LibraryView().tabItem { Label("보관함", systemImage: "square.stack.fill") }.tag(1)
          QueueView().tabItem { Label("대기열", systemImage: "list.bullet") }.tag(2)
          NavigationStack {
            Form {
              Section("화면") {
                Picker("테마", selection: $appearance) {
                  Text("시스템 설정").tag("system")
                  Text("라이트").tag("light")
                  Text("다크").tag("dark")
                }
              }
              Section("연결한 Mac") {
                LabeledContent(client.connection?.name ?? "Mac", value: client.status)
                Button("다시 연결") { client.start() }
                Button("다른 Mac 연결") { connectionSheet = true }
                Button("연결 해제", role: .destructive) { client.disconnect() }
              }
              Section {
                Label("같은 Wi-Fi에서 Mac의 음악을 조종합니다.", systemImage: "wifi").font(.footnote)
                  .foregroundStyle(.secondary)
              }
            }.navigationTitle("설정")
          }.tabItem { Label("설정", systemImage: "gearshape.fill") }.tag(3)
        }
      }
    }.tint(.primary).preferredColorScheme(
      appearance == "system" ? nil : appearance == "dark" ? .dark : .light
    )
    .sheet(isPresented: $connectionSheet) { ConnectionView(link: $link) }
    .alert(
      "확인",
      isPresented: Binding(get: { client.error != nil }, set: { if !$0 { client.error = nil } })
    ) {
      Button("확인") { client.error = nil }
    } message: {
      Text(client.error ?? "")
    }
    .onReceive(NotificationCenter.default.publisher(for: .pairLink)) { n in
      if let value = n.object as? String {
        link = value
        connectionSheet = client.connection != nil
      }
    }
    .onChange(of: client.connection?.token) { _, _ in connectionSheet = false }
  }
}
struct ArtworkBackdrop: View {
  let image: UIImage?
  var body: some View {
    GeometryReader { proxy in
      if let image {
        Image(uiImage: image).resizable().scaledToFill().frame(
          width: proxy.size.width, height: proxy.size.height
        ).blur(radius: 70).opacity(0.09).clipped()
      }
    }.allowsHitTesting(false).accessibilityHidden(true)
  }
}
struct AlbumArtwork: View {
  @EnvironmentObject var client: RemoteClient
  var id: String
  var radius: CGFloat = 14
  var body: some View {
    RoundedRectangle(cornerRadius: radius).fill(Color.secondary.opacity(0.09)).aspectRatio(
      1, contentMode: .fit
    ).overlay {
      if let image = client.coverImages[id] {
        Image(uiImage: image).resizable().scaledToFill()
      } else {
        Image(systemName: "music.note").font(.system(size: 24, weight: .medium)).foregroundStyle(
          .tertiary)
      }
    }.clipShape(RoundedRectangle(cornerRadius: radius)).task(id: id) { await client.loadCover(id) }
  }
}
struct PlayerView: View {
  @EnvironmentObject var client: RemoteClient
  var onQueue: () -> Void
  @State private var lyrics = false
  @State private var seek = 0.0
  @State private var editing = false
  @State private var volume = 50.0
  @State private var volumeEditing = false
  var body: some View {
    NavigationStack {
      GeometryReader { geo in
        ZStack {
          Color(uiColor: .systemBackground)
          ScrollView {
            VStack(alignment: .leading, spacing: 18) {
              HStack(spacing: 7) {
                Image(systemName: "laptopcomputer")
                Text(client.playback?.macName ?? "Mac").lineLimit(1)
                Spacer()
                Circle().fill(client.status == "연결됨" ? Color.primary : Color.secondary).frame(
                  width: 5, height: 5)
                Text(client.status)
              }.font(.caption).foregroundStyle(.secondary)
              Group {
                if let image = client.artwork {
                  Image(uiImage: image).resizable().scaledToFill()
                } else {
                  ZStack {
                    Color.secondary.opacity(0.08)
                    Image(systemName: "music.note").font(.system(size: 60)).foregroundStyle(
                      .tertiary)
                  }
                }
              }.frame(
                width: min(geo.size.width - 56, min(320, max(180, geo.size.height * 0.34))),
                height: min(geo.size.width - 56, min(320, max(180, geo.size.height * 0.34)))
              )
              .clipShape(RoundedRectangle(cornerRadius: 20)).shadow(
                color: .black.opacity(0.16), radius: 24, y: 12
              ).frame(maxWidth: .infinity).padding(.vertical, 12)
              VStack(alignment: .leading, spacing: 7) {
                Text(client.playback?.track?.title ?? "재생 중인 곡 없음").font(
                  .system(size: 25, weight: .bold)
                ).tracking(-0.6).lineLimit(2)
                Text(client.playback?.track?.artist ?? "보관함에서 음악을 선택하세요").font(.body)
                  .foregroundStyle(.secondary).lineLimit(1)
              }
              TimelineView(.periodic(from: .now, by: 0.5)) { context in
                VStack(spacing: 4) {
                  Slider(
                    value: Binding(
                      get: { editing ? seek : client.position(now: context.date) },
                      set: { seek = $0 }), in: 0...max(1, client.playback?.track?.duration ?? 1)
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
                  }.font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                }
              }
              HStack(spacing: 52) {
                TransportButton(symbol: "backward.end.fill", label: "이전 곡", action: "previoustrack")
                TransportButton(
                  symbol: client.playback?.track?.playing == true ? "pause.fill" : "play.fill",
                  label: "재생 또는 일시정지", action: "toggle", size: 42)
                TransportButton(symbol: "forward.end.fill", label: "다음 곡", action: "nexttrack")
              }.frame(maxWidth: .infinity).padding(.vertical, 2).disabled(
                client.playback?.track == nil)
              HStack(spacing: 14) {
                Image(systemName: "speaker.fill")
                Slider(value: $volume, in: 0...100) { on in
                  volumeEditing = on
                  if !on { Task { await client.send("volume", volume) } }
                }.accessibilityLabel("Mac Music 음량")
                Image(systemName: "speaker.wave.3.fill")
              }.font(.caption2).foregroundStyle(.secondary)
              HStack {
                Button {
                  lyrics = true
                } label: {
                  Label("가사", systemImage: "quote.bubble.fill").padding(.horizontal, 16).padding(
                    .vertical, 11
                  ).background(.quaternary, in: Capsule())
                }
                Spacer()
                Button(action: onQueue) {
                  Image(systemName: "list.bullet").font(.title3).frame(width: 44, height: 44)
                }.accessibilityLabel("대기열")
              }.font(.subheadline.weight(.semibold))
            }.padding(28).frame(width: geo.size.width)
          }.frame(width: geo.size.width)
        }.background { ArtworkBackdrop(image: client.artwork) }.frame(
          width: geo.size.width, height: geo.size.height
        ).clipped()
      }.navigationBarHidden(true).sheet(isPresented: $lyrics) { LyricsView() }.onAppear {
        volume = client.playback?.volume ?? 50
      }.onChange(of: client.playback?.volume) { _, value in
        if !volumeEditing { volume = value ?? 50 }
      }
    }
  }
}
struct LyricsView: View {
  @EnvironmentObject var client: RemoteClient
  @Environment(\.dismiss) var dismiss
  @State private var translation = true
  var body: some View {
    NavigationStack {
      ZStack {
        Color(uiColor: .systemBackground)
        if client.lyrics.isEmpty {
          ContentUnavailableView(
            "가사 없음", systemImage: "quote.bubble", description: Text("Mac에서 가사를 가져오면 여기에 표시됩니다."))
        } else {
          LyricsWebView(translation: translation)
        }
      }.background { ArtworkBackdrop(image: client.artwork) }.clipped().navigationTitle(
        client.playback?.track?.title ?? "가사"
      )
      .navigationBarTitleDisplayMode(.inline).toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button {
            dismiss()
          } label: {
            Image(systemName: "chevron.down")
          }.accessibilityLabel("가사 닫기")
        }
        ToolbarItem(placement: .topBarTrailing) {
          Toggle("번역", isOn: $translation).toggleStyle(.button).font(.caption.weight(.semibold))
        }
      }
    }
  }
}
struct LibraryView: View {
  @EnvironmentObject var client: RemoteClient
  @State private var importing = false
  @State private var selected = 0
  @State private var query = ""
  @State private var allSongs: [Song] = []
  private let columns = [GridItem(.adaptive(minimum: 145), spacing: 18)]
  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 24) {
          if let catalog = client.catalog {
            Text("\(catalog.trackCount)곡 · \(catalog.albums.count)개 앨범").font(.subheadline)
              .foregroundStyle(.secondary)
          }
          Picker("보기", selection: $selected) {
            Text("앨범").tag(0)
            Text("플레이리스트").tag(1)
            Text("노래").tag(2)
          }.pickerStyle(.segmented)
          if client.libraryLoading {
            ProgressView().frame(maxWidth: .infinity).padding(.vertical, 60)
          } else if selected == 0 {
            LazyVGrid(columns: columns, alignment: .leading, spacing: 26) {
              ForEach(
                (client.catalog?.albums ?? []).filter {
                  query.isEmpty
                    || ($0.title + " " + $0.artist).localizedCaseInsensitiveContains(query)
                }
              ) { album in
                NavigationLink {
                  CollectionView(
                    kind: "album", id: album.id, title: album.title, subtitle: album.artist,
                    artworkId: album.artworkId)
                } label: {
                  VStack(alignment: .leading, spacing: 10) {
                    AlbumArtwork(id: album.artworkId)
                    VStack(alignment: .leading, spacing: 4) {
                      Text(album.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                      Text(album.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                  }
                }.buttonStyle(.plain)
              }
            }
          } else if selected == 1 {
            LazyVGrid(columns: columns, alignment: .leading, spacing: 26) {
              ForEach(
                (client.catalog?.playlists ?? []).filter {
                  query.isEmpty || $0.title.localizedCaseInsensitiveContains(query)
                }
              ) { list in
                NavigationLink {
                  CollectionView(
                    kind: "playlist", id: list.id, title: list.title, subtitle: "\(list.count)곡",
                    artworkId: list.artworkId)
                } label: {
                  VStack(alignment: .leading, spacing: 10) {
                    AlbumArtwork(id: list.artworkId)
                    VStack(alignment: .leading, spacing: 4) {
                      Text(list.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                      Text("\(list.count)곡").font(.caption).foregroundStyle(.secondary)
                    }
                  }
                }.buttonStyle(.plain)
              }
            }
          } else {
            LazyVStack(spacing: 0) {
              ForEach(
                allSongs.filter {
                  query.isEmpty
                    || ($0.title + " " + $0.artist + " " + $0.album)
                      .localizedCaseInsensitiveContains(query)
                }
              ) { song in
                SongRow(song: song)
                Divider().padding(.leading, 66)
              }
            }
          }
          if !client.libraryLoading, client.catalog?.trackCount == 0 {
            ContentUnavailableView(
              "보관함이 비어 있어요", systemImage: "square.stack", description: Text("Mac Music에 음악을 추가하세요.")
            )
          }
        }.padding(22)
      }.navigationTitle("보관함").toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            importing = true
          } label: {
            Image(systemName: "plus")
          }.accessibilityLabel("링크에서 곡 가져오기")
        }
      }.sheet(isPresented: $importing) { LinkImportView() }.searchable(
        text: $query, prompt: "곡명, 가수, 앨범"
      ).refreshable {
        await client.loadLibrary(force: true)
        if selected == 2 { allSongs = await client.collection(kind: "all") }
      }.task { await client.loadLibrary() }.task(id: selected) {
        if selected == 2 && allSongs.isEmpty { allSongs = await client.collection(kind: "all") }
      }
    }
  }
}
struct CollectionView: View {
  @EnvironmentObject var client: RemoteClient
  let kind: String
  let id: String
  let title: String
  let subtitle: String
  let artworkId: String
  @State private var tracks: [Song] = []
  @State private var loading = true
  var body: some View {
    ScrollView {
      VStack(spacing: 22) {
        AlbumArtwork(id: artworkId, radius: 20).frame(width: 220, height: 220).shadow(
          color: .black.opacity(0.1), radius: 18, y: 10
        ).padding(.top, 20)
        VStack(spacing: 6) {
          Text(title).font(.title2.bold()).multilineTextAlignment(.center)
          Text(subtitle).foregroundStyle(.secondary).font(.subheadline)
          Text("\(tracks.count)곡").font(.caption).foregroundStyle(.tertiary)
        }
        HStack(spacing: 12) {
          Button {
            Task { await client.send("playCollection", ["kind": kind, "id": id]) }
          } label: {
            Label("재생", systemImage: "play.fill").frame(maxWidth: .infinity).padding(13).background(
              .quaternary, in: RoundedRectangle(cornerRadius: 12))
          }
          Button {
            Task { await client.send("queueCollection", ["kind": kind, "id": id]) }
          } label: {
            Image(systemName: "text.badge.plus").frame(width: 48, height: 44).background(
              .quaternary, in: RoundedRectangle(cornerRadius: 12))
          }.accessibilityLabel("전체 곡 대기열 추가")
        }.font(.subheadline.weight(.semibold)).disabled(tracks.isEmpty)
        if loading {
          ProgressView().padding(40)
        } else {
          LazyVStack(spacing: 0) {
            ForEach(Array(tracks.enumerated()), id: \.offset) { _, song in
              SongRow(song: song)
              Divider().padding(.leading, 66)
            }
          }
        }
      }.padding(24)
    }.navigationBarTitleDisplayMode(.inline).task {
      tracks = await client.collection(kind: kind, id: id)
      loading = false
    }
  }
}
struct SongRow: View {
  @EnvironmentObject var client: RemoteClient
  let song: Song
  var body: some View {
    HStack(spacing: 14) {
      AlbumArtwork(id: client.coverID(for: song), radius: 8).frame(width: 48, height: 48)
      Button {
        Task { await client.send("playNow", song.id) }
      } label: {
        VStack(alignment: .leading, spacing: 5) {
          Text(song.title).font(.subheadline.weight(.medium)).foregroundStyle(.primary).lineLimit(1)
          Text(song.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
        }.frame(maxWidth: .infinity, alignment: .leading)
      }.buttonStyle(.plain)
      Menu {
        Button("지금 재생", systemImage: "play.fill") { Task { await client.send("playNow", song.id) } }
        Button("다음 곡으로 추가", systemImage: "text.line.first.and.arrowtriangle.forward") {
          Task { await client.send("queueAdd", ["id": song.id, "next": true]) }
        }
        Button("대기열에 추가", systemImage: "text.append") {
          Task { await client.send("queueAdd", ["id": song.id, "next": false]) }
        }
      } label: {
        Image(systemName: "ellipsis").font(.body.weight(.semibold)).frame(width: 34, height: 44)
      }.accessibilityLabel(song.title + " 재생 옵션")
    }.padding(.vertical, 10)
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
            HStack(spacing: 14) {
              Group {
                if let image = client.artwork {
                  Image(uiImage: image).resizable().scaledToFill()
                } else {
                  Color.secondary.opacity(0.08)
                }
              }.frame(width: 52, height: 52).clipShape(RoundedRectangle(cornerRadius: 9))
              VStack(alignment: .leading, spacing: 5) {
                Text(song.title).font(.subheadline.weight(.semibold))
                Text(song.artist).font(.caption).foregroundStyle(.secondary)
              }
            }.padding(.vertical, 5)
          }
        }
        Section("다음 재생") {
          if items.isEmpty {
            ContentUnavailableView(
              "대기열이 비어 있어요", systemImage: "text.badge.plus", description: Text("보관함에서 음악을 추가하세요."))
          }
          ForEach(items) { item in
            HStack(spacing: 14) {
              AlbumArtwork(id: client.coverID(for: item.track), radius: 7).frame(
                width: 42, height: 42)
              VStack(alignment: .leading, spacing: 5) {
                Text(item.track.title).font(.subheadline)
                Text(item.track.artist).font(.caption).foregroundStyle(.secondary)
              }
            }.padding(.vertical, 4)
          }.onDelete { offsets in
            let ids = offsets.map { items[$0].id }
            Task { for id in ids { await client.send("queueRemove", id) } }
          }.onMove { from, to in
            var moved = items
            moved.move(fromOffsets: from, toOffset: to)
            guard let original = from.first else { return }
            let id = items[original].id
            let index = moved.firstIndex(where: { $0.id == id })!
            let before = index + 1 < moved.count ? moved[index + 1].id : ""
            Task { await client.send("queueMove", ["id": id, "before": before]) }
          }
        }
        if let error = client.playback?.queue.error, !error.isEmpty {
          Section { Text(error).font(.footnote).foregroundStyle(.secondary) }
        }
      }.navigationTitle("대기열").toolbar {
        ToolbarItem(placement: .topBarTrailing) { EditButton() }
        ToolbarItem(placement: .topBarLeading) {
          Button("비우기") { Task { await client.send("queueClear") } }.disabled(items.isEmpty)
        }
        ToolbarItem(placement: .bottomBar) {
          Button("대기열 다음 곡 재생") { Task { await client.send("queueStart") } }.disabled(items.isEmpty)
        }
      }
    }
  }

}
