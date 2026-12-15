/**
 * 말풍선 스티커 — 카드뉴스 스튜디오(`projects/cardnews-studio/src/render.ts`)의
 * 6가지 모양 · 9가지 색 · 9방향 꼬리를 지으면 한 함수로 옮겼다.
 *
 * 미리보기(`renderFrame`)와 MediaRecorder 내보내기가 **같은 함수**를 지나므로
 * 화면에서 본 말풍선이 그대로 영상에 찍힌다.
 *
 * 모양 6가지는 모두 **몸통+꼬리가 하나로 이어진 단일 Path** 로 그린다.
 * 따로 그리면 몸통 테두리와 꼬리 테두리가 겹쳐 경계선이 보이기 때문이다
 * (카드뉴스에서 받은 지적: "두번째는 그 도형 테두리가 보임").
 */
import type { BubbleColorId, BubbleShapeKind, BubbleStickerDoc, BubbleTailId } from '../types';
import { fontFamilyName } from './fonts';
import { isLightColor, withAlpha } from './colors';
import { measure, seedOf, wrapText } from './text';

export { isLightColor };

type Ctx = CanvasRenderingContext2D;

export const BUBBLE_SHAPES: BubbleShapeKind[] = ['imessage', 'comic', 'handdrawn', 'glass', 'cloud', 'burst'];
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

export const BUBBLE_COLORS: BubbleColorId[] = [
  'white',
  'yellow',
  'pink',
  'lime',
  'black',
  'sky',
  'coral',
  'blue',
  'kakao',
  // 2026-12-15 크로플(VLLO) 말풍선 스크린샷(IMG_2788) — 유광 그라데이션 7색 + 얇은 테두리 2종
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
export const BUBBLE_COLOR_LABEL: Record<BubbleColorId, string> = {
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
  'grad-charcoal': '차콜 블랙 그라데이션',
  'outline-white': '테두리 화이트',
  'outline-ink': '테두리 차콜',
};

export interface BubblePalette {
  fill: string;
  text: string;
  stroke: string;
  /** 있으면 `fill` 대신 이 두 색의 대각선 그라데이션으로 채운다(유광 말풍선) */
  grad?: [string, string];
  /** 테두리 두께 배율 — 없으면 1 (얇은 테두리형은 2 안팎) */
  strokeScale?: number;
}

/** 스티커 바탕·글자·테두리 색 — 글자가 항상 읽히도록 대비를 고정해 둔다. */
export const BUBBLE_PALETTE: Record<BubbleColorId, BubblePalette> = {
  white: { fill: '#FFFFFF', text: '#141414', stroke: 'rgba(20,20,20,0.12)' },
  yellow: { fill: '#FFD84D', text: '#1B1200', stroke: 'rgba(27,18,0,0.16)' },
  pink: { fill: '#FFD1E3', text: '#3D0F22', stroke: 'rgba(61,15,34,0.14)' },
  lime: { fill: '#DBFE59', text: '#1B2A0F', stroke: 'rgba(27,42,15,0.16)' },
  black: { fill: '#141414', text: '#FFFFFF', stroke: 'rgba(255,255,255,0.18)' },
  sky: { fill: '#BFE3FF', text: '#0E2438', stroke: 'rgba(14,36,56,0.14)' },
  coral: { fill: '#FF7A6B', text: '#FFFFFF', stroke: 'rgba(255,255,255,0.22)' },
  blue: { fill: '#0A84FF', text: '#FFFFFF', stroke: 'rgba(255,255,255,0.3)' },
  kakao: { fill: '#FEE500', text: '#1B1200', stroke: 'rgba(27,18,0,0.16)' },
  // 유광 그라데이션 — 왼쪽 위가 밝고 오른쪽 아래로 진해지는 크로플 말풍선
  'grad-sky': { fill: '#8FD4FF', text: '#08243B', stroke: 'rgba(8,36,59,0.18)', grad: ['#DCF2FF', '#63C4F7'] },
  'grad-pink': { fill: '#FF8FB8', text: '#3A0A1D', stroke: 'rgba(58,10,29,0.18)', grad: ['#FFE1EC', '#FF6FA5'] },
  'grad-mint': { fill: '#7DE8C0', text: '#0A3226', stroke: 'rgba(10,50,38,0.18)', grad: ['#DFFFF3', '#57DFA9'] },
  'grad-lavender': { fill: '#B6A0FF', text: '#21153F', stroke: 'rgba(33,21,63,0.2)', grad: ['#EFE7FF', '#9C7BFF'] },
  'grad-lime': { fill: '#C7F05A', text: '#1E2A06', stroke: 'rgba(30,42,6,0.18)', grad: ['#F2FFC2', '#AEE43C'] },
  'grad-silver': { fill: '#E7EAF0', text: '#1A1D24', stroke: 'rgba(26,29,36,0.16)', grad: ['#FFFFFF', '#CDD4E0'] },
  'grad-charcoal': { fill: '#2A2D34', text: '#FFFFFF', stroke: 'rgba(255,255,255,0.22)', grad: ['#5B616B', '#16181E'] },
  // 얇은 테두리형 — 그림자를 빼고 선으로만 맺은 크로플 기본 말풍선
  'outline-white': { fill: '#FFFFFF', text: '#141414', stroke: '#141414', strokeScale: 2.1 },
  'outline-ink': { fill: '#1B1E24', text: '#FFFFFF', stroke: '#F4F5F7', strokeScale: 2.1 },
};

/** UI 스와치 배경 CSS — 그라데이션이면 CSS 그라데이션으로 보여 준다. */
export function bubbleSwatch(pal: BubblePalette): string {
  return pal.grad ? `linear-gradient(150deg, ${pal.grad[0]}, ${pal.grad[1]})` : pal.fill;
}

export const BUBBLE_TAILS: BubbleTailId[] = [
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
export const BUBBLE_TAIL_LABEL: Record<BubbleTailId, string> = {
  none: '없음',
  bottom: '아래',
  'bottom-left': '아래 왼',
  'bottom-right': '아래 오른',
  top: '위',
  'top-left': '위 왼',
  'top-right': '위 오른',
  left: '왼쪽',
  right: '오른쪽',
};

const DEFAULTS = {
  font: 'pretendard',
  weight: 'extrabold',
  size: 6.2,
  style: 'white' as BubbleColorId,
  shape: 'imessage' as BubbleShapeKind,
  tail: 'bottom' as BubbleTailId,
};

/** 새 말풍선 기본값 — 여러 개면 서로 겹치지 않게 계단식으로 놓는다. */
export function newBubble(id: string, index = 0): BubbleStickerDoc {
  const offset = (index % 3) * 0.07;
  return {
    id,
    text: '말풍선 한 줄',
    x: 0.42 + offset,
    y: 0.34 + offset,
    size: DEFAULTS.size,
    style: DEFAULTS.style,
    shape: DEFAULTS.shape,
    tail: DEFAULTS.tail,
    rotate: index % 2 === 0 ? -3 : 3,
    font: DEFAULTS.font,
    weight: DEFAULTS.weight,
    start: null,
    end: null,
    enabled: true,
  };
}

/* ---------------------------------------------------------------- 모양 계산 */

export interface BubbleMetrics {
  padX: number;
  padY: number;
  radius: number;
  tailBase: number;
  tailLen: number;
  bleed: number;
}

/** 모양별 여백·둥글기·꼬리 크기 (px, 글자 크기 `size` 기준) */
export function bubbleMetrics(kind: BubbleShapeKind, size: number): BubbleMetrics {
  switch (kind) {
    case 'comic':
      return {
        padX: Math.round(size * 0.92),
        padY: Math.round(size * 0.54),
        radius: Math.round(size * 0.4),
        tailBase: Math.round(size * 1.06),
        tailLen: Math.round(size * 0.86),
        bleed: Math.round(size * 0.18),
      };
    case 'handdrawn':
      return {
        padX: Math.round(size * 0.95),
        padY: Math.round(size * 0.6),
        radius: Math.round(size * 1.1),
        tailBase: Math.round(size * 1.0),
        tailLen: Math.round(size * 0.82),
        bleed: Math.round(size * 0.1),
      };
    case 'glass':
      return {
        padX: Math.round(size * 0.96),
        padY: Math.round(size * 0.56),
        radius: Math.round(size * 0.6),
        tailBase: Math.round(size * 0.76),
        tailLen: Math.round(size * 0.92),
        bleed: Math.round(size * 0.06),
      };
    case 'cloud':
      return {
        padX: Math.round(size * 1.0),
        padY: Math.round(size * 0.78),
        radius: Math.round(size * 1.2),
        tailBase: Math.round(size * 0.62),
        tailLen: Math.round(size * 1.05),
        bleed: Math.round(size * 0.22),
      };
    case 'burst':
      return {
        padX: Math.round(size * 0.92),
        padY: Math.round(size * 0.62),
        radius: Math.round(size * 0.5),
        tailBase: Math.round(size * 1.2),
        tailLen: Math.round(size * 1.0),
        bleed: Math.round(size * 0.26),
      };
    case 'imessage':
    default:
      return {
        padX: Math.round(size * 0.94),
        padY: Math.round(size * 0.58),
        radius: Math.round(size * 1.2),
        tailBase: Math.round(size * 0.92),
        tailLen: Math.round(size * 0.8),
        bleed: 0,
      };
  }
}

interface BubbleFrameShape {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  /** 꼬리 밑변 시작점(변을 따라) / 밑변 폭 / 길이 */
  tb: number;
  tw: number;
  len: number;
  tail: boolean;
}

export interface TailRect {
  x: number;
  w: number;
  h: number;
  side?: 'bottom' | 'top' | 'left' | 'right';
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 꼬리 방향 → 몸통 기준 꼬리 사각형 */
export function stickerTail(tail: BubbleTailId, m: BubbleMetrics, bw: number, bh: number): TailRect | undefined {
  if (!tail || tail === 'none') return undefined;
  const len = m.tailLen;
  const base = m.tailBase;
  if (tail === 'left' || tail === 'right') {
    return { x: Math.round(bh * 0.32), w: base, h: len, side: tail };
  }
  const side = tail.startsWith('top') ? ('top' as const) : ('bottom' as const);
  const at = tail.endsWith('left') ? 0.12 : tail.endsWith('right') ? 0.62 : (bw / 2 - base / 2) / bw;
  return { x: Math.round(bw * at), w: base, h: len, side };
}

/** 같은 말풍선은 늘 같은 흔들림으로 그려지게 하는 결정적 난수 (0~1) */
function wobble(seed: number, i: number): number {
  const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return s - Math.floor(s);
}


/**
 * 꼬리는 항상 '아래 변'에 달린 것으로 그린다.
 * 위/왼쪽/오른쪽 꼬리는 캔버스를 뒤집거나 돌려서 같은 코드를 재사용한다.
 */
function bubbleFrame(ctx: Ctx, s: { x: number; y: number; w: number; h: number; r: number; tail?: TailRect }): BubbleFrameShape {
  const side = s.tail?.side ?? 'bottom';
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  if (s.tail && side === 'top') {
    ctx.translate(0, cy * 2);
    ctx.scale(1, -1);
  } else if (s.tail && (side === 'left' || side === 'right')) {
    ctx.translate(cx, cy);
    ctx.rotate(side === 'left' ? Math.PI / 2 : -Math.PI / 2);
    ctx.translate(-cx, -cy);
  }
  const swapped = side === 'left' || side === 'right';
  const f: BubbleFrameShape = {
    x: swapped ? cx - s.h / 2 : s.x,
    y: swapped ? cy - s.w / 2 : s.y,
    w: swapped ? s.h : s.w,
    h: swapped ? s.w : s.h,
    r: s.r,
    tb: 0,
    tw: 0,
    len: 0,
    tail: !!s.tail,
  };
  if (s.tail) {
    f.tw = Math.max(10, Math.min(f.w * 0.62, s.tail.w));
    f.len = Math.max(8, s.tail.h);
    f.tb = clampNum(s.tail.x, 0, Math.max(0, f.w - f.tw));
  }
  return f;
}

/** 둥근 사각형 + 꼬리 = 한 개의 외곽선 */
function bubbleBodyPath(f: BubbleFrameShape, radius: number, tail: 'soft' | 'blade' | 'none'): Path2D {
  const p = new Path2D();
  const { x, y, w, h } = f;
  const b = y + h;
  const tw = Math.min(f.tw, w * 0.62);
  let r = Math.max(0, Math.min(radius, h / 2, w / 2));
  let t0 = x + f.tb;
  if (f.tail && tail !== 'none') {
    // 꼬리 밑변이 코너 곡선에 걸치면 되돌아가는 구간이 생겨 테두리가 겹쳐 보인다.
    r = Math.min(r, Math.max(6, (w - tw) / 2));
    const flat0 = x + r;
    const flat1 = x + w - r;
    t0 = clampNum(t0, flat0, Math.max(flat0, flat1 - tw));
  }
  const t1 = t0 + tw;
  const len = f.len;
  const k = r * 0.5523;

  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  if (r > 0) p.bezierCurveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
  p.lineTo(x + w, b - r);
  if (r > 0) p.bezierCurveTo(x + w, b - r + k, x + w - r + k, b, x + w - r, b);
  if (f.tail && tail !== 'none') {
    p.lineTo(Math.min(x + w - r, t1), b);
    if (tail === 'soft') {
      // iMessage·카톡 꼬리 — 오른쪽에서 시작해 왼쪽 아래로 부드럽게 빠져나간다
      p.bezierCurveTo(t1 - f.tw * 0.1, b + len * 0.44, t0 + f.tw * 0.5, b + len * 0.9, t0 + f.tw * 0.04, b + len);
      p.bezierCurveTo(t0 + f.tw * 0.18, b + len * 0.6, t0 + f.tw * 0.3, b + len * 0.3, t0, b);
    } else {
      // 예능·웹툰 칼날 꼬리 — 왼쪽으로 살짝 눕는다
      p.quadraticCurveTo(t1 - f.tw * 0.24, b + len * 0.6, t0 - f.tw * 0.08, b + len);
      p.lineTo(t0, b);
    }
  } else {
    p.lineTo(x + r, b);
  }
  if (r > 0) p.bezierCurveTo(x + r - k, b, x, b - r + k, x, b - r);
  p.lineTo(x, y + r);
  if (r > 0) p.bezierCurveTo(x, y + r - k, x + r - k, y, x + r, y);
  p.closePath();
  return p;
}

interface PeriPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

/** 둥근 사각형 둘레를 같은 간격의 점 + 바깥 법선으로 훑는다 (시계방향, 왼쪽 위부터) */
function roundRectPerimeter(f: BubbleFrameShape, radius: number, count: number): PeriPoint[] {
  const { x, y, w, h } = f;
  const b = y + h;
  const r = Math.max(0, Math.min(radius, h / 2, w / 2));
  const segs: Array<{ len: number; at: (u: number) => PeriPoint }> = [];
  const arc = (cx: number, cy: number, a0: number, a1: number) => ({
    len: Math.abs(a1 - a0) * r,
    at: (u: number): PeriPoint => {
      const a = a0 + (a1 - a0) * u;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    },
  });
  const line = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => ({
    len: Math.hypot(x1 - x0, y1 - y0),
    at: (u: number): PeriPoint => ({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, nx, ny }),
  });
  if (r > 0.5) {
    segs.push(line(x + r, y, x + w - r, y, 0, -1));
    segs.push(arc(x + w - r, y + r, -Math.PI / 2, 0));
    segs.push(line(x + w, y + r, x + w, b - r, 1, 0));
    segs.push(arc(x + w - r, b - r, 0, Math.PI / 2));
    segs.push(line(x + w - r, b, x + r, b, 0, 1));
    segs.push(arc(x + r, b - r, Math.PI / 2, Math.PI));
    segs.push(line(x, b - r, x, y + r, -1, 0));
    segs.push(arc(x + r, y + r, Math.PI, Math.PI * 1.5));
  } else {
    segs.push(line(x, y, x + w, y, 0, -1));
    segs.push(line(x + w, y, x + w, b, 1, 0));
    segs.push(line(x + w, b, x, b, 0, 1));
    segs.push(line(x, b, x, y, -1, 0));
  }
  const total = segs.reduce((n, sg) => n + sg.len, 0) || 1;
  const out: PeriPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    let t = (i / count) * total;
    let seg = segs[0];
    for (const sg of segs) {
      if (t <= sg.len || sg === segs[segs.length - 1]) {
        seg = sg;
        break;
      }
      t -= sg.len;
    }
    out.push(seg.at(seg.len > 0 ? Math.min(1, t / seg.len) : 0));
  }
  return out;
}

/** 점들을 지나는 부드러운 닫힌 곡선 (손그림 외곽선) */
function smoothClosedPath(p: Path2D, pts: Array<{ x: number; y: number }>): void {
  if (pts.length < 3) return;
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const last = pts[pts.length - 1];
  const start = mid(last, pts[0]);
  p.moveTo(start.x, start.y);
  for (let i = 0; i < pts.length; i += 1) {
    const cur = pts[i];
    const next = pts[(i + 1) % pts.length];
    const m = mid(cur, next);
    p.quadraticCurveTo(cur.x, cur.y, m.x, m.y);
  }
  p.closePath();
}

/** ③ 손그림 — 불규칙하게 흔들리는 외곽선 + 손그림 꼬리 */
function handDrawnPath(f: BubbleFrameShape, seed: number): Path2D {
  const amp = clampNum(f.h * 0.018, 1, 3.2);
  const per = 2 * (f.w + f.h);
  const count = Math.max(26, Math.round(per / Math.max(12, Math.min(20, f.h * 0.16))));
  const base = roundRectPerimeter(f, Math.min(f.r, f.h * 0.42), count);
  const pts = base.map((pt, i) => {
    const k = (wobble(seed, i) - 0.5) * 2 * amp;
    return { x: pt.x + pt.nx * k, y: pt.y + pt.ny * k };
  });
  let outline = pts;
  if (f.tail) {
    // 꼬리 자리를 비우고 손그림 꼬리 세 점을 끼운다
    const b = f.y + f.h;
    const t0 = f.x + f.tb;
    const t1 = t0 + f.tw;
    const kept: Array<{ x: number; y: number }> = [];
    let done = false;
    for (let i = 0; i < pts.length; i += 1) {
      const pt = pts[i];
      const onBottom = base[i].y > b - 1.5 && base[i].ny > 0.8;
      if (onBottom && base[i].x > t0 - 1 && base[i].x < t1 + 1) {
        if (!done) {
          kept.push({ x: t1 + (wobble(seed, 91) - 0.5) * amp * 2, y: b });
          kept.push({ x: t0 + f.tw * 0.2, y: b + f.len * (0.92 + wobble(seed, 92) * 0.16) });
          kept.push({ x: t0, y: b });
          done = true;
        }
        continue;
      }
      kept.push(pt);
    }
    if (!done) {
      kept.push({ x: t1, y: b });
      kept.push({ x: t0 + f.tw * 0.2, y: b + f.len });
      kept.push({ x: t0, y: b });
    }
    outline = kept;
  }
  const p = new Path2D();
  smoothClosedPath(p, outline);
  return p;
}

/** ⑤ 만화 생각 구름 — 몸통 둘레에 몽글몽글한 로브 */
function cloudPath(f: BubbleFrameShape): Path2D {
  const per = 2 * (f.w + f.h);
  const count = Math.max(9, Math.min(20, Math.round(per / (Math.min(f.w, f.h) * 0.9))));
  const pts = roundRectPerimeter(f, Math.min(Math.min(f.w, f.h) / 2, Math.min(f.w, f.h) * 0.3), count);
  const bump = clampNum(Math.min(f.w, f.h) * 0.3, 5, 34);
  const p = new Path2D();
  const midOut = (a: PeriPoint, bb: PeriPoint) => {
    const mx = (a.x + bb.x) / 2;
    const my = (a.y + bb.y) / 2;
    let nx = a.nx + bb.nx;
    let ny = a.ny + bb.ny;
    const d = Math.hypot(nx, ny) || 1;
    nx /= d;
    ny /= d;
    return { x: mx + nx * bump, y: my + ny * bump };
  };
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b2 = pts[(i + 1) % pts.length];
    const c = midOut(a, b2);
    p.quadraticCurveTo(c.x, c.y, b2.x, b2.y);
  }
  p.closePath();
  return p;
}

/**
 * ⑥ 만화 외침 — 각도 순서로 만드는 별 모양 버스트 + 꼬리.
 * 점을 각도 순으로만 배열해 스스로 교차하지 않는다(교차하면 그림자가 비집고 나와 선처럼 보인다).
 */
function burstPath(f: BubbleFrameShape): Path2D {
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;
  const rx = f.w / 2;
  const ry = f.h / 2;
  const spike = clampNum(Math.min(f.w, f.h) * 0.24, 5, 28);
  const spikes = Math.max(7, Math.min(16, Math.round((rx + ry) / (spike * 1.7))));
  const exp = 6;
  const baseAt = (theta: number) => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return {
      x: cx + rx * Math.sign(c) * Math.abs(c) ** (2 / exp),
      y: cy + ry * Math.sign(s) * Math.abs(s) ** (2 / exp),
    };
  };
  const tau = Math.PI * 2;
  const norm = (theta: number) => (((theta + Math.PI / 2) % tau) + tau) % tau;

  interface BPoint {
    t: number;
    x: number;
    y: number;
  }
  let pts: BPoint[] = [];
  const total = spikes * 2;
  for (let i = 0; i < total; i += 1) {
    const theta = -Math.PI / 2 + (i / total) * tau;
    const p = baseAt(theta);
    let x = p.x;
    let y = p.y;
    if (i % 2 === 1) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      x = p.x + (dx / d) * spike;
      y = p.y + (dy / d) * spike;
    }
    pts.push({ t: norm(theta), x, y });
  }

  if (f.tail) {
    const b = f.y + f.h;
    const t0 = f.x + f.tb;
    const t1 = t0 + f.tw;
    const a0 = norm(Math.atan2(b - cy, t0 - cx));
    const a1 = norm(Math.atan2(b - cy, t1 - cx));
    const lo = Math.min(a0, a1);
    const hi = Math.max(a0, a1);
    pts = pts.filter((p) => p.t < lo - 0.001 || p.t > hi + 0.001);
    pts.push({ t: lo, x: t1, y: b });
    pts.push({ t: (lo + hi) / 2, x: t0 + f.tw * 0.2, y: b + f.len });
    pts.push({ t: hi, x: t0, y: b });
    pts.sort((p, q) => p.t - q.t);
  }

  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) p.lineTo(pts[i].x, pts[i].y);
  p.closePath();
  return p;
}

/** 말풍선 몸통 하나를 그린다 — 바탕 → (모양별) 테두리 → 그림자 */
export function drawBubbleShape(
  ctx: Ctx,
  s: {
    x: number;
    y: number;
    w: number;
    h: number;
    r: number;
    fill: string;
    stroke: string;
    lw: number;
    variant: BubbleShapeKind;
    seed: number;
    tail?: TailRect;
    /** 유광 그라데이션 — 있으면 `fill` 대신 이 두 색으로 칠한다. */
    grad?: [string, string];
    /** 테두리 두께 배율 — 얇은 테두리형(크로플)은 2 안팎. 없으면 1 */
    strokeScale?: number;
  },
): void {
  const kind = s.variant;
  const fill = s.fill;
  const light = isLightColor(fill);
  ctx.save();
  const f = bubbleFrame(ctx, s);
  const unit = Math.min(f.w, f.h);
  const strokeScale = Math.max(0.5, s.strokeScale ?? 1);
  // 그라데이션은 몸통 상자를 대각선으로 가른다 — 왼쪽 위가 밝고 오른쪽 아래가 진하다.
  const paint: string | CanvasGradient = s.grad
    ? (() => {
        const g = ctx.createLinearGradient(f.x + f.w * 0.12, f.y, f.x + f.w * 0.78, f.y + f.h * 1.08);
        g.addColorStop(0, s.grad![0]);
        g.addColorStop(1, s.grad![1]);
        return g;
      })()
    : fill;

  if (kind === 'comic') {
    const path = bubbleBodyPath(f, f.r, 'blade');
    const off = clampNum(unit * 0.055, 3, 11);
    ctx.save();
    ctx.translate(off, off * 0.92);
    ctx.fillStyle = light ? 'rgba(17,15,20,0.92)' : 'rgba(0,0,0,0.62)';
    ctx.fill(path);
    ctx.restore();
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.lineJoin = 'round';
    ctx.lineWidth = clampNum(unit * 0.075, 2.5, 9);
    ctx.strokeStyle = light ? '#141414' : 'rgba(255,255,255,0.92)';
    ctx.stroke(path);
  } else if (kind === 'handdrawn') {
    const path = handDrawnPath(f, s.seed);
    const ink = light ? 'rgba(52,40,32,0.8)' : 'rgba(255,250,242,0.9)';
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = clampNum(unit * 0.035, 1.6, 4.2);
    ctx.strokeStyle = ink;
    ctx.stroke(path);
    // 이중 펜선 — 살짝 비껴 한 번 더
    ctx.save();
    ctx.translate(clampNum(unit * 0.014, 0.8, 2.4), clampNum(unit * 0.01, 0.6, 1.8));
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = clampNum(unit * 0.02, 1, 2.6);
    ctx.stroke(path);
    ctx.restore();
  } else if (kind === 'glass') {
    const path = bubbleBodyPath(f, f.r, 'soft');
    const g = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.h);
    g.addColorStop(0, withAlpha(fill, light ? 0.46 : 0.5));
    g.addColorStop(1, withAlpha(fill, light ? 0.14 : 0.24));
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = clampNum(unit * 0.34, 10, 40);
    ctx.shadowOffsetY = clampNum(unit * 0.1, 3, 12);
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.restore();
    ctx.lineWidth = clampNum(unit * 0.022, 1.5, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.stroke(path);
  } else if (kind === 'cloud') {
    const path = cloudPath(f);
    const ink = light ? 'rgba(30,26,34,0.62)' : 'rgba(255,255,255,0.78)';
    // 생각 구름 꼬리 — 점점 작아지는 원 3개. 몸통보다 **먼저** 그려서 겹친 자리에 경계선이 남지 않게 한다
    if (f.tail) {
      const b = f.y + f.h;
      const cxx = f.x + f.tb + f.tw / 2;
      const r1 = Math.max(5, f.tw * 0.58);
      const dirs: Array<[number, number, number]> = [
        [cxx, b + r1 * 0.5, r1],
        [cxx - f.tw * 0.5, b + f.len * 0.72, r1 * 0.64],
        [cxx - f.tw * 0.95, b + f.len * 1.08, r1 * 0.38],
      ];
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.16)';
      ctx.shadowBlur = clampNum(unit * 0.16, 6, 22);
      ctx.shadowOffsetY = clampNum(unit * 0.05, 2, 8);
      for (const [ex, ey, er] of dirs) {
        const cp = new Path2D();
        cp.ellipse(ex, ey, er, er, 0, 0, Math.PI * 2);
        ctx.fillStyle = paint;
        ctx.fill(cp);
        ctx.strokeStyle = ink;
        ctx.lineWidth = clampNum(unit * 0.03, 1.5, 3.6);
        ctx.stroke(cp);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.16)';
    ctx.shadowBlur = clampNum(unit * 0.16, 6, 22);
    ctx.shadowOffsetY = clampNum(unit * 0.05, 2, 8);
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = clampNum(unit * 0.036, 1.8, 4.5);
    ctx.strokeStyle = ink;
    ctx.stroke(path);
  } else if (kind === 'burst') {
    const path = burstPath(f);
    const off = clampNum(unit * 0.03, 2, 6);
    ctx.save();
    ctx.translate(off, off);
    ctx.fillStyle = light ? 'rgba(20,17,26,0.3)' : 'rgba(0,0,0,0.35)';
    ctx.fill(path);
    ctx.restore();
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.lineJoin = 'round';
    ctx.lineWidth = clampNum(unit * 0.03, 2, 5);
    ctx.strokeStyle = light ? '#141414' : 'rgba(255,255,255,0.88)';
    ctx.stroke(path);
  } else {
    const path = bubbleBodyPath(f, f.r, 'soft');
    ctx.save();
    // 얇은 테두리형(크로플)은 그림자를 빼고 선으로만 맺는다 — 사진 위에서 깔끔하게
    if (strokeScale < 1.6) {
      ctx.shadowColor = 'rgba(12,18,30,0.22)';
      ctx.shadowBlur = clampNum(unit * 0.26, 8, 34);
      ctx.shadowOffsetY = clampNum(unit * 0.07, 2, 10);
    }
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.restore();
    ctx.lineWidth = clampNum(unit * 0.016, 1.2, 2.4) * strokeScale;
    ctx.strokeStyle = s.stroke;
    ctx.stroke(path);
  }
  ctx.restore();
}

/* ---------------------------------------------------------------- 텍스트 줄바꿈 */

/* ---------------------------------------------------------------- 그리기 */

/** 그린 말풍선의 화면 위치(0~1) — 미리보기에서 손가락으로 고를 때 쓴다. */
export interface BubbleScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const lastBoxes = new Map<string, BubbleScreenBox>();

/** 마지막으로 그린 프레임의 말풍선 위치 — 드래그·선택 판정용 */
export function bubbleBoxes(): Map<string, BubbleScreenBox> {
  return lastBoxes;
}

function visibleAt(bubble: BubbleStickerDoc, t: number): boolean {
  if (bubble.enabled === false) return false;
  if (bubble.start != null && t < bubble.start - 1e-6) return false;
  if (bubble.end != null && t > bubble.end + 1e-6) return false;
  return true;
}

/**
 * 말풍선 스티커들을 그린다. 좌표는 출력 캔버스(W×H) 기준이고,
 * 미리보기·내보내기가 같은 함수를 지나므로 결과가 같다.
 */
export function drawBubbleStickers(
  ctx: Ctx,
  bubbles: BubbleStickerDoc[] | undefined,
  W: number,
  H: number,
  options: { t: number },
): void {
  lastBoxes.clear();
  if (!bubbles?.length) return;

  for (const bubble of bubbles) {
    if (!visibleAt(bubble, options.t)) continue;
    const text = (bubble.text ?? '').replace(/\r\n?/g, '\n').trim();
    if (!text) continue;

    const kind: BubbleShapeKind = bubble.shape ?? 'imessage';
    const pal = BUBBLE_PALETTE[bubble.style] ?? BUBBLE_PALETTE.white;
    const sizePx = Math.max(8, ((bubble.size || 6) / 100) * H);
    const family = fontFamilyName(bubble.font ?? 'pretendard', bubble.weight ?? 'extrabold');
    const font = `400 ${sizePx}px "${family}", "Malgun Gothic", sans-serif`;
    const lineH = sizePx * 1.24;
    const m = bubbleMetrics(kind, sizePx);

    ctx.save();
    ctx.font = font;
    const maxTextW = W * 0.62;
    const lines = wrapText(ctx, text, maxTextW);
    let textW = 0;
    for (const line of lines) textW = Math.max(textW, measure(ctx, line));
    textW = Math.max(1, Math.ceil(textW));
    const textH = (lines.length - 1) * lineH + sizePx;

    const bw = Math.round(textW + m.padX * 2);
    const bh = Math.round(textH + m.padY * 2);
    const tail = stickerTail(bubble.tail ?? 'none', m, bw, bh);
    const tailLen = tail?.side === 'bottom' ? tail.h : 0;
    const pad = m.bleed;

    const cx = Math.max(0, Math.min(1, bubble.x)) * W;
    const cy = Math.max(0, Math.min(1, bubble.y)) * H;
    const bx = Math.max(12 + pad, Math.min(W - bw - 12 - pad, Math.round(cx - bw / 2)));
    const by = Math.max(12 + pad, Math.min(H - bh - tailLen - 12 - pad, Math.round(cy - bh / 2)));

    const rot = Math.max(-45, Math.min(45, bubble.rotate ?? 0));
    const centerX = bx + bw / 2;
    const centerY = by + bh / 2;

    ctx.save();
    if (Math.abs(rot) > 0.01) {
      ctx.translate(centerX, centerY);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.translate(-centerX, -centerY);
    }

    drawBubbleShape(ctx, {
      x: bx,
      y: by,
      w: bw,
      h: bh,
      r: m.radius,
      fill: pal.fill,
      stroke: pal.stroke,
      lw: 2,
      variant: kind,
      seed: seedOf(`${bubble.id}:${kind}:${bw}x${bh}`),
      tail,
      grad: pal.grad,
      strokeScale: pal.strokeScale,
    });

    ctx.font = font;
    ctx.fillStyle = pal.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      if (!line) return;
      ctx.fillText(line, centerX, by + m.padY + sizePx / 2 + i * lineH);
    });
    ctx.restore();

    // 회전한 말풍선도 고를 수 있게, 회전을 반영한 네 모서리를 감싸는 상자로 등록한다
    const rad = (rot * Math.PI) / 180;
    const corners = [
      [-bw / 2, -bh / 2],
      [bw / 2, -bh / 2],
      [bw / 2, (bh + tailLen) / 2],
      [-bw / 2, (bh + tailLen) / 2],
    ].map(([dx, dy]) => ({
      x: centerX + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: centerY + dx * Math.sin(rad) + dy * Math.cos(rad),
    }));
    const minX = Math.min(...corners.map((c) => c.x));
    const maxX = Math.max(...corners.map((c) => c.x));
    const minY = Math.min(...corners.map((c) => c.y));
    const maxY = Math.max(...corners.map((c) => c.y));
    lastBoxes.set(bubble.id, {
      x: minX / W,
      y: minY / H,
      w: (maxX - minX) / W,
      h: (maxY - minY) / H,
      cx: centerX / W,
      cy: centerY / H,
    });

    ctx.restore();
  }
}

/**
 * 말풍선 하나의 대략적인 크기(출력 캔버스 대비) — 말풍선을 처음 얹을 때
 * 화면 밖으로 나가지 않게 놓는 데 쓴다. 글자 폭은 재지 않고 글자 크기로 어림한다.
 */
export function estimateBubbleSize(bubble: BubbleStickerDoc, W: number, H: number): { w: number; h: number } {
  const sizePx = Math.max(8, ((bubble.size || 6) / 100) * H);
  const m = bubbleMetrics(bubble.shape ?? 'imessage', sizePx);
  const chars = Math.max(2, (bubble.text ?? '').length);
  const w = Math.min(W, Math.min(W * 0.62, chars * sizePx * 0.62) + m.padX * 2);
  const h = sizePx + m.padY * 2 + m.tailLen;
  return { w, h };
}

/** 꼬리 달린 말풍선 카드 한 장 — 제목·자막을 감싸는 데도 같은 모양을 쓴다. */
export interface BubbleCardRect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  fill: string;
  tail?: 'none' | 'bottom' | 'bottom-left' | 'bottom-right';
  /** 테두리 색 — 없으면 옅은 회색 */
  stroke?: string;
}

export function drawBubbleCard(ctx: Ctx, card: BubbleCardRect): void {
  const tw = Math.min(card.w * 0.34, Math.max(12, card.r * 1.8));
  const th = Math.max(10, card.r * 0.9);
  const at =
    card.tail === 'bottom-left'
      ? 0.12
      : card.tail === 'bottom-right'
        ? Math.max(0.12, (card.w - tw) / card.w - 0.12)
        : 0.5 - tw / (2 * card.w);
  const tail = card.tail && card.tail !== 'none' ? { x: Math.round(card.w * at), w: tw, h: th, side: 'bottom' as const } : undefined;

  ctx.save();
  const f = bubbleFrame(ctx, { x: card.x, y: card.y, w: card.w, h: card.h, r: card.r, tail });
  const path = bubbleBodyPath(f, card.r, 'soft');
  ctx.save();
  ctx.shadowColor = 'rgba(12,18,30,0.22)';
  ctx.shadowBlur = Math.min(40, Math.max(8, card.r * 0.9));
  ctx.shadowOffsetY = Math.min(12, Math.max(2, card.r * 0.24));
  ctx.fillStyle = card.fill;
  ctx.fill(path);
  ctx.restore();
  ctx.lineWidth = Math.max(1, card.r * 0.05);
  ctx.strokeStyle = card.stroke ?? 'rgba(20,20,20,0.08)';
  ctx.stroke(path);
  ctx.restore();
}
