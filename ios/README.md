# Mono Remote — iPhone 클라이언트

Mono Notch Mac 앱을 같은 Wi-Fi에서 조종하는 SwiftUI 원격 앱입니다. 독립 음악 플레이어가 아니며 iOS 17 이상이 필요합니다.

`MonoRemote.xcodeproj`를 Xcode에서 열고 본인의 Signing Team을 선택한 후 연결한 iPhone에서 실행하세요. 프로젝트에는 다른 개발자의 Team·인증서·프로비저닝 프로필을 포함하지 않습니다. `project.yml`로 XcodeGen 프로젝트를 재생성할 수 있습니다.

Mac 설정에서 원격 연결을 켠 뒤 QR 코드와 6자리 코드로 연결합니다. 토큰은 iPhone Keychain에 저장됩니다. 상세 기능과 연결 안내는 [루트 README](../README.md)를 참고하세요.

관리자: [dev-free-as](https://github.com/dev-free-as). AGPL-3.0-only.

1.1.0에서는 앨범·플레이리스트·곡 목록과 표지, 컬렉션 재생, 실제 AMLL 가사, 시스템/라이트/다크 테마를 지원합니다. 번들 재생성: 저장소 루트에서 `node ios/scripts/build-lyrics.cjs` (macos npm 의존성 필요). 로컬 Resources/Lyrics 폴더를 WKWebView로 로드하며 외부 웹 페이지를 가사 화면으로 사용하지 않습니다.
