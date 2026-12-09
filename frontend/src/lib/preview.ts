/**
 * Canvas 실시간 미리보기 — backend/app/subtitle_draw.py, renderer.py 와 같은 계산.
 */
import type { Cue, EditSpec, HookTitle, MintHeader, PersonTrack, SpeedLines, SubtitleStyle } from '../types';
import { fontFamilyName } from '../design-kit/fonts';
import {
  SPACE_ADVANCE,
  boxAtFrames,
  blurSigma,
  charTransform,
  computeHookLayout,
  computeLayout,
  fnv1a,
  hash32,
  bounceScale,
  outputGeometry,
  pixelBlock,
  pyRound,
  rgba,
  speedLinePolys,
  splitWords,
  wordsFallback,
  type CueLayout,
  type HookLine,
  type Measure,
} from './layout';
import { hookDecorOf } from '../design-kit/presets';
import { drawBubbleCard } from '../design-kit/bubbles';
import { drawStickers, type StickerDrawOptions } from '../design-kit/stickers';
import { drawOverlays } from '../design-kit/widgets';

/** 3D 레이어드 겹의 가로 이동 비율 — 세로 이동(1)에 대한 값. 거의 아래로만 쌓아야
 *  글자가 두 번 겹쳐 찍힌 것처럼 보이지 않는다(레퍼런스 제주 3D 도 아래 방향). */
const EXTRUDE_SHIFT_X = 0.2;
/** 3D 겹 바닥 그림자의 잉크색 — 겹 뒤에 가려지는 부분이라 어둡게 둔다. */
const EXTRUDE_SHADOW_INK = '#0B1E33';

export function fontFamilyOf(fontId: string, weight: string): string {
  return fontFamilyName(fontId, weight);
}

function ctxFont(style: SubtitleStyle, sizePx: number): string {
  // 굵기는 이미 패밀리 이름에 들어 있으므로(VE_<font>_<weight>) 400 으로 고정한다.
  // 숫자 굵기를 주면 브라우저가 합성 볼드를 적용해 Pillow 결과와 달라진다.
  return `400 ${Math.max(1, sizePx)}px "${fontFamilyOf(style.font, style.weight)}", "Malgun Gothic", sans-serif`;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clipRegion(r: Region, W: number, H: number): Region | null {
  const x = Math.max(0, Math.min(W - 1, r.x));
  const y = Math.max(0, Math.min(H - 1, r.y));
  const w = Math.max(2, Math.min(W - x, r.w));
  const h = Math.max(2, Math.min(H - y, r.h));
  if (w < 2 || h < 2) return null;
  return { x, y, w, h };
}

function applyEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  box: Region,
  mode: 'blur' | 'pixelate',
  strength: number,
  shape: 'rect' | 'ellipse' | 'circle',
): void {
  const r = clipRegion(box, W, H);
  if (!r) return;
  const w = Math.round(r.w);
  const h = Math.round(r.h);
  const processed = makeCanvas(w, h);
  const pctx = processed.getContext('2d');
  if (!pctx) return;

  if (mode === 'pixelate') {
    const block = pixelBlock(strength, w, h);
    const sw = Math.max(1, Math.floor(w / block));
    const sh = Math.max(1, Math.floor(h / block));
    const small = makeCanvas(sw, sh);
    const sctx = small.getContext('2d');
    if (!sctx) return;
    sctx.drawImage(ctx.canvas, r.x, r.y, w, h, 0, 0, sw, sh);
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
  } else {
    const sigma = blurSigma(strength, w, h);
    pctx.filter = `blur(${sigma}px)`;
    // 블러는 가장자리 투명 픽셀이 섞이지 않도록 여유 있게 그린다.
    pctx.drawImage(ctx.canvas, r.x, r.y, w, h, 0, 0, w, h);
    pctx.filter = 'none';
  }

  if (shape !== 'rect') {
    pctx.globalCompositeOperation = 'destination-in';
    const feather = Math.max(1, Math.min(w, h) * 0.04);
    pctx.filter = `blur(${feather}px)`;
    pctx.fillStyle = '#ffffff';
    pctx.beginPath();
    if (shape === 'circle') {
      const d = Math.min(w, h);
      pctx.ellipse(w / 2, h / 2, d / 2, d / 2, 0, 0, Math.PI * 2);
    } else {
      pctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    }
    pctx.fill();
    pctx.filter = 'none';
    pctx.globalCompositeOperation = 'source-over';
  }

  ctx.drawImage(processed, r.x, r.y);
}

export interface DrawOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement | null;
  projectWidth: number;
  projectHeight: number;
  spec: EditSpec;
  tracks: PersonTrack[];
  /** 자막 타임라인(트림 시작 = 0) */
  t: number;
  /** 모자이크용 원본 영상 시간(초) */
  tSource: number;
  /** 영상 프레임 대신 정지 이미지를 그릴 때(썸네일) */
  image?: HTMLImageElement | null;
  dragBox?: Region | null;
  /** 미리보기에서 선택된 스티커 강조 */
  selectedStickerId?: string | null;
}

/** 미리보기 한 프레임을 그린다. t 는 트림 시작 기준(초).
 *  반환값: 영상 프레임을 실제로 그렸으면 true (iOS 첫 프레임 폴백 판단용). */
export function drawPreview(opts: DrawOptions): boolean {
  const { canvas, video, projectWidth, projectHeight, spec, tracks } = opts;
  const geo = outputGeometry(projectWidth, projectHeight, spec.aspect);
  if (canvas.width !== geo.outW || canvas.height !== geo.outH) {
    canvas.width = geo.outW;
    canvas.height = geo.outH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const src: HTMLVideoElement | HTMLImageElement | null = opts.image ?? video;
  if (!src) return false;
  try {
    ctx.drawImage(src, geo.cropX, geo.cropY, geo.outW, geo.outH, 0, 0, geo.outW, geo.outH);
  } catch {
    return false;
  }

  // 얼굴 트랙은 원본 영상 시간, 직접 지정한 모자이크 영역은 편집본(합산) 시간 기준이다.
  const tSrc = opts.tSource; // 얼굴 트랙·수동 영역은 원본 영상 시간 기준

  if (spec.masks.enabled) {
    const enabled = new Map(spec.masks.tracks.map((tr) => [tr.id, tr.enabled]));
    for (const track of tracks) {
      if (!enabled.get(track.id)) continue;
      const box = boxAtFrames(track.keyframes, tSrc);
      if (!box) continue;
      const fx = box.x * projectWidth - geo.cropX;
      const fy = box.y * projectHeight - geo.cropY;
      const fw = box.w * projectWidth;
      const fh = box.h * projectHeight;
      const ex = fw * spec.masks.pad;
      const ey = fh * spec.masks.pad;
      applyEffect(ctx, geo.outW, geo.outH,
        { x: fx - ex, y: fy - ey, w: fw + ex * 2, h: fh + ey * 2 },
        spec.masks.mode, spec.masks.strength, spec.masks.shape);
    }
    for (const m of spec.masks.manual) {
      if (opts.t < m.start - 1e-6 || opts.t > m.end + 1e-6) continue;
      applyEffect(ctx, geo.outW, geo.outH,
        {
          x: m.x * projectWidth - geo.cropX,
          y: m.y * projectHeight - geo.cropY,
          w: m.w * projectWidth,
          h: m.h * projectHeight,
        },
        m.mode ?? spec.masks.mode,
        m.strength ?? spec.masks.strength,
        m.shape ?? spec.masks.shape);
    }
  }

  // 사진 스티커 → 위젯 → 후킹 타이틀 → 자막 순서로 얹는다(글자가 항상 맨 위).
  if (spec.stickers?.length) {
    const stickerOpts: StickerDrawOptions = { t: opts.t, selectedId: opts.selectedStickerId ?? null };
    drawStickers(ctx, spec.stickers, geo.outW, geo.outH, stickerOpts);
  }

  if (spec.overlays) {
    drawOverlays(ctx, spec.overlays, geo.outW, geo.outH);
  }

  if (spec.hook.enabled) {
    drawHook(ctx, spec.hook, geo.outW, geo.outH, opts.t);
  }

  if (spec.subtitles.enabled) {
    drawSubtitles(ctx, spec.subtitles.cues, spec.subtitles.style, opts.t, geo.outW, geo.outH);
  }

  if (opts.dragBox) {
    const d = opts.dragBox;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(2, geo.outW / 300);
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = 'rgba(56,189,248,0.18)';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.restore();
  }
  return true;
}

export function drawSubtitles(
  ctx: CanvasRenderingContext2D,
  cues: Cue[],
  style: SubtitleStyle,
  t: number,
  W: number,
  H: number,
): void {
  const active = cues.filter((c) => c.start - 0.001 <= t && t <= c.end + 0.15);
  if (!active.length) return;

  const baseFontPx = Math.max(6, (style.fontSize / 100) * H);
  ctx.save();
  ctx.font = ctxFont(style, baseFontPx);
  const measure: Measure = (text: string) => (text ? ctx.measureText(text).width : 0);

  active.forEach((cue, cueIdx) => {
    const lay = computeLayout(cue, style, W, H, measure);
    drawCue(ctx, lay, cue, style, t - cue.start, t, cueIdx);
  });
  ctx.restore();
}

function activeWordIndex(cue: Cue, tRel: number): number | null {
  const words = cue.words?.length
    ? cue.words.map((w) => ({ start: w.start - cue.start, end: w.end - cue.start }))
    : wordsFallback({ ...cue, start: 0, end: cue.end - cue.start }).map((w) => ({
        start: w.start,
        end: w.end,
      }));
  if (!words.length) return null;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].start <= tRel && tRel < words[i].end) return i;
  }
  if (tRel >= words[words.length - 1].end) return words.length - 1;
  return null;
}

function drawCue(
  ctx: CanvasRenderingContext2D,
  lay: CueLayout,
  cue: Cue,
  style: SubtitleStyle,
  tRel: number,
  tAbs: number,
  cueIdx: number,
): void {
  const seed = fnv1a(cue.id);

  if (lay.box) {
    const r = style.boxRadius * lay.fontPx;
    ctx.save();
    ctx.fillStyle = rgba(style.boxColor, style.boxOpacity);
    ctx.beginPath();
    const { x, y, w, h } = lay.box;
    const radius = Math.min(r, w / 2, h / 2);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
    } else {
      ctx.rect(x, y, w, h);
    }
    // 꼬리 달린 말풍선 카드 — 박스 아래로 뾰족한 꼬리를 이어 붙인다
    const tail = style.boxTail ?? 'none';
    if (tail !== 'none') {
      const tw = Math.min(w * 0.34, lay.fontPx * 1.6);
      const th = lay.fontPx * 0.85;
      const tx = tail === 'bottom-left' ? x + w * 0.14 : tail === 'bottom-right' ? x + w * 0.86 - tw : x + w / 2 - tw / 2;
      ctx.moveTo(tx, y + h - 1);
      ctx.lineTo(tx + tw, y + h - 1);
      ctx.lineTo(tx + tw * 0.38, y + h + th);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  const activeIdx = style.preset === 'highlight' ? activeWordIndex(cue, tRel) : null;

  const intensity = Math.max(0, Math.min(100, style.wobble)) / 100;
  lay.lines.forEach((line, li) => {
    let scale = 1;
    if (style.preset === 'bounce') {
      scale = bounceScale(tRel - li * 0.045);
      if (scale <= 0.01) return;
    }
    const lineCenter = line.startX + line.width / 2;
    line.tokens.forEach((tok) => {
      const isActive = activeIdx !== null && tok.wordIndex === activeIdx;
      const color = isActive ? style.accent : style.color;
      // 지글지글일 때는 단어 확대를 끄고 흔들림만 적용한다(백엔드와 동일).
      const extra = intensity > 0.001 ? 1 : isActive ? style.highlightScale : 1;
      const tokScale = scale * extra;
      const anchor = isActive ? tok.x + tok.w / 2 : lineCenter;
      const x = anchor + (tok.x - anchor) * tokScale;
      drawToken(ctx, tok.text, x, line.baseline, lay.fontPx, tokScale, color, style,
        seed, tAbs, cueIdx * 100000 + tok.wordIndex * 1000);
    });
  });
}

function drawToken(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  baseline: number,
  fontPx: number,
  scale: number,
  color: string,
  style: SubtitleStyle,
  seed: number,
  tAbs: number,
  charBase: number,
): void {
  const intensity = Math.max(0, Math.min(100, style.wobble)) / 100;
  const size = fontPx * scale;
  const strokeW = style.strokeWidth * size;

  if (intensity > 0.001) {
    let cx0 = x;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      ctx.save();
      ctx.font = ctxFont(style, size);
      const w = measureChar(ctx, ch, size, style);
      const tr = charTransform(charBase + i, seed, tAbs, intensity, fontPx);
      const cx = cx0 + w / 2 + tr.dx;
      const cy = baseline - fontPx * 0.4 + tr.dy;
      ctx.translate(cx, cy);
      ctx.rotate(tr.rot);
      ctx.scale(tr.scale, tr.scale);
      drawText(ctx, ch, -w / 2, fontPx * 0.4, color, style, strokeW);
      ctx.restore();
      cx0 += w;
    }
    return;
  }

  ctx.save();
  ctx.font = ctxFont(style, size);
  if (style.shadow > 0.01) {
    drawText(ctx, text, x, baseline + style.shadow * fontPx, 'rgba(0,0,0,0.47)', style, strokeW, true, size);
  }
  drawText(ctx, text, x, baseline, color, style, strokeW, false, size);
  ctx.restore();
}

function measureChar(ctx: CanvasRenderingContext2D, ch: string, size: number, style: SubtitleStyle): number {
  ctx.font = ctxFont(style, size);
  return ctx.measureText(ch).width;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  style: SubtitleStyle,
  strokeW: number,
  isShadow = false,
  sizePx = 0,
): void {
  // 속이 빈 글자(빈속 3D): 외곽선만 그리고 채우기는 건너뛴다.
  const hollow = Boolean(style.hollow) && !isShadow && strokeW > 0.2;
  // 네온 글로우: 외곽선 없이 같은 색 빛그림자가 번진다. 그림자용 글자에는 끈다.
  const glow = isShadow ? 0 : Math.max(0, Math.min(1, style.glow ?? 0));
  const glowBlur = glow > 0.01 ? Math.max(4, sizePx * 0.72 * glow) : 0;
  if (glowBlur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  if (strokeW > 0.2) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW * 2;
    ctx.strokeStyle = isShadow ? color : style.strokeColor;
    ctx.strokeText(text, x, y);
  }
  if (!hollow) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  if (glowBlur > 0) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }
}

/** 마우스 좌표 → 원본 프레임 정규화 좌표 */
export function toSourceNorm(
  canvas: HTMLCanvasElement,
  projectWidth: number,
  projectHeight: number,
  spec: EditSpec,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const geo = outputGeometry(projectWidth, projectHeight, spec.aspect);
  const sx = ((clientX - rect.left) / rect.width) * geo.outW + geo.cropX;
  const sy = ((clientY - rect.top) / rect.height) * geo.outH + geo.cropY;
  return {
    x: Math.max(0, Math.min(1, sx / projectWidth)),
    y: Math.max(0, Math.min(1, sy / projectHeight)),
  };
}

export { splitWords, pyRound };


// ------------------------------------------------------------------ 후킹 타이틀
export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cfg: SpeedLines,
): void {
  ctx.save();
  ctx.fillStyle = rgba(cfg.color, cfg.opacity);
  speedLinePolys(W, H, cfg).forEach((tri) => {
    ctx.beginPath();
    ctx.moveTo(tri[0].x, tri[0].y);
    ctx.lineTo(tri[1].x, tri[1].y);
    ctx.lineTo(tri[2].x, tri[2].y);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

function colorLuminance(hex: string): number {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const n = parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return 0;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function tornJitter(seed: number, i: number): number {
  return (hash32(seed, i + 1, 11, 5) / 4294967295) * 2 - 1;
}

/** 찢어진 종이 조각 모양의 사각형 패스 (결정적 난수) */
function tornPaperPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
): void {
  const amp = Math.min(w, h) * 0.05;
  const nx = 7;
  const ny = 4;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < nx; i += 1) {
    pts.push({ x: x + (w * i) / (nx - 1), y: y + tornJitter(seed, i) * amp });
  }
  for (let i = 1; i < ny; i += 1) {
    pts.push({ x: x + w + tornJitter(seed, 20 + i) * amp, y: y + (h * i) / (ny - 1) });
  }
  for (let i = nx - 2; i >= 0; i -= 1) {
    pts.push({ x: x + (w * i) / (nx - 1), y: y + h + tornJitter(seed, 40 + i) * amp });
  }
  for (let i = ny - 2; i >= 1; i -= 1) {
    pts.push({ x: x + tornJitter(seed, 60 + i) * amp, y: y + (h * i) / (ny - 1) });
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

export function drawHook(
  ctx: CanvasRenderingContext2D,
  hook: HookTitle,
  W: number,
  H: number,
  t: number,
): void {
  const start = hook.start ?? 0;
  const end = hook.end;
  if (t < start - 1e-6) return;
  if (end != null && t > end + 1e-6) return;
  if (!hook.title.trim() && !hook.subtext.trim() && !hook.speedLines.enabled && !hookDecorOf(hook).tag?.text) return;

  if (hook.speedLines.enabled) drawSpeedLines(ctx, W, H, hook.speedLines);

  const fontPx = Math.max(6, (hook.fontSize / 100) * H);
  const subPx = Math.max(4, (hook.subSize / 100) * H);
  const family = fontFamilyName(hook.font, hook.weight);
  const decor = hookDecorOf(hook);

  ctx.save();
  // 주의: measureMain/measureSub 는 호출 시점의 ctx.font 를 쓰므로
  // 각 함수 안에서 폰트를 다시 지정한다(예전엔 서브 폰트로 본문을 재던 버그가 있었다).
  const mainFont = `400 ${fontPx}px "${family}", "Malgun Gothic", sans-serif`;
  const subFont = `400 ${subPx}px "${family}", "Malgun Gothic", sans-serif`;
  const measureMain = (text: string) => {
    if (!text) return 0;
    ctx.font = mainFont;
    return ctx.measureText(text).width;
  };
  const measureSub = (text: string) => {
    if (!text) return 0;
    ctx.font = subFont;
    return ctx.measureText(text).width;
  };

  const lay = computeHookLayout(hook, W, H, measureMain, measureSub);
  ctx.font = mainFont;

  // 크리에이터 민트 박스 — 번호 칸 + 제목 칸 2단 헤더(+ 민트 진행 바)를 그린다
  if (decor.mintHeader) {
    drawMintHeader(ctx, hook, lay, W, H, decor.mintHeader, t);
    ctx.restore();
    return;
  }

  if (lay.box) {
    ctx.fillStyle = rgba(hook.boxColor, hook.boxOpacity);
    ctx.beginPath();
    const radius = Math.min(hook.boxRadius * lay.fontPx, lay.box.w / 2, lay.box.h / 2);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(lay.box.x, lay.box.y, lay.box.w, lay.box.h, radius);
    } else {
      ctx.rect(lay.box.x, lay.box.y, lay.box.w, lay.box.h);
    }
    ctx.fill();
  }

  // 제목 전체를 감싸는 말풍선 카드 — 글자 아래·테두리 위에 먼저 깔린다
  if (decor.bubbleTitle) {
    const bounds = hookTextBounds(ctx, hook, lay, W, H, decor);
    const padX = lay.fontPx * decor.bubbleTitle.padX;
    const padY = lay.fontPx * decor.bubbleTitle.padY;
    drawBubbleCard(ctx, {
      x: bounds.minX - padX,
      y: bounds.minY - padY,
      w: Math.max(lay.fontPx * 2, bounds.maxX - bounds.minX + padX * 2),
      h: Math.max(lay.fontPx, bounds.maxY - bounds.minY + padY * 2),
      r: lay.fontPx * Math.max(0.2, decor.bubbleTitle.radius),
      fill: decor.bubbleTitle.fill,
      tail: decor.bubbleTitle.tail,
    });
  }

  // 서브 문구 알약(최대 2개 — 반투명 흰 라벨 2개 레퍼런스)
  lay.pills.forEach((pill) => {
    ctx.fillStyle = rgba(hook.pillColor, hook.pillOpacity);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(pill.x, pill.y, pill.w, pill.h, pill.h / 2);
    } else {
      ctx.rect(pill.x, pill.y, pill.w, pill.h);
    }
    ctx.fill();
    drawWordsCentered(ctx, pill.text, pill.x + pill.w / 2, pill.y + pill.h / 2 + subPx * 0.35,
      subPx, hook.subColor, 0, hook.strokeColor, family);
  });

  // 위쪽 장식 — 아치 문구(레시피 02)와 태그(레시피 01·01-2·03)
  if (decor.arcText && decor.arcText.text.trim()) {
    drawArcText(ctx, decor.arcText, W, lay.blockTop, lay.fontPx);
  }
  if (decor.tag && decor.tag.text.trim()) {
    drawHookTag(ctx, hook, decor.tag, W, lay.blockTop, lay.fontPx);
  }

  const strokeW = hook.strokeWidth * lay.fontPx;
  const labelPad = lay.fontPx * 0.22;
  const bracketAccent = { color: hook.accent, extraStroke: lay.fontPx * 0.035 };

  (lay.lines as HookLine[]).forEach((line, i) => {
    const isLast = i === lay.lines.length - 1;
    const barColor = decor.bars && decor.barColors.length
      ? decor.barColors[i % decor.barColors.length]
      : null;
    const lightBar = barColor ? colorLuminance(barColor) > 0.62 : false;

    // 줄별 스타일(없으면 예전과 같은 값 — 기존 프리셋 결과가 바뀌지 않는다)
    const lineFont = decor.lineFonts?.[i] ?? hook.font;
    const lineFamily = fontFamilyName(lineFont, hook.weight);
    const linePx = Math.max(6, lay.fontPx * (decor.lineSizes?.[i] ?? 1));
    const words = splitWords(line.text);
    const widths = measureWords(ctx, words, lineFamily, linePx);
    const space = linePx * SPACE_ADVANCE;
    const total = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, words.length - 1);
    const align = decor.lineAlign?.[i] ?? 'center';
    const anchor = W / 2 + (decor.lineOffsets?.[i] ?? 0) * W;
    const startX = align === 'left' ? anchor : align === 'right' ? anchor - total : anchor - total / 2;
    const baseline = line.baseline + (decor.lineOffsetsY?.[i] ?? 0) * H;
    const centerX = startX + total / 2;
    const centerY = baseline - linePx * 0.35;

    let color = decor.lineColors?.[i] ?? (decor.bubbleTitle ? decor.bubbleTitle.text : line.isAccent ? hook.accent : hook.color);
    if (barColor && lightBar && !decor.lineColors?.length) color = '#141414';
    if (decor.labelBox && isLast) color = decor.labelBoxTextColor;
    const lineStrokeColor = decor.lineStrokeColors?.[i] ?? hook.strokeColor;
    // 말풍선 안 글자는 외곽선을 빼야 흰 테두리에 묻히지 않는다.
    const lineStroke =
      decor.bubbleTitle && !decor.lineStrokeColors?.length ? 0 : strokeW * (linePx / lay.fontPx);
    const barH = linePx * (decor.barShape === 'torn' ? 1.68 : 1.42);
    const barPadX = linePx * decor.barPadX;

    ctx.save();
    ctx.translate(centerX, centerY);
    const rotation = hook.skew + (decor.lineRotate?.[i] ?? 0);
    if (Math.abs(rotation) > 0.01) ctx.rotate((rotation * Math.PI) / 180);

    if (barColor) {
      const bx = -total / 2 - barPadX;
      const bw = total + barPadX * 2;
      const by = -barH / 2;
      const seed = fnv1a(`${line.text}#${i}`);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, decor.barOpacity));
      if (decor.paperShadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = linePx * 0.14;
        ctx.shadowOffsetY = linePx * 0.06;
      }
      ctx.fillStyle = barColor;
      if (decor.barShape === 'torn') tornPaperPath(ctx, bx, by, bw, barH, seed);
      else {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(bx, by, bw, barH, linePx * decor.barRadius);
        } else {
          ctx.rect(bx, by, bw, barH);
        }
      }
      ctx.fill();
      ctx.restore();

      // 흰 바는 얇은 먹선을 넣어 종이/박스처럼 보이게 한다.
      if (lightBar) {
        ctx.save();
        ctx.strokeStyle = 'rgba(20,20,20,0.7)';
        ctx.lineWidth = Math.max(1, linePx * 0.016);
        if (decor.barShape === 'torn') tornPaperPath(ctx, bx, by, bw, barH, seed);
        else {
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(bx, by, bw, barH, linePx * decor.barRadius);
          } else {
            ctx.rect(bx, by, bw, barH);
          }
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    if (decor.labelBox && isLast) {
      const pad = labelPad * (linePx / lay.fontPx);
      ctx.fillStyle = decor.labelBoxColor;
      const bh = linePx * 1.06;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-total / 2 - pad, -bh / 2, total + pad * 2, bh, linePx * 0.1);
      } else {
        ctx.rect(-total / 2 - pad, -bh / 2, total + pad * 2, bh);
      }
      ctx.fill();
    }

    // 3D 레이어드 그림자(레시피 02) — 아래·오른쪽으로 파스텔 겹을 깐다.
    // 겹 두께·오프셋은 모두 그 줄 글자 크기(linePx) 비례라 미리보기(작은 캔버스)와
    // 내보내기(큰 캔버스)·연락 시트가 어떤 크기에서도 같은 비율로 보인다.
    if (decor.extrude) {
      const depthPx = Math.max(0, decor.extrude.depth) * linePx;
      const steps = 6;
      // 바닥 그림자 — 파스텔 겹 아래로 번지는 진한 그림자. 밝은 배경에서도
      // 흰 글씨 윤곽이 살아 있게 한다(그림자 본체는 겹 뒤에 완전히 가린다).
      const shadowAmt = decor.extrude.shadow ?? 0;
      if (shadowAmt > 0.001 && depthPx > 0.5) {
        ctx.save();
        // 그림자 본체는 가장 먼 겹과 같은 자리에 깔아 겹에 완전히 가리고,
        // 번진 부분만 겹 둘레로 비치게 한다.
        // 그림자는 겹 *아래*로만 떨어지게 오프셋을 크게 준다 — 위로 번지면
        // 작은 미리보기에서 글자가 두 겹으로 겹쳐 보인다.
        ctx.shadowColor = `rgba(6,18,38,${Math.min(0.6, 0.42 * shadowAmt)})`;
        ctx.shadowBlur = depthPx * 0.5;
        ctx.shadowOffsetY = depthPx * 0.62;
        drawHookWords(ctx, words, widths, space, -total / 2 + depthPx * EXTRUDE_SHIFT_X, linePx * 0.35 + depthPx,
          EXTRUDE_SHADOW_INK, 0, lineStrokeColor, lineFamily, linePx);
        ctx.restore();
      }
      for (let k = steps; k >= 1; k -= 1) {
        const f = (k / steps) * depthPx;
        const layerColor = k === steps && decor.extrude.color2 ? decor.extrude.color2 : decor.extrude.color;
        drawHookWords(ctx, words, widths, space, -total / 2 + f * EXTRUDE_SHIFT_X, linePx * 0.35 + f,
          layerColor, 0, lineStrokeColor, lineFamily, linePx);
      }
    }

    // 라벨 박스 줄은 검정 박스 위 흰 글씨라 외곽선을 빼야 글자가 뭉개지지 않는다.
    const lineStrokeFinal = decor.labelBox && isLast ? 0 : lineStroke;
    const hollow = Boolean(hook.hollow) && !(decor.labelBox && isLast) && lineStrokeFinal > 0.2;
    const glow = Math.max(0, Math.min(1, hook.glow ?? 0));
    if (decor.textShadow && decor.textShadow > 0.01 && glow < 0.01) {
      ctx.save();
      ctx.shadowColor = `rgba(0,0,0,${Math.min(0.6, decor.textShadow * 0.55)})`;
      ctx.shadowBlur = linePx * 0.22 * (0.6 + decor.textShadow);
      ctx.shadowOffsetY = linePx * 0.05;
      drawHookWords(ctx, words, widths, space, -total / 2, linePx * 0.35,
        color, lineStrokeFinal, lineStrokeColor, lineFamily, linePx, bracketAccent);
      ctx.restore();
    } else {
      drawHookWords(ctx, words, widths, space, -total / 2, linePx * 0.35,
        color, lineStrokeFinal, lineStrokeColor, lineFamily, linePx, bracketAccent, hollow, glow);
    }
    ctx.restore();
  });

  if (decor.sparkles) drawSparkles(ctx, W, lay.blockTop, lay.blockHeight);
  // 제목 아래 라벨 박스(민트 박스 템플릿의 '프롬프트 공개')
  if (decor.footTag && decor.footTag.text.trim()) {
    drawHookTag(ctx, hook, decor.footTag, W, lay.blockTop + lay.blockHeight, lay.fontPx, 'bottom');
  }
  ctx.restore();
}

/** 줄 하나의 단어 폭을 그 줄의 폰트·크기로 잰다. */
function measureWords(
  ctx: CanvasRenderingContext2D,
  words: string[],
  family: string,
  sizePx: number,
): number[] {
  ctx.font = `400 ${sizePx}px "${family}", "Malgun Gothic", sans-serif`;
  return words.map((word) => ctx.measureText(word).width);
}

/** 줄 하나를 단어 단위로 그린다(자간·대괄호 강조·외곽선 유지). */
function drawHookWords(
  ctx: CanvasRenderingContext2D,
  words: string[],
  widths: number[],
  space: number,
  startX: number,
  baseline: number,
  color: string,
  strokeW: number,
  strokeColor: string,
  family: string,
  sizePx: number,
  accent?: { color: string; extraStroke: number },
  hollow = false,
  glow = 0,
): void {
  if (!words.length) return;
  ctx.font = `400 ${sizePx}px "${family}", "Malgun Gothic", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // 네온 글로우 — 외곽선 없이 같은 색 빛그림자가 번진다
  const glowBlur = glow > 0.01 ? Math.max(4, sizePx * 0.7 * glow) : 0;
  if (glowBlur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  let x = startX;
  words.forEach((word, i) => {
    const isBracket = Boolean(accent) && /^\[.*\]$/.test(word);
    const fill = isBracket && accent ? accent.color : color;
    const sw = isBracket && accent ? strokeW + accent.extraStroke : strokeW;
    if (sw > 0.2) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = sw * 2;
      ctx.strokeStyle = strokeColor;
      ctx.strokeText(word, x, baseline);
    }
    // 속이 빈 글자(빈속 3D) — 외곽선이 있으면 안쪽은 비워 둔다
    if (!hollow || sw <= 0.2) {
      ctx.fillStyle = fill;
      ctx.fillText(word, x, baseline);
    }
    x += widths[i] + space;
  });
  if (glowBlur > 0) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }
}

/** 줄마다 다른 폰트·크기·정렬을 반영해 제목 글자가 차지하는 사각형을 잰다. */
function hookTextBounds(
  ctx: CanvasRenderingContext2D,
  hook: HookTitle,
  lay: ReturnType<typeof computeHookLayout>,
  W: number,
  H: number,
  decor: ReturnType<typeof hookDecorOf>,
): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  lay.lines.forEach((line, i) => {
    const lineFont = decor.lineFonts?.[i] ?? hook.font;
    const lineFamily = fontFamilyName(lineFont, hook.weight);
    const linePx = Math.max(6, lay.fontPx * (decor.lineSizes?.[i] ?? 1));
    const words = splitWords(line.text);
    const widths = measureWords(ctx, words, lineFamily, linePx);
    const space = linePx * SPACE_ADVANCE;
    const total = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, words.length - 1);
    const align = decor.lineAlign?.[i] ?? 'center';
    const anchor = W / 2 + (decor.lineOffsets?.[i] ?? 0) * W;
    const startX = align === 'left' ? anchor : align === 'right' ? anchor - total : anchor - total / 2;
    const baseline = line.baseline + (decor.lineOffsetsY?.[i] ?? 0) * H;
    minX = Math.min(minX, startX);
    maxX = Math.max(maxX, startX + total);
    minY = Math.min(minY, baseline - linePx * 0.9);
    maxY = Math.max(maxY, baseline + linePx * 0.18);
  });
  if (!Number.isFinite(minX)) {
    return { minX: W / 2, maxX: W / 2, minY: lay.blockTop, maxY: lay.blockTop + lay.blockHeight };
  }
  return { minX, maxX, minY, maxY };
}

/** 글자를 폭에 맞춰 나눈다(민트 박스 헤더의 제목 칸). */
function wrapToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const rawLine of text.replace(/\r/g, '').split('\n')) {
    const lineText = rawLine.trim();
    if (!lineText) continue;
    let line = '';
    splitWords(lineText).forEach((word) => {
      const cand = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(cand).width > maxW) {
        out.push(line);
        line = word;
      } else {
        line = cand;
      }
    });
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

/**
 * 크리에이터 민트 박스 헤더 — 왼쪽 민트 정사각 번호 칸 + 오른쪽 흰 제목 칸이
 * 검정 테두리로 맞붙고, 아래에 민트 진행 바가 붙는다(레퍼런스 `IMG_2453`).
 */
function drawMintHeader(
  ctx: CanvasRenderingContext2D,
  hook: HookTitle,
  lay: ReturnType<typeof computeHookLayout>,
  W: number,
  H: number,
  header: MintHeader,
  t: number,
): void {
  const S = Math.min(W, H);
  const fontPx = lay.fontPx;
  const h = Math.max(24, fontPx * Math.max(0.9, Math.min(2.4, header.height)));
  const cellW = Math.max(h * 0.61, h * Math.max(0.7, Math.min(1.6, header.cell)));
  const totalW = Math.min(W * 0.92, Math.max(cellW + h * 1.6, W * 0.86));
  const x = (W - totalW) / 2;
  const y = Math.max(h * 0.4, Math.min(H - h * 2, lay.blockTop));
  const border = Math.max(1.5, S * 0.0042);
  const family = fontFamilyName(hook.font, hook.weight);

  ctx.save();
  // 두 칸(맞붙은 직각 박스) — 민트 번호 칸 + 흰 제목 칸
  ctx.fillStyle = header.accent;
  ctx.fillRect(x, y, cellW, h);
  ctx.fillStyle = header.fill;
  ctx.fillRect(x + cellW, y, totalW - cellW, h);
  ctx.strokeStyle = header.border;
  ctx.lineWidth = border;
  ctx.strokeRect(x + border / 2, y + border / 2, cellW - border, h - border);
  ctx.strokeRect(x + cellW + border / 2, y + border / 2, totalW - cellW - border, h - border);

  // 왼쪽 번호
  const numPx = h * Math.max(0.34, Math.min(0.62, 0.52));
  ctx.font = `400 ${numPx}px "${family}", "Malgun Gothic", sans-serif`;
  ctx.fillStyle = header.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((header.number || '').slice(0, 3), x + cellW / 2, y + h / 2 + numPx * 0.04);

  // 오른쪽 제목 — 칸 높이에 맞춰 크기를 줄이며 줄바꿈
  const padX = h * 0.34;
  const innerX = x + cellW + padX;
  const innerW = Math.max(20, totalW - cellW - padX * 2);
  let size = h * 0.56;
  let lines: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    ctx.font = `400 ${size}px "${family}", "Malgun Gothic", sans-serif`;
    lines = wrapToWidth(ctx, hook.title, innerW);
    const lineH = size * 1.16;
    if (lines.length * lineH <= h * 0.86) break;
    size *= 0.92;
  }
  const lineH = size * 1.16;
  const blockH = (lines.length - 1) * lineH + size;
  const firstBaseline = y + (h - blockH) / 2 + size * 0.84;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = header.ink;
  lines.forEach((line, i) => {
    if (!line) return;
    ctx.fillText(line, innerX, firstBaseline + i * lineH);
  });

  // 아래 민트 진행 바 — 제목이 떠 있는 동안 채워진다
  if (header.bar > 0.001) {
    const barH = Math.max(3, fontPx * Math.min(0.5, header.bar));
    const gap = Math.max(2, fontPx * 0.12);
    const barY = y + h + gap;
    ctx.fillStyle = 'rgba(17,17,17,0.3)';
    ctx.fillRect(x, barY, totalW, barH);
    const start = hook.start ?? 0;
    const span = hook.end != null ? Math.max(0.3, hook.end - start) : 3;
    const f = Math.max(0, Math.min(1, (t - start) / span));
    ctx.fillStyle = header.accent;
    ctx.fillRect(x, barY, totalW * f, barH);
    ctx.strokeStyle = header.border;
    ctx.lineWidth = Math.max(1, border * 0.6);
    ctx.strokeRect(x + border * 0.3, barY + border * 0.3, totalW - border * 0.6, barH - border * 0.6);
  }

  ctx.restore();
}

/** 제목 위 형광펜 태그 / 흰 라벨 박스 — 레시피 01·01-2·03 */
function drawHookTag(
  ctx: CanvasRenderingContext2D,
  hook: HookTitle,
  tag: NonNullable<ReturnType<typeof hookDecorOf>['tag']>,
  W: number,
  blockTop: number,
  fontPx: number,
  position: 'top' | 'bottom' = 'top',
): void {
  const tagPx = Math.max(6, fontPx * tag.scale);
  const family = fontFamilyName(tag.font ?? hook.font, hook.weight);
  ctx.font = `400 ${tagPx}px "${family}", "Malgun Gothic", sans-serif`;
  const width = ctx.measureText(tag.text).width;
  const padX = tagPx * 0.8;
  const boxW = width + padX * 2;
  const boxH = tagPx * 1.5;
  const centerX = W / 2 + (tag.offsetX ?? 0) * W;
  // 위 태그는 제목 위로, 아래 태그는 제목 아래로 띄운다
  const centerY =
    position === 'top'
      ? blockTop - tag.gap * fontPx - boxH / 2
      : blockTop + tag.gap * fontPx + boxH / 2;

  ctx.save();
  ctx.translate(centerX, centerY);
  if (Math.abs(tag.rotate) > 0.01) ctx.rotate((tag.rotate * Math.PI) / 180);
  if (tag.background && tag.background !== 'none') {
    const radius = Math.min(boxH / 2, tagPx * (tag.radius ?? 0.16));
    ctx.fillStyle = tag.background;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, radius);
    } else {
      ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
    }
    // 꼬리 달린 말풍선 태그 — 박스 아래로 짧은 꼬리를 이어 붙인다
    const tagTail = tag.tail ?? 'none';
    if (tagTail !== 'none') {
      const tw = Math.min(boxW * 0.3, tagPx * 0.9);
      const th = tagPx * 0.5;
      const tx =
        tagTail === 'bottom-left'
          ? -boxW / 2 + boxW * 0.16
          : tagTail === 'bottom-right'
            ? boxW / 2 - boxW * 0.16 - tw
            : -tw / 2;
      ctx.moveTo(tx, boxH / 2 - 1);
      ctx.lineTo(tx + tw, boxH / 2 - 1);
      ctx.lineTo(tx + tw * 0.35, boxH / 2 + th);
      ctx.closePath();
    }
    ctx.fill();
    // 얇은 검정 테두리 — 민트 박스 템플릿의 직각 라벨
    const borderW = tag.borderWidth ?? 0;
    if (borderW > 0) {
      ctx.lineWidth = Math.max(1, tagPx * borderW);
      ctx.strokeStyle = tag.borderColor ?? '#111111';
      ctx.stroke();
    }
  }
  ctx.font = `400 ${tagPx}px "${family}", "Malgun Gothic", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const strokeW = (tag.strokeWidth ?? 0) * tagPx;
  if (strokeW > 0.2) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW * 2;
    ctx.strokeStyle = tag.strokeColor ?? '#000000';
    ctx.strokeText(tag.text, 0, tagPx * 0.35);
  }
  ctx.fillStyle = tag.color;
  ctx.fillText(tag.text, 0, tagPx * 0.35);
  ctx.restore();
}

/** 아치형 장식 문구 — 레시피 02 상단의 곡선 문구 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  arc: NonNullable<ReturnType<typeof hookDecorOf>['arcText']>,
  W: number,
  blockTop: number,
  fontPx: number,
): void {
  const sizePx = Math.max(6, fontPx * arc.size);
  const family = fontFamilyName('pretendard', 'regular');
  ctx.save();
  ctx.font = `400 ${sizePx}px "${family}", "Malgun Gothic", sans-serif`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  const chars = [...arc.text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const curve = Math.max(0.05, Math.min(0.9, arc.curve));
  const radius = Math.max(W * 0.28, W * (1.15 - curve));
  const apexY = blockTop - arc.gap * fontPx - sizePx;
  let x = -total / 2;
  const strokeW = (arc.strokeWidth ?? 0) * sizePx;
  chars.forEach((ch, i) => {
    const mid = x + widths[i] / 2;
    const angle = mid / radius;
    const px = W / 2 + radius * Math.sin(angle);
    const py = apexY + radius * (1 - Math.cos(angle));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    if (strokeW > 0.2) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeW * 2;
      ctx.strokeStyle = arc.strokeColor ?? 'rgba(255,255,255,0.65)';
      ctx.strokeText(ch, 0, 0);
    }
    ctx.fillStyle = arc.color;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    x += widths[i];
  });
  ctx.restore();
}

/** 별 장식 — 레시피 04 의 ★ 포인트 */
function drawSparkles(
  ctx: CanvasRenderingContext2D,
  W: number,
  blockTop: number,
  blockHeight: number,
): void {
  const spots = [
    { x: -0.20, y: -0.10, s: 0.020, color: '#111111' },
    { x: -0.11, y: 0.02, s: 0.028, color: '#FF3DCB' },
    { x: 0.18, y: 0.16, s: 0.030, color: '#111111' },
    { x: 0.23, y: 0.24, s: 0.020, color: '#FF3DCB' },
    { x: 0.01, y: -0.04, s: 0.014, color: '#FF3DCB' },
  ];
  const centerY = blockTop + blockHeight * 0.62;
  ctx.save();
  spots.forEach((spot) => {
    const cx = W / 2 + spot.x * W;
    const cy = centerY + spot.y * W;
    const r = spot.s * W;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.42;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = spot.color;
    ctx.fill();
  });
  ctx.restore();
}

function drawWordsCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baseline: number,
  sizePx: number,
  color: string,
  strokeW: number,
  strokeColor: string,
  family: string,
  accent?: { color: string; extraStroke: number },
): void {
  const words = splitWords(text);
  if (!words.length) return;
  ctx.font = `400 ${sizePx}px "${family}", "Malgun Gothic", sans-serif`;
  const widths = words.map((w) => ctx.measureText(w).width);
  const space = sizePx * SPACE_ADVANCE;
  const total = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, words.length - 1);
  drawHookWords(ctx, words, widths, space, centerX - total / 2, baseline,
    color, strokeW, strokeColor, family, sizePx, accent);
}
