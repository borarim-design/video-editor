export interface Word {
  text: string;
  start: number;
  end: number;
  probability?: number | null;
}

export interface Cue {
  id: string;
  start: number;
  end: number;
  text: string;
  words: Word[];
}

export type Preset =
  | 'highlight'
  | 'bounce'
  | 'box'
  | 'outline'
  | 'jiggle'
  | 'plain'
  /** 캡컷 레시피 01 — 컬러 채우기 + 반전(검정) 외곽선 */
  | 'cut-fill-outline'
  /** 캡컷 레시피 03 — 라임그린 채우기 + 두꺼운 검정 외곽선 */
  | 'cut-lime'
  /** 캡컷 레시피 05 — 무테 클린 흰 글씨 */
  | 'cut-clean'
  /** 캡컷 레시피 01-2 — 흰 라운드 라벨 박스 */
  | 'cut-white-label'
  /** 캡컷 각진 박스 클린 — 모서리 반지름 0 흰 네모 + 좁은 자간(윤크림 레퍼런스) */
  | 'cut-square-box'
  /** 말풍선 자막 — 꼬리 달린 흰 말풍선 카드 + 밝은 글씨 */
  | 'cut-bubble'
  /** 제주 빈속 3D — 속을 비운 글자 + 흰 외곽선 + 깊은 그림자 */
  | 'hollow-3d'
  /** 네온 글로우 — 외곽선 없이 번지는 빛그림자만 */
  | 'glow-soft'
  /** 크로플(VLLO) 자막 스타일 — 말풍선· 투톤 · 네모 박스 · 폭발 배지 · 별표 */
  | 'crop-bubble'
  | 'crop-two-tone'
  | 'crop-two-tone-mint'
  | 'crop-box-pink'
  | 'crop-box-mint'
  | 'crop-box-black'
  | 'crop-box-white'
  | 'crop-burst'
  | 'crop-sparkle'
  /** 오뜨 캡컷 자막 세트(2026-12-16) — 형광연두·크림레몬·도트 배지·버건디 박스·마젠타·발레코어 */
  | 'ohtteu-lime-neon'
  | 'ohtteu-cream-label'
  | 'ohtteu-sky-dot'
  | 'ohtteu-burgundy-box'
  | 'ohtteu-magenta-outline'
  | 'ohtteu-ballet-pastel';
export type Aspect = 'original' | '9:16' | '1:1' | '16:9' | '4:5' | '3:4';
export type MaskMode = 'blur' | 'pixelate';
export type MaskShape = 'rect' | 'ellipse' | 'circle';

/** 자막·말풍선 박스의 꼬리 방향 — 없으면 꼬리 없음 */
export type BoxTail = 'none' | 'bottom' | 'bottom-left' | 'bottom-right';

export interface SubtitleStyle {
  preset: Preset;
  font: string;
  weight: string;
  fontSize: number;
  lineHeight: number;
  maxWidthPct: number;
  yPercent: number;
  color: string;
  accent: string;
  strokeColor: string;
  strokeWidth: number;
  boxColor: string;
  boxOpacity: number;
  boxRadius: number;
  boxPadX: number;
  boxPadY: number;
  shadow: number;
  wobble: number;
  highlightScale: number;
  letterSpacing: number;
  /** 글자를 채우지 않고 외곽선만 그린다(속이 빈 글자). 없으면 false. */
  hollow?: boolean;
  /** 네온 글로우 세기(0~1) — 외곽선 없이 같은 색 빛그림자가 번진다. 없으면 0. */
  glow?: number;
  /** 자막 박스에 꼬리를 달아 말풍선처럼 그린다. 없으면 'none'. */
  boxTail?: BoxTail;
  /** 박스 모양 — 크로플 자막(IMG_2787·C2DC5F65). 없으면 'rect'(지금까지의 둥근 네모). */
  boxShape?: 'rect' | 'pill' | 'burst';
  /** 줄마다 다른 글자색 — 투톤 자막. 없으면 color 하나. */
  lineColors?: string[];
  /** 줄마다 배경 박스 — 네모 박스 자막. 없으면 'none'. */
  lineBox?: 'none' | 'per-line';
  /** 줄별 박스 색(순서대로 돌려 쓴다) — 없으면 boxColor. */
  lineBoxColors?: string[];
  /** 줄별 박스 모서리(글자 크기 대비) — 0 이면 각진 네모. 없으면 boxRadius. */
  lineBoxRadius?: number;
  /** 블록 양열에 ✳ 별표 데코 — `* 문구 *` 크로플 감성. 없으면 false. */
  asterisk?: boolean;
}

export interface ProjectMeta {
  id: string;
  filename: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  hasAudio: boolean;
  frames: number;
  sizeBytes?: number;
  /** 브라우저에서 만든 객체 URL(blob:) — 서버 없이 로컬 파일을 재생한다. */
  srcUrl: string;
}

/**
 * 타임라인에 순서대로 이어 붙이는 영상 클립 하나.
 * `url` 은 blob: 객체 URL 이고, trimStart~trimEnd 구간만 편집본에 쓰인다.
 */
export interface VideoClip {
  id: string;
  url: string;
  name: string;
  /** 원본 파일 전체 길이(초) */
  duration: number;
  width: number;
  height: number;
  /** 원본 안에서 쓰기 시작하는 지점(초) */
  trimStart: number;
  /** 원본 안에서 쓰기를 끝내는 지점(초) */
  trimEnd: number;
  hasAudio: boolean;
  fps: number;
  sizeBytes?: number;
}

export interface TrackKeyframe {
  t: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PersonTrack {
  id: number;
  label: string;
  source: string;
  start: number;
  end: number;
  hits: number;
  samples: number;
  coverage: number;
  keyframes: TrackKeyframe[];
}

export interface ManualMask {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  start: number;
  end: number;
  mode?: MaskMode | null;
  shape?: MaskShape | null;
  strength?: number | null;
}

export interface TrackToggle {
  id: number;
  enabled: boolean;
}

export interface MaskState {
  enabled: boolean;
  mode: MaskMode;
  shape: MaskShape;
  strength: number;
  pad: number;
  tracks: TrackToggle[];
  manual: ManualMask[];
}

export interface SpeedLines {
  enabled: boolean;
  color: string;
  opacity: number;
  count: number;
  innerRadius: number;
  seed: number;
}

export type HookPreset =
  | 'reviewming'
  | 'vlog'
  | 'blackbox'
  | 'badge'
  | 'pastel-bars'
  | 'color-outline-badge'
  | 'torn-paper'
  | 'travel-bracket'
  /** 캡컷 자막 레시피 01~05 (2026-12-01 보라님이 보낸 스크린샷) */
  | 'cut-01'
  | 'cut-01b'
  | 'cut-02'
  | 'cut-03'
  | 'cut-04'
  | 'cut-05'
  /** 꼬리 달린 말풍선 태그 + 말풍선 카드 감성 */
  | 'cut-bubble'
  /** 제주 빈속 3D — 속이 빈 글자 */
  | 'cut-hollow'
  /** 네온 글로우 — 번지는 빛그림자 */
  | 'cut-glow'
  /** 크리에이터 민트 박스 — 민트 빅타이틀 + 검정 테두리 흰 라벨 */
  | 'cut-mint'
  /** 크리에이터 민트 박스 — 번호 칸 + 제목 칸 헤더 + 진행 바 */
  | 'cut-mint-number'
  /** 크로플(VLLO) 라벨·배지 — IMG_2787의 색·모양을 그대로 */
  | 'crop-label-magenta'
  | 'crop-label-lime'
  | 'crop-label-butter'
  | 'crop-label-black'
  | 'crop-label-white'
  | 'crop-label-burgundy'
  | 'crop-capsule'
  | 'crop-burst-badge'
  | 'crop-asterisk'
  /** 오뜨 캡컷 자막 세트(2026-12-16) — 드라이브 `[오뜨] 캡컷 자막 세트 공유` */
  | 'ohtteu-y2k-walk'
  | 'ohtteu-cafe-dot'
  | 'ohtteu-tokyo-emoji'
  | 'ohtteu-kitsch-burgundy'
  | 'ohtteu-neon-pink'
  | 'ohtteu-ballet-pastel'
  | 'plain';

/** 줄 배경 바 모양 — 둥근 형광펜 바 / 찢어진 종이 조각 */
export type BarShape = 'rounded' | 'torn';

/** 제목 위에 얹는 기울어진 태그 — 형광펜 태그·흰 라벨 박스 */
export interface HookTag {
  text: string;
  /** 배경색. 'none' 이면 배경 없이 글자만 */
  background: string;
  color: string;
  /** 기울기(도). 레시피 01 은 -4° */
  rotate: number;
  /** 제목 블록 위로 띄우는 거리(본문 글자 크기 대비) */
  gap: number;
  /** 본문 글자 크기 대비 배율 */
  scale: number;
  /** 태그 글꼴 id — 없으면 본문 글꼴 */
  font?: string;
  /** 모서리 둥글기(글자 크기 대비) */
  radius?: number;
  strokeColor?: string;
  strokeWidth?: number;
  /** 태그를 말풍선처럼 — 아래 꼬리를 달아 붙인 스티커 느낌으로 그린다. 없으면 'none'. */
  tail?: 'none' | 'bottom' | 'bottom-left' | 'bottom-right';
  /** 박스 모양 — 크로플 라벨(IMG_2787). 없으면 각진 네모(기존 라운드와 같음). */
  shape?: 'square' | 'pill' | 'burst' | 'asterisk';
  /** 박스 테두리 — 크리에이터 민트 박스의 얇은 검정 테두리 */
  borderColor?: string;
  borderWidth?: number;
  /** 가로 이동(프레임 폭 대비) — 레퍼런스처럼 라벨을 왼쪽으로 붙일 때. 없으면 0 */
  offsetX?: number;
}

/**
 * 번호 칸 + 제목 칸 2단 헤더 — 크리에이터 민트 박스 템플릿(레퍼런스 `IMG_2453`).
 * 왼쪽 민트 정사각 칸에 번호, 오른쪽 흰 직사각 칸에 제목이 검정 테두리로 맞붙는다.
 */
export interface MintHeader {
  /** 왼쪽 칸 번호 (01) */
  number: string;
  /** 왼쪽 칸 바탕색 */
  accent: string;
  /** 오른쪽 칸 바탕색 */
  fill: string;
  /** 글자색 */
  ink: string;
  /** 테두리색 */
  border: string;
  /** 헤더 높이(글자 크기 대비 배율) */
  height: number;
  /** 왼쪽 칸 너비(헤더 높이 대비 배율) — 1 이면 정사각 */
  cell: number;
  /** 헤더 아래 민트 진행 바 두께(글자 크기 대비) — 0 이면 없음 */
  bar: number;
}

/** 3D 레이어드 그림자 — 레시피 02 의 파스텔 입체 */
export interface HookExtrude {
  /** 아래·오른쪽으로 쌓는 거리(글자 크기 대비) */
  depth: number;
  color: string;
  /** 두 번째 겹 색(있으면 조금 더 멀리 깔린다) */
  color2?: string;
  /** 바닥 그림자 세기(0~1) — 겹 아래로 번지는 진한 그림자. 없으면 안 그린다 */
  shadow?: number;
}

/** 아치형 장식 문구 — 레시피 02 상단의 곡선 문구 */
export interface HookArcText {
  text: string;
  color: string;
  /** 본문 글자 크기 대비 배율 */
  size: number;
  /** 곡률(0.05~0.8). 클수록 둥글게 휜다 */
  curve: number;
  /** 제목 블록 위로 띄우는 거리(본문 글자 크기 대비) */
  gap: number;
  strokeColor?: string;
  strokeWidth?: number;
}

/** 제목 전체를 감싸는 말풍선 카드 — 꼬리를 달아 붙인 스티커처럼 그린다 */
export interface HookBubbleTitle {
  fill: string;
  /** 그 말풍선 안 글자색 — 줄 색을 따로 지정하지 않았을 때 쓴다 */
  text: string;
  tail: 'none' | 'bottom' | 'bottom-left' | 'bottom-right';
  /** 글자 크기 대비 가로·세로 여백 */
  padX: number;
  padY: number;
  /** 모서리 둥글기(글자 크기 대비) */
  radius: number;
}

/**
 * 회전한 흰 원형 이모지 스티커 — 2026-12-16 오뜨 캡컷 자막 세트의 ✈️ · 😇 · 🛍️ · 👚 데코.
 * 캡컷은 흰 원(둥글기 1.0)에 이모지를 얹어 12~18° 돌려 사진 옆에 붙였다.
 */
export interface HookEmoji {
  /** 이모지 글자(1~2자, 예: ✈️) */
  text: string;
  /** 원 중심 x — 프레임 폭 대비(0~1) */
  x: number;
  /** 원 중심 y — 프레임 높이 대비(0~1) */
  y: number;
  /** 기울기(도) */
  rotate: number;
  /** 원 지름 — 제목 글자 크기 대비 배율 */
  scale: number;
  /** 원 테두리 색 — 'none' 이면 테두리 없이 흰 원만 */
  border: string;
  /** 테두리 두께 — 제목 글자 크기 대비 배율 */
  borderWidth: number;
}

/**
 * 후킹 타이틀 장식(레퍼런스 템플릿 반영).
 * 캔버스와 내보내기가 같은 값을 보도록 순수 데이터로만 둔다.
 */
export interface HookDecor {
  /** 줄마다 색이 다른 배경 바 */
  bars: boolean;
  barShape: BarShape;
  /** 줄 순서대로 돌려 쓰는 바 색 (#RRGGBB) */
  barColors: string[];
  barOpacity: number;
  barRadius: number;
  barPadX: number;
  barPadY: number;
  /** 마지막 줄을 검정/컬러 라벨 박스로 */
  labelBox: boolean;
  labelBoxColor: string;
  labelBoxTextColor: string;
  /** 종이 바에 옅은 그림자 */
  paperShadow: boolean;
  /** 제목 위 태그(형광펜·라벨 박스) */
  tag?: HookTag | null;
  /** 줄별 채우기 색 — 없으면 color/accent */
  lineColors?: string[];
  /** 줄별 외곽선 색 — 없으면 strokeColor */
  lineStrokeColors?: string[];
  /** 줄별 폰트 id — 없으면 hook.font */
  lineFonts?: string[];
  /** 줄별 글자 크기 배율 — 없으면 1 */
  lineSizes?: number[];
  /** 줄별 가로 정렬 — 기준점은 lineOffsets 로 옮긴다 */
  lineAlign?: ('center' | 'left' | 'right')[];
  /** 줄별 가로 이동(프레임 폭 대비) */
  lineOffsets?: number[];
  /** 줄별 세로 이동(프레임 높이 대비) */
  lineOffsetsY?: number[];
  /** 줄별 회전(도) */
  lineRotate?: number[];
  /** 3D 레이어드 그림자 */
  extrude?: HookExtrude | null;
  /** 아치형 장식 문구 */
  arcText?: HookArcText | null;
  /** 별 장식(레시피 04) */
  sparkles?: boolean;
  /** 글자 뒤 부드러운 그림자(0~1) */
  textShadow?: number;
  /** 글자 뒤 그림자 색 — 없으면 검정. 오뜨 키치 명조의 버건디 그림자에 쓴다. */
  textShadowColor?: string;
  /** 회전한 흰 원형 이모지 데코(오뜨 도쿄·잘산템) — 없으면 안 그린다 */
  emoji?: HookEmoji | null;
  /** 제목 전체를 감싸는 말풍선 카드 — 없으면 안 그린다 */
  bubbleTitle?: HookBubbleTitle | null;
  /** 제목 아래 붙는 라벨 박스(민트 박스 템플릿의 하단 '프롬프트 공개') */
  footTag?: HookTag | null;
  /** 번호 칸 + 제목 칸 2단 헤더 — 있으면 제목을 이 헤더 안에 그린다 */
  mintHeader?: MintHeader | null;
}

/** 릴스 상단 후킹 타이틀(오프닝/고정 헤드라인) */
export interface HookTitle {
  enabled: boolean;
  preset: HookPreset;
  subtext: string;
  title: string;
  start: number | null;
  end: number | null;
  yPercent: number;
  fontSize: number;
  subSize: number;
  color: string;
  accent: string;
  accentLine: number;
  strokeColor: string;
  strokeWidth: number;
  boxColor: string;
  boxOpacity: number;
  boxRadius: number;
  /** 제목을 감싸는 박스 모양 — 크로플 라벨(각진·캡슐·폭발). 없으면 'rect'. */
  boxShape?: 'rect' | 'pill' | 'burst';
  pillColor: string;
  pillOpacity: number;
  subColor: string;
  skew: number;
  font: string;
  weight: string;
  lineHeight: number;
  speedLines: SpeedLines;
  /** 글자를 채우지 않고 외곽선만(빈속 3D). 없으면 false. */
  hollow?: boolean;
  /** 네온 글로우 세기(0~1). 없으면 0. */
  glow?: number;
  /** 레퍼런스 장식(바·라벨 박스). 없으면 장식 없음으로 본다. */
  decor?: HookDecor;
}

/** 사진 스티커(PiP) 테두리 스타일 */
export type StickerFrame = 'none' | 'dashed' | 'polaroid' | 'rounded';

/** 영상 위에 얹는 추가 이미지 — 위치·크기·회전·테두리 */
export interface ImageSticker {
  id: string;
  name: string;
  /** blob: 또는 data: URL */
  src: string;
  /** 출력 캔버스 기준 중심 좌표(0~1) */
  x: number;
  y: number;
  /** 출력 캔버스 너비 대비 크기(0~1) */
  width: number;
  /** 기울기(도) */
  rotation: number;
  frame: StickerFrame;
  frameColor: string;
  opacity: number;
  /** 0~90 (어둡게 %) — 사진 위에 검은 오버레이를 얹어 밝기를 낮춘다. 없으면 0 */
  dim?: number;
  /** 표시 구간(편집본 기준 초). null 이면 전체 */
  start: number | null;
  end: number | null;
  enabled: boolean;
}

/** 카메라 뷰파인더 프레임 (Auto · HDR Off + 3×3 그리드 + 셔터) */
export interface ViewfinderOverlay {
  enabled: boolean;
  topLeft: string;
  topRight: string;
  bottomLabels: string;
  color: string;
  opacity: number;
  bandOpacity: number;
}

/** 날짜 스탬프 카드 (view of today / SUN / 22) */
export interface DateCardOverlay {
  enabled: boolean;
  eyebrow: string;
  weekday: string;
  day: string;
  monthYear: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

/** 여행 장소 카드 위젯 (장소명·별점·소요시간) */
export interface PlaceCardOverlay {
  enabled: boolean;
  title: string;
  rating: number;
  reviews: string;
  duration: string;
  status: string;
  x: number;
  y: number;
  scale: number;
  accent: string;
}

/** 브라우저 창 프레임 — 맥북 상단 바·신호등·주소창·둥근 테두리 */export interface BrowserFrameOverlay {
  enabled: boolean;
  /** 주소창에 적히는 문구(빈칸이면 주소창만) */
  url: string;
  /** 밝은 창 / 어두운 창 */
  tone: 'light' | 'dark';
  /** 창 모서리 둥글기(출력 캔버스 짧은 변 대비 0~0.12) */
  radius: number;
  opacity: number;
}

/** 레트로 픽셀 프레임 — 네 모서리 도트 + 굵은 픽셀 테두리 */
export interface PixelFrameOverlay {
  enabled: boolean;
  color: string;
  /** 테두리 두께(출력 캔버스 짧은 변 대비 0~0.1) */
  thickness: number;
  /** 네 모서리 도트 */
  dots: boolean;
}

/**
 * 진행 바 — 크리에이터 민트 박스 템플릿의 하단 민트 바.
 * 영상이 흘러간 만큼 채워진다.
 */
export interface ProgressBarOverlay {
  enabled: boolean;
  /** 찬 부분 색 */
  color: string;
  /** 바닥 색 — 'none' 이면 안 보인다 */
  track: string;
  /** 두께(출력 캔버스 짧은 변 대비 0.005~0.06) */
  thickness: number;
  /** 검정 얇은 테두리 */
  border: boolean;
  /** 바 끝에 붙는 문구 — 'none' 이면 없음, 'percent' 면 43% 처럼 */
  label: 'none' | 'percent';
}

export interface OverlayState {
  viewfinder: ViewfinderOverlay;
  dateCard: DateCardOverlay;
  placeCard: PlaceCardOverlay;
  /** 브라우저 창 장식 — 없으면(옛 저장본) 기본값 */
  browserFrame?: BrowserFrameOverlay;
  /** 레트로 픽셀 테두리 — 없으면(옛 저장본) 기본값 */
  pixelFrame?: PixelFrameOverlay;
  /** 하단 진행 바 — 없으면(옛 저장본) 기본값(꺼짐) */
  progressBar?: ProgressBarOverlay;
}

/* ---------------------------------------------------------------- 말풍선 스티커 */

/** 말풍선 모양 6종 — 카드뉴스 스튜디오에서 옮긴 디자인 */
export type BubbleShapeKind = 'imessage' | 'comic' | 'handdrawn' | 'glass' | 'cloud' | 'burst';
/**
 * 말풍선 색 18종 — 기본 9색 + 크로플(VLLO) 유광 그라데이션 7색 + 얇은 테두리 2색.
 */
export type BubbleColorId =
  | 'white'
  | 'yellow'
  | 'pink'
  | 'lime'
  | 'black'
  | 'sky'
  | 'coral'
  | 'blue'
  | 'kakao'
  | 'grad-sky'
  | 'grad-pink'
  | 'grad-mint'
  | 'grad-lavender'
  | 'grad-lime'
  | 'grad-silver'
  | 'grad-charcoal'
  | 'outline-white'
  | 'outline-ink';
/** 말풍선 꼬리 방향 9종 */
export type BubbleTailId =
  | 'none'
  | 'bottom'
  | 'bottom-left'
  | 'bottom-right'
  | 'top'
  | 'top-left'
  | 'top-right'
  | 'left'
  | 'right';

/**
 * 영상 위에 얹는 말풍선 스티커 — 카드뉴스의 `BubbleSticker` 를 영상 시간축에 맞춘 것.
 * 좌표는 출력 캔버스 대비 말풍선 **중심** 비율(0~1)이라 비율을 바꿔도 같은 자리에 남는다.
 */
export interface BubbleStickerDoc {
  id: string;
  text: string;
  /** 말풍선 중심 x — 출력 캔버스 폭 대비 0~1 */
  x: number;
  /** 말풍선 중심 y — 출력 캔버스 높이 대비 0~1 */
  y: number;
  /** 글자 크기 — 출력 높이 대비 % (TextDoc.fontSize 와 같은 단위, 3~14) */
  size: number;
  style: BubbleColorId;
  /** 모양 — 없으면 `imessage` */
  shape?: BubbleShapeKind;
  tail: BubbleTailId;
  /** 기울기(도) — -45~45 */
  rotate: number;
  /** 글꼴 id — 없으면 pretendard */
  font?: string;
  /** 굵기 — 없으면 bold */
  weight?: string;
  /** 표시 구간(편집본 기준 초). null 이면 전체 */
  start: number | null;
  end: number | null;
  enabled?: boolean;
}

export interface SubtitleState {
  enabled: boolean;
  cues: Cue[];
  style: SubtitleStyle;
}

/**
 * 오디오 레이어(BGM·효과음). 영상과 별개로 타임라인 위에 얹혀
 * 미리보기와 내보내기에서 원본 영상 소리와 함께 믹싱된다.
 */
export interface AudioLayer {
  id: string;
  name: string;
  /** blob: URL — 기기 안에서만 쓰인다 */
  src: string;
  /** 오디오 파일 전체 길이(초) */
  duration: number;
  /** 편집본(트림 기준) 타임라인에서 재생을 시작하는 초 */
  start: number;
  /** 오디오 파일 안에서 재생을 시작할 지점(초) */
  offset: number;
  /** 타임라인에 놓이는 클립 길이(초) */
  length: number;
  /** 0~1 */
  volume: number;
  muted: boolean;
  enabled: boolean;
}

export interface EditSpec {
  trim: { start: number; end: number };
  aspect: Aspect;
  subtitles: { enabled: boolean; cues: Cue[]; style: SubtitleStyle };
  hook: HookTitle;
  /** 사진 스티커(최대 3장) — 영상·자막 사이에 합성된다 */
  stickers: ImageSticker[];
  /** 뷰파인더·날짜 카드·장소 카드 위젯 */
  overlays: OverlayState;
  masks: {
    enabled: boolean;
    mode: MaskMode;
    shape: MaskShape;
    strength: number;
    pad: number;
    tracks: TrackToggle[];
    manual: ManualMask[];
  };
}

export interface FontFamily {
  id: string;
  name: string;
  /** CSS·캔버스에서 쓰는 실제 패밀리 이름 — 카드뉴스 저장본과 공유한다. */
  family: string;
  category: string;
  description: string;
  sample: string;
  defaultWeight: string;
  weights: string[];
  files: Record<string, string>;
}

export interface Job<T = unknown> {
  id: string;
  kind: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'canceled';
  progress: number;
  message: string;
  result: T | null;
  error: string | null;
}

export interface RenderResult {
  width: number;
  height: number;
  frames: number;
  fps: number;
  duration: number;
  elapsedSec: number;
  hasAudio: boolean;
  sizeBytes: number;
  downloadUrl: string;
  playUrl: string;
  fileName: string;
}

/** 브라우저(MediaRecorder)에서 바로 만든 결과물 */
export interface ExportResult {
  width: number;
  height: number;
  duration: number;
  elapsedSec: number;
  hasAudio: boolean;
  sizeBytes: number;
  /** blob: 객체 URL — 재생·다운로드 공용 */
  url: string;
  fileName: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

export interface TranscribeResult {
  cues: Cue[];
  segments: unknown[];
  language: string | null;
  trimStart: number;
}
