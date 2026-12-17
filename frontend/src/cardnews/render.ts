import type { BubbleShape, CardLayout, Chip, RectShape, StickerDraw, TextBlock } from './layout';
import { measureText } from './layout';
import { cssFont } from './fonts';
import { getImage } from './images';
import { mix } from './colors';
import { drawOverlays } from '../design-kit/widgets';
import { drawStickers } from '../design-kit/stickers';
import { drawLabel, drawEmojiBadge, drawLabelSparks } from '../design-kit/labels';
import { overlaysFor, photoStickersFrom } from './widgets';

type Ctx = CanvasRenderingContext2D;

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rr);
    return;
  }
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function fillRectShape(ctx: Ctx, s: RectShape) {
  ctx.save();
  if (s.opacity !== undefined) ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
  roundRectPath(ctx, s.x, s.y, s.w, s.h, s.r);
  if (s.grad) {
    const theta = (s.grad.angle * Math.PI) / 180;
    const dx = Math.sin(theta);
    const dy = -Math.cos(theta);
    const half = (Math.abs(dx) * s.w + Math.abs(dy) * s.h) / 2;
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    const g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    g.addColorStop(0, s.grad.from);
    g.addColorStop(1, s.grad.to);
    ctx.fillStyle = g;
    ctx.fill();
  } else if (s.fill) {
    ctx.fillStyle = s.fill;
    ctx.fill();
  }
  if (s.stroke) {
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = s.lw ?? 2;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * ── 말풍선 모양 ──────────────────────────────────────────────────────────────
 * 그리기는 단일 디자인 루트(`src/design-kit/bubbles.ts`)가 맡는다. 카드뉴스
 * 미리보기·PNG 내보내기와 모두비 컷 영상이 같은 패스를 쓴다.
 */
import { drawBubbleShape as drawBubbleShapeShared } from '../design-kit/bubbles';

function drawBubbleShape(ctx: Ctx, s: BubbleShape) {
  drawBubbleShapeShared(ctx, {
    x: s.x,
    y: s.y,
    w: s.w,
    h: s.h,
    r: s.r,
    fill: s.fill ?? '#FFFFFF',
    stroke: s.stroke ?? 'rgba(20,20,20,0.12)',
    lw: s.lw ?? 2,
    variant: s.variant ?? 'imessage',
    seed: s.seed ?? 1,
    tail: s.tail,
    grad: s.bubbleGrad,
    strokeScale: s.strokeScale,
  });
}

/** 하단 진행 바 — 민트 박스 테마의 진행 표시 */
function drawProgressBar(
  ctx: Ctx,
  p: { value: number; color: string; track: string; border: boolean },
  W: number,
  H: number,
) {
  const S = Math.min(W, H);
  const h = Math.max(8, Math.round(S * 0.014));
  const margin = Math.round(S * 0.045);
  const w = W - margin * 2;
  const y = H - margin - h;
  const f = Math.max(0, Math.min(1, p.value));
  ctx.save();
  if (p.track && p.track !== 'none') {
    ctx.fillStyle = p.track;
    ctx.fillRect(margin, y, w, h);
  }
  ctx.fillStyle = p.color || '#00F5D4';
  ctx.fillRect(margin, y, Math.round(w * f), h);
  if (p.border) {
    const lw = Math.max(1.5, S * 0.0022);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = lw;
    ctx.strokeRect(margin + lw / 2, y + lw / 2, w - lw, h - lw);
  }
  ctx.restore();
}

function drawBackground(ctx: Ctx, lay: CardLayout) {
  const { w, h } = lay;
  if (lay.bg.type === 'gradient') {
    const theta = (lay.bg.angle * Math.PI) / 180;
    const dx = Math.sin(theta);
    const dy = -Math.cos(theta);
    const half = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    g.addColorStop(0, lay.bg.from);
    g.addColorStop(0.42, lay.bg.from);
    g.addColorStop(0.76, mix(lay.bg.from, lay.bg.to, 0.72));
    g.addColorStop(1, lay.bg.to);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = lay.bg.solid;
  }
  ctx.fillRect(0, 0, w, h);

  if (lay.photo) {
    const img = getImage(lay.photo.src);
    if (img) {
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * (lay.photo.scale / 100);
      const dw = img.naturalWidth * k;
      const dh = img.naturalHeight * k;
      const x = (w - dw) / 2 + (lay.photo.offsetX / 100) * w;
      const y = (h - dh) / 2 + (lay.photo.offsetY / 100) * h;
      ctx.save();
      if (lay.photo.blur > 0 && 'filter' in ctx) {
        ctx.filter = `blur(${lay.photo.blur}px)`;
      }
      ctx.drawImage(img, x, y, dw, dh);
      ctx.restore();
      if (lay.photo.dim > 0) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.92, lay.photo.dim / 100)})`;
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ctx.fillStyle = '#E7E7E7';
      ctx.fillRect(0, 0, w, h);
    }
  }
}

function drawBlock(ctx: Ctx, block: TextBlock, accent: string, accentText: string, hlRadius = 0) {
  const font = cssFont(block.family, block.weight, block.size);
  // `hlStyle: 'bold'` — 강조 구간을 박스 없이 더 굵은 글씨로 그린다(살구언니 피드백형).
  const boldHl = block.hlStyle === 'bold';
  const hlFont = boldHl ? cssFont(block.family, block.hlWeight ?? Math.min(800, block.weight + 200), block.size) : font;
  const baselineOffset = block.size * 0.79;
  // 통짜 네모 박스 — 글자 상자(어센더·디센더) 위아래에 같은 여백을 두고 각지게 채운다.
  const hlPadX = block.size * 0.2;
  const hlPadY = block.size * 0.12;
  const hlAscent = block.size * 0.86;
  const hlDescent = block.size * 0.14;
  const hlBoxH = hlAscent + hlDescent + hlPadY * 2;

  ctx.save();
  // 블록 전체 기울기(캡컷 레시피 03·04) — 덩어리 중심을 축으로 돌린다
  if (block.rotate) {
    const rcx = block.x + block.maxW / 2;
    const rcy = block.top + block.height / 2;
    ctx.translate(rcx, rcy);
    ctx.rotate((block.rotate * Math.PI) / 180);
    ctx.translate(-rcx, -rcy);
  }

  for (const line of block.lines) {
    if (line.blank) continue;
    const baseline = block.top + line.y + (line.h - block.size) / 2 + baselineOffset;
    for (const run of line.runs) {
      if (run.hl && !boldHl) {
        ctx.save();
        ctx.fillStyle = accent;
        const rTop = baseline - hlAscent - hlPadY;
        // 연속된 [강조] 구간 전체를 하나의 직사각형으로 — 단어·글자마다 쪼개지지 않는다
        const bx = block.x + run.x - hlPadX;
        const bw = run.w + hlPadX * 2;
        if (hlRadius > 0) {
          // 둥근 모서리 하이라이트 박스
          roundRectPath(ctx, bx, rTop, bw, hlBoxH, Math.min(hlRadius, hlBoxH / 2));
          ctx.fill();
        } else {
          ctx.fillRect(bx, rTop, bw, hlBoxH);
        }
        ctx.restore();
      }
      const runFont = run.hl ? hlFont : font;
      ctx.save();
      ctx.font = runFont;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      if (block.shadow) {
        ctx.shadowColor = block.shadow.color;
        ctx.shadowBlur = block.shadow.blur;
        ctx.shadowOffsetX = block.shadow.offsetX ?? 0;
        ctx.shadowOffsetY = block.shadow.offsetY ?? block.size * 0.05;
      }
      const color = run.hl ? (boldHl ? block.hlColor ?? accentText : accentText) : block.color;
      // 박스로 칠한 구간은 바탕이 이미 있으니 외곽선을 그리지 않는다(글자가 묻히는 걸 막음)
      const strokeOn = block.stroke && !(run.hl && !boldHl);
      // 속이 빈 글자: 외곽선만 그리고 채우기는 건너뛴다(외곽선이 없으면 그냥 채운다)
      const fillOn = !block.hollow || !block.stroke || (run.hl && !boldHl);
      if (strokeOn) {
        ctx.strokeStyle = block.stroke!.color;
        ctx.lineWidth = block.stroke!.width;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
      }
      if (Math.abs(block.ls) < 0.01) {
        if (strokeOn) ctx.strokeText(run.text, block.x + run.x, baseline);
        if (fillOn) {
          ctx.fillStyle = color;
          ctx.fillText(run.text, block.x + run.x, baseline);
        }
      } else {
        let x = block.x + run.x;
        for (const ch of run.text) {
          if (strokeOn) ctx.strokeText(ch, x, baseline);
          if (fillOn) {
            ctx.fillStyle = color;
            ctx.fillText(ch, x, baseline);
          }
          x += measureText(ch, runFont, 0) + block.ls;
        }
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawChip(ctx: Ctx, chip: Chip) {
  const font = cssFont(chip.family, chip.weight, chip.size);
  ctx.save();
  if (chip.opacity !== undefined) ctx.globalAlpha = Math.max(0.05, Math.min(1, chip.opacity));
  const w = measureText(chip.text, font, 0);
  const top = chip.y;
  const bg = chip.bg;
  // 태그 박스 중심을 축으로 회전시킨다(기울인 형광펜 태그)
  if (chip.rotate) {
    const cx = chip.x + (chip.align === 'left' ? w / 2 : chip.align === 'center' ? 0 : -w / 2);
    const cy = top + chip.size * 0.57;
    ctx.translate(cx, cy);
    ctx.rotate((chip.rotate * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  if (bg) {
    const bx = chip.align === 'left' ? chip.x - bg.padX : chip.align === 'center' ? chip.x - w / 2 - bg.padX : chip.x - w - bg.padX;
    const by = top - bg.padY;
    const bw = w + bg.padX * 2;
    const bh = chip.size * 1.14 + bg.padY * 2;
    const shape = bg.shape ?? (bg.tail ? 'pill' : 'square');
    if (shape === 'asterisk') {
      // `* 문구 *` — 박스 없이 양열에 ✳ 두 개 (크로플 라벨)
      drawLabelSparks(ctx, { x: bx, y: by, w: bw, h: bh }, chip.color, { size: chip.size * 0.32, gap: chip.size * 0.12 });
    } else if (bg.tail) {
      ctx.save();
      ctx.fillStyle = bg.color;
      roundRectPath(ctx, bx, by, bw, bh, bg.radius);
      ctx.fill();
      const tx = bg.tail.side === 'left' ? bx + bw * 0.16 : bg.tail.side === 'right' ? bx + bw * 0.68 : bx + bw / 2 - bw * 0.09;
      ctx.beginPath();
      ctx.moveTo(tx, by + bh - 2);
      ctx.lineTo(tx + bw * 0.18 + 6, by + bh - 2);
      ctx.lineTo(tx + (bw * 0.18 + 6) * 0.28, by + bh + bg.tail.h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // 각진 네모 · 알약 캐슐 · 폭발 배지 — 모두비 컷 라벨과 같은 패스
      drawLabel(ctx, { x: bx, y: by, w: bw, h: bh }, {
        shape: shape === 'pill' ? 'pill' : shape === 'burst' ? 'burst' : 'square',
        fill: bg.color,
        radius: bg.radius,
      });
    }
  }
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = chip.color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = chip.align === 'center' ? 'center' : chip.align === 'right' ? 'right' : 'left';
  ctx.fillText(chip.text, chip.x, top + chip.size * 0.82);
  ctx.restore();
  ctx.restore();
}

function drawSticker(ctx: Ctx, s: StickerDraw, accent: string, accentText: string, hlRadius = 0) {
  ctx.save();
  if (s.rotate) {
    ctx.translate(s.cx, s.cy);
    ctx.rotate((s.rotate * Math.PI) / 180);
    ctx.translate(-s.cx, -s.cy);
  }
  drawBubbleShape(ctx, s.bubble);
  drawBlock(ctx, s.text, accent, accentText, hlRadius);
  ctx.restore();
}

export function drawLayout(ctx: Ctx, lay: CardLayout, scale = 1) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, lay.w, lay.h);
  drawBackground(ctx, lay);

  for (const e of lay.ellipses) {
    ctx.save();
    if (e.opacity !== undefined) ctx.globalAlpha = Math.max(0, Math.min(1, e.opacity));
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, Math.PI * 2);
    if (e.fill) {
      ctx.fillStyle = e.fill;
      ctx.fill();
    }
    if (e.stroke) {
      ctx.strokeStyle = e.stroke;
      ctx.lineWidth = e.lw ?? 3;
      ctx.stroke();
    }
    ctx.restore();
  }
  // 사진 스티커(PiP) — 배경·장식 위, 글자 아래.
  // 카드뉴스는 폭 값을 그대로 쓴다(긴 본문 캡처도 90% 까지 크게 얹을 수 있게 높이 상한을 두지 않음).
  if (lay.photoStickers?.length) {
    drawStickers(ctx, photoStickersFrom(lay.photoStickers), lay.w, lay.h, {
      t: 0,
      maxHeightRatio: Number.POSITIVE_INFINITY,
    });
  }
  for (const s of lay.rects) fillRectShape(ctx, s);
  // 회전한 흰 원형 이모지 데코 — 글자 아래에 깔린다(오뜨 도쿄·잘산템)
  if (lay.emoji) {
    drawEmojiBadge(ctx, (lay.emoji.x / 100) * lay.w, (lay.emoji.y / 100) * lay.h, {
      text: lay.emoji.text,
      size: lay.emoji.size,
      rotate: lay.emoji.rotate,
      fill: '#FFFFFF',
      border: lay.emoji.border,
      borderWidth: lay.emoji.border && lay.emoji.border !== 'none' ? Math.max(2, lay.emoji.size * 0.05) : 0,
    });
  }
  for (const b of lay.bubbles) drawBubbleShape(ctx, b);
  // 하이라이트 박스 색·글자색은 개별 override 가 있으면 그쪽을 쓴다(테마 accent 는 다른 장식도 함께 씀)
  const hlFill = lay.hlFill ?? lay.accent;
  const hlText = lay.hlText ?? lay.accentText;
  const hlRadius = lay.hlRadius ?? 0;
  for (const b of lay.blocks) drawBlock(ctx, b, hlFill, hlText, hlRadius);
  for (const c of lay.chips) drawChip(ctx, c);
  // 감성 위젯 — 글자 위에 사진 앱 오버레이처럼 얹는다
  const overlays = overlaysFor(lay.widgets ?? undefined);
  if (overlays) drawOverlays(ctx, overlays, lay.w, lay.h);
  // 하단 진행 바 — 민트 박스 테마에서 장이 넘어간 만큼 채운다
  if (lay.progress) drawProgressBar(ctx, lay.progress, lay.w, lay.h);
  // 말풍선 스티커는 맨 위 — 붙인 스티커처럼 글자·장식을 덮는다
  for (const s of lay.stickers ?? []) drawSticker(ctx, s, hlFill, hlText, hlRadius);
  ctx.restore();
}

export function renderToCanvas(lay: CardLayout, scale = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(lay.w * scale);
  canvas.height = Math.round(lay.h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context 를 만들 수 없습니다');
  drawLayout(ctx, lay, scale);
  return canvas;
}
