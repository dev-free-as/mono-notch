import SwiftUI

struct LinkImportView: View {
  @EnvironmentObject var client: RemoteClient
  @Environment(\.dismiss) var dismiss
  @State private var link = ""
  @State private var preview: ImportPreview?
  @State private var selected = Set<String>()
  @State private var loading = false
  @State private var adding = false
  @State private var format = "m4a"
  @State private var message = ""
  @State private var task: Task<Void, Never>?
  var body: some View {
    NavigationStack {
      List {
        Section("SoundCloud · YouTube") {
          TextField("곡 또는 SoundCloud 플레이리스트 링크", text: $link, axis: .vertical)
            .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
            .lineLimit(2...4)
          Button {
            load()
          } label: {
            HStack {
              Text("링크 불러오기")
              Spacer()
              if loading { ProgressView() } else { Image(systemName: "arrow.down.doc") }
            }
          }.disabled(
            link.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || loading || adding)
        }
        if let preview {
          Section {
            HStack {
              Text(preview.isPlaylist ? preview.title : "가져올 곡").font(.headline)
              Spacer()
              Text("\(selected.count)곡 선택").font(.caption).foregroundStyle(.secondary)
            }
            HStack {
              Button("전체 선택") {
                selected = Set(preview.results.filter { !$0.live && $0.duration <= 3600 }.map(\.id))
              }
              Spacer()
              Button("선택 해제") { selected = [] }
            }
            if preview.truncated {
              Text("최대 500곡까지 불러왔습니다.").font(.caption).foregroundStyle(.secondary)
            }
            ForEach(preview.results) { song in
              Button {
                if selected.contains(song.id) {
                  selected.remove(song.id)
                } else {
                  selected.insert(song.id)
                }
              } label: {
                HStack(spacing: 12) {
                  Image(systemName: selected.contains(song.id) ? "checkmark.circle.fill" : "circle")
                  VStack(alignment: .leading, spacing: 5) {
                    Text(song.title).foregroundStyle(.primary).lineLimit(2)
                    Text(song.artist).font(.caption).foregroundStyle(.secondary)
                  }
                  Spacer()
                  if song.duration > 0 {
                    Text(clock(song.duration)).font(.caption.monospacedDigit()).foregroundStyle(
                      .secondary)
                  }
                }
              }.disabled(song.live || song.duration > 3600)
            }
          }
          Section {
            Picker("오디오 형식", selection: $format) {
              Text("M4A").tag("m4a")
              Text("MP3").tag("mp3")
            }
            Button {
              add()
            } label: {
              HStack {
                Text("선택한 곡 Mac 보관함에 추가")
                Spacer()
                if adding { ProgressView() } else { Image(systemName: "plus.circle.fill") }
              }
            }.disabled(selected.isEmpty || adding)
          }
        }
        if !message.isEmpty {
          Section { Text(message).font(.footnote).foregroundStyle(.secondary) }
        }
      }.navigationTitle("링크에서 가져오기").navigationBarTitleDisplayMode(.inline).toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("닫기") { dismiss() } }
      }.onDisappear { task?.cancel() }
    }
  }
  func load() {
    task?.cancel()
    loading = true
    message = ""
    preview = nil
    task = Task {
      defer { loading = false }
      do {
        let result = try await client.previewImport(link)
        guard !Task.isCancelled else { return }
        preview = result
        selected = Set(result.results.filter { !$0.live && $0.duration <= 3600 }.map(\.id))
        if result.results.isEmpty { message = "가져올 수 있는 곡을 찾지 못했습니다." }
      } catch { if !Task.isCancelled { message = client.message(error) } }
    }
  }
  func add() {
    adding = true
    message = ""
    Task {
      defer { adding = false }
      do {
        let summary = try await client.enqueueImport(
          preview?.results.filter { selected.contains($0.id) }.map(\.id) ?? [], format: format)
        message =
          "\(summary.queued)곡 추가 대기 · \(summary.skipped)곡 중복 제외"
          + (summary.errors.first.map { " · " + $0 } ?? "")
        selected = []
      } catch { message = client.message(error) }
    }
  }
}
