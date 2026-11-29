# 릴컷 스튜디오 (video-editor)

캡컷(CapCut) 스타일의 **모바일 우선 웹 영상 편집기**. 서버 없이 브라우저 안에서만
돌고, GitHub Pages 에 정적으로 올라간다.

- 라이브: <https://borarim-design.github.io/video-editor/>
- 저장소: `borarim-design/video-editor` (Pages = `gh-pages` 브랜치)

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
  engine/        rational · timeline · ease · mask · looks · media · renderer · exporter
  editor/        EditorContext (프로젝트 상태 · 되돌리기 · 재생 시계 · 오디오 프리뷰)
  components/    TopBar · PreviewStage · TimelinePanel · ToolDock
  components/sheets/  Media · Text · Mask · Look/Transition · Clip · Export
  lib/           기존 자산(폰트 카탈로그 · 레이아웃 계산 · 프리셋 · 스티커 · 위젯)
```

## 개발 · 테스트

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173/video-editor/

npm run typecheck      # tsc -b
npm run check:engine   # 엔진 회귀 테스트 21개 (시간·키프레임·마스크·타임라인·트림)
npm run smoke          # SSR 스모크(초기 화면 구조)
npm run check:static    # dist 가 GitHub Pages 에 그대로 올라갈 수 있는지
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

`e2e/mobile-layout.spec.ts` 는 아이폰 실기기에서 지적된 두 가지를 따로 검증한다 —
①패널을 모두 열어도 프리뷰 캔버스가 화면 안에 100% 남는지(390×844·720·560),
②실제 터치 드래그(CDP 터치 이벤트)로 클립·자막 길이가 바뀌는지.

## 배포

```bash
bash deploy-gh-pages.sh
```

`main` 소스를 빌드해 산출물만 `gh-pages` 브랜치로 밀어 넣는다(Actions 권한이 없어
브랜치 직접 푸시). 저장소 Settings → Pages → Source = `gh-pages` / (root).

## 참고

- 이 앱은 모든 처리를 브라우저에서 한다. 업로드한 영상은 기기 밖으로 나가지 않는다.
- AI 자동 자막·얼굴 자동 추적·서버 렌더는 정적 버전에서 빠져 있다(수동 자막·수동
  키프레임 모자이크로 대체). `backend/` 는 그 기능을 다시 붙일 때를 위해 남겨 둔
  FastAPI·FFmpeg 코드다.
