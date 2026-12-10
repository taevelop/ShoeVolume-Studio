# ShoeVolume Studio

신발의 다측면 참조 이미지와 3D 모델을 같은 XYZ 공간에 배치하고, 형상·치수·단면을 비교하는 웹 작업실입니다. 기존 **Last Studio**에서 이름을 변경했습니다.

- **저장소 소스 버전:** 1.8.1
- **기존 배포 사이트:** [Last Studio(v1.8.0)](https://last-studio-tae.aquaitem.chatgpt.site/)
- **변경 내역:** [CHANGELOG.md](CHANGELOG.md)
- **원본·GitHub 커밋 대응:** [docs/version-history.json](docs/version-history.json)

v1.8.1의 이름 변경은 GitHub 소스에 반영됩니다. **이번 GitHub 이전은 기존 Sites 배포를 변경하지 않으며**, 운영 사이트에는 아직 적용되지 않았습니다.

## 구현 기능

| 구분 | 기능 |
| --- | --- |
| 참조면 | 측면·윗면·정면·후면 이미지의 XYZ 배치, 크기·간격·투명도·표시 조절 |
| 모델 | STL·OBJ·GLB 불러오기, 신발과 라스트의 독립 위치·회전·배율·표시 설정 |
| 샘플 | 로퍼·스니커즈·메리제인·샌들·앵클부츠 5종과 기본 GLB·STL 다운로드 |
| 치수 편집 | 내장 샘플의 길이·발볼 폭·뒤꿈치 폭·앞코 높이·발등 높이 조절, 편집 모델 STL 저장 |
| 형상 검토 | 거리 측정, X·Y·Z 단면 윤곽 비교, 같은 단면의 최소 경계 거리 및 교차·접촉 표시 |
| 참조 이미지 생성 | 4방향 정사영 PNG, 1024·2048 해상도, 흰색·투명 배경, ZIP·치수 메타데이터 저장 |
| 자동 배치 | 캡처 이미지를 실제 mm 크기와 모델 중심 기준으로 참조면에 적용 |
| 저장·공유 | 프로젝트 JSON 저장·열기, 브라우저 자동 저장, 서버에 저장한 프로젝트 링크 공유 |
| 설계 이력 | 브라우저별 최대 20개 설계안, 복원 전 백업, 저장본 겹침 비교, 변경 항목 표시 |
| 작업 화면 | 회전·확대·축소, 정사영·사시, Workspace·Inspector 접기·펼치기 |

좌표는 **X = 신발 길이, Y = 좌우 폭, Z = 높이**, 기본 길이 단위는 **mm**입니다. 제공된 신발 외곽 기준 치수는 **253 × 105.31 × 79.4 mm**이며 실제 신골 치수와 구분합니다.

## 현재 범위와 한계

- 실제 측정된 신골 3D 파일은 제공되지 않았습니다. 포함된 데모 라스트와 내장 신발 샘플은 **배치·치수·형상 검토를 위한 개념 모델**입니다.
- 참조 사진과 등록 치수만으로 실제 내부 공간이나 제조에 필요한 정확한 곡면을 복원하지 않습니다.
- 단면 거리는 선택한 평면에서 계산한 경계 간 거리입니다. 전체 3D 여유 공간, 착화 적합성 또는 제조 가능성을 판정하는 값이 아닙니다.
- **금형 자동 생성, 파팅·구배·수축률 설계, 금형 분할, 가공 경로 생성 등 제조 CAD/CAM 기능은 구현되지 않았습니다.**
- 샘플 치수 편집은 내장 5종에 적용됩니다. 불러온 임의 모델을 동일한 방식으로 변형하는 기능은 없습니다.
- 설계 버전은 현재 브라우저의 IndexedDB에 저장됩니다. 다른 기기에서 이어 보려면 프로젝트 파일이나 공유 링크를 사용합니다.
- 링크 공유에는 Cloudflare R2 저장소가 필요합니다. 로컬 실행의 저장소와 운영 사이트 저장소는 별개이며, GitHub에 코드를 푸시하는 것만으로 운영 사이트가 배포되지는 않습니다.

## 로컬 실행

### 준비

Node.js **22.13.0 이상**, npm, Git이 필요합니다. 일반 로컬 실행은 Windows·macOS·Linux를 지원합니다.

```sh
git clone https://github.com/taevelop/ShoeVolume-Studio.git
cd ShoeVolume-Studio
npm run install:ci
npm run dev
```

터미널에 출력되는 개발 서버 주소로 접속합니다. 일반 로컬 실행의 기본 포트는 `5173`입니다.

### 빌드 및 빌드 결과 확인

```sh
npm run build
npm start
```

`npm start`는 빌드된 Cloudflare Worker를 로컬에서 실행합니다. 운영 사이트에 배포하는 명령은 아닙니다.

### 타입 검사 및 자동 테스트

```sh
node node_modules/typescript/bin/tsc --noEmit
node --test
```

테스트는 `tests/*.test.mjs`에 있으며 Node 내장 테스트 러너를 사용합니다. `node:module.registerHooks` 사용으로 **Node.js 22.x에서는 22.15.0 이상**이 필요합니다. 프로젝트 검증, 모델 변환, PNG·ZIP 생성, 참조면 등록, 단면 계산, 샘플 변형, 버전 저장·비교를 검사합니다.

## 주요 디렉터리

| 경로 | 역할 |
| --- | --- |
| `app/` | 메인 화면, 전역 스타일, 메타데이터, 프로젝트 공유 API |
| `components/` | 3D 뷰포트, 샘플 선택, 캡처·단면·버전 UI |
| `lib/` | Three.js 장면, 모델·참조면 처리, 단면 계산, 검증·저장 로직 |
| `public/references/` | 제공된 참조 이미지와 치수표 |
| `public/samples/` | 내장 신발 샘플 GLB·STL |
| `scripts/` | 샘플 생성, 설치·개발·빌드 및 Sites 연동 |
| `tests/` | Node 내장 러너 기반 자동 테스트 |
| `worker/` | Cloudflare Worker 진입점 |
| `.openai/hosting.json` | 기존 Sites 프로젝트와 R2 바인딩 설정 |
| `docs/` | 실행 환경 상세 안내와 원본·GitHub 이력 대응 |

기술 구성은 **React 19 · TypeScript · Three.js · Vinext · Cloudflare Workers/R2**입니다. Sites 실행 프로필, 로컬 저장소, 인증 및 배포 환경의 상세 내용은 [실행 환경 안내](docs/sites-runtime.md)에 보존했습니다.

## 버전·파일 호환성

제품 버전 `1.8.1`은 프로젝트 데이터 형식 버전과 별개입니다. 기존 파일과 브라우저 저장 데이터를 이어 사용할 수 있도록 `last-studio` 스키마·저장소 이름과 `.laststudio.json` 확장자를 유지합니다.

`1.0.0`~`1.8.0`은 기존 개발 단계에 대응하는 제품 버전입니다. GitHub 이력은 해당 소스 스냅샷을 순서대로 재구성했으므로 GitHub 커밋 SHA·작성 시각은 원본과 다릅니다. 원래 개발일과 원본 SHA는 [변경 내역](CHANGELOG.md), 새 커밋과의 대응은 [이력 데이터](docs/version-history.json)를 참고하세요.

### 슈로프트 베타 모델

공동 관리 저장소에는 베타 전용 완제품과 라스트 STL이 포함되지 않습니다. 별도 테스트 배포에서 사용하려면, 배포 환경에서 접근 가능한 모델 경로를 빌드 시 `NEXT_PUBLIC_SHOELOFT_BETA_SHOE_PATH`에 설정합니다. 라스트 경로는 `NEXT_PUBLIC_SHOELOFT_BETA_LAST_PATH`에 설정합니다. 현재 운영 중인 ChatGPT Sites 배포는 이 저장소의 커밋과 별도로 관리됩니다.
