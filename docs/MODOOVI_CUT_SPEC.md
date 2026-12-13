# 모두비 컷 · 정적 웹앱 구현 명세 (v0.3)

「모두비 컷 · AI 영상 편집기 기획안 v0.1」(2026-12-07)을 **서버 없는 100% 정적
웹앱**(`projects/video-editor`, GitHub Pages)으로 옮긴 결과를 정리한 문서다.
앱을 이어서 고칠 때(Claude Code 등) 코드 구조·결정·한계를 빠르게 잡기 위한 문서이며,
기획안의 의도와 실제 구현이 어디서 같고 어디서 다른지를 솔직하게 적었다.

- 라이브: <https://borarim-design.github.io/video-editor/>
- 저장소: `borarim-design/video-editor` (`main` 소스 → `gh-pages` 산출물)
- 실행: `cd frontend && npm install && npm run dev`

---

## 1. 기획안 → 구현 대응표

| 기획안의 요구 | 구현 | 코드 |
| --- | --- | --- |
| 데스크톱 3단 편집 UI (1024px~) | 왼쪽 원본·후보 / 가운데 프리뷰+타임라인 / 오른쪽 속성·잠금 | `src/App.tsx` `DesktopWorkspace` |
| 모바일 100dvh 고정 레이아웃 유지 | 기존 레이아웃 그대로 + 하단 툴바에 `모두비` 시트 추가 | `src/App.tsx` `Workspace`, `components/modoovi/ModooviSheet.tsx` |
| 레퍼런스 분석 → 스타일 프리셋 | 캔버스 프레임 표본 → 컷 검출·템포·자막 위치·목표 길이 → 역할 순서 | `engine/reference.ts`, `engine/analysis-core.ts`, `lib/style-presets.ts` |
| 기본 내장 프리셋 | `맛집 클립 30초` · `여행 브이로그 20초` · `웨딩 하이라이트 40초` | `lib/style-presets.ts` `BUILTIN_PRESETS` |
| 적용 범위 토글/수정 → 프리셋 저장 | 오프닝·컷 템포·자막·오디오 토글, 목표/컷/자막 수치 수정, 내 프리셋 저장 | `components/modoovi/PresetPanel.tsx` |
| 촬영 폴더 일괄 연결 | `<input webkitdirectory>` + 다중 파일 선택, 중복(이름+크기) 건너뜀 | `components/modoovi/DraftPanel.tsx` `useAddSources` |
| 한 줄 메모 기반 1차 초안 | 원본별 구간 점수 → 역할·템포 배치 + 폴더명 제목 + 메모 자막 | `lib/draft.ts` `buildDraftPlan` |
| 수정 잠금(🔒) | 컷·자막·제목·모자이크 `locked`, 직접 수정 시 자동 잠금, 재적용 시 보존 | `lib/locks.ts`, `EditorContext.markLocked` |
| 대체 컷 3개 비교·교체 | 선택 컷과 같은 길이의 후보를 원본별로 1개씩(최대 3), 자막 유지/재작성 | `lib/candidates.ts`, `components/modoovi/CandidatesPanel.tsx` |
| 프로젝트 저장·재열기 | IndexedDB 스냅샷 + `.modoovi.json` + 원본 재연결 | `lib/project-store.ts`, `components/modoovi/ProjectPanel.tsx` |

## 2. 지켜야 할 원칙(구현에도 그대로)

1. **서버 호출 0건.** 모든 분석·렌더·저장이 브라우저 안에서 끝난다. 원본 영상은
   기기 밖으로 나가지 않는다. (`npm run check:static` 이 번들에 `/api/` 가 없는지 검사)
2. **Concat 기반 엔진 유지.** `engine/rational · timeline · ease · mask · looks ·
   renderer · exporter` 는 건드리지 않고 확장 필드만 추가했다. 미리보기와 내보내기는
   여전히 같은 `renderFrame()` 을 지난다.
3. **모바일 회귀 금지.** `100dvh` 잠금 레이아웃, 터치 트림, 패널을 열어도 프리뷰가
   남는 동작은 그대로다. 기존 E2E(`editor.spec.ts`, `mobile-layout.spec.ts`)가 지킨다.

## 3. 화면 구조

### 데스크톱 (≥1024px) — `DesktopWorkspace`

```
┌ TopBar ──────────────────────────────────────────────────────────────┐
│ PresetPanel       │  PreviewStage (큰 미리보기 + 재생 컨트롤)        │ InspectorPanel │
│ DraftPanel        │  ────────────────────────────────────────────   │  (선택 요소 속성)│
│ CandidatesPanel   │  TimelinePanel (영상/자막/모자이크/스티커/오디오) │ ProjectPanel   │
│ (원본·대체 후보)   │  ToolDock (영상 자막 후킹 모자이크 필터 스티커  │ LockList       │
│                   │            오디오 ✨모두비)                     │                │
└───────────────────┴────────────────────────────────────────────────┴────────────────┘
```

- 가운데는 기존 편집 화면을 그대로 쓴다 — 시트(자막·모자이크…)도 가운데에서 열린다.
- 왼쪽/오른쪽은 `hidden lg:flex`. 1024px 미만에서는 렌더 자체를 하지 않는다
  (`useIsDesktop` = `matchMedia('(min-width: 1024px)')`).

### 모바일 (<1024px)

- 기존 `grid` 높이 잠금 레이아웃 그대로.
- 하단 툴바 8번째 버튼 **✨ 모두비** → `ModooviSheet` (탭: 1차 초안 / 스타일 / 대체 컷 / 프로젝트 / 잠금).
- 데스크톱의 좌우 패널과 **같은 컴포넌트**를 시트 안에 넣어 기능 차이가 없다.

### 접근용 `data-testid`

`desktop-shell`, `source-sidebar`, `inspector-sidebar`, `editor-center`,
`preset-select`, `preset-target`, `preset-tempo`, `preset-subtitle-y`, `scope-opening|tempo|subtitle|audio`,
`reference-input`, `reference-analyze`, `reference-status`, `preset-summary`, `preset-name`,
`preset-save`, `source-folder(-input)`, `source-files(-input)`, `source-<i>`, `source-add-<i>`,
`memo-input`, `draft-generate`, `draft-status`, `draft-summary`, `candidates`, `candidate-<i>`,
`lock-toggle-clip`, `candidate-…`, `lock-toggle`, `lock-list`, `unlock-<i>`, `missing-sources`,
`relink-input`, `relink-folder-input`, `project-save`, `project-open-<i>`, `project-export`,
`project-import-input`, `modoovi-tab-<tab>`.

클립 블록은 `data-clip-id` · `data-locked` · `data-trim="start-end"` · `data-source` 를
들고 있어 E2E 가 실제 값을 검사한다.

## 4. 데이터 모델 확장 (`engine/timeline.ts`)

```ts
interface SourceDoc {          // 촬영 원본 라이브러리 (blob URL, 기기 안)
  id; name; path?;             // path = webkitRelativePath(폴더 이름 → 제목 재료)
  url; duration; width; height; hasAudio; sizeBytes?; lastModified?; addedAt;
}
interface ClipDoc { … sourceId?; role?; locked?; }      // role = '오프닝'·'음식 완성'…
interface TextDoc { … source?: 'draft'|'manual'; locked?; }
interface MaskDoc { … locked?; }
interface AudioDoc { … locked?; }
interface ProjectDoc { … sources?: SourceDoc[]; memo?: string; presetId?: string|null; log?: ChangeLogEntry[]; }
```

- `sources` 는 **프로젝트의 일부**다(라이브러리째 저장/복원). 영상 파일 자체는 저장하지 않는다.
- `locked` 는 "AI 재적용에서 보호" 표시일 뿐, 사용자의 추가 편집을 막지 않는다.

## 5. 로컬 분석 (서버 없이)

### 5.1 프레임 표본 — `engine/sampling.ts`

- `<video>` 하나(문서에 붙인 1px)로 일정 간격 seek → 64×36(레퍼런스) / 56×32(원본) 캔버스에
  그리고 회색조 `Float32Array` 로 읽는다.
- seek 는 `seeked` 이벤트 + 1.8초 타임아웃. 실패한 프레임은 건너뛴다.

### 5.2 순수 계산 — `engine/analysis-core.ts`

- **컷 검출**: 인접 프레임 평균 차이(diff)의 중앙값·90분위로 적응 임계값을 잡고,
  `max(0.06, median*2.4+0.015)` 를 넘고 최소 샷 길이(0.35초)를 지난 지점을 컷으로 본다.
  신뢰도 = 90분위와 중앙값의 분리 정도.
- **컷 템포** = 영상 길이 / 샷 수. **움직임** = 컷을 뺀 프레임 차이 평균.
- **자막 위치 추정**: 하단 45%에서 행별 가로 경사 에너지를 평균내, 주변 평균의 1.9배가 넘는
  가로 띠(높이 6%)를 찾으면 그 중심을 %, 못 찾으면 82%. 신뢰도를 함께 돌려준다.
- **역할 순서**: 샷 수에 따라 `오프닝 → 음식 완성 → 공간 소개 → 메뉴 디테일 → 한 줄 평 → 엔딩`
  을 줄이거나 늘린다(원본이 모자라면 구성을 줄인다 — 같은 원본 반복 금지).
- **역할별 길이**: 목표 길이를 역할 가중치로 나눈다.

### 5.3 구간 점수 — `engine/source-analysis.ts`

- 원본의 프레임 표본에서 `밝기 · 선명도(가로 경사) · 움직임 · 안정도` 를 구하고,
  같은 길이의 창을 밀어 가며 점수를 매긴다. 창 안에 큰 움직임 급변(컷·흔들림)이 있으면 감점.
- 원본이 짧아 창이 원본을 거의 덮으면 0초부터 원본 전체를 후보로 둔다(짧은 클립에서도
  후보가 사라지지 않게 — 회귀 테스트 있음).
- `roleScore()` 가 역할별로 순위를 다시 매긴다(오프닝=밝기+움직임, 메뉴=선명도+안정도…).

### 5.4 프리셋 — `lib/style-presets.ts`

- `localStorage['modoovi.presets.v1']` 에 내 프리셋 목록(최대 30개).
- 레퍼런스 보고서 → `presetFromReference()`: 목표 길이(8~60초), 컷 템포(0.7~4초),
  자막 위치, 역할 순서, 오프닝/오디오 기본값.
- 수치를 고치면 `tuned-<원본 id>` 프리셋으로 저장돼 다음 초안에 바로 적용된다.

### 5.5 자막 · 타이틀 프리셋 (캡컷 자막 레시피) — `lib/presets.ts`

2026-12-01 보라님이 보낸 **캡컷 자막 레시피 스크린샷 6장**과 2026-11-27
`@taptap_mkt` 폰트 카드를 그대로 옮긴 프리셋이다. `HOOK_PRESETS`(상단 타이틀) ·
`PRESETS`(본문 자막) · `COLOR_CHIPS`(컬러 조합) 세 목록으로 나뉜다.

**상단 후킹 타이틀 — `TextSheet` 의 “캡컷 레시피 타이틀” 칩 · 빠른 툴바**

| id | 이름 | 레퍼런스 원본 |
| --- | --- | --- |
| `cut-01` | 캡컷 01 · 네온 형광펜 태그 | `attachments/2026-12-01/IMG_2188-…jpg` |
| `cut-01b` | 캡컷 01-2 · 흰 라벨 + 그림자 | `attachments/2026-12-01/IMG_2192-…jpg` |
| `cut-02` | 캡컷 02 · 3D 입체 타이틀 | `attachments/2026-12-01/IMG_2189-…jpg` |
| `cut-03` | 캡컷 03 · 라임 아웃라인 | `attachments/2026-12-01/IMG_2193-…jpg` |
| `cut-04` | 캡컷 04 · 매거진 3점 배치 | `attachments/2026-12-01/IMG_2190-…jpg` |
| `cut-05` | 캡컷 05 · 무테 대각선 2점 | `attachments/2026-12-01/IMG_2191-…jpg` |

자막 시트에서는 고르는 순간 샘플 문구까지 들어가고, 이미 얹은 제목을 고른 채로는
하단 빠른 툴바(`data-testid="quick-hook-presets"`)에 같은 6종이 떠서 문구는 그대로 둔 채
스타일만 바꿀 수 있다. 각 프리셋은 `TextDoc.hookPreset`(id) 과 `TextDoc.hookStyle`(세부 스타일)로 저장된다.
그래서 저장 프로젝트를 다시 열어도 장식이 그대로 살아나고, 줄별 폰트·색·위치는
계속 고칠 수 있다. 샘플 문구는 레퍼런스의 카피를 그대로 넣는다.

**본문 자막 스타일 — `PRESETS`**

| id | 이름 | 뽑아 온 레시피 |
| --- | --- | --- |
| `cut-fill-outline` | 캡컷 · 반전 외곽선 | IMG_2190 — 검정 채우기 + 핑크 외곽선 |
| `cut-lime` | 캡컷 · 라임 아웃라인 | IMG_2193 — 라임 채우기 + 두꺼운 검정 외곽선 |
| `cut-clean` | 캡컷 · 무테 클린 | IMG_2191 — 외곽선 없는 흰 글씨 + 그림자 |
| `cut-white-label` | 캡컷 · 흰 라운드 라벨 | IMG_2192 — 흰 라운드 박스 + 검정 글씨 |

**컬러 조합 — `COLOR_CHIPS`** (원본 `downloads/ig_Df4I0_ZsvVv/slide_01.png`~`slide_10.png`)

조선굴림체·갈무리11·페이퍼로지는 원본 그대로, 나머지는 배포 파일이 없어 가장 가까운
번들 폰트로 대체했다(이름에 원래 폰트를 남김): 예모먼트 꽉꽉체→베이글팻원,
배달의민족 꾸불림→나눔손글씨 펜, 와일드깍→개구, 온글잎 박다현체→주아,
Cafe24 Meongi→카페24 써라운드.

**장식 데이터 — `HookDecor` 확장 필드**

| 필드 | 쓰는 곳 |
| --- | --- |
| `tag` | 제목 위 형광펜 태그·흰 라벨 박스(회전·배경·글꼴) — 01·01-2·03 |
| `arcText` | 아치형 장식 문구 — 02 |
| `extrude` | 3D 레이어드 그림자(2겹) — 02 |
| `lineColors` · `lineStrokeColors` | 줄마다 다른 채우기·외곽선 색 — 01·02·03·04·05 |
| `lineFonts` · `lineSizes` | 줄마다 다른 폰트·글자 크기 배율 — 01·02·04 |
| `lineAlign` · `lineOffsets` · `lineOffsetsY` · `lineRotate` | 줄별 위치·회전 — 04·05 |
| `sparkles` | 별 장식 — 04 |
| `textShadow` | 글자 뒤 부드러운 그림자 — 01-2·02·05 |

기존 8종 프리셋은 이 필드가 비어 있어 **예전과 픽셀 단위로 같은 결과**가 나온다
(줄 폰트는 `hook.font`, 위치는 가운데 정렬, 장식 없음).

**그대로 재현하지 못한 부분**

- 뚜틀림체·온글잎 쌈체·Aquiline Two 는 배포 파일이 없어 각각 검은고딕·검은고딕·
  나눔손글씨 펜으로 대체했다.
- 레시피 01 의 태그 글자는 한 글자마다 색이 다르지만 태그는 **단색 배경 + 단색 글씨**로
  근사했다(글자별 색은 데이터 구조에 넣지 않았다).
- 레시피 04 의 세 줄은 원본에서 손으로 배치한 위치라 `lineOffsets/lineRotate` 값으로
  근사했다. 긴 문구가 자동 줄바꿈되면 줄 인덱스가 밀려 장식이 한 줄씩 어긋날 수 있다.
- `extrude` 는 6단 겹으로 쌓아 파스텔 입체를 흉내 낸 것이고, 원본의 그라데이션 입체는 아니다.

프리셋 확인용 연락 시트: `frontend/gallery.html`(빌드 후 `/video-editor/gallery.html`).
앱과 같은 캔버스 렌더러로 모든 프리셋을 한 장에 그린다(앱 어디에서도 링크하지 않음).

## 6. 1차 초안 — `lib/draft.ts`

1. 프리셋 역할 수 = min(역할 수, 원본 수) → 원본이 모자라면 짧은 구성.
2. 역할별로 **아직 안 쓴 원본** 중 역할 점수가 가장 높은 구간을 고른다.
   (모두 썼으면 다시 쓰되, 불가피할 때만. 원본 수 < 역할 수면 역할 자체를 줄인다.)
3. 클립 길이 = 역할별 목표 길이(최대 6초, 최소 0.9초), 원본 길이로 클램프.
4. 텍스트
   - **제목**: 폴더 이름(없으면 프로젝트 이름) → 후킹 타이틀(`hook: true`), 0초~첫 컷 끝.
   - **자막**: 메모를 문장 단위로 나눠 첫 문장은 오프닝(0.15초~), 나머지는 컷마다 하나.
     프리셋의 자막 위치·크기·스타일을 따른다.
5. 잠긴 컷·자막은 기존 것을 초안 타임라인의 원래 위치에 끼워 넣는다.
6. `log` 에 "AI 초안 적용 — 컷 n개 · 자막 n개 (잠금 보존 n개)" 를 남긴다.

## 7. 잠금 규칙 — `lib/locks.ts`

- **자동 잠금**: 타임라인 손잡이 트림(끝났을 때), 미리보기에서 자막/모자이크 드래그(끝났을 때),
  자막·제목·모자이크·클립 속성 시트에서 값 수정, 오른쪽 속성 패널 수정.
  같은 편집의 되돌리기 한 번이 잠금까지 함께 취소되도록, 잠금은 **이력 없는 상태 변경**
  (`history:false`)으로 붙인다.
- **수동 잠금**: 카드/패널의 🔒 버튼. 이때는 이력에 남긴다.
- **보호 범위**: 초안 재적용, 이 컷만 다시 고르기, 대체 컷 교체에서 잠긴 항목은 그대로.
  잠긴 컷에는 대체 후보를 적용할 수 없고 안내를 띄운다.

## 8. 대체 컷 — `lib/candidates.ts`

- 선택 컷과 **같은 길이**의 구간을 원본마다 1개씩(최대 3개, 원본이 부족하면 같은 원본의
  다른 구간으로 채움) 골라 점수·구간과 함께 보여 준다.
- 교체 시 `자막 유지`(기본) 또는 `다시 작성`. 다시 작성은 그 구간의 **잠기지 않은 초안 자막만**
  메모 첫 문장(없으면 역할 이름)으로 바꾼다. 제목(`hook`)과 잠긴 자막은 건드리지 않는다.

## 9. 프로젝트 저장 · 재열기 — `lib/project-store.ts`

- **IndexedDB** `modoovi-cut` / store `projects`, keyPath `id`.
- 스냅샷 `ProjectSnapshot`:
  `format: 'modoovi-cut'`, `version: 1`, `id`, `name`, `savedAt`, `memo`, `presetId`, `preset`,
  `sourceRefs[]`(이름·경로·길이·해상도·크기), `doc`(blob URL 을 빈 문자열로 지운 ProjectDoc), `appVersion`.
- 저장 시 같은 세션에서 이어 저장하면 `id` 를 유지한다(`localStorage['modoovi.current']`).
- **재열기**: 스냅샷의 `sourceRefs` 를 ① 지금 열려 있는 같은 원본(id/이름) ② 사용자가 고른
  파일(이름 일치) 순으로 맞춘다. 못 찾은 원본은 `missing` 으로 돌려주고, UI 는
  `missing-sources` 배너에서 파일/폴더 재연결을 받는다. 모두 찾아야 타임라인을 적용한다.
- 스티커(이미지)·오디오도 이름으로 재연결하고, 못 찾으면 "다시 추가해야 해요" 로 알린다.
- **JSON**: `.modoovi.json` 으로 내보내기(blob URL 없음) / 가져오기. 가져온 파일도 같은
  재연결 절차를 거친다.

## 10. 검증

```bash
cd frontend
npm run typecheck      # tsc -b
npm run check:engine   # 엔진·로컬 분석·초안·스냅샷 회귀 32개 (Node)
npm run smoke          # SSR 초기 화면
npm run check:static   # 정적 산출물(base 경로·폰트·/api/ 없음)
npm run parity         # 레이아웃 JSON 하네스 (backend pytest 와 짝)
npm run build
python3 e2e/make_samples.py
npm run e2e            # 데스크톱 1280×900 + 모바일 390×844
```

- `e2e/editor.spec.ts` — 기존 편집 흐름(멀티클립·재생·자막·모자이크·필터·오디오·내보내기).
- `e2e/mobile-layout.spec.ts` — 프리뷰 고정·터치 트림.
- `e2e/modoovi.spec.ts` — **이번 고도화**:
  ① 레퍼런스 분석→프리셋 저장→폴더 초안(컷 4·제목·메모 자막)→대체 컷 교체→잠금→재적용 보존→잠금 해제
  ② 프로젝트 저장→새로고침→원본 재연결→복구→JSON 내보내기/가져오기
  ③ 레이아웃(데스크톱 3단 기하·모바일 8버튼/시트). 두 프로젝트 모두 콘솔 에러 0건.
- 샘플: `e2e/make_samples.py` 가 `reference_food.webm`(하드 컷 4곳 + 하단 자막 띠)과
  `fixtures/오롯실비/*.webm`(촬영 폴더 4개)을 만든다.

## 11. 한계 (정적 웹앱이므로)

- **촬영 폴더 자동 감시는 불가.** 브라우저는 백그라운드에서 폴더를 읽지 못한다. 사용자가
  폴더를 고르는 시점에만 읽는다. (File System Access API 는 Chrome 계열에서 재방문 권한
  프롬프트가 필요하고 Safari 미지원 → 다음 단계 후보)
- **음성 받아쓰기 없음.** 기획안의 "말이 있는 구간 자막"은 이 버전에 없다. 메모 기반 자막만
  만든다. (Web Speech API / Whisper WASM / 서버 중 선택 필요)
- **영상 내용 인식 없음.** 장면 역할은 프레임 통계(밝기·움직임·선명도) 휴리스틱이다.
  "음식/공간/메뉴"를 실제로 알아보지는 않는다.
- **레퍼런스에서 전환 효과 종류를 읽지는 않는다.** 컷 길이·템포·자막 위치만 읽고,
  초안은 컷 전환으로 시작한다.
- **MP4 내보내기는 실시간 MediaRecorder 녹화**다(정확한 프레임 인코딩은 WebCodecs 필요).
  긴 영상은 인코딩 시간이 재생 시간만큼 걸린다.
- 레퍼런스·원본 분석은 영상을 seek 하며 표본을 뽑으므로 파일이 크면 수 초~수십 초 걸린다.

## 12. 이어서 작업하기 (Claude Code)

우선순위 제안은 기획안의 "다음 단계"와 같다.

1. **정확한 컷 경계** — `engine/sampling.ts` 표본 간격을 줄이고, `analysis-core.detectShots` 에
   히스토그램 차이를 더해 페이드·디졸브도 구분.
2. **음성 자막** — Web Audio 로 음성을 뽑아 브라우저 내 모델(Whisper WASM)로 받아쓰기 →
   `TextDoc` 생성. `source:'draft'` 로 넣으면 잠금 규칙이 그대로 적용된다.
3. **얼굴 자동 추적 모자이크** — `MaskDoc.keys` 에 자동 키를 채우는 단계. 기존 키프레임 보간
   (`mask.ts`, `renderer.maskAt`)을 그대로 쓴다.
4. **폴더 감시** — File System Access API(`showDirectoryPicker` + `queryPermission`) 로
   재방문 시 이전 폴더를 다시 열기. Safari 에서는 파일 선택으로 폴백.
5. **프리셋 확장** — 여러 레퍼런스 조합, 프리셋 내보내기/가져오기(JSON), 팀 공유.
6. **출력 정확도** — WebCodecs `VideoEncoder` 로 프레임 단위 MP4 합성(현재는 MediaRecorder).

작업 위치 메모:
- 새 분석 로직은 `engine/`(순수 계산) + `engine/sampling.ts`(DOM) 로 나누고,
  순수 부분은 `scripts/engine.ts` 에 회귀 테스트를 추가한다.
- 새 UI 는 `components/modoovi/` 에 두고 데스크톱 패널과 모바일 시트에서 **같은 컴포넌트**를 쓴다.
- 저장 스키마를 바꾸면 `ProjectSnapshot.version` 을 올리고, `parseSnapshotFile` 에서
  이전 버전 변환을 넣는다.

## 13. 파일 맵

```
frontend/src/
  App.tsx                        데스크톱 3단 / 모바일 레이아웃 선택
  editor/EditorContext.tsx       프로젝트 상태 · 되돌리기 · 재생 · 자동 잠금(markLocked) · toggleLock
  engine/
    timeline.ts                  ProjectDoc · SourceDoc · ClipDoc(role/sourceId/locked) · 배치 계산
    sampling.ts                  영상 → 회색조 표본 프레임
    analysis-core.ts             컷 검출 · 템포 · 자막 띠 · 역할 순서 · 역할별 길이
    reference.ts                 레퍼런스/원본 파일 → 분석 보고서 (DOM)
    source-analysis.ts           구간 후보 점수 · 역할 점수
    …(기존) rational · ease · mask · looks · media · renderer · exporter · thumbnails · trim
  lib/
    style-presets.ts             기본/내 프리셋 · localStorage · 레퍼런스→프리셋
    draft.ts                     초안 계획 · 잠금 보존 적용
    candidates.ts                대체 후보 순위 · 교체 규칙
    analysis-cache.ts            원본별 분석 캐시
    project-store.ts             IndexedDB · 스냅샷 · 재연결 · JSON
    locks.ts                     잠금/이력 헬퍼
  components/modoovi/            PresetPanel · DraftPanel · CandidatesPanel · InspectorPanel
                                 · ProjectPanel · ModooviSheet · FrameThumb
docs/MODOOVI_CUT_SPEC.md         이 문서
```

---

## 14. 통합: 모두비 스튜디오 — 영상 + 카드뉴스 (2026-12-09)

보라님 지시("카드 뉴스랑 모두비 컷이랑 디자인 셋을 하나로 합치자", "애초에 루트를 하나로
쓰면 되잖아")에 따라 **한 레포·한 앱·한 디자인 루트·한 URL**로 합쳤다.

- 라이브: <https://borarim-design.github.io/video-editor/?v=6> (기본 = 영상 모드)
- 카드뉴스 모드: 같은 URL + `?mode=cardnews` (상단 모드 바에서 전환, 선택은 localStorage 에 남는다)

### 14.1 앱 셸

```
frontend/src/
  App.tsx                 모드 셸 — ModeBar + 두 모드를 동시에 마운트하고 display 만 바꾼다
  VideoMode.tsx           기존 모두비 컷 화면(그대로)
  components/ModeBar.tsx  [🎬 모두비 컷] ↔ [🎨 카드뉴스] · 높이 --mode-bar-h(34px)
  cardnews/               카드뉴스 스튜디오를 이 앱 안으로 옮긴 모드
```

- 두 모드를 **동시에 마운트**해 둔다. 영상 작업 중 카드뉴스를 잠깐 보고 돌아와도
  편집 중이던 컷·타임라인이 사라지지 않는다(영상 프로젝트는 자동 저장되지 않으므로 중요).
- 카드뉴스 CSS 1,197줄은 전역 선택자(`body`, `:root`, `.app` …)를 쓰므로, PostCSS
  플러그인(`postcss.config.js` `cardnewsScope`)이 `src/cardnews/styles.css` 의 모든
  선택자에만 `.cn-scope` 를 붙인다. 두 모드가 서로의 스타일을 건드리지 않는다.
- 카드뉴스는 캔버스 측정을 쓰므로 브라우저에서만 마운트한다(SSR 스모크 테스트 보호).

### 14.2 단일 디자인 루트 `src/design-kit/`

| 파일 | 내용 |
| --- | --- |
| `fonts.ts` · `font-catalog.ts` | 폰트 **25종** 카탈로그(카드뉴스 24 + Noto Sans KR) · id↔패밀리 이름 변환 · 굵기 해석 · lazy FontFace 로더 |
| `bubbles.ts` | 말풍선 **6모양 × 9색 × 9방향 꼬리** · metrics · 단일 Path 그리기 · 스티커 배치/그리기 |
| `presets.ts` | 타이틀·자막 프리셋 전체(훅 23종 · 본문 자막 13종) + 카드뉴스 자막 프리셋 9종(`bubble`·`hollow-3d`·`glow-soft` 포함) + 위젯 기본값 |
| `widgets.ts` | 카메라 뷰파인더 · 날짜 스탬프 · 여행 장소 카드 · 브라우저/픽셀 프레임 · 진행 바 |
| `stickers.ts` | 사진 스티커(PiP) — 폴라로이드 / 점선 흰 테두리 / 둥근 모서리 / 없음 |
| `colors.ts` | 색 파싱·믹스·밝기 + 디자인 토큰(민트 `#00F5D4`, 잉크 `#111111`, 종이 `#FFFFFF`) |
| `text.ts` | 줄바꿈·말줄임·roundRect·시드 |

- 기존 `src/lib/*` 는 같은 이름으로 **다시 내보내기만** 한다(`lib/bubbles.ts` 등). import
  경로가 그대로라 기존 코드·테스트가 깨지지 않는다.
- 카드뉴스 `layout.ts`·`render.ts` 는 말풍선 팔레트·metrics·패스를 design-kit 에서 받아 쓴다.
  (복붙으로 두 벌 있던 말풍선 그리기 코드를 한 벌로 합쳤다.)

### 14.3 크리에이터 민트 박스

2026-12-09 보라님이 보낸 레퍼런스 2장을 그대로 옮겼다.

- `attachments/2026-12-09/A1F94C56…jpg` → 테마 `mint` + 레이아웃 `mint` 표지 모드:
  가운데 형광 민트(Pretendard 800) 빅타이틀, 위/아래 **흰 직각 박스 + 얇은 검정 테두리** 라벨
  (본문 첫 줄 = 위 라벨, 마지막 줄 = 아래 라벨)
- `IMG_2453…jpg` → `mint` 본문 모드: **민트 정사각 번호 칸(`01`) + 흰 제목 칸** 헤더가 검정
  테두리로 맞붙고, 아래 본문·사진 영역, 하단 **민트 진행 바**(장 진행률). 본문 장에서만 그린다.
- 영상 모드에도 같은 레퍼런스를 `cut-mint`(빅타이틀) · `cut-mint-number`(번호 헤더) 프리셋과
  `mintHeader`·`footTag`·진행 바 오버레이로 넣었다(`lib/presets.ts`, `types.ts`).

### 14.4 카드뉴스 모드에 더한 것

- 테마 7종(기존 6 + 민트), 레이아웃 9종(기존 8 + 민트) — 자동 추천은 기존 8종만 쓴다.
- **감성 위젯 3종** 토글(`Doc.widgets`)과 **사진 스티커(PiP)** 업로드(`Card.photos`).
  둘 다 `design-kit` 의 그리기 함수를 그대로 쓴다 → 미리보기와 PNG 가 같은 픽셀.
- 저장 포맷: 새 필드는 모두 optional(`widgets?`, `photos?`, `layout: 'mint'`)이라 옛 저장본도
  그대로 열린다.

### 14.5 카드 위 사진·캡처 얹기(PiP) 완성 (2026-12-09)

- **찾기 쉬운 자리로 이동**: `💬 말풍선` 탭 → **`💬 말풍선·사진`** 탭. 패널 맨 위에서
  `[💬 말풍선] / [📷 사진 올리기]` 로 갈린다(비율 탭에 숨어 있던 업로드는 비율 탭에서 안내만).
- **그리기**: `cardnews/render.ts` 가 `lay.photoStickers` 를 `design-kit/stickers.ts` 의
  `drawStickers` 로 그린다(폴라로이드·점선·둥근·없음). 미리보기·PNG·ZIP·클립보드 복사가 같은 경로.
- **크기 12~90%**: 카드뉴스는 `maxHeightRatio: Infinity` 로 호출해 긴 본문 캡처도 폭 값을 그대로 쓴다
  (영상 모드는 기존 0.82 상한 유지). 기울기 −24~24°, 중심 x·y 0~100%. 기본 폭 36%·테두리 ‘둥근’.
- **드래그**: `Preview.tsx` 가 `stickerHitTest` 로 사진을 찾아 말풍선과 같은 방식으로 끌어 옮긴다.
- **로딩 캐시**: data URL → `HTMLImageElement` 캐시 + `subscribeStickerImageLoaded` 로
  이미지가 준비되는 순간 다시 그린다(깜빡임 없음). `prepareAssets` 가 내보내기 전에 미리 디코딩.
- **저장**: 사진이 커서 localStorage 를 넘기면 자동저장 실패를 한 번 알린다(조용히 날리지 않음).
- 검증: `e2e/photo-pip.spec.ts` — 추가 전후 캔버스 픽셀 차이 · 바뀐 영역 폭(972px 근처) ·
  PNG 내보내기 픽셀 차이 · 캔버스 드래그로 x 이동 · 프레임 4종 · 삭제까지 확인.
  스크린샷 `downloads/모두비-스튜디오-카드뉴스-사진.png` · `…-모바일.png`.

### 14.6 검증 (2026-12-09)

- `npm test` — 타입체크 · 엔진 41 · SSR 스모크 · 정적 검사 통과
- `npx playwright test` — 데스크톱(1280×900)·모바일(390×844) **25 통과 / 3 스킵**
  (`unified` 모드 전환, `cardnews` 생성·테마 7·레이아웃 9·스티커·PNG·클립보드 image/png,
  `mint` 표지·본문·진행 바, `style-decor` 말풍선·빈속·글로우·프레임, 기존 영상 회귀 5종)
  — 콘솔 에러 0건

### 14.7 테마 정리 (2026-12-13)

- `파스텔 웨딩`(핑크 크림 그라데이션 + blob 장식) 테마를 보라님 요청으로 삭제했다. 지금 테마는 6종
  (`taptap` · `charcoal` · `editorial` · `retro` · `handwriting` · `mint`)이다.
- `Deco` 의 `blob` 타입과 그리기 코드는 다른 테마가 쓰지 않게 됐지만 옛 저장본 호환을 위해 남겼다.
