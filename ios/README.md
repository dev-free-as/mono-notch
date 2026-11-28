# Mono Remote — iPhone 클라이언트

Mono Notch Mac 앱을 같은 Wi-Fi에서 조종하는 SwiftUI 원격 앱입니다. 독립 음악 플레이어가 아니며 iOS 17 이상이 필요합니다.

`MonoRemote.xcodeproj`를 Xcode에서 열고 본인의 Signing Team을 선택한 후 연결한 iPhone에서 실행하세요. 프로젝트에는 다른 개발자의 Team·인증서·프로비저닝 프로필을 포함하지 않습니다. `project.yml`로 XcodeGen 프로젝트를 재생성할 수 있습니다.

Mac 설정에서 원격 연결을 켠 뒤 QR 코드와 6자리 코드로 연결합니다. 토큰은 iPhone Keychain에 저장됩니다. 상세 기능과 연결 안내는 [루트 README](../README.md)를 참고하세요.

관리자: [dev-free-as](https://github.com/dev-free-as). AGPL-3.0-only.
