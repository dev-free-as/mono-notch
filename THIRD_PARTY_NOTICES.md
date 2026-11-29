# Third-party notices

프로젝트 관리자와 최초 공개 커밋 작성자는 **dev-free-as**입니다. 아래 항목은 공동 서명자 명단이 아니라 포함하거나 참고한 외부 소스의 저작권·라이선스 고지입니다.

## Apple Music-like Lyrics Core 0.7.2

- 원본: https://github.com/amll-dev/applemusic-like-lyrics
- 라이선스: AGPL-3.0-only
- 엔진 소스: `macos/third-party/amll-0.7.2/`
- 라이선스 사본: `macos/app/third-party/AMLL-LICENSE.txt`
- 번들 법적 고지: `macos/app/assets/*.LEGAL.txt`, `ios/Resources/Lyrics/engine.js.LEGAL.txt`
- iPhone 가사 화면에도 동일한 Core 엔진과 라이선스 사본을 포함합니다.

결합된 Mono Notch 소스는 같은 AGPL-3.0-only로 제공합니다. 원본 코드의 저작자·주석은 보존합니다.

## YohakuCompanion

- 원본: https://github.com/Innei/YohakuCompanion
- 저작권: Copyright (c) 2025 Innei
- 라이선스: MIT
- 사본: `macos/app/third-party/YohakuCompanion-LICENSE.txt`

MediaRemote JXA 콜백 연결 방식을 참고했습니다.

## QRCode 1.5.4

- 원본: https://github.com/soldair/node-qrcode
- 라이선스: MIT
- 사본: `macos/app/third-party/QRCode-LICENSE.txt`

Mac 연결 화면의 QR 생성에 사용합니다.

## 기타 의존성

Electron, electron-builder, esbuild 및 전이 의존성의 라이선스는 각 패키지의 고지를 따릅니다. 잠금 파일은 `macos/package-lock.json`에 포함합니다. 상용 음원·앨범 표지·외부 서비스의 가사 데이터 자체를 프로젝트 라이선스로 재배포하지 않습니다.
