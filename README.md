# 모두비 스튜디오 (video-editor)

영상 편집 **모두비 컷**과 인스타 **카드뉴스**가 한 앱·한 레포·한 디자인 루트를 쓴다
(2026-12-09 통합). 상단 모드 바에서 전환하며 URL 은 하나다.

- 영상: <https://borarim-design.github.io/video-editor/?v=6>
- 카드뉴스: <https://borarim-design.github.io/video-editor/?mode=cardnews>
- 공통 디자인 루트: `frontend/src/design-kit/` — 폰트 25종 · 말풍선 6×9×9 · 타이틀/자막
  프리셋 · 감성 위젯 · 사진 스티커(PiP) · 민트 박스 템플릿

캡컷(CapCut) 스타일의 **모바일 우선 웹 영상 편집기**. 서버 없이 브라우저 안에서만
돌고, GitHub Pages 에 정적으로 올라간다.

2026-12-08, 「모두비 컷 · AI 영상 편집기 기획안 v0.1」을 정적 웹앱으로 옮겼다 —
**레퍼런스 영상 한 편의 리듬을 읽어 스타일 프리셋으로 저장하고, 촬영 폴더 + 한 줄 메모로
1차 초안(컷·제목·자막)을 만들며, 직접 고친 부분은 🔒 잠가 AI 재적용에서 지킨다.**
구현 상세는 [`docs/MODOOVI_CUT_SPEC.md`](docs/MODOOVI_CUT_SPEC.md).

- 라이브: <https://borarim-design.github.io/video-editor/>
- 저장소: `borarim-design/video-editor` (GitHub Actions 자동 배포)

2026-11-29, [jub0t/Concat](https://github.com/jub0t/Concat)("The open-source CapCut
alternative")의 설계를 참고해 **엔진부터 다시 만들었다.** 이전 버전이 아이폰에서
"아무것도 안 됨 · 재생이 안 됨 · 영 못 만드네"였던 원인을 구조적으로 없애는 것이
목표였다.

## 무엇이 바뀌었나 (Concat → 웹 포팅)

| Concat (Rust) | 이 앱 (TypeScript) | 파일 |
| --- | --- | --- |
| `concat-core/time.rs` 정확한 유리수 시간·프레임레이트 | `Rational` · `FrameRate` (30000/1001 왕복 보장) | `src/engine/rational.ts` |
| `concat-core/timeline.rs` 클립·트랙·분할·트림 | `TimelineEditor` · `layoutSlots` (리플 삭제, 트랜지션 겹침) | `src/engine/timeline.ts` |
| `concat-core/animate.rs` 큐빅베지어 키·트랙·상대 애니메이션 | `Ease` · `Track` · `Animation` · `animStateAt` (In/Out/Loop 프리셋) | `src/engine/ease.ts` |
| `concat-core/mask.rs` 해석적 마스크·페더 | `ShapeMask` `coverage()` + 캔버스 경로 렌더 | `src/engine/mask.ts` |
| `concat-effects/packages/*` 룩 154종 | `LOOKS` 14종(골든아워·시네마틱·사이버펑크·필름·레트로·듀오톤…) + `adjust` | `src/engine/looks.ts` |
| `concat-render` GPU 컴포지터 | `renderFrame()` — 미리보기·내보내기 공용 캔버스 컴포지터 | `src/engine/renderer.ts` |

핵심 원칙은 Concat 과 같다. **편집본의 시각은 한 곳에서만 계산하고, 미리보기와
내보내기는 같은 렌더 함수를 지난다.** 그래서 화면에서 본 것과 결과물이 다르지 않다.

### 타임라인
- 다중 클립 이어붙이기, **분할(Split)**, 앞/뒤 **트림**, **리플 삭제**, 순서 이동, 복제
- 클립별 **속도 0.5×~2×**, 볼륨/음소거
- 클립 사이 **트랜지션**: 컷 · 크로스디졸브 · 슬라이드 · 줌 · 화이트 플래시
  (들어오는 클립이 앞 클립과 겹치며 올라온다 → 겹친 만큼 전체 길이가 짧아진다)
- 5트랙: 영상 / 자막 / 모자이크 / 스티커 / 오디오 · 터치 스크럽 · 줌(-/+)

### 모자이크 · 블러 (추적 키프레임)
- 도형: 사각형 · 원 · 하트 · 별 · 반원 · 가로 띠
- 처리: **블러 ↔ 픽셀 모자이크**, 강도 0~100%, 페더(가장자리) 조절
- 시작·중간·끝에 **키프레임**을 찍으면 위치·크기가 부드럽게 보간(smoothstep)되어
  움직이는 얼굴·번호판을 따라간다
- `ctx.filter` 가 없는 iOS Safari 에서도 동작하도록 블러를 **축소/확대 다단 처리**로
  만든다(이전 버전이 아이폰에서 블러가 안 먹던 원인 중 하나)

### 자막 · 후킹 타이틀
- 한글 폰트 14종(20파일) — 처음엔 프리텐다드 등 5종만 받고, 고른 폰트는 그때 로드
- 스타일: 단어 하이라이트 · 바운스 · 박스 · 외곽선 · 지글지글 · 플레인
- **In/Out/Loop 애니메이션**: 페이드 · 팝 · 슬라이드 · 줌 · 타자기 · 펄스 · 둥실 · 흔들
- 캔버스 위에서 손가락으로 **자막 위치 이동**, 후킹 타이틀 모드(상단 큰 제목)

### 필터 · 컬러 룩
- 룩 14종 + 세기(0~100%) + 수동 보정(노출·밝기·대비·채도·색온도·틴트·비네팅·그레인)
- 필터는 캔버스 `filter` + 색 유리 겹으로 적용되어 미리보기와 내보내기가 같다

### 모두비 컷 — 스타일 재사용 · 잠금 · 프로젝트 (2026-12-08)
- **데스크톱 3단 UI(≥1024px)**: 왼쪽 원본 라이브러리·대체 후보 / 가운데 큰 미리보기+멀티트랙
  타임라인 / 오른쪽 선택 요소 속성·잠금·프로젝트. 1024px 미만은 기존 모바일 화면 그대로이며,
  같은 기능이 하단 툴바 **✨ 모두비** 시트(1차 초안·스타일·대체 컷·프로젝트·잠금)에 들어 있다.
- **레퍼런스 분석 → 프리셋**: 완성 영상의 프레임을 로컬 표본 추출해 컷 전환·컷 템포·움직임·
  자막 위치·목표 길이를 읽고, 장면 역할 순서까지 프리셋으로 저장(`localStorage`).
  기본 내장 `맛집 클립 30초` · `여행 브이로그 20초` · `웨딩 하이라이트 40초` 제공.
  오프닝·템포·자막·오디오 적용 범위를 각각 토글/수정해 다시 저장할 수 있다.
- **촬영 폴더 + 한 줄 메모 → 1차 초안**: `<input webkitdirectory>`/다중 파일로 폴더를 통째로
  불러오고(중복 자동 건너뜀), 원본별 밝기·선명도·움직임·안정도로 최적 구간을 골라 역할·컷
  템포에 맞춰 배치한다. 폴더 이름은 제목으로, 메모는 문장별 자막으로 들어간다. 원본이 모자라면
  같은 원본을 반복하지 않고 구성을 줄인다.
- **수정 잠금(🔒) · 대체 컷 3개**: 직접 자르거나 옮기면 그 컷·자막·모자이크가 자동으로 잠기고,
  초안을 다시 만들거나 한 컷만 다시 고를 때 보존된다. 컷을 선택하면 같은 길이의 대체 장면을
  원본별로 최대 3개 보여 주고, 자막 유지/다시 작성 중 골라 한 번에 교체한다.
- **프로젝트 저장·재열기**: 타임라인·자막·모자이크 키프레임·잠금·적용 프리셋·변경 이력을
  IndexedDB 에 저장하고 `.modoovi.json` 으로 내보내/가져온다. 원본은 파일 대신 이름·길이만
  기억하며, 다시 열 때 파일/폴더를 골라 재연결하면 그대로 복구된다.
- **정적 원칙**: 분석·저장·출력 모두 브라우저 안에서. 서버 API 호출 0건(정적 검사로 강제).

### 모바일 레이아웃 · 터치 트림 (2026-11-29)
- **높이 잠금(100dvh)**: 페이지는 절대 세로 스크롤되지 않는다. TopBar + 프리뷰는
  `shrink-0` 으로 위에 붙박이고, 어떤 편집 패널(자막·후킹·모자이크·필터·스티커·오디오)을
  열어도 **프리뷰가 잘리거나 화면 밖으로 밀리지 않는다.** 아래 영역만 남은 높이를 나눠 쓰고,
  패널 본문은 그 안에서만 스크롤된다. iOS 키보드가 올라오면 `visualViewport` 높이를
  `--app-h` 로 반영해 프리뷰와 입력창이 함께 보인다.
- **컴팩트 타임라인**: 패널이 열리면 트랙 높이를 줄이고 **내용이 있는 트랙만** 남긴다
  (영상 + 지금 고른 트랙).
- **아이폰 사진 앱식 트림 손잡이**: 선택한 블록(영상·자막·모자이크·스티커·오디오)의
  양끝에 노란 손잡이(보이는 폭 14px, 터치 영역 28px). `touch-action:none` + pointer
  capture 로 타임라인 가로 스크롤에 빼앗기지 않는다. 드래그 중에는 `00:02.4 → 00:08.1
  (5.7초)` 배지가 뜨고 미리보기가 그 지점 프레임을 따라간다. 손가락이 어려울 때를 위해
  하단에 `시작 −/+`, `끝 −/+` 0.2초 미세 조절도 붙였다(같은 계산: `engine/trim.ts`).

### iOS Safari 대응
- `<video>` 풀: 문서에 붙인 숨김 컨테이너 + `playsInline` + `preload=auto` + `muted`
- 첫 프레임 검은 화면 방지: `loadeddata` 뒤 `currentTime = 0.04` 강제 디코딩
- 스크럽: **seek 잠금 큐**(진행 중인 탐색이 끝난 뒤 최신 목표만 다시 찾기)
- 재생 드리프트 보정(0.2초 이상 벌어질 때만 재탐색), 자동 음소거 폴백 + "소리" 토글
- 내보내기: `video/mp4` 우선 → `video/webm` 폴백, 진행률 %, 완료 시
  `navigator.share({files})` 로 **"비디오 저장"**(사진 앱) + 다운로드 링크

## 구조

```
frontend/src/
  design-kit/    단일 디자인 루트 (폰트 25종 · 말풍선 · 프리셋 · 위젯 · 사진 스티커 · 색/텍스트)
  cardnews/      인스타 카드뉴스 모드 (`React.lazy` 코드 스플리팅, `.cn-scope` CSS 격리)
  engine/        rational · timeline · ease · mask · looks · media · renderer · exporter
  editor/        EditorContext (프로젝트 상태 · 되돌리기 · 재생 시계 · 오디오 프리뷰)
  components/    TopBar · ModeBar · PreviewStage · TimelinePanel · ToolDock
  components/sheets/  Media · Text · Mask · Look/Transition · Clip · Export · BubbleEditor
  components/modoovi/ PresetPanel · DraftPanel · CandidatesPanel · InspectorPanel · ProjectPanel
                      · ModooviSheet · FrameThumb        (모두비 컷 전용 화면)
  lib/           레이아웃 · 미리보기/후킹 렌더러 · 스타일 프리셋 · 초안 · 스냅샷 · 잠금
```

## 개발 · 테스트

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173/video-editor/

npm run typecheck      # tsc -b
npm run check:engine   # 엔진 회귀 테스트 41개 (시간·키프레임·마스크·타임라인·트림 + 로컬 분석·초안·스냅샷)
npm run smoke          # SSR 스모크(초기 화면 구조)
npm run check:static   # dist 가 GitHub Pages 에 그대로 올라갈 수 있는지
npm run test           # typecheck + check:engine + smoke + build + check:static
npm run build

# 실제 브라우저 E2E (데스크톱 + 모바일 390×844)
python3 e2e/make_samples.py   # 샘플 영상/오디오 생성(ffmpeg + Pillow)
npm run e2e
```

E2E 는 샘플 영상 2개를 올려 **재생 · 스크럽 · 분할 · 자막+애니메이션 · 후킹
타이틀 · 모자이크 키프레임 2개 · 필터 · 오디오 · 트랜지션 · 되돌리기 · 내보내기**를
한 흐름으로 확인하고, 캔버스 픽셀(검은 화면 0건)과 결과 MP4 프레임까지 검사한다.
모바일 프로젝트에서는 가로 넘침·버튼 겹침도 함께 본다. 스크린샷은
`frontend/e2e/screenshots/`.

`e2e/modoovi.spec.ts` 는 이번 고도화를 검증한다 — ① 레퍼런스 분석→프리셋 저장→촬영 폴더+메모
초안(컷·제목·자막)→대체 컷 교체→잠금→재적용 보존 ② 프로젝트 저장→새로고침→원본 재연결→복구
→JSON 내보내기/가져오기 ③ 데스크톱 3단 기하·모바일 8버튼/시트. 두 뷰포트 모두 콘솔 에러 0건.

`e2e/mobile-layout.spec.ts` 는 아이폰 실기기에서 지적된 두 가지를 따로 검증한다 —
①패널을 모두 열어도 프리뷰 캔버스가 화면 안에 100% 남는지(390×844·720·560),
②실제 터치 드래그(CDP 터치 이벤트)로 클립·자막 길이가 바뀌는지.

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml` 이 타입체크·엔진 테스트·SSR 스모크·정적 빌드 검사를 모두 통과한 뒤 GitHub Pages 로 자동 배포합니다. (저장소 Settings → Pages → Source = `GitHub Actions`)

## 참고

- 이 앱은 모든 처리를 브라우저에서 한다. 업로드한 영상·사진은 기기 밖으로 나가지 않는다.
- 음성 받아쓰기·얼굴 자동 추적·서버 렌더는 정적 버전에 없다(메모 기반 자막·수동 자막·
  수동 키프레임 모자이크로 대체). 장면 역할은 프레임 통계 휴리스틱이며 영상 내용을 인식하지
  않는다.
- 정적 웹의 한계(폴더 상시 감시 불가 등)와 다음 단계는
  [`docs/MODOOVI_CUT_SPEC.md`](docs/MODOOVI_CUT_SPEC.md) 11~12장에 정리했다.
