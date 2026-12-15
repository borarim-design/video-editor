/**
 * 캔버스 컴포지터 — 미리보기와 내보내기가 **같은 함수**를 지난다.
 *
 * Concat 의 합성 순서를 따른다.
 *   영상(트랜지션 합성) → 마스크(모자이크/블러) → 스티커 → 자막·후킹 타이틀
 *   → 비네팅·그레인 → (편집용 가이드)
 *
 * 모든 그리기는 "출력 프레임" 좌표(outW×outH)에서 하고, 캔버스가 작을 때는
 * `ctx.setTransform(scale…)` 로 통째로 줄인다. 그래서 미리보기는 720px 로
 * 가볍게, 내보내기는 1080px 로 같은 그림을 만든다.
 */
import { outputGeometry, type Geometry } from '../lib/layout';
import { drawSubtitles } from '../lib/preview';
import { drawHook } from '../lib/hook-draw';
import { DEFAULT_DECOR, DEFAULT_HOOK, DEFAULT_OVERLAYS, DEFAULT_STYLE, HOOK_PRESETS } from '../design-kit/presets';
import { drawStickers } from '../design-kit/stickers';
import { drawBubbleStickers } from '../design-kit/bubbles';
import { drawFrames, drawOverlays } from '../design-kit/widgets';
import { getPatternImage } from '../design-kit/patterns';
import type { Cue, HookTitle, ImageSticker, SubtitleStyle } from '../types';
import {
  type Animation,
  type Transform,
  animStateAt,
  opacityAt,
  transformAt,
} from './ease';
import { resolveGrade, canvasFilterSupported, type ResolvedGrade } from './looks';
import { drawMaskEffect, type ShapeMask, type MaskShapeId } from './mask';
import { VideoPool } from './media';
import {
  type MaskDoc,
  type ProjectBackground,
  type ProjectDoc,
  type Slot,
  type TextDoc,
  locateTime,
  layoutSlots,
  totalDuration,
  visibleSlotsAt,
} from './timeline';

export interface RenderOptions {
  canvas: HTMLCanvasElement;
  project: ProjectDoc;
  t: number;
  pool: VideoPool;
  /** 미리보기용 최대 변 길이(px). 내보낼 때는 생략해 원본 크기로. */
  maxDimension?: number;
  /** 편집 가이드(선택한 마스크 박스, 선택한 클립 표시)를 그릴지 */
  guides?: GuideState | null;
  /** 사용자가 소리를 켰는지 — 재생 중인 클립의 음소거 여부 */
  soundOn?: boolean;
}

export interface GuideState {
  selectedMaskId?: string | null;
  /** 드래그 중인 마스크 임시 박스(0..1) */
  draftMask?: { x: number; y: number; w: number; h: number } | null;
}

export interface RenderReport {
  geometry: Geometry;
  scale: number;
  /** 실제로 영상 프레임이 그려졌는지(검은 화면 감지) */
  drewVideo: boolean;
  /** 그 시각에 보이는 클립 수 */
  visibleClips: number;
}

/** 마스크 키프레임 보간 — 시각에 따라 위치·크기가 부드럽게 움직인다. */
export function maskAt(mask: MaskDoc, t: number): { x: number; y: number; w: number; h: number } {
  const keys = [...mask.keys].sort((a, b) => a.t - b.t);
  if (!keys.length) return { x: mask.x, y: mask.y, w: mask.w, h: mask.h };
  const span = Math.max(0.001, mask.end - mask.start);
  const x = Math.min(1, Math.max(0, (t - mask.start) / span));
  if (x <= keys[0].t) return { x: keys[0].x, y: keys[0].y, w: keys[0].w, h: keys[0].h };
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1];
    const b = keys[i];
    if (x <= b.t) {
      const span2 = b.t - a.t;
      const k = span2 <= 1e-6 ? 1 : (x - a.t) / span2;
      const e = k * k * (3 - 2 * k); // smoothstep — lerp 의 부드러운 형태
      return {
        x: a.x + (b.x - a.x) * e,
        y: a.y + (b.y - a.y) * e,
        w: a.w + (b.w - a.w) * e,
        h: a.h + (b.h - a.h) * e,
      };
    }
  }
  const last = keys[keys.length - 1];
  return { x: last.x, y: last.y, w: last.w, h: last.h };
}

function toShapeMask(mask: MaskDoc, rect: { x: number; y: number; w: number; h: number }, W: number, H: number): ShapeMask {
  const short = Math.max(1, Math.min(W, H));
  return {
    shape: mask.shape as MaskShapeId,
    x: rect.x + rect.w / 2 - 0.5,
    y: rect.y + rect.h / 2 - 0.5,
    width: (rect.w * W) / short,
    height: (rect.h * H) / short,
    rotation: mask.rotation,
    roundness: mask.roundness,
    feather: mask.feather,
    invert: mask.invert,
  };
}

// ------------------------------------------------------------------ 그레인/비네팅

let grainTile: HTMLCanvasElement | null = null;
function getGrainTile(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    let seed = 0x9e3779b9;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 110 + ((seed >>> 16) % 90);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  grainTile = canvas;
  return canvas;
}

function drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number, frameSeed: number): void {
  if (amount <= 0.004) return;
  const tile = getGrainTile();
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, amount * 0.4);
  ctx.globalCompositeOperation = 'overlay';
  // 프레임마다 조금씩 옮겨 정지 그림처럼 보이지 않게 한다(결정적).
  const ox = (frameSeed * 37) % 128;
  const oy = (frameSeed * 71) % 128;
  ctx.translate(-ox, -oy);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W + 128, H + 128);
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number): void {
  if (amount <= 0.004) return;
  const gradient = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.75);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, amount)})`);
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawColorLayers(ctx: CanvasRenderingContext2D, W: number, H: number, grade: ResolvedGrade): void {
  if (!grade.layers.length) return;
  ctx.save();
  grade.layers.forEach((layer) => {
    ctx.globalCompositeOperation = layer.mode;
    ctx.globalAlpha = Math.min(1, layer.opacity);
    ctx.fillStyle = layer.color;
    ctx.fillRect(0, 0, W, H);
  });
  ctx.restore();
}

// ------------------------------------------------------------------ 배경

/**
 * 클립 밑에 깔리는 영상 배경 — 없음(검정) / 단색 / 패턴 108종.
 *
 * 패턴은 1920×1080 원본을 cover 로 채운다(비율이 달라도 잘리기만 한다).
 * 이미지가 아직 로드되지 않았으면 아무것도 그리지 않는다 — 검정 바탕이 남고,
 * 로드가 끝나면 `subscribePatternLoaded` 구독(미리보기)이 다시 그린다.
 */
function drawBackground(
  ctx: CanvasRenderingContext2D,
  background: ProjectBackground | undefined,
  W: number,
  H: number,
  filterOk: boolean,
): void {
  if (!background || background.kind === 'none') return;

  if (background.kind === 'solid') {
    ctx.save();
    ctx.fillStyle = background.color || '#000000';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return;
  }

  const img = getPatternImage(background.src);
  if (!img) return;
  const cover = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * cover;
  const dh = img.naturalHeight * cover;
  const blur = Math.max(0, Math.min(40, background.blur ?? 0));
  const dim = Math.max(0, Math.min(0.95, (background.dim ?? 0) / 100));

  ctx.save();
  if (blur > 0 && filterOk) {
    // 가장자리가 투명하게 번지지 않도록 블러만큼 바깥까지 그린다.
    const pad = blur * 2;
    ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(img, (W - dw) / 2 - pad, (H - dh) / 2 - pad, dw + pad * 2, dh + pad * 2);
    ctx.filter = 'none';
  } else {
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  if (dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${dim})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ 클립 그리기

interface ClipDraw {
  alpha: number;
  /** 프레임 중심 기준 추가 이동(프레임 비율) */
  dx: number;
  dy: number;
  /** 프레임 중심 기준 추가 확대 */
  scale: number;
}

function drawClipFrame(
  ctx: CanvasRenderingContext2D,
  slot: Slot,
  source: CanvasImageSource | null,
  progress: number,
  W: number,
  H: number,
  grade: ResolvedGrade,
  extra: ClipDraw,
  filterOk: boolean,
): boolean {
  const clip = slot.clip;
  const tf: Transform = transformAt(clip.animation as Animation | null, clip.transform, progress);
  const anim = animStateAt(clip.anim, progress);
  const alpha = opacityAt(clip.animation as Animation | null, 1, progress) * anim.alpha * extra.alpha;
  if (alpha <= 0.002) return false;

  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(W / 2 + (tf.offsetX + anim.dx + extra.dx) * W, H / 2 + (tf.offsetY + anim.dy + extra.dy) * H);
  ctx.rotate(((tf.rotation + anim.rotate) * Math.PI) / 180);
  const s = tf.scale * anim.scale * extra.scale;
  ctx.scale(s, s);

  let drew = false;
  if (source) {
    const sw = clip.mediaWidth || W;
    const sh = clip.mediaHeight || H;
    const cover = Math.max(W / sw, H / sh);
    const dw = sw * cover;
    const dh = sh * cover;
    if (filterOk && grade.filter) ctx.filter = grade.filter;
    try {
      ctx.drawImage(source, -dw / 2, -dh / 2, dw, dh);
      drew = true;
    } catch {
      drew = false;
    }
    ctx.filter = 'none';
  } else {
    ctx.fillStyle = '#000';
    ctx.fillRect(-W / 2, -H / 2, W, H);
  }

  if (anim.reveal < 0.999) {
    // 타자기: 아직 안 나온 부분을 덮는다.
    ctx.fillStyle = '#000';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillRect(-W / 2 + W * anim.reveal, -H / 2, W, H);
  }

  ctx.restore();
  return drew;
}

// ------------------------------------------------------------------ 텍스트

function styleFor(text: TextDoc): SubtitleStyle {
  return {
    ...DEFAULT_STYLE,
    preset: text.preset,
    font: text.font,
    weight: text.weight,
    fontSize: text.fontSize,
    yPercent: text.y * 100,
    color: text.color,
    accent: text.accent,
    strokeColor: text.strokeColor,
    strokeWidth: text.strokeWidth,
    boxColor: text.boxColor,
    boxOpacity: text.boxOpacity,
    boxRadius: text.boxRadius ?? DEFAULT_STYLE.boxRadius,
    boxPadX: text.boxPadX ?? DEFAULT_STYLE.boxPadX,
    boxPadY: text.boxPadY ?? DEFAULT_STYLE.boxPadY,
    letterSpacing: text.letterSpacing ?? DEFAULT_STYLE.letterSpacing,
    lineHeight: text.lineHeight ?? DEFAULT_STYLE.lineHeight,
    hollow: text.hollow ?? false,
    glow: text.glow ?? 0,
    shadow: text.shadow ?? DEFAULT_STYLE.shadow,
    boxTail: text.boxTail ?? 'none',
    boxShape: text.boxShape ?? 'rect',
    lineColors: text.lineColors,
    lineBox: text.lineBox ?? 'none',
    lineBoxColors: text.lineBoxColors,
    lineBoxRadius: text.lineBoxRadius,
    asterisk: text.asterisk ?? false,
  };
}

function hookFor(text: TextDoc): HookTitle {
  // 프리셋의 장식(태그·줄 배치·3D)까지 살리고, 줄 값(텍스트 시트에서 고친 폰트·색)은 그 위에 덮는다.
  const def = text.hookPreset ? HOOK_PRESETS.find((p) => p.id === text.hookPreset) : null;
  const stored = text.hookStyle ?? {};
  const merged = {
    ...DEFAULT_HOOK,
    ...(def?.style ?? {}),
    ...stored,
  } as HookTitle;
  const decor = {
    ...DEFAULT_DECOR,
    ...(def?.style.decor ?? {}),
    ...(stored.decor ?? {}),
  };
  return {
    ...merged,
    enabled: true,
    preset: (text.hookPreset as HookTitle['preset'] | undefined) ?? 'plain',
    title: text.text,
    start: text.start,
    end: text.end,
    yPercent: text.y * 100,
    fontSize: text.fontSize,
    font: text.font,
    weight: text.weight,
    color: text.color,
    accent: text.accent,
    strokeColor: text.strokeColor,
    strokeWidth: text.strokeWidth,
    boxColor: text.boxColor,
    boxOpacity: text.boxOpacity,
    hollow: text.hollow ?? merged.hollow ?? false,
    glow: text.glow ?? merged.glow ?? 0,
    speedLines: { ...(merged.speedLines ?? DEFAULT_HOOK.speedLines) },
    decor: {
      ...decor,
      barColors: decor.barColors?.length ? [...decor.barColors] : [...DEFAULT_DECOR.barColors],
    },
  };
}

/** 자막·후킹 타이틀을 애니메이션과 함께 그린다. */
function drawTexts(ctx: CanvasRenderingContext2D, project: ProjectDoc, t: number, W: number, H: number): void {
  const list = project.texts.filter((text) => t >= text.start - 1e-6 && t <= text.end + 1e-6);
  for (const text of list) {
    const span = Math.max(0.001, text.end - text.start);
    const progress = Math.min(1, Math.max(0, (t - text.start) / span));
    const anim = animStateAt(text.anim, progress);
    if (anim.alpha <= 0.002) continue;
    const originX = text.x * W;
    const originY = text.y * H;

    ctx.save();
    ctx.globalAlpha = Math.min(1, anim.alpha);
    // 좌우 위치: 기본 레이아웃은 가운데 정렬이므로 x 오프셋만큼 먼저 옮긴다.
    ctx.translate((text.x - 0.5) * W, 0);
    // 애니메이션은 글자 중심(정확히는 text.x, text.y 지점)을 기준으로 건다.
    ctx.translate(originX + anim.dx * W, originY + anim.dy * H);
    ctx.rotate((anim.rotate * Math.PI) / 180);
    ctx.scale(anim.scale, anim.scale);
    ctx.translate(-originX, -originY);
    if (anim.reveal < 0.999) {
      ctx.beginPath();
      ctx.rect(0, 0, W * Math.max(0.01, anim.reveal) + (text.x - 0.5) * W, H);
      ctx.clip();
    }

    if (text.hook) {
      drawHook(ctx, hookFor(text), W, H, t);
    } else {
      const cue: Cue = { id: text.id, start: text.start, end: text.end, text: text.text, words: [] };
      drawSubtitles(ctx, [cue], styleFor(text), t, W, H);
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ 메인

export function renderFrame(opts: RenderOptions): RenderReport {
  const { canvas, project, t, pool } = opts;
  const geo = outputGeometry(project.sourceWidth, project.sourceHeight, project.aspect);
  const maxDim = opts.maxDimension ?? 0;
  // 짧은 변 기준으로 줄인다 — 9:16 이면 720 → 720×1280, 내보내기 1080 → 1080×1920.
  const shortSide = Math.min(geo.outW, geo.outH);
  const scale = maxDim > 0 ? Math.min(1, maxDim / shortSide) : 1;
  const W = geo.outW;
  const H = geo.outH;
  const pixelW = Math.max(2, Math.round(W * scale));
  const pixelH = Math.max(2, Math.round(H * scale));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('캔버스를 준비하지 못했어요.');

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const filterOkBg = canvasFilterSupported();
  // 영상 배경 — 클립보다 아래. 클립이 화면을 다 덮고 있으면 그대로 가려진다.
  drawBackground(ctx, project.background, W, H, filterOkBg);

  const slots = layoutSlots(project.clips);
  const visible = visibleSlotsAt(slots, t);
  const grade = resolveGrade(project.grade);
  const filterOk = canvasFilterSupported();
  let drewVideo = false;
  let flash = 0;

  if (visible.length === 1) {
    const only = visible[0];
    const el = pool.element(only.slot.clip.srcUrl, !opts.soundOn);
    const source = pool.drawable(only.slot.clip.srcUrl) ? el : null;
    const own = resolveGrade(only.slot.clip.look ?? project.grade);
    drewVideo = drawClipFrame(ctx, only.slot, source, only.progress, W, H, own, { alpha: 1, dx: 0, dy: 0, scale: 1 }, filterOk) || drewVideo;
  } else if (visible.length >= 2) {
    const incoming = visible[visible.length - 1];
    const outgoing = visible[0];
    const trans = incoming.slot.clip.transition;
    const transDur = Math.max(0.001, incoming.slot.transitionDuration);
    const p = Math.min(1, Math.max(0, (t - incoming.slot.start) / transDur));

    const outEl = pool.element(outgoing.slot.clip.srcUrl, !opts.soundOn);
    const outSrc = pool.drawable(outgoing.slot.clip.srcUrl) ? outEl : null;
    drewVideo =
      drawClipFrame(
        ctx,
        outgoing.slot,
        outSrc,
        outgoing.progress,
        W,
        H,
        resolveGrade(outgoing.slot.clip.look ?? project.grade),
        { alpha: 1, dx: 0, dy: 0, scale: 1 },
        filterOk,
      ) || drewVideo;

    const inEl = pool.element(incoming.slot.clip.srcUrl, !opts.soundOn);
    const inSrc = pool.drawable(incoming.slot.clip.srcUrl) ? inEl : null;
    const extra: ClipDraw = { alpha: 1, dx: 0, dy: 0, scale: 1 };
    switch (trans.type) {
      case 'crossfade':
        extra.alpha = p;
        break;
      case 'slide':
        extra.dx = (1 - p) * 1;
        break;
      case 'zoom':
        extra.scale = 1.28 - 0.28 * p;
        extra.alpha = Math.min(1, p * 1.5);
        break;
      case 'flash':
        extra.alpha = Math.min(1, p * 1.2);
        flash = Math.sin(Math.PI * Math.min(1, Math.max(0, p))) * 0.92;
        break;
      default:
        extra.alpha = 1;
        break;
    }
    drewVideo =
      drawClipFrame(
        ctx,
        incoming.slot,
        inSrc,
        incoming.progress,
        W,
        H,
        resolveGrade(incoming.slot.clip.look ?? project.grade),
        extra,
        filterOk,
      ) || drewVideo;

    if (flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = flash;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // 색 유리는 영상 위에 (마스크가 색을 읽지 않게 먼저)
  drawColorLayers(ctx, W, H, grade);

  // 마스크
  for (const mask of project.masks) {
    if (t < mask.start - 1e-6 || t > mask.end + 1e-6) continue;
    const rect = maskAt(mask, t);
    drawMaskEffect(ctx, toShapeMask(mask, rect, W, H), W, H, {
      mode: mask.mode,
      strength: mask.strength,
    });
  }

  // 스티커
  if (project.stickers.length) {
    const stickers: ImageSticker[] = project.stickers.map((s) => ({
      id: s.id,
      name: s.name,
      src: s.src,
      x: s.x,
      y: s.y,
      width: s.width,
      rotation: s.rotation,
      frame: s.frame,
      frameColor: s.frameColor,
      opacity: s.opacity,
      start: s.start,
      end: s.end,
      enabled: true,
    }));
    drawStickers(ctx, stickers, W, H, { t, selectedId: null });
  }

  // 말풍선 스티커 — 사진 스티커 위, 글자 아래(붙인 스티커 감성)
  drawBubbleStickers(ctx, project.bubbles, W, H, { t });

  // 감성 위젯(뷰파인더·날짜 카드·장소 카드)
  const overlays = project.overlays ?? DEFAULT_OVERLAYS;
  drawOverlays(ctx, overlays, W, H);

  // 텍스트(자막 · 후킹 타이틀)
  drawTexts(ctx, project, t, W, H);

  // 비네팅 · 그레인
  drawVignette(ctx, W, H, grade.vignette);
  const frameIndex = Math.round(t * (project.fps || 30));
  drawGrain(ctx, W, H, grade.grain, frameIndex);

  // 프레임 장식(브라우저 창 · 픽셀 테두리 · 민트 진행 바) — 맨 위에 얹어 액자 안 영상처럼
  drawFrames(ctx, overlays, W, H, t, totalDuration(project.clips));

  // 편집 가이드
  if (opts.guides) {
    const draft = opts.guides.draftMask;
    if (draft) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = Math.max(2, W / 260);
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(draft.x * W, draft.y * H, draft.w * W, draft.h * H);
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.fillRect(draft.x * W, draft.y * H, draft.w * W, draft.h * H);
      ctx.restore();
    }
    const selected = opts.guides.selectedMaskId
      ? project.masks.find((m) => m.id === opts.guides?.selectedMaskId)
      : null;
    if (selected && t >= selected.start - 1e-6 && t <= selected.end + 1e-6) {
      const rect = maskAt(selected, t);
      ctx.save();
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = Math.max(2, W / 300);
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(rect.x * W, rect.y * H, rect.w * W, rect.h * H);
      // 키프레임 표시
      selected.keys.forEach((k) => {
        const kt = selected.start + (selected.end - selected.start) * k.t;
        if (Math.abs(kt - t) < 0.15) {
          ctx.fillStyle = '#f472b6';
          ctx.beginPath();
          ctx.arc((k.x + k.w / 2) * W, (k.y + k.h / 2) * H, Math.max(3, W / 120), 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.restore();
    }
  }

  return { geometry: geo, scale, drewVideo, visibleClips: visible.length };
}

/**
 * 고정 프레임 한 장(썸네일·첫 프레임 표시). `renderFrame` 과 같은 경로를
 * 쓰되 목표 시각의 클립을 정확히 찾아 탐색한 뒤 그린다.
 */
export async function renderStill(
  opts: RenderOptions & { quality?: number },
): Promise<RenderReport> {
  const slots = layoutSlots(opts.project.clips);
  const located = locateTime(slots, opts.t);
  if (located) {
    await opts.pool.prepare(located.slot.clip.srcUrl);
    await opts.pool.seek(located.slot.clip.srcUrl, located.source);
  }
  return renderFrame(opts);
}

/** 현재 시각의 클립 목록(재생 동기화용). */
export function activeSlots(project: ProjectDoc, t: number): { slot: Slot; progress: number; source: number; local: number }[] {
  const slots = layoutSlots(project.clips);
  return visibleSlotsAt(slots, t).map((v) => ({
    slot: v.slot,
    progress: v.progress,
    local: v.local,
    source: v.slot.sourceStart + v.local * Math.max(0.1, v.slot.clip.speed),
  }));
}
