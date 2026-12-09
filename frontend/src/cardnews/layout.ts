import type { Align, BubbleShapeKind, Card, CardLayoutPreset, CardPhoto, Deco, Doc, GridPos, Ratio, ThemeStyle } from './types';
import { DEFAULT_BUBBLE_SHAPE, DEFAULT_LAYOUT } from './types';
import { cssFont } from './fonts';
import { isLight, mix, withAlpha } from './colors';
import { charCount, parseRuns } from './format';
import type { Run } from './format';

export const CANVAS_W = 1080;

export const RATIO_H: Record<Ratio, number> = { '4:5': 1350, '1:1': 1080, '9:16': 1920 };
export const RATIOS: Ratio[] = ['4:5', '1:1', '9:16'];
export const RATIO_LABEL: Record<Ratio, string> = {
  '4:5': '4:5 · 1080×1350',
  '1:1': '1:1 · 1080×1080',
  '9:16': '9:16 · 1080×1920',
};

/* ---------------------------------------------------------------- 측정 */

let measureCtx: CanvasRenderingContext2D | null = null;
function ctx2d(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    measureCtx = c.getContext('2d') as CanvasRenderingContext2D;
  }
  return measureCtx;
}

const widthCache = new Map<string, number>();

export function measureText(text: string, font: string, ls: number): number {
  if (!text) return 0;
  const key = `${font}|${ls}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const c = ctx2d();
  c.font = font;
  let w: number;
  if (Math.abs(ls) < 0.01) {
    w = c.measureText(text).width;
  } else {
    w = 0;
    for (const ch of text) w += c.measureText(ch).width + ls;
    w -= ls;
    if (w < 0) w = 0;
  }
  if (widthCache.size > 6000) widthCache.clear();
  widthCache.set(key, w);
  return w;
}

export function clearMeasureCache(): void {
  widthCache.clear();
}

/* ---------------------------------------------------------------- 타입 */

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
}

export interface EllipseShape {
  x: number;
  y: number;
  rx: number;
  ry: number;
  fill: string;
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
  bg?: { color: string; radius: number; padX: number; padY: number; tail?: { side: 'left' | 'center' | 'right'; h: number } };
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
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ---------------------------------------------------------------- 텍스트 줄바꿈 */

interface Token {
  text: string;
  hl: boolean;
  space: boolean;
}

interface BlockOpts {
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
}

function tokenize(runs: Run[]): Token[] {
  const out: Token[] = [];
  for (const run of runs) {
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      out.push({ text: part, hl: run.hl, space: /^\s+$/.test(part) });
    }
  }
  return out;
}

function mergePlaced(placed: LaidRun[]): LaidRun[] {
  const out: LaidRun[] = [];
  for (const p of placed) {
    const last = out[out.length - 1];
    if (last && last.hl === p.hl && Math.abs(last.x + last.w - p.x) < 0.8) {
      last.text += p.text;
      last.w = p.x + p.w - last.x;
    } else {
      out.push({ ...p });
    }
  }
  return out;
}

function pushLine(lines: LaidLine[], placed: LaidRun[], y: number, lineH: number, maxW: number, align: Align) {
  const rawW = placed.length ? placed[placed.length - 1].x + placed[placed.length - 1].w : 0;
  const offset =
    align === 'center' ? Math.max(0, (maxW - rawW) / 2) : align === 'right' ? Math.max(0, maxW - rawW) : 0;
  const shifted = placed.map((p) => ({ ...p, x: p.x + offset }));
  lines.push({ runs: mergePlaced(shifted), w: rawW, y, h: lineH, blank: false });
}

function layoutLines(raw: string, o: BlockOpts): { lines: LaidLine[]; height: number } {
  const font = cssFont(o.family, o.weight, o.size);
  const lines: LaidLine[] = [];
  let y = 0;
  const lineH = o.size * o.lineHeight;
  const spaceW = measureText(' ', font, o.ls);

  for (const srcLine of raw.split('\n')) {
    if (srcLine.trim() === '') {
      const gap = Math.round(o.size * o.lineHeight * 0.52);
      lines.push({ runs: [], w: 0, y, h: gap, blank: true });
      y += gap;
      continue;
    }
    const tokens = tokenize(parseRuns(srcLine.replace(/\t/g, '    '), o.hlOn));
    let placed: LaidRun[] = [];
    let cursor = 0;
    let pendingSpace = false;

    const flush = () => {
      if (placed.length) {
        pushLine(lines, placed, y, lineH, o.maxW, o.align);
        y += lineH;
        placed = [];
      }
      cursor = 0;
      pendingSpace = false;
    };

    for (const tk of tokens) {
      const tw = measureText(tk.text, font, o.ls);
      if (tk.space) {
        if (placed.length) pendingSpace = true;
        continue;
      }
      const gap = pendingSpace ? spaceW : 0;
      if (placed.length && cursor + gap + tw > o.maxW) flush();
      const startGap = placed.length && pendingSpace ? spaceW : 0;
      // 공백까지 더해서 한 줄을 넘기는 경우 공백은 버린다
      if (!placed.length && startGap) cursor += startGap;
      if (tw > o.maxW && !placed.length) {
        // 한 단어가 줄 폭보다 길면 글자 단위로 쪼갠다
        let piece = '';
        for (const ch of tk.text) {
          const pw = measureText(piece + ch, font, o.ls);
          if (pw > o.maxW && piece) {
            placed.push({ text: piece, hl: tk.hl, x: cursor, w: measureText(piece, font, o.ls) });
            cursor += measureText(piece, font, o.ls);
            flush();
            piece = ch;
          } else {
            piece += ch;
          }
        }
        if (piece) {
          placed.push({ text: piece, hl: tk.hl, x: cursor, w: measureText(piece, font, o.ls) });
          cursor += measureText(piece, font, o.ls);
        }
        pendingSpace = false;
        continue;
      }
      const x = cursor + startGap;
      placed.push({ text: tk.text, hl: tk.hl, x, w: tw });
      cursor = x + tw;
      pendingSpace = false;
    }
    flush();
  }

  const height = lines.length ? lines[lines.length - 1].y + lines[lines.length - 1].h : 0;
  return { lines, height };
}

function makeBlock(
  raw: string,
  size: number,
  o: Omit<BlockOpts, 'size' | 'maxW'> & { size?: number },
  maxW: number,
  top = 0,
): TextBlock {
  const opts: BlockOpts = { ...o, size, maxW };
  const { lines, height } = layoutLines(raw.trim(), opts);
  return {
    x: 0,
    maxW,
    lines,
    size,
    family: o.family,
    weight: o.weight,
    ls: o.ls,
    color: o.color,
    align: o.align,
    height,
    top,
    stroke: o.stroke,
    shadow: o.shadow,
    rotate: o.rotate ?? 0,
    hollow: !!o.hollow,
  };
}

/* ---------------------------------------------------------------- 배치 */

function contentBox(deco: Deco, padX: number, H: number): Box {
  const bottomPad = Math.round(H * 0.14);
  switch (deco) {
    case 'browser': {
      const y = 30 + 56 + 46;
      return {
        x: 36 + 54,
        y,
        w: CANVAS_W - (36 + 54) * 2,
        h: H - y - (30 + 62),
      };
    }
    case 'pixel': {
      const y = Math.round(H * 0.11) + 24;
      return { x: padX + 24, y, w: CANVAS_W - (padX + 24) * 2, h: H - y - bottomPad };
    }
    case 'bar': {
      const y = Math.round(H * 0.115);
      return { x: padX + 30, y, w: CANVAS_W - (padX + 30) * 2, h: H - y - bottomPad };
    }
    default: {
      const y = Math.round(H * 0.11);
      return { x: padX, y, w: CANVAS_W - padX * 2, h: H - y - bottomPad };
    }
  }
}

/** 제목이 너무 커서 카드 밖으로 넘치지 않도록 줄 수/높이에 맞춰 크기를 줄인다. */
function fitTitleSize(
  raw: string,
  base: number,
  maxW: number,
  maxLines: number,
  maxHeight: number,
  o: Omit<BlockOpts, 'size' | 'maxW'>,
): number {
  let size = base;
  let guard = 0;
  while (size > 34 && guard < 26) {
    const { lines, height } = layoutLines(raw.trim(), { ...o, size, maxW });
    if (lines.length <= maxLines && height <= maxHeight) return size;
    size = Math.round(size * 0.94);
    guard += 1;
  }
  return size;
}

interface ComposeResult {
  blocks: TextBlock[];
  total: number;
}

function compose(card: Card, st: ThemeStyle, box: Box, hlOn: boolean, scale: number): ComposeResult {
  const isBody = card.role === 'body';
  const baseTitle = Math.round((isBody ? st.bodySize * 1.52 : st.titleSize) * scale);
  const bodySize = Math.round(st.bodySize * scale);
  const stroke = st.outline ? { color: st.outlineColor, width: st.outlineWidth } : null;
  const shadow = st.shadow
    ? { color: st.shadowColor, blur: st.shadowBlur, offsetX: st.shadowOffsetX, offsetY: st.shadowOffsetY }
    : null;

  const common = {
    family: st.titleFont,
    weight: st.titleWeight,
    ls: st.titleLetterSpacing,
    lineHeight: st.titleLineHeight,
    color: st.textColor,
    align: st.align,
    hlOn,
    stroke,
    shadow,
    rotate: st.titleRotate ?? 0,
    hollow: !!st.hollow,
  };

  const blocks: TextBlock[] = [];
  let total = 0;
  if (card.title.trim()) {
    const fit = fitTitleSize(
      card.title,
      baseTitle,
      box.w,
      isBody ? 3 : 3,
      isBody ? box.h * 0.3 : box.h * 0.44,
      common,
    );
    const b = makeBlock(card.title, fit, common, box.w);
    b.x = box.x;
    blocks.push(b);
    total += b.height;
  }
  if (card.body.trim()) {
    const b = makeBlock(
      card.body,
      bodySize,
      {
        ...common,
        family: st.bodyFont,
        weight: st.bodyWeight,
        ls: st.bodyLetterSpacing,
        lineHeight: st.bodyLineHeight,
        color: card.title.trim() ? st.subColor : st.textColor,
        rotate: 0,
        hollow: false,
      },
      box.w,
    );
    b.x = box.x;
    if (blocks.length) total += Math.round(bodySize * (isBody ? 0.62 : 0.78));
    blocks.push(b);
    total += b.height;
  }
  return { blocks, total };
}

function placeBlocks(card: Card, st: ThemeStyle, box: Box, hlOn: boolean): TextBlock[] {
  let scale = 1;
  let result = compose(card, st, box, hlOn, scale);
  const limit = box.h;
  let guard = 0;
  while (result.total > limit && scale > 0.5 && guard < 18) {
    scale *= 0.93;
    result = compose(card, st, box, hlOn, scale);
    guard += 1;
  }
  // 짧은 장은 여백만 남지 않도록 글자를 조금 키운다
  if (card.role === 'body' && result.total < limit * 0.52) {
    let up = scale;
    let upGuard = 0;
    while (up < 1.34 && upGuard < 12) {
      const next = up * 1.05;
      const trial = compose(card, st, box, hlOn, next);
      if (trial.total > limit * 0.88) break;
      up = next;
      result = trial;
      upGuard += 1;
    }
    scale = up;
  }

  const isBody = card.role === 'body';
  const gap = isBody ? Math.round(st.bodySize * scale * 0.62) : Math.round(st.bodySize * scale * 0.78);
  const bias = card.role === 'cover' ? (card.body.trim() ? 0.44 : 0.5) : isBody ? 0.45 : 0.5;
  let top = box.y + Math.round((box.h - result.total) * bias);
  if (top < box.y) top = box.y;
  for (let i = 0; i < result.blocks.length; i += 1) {
    const b = result.blocks[i];
    if (i > 0) top += gap;
    b.top = top;
    top += b.height;
  }
  return result.blocks;
}

/* ---------------------------------------------------------------- 칩(워터마크·페이지) */

function chipY(pos: GridPos, h: number, margin: number, size: number): number {
  const v = pos.split('-')[0];
  if (v === 'top') return margin;
  if (v === 'mid') return Math.round(h / 2 - size / 2);
  return h - margin - size;
}

function chipX(pos: GridPos, w: number, margin: number): { x: number; align: Align } {
  const hpos = pos.split('-')[1];
  if (hpos === 'left') return { x: margin, align: 'left' };
  if (hpos === 'center') return { x: w / 2, align: 'center' };
  return { x: w - margin, align: 'right' };
}

/* ---------------------------------------------------------------- 장식 */

function decoShapes(deco: Deco, box: Box, style: ThemeStyle, H: number): { rects: RectShape[]; ellipses: EllipseShape[] } {
  const rects: RectShape[] = [];
  const ellipses: EllipseShape[] = [];
  switch (deco) {
    case 'browser': {
      // 창 전체는 얇은 테두리만 (라임 그라데이션이 그대로 보이도록)
      rects.push({ x: 30, y: 30, w: CANVAS_W - 60, h: H - 60, r: 32, stroke: 'rgba(17,17,17,0.55)', lw: 3 });
      // 상단 브라우저 바
      rects.push({ x: 30, y: 30, w: CANVAS_W - 60, h: 56, r: 28, fill: 'rgba(252,252,250,0.96)' });
      rects.push({ x: 30, y: 62, w: CANVAS_W - 60, h: 24, r: 0, fill: 'rgba(252,252,250,0.96)' });
      rects.push({ x: 30, y: 86, w: CANVAS_W - 60, h: 2, r: 0, fill: 'rgba(17,17,17,0.14)' });
      [0, 1, 2].forEach((i) => {
        ellipses.push({ x: 76 + i * 26, y: 59, rx: 6, ry: 6, fill: i === 0 ? '#FF6058' : i === 1 ? '#FFBD2E' : '#28C840' });
      });
      const addW = 320;
      const x = CANVAS_W / 2 - addW / 2;
      rects.push({ x, y: 48, w: addW, h: 22, r: 11, fill: '#E9E9E4' });
      break;
    }
    case 'pixel': {
      rects.push({ x: 20, y: 20, w: CANVAS_W - 40, h: H - 40, r: 0, stroke: '#1A1A1A', lw: 12 });
      const sq = 22;
      for (const [x, y] of [
        [20, 20],
        [CANVAS_W - 20 - sq, 20],
        [20, H - 20 - sq],
        [CANVAS_W - 20 - sq, H - 20 - sq],
      ]) {
        rects.push({ x, y, w: sq, h: sq, r: 0, fill: '#1A1A1A' });
      }
      break;
    }
    case 'rule': {
      rects.push({ x: box.x, y: box.y - 56, w: 72, h: 6, r: 3, fill: style.textColor });
      rects.push({ x: box.x, y: box.y - 26, w: box.w, h: 1, r: 0, fill: 'rgba(35,38,43,0.16)' });
      break;
    }
    case 'bar': {
      rects.push({ x: box.x - 30, y: box.y, w: 8, h: box.h, r: 4, fill: style.accent });
      rects.push({ x: box.x, y: box.y - 48, w: box.w, h: 1, r: 0, fill: 'rgba(255,255,255,0.18)' });
      break;
    }
    case 'mint': {
      // 민트 박스 테마는 장식 없이 박스·진행 바로만 구성한다.
      break;
    }
    case 'blob': {
      ellipses.push({ x: CANVAS_W - 60, y: 90, rx: 300, ry: 300, fill: 'rgba(255,204,230,0.55)' });
      ellipses.push({ x: 40, y: H - 40, rx: 260, ry: 260, fill: 'rgba(219,254,89,0.16)' });
      rects.push({ x: 40, y: 40, w: CANVAS_W - 80, h: H - 80, r: 8, stroke: 'rgba(74,59,59,0.18)', lw: 2 });
      break;
    }
    default:
      break;
  }
  return { rects, ellipses };
}

/* ---------------------------------------------------------------- 레이아웃 프리셋 */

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
};

interface Ctx {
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

interface Placed {
  blocks: TextBlock[];
  rects: RectShape[];
  bubbles?: BubbleShape[];
  chips: Chip[];
}

function titleOpts(c: Ctx, over: Partial<Omit<BlockOpts, 'size' | 'maxW'>> = {}): Omit<BlockOpts, 'size' | 'maxW'> {
  const st = c.st;
  return {
    family: st.titleFont,
    weight: st.titleWeight,
    ls: st.titleLetterSpacing,
    lineHeight: st.titleLineHeight,
    color: st.textColor,
    align: st.align,
    hlOn: c.hlOn,
    stroke: st.outline ? { color: st.outlineColor, width: st.outlineWidth } : null,
    shadow: st.shadow
      ? { color: st.shadowColor, blur: st.shadowBlur, offsetX: st.shadowOffsetX, offsetY: st.shadowOffsetY }
      : null,
    rotate: st.titleRotate ?? 0,
    hollow: !!st.hollow,
    ...over,
  };
}

function bodyOpts(c: Ctx, over: Partial<Omit<BlockOpts, 'size' | 'maxW'>> = {}): Omit<BlockOpts, 'size' | 'maxW'> {
  const st = c.st;
  return {
    family: st.bodyFont,
    weight: st.bodyWeight,
    ls: st.bodyLetterSpacing,
    lineHeight: st.bodyLineHeight,
    color: c.card.title.trim() ? st.subColor : st.textColor,
    align: st.align,
    hlOn: c.hlOn,
    stroke: st.outline ? { color: st.outlineColor, width: st.outlineWidth } : null,
    shadow: st.shadow
      ? { color: st.shadowColor, blur: st.shadowBlur, offsetX: st.shadowOffsetX, offsetY: st.shadowOffsetY }
      : null,
    ...over,
  };
}

/** 제목을 주어진 폭·높이 안에 들어가도록 줄여서 만든다. */
function fitText(
  raw: string,
  size: number,
  o: Omit<BlockOpts, 'size' | 'maxW'>,
  maxW: number,
  maxHeight: number,
  maxLines = 60,
): TextBlock {
  const fit = fitTitleSize(raw, size, maxW, maxLines, maxHeight, o);
  return makeBlock(raw, fit, o, maxW);
}

/** k(0.5~1) 배율로 만든 블록이 limit 안에 들어올 때까지 줄인다. */
function fitScale(build: (k: number) => { blocks: TextBlock[]; total: number }, limit: number): TextBlock[] {
  let k = 1;
  let r = build(1);
  let guard = 0;
  while (r.total > limit && k > 0.52 && guard < 16) {
    k *= 0.93;
    r = build(k);
    guard += 1;
  }
  return r.blocks;
}

/** 블록을 위에서부터 gap 간격으로 쌓고 마지막 y 를 돌려준다. */
function stackBlocks(blocks: TextBlock[], top: number, gap: number): number {
  let y = top;
  for (let i = 0; i < blocks.length; i += 1) {
    if (i > 0) y += gap;
    blocks[i].top = y;
    y += blocks[i].height;
  }
  return y - top;
}

function stackHeight(blocks: TextBlock[], gap: number): number {
  return blocks.reduce((n, b, i) => n + b.height + (i ? gap : 0), 0);
}

/** 사진 위 글자를 살리는 스크림 색 — 글자가 밝으면 어둡게, 어두우면 밝게 깐다. */
function scrim(textColor: string, alpha: number): string {
  return isLight(textColor) ? `rgba(0, 0, 0, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
}

/** 테마 배경 위에 한 단 올라온 면(분할형 하단 카드) */
function panelSurface(st: ThemeStyle): string {
  if (st.bgType === 'photo') return isLight(st.textColor) ? 'rgba(18, 18, 20, 0.62)' : 'rgba(255, 255, 255, 0.9)';
  const bg = st.bgType === 'gradient' ? mix(st.gradFrom, st.gradTo, 0.5) : st.bgSolid;
  return isLight(bg) ? mix(bg, '#000000', 0.07) : mix(bg, '#FFFFFF', 0.1);
}

function isBodyCard(card: Card): boolean {
  return card.role === 'body';
}

/* --- 2. magazine: 상단 55~60% 비우고 하단 1/3 에 글 ------------------------- */

function layoutMagazine(c: Ctx): Placed {
  const { card, st, frame, H } = c;
  const rects: RectShape[] = [];
  const top = Math.max(frame.y, Math.round(H * 0.55));
  const bottom = H - Math.round(H * 0.14);
  const box: Box = { x: frame.x, y: top, w: frame.w, h: Math.max(180, bottom - top) };

  if (c.photo) {
    rects.push({
      x: 0,
      y: Math.round(H * 0.5),
      w: CANVAS_W,
      h: H - Math.round(H * 0.5),
      r: 0,
      grad: { from: scrim(st.textColor, 0), to: scrim(st.textColor, 0.75), angle: 180 },
    });
  } else {
    const ruleW = 96;
    const rx = st.align === 'center' ? box.x + (box.w - ruleW) / 2 : st.align === 'right' ? box.x + box.w - ruleW : box.x;
    rects.push({ x: rx, y: box.y - 34, w: ruleW, h: 8, r: 4, fill: st.accent });
  }

  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.46) : Math.round(st.titleSize * 0.94);
  const build = (k: number) => {
    const blocks: TextBlock[] = [];
    if (card.title.trim()) {
      blocks.push(fitText(card.title, Math.round(baseTitle * k), titleOpts(c), box.w, Math.round(box.h * 0.55), 3));
    }
    if (card.body.trim()) {
      blocks.push(
        fitText(card.body, Math.round(st.bodySize * 0.95 * k), bodyOpts(c), box.w, Math.round(box.h * 0.55)),
      );
    }
    const gap = Math.round(st.bodySize * 0.6 * k);
    return { blocks, total: stackHeight(blocks, gap) };
  };
  const blocks = fitScale(build, box.h);
  const gap = Math.round(st.bodySize * 0.6);
  const total = stackHeight(blocks, gap);
  stackBlocks(blocks, box.y + Math.max(0, box.h - total), gap);
  for (const b of blocks) b.x = box.x;
  return { blocks, rects, chips: [] };
}

/* --- 3. badge-list: 알약 배지 + 좌측 정렬 리스트 --------------------------- */

function badgeText(card: Card, index: number): string {
  if (card.role === 'cover') return 'COVER';
  if (card.role === 'ending') return 'ENDING';
  return String(index + 1).padStart(2, '0');
}

function layoutBadgeList(c: Ctx, index: number): Placed {
  const { card, st, frame } = c;
  const rects: RectShape[] = [];
  const chips: Chip[] = [];
  const box: Box = { ...frame };

  const badgeSize = Math.max(24, Math.round(st.bodySize * 0.62));
  const padX = Math.round(badgeSize * 0.72);
  const padY = Math.round(badgeSize * 0.3);
  const badgeH = Math.round(badgeSize * 1.14 + padY * 2);
  chips.push({
    text: badgeText(card, index),
    x: box.x,
    y: box.y + padY,
    size: badgeSize,
    weight: 700,
    family: 'Pretendard',
    color: st.accentText,
    align: 'left',
    bg: { color: st.accent, radius: 999, padX, padY },
  });

  const textTop = box.y + badgeH + 40;
  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.5) : Math.round(st.titleSize * 0.86);
  const build = (k: number) => {
    const blocks: TextBlock[] = [];
    if (card.title.trim()) {
      blocks.push(fitText(card.title, Math.round(baseTitle * k), titleOpts(c, { align: 'left' }), box.w, Math.round((box.h - badgeH) * 0.45), 3));
    }
    if (card.body.trim()) {
      blocks.push(
        fitText(
          card.body,
          Math.round(st.bodySize * 0.96 * k),
          bodyOpts(c, { align: 'left' }),
          box.w - 34,
          Math.round((box.h - badgeH) * 0.7),
        ),
      );
    }
    const gap = Math.round(st.bodySize * (card.title.trim() ? 0.66 : 0.5) * k);
    return { blocks, total: stackHeight(blocks, gap) };
  };
  const avail = box.h - badgeH - 40;
  let blocks = fitScale(build, avail);
  const gap = Math.round(st.bodySize * (card.title.trim() ? 0.66 : 0.5));
  // 짧은 장은 빈 공간만 남지 않도록 조금 키운다
  let total = stackHeight(blocks, gap);
  if (total < avail * 0.66) {
    let k = 1;
    for (let guard = 0; guard < 14; guard += 1) {
      const next = k * 1.06;
      const trial = build(next);
      if (trial.total > avail * 0.9) break;
      k = next;
      blocks = trial.blocks;
      total = trial.total;
    }
  }
  stackBlocks(blocks, textTop, gap);

  // 본문 왼쪽의 얇은 포인트 라인 (리스트 느낌)
  const bodyBlock = blocks[blocks.length - 1];
  if (blocks.length && card.body.trim()) {
    rects.push({ x: box.x, y: bodyBlock.top - 6, w: 6, h: bodyBlock.height + 12, r: 3, fill: st.accent });
    for (const b of blocks) if (b !== bodyBlock) b.x = box.x;
    bodyBlock.x = box.x + 26;
  }
  for (const b of blocks) if (b.x === 0) b.x = box.x;
  return { blocks, rects, chips };
}

/* --- 4. quote: 큰 따옴표 + 포인트 라인 ----------------------------------- */

function layoutQuote(c: Ctx): Placed {
  const { card, st, frame, H } = c;
  const rects: RectShape[] = [];
  const box: Box = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
  const centered = st.align === 'center';
  const textW = Math.round(box.w * (centered ? 0.96 : 0.94));
  const textX = centered ? box.x + (box.w - textW) / 2 : box.x + 40;

  if (c.photo) {
    rects.push({
      x: Math.round(CANVAS_W * 0.04),
      y: Math.round(H * 0.16),
      w: Math.round(CANVAS_W * 0.92),
      h: Math.round(H * 0.66),
      r: 44,
      fill: scrim(st.textColor, 0.42),
    });
  }

  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.66) : Math.round(st.titleSize * 0.96);
  const quoteSize = Math.round(baseTitle * 0.86);
  const build = (k: number) => {
    const blocks: TextBlock[] = [];
    if (card.title.trim()) {
      blocks.push(
        fitText(card.title, Math.round(baseTitle * k), titleOpts(c, { align: st.align }), textW, Math.round(box.h * 0.42), 4),
      );
    }
    if (card.body.trim()) {
      blocks.push(
        fitText(card.body, Math.round(st.bodySize * 1.04 * k), bodyOpts(c, { align: st.align }), textW, Math.round(box.h * 0.42)),
      );
    }
    const gap = Math.round(st.bodySize * 0.72 * k);
    return { blocks, total: stackHeight(blocks, gap) };
  };
  const markH = Math.round(quoteSize * 0.9);
  const blocks = fitScale(build, box.h - markH);
  const gap = Math.round(st.bodySize * 0.72);
  const total = stackHeight(blocks, gap);
  const contentH = total + markH + 18;
  const top = box.y + Math.max(0, Math.round((box.h - contentH) * 0.5));
  for (const b of blocks) b.x = textX;

  const mark: TextBlock = {
    x: 0,
    maxW: textW,
    lines: [
      {
        runs: [{ text: '\u201C', hl: false, x: 0, w: measureText('\u201C', cssFont(st.titleFont, st.titleWeight, quoteSize), 0) }],
        w: 0,
        y: 0,
        h: Math.round(quoteSize * 1.1),
        blank: false,
      },
    ],
    size: quoteSize,
    family: st.titleFont,
    weight: st.titleWeight,
    ls: 0,
    color: withAlpha(st.accent, isLight(st.bgType === 'gradient' ? st.gradFrom : st.bgSolid) ? 0.9 : 0.85),
    align: st.align,
    height: Math.round(quoteSize * 1.1),
    top,
    stroke: null,
    shadow: null,
  };
  mark.x = centered ? box.x + box.w / 2 : textX;
  if (!centered) mark.lines[0].runs[0].x = 0;
  if (centered) {
    const w = mark.lines[0].runs[0].w;
    mark.lines[0].runs[0].x = -w / 2;
  }
  const allBlocks = [mark, ...blocks];
  stackBlocks(blocks, top + markH + 18, gap);

  const last = blocks[blocks.length - 1];
  if (blocks.length && !centered) {
    rects.push({ x: textX - 28, y: top + 4, w: 8, h: Math.max(60, last.top + last.height - top - 8), r: 4, fill: st.accent });
  }
  return { blocks: allBlocks, rects, chips: [] };
}

/* --- 5. split: 상단 포인트 블록 + 하단 카드 ------------------------------ */

function layoutSplit(c: Ctx): Placed {
  const { card, st, frame } = c;
  const rects: RectShape[] = [];
  const hasTitle = !!card.title.trim();
  const hasBody = !!card.body.trim();
  if (!hasTitle && !hasBody) {
    return { blocks: placeBlocks(card, st, frame, c.hlOn), rects, chips: [] };
  }

  const gapPx = 22;
  const topH = hasBody ? Math.round(frame.h * 0.42) : frame.h;
  const topRect: Box = { x: frame.x, y: frame.y, w: frame.w, h: topH };
  const panel: Box = hasTitle
    ? { x: frame.x, y: frame.y + topH + gapPx, w: frame.w, h: Math.max(120, frame.h - topH - gapPx) }
    : { ...frame };
  const radius = 34;

  if (hasTitle) rects.push({ x: topRect.x, y: topRect.y, w: topRect.w, h: topRect.h, r: radius, fill: st.accent });
  if (hasBody) rects.push({ x: panel.x, y: panel.y, w: panel.w, h: panel.h, r: radius, fill: panelSurface(st) });

  const innerX = 40;
  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.6) : Math.round(st.titleSize * 0.8);
  const titleW = topRect.w - innerX * 2;
  const blocks: TextBlock[] = [];
  let bodyBlock: TextBlock | null = null;
  let titleBlock: TextBlock | null = null;
  if (card.title.trim()) {
    titleBlock = fitText(
      card.title,
      baseTitle,
      titleOpts(c, { align: 'left', color: st.accentText, stroke: null, shadow: null }),
      titleW,
      topRect.h - 48,
      3,
    );
    titleBlock.x = topRect.x + innerX;
    blocks.push(titleBlock);
  }
  if (card.body.trim()) {
    bodyBlock = fitText(
      card.body,
      Math.round(st.bodySize * 0.98),
      bodyOpts(c, { align: 'left', color: st.textColor }),
      panel.w - innerX * 2,
      panel.h - 48,
    );
    bodyBlock.x = panel.x + innerX;
    blocks.push(bodyBlock);
  }
  if (titleBlock) {
    titleBlock.top = topRect.y + Math.max(12, Math.round((topRect.h - titleBlock.height) / 2));
  }
  if (bodyBlock) {
    bodyBlock.top = panel.y + Math.max(12, Math.round((panel.h - bodyBlock.height) / 2));
  }
  return { blocks, rects, chips: [] };
}

/* --- 6. big-cover: 큰 제목 훅 ------------------------------------------- */

function layoutBigCover(c: Ctx): Placed {
  const { card, st, frame, H } = c;
  const rects: RectShape[] = [];
  const box: Box = { ...frame };
  if (c.photo) {
    rects.push({
      x: 0,
      y: Math.round(H * 0.2),
      w: CANVAS_W,
      h: Math.round(H * 0.62),
      r: 0,
      grad: { from: scrim(st.textColor, 0), to: scrim(st.textColor, 0.62), angle: 180 },
    });
    rects.push({
      x: 0,
      y: Math.round(H * 0.51),
      w: CANVAS_W,
      h: Math.round(H * 0.31),
      r: 0,
      grad: { from: scrim(st.textColor, 0.62), to: scrim(st.textColor, 0), angle: 180 },
    });
  }

  const body = card.body.trim();
  const bodyShort = body.length > 0 && body.length <= 60 && !body.includes('\n');
  const baseTitle = Math.round(st.titleSize * 1.34);
  const build = (k: number) => {
    const blocks: TextBlock[] = [];
    if (body && bodyShort) {
      blocks.push(
        fitText(
          body,
          Math.round(st.bodySize * 0.82 * k),
          bodyOpts(c, { align: st.align, ls: st.bodyLetterSpacing + 1.5, color: st.subColor }),
          box.w,
          Math.round(box.h * 0.2),
        ),
      );
    }
    if (card.title.trim()) {
      blocks.push(fitText(card.title, Math.round(baseTitle * k), titleOpts(c), box.w, Math.round(box.h * 0.62), 3));
    }
    if (body && !bodyShort) {
      blocks.push(
        fitText(body, Math.round(st.bodySize * 0.86 * k), bodyOpts(c), box.w, Math.round(box.h * 0.24)),
      );
    }
    const gap = Math.round(st.bodySize * 0.84 * k);
    return { blocks, total: stackHeight(blocks, gap) };
  };
  const blocks = fitScale(build, box.h * 0.94);
  const gap = Math.round(st.bodySize * 0.84);
  const total = stackHeight(blocks, gap);
  const top = box.y + Math.max(0, Math.round((box.h - total) * 0.48));
  stackBlocks(blocks, top, gap);
  for (const b of blocks) b.x = box.x;

  const titleIdx = body && bodyShort ? 1 : 0;
  const titleBlock = card.title.trim() ? blocks[titleIdx] : undefined;
  if (titleBlock) {
    const barW = 132;
    const bx = st.align === 'center' ? box.x + (box.w - barW) / 2 : st.align === 'right' ? box.x + box.w - barW : box.x;
    rects.push({ x: bx, y: titleBlock.top + titleBlock.height + 26, w: barW, h: 12, r: 6, fill: st.accent });
  }
  return { blocks, rects, chips: [] };
}

/* --- 7. diagonal: 좌상단 제목 + 우하단 본문 (사진 피사체를 비켜 감) ------- */

function layoutDiagonal(c: Ctx): Placed {
  const { card, st, frame, H } = c;
  const rects: RectShape[] = [];
  const hasTitle = !!card.title.trim();
  const hasBody = !!card.body.trim();
  if (!hasTitle && !hasBody) return { blocks: [], rects, chips: [] };

  const titleW = Math.round(frame.w * (hasBody ? 0.62 : 0.76));
  const titleBox: Box = {
    x: frame.x,
    y: frame.y,
    w: titleW,
    h: Math.round(frame.h * (hasBody ? 0.4 : 0.64)),
  };
  const bodyW = Math.round(frame.w * 0.54);
  const bodyX = frame.x + frame.w - bodyW;

  if (c.photo) {
    rects.push({
      x: 0,
      y: 0,
      w: CANVAS_W,
      h: Math.round(H * 0.46),
      r: 0,
      grad: { from: scrim(st.textColor, 0.6), to: scrim(st.textColor, 0), angle: 180 },
    });
    rects.push({
      x: 0,
      y: Math.round(H * 0.56),
      w: CANVAS_W,
      h: H - Math.round(H * 0.56),
      r: 0,
      grad: { from: scrim(st.textColor, 0), to: scrim(st.textColor, 0.66), angle: 180 },
    });
  } else {
    rects.push({ x: frame.x, y: frame.y, w: 76, h: 8, r: 4, fill: st.accent });
  }

  const blocks: TextBlock[] = [];
  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.36) : Math.round(st.titleSize * 0.88);
  if (hasTitle) {
    const title = fitText(card.title, baseTitle, titleOpts(c, { align: 'left' }), titleBox.w, titleBox.h, 3);
    title.x = titleBox.x;
    title.top = c.photo ? titleBox.y : titleBox.y + 30;
    blocks.push(title);
  }
  if (hasBody) {
    const body = fitText(
      card.body,
      Math.round(st.bodySize * 0.94),
      bodyOpts(c, { align: 'right', color: hasTitle ? st.subColor : st.textColor }),
      bodyW,
      Math.round(frame.h * 0.46),
      7,
    );
    body.x = bodyX;
    body.top = Math.max(frame.y + Math.round(frame.h * 0.46), frame.y + frame.h - body.height);
    // 본문 글자 위 짧은 포인트 라인 — 오른쪽 정렬 리듬
    rects.push({ x: bodyX + bodyW - 64, y: body.top - 30, w: 64, h: 6, r: 3, fill: st.accent });
    blocks.push(body);
  }
  return { blocks, rects, chips: [] };
}

/* --- 8. top-hero: 상단 35% 제목 히어로 + 하단 캡션 ----------------------- */

function layoutTopHero(c: Ctx): Placed {
  const { card, st, frame, H } = c;
  const rects: RectShape[] = [];
  const hasTitle = !!card.title.trim();
  const body = card.body.trim();
  const heroH = Math.max(200, Math.min(Math.round(H * 0.36), Math.round(frame.h * 0.68)));
  const hero: Box = { x: frame.x, y: frame.y, w: frame.w, h: heroH };
  const kicker = hasTitle && body && charCount(body) <= 48 && !body.includes('\n') ? body : '';
  const captionOn = !!body && !kicker && hasTitle;

  if (c.photo) {
    rects.push({
      x: 0,
      y: 0,
      w: CANVAS_W,
      h: Math.round(frame.y + heroH + H * 0.08),
      r: 0,
      grad: { from: scrim(st.textColor, 0.72), to: scrim(st.textColor, 0), angle: 180 },
    });
    if (captionOn) {
      rects.push({
        x: 0,
        y: Math.round(H * 0.7),
        w: CANVAS_W,
        h: H - Math.round(H * 0.7),
        r: 0,
        grad: { from: scrim(st.textColor, 0), to: scrim(st.textColor, 0.62), angle: 180 },
      });
    }
  }

  const baseTitle = isBodyCard(card) ? Math.round(st.bodySize * 1.5) : Math.round(st.titleSize * 1.08);
  const blocks: TextBlock[] = [];
  if (kicker) {
    blocks.push(
      fitText(
        kicker,
        Math.round(st.bodySize * 0.7),
        bodyOpts(c, { ls: st.bodyLetterSpacing + 1.4, color: st.subColor }),
        hero.w,
        Math.round(hero.h * 0.22),
        1,
      ),
    );
  }
  if (hasTitle) {
    blocks.push(
      fitText(card.title, baseTitle, titleOpts(c), hero.w, Math.round(hero.h * (kicker ? 0.64 : 0.84)), 3),
    );
  } else if (body) {
    blocks.push(
      fitText(body, Math.round(st.bodySize * 1.08), bodyOpts(c, { color: st.textColor }), hero.w, Math.round(hero.h * 0.84), 4),
    );
  }
  const gap = Math.round(st.bodySize * 0.46);
  const total = stackHeight(blocks, gap);
  stackBlocks(blocks, hero.y + Math.max(0, Math.round((hero.h - total) * 0.46)), gap);
  for (const b of blocks) b.x = hero.x;

  if (captionOn) {
    const caption = fitText(
      body,
      Math.round(st.bodySize * 0.74),
      bodyOpts(c, { color: st.subColor }),
      frame.w,
      Math.round(frame.h * 0.24),
      3,
    );
    caption.x = frame.x;
    caption.top = frame.y + frame.h - caption.height;
    blocks.push(caption);
  }
  return { blocks, rects, chips: [] };
}

function layoutPreset(
  preset: CardLayoutPreset,
  c: Ctx,
  index: number,
): Placed {
  switch (preset) {
    case 'magazine':
      return layoutMagazine(c);
    case 'badge-list':
      return layoutBadgeList(c, index);
    case 'quote':
      return layoutQuote(c);
    case 'split':
      return layoutSplit(c);
    case 'big-cover':
      return layoutBigCover(c);
    case 'top-hero':
      return layoutTopHero(c);
    case 'diagonal':
      return layoutDiagonal(c);
    case 'mint':
      return layoutMint(c, index);
    default:
      return { blocks: placeBlocks(c.card, c.st, c.frame, c.hlOn), rects: [], chips: [] };
  }
}

/* ---------------------------------------------------------------- 서브 태그 */

/**
 * 캡컷 자막식 서브 태그(기울인 형광펜 / 화이트 라벨) 한 개.
 * `top` 은 태그 박스의 윗변, `x`/`align` 은 글자 정렬 기준점이다.
 */
function makeSubTag(
  st: ThemeStyle,
  text: string,
  top: number,
  x: number,
  align: Align,
): { chip: Chip; height: number } {
  const style = st.subTagStyle ?? 'none';
  const tilted = style === 'tilted-hl';
  const bubble = style === 'speech-bubble';
  const size = Math.max(22, Math.round(st.bodySize * (bubble ? 0.56 : 0.52)));
  const padX = Math.round(size * (tilted ? 0.52 : bubble ? 0.86 : 0.7));
  const padY = Math.round(size * (tilted ? 0.2 : bubble ? 0.42 : 0.3));
  const tailH = bubble ? Math.round(size * 0.42) : 0;
  const bg = bubble
    ? { color: bubbleFill(st), radius: Math.round(size * 0.9), padX, padY, tail: { side: align === 'center' ? ('center' as const) : ('left' as const), h: tailH } }
    : {
        color: tilted ? st.accent : '#FFFFFF',
        radius: tilted ? Math.round(size * 0.22) : 999,
        padX,
        padY,
      };
  return {
    height: Math.round(size * 1.14 + padY * 2 + tailH),
    chip: {
      text,
      x,
      y: top + padY,
      size,
      weight: 700,
      family: st.subTagFont || 'Pretendard',
      align,
      color: bubble ? bubbleText(st) : tilted ? st.accentText : '#141414',
      bg,
      ...(tilted ? { rotate: -4 } : {}),
    },
  };
}

/**
 * 말풍선- 태그/카드 바탕색: 배경이 어두우면 흰 말풍선, 밝으면 포인트 색 말풍선.
 * (테마 대비색 원칙 — 흰 바탕에 흰 말풍선이 되는 일을 막는다)
 */
function bubbleFill(st: ThemeStyle): string {
  if (st.bgType === 'photo') return '#FFFFFF';
  const bg = st.bgType === 'gradient' ? mix(st.gradFrom, st.gradTo, 0.5) : st.bgSolid;
  return isLight(bg) ? st.accent : '#FFFFFF';
}

/** 말풍선 안 글자색 — 바탕이 포인트 색이면 accentText, 흰색이면 어두운 글자. */
function bubbleText(st: ThemeStyle): string {
  if (st.bgType === 'photo') return '#141414';
  const bg = st.bgType === 'gradient' ? mix(st.gradFrom, st.gradTo, 0.5) : st.bgSolid;
  return isLight(bg) ? st.accentText : '#141414';
}

/** 본문을 감싸는 말풍선 카드 — 글자 줄의 실제 폭·높이에서 계산한다. */
function bodyBubble(block: TextBlock, st: ThemeStyle): BubbleShape | null {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const line of block.lines) {
    for (const run of line.runs) {
      minX = Math.min(minX, block.x + run.x);
      maxX = Math.max(maxX, block.x + run.x + run.w);
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
  const padX = Math.round(block.size * 0.7);
  const padY = Math.round(block.size * 0.62);
  const tailH = Math.round(block.size * 0.6);
  const x = Math.max(26, minX - padX);
  const right = Math.min(CANVAS_W - 26, maxX + padX);
  const y = Math.max(26, block.top - padY);
  // 글자색이 밝으면 어두운 말풍선, 어두우면 흰 말풍선 — 글자가 묻히지 않게
  const lightText = isLight(st.textColor);
  return {
    x,
    y,
    w: Math.max(120, right - x),
    h: Math.round(block.height + padY * 2),
    r: Math.round(Math.min(block.size * 1.15, 46)),
    fill: lightText ? 'rgba(20,20,22,0.9)' : '#FFFFFF',
    stroke: lightText ? 'rgba(255,255,255,0.12)' : 'rgba(20,20,20,0.08)',
    lw: 2,
    variant: 'imessage',
    tail: { x: Math.round(block.size * 0.7), w: Math.round(block.size * 0.8), h: tailH },
  };
}

/** 태그 문구: 사용자가 적은 값 → 워터마크 계정 → 장 역할·번호 순으로 정한다. */
function subTagText(card: Card, doc: Doc, pageIndex: number): string {
  const own = (card.style.subTagText ?? '').trim();
  if (own) return own;
  const handle = doc.watermark.on ? doc.watermark.text.trim().replace(/^@+/, '') : '';
  if (handle) return handle;
  if (card.role === 'cover') return 'COVER';
  if (card.role === 'ending') return 'ENDING';
  return String(pageIndex + 1).padStart(2, '0');
}

/* ---------------------------------------------------------------- 말풍선 스티커 */

/** 스티커 바탕·글자·테두리 색. 글자가 항상 읽히도록 대비를 고정해 둔다. */
/** 말풍선 팔레트·여백은 단일 디자인 루트가 원본이다. */
import { BUBBLE_PALETTE, bubbleMetrics, stickerTail } from '../design-kit/bubbles';
import { seedOf } from '../design-kit/text';


/**
 * 카드 위 말풍선 스티커들 → 그리기 좌표.
 * 좌표는 캔버스 대비 %(말풍선 중심)이고, 카드 밖으로 나가면 가장자리로 붙여 준다.
 */
export function layoutStickers(card: Card, H: number): StickerDraw[] {
  const out: StickerDraw[] = [];
  for (const s of card.stickers ?? []) {
    const raw = (s.text ?? '').replace(/\r\n?/g, '\n');
    const text = raw.trim();
    if (!text) continue;
    const size = Math.max(16, Math.min(120, Math.round(s.size || 40)));
    const pal = BUBBLE_PALETTE[s.style] ?? BUBBLE_PALETTE.white;
    const kind: BubbleShapeKind = s.shape ?? DEFAULT_BUBBLE_SHAPE;
    const m = bubbleMetrics(kind, size);
    const family = s.font || 'Pretendard';
    const weight = s.weight ?? 700;
    const opts = {
      family,
      weight,
      ls: -0.4,
      lineHeight: 1.28,
      color: pal.text,
      align: 'center' as Align,
      hlOn: false,
      stroke: null,
      shadow: null,
    };
    const maxW = Math.round(CANVAS_W * 0.62);
    const wide = layoutLines(text, { ...opts, size, maxW });
    let textW = 0;
    for (const line of wide.lines) textW = Math.max(textW, line.w);
    textW = Math.max(1, Math.ceil(textW));
    // 정확한 글자 폭으로 한 번 더 — 가운데 정렬 기준을 말풍선 안쪽으로 맞춘다
    const tight = textW < maxW ? layoutLines(text, { ...opts, size, maxW: textW }) : wide;
    const bw = Math.round(textW + m.padX * 2);
    const bh = Math.round(tight.height + m.padY * 2);
    const tail = stickerTail(s.tail, m, bw, bh);
    const tailLen = tail ? tail.h : 0;
    const pad = m.bleed;
    const cx = (Math.max(0, Math.min(100, s.x)) / 100) * CANVAS_W;
    const cy = (Math.max(0, Math.min(100, s.y)) / 100) * H;
    const bx = Math.max(12 + pad, Math.min(CANVAS_W - bw - 12 - pad, Math.round(cx - bw / 2)));
    const by = Math.max(12 + pad, Math.min(H - bh - tailLen - 12 - pad, Math.round(cy - bh / 2)));
    const block: TextBlock = {
      x: bx + Math.round((bw - textW) / 2),
      maxW: textW,
      lines: tight.lines,
      size,
      family,
      weight,
      ls: opts.ls,
      color: pal.text,
      align: 'center',
      height: tight.height,
      top: by + Math.round((bh - tight.height) / 2),
      stroke: null,
      shadow: null,
      rotate: 0,
      hollow: false,
    };
    out.push({
      id: s.id,
      bubble: {
        x: bx,
        y: by,
        w: bw,
        h: bh,
        r: m.radius,
        fill: pal.fill,
        stroke: pal.stroke,
        lw: 2,
        variant: kind,
        pad,
        seed: seedOf(`${s.id}:${kind}:${bw}x${bh}`),
        tail,
      },
      text: block,
      rotate: Math.max(-45, Math.min(45, s.rotate ?? 0)),
      cx: bx + bw / 2,
      cy: by + bh / 2,
    });
  }
  return out;
}

/* --- 9. mint: 크리에이터 민트 박스 ---------------------------------------- */

/**
 * 크리에이터 민트 박스 — 2026-12-09 레퍼런스 2장을 레이아웃으로 옮겼다.
 *  · 표지(`A1F94C56…jpg`): 가운데 형광 민트 빅타이틀 + 위/아래 흰 라벨 박스
 *  · 본문(`IMG_2453…jpg`): 민트 번호 칸 + 흰 제목 칸 헤더, 이미지 영역, 하단 진행 바
 * 박스는 모두 직각이고 테두리는 얇은 검정 한 줄이다.
 */
function layoutMint(c: Ctx, index: number): Placed {
  const { card, st, frame, H, photo } = c;
  const rects: RectShape[] = [];
  const chips: Chip[] = [];
  const blocks: TextBlock[] = [];
  const ink = '#111111';
  const accent = st.accent || '#00F5D4';
  const border = Math.max(2, Math.round(Math.min(CANVAS_W, H) * 0.0018));
  const contentW = Math.min(frame.w, CANVAS_W - frame.x * 2);
  const lines = (card.body ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const num = String(index + 1).padStart(2, '0');
  const cover = card.role !== 'body';

  if (cover) {
    // 위·아래 흰 라벨 박스
    const labelSize = Math.round(st.bodySize * 0.9);
    const labelH = Math.round(st.bodySize * 1.7);
    const fontStr = cssFont(st.bodyFont, 700, labelSize);
    const drawLabel = (text: string, top: number) => {
      if (!text) return;
      const w = Math.min(contentW, Math.ceil(measureText(text, fontStr, 0)) + Math.round(st.bodySize * 1.8));
      const x = Math.round(frame.x + (contentW - w) / 2);
      rects.push({ x, y: top, w, h: labelH, r: 0, fill: '#FFFFFF', stroke: ink, lw: border });
      chips.push({
        text,
        x: x + w / 2,
        y: top + labelH / 2,
        size: labelSize,
        weight: 700,
        family: st.bodyFont,
        color: ink,
        align: 'center',
      });
    };
    if (lines.length) drawLabel(lines[0], Math.round(frame.y + H * 0.04));
    if (lines.length > 1) drawLabel(lines[lines.length - 1], Math.round(H - frame.y - H * 0.04 - labelH));

    const titleText = card.title.trim();
    if (titleText) {
      const tb = fitText(
        titleText,
        Math.round(st.titleSize * 1.06),
        titleOpts(c, { color: accent, align: 'center', stroke: null, shadow: null, lineHeight: 1.06 }),
        contentW,
        Math.round(H * 0.5),
        3,
      );
      tb.x = frame.x;
      tb.top = Math.round(H * 0.5 - tb.height / 2);
      blocks.push(tb);
    }
    if (photo) {
      rects.unshift({
        x: 0,
        y: 0,
        w: CANVAS_W,
        h: H,
        r: 0,
        grad: { from: 'rgba(0,0,0,0.22)', to: 'rgba(0,0,0,0.38)', angle: 180 },
      });
    }
    return { blocks, rects, chips };
  }

  // 본문 — 민트 번호 칸 + 흰 제목 칸 헤더
  const headH = Math.max(104, Math.round(st.titleSize * 0.92));
  const cell = headH;
  const whiteW = contentW - cell;
  rects.push({ x: frame.x, y: frame.y, w: cell, h: headH, r: 0, fill: accent, stroke: ink, lw: border });
  rects.push({ x: frame.x + cell, y: frame.y, w: whiteW, h: headH, r: 0, fill: '#FFFFFF', stroke: ink, lw: border });
  chips.push({
    text: num,
    x: frame.x + cell / 2,
    y: frame.y + headH / 2,
    size: Math.round(headH * 0.44),
    weight: 800,
    family: st.bodyFont,
    color: ink,
    align: 'center',
  });
  if (card.title.trim()) {
    const tb = fitText(
      card.title,
      Math.round(headH * 0.46),
      { ...bodyOpts(c), weight: 700, color: ink, align: 'left', stroke: null, shadow: null },
      whiteW - Math.round(headH * 0.5),
      Math.round(headH * 0.72),
      1,
    );
    tb.x = frame.x + cell + Math.round(headH * 0.26);
    tb.top = frame.y + Math.round((headH - tb.height) / 2);
    blocks.push(tb);
  }

  const bodyTop = frame.y + headH + Math.round(st.bodySize * 1.2);
  const photoZone = photo ? Math.round((H - bodyTop - H * 0.14) * 0.52) : 0;
  if (photo) {
    rects.push({ x: 0, y: bodyTop + photoZone, w: CANVAS_W, h: H - (bodyTop + photoZone), r: 0, fill: '#FFFFFF' });
  }
  const textTop = bodyTop + photoZone + (photo ? Math.round(st.bodySize * 1.0) : 0);
  const bodyText = card.body.trim();
  if (bodyText) {
    const maxH = Math.max(120, H - textTop - Math.round(H * 0.12));
    const bb = fitText(
      bodyText,
      Math.round(st.bodySize * 1.02),
      bodyOpts(c, { color: st.subColor, align: 'left', stroke: null, shadow: null }),
      contentW,
      maxH,
      8,
    );
    bb.x = frame.x;
    bb.top = textTop;
    blocks.push(bb);
  }
  return { blocks, rects, chips };
}

/* ---------------------------------------------------------------- 메인 */

export function layoutCard(card: Card, doc: Doc, deco: Deco, pageIndex: number, pageTotal: number): CardLayout {
  const st = card.style;
  const H = RATIO_H[doc.ratio];
  const box = contentBox(deco, st.paddingX, H);
  const preset: CardLayoutPreset = st.layout ?? DEFAULT_LAYOUT;
  const photoSource = st.bgType === 'photo' ? st.photo : null;
  const ctx: Ctx = { card, st, frame: box, H, hlOn: doc.useBrackets, photo: !!photoSource, total: pageTotal };

  let placed = layoutPreset(preset, ctx, pageIndex);
  const tagStyle = st.subTagStyle ?? 'none';
  if (tagStyle !== 'none' && placed.blocks.length) {
    const text = subTagText(card, doc, pageIndex);
    const probe = makeSubTag(st, text, 0, 0, 'left');
    const gap = Math.round(st.bodySize * 0.42);
    const leftAligned = preset === 'badge-list' || preset === 'split' || preset === 'diagonal';
    const align: Align = leftAligned ? 'left' : st.align;
    const first = placed.blocks[0];
    // 배지·라벨 칩도 글자처럼 자리를 차지한다 — 칩까지 보고 위쪽 여백을 판단
    let contentTop = first.top;
    for (const ch of placed.chips) {
      contentTop = Math.min(contentTop, ch.y - (ch.bg?.padY ?? 0));
    }
    let top: number;
    if (contentTop <= box.y + 6) {
      // 글 덩어리가 위에 붙어 있으면 태그 자리를 먼저 비워 준다
      const shift = probe.height + gap;
      const inner: Box = { x: box.x, y: box.y + shift, w: box.w, h: Math.max(120, box.h - shift) };
      placed = layoutPreset(preset, { ...ctx, frame: inner }, pageIndex);
      top = box.y;
    } else {
      top = Math.max(14, contentTop - gap - probe.height);
    }
    const x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
    placed.chips.push(makeSubTag(st, text, top, x, align).chip);
  }

  // 본문을 말풍선 카드로 감싸기 (캡컷 말풍선 자막 프리셋)
  // 배지 리스트·상하 분할은 자체 판넬이 있어 말풍선을 겹치지 않게 건너뛴다.
  const bubbles: BubbleShape[] = [...(placed.bubbles ?? [])];
  const panelLayout = preset === 'badge-list' || preset === 'split';
  if (st.bubbleBody && !panelLayout && card.body.trim() && placed.blocks.length) {
    const last = placed.blocks[placed.blocks.length - 1];
    const bubble = bodyBubble(last, st);
    if (bubble) bubbles.push(bubble);
  }
  const blocks = placed.blocks;
  const { rects: decoRects, ellipses } = decoShapes(deco, box, st, H);
  const rects: RectShape[] = [...decoRects, ...placed.rects];

  const chips: Chip[] = [...placed.chips];
  const chipMargin = deco === 'browser' ? 52 : 44;
  // 민트 박스는 하단 진행 바가 있으니 워터마크·페이지 번호를 바 위로 올린다.
  const bottomLift = deco === 'mint' ? Math.round(Math.min(CANVAS_W, H) * 0.075) : 0;
  if (doc.watermark.on) {
    const size = doc.watermark.size;
    const { x, align } = chipX(doc.watermark.position, CANVAS_W, chipMargin);
    const y = chipY(doc.watermark.position, H, chipMargin, size * 1.2) - (doc.watermark.position.startsWith('bottom') ? bottomLift : 0);
    chips.push({
      text: doc.watermark.text,
      x,
      y,
      size,
      weight: 500,
      family: 'Pretendard',
      align,
      color: doc.watermark.color ?? st.textColor,
      opacity: doc.watermark.opacity,
    });
  }
  if (doc.pageNumber.on) {
    const size = doc.pageNumber.size;
    const { x, align } = chipX(doc.pageNumber.position, CANVAS_W, chipMargin);
    const y = chipY(doc.pageNumber.position, H, chipMargin, size * 1.2) - (doc.pageNumber.position.startsWith('bottom') ? bottomLift : 0);
    const text = `${pageIndex + 1}/${pageTotal}`;
    chips.push({
      text,
      x,
      y,
      size,
      weight: 700,
      family: 'Pretendard',
      align,
      color: doc.pageNumber.style === 'pill' ? st.accentText : st.textColor,
      bg:
        doc.pageNumber.style === 'pill'
          ? { color: st.accent, radius: 999, padX: size * 0.62, padY: size * 0.24 }
          : undefined,
    });
  }

  return {
    w: CANVAS_W,
    h: H,
    deco,
    accent: st.accent,
    accentText: st.accentText,
    bg: { type: st.bgType === 'gradient' ? 'gradient' : 'solid', solid: st.bgSolid, from: st.gradFrom, to: st.gradTo, angle: st.gradAngle },
    photo: photoSource
      ? {
          src: photoSource.src,
          scale: photoSource.scale,
          offsetX: photoSource.offsetX,
          offsetY: photoSource.offsetY,
          dim: photoSource.dim,
          blur: photoSource.blur,
        }
      : null,
    rects,
    ellipses,
    bubbles,
    blocks,
    chips,
    stickers: layoutStickers(card, H),
    photoStickers: card.photos ?? [],
    progress:
      deco === 'mint' && card.role === 'body'
        ? {
            value: pageTotal > 0 ? (pageIndex + 1) / pageTotal : 1,
            color: st.accent || '#00F5D4',
            track: 'rgba(17,17,17,0.10)',
            border: true,
          }
        : null,
    widgets: doc.widgets && (doc.widgets.viewfinder || doc.widgets.dateCard || doc.widgets.placeCard) ? doc.widgets : null,
  };
}

/** UI 전용 안전 영역 가이드 (내보내기 이미지에는 포함되지 않는다) */
export function safeGuide(ratio: Ratio): { areas: Array<{ label: string; left: number; top: number; right: number; bottom: number }> } {
  if (ratio === '9:16') {
    return {
      areas: [
        { label: '상단 · 프로필/뒤로가기', left: 0, top: 0, right: 0, bottom: 12 },
        { label: '하단 · 캡션/버튼 가림', left: 0, top: 74, right: 0, bottom: 0 },
        { label: '우측 · 좋아요/저장 버튼', left: 78, top: 22, right: 0, bottom: 34 },
      ],
    };
  }
  const bottom = ratio === '1:1' ? 72 : 78;
  return {
    areas: [
      { label: '상단 · 1/N 배지', left: 62, top: 0, right: 0, bottom: 92 },
      { label: '하단 · 캡션·태그 가림', left: 0, top: bottom, right: 0, bottom: 0 },
      { label: '좌우 · 여백', left: 0, top: 0, right: 92, bottom: 0 },
    ],
  };
}

export { BUBBLE_PALETTE, bubbleMetrics } from '../design-kit/bubbles';
