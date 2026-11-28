# 구성

```mermaid
flowchart LR
  Music[macOS Music] <--> Mac[Mono Notch / Electron]
  Mac --> Notch[Native notch window]
  Mac --> Lyrics[AMLL lyric renderer]
  iPhone[Mono Remote / SwiftUI] <-->|HTTPS + paired token| Mac
  Mac --> Providers[KuGou / LRCLIB / iTunes]
```

Mac이 Music 재생 상태, 가사, 표지와 원격 대기열을 관리합니다. iPhone은 인증한 Mac에만 명령을 보내며 음원을 다운로드하거나 별도의 음악 스트리밍 서버로 동작하지 않습니다.

가사 파이프라인은 원본 타이밍을 유지합니다. JSON·LRC·TXT를 가져오거나 제공처에서 조회한 뒤, 단어 가사는 AMLL에 원래 단어 시간을 넘기고 줄 가사는 줄 단위로 표시합니다. 시간 정보가 없는 본문에 싱크를 생성하지 않습니다.

원격 서버는 기본적으로 꺼져 있습니다. 켤 때 사용자 앱 데이터에 TLS 인증서를 만들며, QR 지문 고정과 일회용 연결 코드를 거쳐 인증 토큰을 발급합니다. 개인 인증서·토큰은 저장소 밖에 유지합니다.
