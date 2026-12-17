import type { Align, BubbleShapeKind, Card, CardLayoutPreset, CardPhoto, Deco, EmojiDeco, Ratio, ThemeStyle } from './types';

export const CANVAS_W = 1080;

export const RATIO_H: Record<Ratio, number> = { '4:5': 1350, '1:1': 1080, '9:16': 1920 };
export const RATIOS: Ratio[] = ['4:5', '1:1', '9:16'];
export const RATIO_LABEL: Record<Ratio, string> = {
  '4:5': '4:5 · 1080×1350',
  '1:1': '1:1 · 1080×1080',
  '9:16': '9:16 · 1080×1920',
};

export const LAYOUT_PRESET_LABEL: Record<CardLayoutPreset, string> = {
  classic: '기본 중앙형',
  magazine: '하단 매거진형',
  'badge-list': '배지 리스트형',
  quote: '인용구 강조형',
  split: '상하 분할형',
  'big-cover': '빅타이틀 표지형',
  'top-hero': '상단 히어로형',
  diagonal: '대각선 자막형',
  mint: '민트 넘버링 박스형',
  feedback: '다크 피드백 캡처형',
};

export interface LaidRun {
  text: string;
  hl: boolean;
  x: number;
  w: number;
}

export interface LaidLine {
  runs: LaidRun[];
  w: number;
  y: number;
  h: number;
  blank: boolean;
}

export interface TextBlock {
  x: number;
  /** 줄바꿈에 쓴 최대 폭 (서브 태그를 글자 덩어리 가운데에 맞출 때 쓴다) */
  maxW: number;
  lines: LaidLine[];
  size: number;
  family: string;
  weight: number;
  ls: number;
  color: string;
  align: Align;
  height: number;
  top: number;
  stroke: { color: string; width: number } | null;
  /** offsetX/offsetY 를 주지 않으면 0 / 글자 크기의 5% */
  shadow: { color: string; blur: number; offsetX?: number; offsetY?: number } | null;
  /** 글자 덩어리 회전(도). 없으면 0 — 블록 중심을 축으로 돌린다. */
  rotate?: number;
  /** 참이면 채우지 않고 외곽선만(대괄호 강조 글자는 예외). 없으면 false. */
  hollow?: boolean;
  /**
   * 하이라이트(`[강조]`) 그리기 방식 — 없으면 `box`(통짜 네모 박스).
   * `bold` 는 박스 없이 강조 구간만 굵은 글씨로 그린다(살구언니 피드백형 하단 설명).
   */
  hlStyle?: 'box' | 'bold';
  /** `hlStyle: 'bold'` 일 때 강조 글자색 — 없으면 테마의 accentText. */
  hlColor?: string;
  /** `hlStyle: 'bold'` 일 때 강조 글자 굵기 — 없으면 블록 굵기. */
  hlWeight?: number;
}

export interface RectGradient {
  from: string;
  to: string;
  angle: number;
}

export interface RectShape {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  fill?: string;
  /** 있으면 fill 대신 사각형 영역에 이 선형 그라데이션을 칠한다(스크림용) */
  grad?: RectGradient;
  stroke?: string;
  lw?: number;
  /** 0~1 투명도. 없으면 1. */
  opacity?: number;
}

export interface EllipseShape {
  x: number;
  y: number;
  rx: number;
  ry: number;
  fill: string;
  stroke?: string;
  lw?: number;
  opacity?: number;
}

/**
 * 말풍선 모양 — 몸통 사각형(+둥글기 `r`)과, 있으면 꼬리.
 * 꼬리 좌표는 **몸통 기준 상대값**이고 방향과 상관없이 같은 약속을 쓴다:
 * - `x` 는 꼬리가 달린 변을 따라 잰 밑변 시작점 (아래/위 변이면 왼쪽부터, 좌우 변이면 위쪽부터)
 * - `w` 는 밑변 폭, `h` 는 몸통 밖으로 나간 꼬리 길이
 * 그리는 쪽(`render.ts`)이 변의 방향에 맞춰 회전·반전해 한 개의 패스로 몸통과 꼬리를 잇는다.
 */
export interface BubbleShape extends RectShape {
  /** 디자인. 없으면 `imessage`. */
  variant?: BubbleShapeKind;
  tail?: { x: number; w: number; h: number; side?: 'bottom' | 'top' | 'left' | 'right' };
  /** 모양이 사각형 밖으로 더 나가는 거리(px) — 만화 외침의 뾰족이·구름 몽글이 여백 계산용. 없으면 0. */
  pad?: number;
  /** 손그림 흔들림 시드 — 같은 말풍선이 늘 같은 모양으로 그려지게 한다. */
  seed?: number;
  /** 유광 그라데이션 두 색 — 있으면 fill 대신 칠한다(크로플 말풍선).
   *  (`RectShape.grad` 는 스크림용 객체라 이름을 달리 쓴다) */
  bubbleGrad?: [string, string];
  /** 테두리 두께 배율 — 얇은 테두리형은 2 안팎. */
  strokeScale?: number;
}

/** 카드 위에 얹는 말풍선 스티커 (그리기용 좌표가 계산된 상태) */
export interface StickerDraw {
  id: string;
  bubble: BubbleShape;
  text: TextBlock;
  /** 회전 각도(도) */
  rotate: number;
  /** 회전 중심 */
  cx: number;
  cy: number;
}

export interface Chip {
  text: string;
  /** 텍스트 정렬 기준점 */
  x: number;
  y: number;
  size: number;
  weight: number;
  family: string;
  color: string;
  align: Align;
  opacity?: number;
  bg?: {
    color: string;
    radius: number;
    padX: number;
    padY: number;
    tail?: { side: 'left' | 'center' | 'right'; h: number };
    /** 바탕 모양 — 각진 네모 / 알약 / 폭발 배지 / 별표 데코 (크로플 라벨) */
    shape?: 'square' | 'pill' | 'burst' | 'asterisk';
  };
  /** 도(°). 캡컷식 기울인 형광펜 태그에 쓴다. */
  rotate?: number;
}

export interface PhotoDraw {
  src: string;
  scale: number;
  offsetX: number;
  offsetY: number;
  dim: number;
  blur: number;
}

export interface CardLayout {
  w: number;
  h: number;
  deco: Deco;
  accent: string;
  accentText: string;
  /** 하이라이트(`[강조]`) 박스 별도 override — 없으면 accent/accentText 를 쓴다 */
  hlFill?: string;
  hlText?: string;
  hlRadius?: number;
  /** 이 카드에 실제로 그린 도형·테두리 레이어(선택·이동용으로 레이아웃 결과에 함께 담는다) */
  shapes?: import('./types').CardShape[];
  bg: { type: 'solid' | 'gradient'; solid: string; from: string; to: string; angle: number };
  photo: PhotoDraw | null;
  rects: RectShape[];
  ellipses: EllipseShape[];
  bubbles: BubbleShape[];
  blocks: TextBlock[];
  chips: Chip[];
  /** 말풍선 스티커 — 글자·장식 위에 마지막으로 그린다 */
  stickers: StickerDraw[];
  /** 사진 스티커(PiP) — 배경 위, 글자 아래에 그린다 */
  photoStickers: CardPhoto[];
  /** 하단 진행 바 — 민트 박스 테마에서 장이 넘어간 만큼 채운다 */
  progress: { value: number; color: string; track: string; border: boolean } | null;
  /** 감성 위젯(켜진 것만) — 없으면 안 그린다 */
  widgets: { viewfinder: boolean; dateCard: boolean; placeCard: boolean } | null;
  /** 회전한 흰 원형 이모지 배지 — 없으면 안 그린다 */
  emoji?: EmojiDeco | null;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Token {
  text: string;
  hl: boolean;
  space: boolean;
}

export interface BlockOpts {
  size: number;
  family: string;
  weight: number;
  ls: number;
  lineHeight: number;
  color: string;
  align: Align;
  hlOn: boolean;
  maxW: number;
  stroke: { color: string; width: number } | null;
  shadow: { color: string; blur: number; offsetX?: number; offsetY?: number } | null;
  rotate?: number;
  hollow?: boolean;
  /** 하이라이트 그리기 방식 — 없으면 `box`(통짜 네모 박스), `bold` 는 굵은 글씨 강조. */
  hlStyle?: 'box' | 'bold';
  /** `hlStyle: 'bold'` 일 때 강조 글자색 */
  hlColor?: string;
  /** `hlStyle: 'bold'` 일 때 강조 글자 굵기 */
  hlWeight?: number;
  /**
   * 글자 크기 자동 맞춤 — 참이면 넘쳐도 줄이지 않고 사용자가 고른 크기를 그대로 쓴다.
   * (`CardStyle.fit === 'fixed'`)
   */
  fixed?: boolean;
}

export interface Ctx {
  card: Card;
  st: ThemeStyle;
  frame: Box;
  H: number;
  hlOn: boolean;
  /** 배경이 사진인가 */
  photo: boolean;
  /** 전체 장 수 (민트 박스 진행 바) */
  total: number;
}

export interface Placed {
  blocks: TextBlock[];
  rects: RectShape[];
  bubbles?: BubbleShape[];
  chips: Chip[];
  /** 사진 스티커를 레이아웃이 직접 자리에 맞춰 돌려줄 때(살구언니 피드백형) — 없으면 카드 값 그대로. */
  photos?: CardPhoto[];
}
