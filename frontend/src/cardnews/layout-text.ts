import type { Align, Card, ThemeStyle } from './types';
import { cssFont } from './fonts';
import { isLight, mix } from './colors';
import { parseRuns, type Run } from './format';
import type { BlockOpts, Box, Ctx, LaidLine, LaidRun, TextBlock, Token } from './layout-types';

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

/**
 * 같은 줄 안의 런을 합친다.
 *  · 글자 단위로 쪼갠 긴 단어 조각은 그대로 이어 붙인다.
 *  · 같은 하이라이트 구간의 띄어쓰기는 공백까지 한 덩어리로 묶는다 — 단어마다 박스가
 *    따로 생기지 않고 통짜 네모 박스 하나로 감싸지도록.
 */
function mergePlaced(placed: LaidRun[], hlSpaceW: number): LaidRun[] {
  const out: LaidRun[] = [];
  for (const p of placed) {
    const last = out[out.length - 1];
    if (last && last.hl === p.hl) {
      const gap = p.x - (last.x + last.w);
      if (gap < 0.9) {
        last.text += p.text;
        last.w = p.x + p.w - last.x;
        continue;
      }
      if (last.hl && gap <= hlSpaceW * 1.6 + 1.5) {
        const n = Math.max(1, Math.round(gap / Math.max(1, hlSpaceW)));
        last.text += ' '.repeat(n) + p.text;
        last.w = p.x + p.w - last.x;
        continue;
      }
    }
    out.push({ ...p });
  }
  return out;
}

function pushLine(lines: LaidLine[], placed: LaidRun[], y: number, lineH: number, maxW: number, align: Align, hlSpaceW: number) {
  const rawW = placed.length ? placed[placed.length - 1].x + placed[placed.length - 1].w : 0;
  const offset =
    align === 'center' ? Math.max(0, (maxW - rawW) / 2) : align === 'right' ? Math.max(0, maxW - rawW) : 0;
  const shifted = placed.map((p) => ({ ...p, x: p.x + offset }));
  lines.push({ runs: mergePlaced(shifted, hlSpaceW), w: rawW, y, h: lineH, blank: false });
}

export function layoutLines(raw: string, o: BlockOpts): { lines: LaidLine[]; height: number } {
  const font = cssFont(o.family, o.weight, o.size);
  // `hlStyle: 'bold'` — 강조 구간은 더 굵은 글꼴로 그리므로 폭도 그 글꼴로 잰다.
  const boldHl = o.hlStyle === 'bold';
  const hlFont = boldHl ? cssFont(o.family, o.hlWeight ?? Math.min(800, o.weight + 200), o.size) : font;
  const lines: LaidLine[] = [];
  let y = 0;
  const lineH = o.size * o.lineHeight;
  // 글자를 한 자씩 그릴 때(자간 ≠ 0)는 공백도 그 글자의 자간만큼 앞뒤로 벌어진다 —
  // 통짜로 합친 강조 구간의 폭·박스가 실제 그려지는 글자와 정확히 맞도록 같은 값을 쓴다.
  const lsPad = Math.abs(o.ls) >= 0.01 ? o.ls * 2 : 0;
  const spaceAdvance = (f: string) => Math.max(0, measureText(' ', f, o.ls) + lsPad);
  const spaceW = spaceAdvance(font);
  const hlSpaceW = boldHl ? spaceAdvance(hlFont) : spaceW;
  const mergeSpaceW = Math.max(spaceW, hlSpaceW);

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
        pushLine(lines, placed, y, lineH, o.maxW, o.align, mergeSpaceW);
        y += lineH;
        placed = [];
      }
      cursor = 0;
      pendingSpace = false;
    };

    for (const tk of tokens) {
      const tkFont = tk.hl && boldHl ? hlFont : font;
      const tw = measureText(tk.text, tkFont, o.ls);
      if (tk.space) {
        if (placed.length) pendingSpace = true;
        continue;
      }
      const spaceHere = pendingSpace ? (tk.hl && boldHl ? hlSpaceW : spaceW) : 0;
      if (placed.length && cursor + spaceHere + tw > o.maxW) flush();
      const startGap = placed.length && pendingSpace ? spaceHere : 0;
      // 공백까지 더해서 한 줄을 넘기는 경우 공백은 버린다
      if (!placed.length && startGap) cursor += startGap;
      if (tw > o.maxW && !placed.length) {
        // 한 단어가 줄 폭보다 길면 글자 단위로 쪼갠다
        let piece = '';
        for (const ch of tk.text) {
          const pw = measureText(piece + ch, tkFont, o.ls);
          if (pw > o.maxW && piece) {
            placed.push({ text: piece, hl: tk.hl, x: cursor, w: measureText(piece, tkFont, o.ls) });
            cursor += measureText(piece, tkFont, o.ls);
            flush();
            piece = ch;
          } else {
            piece += ch;
          }
        }
        if (piece) {
          placed.push({ text: piece, hl: tk.hl, x: cursor, w: measureText(piece, tkFont, o.ls) });
          cursor += measureText(piece, tkFont, o.ls);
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

export function makeBlock(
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
    hlStyle: o.hlStyle,
    hlColor: o.hlColor,
    hlWeight: o.hlWeight,
  };
}

/** 제목이 너무 커서 카드 밖으로 넘치지 않도록 줄 수/높이에 맞춰 크기를 줄인다. */
export function fitTitleSize(
  raw: string,
  base: number,
  maxW: number,
  maxLines: number,
  maxHeight: number,
  o: Omit<BlockOpts, 'size' | 'maxW'>,
): number {
  // 자동 맞춤을 꺼 둔 장은 사용자가 고른 크기 그대로 그린다.
  if (o.fixed) return base;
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
  const baseTitle = Math.round((isBody ? st.titleSize * BODY_TITLE_RATIO : st.titleSize) * scale);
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
    fixed: isFixedFit(st),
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

export function placeBlocks(card: Card, st: ThemeStyle, box: Box, hlOn: boolean): TextBlock[] {
  const fixed = isFixedFit(st);
  let scale = 1;
  let result = compose(card, st, box, hlOn, scale);
  const limit = box.h;
  let guard = 0;
  while (!fixed && result.total > limit && scale > 0.5 && guard < 18) {
    scale *= 0.93;
    result = compose(card, st, box, hlOn, scale);
    guard += 1;
  }
  // 짧은 장은 여백만 남지 않도록 글자를 조금 키운다 (자동 맞춤일 때만)
  if (!fixed && card.role === 'body' && result.total < limit * 0.52) {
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

export function titleOpts(c: Ctx, over: Partial<Omit<BlockOpts, 'size' | 'maxW'>> = {}): Omit<BlockOpts, 'size' | 'maxW'> {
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
    fixed: isFixedFit(st),
    ...over,
  };
}

export function bodyOpts(c: Ctx, over: Partial<Omit<BlockOpts, 'size' | 'maxW'>> = {}): Omit<BlockOpts, 'size' | 'maxW'> {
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
    fixed: isFixedFit(st),
    ...over,
  };
}

/** 제목을 주어진 폭·높이 안에 들어가도록 줄여서 만든다. */
export function fitText(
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
export function fitScale(
  build: (k: number) => { blocks: TextBlock[]; total: number },
  limit: number,
  fixed = false,
): TextBlock[] {
  let k = 1;
  let r = build(1);
  if (fixed) return r.blocks;
  let guard = 0;
  while (r.total > limit && k > 0.52 && guard < 16) {
    k *= 0.93;
    r = build(k);
    guard += 1;
  }
  return r.blocks;
}

/** 블록을 위에서부터 gap 간격으로 쌓고 마지막 y 를 돌려준다. */
export function stackBlocks(blocks: TextBlock[], top: number, gap: number): number {
  let y = top;
  for (let i = 0; i < blocks.length; i += 1) {
    if (i > 0) y += gap;
    blocks[i].top = y;
    y += blocks[i].height;
  }
  return y - top;
}

export function stackHeight(blocks: TextBlock[], gap: number): number {
  return blocks.reduce((n, b, i) => n + b.height + (i ? gap : 0), 0);
}

/** 사진 위 글자를 살리는 스크림 색 — 글자가 밝으면 어둡게, 어두우면 밝게 깐다. */
export function scrim(textColor: string, alpha: number): string {
  return isLight(textColor) ? `rgba(0, 0, 0, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
}

/** 테마 배경 위에 한 단 올라온 면(분할형 하단 카드) */
export function panelSurface(st: ThemeStyle): string {
  if (st.bgType === 'photo') return isLight(st.textColor) ? 'rgba(18, 18, 20, 0.62)' : 'rgba(255, 255, 255, 0.9)';
  const bg = st.bgType === 'gradient' ? mix(st.gradFrom, st.gradTo, 0.5) : st.bgSolid;
  return isLight(bg) ? mix(bg, '#000000', 0.07) : mix(bg, '#FFFFFF', 0.1);
}

export function isBodyCard(card: Card): boolean {
  return card.role === 'body';
}

/** 본문 카드 제목은 표지보다 작다 — 사용자가 정한 제목 크기(px)에 이 비율을 곱한다. */
export const BODY_TITLE_RATIO = 0.62;

/** 글자 크기 자동 맞춤이 꺼져 있는가(`fixed`) */
export function isFixedFit(st: { fit?: 'auto' | 'fixed' }): boolean {
  return st.fit === 'fixed';
}
