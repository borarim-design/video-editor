import type { Card, CardLayoutPreset } from './types';
import { cssFont } from './fonts';
import { isLight, withAlpha } from './colors';
import { charCount } from './format';
import { CANVAS_W, type Box, type Chip, type Ctx, type Placed, type RectShape, type TextBlock } from './layout-types';
import {
  BODY_TITLE_RATIO,
  bodyOpts,
  fitScale,
  fitText,
  isFixedFit,
  measureText,
  panelSurface,
  placeBlocks,
  scrim,
  stackBlocks,
  stackHeight,
  titleOpts,
} from './layout-text';
import type { ThemeStyle } from './types';

/**
 * 제목 기준 크기 — 사용자가 정한 ‘제목 크기’(px)를 표지·본문 모두의 기준으로 쓴다.
 * 본문 카드 제목만 `BODY_TITLE_RATIO` 만큼 작게 잡아 표지와 무게를 나눈다.
 * (예전에는 본문 카드 제목이 ‘본문 크기’에서 파생돼 제목 크기 슬라이더가 먹지 않았다.)
 */
function titleBase(st: ThemeStyle, role: Card['role'], k = 1): number {
  const unit = role === 'body' ? st.titleSize * BODY_TITLE_RATIO : st.titleSize;
  return Math.round(unit * k);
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

  const baseTitle = titleBase(st, card.role, 0.97);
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
  const blocks = fitScale(build, box.h, isFixedFit(st));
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
  const fixed = isFixedFit(st);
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
  const baseTitle = titleBase(st, card.role, 1);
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
  let blocks = fitScale(build, avail, fixed);
  const gap = Math.round(st.bodySize * (card.title.trim() ? 0.66 : 0.5));
  // 짧은 장은 빈 공간만 남지 않도록 조금 키운다 (자동 맞춤일 때만)
  let total = stackHeight(blocks, gap);
  if (!fixed && total < avail * 0.66) {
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

  const baseTitle = titleBase(st, card.role, 1.107);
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
  const blocks = fitScale(build, box.h - markH, isFixedFit(st));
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
  const baseTitle = titleBase(st, card.role, 1.067);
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
  const blocks = fitScale(build, box.h * 0.94, isFixedFit(st));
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
  const baseTitle = titleBase(st, card.role, 0.907);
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

  const baseTitle = titleBase(st, card.role, 1);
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

export function layoutPreset(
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
