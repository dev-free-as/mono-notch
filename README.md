# Mono Notch

**macOS 전용 Apple Music 노치·가사 앱.**

Mac에서 재생 중인 음악을 노치와 전체화면 가사 플레이어로 보여 줍니다. 함께 포함된 **Mono Remote**는 iPhone에서 Mac의 음악과 대기열을 조종하는 원격 제어 앱입니다.

## 지원 플랫폼

| 구성 | 플랫폼 | 역할 |
| --- | --- | --- |
| Mono Notch | **macOS 전용** | Apple Music 재생 제어, 표지·가사, 노치, 보관함 가져오기, 원격 서버 |
| Mono Remote | iOS 17 이상 | 같은 Wi-Fi의 Mac 원격 제어 클라이언트 |

Windows·Linux용 데스크톱 앱은 제공하지 않습니다. iPhone 앱은 독립 음악 플레이어가 아니며, Mac에서 Mono Notch와 Music 앱을 실행해야 합니다. 현재 Mac 빌드 기본 대상은 Apple Silicon입니다.

## 기능

- **노치 플레이어**: 표지, 현재 가사, 번역, 재생 표시와 마우스 호버 컨트롤. 전체화면 앱에서는 자동으로 숨깁니다.
- **Apple Music 스타일 가사 화면**: 왼쪽 표지·곡 정보·재생 컨트롤, 오른쪽 가사. AMLL의 단어 강조, 줄 이동·확대·흐림과 앨범 표지 기반 배경을 사용합니다.
- **가사 검색**: KuGou → LRCLIB(싱크) 순서의 수동 검색. KuGou 단어 가사와 LRCLIB 줄 가사를 자동으로 조회합니다.
- **검색 표기 보강**: 한글·영문 가수 별칭을 재검색하고 중복 결과를 합칩니다. 같은 Apple 카탈로그 곡으로 확인되는 영문 메타데이터도 추가 검색에 사용합니다.
- **파일 가져오기**: LRC·TXT·JSON 가사를 곡별로 저장합니다. 제공된 원본 시간을 사용하며 단어 시간을 임의로 만들지 않습니다.
- **한국어 번역**: 제공처의 기존 번역을 표시하고, 번역 LRC·TXT 파일도 가져올 수 있습니다.
- **표지 자동 연결**: macOS 재생 센터, Music, 저장된 표지와 iTunes 조회를 사용합니다. Apple Developer Key 없이 동작합니다.
- **보관함 추가**: yt-dlp 검색, 메타데이터·표지 편집, FFmpeg 음량 보정 후 Mac의 Music 보관함으로 가져옵니다. `Mono Notch` 앨범·플레이리스트로 모읍니다.
- **iPhone 보관함**: Mac Music의 앨범·플레이리스트·노래를 표지와 함께 탐색하고, 앨범·플레이리스트를 재생하거나 대기열에 추가합니다.
- **iPhone AMLL 가사**: 기기에 포함된 실제 AMLL Core 엔진으로 원본 단어 타이밍과 번역을 표시합니다.
- **iPhone 원격 제어**: 재생·일시정지·이전·다음, 재생 위치, Music 음량, 보관함 검색, 지금 재생, 다음 곡 추가, 대기열 정렬·삭제·비우기를 지원합니다.
- **자동 테마**: 시스템 라이트·다크 모드를 따르며 수동 선택도 가능합니다.

## 시작하기 — Mac

필요한 도구: **macOS, Node.js 22 이상, npm**. Music 앱에 재생할 음악이 있어야 합니다.

```sh
git clone https://github.com/dev-free-as/mono-notch.git
cd mono-notch/macos
npm ci
npm run build:lyrics
npm run build:qr
npm start
```

처음 제어할 때 macOS가 Music 자동화 권한을 요청할 수 있습니다. Music에서 곡을 재생하면 현재 곡에 연결됩니다.

Mac 앱 패키지 생성:

```sh
cd macos
npm run build:mac
```

출력은 `macos/dist/`에 생성됩니다. 기본 빌드는 배포용 Apple Developer 서명·공증을 포함하지 않습니다. 배포 서명이 필요하면 본인의 인증서로 electron-builder를 설정하세요. 다른 사람의 서명 인증서나 Apple 개발팀 설정은 포함하지 않습니다.

보관함 가져오기를 사용하려면 Homebrew로 도구를 준비하세요.

```sh
brew install yt-dlp ffmpeg deno
```

기존 앱 사용자 데이터와 개인 라이브러리는 저장소에 포함하지 않습니다. 실행 중 생성하는 설정·가사·표지·대기열은 `~/Library/Application Support/Mono Notch Public/`에 저장됩니다. 내부 사용판의 설정·캐시와 분리합니다.

## iPhone 앱 설치와 연결

1. `ios/MonoRemote.xcodeproj`를 Xcode에서 엽니다. AMLL·스타일 번들은 소스에 포함되어 있습니다.
2. **Signing & Capabilities**에서 본인의 Team을 선택합니다. 필요한 경우 Bundle Identifier도 본인 것으로 변경합니다.
3. iPhone을 Mac에 연결하고 실행 대상으로 선택해 빌드·설치합니다.
4. Mac의 Mono Notch → **설정 → 아이폰 원격 연결**을 켭니다.
5. 같은 Wi-Fi에서 iPhone 앱의 **QR 코드 스캔**으로 Mac 화면을 읽고 **6자리 코드**를 입력합니다.

연결 코드는 10분간 유효하고 한 번 사용하면 만료됩니다. 이후 연결 토큰은 iPhone Keychain에 저장합니다. Mac에서 **연결 기기 초기화**를 누르면 기존 연결을 해제할 수 있습니다. QR은 HTTPS 서버의 인증서 지문도 전달하며 앱이 해당 지문을 확인합니다.

대기열은 **Mono Notch에서 관리하는 대기열**입니다. Music 앱의 기존 ‘다음 재생’ 목록과 동기화하지 않습니다. iPhone 앱을 닫아도 Mac이 실행 중이면 대기열 재생을 이어 가며, Mac이 잠들거나 앱을 종료하면 자동 다음 재생을 사용할 수 없습니다.

XcodeGen을 사용할 경우:

```sh
cd ios
xcodegen generate
```

개인 개발팀 값은 프로젝트에 미리 지정하지 않았습니다. iPhone 가사 번들을 다시 생성하려면 먼저 `macos/`에서 `npm ci`를 실행한 뒤 저장소 루트에서 `node ios/scripts/build-lyrics.cjs`를 실행합니다.

## JSON 가사 형식

가사 가져오기 → 파일 선택에서 JSON을 선택합니다. 시간 단위는 **초**입니다.

```json
[
  {
    "time": 15.61,
    "text": "Hello world",
    "words": [
      { "text": "Hello ", "start": 15.61, "end": 16.0 },
      { "text": "world", "start": 16.0, "end": 16.8 }
    ],
    "translation": "안녕 세상"
  }
]
```

`words`는 생략할 수 있고, 번역은 `tr`, `translation`, `translatedLyric` 중 하나로 넣을 수 있습니다. 시간이 0인 공백·문장부호는 인접한 단어 본문에 보존합니다. 단어 본문과 줄 본문, 시간 순서, 곡 길이가 맞지 않으면 기존 가사를 유지하고 오류를 표시합니다.

- 원본 단어 시간이 있는 가사: 단어별 강조
- 줄 시간만 있는 가사: 줄 싱크
- 시간 정보가 없는 가사: 일반 본문
- 가져온 가사: 곡별로 저장하고 자동 검색보다 우선 사용

예제는 [`examples/lyrics.json`](examples/lyrics.json)에 있습니다.

## 저장소 구조

```text
macos/                 Electron Mac 앱
  app/                 재생·노치·가사·원격 서버
  scripts/             AMLL·QR 번들 생성
  tests/               단위 검사 소스
  third-party/         포함된 AMLL 소스
  LICENSE

ios/                   SwiftUI iPhone 원격 앱
  Sources/
  MonoRemote.xcodeproj/
  project.yml

docs/                  설정·구조 안내
examples/              직접 만든 가사 예제
LICENSE
THIRD_PARTY_NOTICES.md
```

개발용 검사 명령은 `macos/`에서 `npm test`입니다. 공개 준비 과정에서 개인 설정과 데이터는 분리했으며, 마지막 기능 변경에 대한 추가 실행 검증은 수행하지 않았습니다.

## 알려진 범위

- 가사·번역·표지는 제공처에 해당 데이터가 있을 때 표시됩니다.
- LRCLIB 수동 검색은 싱크 가사가 있는 결과만 표시합니다. 곡 길이나 녹음 버전이 다르면 싱크 선택을 제한합니다.
- macOS 재생 센터 표지는 비공개 MediaRemote 인터페이스를 사용하므로 macOS 업데이트에 따라 달라질 수 있습니다. 사용할 수 없으면 다른 표지 경로로 대체합니다.
- App Store·TestFlight 배포 및 공증된 Mac 배포 파일은 이 저장소에 포함하지 않습니다.

## 라이선스와 출처

프로젝트는 **AGPL-3.0-only**로 제공합니다. 전체 조건은 [LICENSE](LICENSE)를 참고하세요.

[Apple Music-like Lyrics](https://github.com/amll-dev/applemusic-like-lyrics)의 실제 Core 엔진을 사용하며. MediaRemote 연결에는 YohakuCompanion의 MIT 코드 접근법을 참고했습니다. 외부 저작권·라이선스 고지는 유지하며 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 정리했습니다.

## 디자인 0.16.0 / iPhone 1.1.0

재생·보관함·가져오기·설정에서 공통 모노톤 표면, 여백, 라이트·다크 팔레트를 사용합니다. Mac 보관함은 앱에 가져온 작업 내역과 분리하여 실제 Music의 앨범·플레이리스트·노래를 보여 줍니다. 표지는 Music 보관함에서 읽고 없으면 일치하는 iTunes 표지로 보완합니다. 보관함 메타데이터와 인증된 표지 조회는 기존 HTTPS 원격 연결에서 제공하며 공개 인증 없이 노출하지 않습니다.

### 0.16.1 / iPhone 1.1.1

아이폰 재생 화면의 배경 이미지가 레이아웃 크기에 관여하지 않도록 분리하고, 화면 높이에 맞춰 표지 크기를 조정했습니다. 보관함 표지는 512px 썸네일·디스크 캐시·제한된 병렬 준비를 사용합니다. 아이폰은 `async=1` 표지 요청의 202 준비 응답을 받아 재시도하며, 일시적인 대기열·네트워크 오류 뒤에도 다시 조회합니다.

## SoundCloud 가져오기 — 0.17.0 / iPhone 1.2.0

Mac의 곡 가져오기 검색창에 SoundCloud 단일 곡·플레이리스트·공유 링크를 넣습니다. 곡 목록과 표지를 확인하고 개별 편집 또는 전체/선택 추가를 사용합니다. 최대 500곡을 불러오며, 공유 링크는 원래 주소를 확인한 뒤 메타데이터를 최대 50곡씩 묶어서 조회합니다. 연결 지연은 45초에 종료하며, 최근 목록은 5분간 메모리에 보관합니다. 일괄 추가는 원래 목록 순서를 유지하고 이미 추가했거나 대기 중인 원본은 제외합니다.

iPhone에서는 보관함 우측 `+` → 링크 불러오기 → 곡 선택 → Mac 보관함에 추가를 사용합니다. 실제 다운로드·변환·음량 보정·Music 추가는 연결한 Mac에서 수행합니다. 기존 Mono Notch 앨범·플레이리스트를 계속 사용합니다. YouTube와 SoundCloud의 원본 식별자를 분리하여 재시도·중복 방지·원본 링크와 표지·음량 보정 이력을 유지합니다.

가져오기는 yt-dlp가 접근·다운로드할 수 있는 원본에 한합니다. 접근할 수 없는 곡은 실패 상태와 재시도 버튼으로 남으며 로그인이나 보호된 스트림 우회를 자동으로 수행하지 않습니다.

### 0.17.1

SoundCloud 플레이리스트 미리보기에서 곡별 순차 조회를 목록·일괄 메타데이터 조회로 변경했습니다. 검색 중 경과 시간을 표시합니다.

### 0.18.0 — Lunori 연동

Lunori(macOS, `dev.lunori.player`)에서 곡을 재생하면 macOS 재생 센터를 통해 현재 곡·가수·표지·재생 위치를 자동으로 가져옵니다. 노치와 가사 화면은 기존 KuGou/LRCLIB 자동 검색을 사용하며 Lunori 소스나 계정 정보를 수정하지 않습니다. 재생/일시정지·이전/다음·가사 줄 선택 시 위치 이동은 현재 재생 센터의 앱이 Lunori일 때만 전달합니다. Music 전용 보관함·가져오기·대기열은 기존 Music 기능으로 유지됩니다. Lunori 음량은 Lunori에서 조절합니다.

macOS MediaRemote 비공개 인터페이스에 의존하므로 OS 업데이트에 따라 지원 여부가 달라질 수 있습니다. Lunori에서 곡을 재생해 재생 센터에 등록된 상태여야 감지됩니다. Lunori가 재생 중이면 우선 표시하고, 그렇지 않으면 재생 중인 Music을 사용합니다.

### 0.19.0 — 로컬 음원·JSON 가사

플레이어의 **음원·JSON 열기**에서 MP3·M4A·WAV 음원 1개와 JSON 가사 1개를 함께 선택해 앱 안에서 재생할 수 있습니다. 음원만 먼저 열고 **JSON 가사** 버튼으로 나중에 연결해도 됩니다. 재생/일시정지, 진행 막대와 가사 줄 선택을 통한 탐색, 노치 가사 표시를 지원합니다. 파일별로 연결한 가사는 저장되며, **외부 재생으로** 버튼은 로컬 재생을 멈추고 Lunori/Music 자동 감지로 돌아갑니다. 원본 음원은 복사·업로드하거나 Music 보관함에 자동 추가하지 않습니다. 재시작 후에는 음원을 다시 선택하세요.

JSON은 기존 `rows` 형식의 초 단위 줄·단어 타이밍과 번역을 지원합니다. 예제는 `examples`에 있습니다. 음원은 2GB, 가사는 1MB 이하로 제한합니다.
