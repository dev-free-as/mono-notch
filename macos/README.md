# Mono Notch — macOS

macOS 전용 Electron 앱입니다. 기능·설치·가사 형식·iPhone 연결은 [루트 README](../README.md)를 참고하세요.

```sh
npm ci
npm run build:lyrics
npm run build:qr
npm start
```

`npm run build:mac`으로 Apple Silicon용 Mac 앱 폴더를 생성합니다. 기본 설정에 배포 서명·공증은 포함하지 않습니다. 개인 Apple Developer Key는 Music 재생 제어와 표지 조회에 필요하지 않습니다.

관리자: [dev-free-as](https://github.com/dev-free-as). AGPL-3.0-only. 외부 소스 고지는 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)를 참고하세요.
