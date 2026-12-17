import type { Align, BubbleShapeKind, Card, CardLayoutPreset, Deco, Doc, GridPos, Ratio, ThemeStyle } from './types';
import { DEFAULT_BUBBLE_SHAPE, DEFAULT_LAYOUT } from './types';
import { isLight, mix } from './colors';
import { BUBBLE_PALETTE, bubbleMetrics, stickerTail } from '../design-kit/bubbles';
import { seedOf } from '../design-kit/text';
import {
  CANVAS_W,
  RATIO_H,
  type Box,
  type BubbleShape,
  type CardLayout,
  type Chip,
  type Ctx,
  type RectShape,
  type StickerDraw,
  type TextBlock,
} from './layout-types';
import { layoutLines } from './layout-text';
import { layoutPreset } from './layout-presets';
import { shapesToDrawables, themeShapes } from './shapes';

export * from './layout-types';
export { measureText, clearMeasureCache } from './layout-text';
export { BUBBLE_PALETTE, bubbleMetrics, bubbleSwatch } from '../design-kit/bubbles';

/* ---------------------------------------------------------------- 배치 */

/**
 * 글자 덩어리 새로 위치 미세조정 — 내용 영역을 통째로 올리거나 내린다.
 * 카드 밖으로는 나가지 않게 잠그고, 내려간 만큼 아래 여유를 줄인다.
 */
function shiftContentBox(box: Box, offsetY: number | undefined, H: number): Box {
  const dy = Math.round(offsetY ?? 0);
  if (!dy) return box;
  const y = Math.max(16, Math.min(H - 120, box.y + dy));
  return { ...box, y, h: Math.max(100, box.h - (y - box.y)) };
}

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
  const square = style === 'square-label';
  const burst = style === 'burst-label';
  const asterisk = style === 'asterisk';
  // ---------------------------------------------------------------- 오뜨 캡컷 자막 세트
  const limeTag = style === 'lime-tag';
  const dotBadge = style === 'dot-badge';
  const burgundy = style === 'burgundy-box';
  const size = Math.max(22, Math.round(st.bodySize * (bubble ? 0.56 : burst || square ? 0.5 : dotBadge ? 0.62 : 0.52)));
  const padX = Math.round(size * (tilted ? 0.52 : bubble ? 0.86 : burst ? 0.95 : square ? 0.62 : asterisk ? 0.4 : dotBadge ? 0.5 : burgundy ? 0.62 : limeTag ? 0.5 : 0.7));
  const padY = Math.round(size * (tilted ? 0.2 : bubble ? 0.42 : burst ? 0.6 : square ? 0.28 : asterisk ? 0.26 : dotBadge ? 0.24 : burgundy ? 0.3 : limeTag ? 0.22 : 0.28));
  const tailH = bubble ? Math.round(size * 0.42) : 0;
  const bg = bubble
    ? { color: bubbleFill(st), radius: Math.round(size * 0.9), padX, padY, tail: { side: align === 'center' ? ('center' as const) : ('left' as const), h: tailH } }
    : square
      ? { color: st.accent, radius: 0, padX, padY, shape: 'square' as const }
      : burst
        ? { color: st.accent, radius: 0, padX, padY, shape: 'burst' as const }
        : asterisk
          ? { color: 'none', radius: 0, padX, padY, shape: 'asterisk' as const }
          : limeTag
            ? { color: '#BBFF9C', radius: Math.round(size * 0.05), padX, padY, shape: 'square' as const }
            : dotBadge
              ? { color: '#CBFAFB', radius: Math.round(size * 0.08), padX, padY, shape: 'square' as const }
              : burgundy
                ? { color: '#D2386C', radius: 0, padX, padY, shape: 'square' as const }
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
      // 도트 배지는 갈무리 도트 글꼴이 기본 — 사용자가 고른 글꼴이 있으면 그쪽을 따른다
      family: st.subTagFont || (dotBadge ? 'Galmuri11' : 'Pretendard'),
      align,
      color: bubble
        ? bubbleText(st)
        : tilted || square || burst
          ? st.accentText
          : asterisk
            ? st.textColor
            : limeTag
              ? '#141414'
              : dotBadge
                ? '#0E4C55'
                : burgundy
                  ? '#D0F1FF'
                  : '#141414',
      bg,
      ...(tilted ? { rotate: -4 } : limeTag ? { rotate: -8 } : {}),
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
        bubbleGrad: pal.grad,
        strokeScale: pal.strokeScale,
      },
      text: block,
      rotate: Math.max(-45, Math.min(45, s.rotate ?? 0)),
      cx: bx + bw / 2,
      cy: by + bh / 2,
    });
  }
  return out;
}

/* ---------------------------------------------------------------- 메인 */

export function layoutCard(card: Card, doc: Doc, deco: Deco, pageIndex: number, pageTotal: number): CardLayout {
  const st = card.style;
  const H = RATIO_H[doc.ratio];
  const box = shiftContentBox(contentBox(deco, st.paddingX, H), st.textOffsetY, H);
  const preset: CardLayoutPreset = st.layout ?? DEFAULT_LAYOUT;
  const photoSource = st.bgType === 'photo' ? st.photo : null;
  const ctx: Ctx = { card, st, frame: box, H, hlOn: doc.useBrackets, photo: !!photoSource, total: pageTotal };

  let placed = layoutPreset(preset, ctx, pageIndex);
  const tagStyle = st.subTagStyle ?? 'none';
  // 살구언니 피드백형은 서브 텍스트·라벨 박스를 레이아웃이 직접 그린다 — 기본 서브 태그 칩은 건너뛴다.
  if (tagStyle !== 'none' && placed.blocks.length && preset !== 'feedback') {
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
  // 레이아웃이 사진 스티커 자리를 직접 맞춰 돌려줄 수 있다(살구언니 피드백형 — 가운데 캡처 프레임)
  const photoStickers = placed.photos ?? card.photos ?? [];
  // 도형·테두리 레이어 — 카드에 저장된 개별 요소가 있으면 그것을, 없으면 테마 장식을 펼쳐서 그린다.
  const shapes = card.shapes ?? themeShapes(deco, st, H);
  const { rects: shapeRects, ellipses } = shapesToDrawables(shapes, CANVAS_W, H);
  const rects: RectShape[] = [...shapeRects, ...placed.rects];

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
    hlFill: st.hlFill ?? undefined,
    hlText: st.hlText ?? undefined,
    hlRadius: st.hlRadius ?? 0,
    shapes,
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
    photoStickers,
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
    // 회전한 흰 원형 이모지 데코 — 글자·장식 뒤에 깔고, 빈 문구면 안 그린다
    emoji:
      st.emojiDeco && (st.emojiDeco.text ?? '').trim()
        ? {
            text: st.emojiDeco.text.trim(),
            x: Math.max(0, Math.min(100, st.emojiDeco.x)),
            y: Math.max(0, Math.min(100, st.emojiDeco.y)),
            rotate: st.emojiDeco.rotate,
            size: Math.max(24, st.emojiDeco.size),
            border: st.emojiDeco.border || 'none',
          }
        : null,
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
