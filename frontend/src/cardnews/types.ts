export type Role = 'cover' | 'body' | 'ending';
export type Align = 'left' | 'center' | 'right';
export type Ratio = '4:5' | '1:1' | '9:16';
export type BgType = 'solid' | 'gradient' | 'photo';

/**
 * 한 장의 글 배치 방식(레이아웃 프리셋).
 * (raster 결과물인 `CardLayout` 은 `src/layout.ts` 에 있고, 이쪽은 사용자가 고르는 값이다.)
 */
export type CardLayoutPreset =
  | 'classic'
  | 'magazine'
  | 'badge-list'
  | 'quote'
  | 'split'
  | 'big-cover'
  | 'top-hero'
  | 'diagonal'
  /** 크리에이터 민트 박스 — 표지 민트 빅타이틀 / 본문 번호 헤더 + 진행 바 */
  | 'mint'
  /** 살구언니(@salguunni) 다크 피드백 캡처 — 핑크 헤드라인 + 흰/핑크 네모 라벨 + 가운데 스크린샷 */
  | 'feedback';
export const CARD_LAYOUTS: CardLayoutPreset[] = [
  'classic',
  'magazine',
  'badge-list',
  'quote',
  'split',
  'big-cover',
  'top-hero',
  'diagonal',
  'mint',
  'feedback',
];
export const DEFAULT_LAYOUT: CardLayoutPreset = 'classic';

/**
 * 제목 위에 얹는 캡컷 자막식 서브 태그 장식.
 * - `none`: 그리지 않음 (기본값 · 옛 저장본과 호환)
 * - `tilted-hl`: 형광펜 박스를 -4° 기울여 찍은 네온 태그
 * - `pill-white`: 흰색 라운드 캡슐 라벨 (글자는 어둡게)
 * - `speech-bubble`: 말풍선 태그
 * - `square-label`: 각진 네모 컬러 라벨 박스 (크로플 IMG_2787)
 * - `burst-label`: 폭발형 찌릿 배지 (크로플 IMG_2787)
 * - `asterisk`: `* 문구 *` 별표 데코 (크로플 IMG_2787)
 * - `lime-tag`: 8° 기울인 형광 라임 라벨 (오뜨 `망원동` 스타일)
 * - `dot-badge`: 파스텔하늘 박스 + 갈무리 도트 시간 배지 (오뜨 `14:23`)
 * - `burgundy-box`: 버건디 네모 박스 + 스카이 글자 (오뜨 `인생 렌즈 추천`)
 */
export type SubTagStyle =
  | 'none'
  | 'tilted-hl'
  | 'pill-white'
  | 'speech-bubble'
  | 'square-label'
  | 'burst-label'
  | 'asterisk'
  | 'lime-tag'
  | 'dot-badge'
  | 'burgundy-box';
export const SUB_TAG_STYLES: SubTagStyle[] = [
  'none',
  'tilted-hl',
  'pill-white',
  'speech-bubble',
  'square-label',
  'burst-label',
  'asterisk',
  'lime-tag',
  'dot-badge',
  'burgundy-box',
];
export const SUB_TAG_LABEL: Record<SubTagStyle, string> = {
  none: '없음',
  'tilted-hl': '형광펜 태그',
  'pill-white': '라벨 박스',
  'speech-bubble': '말풍선',
  'square-label': '각진 네모 라벨',
  'burst-label': '폭발 라벨',
  asterisk: '별표 데코',
  'lime-tag': '오뜨 라임 라벨',
  'dot-badge': '오뜨 도트 배지',
  'burgundy-box': '오뜨 버건디 박스',
};

/* ---------------------------------------------------------------- 말풍선 스티커 */

/** 말풍선 스티커 색 프리셋 — 기본 9색 + 크로플 유광 그라데이션 7색 + 얇은 테두리 2색 */
export type BubbleStyle =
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
export const BUBBLE_STYLES: BubbleStyle[] = [
  'white',
  'yellow',
  'pink',
  'lime',
  'black',
  'sky',
  'coral',
  'blue',
  'kakao',
  'grad-sky',
  'grad-pink',
  'grad-mint',
  'grad-lavender',
  'grad-lime',
  'grad-silver',
  'grad-charcoal',
  'outline-white',
  'outline-ink',
];
export const BUBBLE_STYLE_LABEL: Record<BubbleStyle, string> = {
  white: '화이트',
  yellow: '옐로우',
  pink: '핑크',
  lime: '라임',
  black: '블랙',
  sky: '스카이',
  coral: '코랄',
  blue: '아이 블루',
  kakao: '카톡 옐로우',
  'grad-sky': '하늘 그라데이션',
  'grad-pink': '핑크 그라데이션',
  'grad-mint': '민트 그라데이션',
  'grad-lavender': '라벤더 그라데이션',
  'grad-lime': '라임 그라데이션',
  'grad-silver': '실버 화이트',
  'grad-charcoal': '차콜 그라데이션',
  'outline-white': '테두리 화이트',
  'outline-ink': '테두리 차콜',
};

/**
 * 말풍선 스티커 디자인(모양). 없으면 `imessage` — 옛 저장본도 새 기본 모양으로 그려진다.
 * ① `imessage` iMessage·카톡 캡슐
 * ② `comic` 예능·웹툰 팝 아웃라인(몸통+꼬리 한 패스, 솔리드 오프셋 그림자)
 * ③ `handdrawn` 손그림 다이어리(불규칙 외곽선 + 이중 펜선)
 * ④ `glass` 글래스·반투명 매거진
 * ⑤ `cloud` 만화 생각 구름(몽글몽글 + 작은 원 꼬리)
 * ⑥ `burst` 만화 외침·강조 팡
 */
export type BubbleShapeKind = 'imessage' | 'comic' | 'handdrawn' | 'glass' | 'cloud' | 'burst';
export const BUBBLE_SHAPES: BubbleShapeKind[] = ['imessage', 'comic', 'handdrawn', 'glass', 'cloud', 'burst'];
export const DEFAULT_BUBBLE_SHAPE: BubbleShapeKind = 'imessage';
export const BUBBLE_SHAPE_LABEL: Record<BubbleShapeKind, string> = {
  imessage: '아이메시지',
  comic: '만화 팝',
  handdrawn: '손그림',
  glass: '글래스',
  cloud: '만화 구름',
  burst: '만화 외침',
};
export const BUBBLE_SHAPE_HINT: Record<BubbleShapeKind, string> = {
  imessage: '카톡처럼 둥근 캡슐 + 부드러운 그림자',
  comic: '두꺼운 검정 외곽선 + 통 그림자 (예능 감성)',
  handdrawn: '삐뚤빼뚤 펜선 두 줄 (다이어리 감성)',
  glass: '반투명 유리 + 밝은 테두리 (사진 위에)',
  cloud: '생각 구름 + 동그란 꼬리 3개',
  burst: '뾰족뾰족 외침 팡!',
};

/** 말풍선 꼬리 방향 — 꼬리는 몸통 바깥으로 튀어나온다. */
export type BubbleTail =
  | 'none'
  | 'bottom'
  | 'bottom-left'
  | 'bottom-right'
  | 'top'
  | 'top-left'
  | 'top-right'
  | 'left'
  | 'right';
export const BUBBLE_TAILS: BubbleTail[] = [
  'none',
  'bottom',
  'bottom-left',
  'bottom-right',
  'top',
  'top-left',
  'top-right',
  'left',
  'right',
];
export const BUBBLE_TAIL_LABEL: Record<BubbleTail, string> = {
  none: '없음',
  bottom: '아래',
  'bottom-left': '아래 왼쪽',
  'bottom-right': '아래 오른쪽',
  top: '위',
  'top-left': '위 왼쪽',
  'top-right': '위 오른쪽',
  left: '왼쪽',
  right: '오른쪽',
};

/**
 * 카드 위에 얹는 말풍선 스티커 한 개.
 * 좌표는 캔버스 대비 **말풍선 중심의 비율(%)** 이라 비율(4:5·1:1·9:16)을 바꿔도 같은 자리에 남는다.
 */
export interface BubbleSticker {
  id: string;
  text: string;
  /** 말풍선 중심 x — 캔버스 폭 대비 % (0~100) */
  x: number;
  /** 말풍선 중심 y — 캔버스 높이 대비 % (0~100) */
  y: number;
  /** 글자 크기 px @1080 (18~96) */
  size: number;
  style: BubbleStyle;
  /** 말풍선 디자인. 없으면(옛 저장본) `imessage`. */
  shape?: BubbleShapeKind;
  tail: BubbleTail;
  /** 기울기 도(°) — 시계방향 양수, -24~24 */
  rotate: number;
  /** 글자 굵기 — 없으면 700 */
  weight?: number;
  /** 글자 폰트 family — 없으면 'Pretendard' */
  font?: string;
}

export type GridPos =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'mid-left'
  | 'mid-center'
  | 'mid-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface PhotoAdjust {
  /** data URL (없으면 배경 사진 없음) */
  src: string;
  /** 100 = 폭을 꽉 채우는 기본 크기 */
  scale: number;
  /** -50 ~ 50 (%) */
  offsetX: number;
  offsetY: number;
  /** 0 ~ 90 (어둡게) */
  dim: number;
  /** 0 ~ 12 (px, 1080 기준) */
  blur: number;
}

export interface CardStyle {
  titleFont: string;
  bodyFont: string;
  titleWeight: number;
  bodyWeight: number;
  titleSize: number;
  bodySize: number;
  titleLineHeight: number;
  bodyLineHeight: number;
  titleLetterSpacing: number;
  bodyLetterSpacing: number;
  textColor: string;
  subColor: string;
  accent: string;
  accentText: string;
  align: Align;
  outline: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  shadowColor: string;
  shadowBlur: number;
  bgType: BgType;
  bgSolid: string;
  gradFrom: string;
  gradTo: string;
  gradAngle: number;
  paddingX: number;
  photo: PhotoAdjust | null;
  /** 글 배치 프리셋. 없으면(옛 저장본·직접 주입한 문서) 'classic'. */
  layout?: CardLayoutPreset;
  /** 제목 위 서브 태그 장식. 없으면 'none'. */
  subTagStyle?: SubTagStyle;
  /** 서브 태그 문구. 비면 워터마크 계정 → 역할 라벨 순으로 자동 채운다. */
  subTagText?: string;
  /** 그림자 좌우 오프셋 (px @1080). 없으면 0. */
  shadowOffsetX?: number;
  /** 그림자 위아래 오프셋 (px @1080). 없으면 글자 크기의 5%. */
  shadowOffsetY?: number;
  /** 본문 글자를 말풍선 카드로 감싸 그린다. 없으면 false. */
  bubbleBody?: boolean;
  /** 제목 기울기(도). 없으면 0. (캡컷 레시피 03·04 같은 비스듬한 제목) */
  titleRotate?: number;
  /** 글자를 채우지 않고 외곽선만 그린다(속이 빈 글자). 없으면 false. */
  hollow?: boolean;
  /** 서브 태그 글꼴 family. 없으면 'Pretendard'. */
  subTagFont?: string;
  /**
   * 글자 크기 자동 맞춤. 없으면 'auto'.
   * - `auto`: 글자가 카드 밖으로 넘치면 줄이고, 여백이 크면 조금 키운다(테마 초안 느낌).
   * - `fixed`: 사용자가 고른 크기 그대로 — 늘리지도 줄이지도 않는다.
   */
  fit?: TextFit;
  /** 글자 덩어리 세로 위치 미세조정 (px @1080, -220~220). 없으면 0. */
  textOffsetY?: number;
  /** 회전한 흰 원형 이모지 데코 — 오뜨 도쿄·잘산템의 ✈️ · 🛍️. 없으면 안 그린다. */
  emojiDeco?: EmojiDeco | null;
  /** 하이라이트(`[강조]`) 박스 채우기 색 override — 없으면 테마 accent. */
  hlFill?: string | null;
  /** 하이라이트 글자색 override — 없으면 테마 accentText. */
  hlText?: string | null;
  /** 하이라이트 박스 모서리 둥글기(px @1080). 없으면 0 = 각진 네모. */
  hlRadius?: number;
  /** 살구언니 다크 피드백 레이아웃 — 흰 네모 라벨 박스 배경색 override (없으면 #FFFFFF) */
  fbWhiteBox?: string | null;
  /** 살구언니 다크 피드백 — 흰 네모 라벨 박스 글자색 override (없으면 #141414) */
  fbWhiteText?: string | null;
  /** 살구언니 다크 피드백 — 핑크 네모 라벨 박스 배경색 override (없으면 accent) */
  fbPinkBox?: string | null;
  /** 살구언니 다크 피드백 — 핑크 네모 라벨 박스 글자색 override (없으면 accentText) */
  fbPinkText?: string | null;
  /** 살구언니 다크 피드백 — 라벨 박스 테두리 표시. 없으면 false. */
  fbBoxBorder?: boolean;
  /** 살구언니 다크 피드백 — 라벨 박스 테두리 색 override (없으면 textColor) */
  fbBoxBorderColor?: string | null;
  /** 살구언니 다크 피드백 — 라벨 박스 테두리 두께(px @1080). 없으면 4. */
  fbBoxBorderWidth?: number;
}

/**
 * 카드 위 회전한 흰 원형 이모지 배지 — 모두비 컷 후킹의 `HookEmoji` 와 같은 디자인.
 * 좌표는 캔버스 대비 중심 %, 크기는 px @1080이다.
 */
export interface EmojiDeco {
  text: string;
  /** 원 중심 x — 캔버스 폭 대비 % */
  x: number;
  /** 원 중심 y — 캔버스 높이 대비 % */
  y: number;
  /** 기울기(도) */
  rotate: number;
  /** 원 지름(px @1080) */
  size: number;
  /** 원 테두리 색 — 없으면 흰 원만 */
  border: string;
}

/** 글자 크기를 카드에 맞춰 자동으로 맞출지(`auto`) 그대로 쓸지(`fixed`) */
export type TextFit = 'auto' | 'fixed';

/** 사진 스티커(PiP) 프레임 — 모두비 컷과 같은 4종 */
export type PhotoStickerFrame = 'polaroid' | 'dashed' | 'rounded' | 'none';
export const PHOTO_FRAMES: PhotoStickerFrame[] = ['polaroid', 'dashed', 'rounded', 'none'];
export const PHOTO_FRAME_LABEL: Record<PhotoStickerFrame, string> = {
  polaroid: '폴라로이드',
  dashed: '점선',
  rounded: '둥근',
  none: '없음',
};
export const PHOTO_FRAME_HINT: Record<PhotoStickerFrame, string> = {
  polaroid: '흰 종이 테두리 + 그림자 (사진 붙인 느낌)',
  dashed: '점선 테두리 (캡처·설명 이미지)',
  rounded: '둥근 모서리 + 은은한 그림자 (블로그·인스타 캡처)',
  none: '테두리 없이 사진만',
};

/** 사진 크기(캔버스 폭 대비) — 12% ~ 90% */
export const PHOTO_WIDTH_MIN = 0.12;
export const PHOTO_WIDTH_MAX = 0.9;
/** 사진 기울기 한계(도) */
export const PHOTO_ROTATION_MAX = 24;

/** 카드 위에 얹는 사진 스티커 — 데이터 URL 과 위치(중심 %·폭 비율)만 저장한다. */
export interface CardPhoto {
  id: string;
  src: string;
  /** 중심 x — 캔버스 폭 대비 % (0~100) */
  x: number;
  /** 중심 y — 캔버스 높이 대비 % (0~100) */
  y: number;
  /** 캔버스 폭 대비 크기 (0.12~0.90) */
  width: number;
  rotation: number;
  frame: PhotoStickerFrame;
  /** 프레임 테두리 색 — 없으면 #FFFFFF */
  frameColor?: string;
  /** 0~90 (어둡게 %). 없으면 0 — 옛 저장본 호환. */
  dim?: number;
}

/** 감성 위젯 — 카메라 뷰파인더 / 날짜 스탬프 / 여행 장소 카드 */
export interface CardWidgets {
  viewfinder: boolean;
  dateCard: boolean;
  placeCard: boolean;
}

export type ShapeKind = 'rect' | 'ellipse';

/**
 * 카드 위에 얹는 개별 도형·테두리 요소(파워포인트 도형처럼 선택·이동·삭제·추가).
 * 좌표·크기는 캔버스 대비 %라서 비율(4:5·1:1·9:16)을 바꿔도 같은 자리에 남는다.
 * 선은 얇은 사각형(fill + 작은 h/w)으로 표현한다.
 */
export interface CardShape {
  id: string;
  /** 요소 목록에 보이는 이름 — 사용자가 바꿀 수 있다. */
  name: string;
  kind: ShapeKind;
  /** 왼쪽 위 x — 캔버스 폭 대비 % */
  x: number;
  /** 왼쪽 위 y — 캔버스 높이 대비 % */
  y: number;
  /** 너비 — 캔버스 폭 대비 % */
  w: number;
  /** 높이 — 캔버스 높이 대비 % */
  h: number;
  /** 모서리 둥글기(px @1080 폭). 없으면 0. */
  r?: number;
  /** 채우기 색. null/undefined 면 채우지 않는다. */
  fill?: string | null;
  /** 테두리 색. null/undefined 면 테두리 없음. */
  stroke?: string | null;
  /** 테두리 두께(px @1080 폭). 없으면 3. */
  strokeWidth?: number;
  /** 0~1 투명도. 없으면 1. */
  opacity?: number;
  /** 테마 장식에서 만들어진 요소인지 구분용 (표시용) */
  from?: 'theme' | 'user';
}

export interface Card {
  id: string;
  role: Role;
  title: string;
  body: string;
  style: CardStyle;
  /** 카드 위에 얹는 말풍선 스티커들 — 없으면(옛 저장본) 스티커 없음 */
  stickers?: BubbleSticker[];
  /** 카드 위에 얹는 사진 스티커(PiP) — 없으면 없음 */
  photos?: CardPhoto[];
  /**
   * 개별 도형·테두리 레이어. undefined 면 테마의 deco 장식을 그대로 펼쳐서 그린다.
   * 한 번이라도 요소를 고치면(이동·삭제·추가) 이 배열이 카드에 저장된다.
   */
  shapes?: CardShape[];
  /** 사용자가 이 카드의 도형 레이어를 직접 만졌는지 — 테마를 다시 골라도 덮어쓰지 않는다 */
  shapesTouched?: boolean;
  /**
   * 사용자가 직접 만진 스타일 항목 이름들(`CardStyle` 의 키).
   * 테마를 다시 골라도 이 항목은 테마가 덮어쓰지 않는다 — 테마는 초안용.
   */
  touched?: string[];
}

export interface Watermark {
  on: boolean;
  text: string;
  position: GridPos;
  size: number;
  opacity: number;
  /** null 이면 테마 색을 따른다 */
  color: string | null;
}

export interface PageNumber {
  on: boolean;
  position: GridPos;
  style: 'plain' | 'pill';
  size: number;
}

export interface Doc {
  themeId: string;
  ratio: Ratio;
  cards: Card[];
  watermark: Watermark;
  pageNumber: PageNumber;
  showGuides: boolean;
  /** 본문의 [대괄호] 구간을 강조로 해석할지 */
  useBrackets: boolean;
  /** 글을 자동으로 나눌 때 장마다 어울리는 레이아웃을 함께 골라줄지 */
  autoLayout: boolean;
  /** 감성 위젯 — 없으면 모두 꺼짐 */
  widgets?: CardWidgets;
}

export interface ThemeStyle extends Omit<CardStyle, 'photo'> {
  paddingX: number;
}

export type Deco = 'browser' | 'frame' | 'bar' | 'rule' | 'pixel' | 'blob' | 'mint' | 'none';

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  deco: Deco;
  style: ThemeStyle;
  /** [배경, 글자, 포인트] */
  swatch: [string, string, string];
}
