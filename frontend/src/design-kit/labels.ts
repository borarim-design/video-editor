/**
 * 라벨·강조 스티커 — 2026-12-15 보라님이 보낸 크로플(VLLO) 텍스트 스크린샷
 * (`IMG_2787`)의 라벨 디자인을 옮겼다.
 *
 *   ① 각진 네모 라벨 박스 — 마젠타·버건디·형광연두·노랑·베이지·검정·흰색
 *   ② 알약형 캡슐 라벨 — 모서리를 완전히 둥글린 캡슐
 *   ③ 폭발형 찌릿 배지 — 뾰족뾰족한 별 모양 바탕
 *   ④ `* 텍스트 *` 별표 데코 — 박스 없이 양옆에 ✳ 를 찍는다
 *
 * 그리기는 한곳(`labelPath`·`drawLabel`)에 모아 두고, 모두비 컷의 후킹 타이틀
 * 태그(`hook-draw.ts`)와 자막·카드뉴스 서브 태그가 같은 함수를 지나게 한다.
 * 카드뉴스 PNG 와 영상 내보내기가 화면에서 본 그대로 나오게 하려는 것.
 */

export type LabelShape = 'square' | 'pill' | 'burst' | 'asterisk';

export const LABEL_SHAPES: LabelShape[] = ['square', 'pill', 'burst', 'asterisk'];

export const LABEL_SHAPE_LABEL: Record<LabelShape, string> = {
  square: '각진 네모',
  pill: '알약 캡슐',
  burst: '폭발 배지',
  asterisk: '별표 데코',
};

export const LABEL_SHAPE_HINT: Record<LabelShape, string> = {
  square: '각진 사각 박스 — 크로플 기본 라벨',
  pill: '모서리를 완전히 둥글린 캡슐',
  burst: '뾰족뾰족 찌릿 배지',
  asterisk: '박스 없이 양옆에 ✳ 별표',
};

export interface LabelPaletteDef {
  id: string;
  name: string;
  /** 라벨 바탕색 — `none` 이면 바탕 없이 글자만 */
  fill: string;
  text: string;
  /** 테두리 색(있을 때만 그린다) */
  border?: string;
}

/**
 * 크로플 라벨 색 8종 — 스크린샷의 네모 박스 색을 그대로 옮겼다.
 * `none` 대신 `fill: 'none'` 을 쓰면 글자만 찍힌다(별표·빈 라벨).
 */
export const LABEL_PALETTES: LabelPaletteDef[] = [
  { id: 'magenta', name: '마젠타', fill: '#ED1A82', text: '#FFFFFF' },
  { id: 'burgundy', name: '버건디', fill: '#8E1B3D', text: '#FFC2D4' },
  { id: 'lime', name: '형광 연두', fill: '#C9F45C', text: '#141414' },
  { id: 'butter', name: '노랑', fill: '#FFE357', text: '#141414' },
  { id: 'beige', name: '베이지', fill: '#F6E6C4', text: '#141414' },
  { id: 'black', name: '검정', fill: '#111111', text: '#FFFFFF' },
  { id: 'white', name: '흰색', fill: '#FFFFFF', text: '#141414' },
  { id: 'hotpink', name: '핫핑크', fill: '#FF39C9', text: '#141414' },
  // ---------------------------------------------------------------- 오뜨 캡컷 자막 세트
  // 2026-12-16 보라님이 공유한 `[오뜨] 캡컷 자막 세트 공유` 의 라벨 박스 색을 그대로 옮겼다.
  // (draft_info.json 의 background_color / text_color 값)
  { id: 'ohtteu-lime', name: '오뜨 라임', fill: '#BBFF9C', text: '#141414' },
  { id: 'ohtteu-cream', name: '오뜨 크림레몬', fill: '#FEFCA5', text: '#141414' },
  { id: 'ohtteu-sky', name: '오뜨 파스텔하늘', fill: '#CBFAFB', text: '#0E4C55' },
  { id: 'ohtteu-burgundy', name: '오뜨 버건디', fill: '#D2386C', text: '#D0F1FF' },
  { id: 'ohtteu-magenta', name: '오뜨 마젠타', fill: '#FF01B4', text: '#FFFFFF' },
  { id: 'ohtteu-dustypink', name: '오뜨 더스티핑크', fill: '#E6CAD5', text: '#5C4A50' },
];

export function labelPalette(id: string): LabelPaletteDef {
  return LABEL_PALETTES.find((p) => p.id === id) ?? LABEL_PALETTES[0];
}

type Ctx = CanvasRenderingContext2D;

/** 뾰족뾰족한 폭발 배지 패스 — 타원 둘레를 따라 번갈아 안팎으로 튀어나온다. */
export function burstLabelPath(x: number, y: number, w: number, h: number, spikes = 9): Path2D {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const n = Math.max(5, Math.min(16, Math.round(spikes)));
  const p = new Path2D();
  for (let i = 0; i < n * 2; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const k = i % 2 === 0 ? 1 : 0.74;
    const px = cx + Math.cos(a) * rx * k;
    const py = cy + Math.sin(a) * ry * k;
    if (i === 0) p.moveTo(px, py);
    else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}

/**
 * 라벨 바탕 패스 — 모양별로 하나의 닫힌 패스를 돌려준다.
 * `radius` 는 각진 네모의 모서리(픽셀), 알약은 높이의 절반으로 덮어쓴다.
 */
export function labelPath(
  shape: LabelShape,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0,
): Path2D | null {
  if (shape === 'asterisk') return null;
  if (shape === 'burst') return burstLabelPath(x, y, w, h);
  const p = new Path2D();
  const r = shape === 'pill' ? h / 2 : Math.max(0, Math.min(radius, h / 2, w / 2));
  if (r <= 0.5) {
    p.rect(x, y, w, h);
    return p;
  }
  // 둥근 사각형 — roundRect 가 없는 브라우저도 있어 직접 그린다.
  const k = r * 0.5523;
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.bezierCurveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.bezierCurveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.bezierCurveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
  p.lineTo(x, y + r);
  p.bezierCurveTo(x, y + r - k, x + r - k, y, x + r, y);
  p.closePath();
  return p;
}

/** ✳ 별표 하나 — 6갈래 선. 크로플의 `* 텍스트 *` 데코. */
export function drawSpark(ctx: Ctx, cx: number, cy: number, r: number, color: string, lw?: number): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = lw ?? Math.max(1.2, r * 0.28);
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3 + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.18, cy + Math.sin(a) * r * 0.18);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}

export interface LabelDrawStyle {
  shape: LabelShape;
  fill: string;
  border?: string;
  borderWidth?: number;
  /** 각진 네모 모서리(픽셀) */
  radius?: number;
  /** 폭발 배지 씨앗 — 같은 라벨이 늘 같은 모양으로 그려지게(지금은 각도 고정) */
  seed?: number;
}

/**
 * 라벨 바탕 한 개를 그린다. `asterisk` 는 바탕이 없으므로 아무것도 그리지 않는다
 * (별표는 `drawLabelSparks` 가 글자 양옆에 찍는다).
 * 반환값은 실제로 칠한 패스(테두리·글자 배치에 재사용) — 없으면 null.
 */
export function drawLabel(
  ctx: Ctx,
  rect: { x: number; y: number; w: number; h: number },
  style: LabelDrawStyle,
): Path2D | null {
  const path = labelPath(style.shape, rect.x, rect.y, rect.w, rect.h, style.radius ?? 0);
  if (!path) return null;
  if (style.fill && style.fill !== 'none') {
    ctx.save();
    ctx.fillStyle = style.fill;
    ctx.fill(path);
    ctx.restore();
  }
  const bw = style.borderWidth ?? 0;
  if (style.border && bw > 0) {
    ctx.save();
    ctx.lineWidth = bw;
    ctx.strokeStyle = style.border;
    ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.restore();
  }
  return path;
}

export interface EmojiBadgeStyle {
  /** 이모지 글자 (예: ✈️) */
  text: string;
  /** 원 지름(px) */
  size: number;
  /** 기울기(도) — 레퍼런스는 12~18° 로 살짝 돌려 붙인다 */
  rotate: number;
  /** 원 바탕색 — 오뜨 세트는 흰색 */
  fill: string;
  /** 테두리 색 — 'none' 이거나 두께 0 이면 안 그린다 */
  border?: string;
  /** 테두리 두께(px) */
  borderWidth?: number;
  /** 이모지 크기(원 지름 대비) — 없으면 0.56 */
  emojiScale?: number;
}

/**
 * 회전한 흰 원형 이모지 배지 — 2026-12-16 오뜨 캡컷 자막 세트의 ✈️ · 😇 · 🛍️ · 👚 데코.
 * 캡컷은 흰 원(bgStyle 2 · 둥글기 1.0)에 이모지를 얹고 12~18° 돌려 붙였다.
 * 모두비 컷 후킹 타이틀과 카드뉴스가 같은 함수를 지나게 해 두 곳의 결과가 같다.
 */
export function drawEmojiBadge(ctx: Ctx, cx: number, cy: number, style: EmojiBadgeStyle): void {
  const r = Math.max(4, style.size / 2);
  ctx.save();
  ctx.translate(cx, cy);
  if (Math.abs(style.rotate) > 0.01) ctx.rotate((style.rotate * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = style.fill || '#FFFFFF';
  ctx.fill();
  const bw = style.borderWidth ?? 0;
  if (style.border && style.border !== 'none' && bw > 0) {
    ctx.lineWidth = bw;
    ctx.strokeStyle = style.border;
    ctx.stroke();
  }
  const px = Math.max(6, style.size * (style.emojiScale ?? 0.56));
  ctx.font = `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 컬러 이모지는 글꼴 베이스라인이 아래로 처져 보인다 — 살짝 올려 원 가운데에 둔다.
  ctx.fillText(style.text, 0, px * 0.06);
  ctx.restore();
}

/**
 * `* 텍스트 *` 별표 데코 — 글자 상자 양옆에 ✳ 두 개를 찍는다.
 * `gap` 은 글자 상자 밖으로 띄우는 거리(픽셀).
 */
export function drawLabelSparks(
  ctx: Ctx,
  box: { x: number; y: number; w: number; h: number },
  color: string,
  options: { size?: number; gap?: number } = {},
): void {
  const r = options.size ?? box.h * 0.3;
  const gap = options.gap ?? r * 0.85;
  const cy = box.y + box.h / 2;
  drawSpark(ctx, box.x - gap - r * 0.5, cy, r, color);
  drawSpark(ctx, box.x + box.w + gap + r * 0.5, cy, r, color);
}

