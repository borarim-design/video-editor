/**
 * 그림의 일부를 가리는 도형 — Concat `concat-core/src/mask.rs` 이식.
 *
 * Concat 은 도형을 해석적(부호 있는 거리장)으로 그려 텍스처 없이 어떤
 * 크기에서도 날카롭다. 거리는 그림의 **짧은 변** 단위로 재기 때문에 원은
 * 어떤 화면비에서도 둥글고, 페더의 부드러움도 720p 와 4K 가 같다.
 *
 * 웹에서는 두 가지를 함께 쓴다.
 *  - `coverage()`: Concat 과 같은 해석적 계산(테스트·정밀 검증용).
 *  - `drawMaskEffect()`: 캔버스 경로 + 다단 축소/확대 블러로 같은 모양을
 *    실시간에 그린다. `ctx.filter` 가 없는 iOS Safari 에서도 동작해야 하므로
 *    블러는 **필터 대신 축소·확대**로 만든다(이전 버전이 아이폰에서 모자이크
 *    가장자리가 안 먹던 원인).
 */

export type MaskShapeId = 'rectangle' | 'circle' | 'heart' | 'star' | 'linear' | 'mirror';

export const MASK_SHAPES: { id: MaskShapeId; label: string }[] = [
  { id: 'rectangle', label: '사각형' },
  { id: 'circle', label: '원형' },
  { id: 'heart', label: '하트' },
  { id: 'star', label: '별' },
  { id: 'linear', label: '반원(위)' },
  { id: 'mirror', label: '가로 띠' },
];

/** 도형 코드 — Concat 의 셰이더 번호와 같다. 0 은 마스크 없음. */
const SHAPE_CODE: Record<MaskShapeId, number> = {
  linear: 1,
  mirror: 2,
  circle: 3,
  rectangle: 4,
  heart: 5,
  star: 6,
};

export interface ShapeMask {
  shape: MaskShapeId;
  /** 중심의 그림 중심으로부터의 오프셋(그림 폭/높이 대비). 양수는 오른쪽/아래. */
  x: number;
  y: number;
  /** 상자의 폭(짧은 변 단위). `linear` 는 폭이 없다. */
  width: number;
  /** 상자의 높이(짧은 변 단위). `mirror` 는 두께. */
  height: number;
  /** 중심 기준 시계방향 회전(도). */
  rotation: number;
  /** 사각형 모서리의 둥글기 0..1 */
  roundness: number;
  /** 가장자리의 부드러움 0..1 */
  feather: number;
  /** 도형 바깥을 남긴다. */
  invert: boolean;
}

export function defaultShapeMask(shape: MaskShapeId = 'rectangle'): ShapeMask {
  return {
    shape,
    x: 0,
    y: 0,
    width: 0.5,
    height: 0.5,
    rotation: 0,
    roundness: 0.12,
    feather: 0.08,
    invert: false,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function length2(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

function sign(v: number): number {
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

function ellipseDistance(px: number, py: number, rx: number, ry: number): number {
  const k0 = length2(px / rx, py / ry);
  const k1 = length2(px / (rx * rx), py / (ry * ry));
  if (k1 <= 1e-9) return -Math.min(rx, ry);
  return (k0 * (k0 - 1)) / k1;
}

function roundedBoxDistance(px: number, py: number, hx: number, hy: number, radius: number): number {
  const qx = Math.abs(px) - hx + radius;
  const qy = Math.abs(py) - hy + radius;
  return length2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function heartDistance(px: number, py: number): number {
  const x = Math.abs(px);
  const y = py;
  if (y + x > 1) return length2(x - 0.25, y - 0.75) - Math.SQRT2 / 4;
  const m = Math.max(x + y, 0) * 0.5;
  return (
    Math.sqrt(Math.min((x * x + (y - 1) * (y - 1)), ((x - m) * (x - m) + (y - m) * (y - m)))) *
    sign(x - y)
  );
}

function starDistance(x: number, y: number): number {
  const K1x = 0.809017;
  const K1y = -0.58778524;
  const K2x = -0.809017;
  const K2y = -0.58778524;
  const INNER = 0.45;
  let px = Math.abs(x);
  let py = y;
  const d1 = Math.max(K1x * px + K1y * py, 0) * 2;
  px -= d1 * K1x;
  py -= d1 * K1y;
  const d2 = Math.max(K2x * px + K2y * py, 0) * 2;
  px -= d2 * K2x;
  py -= d2 * K2y;
  px = Math.abs(px);
  py -= 1;
  const bax = INNER * -K1y;
  const bay = INNER * K1x - 1;
  const h = clamp((px * bax + py * bay) / (bax * bax + bay * bay), 0, 1);
  return length2(px - bax * h, py - bay * h) * sign(py * bax - px * bay);
}

/** 도형의 모서리까지의 부호 있는 거리(짧은 변 단위, 안이 음수). */
export function shapeDistance(shape: MaskShapeId, px: number, py: number, hx: number, hy: number, radius: number): number {
  switch (shape) {
    case 'linear':
      return py;
    case 'mirror':
      return Math.abs(py) - hy;
    case 'circle':
      return ellipseDistance(px, py, hx, hy);
    case 'rectangle':
      return roundedBoxDistance(px, py, hx, hy, radius);
    case 'heart': {
      const SIDE = 0.6035534;
      const MID = 0.5517767;
      const qx = (px / hx) * SIDE;
      const qy = MID - (py / hy) * MID;
      return heartDistance(qx, qy) * Math.min(hx / SIDE, hy / MID);
    }
    case 'star':
      return starDistance(px / hx, -py / hy) * Math.min(hx, hy);
    default:
      return -1;
  }
}

/**
 * 그림 `width`×`height` 위에서 `u`,`v`(0..1) 지점이 도형 안에 얼마나
 * 들어가는지 0..1. Concat `coverage_grown` 과 같은 식.
 */
export function coverage(mask: ShapeMask, u: number, v: number, width: number, height: number, grow = 0): number {
  const short = Math.max(1, Math.min(width, height));
  const aspectW = width / short;
  const aspectH = height / short;
  const halfW = Math.max(1e-4, mask.width / 2);
  const halfH = Math.max(1e-4, mask.height / 2);
  const radius = clamp(mask.roundness, 0, 1) * Math.min(halfW, halfH);
  const band = Math.max(clamp(mask.feather, 0, 1) * 0.5, 1 / short);
  const rad = (mask.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = (u - 0.5 - mask.x) * aspectW;
  const dy = (v - 0.5 - mask.y) * aspectH;
  const px = dx * cos + dy * sin;
  const py = -dx * sin + dy * cos;
  const d = shapeDistance(mask.shape, px, py, halfW, halfH, radius) - grow;
  const kept = 1 - smoothstep(-band * 0.5, band * 0.5, d);
  return mask.invert ? 1 - kept : kept;
}

export function maskCode(shape: MaskShapeId): number {
  return SHAPE_CODE[shape];
}

// ---------------------------------------------------------------- 캔버스 그리기

/** 도형 경로를 출력 픽셀 좌표로 만든다. */
export function traceMaskPath(
  ctx: CanvasRenderingContext2D,
  mask: ShapeMask,
  width: number,
  height: number,
): void {
  const short = Math.max(1, Math.min(width, height));
  const cx = (0.5 + mask.x) * width;
  const cy = (0.5 + mask.y) * height;
  const hw = Math.max(0.5, (mask.width / 2) * short);
  const hh = Math.max(0.5, (mask.height / 2) * short);
  const rad = (mask.rotation * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);
  ctx.beginPath();

  switch (mask.shape) {
    case 'circle':
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;
    case 'mirror':
      ctx.rect(-hw, -hh, hw * 2, hh * 2);
      break;
    case 'linear':
      // 중심선 위쪽 절반을 남긴다(회전으로 각도를 준다).
      ctx.rect(-hw * 4, -hh * 4, hw * 8, hh * 4);
      break;
    case 'heart':
      traceHeart(ctx, hw, hh);
      break;
    case 'star':
      traceStar(ctx, hw, hh);
      break;
    case 'rectangle':
    default: {
      const radius = clamp(mask.roundness, 0, 1) * Math.min(hw, hh);
      if (radius > 0.5) roundRect(ctx, -hw, -hh, hw * 2, hh * 2, radius);
      else ctx.rect(-hw, -hh, hw * 2, hh * 2);
      break;
    }
  }
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function traceHeart(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
  // 하트 곡선: 위 두 봉우리, 아래 한 점.
  ctx.moveTo(0, hh * 0.85);
  ctx.bezierCurveTo(-hw * 1.15, hh * 0.1, -hw * 0.85, -hh * 1.0, 0, -hh * 0.35);
  ctx.bezierCurveTo(hw * 0.85, -hh * 1.0, hw * 1.15, hh * 0.1, 0, hh * 0.85);
  ctx.closePath();
}

function traceStar(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
  const points = 5;
  const inner = 0.45;
  for (let i = 0; i < points * 2; i += 1) {
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : inner;
    const x = Math.cos(angle) * hw * r;
    const y = Math.sin(angle) * hh * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

/**
 * `ctx.filter` 없이 블러를 만든다 — 축소한 뒤 부드럽게 확대하는 것을
 * 여러 번 겹친다. iOS Safari 에서도 확실히 동작한다.
 */
function drawSoftened(
  dst: CanvasRenderingContext2D,
  src: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius: number,
  passes = 2,
): void {
  let prev = makeCanvas(dw, dh);
  const pctx = prev.getContext('2d');
  if (!pctx) return;
  pctx.imageSmoothingEnabled = true;
  pctx.drawImage(src.canvas, sx, sy, sw, sh, 0, 0, dw, dh);

  const steps = Math.max(1, Math.min(4, passes));
  for (let i = 0; i < steps; i += 1) {
    const k = Math.max(2, Math.round(radius / (steps - i) / 1.1) || 2);
    const small = makeCanvas(Math.max(1, Math.floor(dw / k)), Math.max(1, Math.floor(dh / k)));
    const sctx = small.getContext('2d');
    if (!sctx) break;
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(prev, 0, 0, small.width, small.height);
    pctx.clearRect(0, 0, dw, dh);
    pctx.imageSmoothingEnabled = true;
    pctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, dw, dh);
  }
  dst.drawImage(prev, 0, 0, dw, dh, dx, dy, dw, dh);
}

export interface MaskRenderOptions {
  /** 처리 방식: 블러 또는 픽셀 모자이크 */
  mode: 'blur' | 'pixelate';
  /** 0..100 */
  strength: number;
  /** 도형 가장자리 확장(짧은 변 단위). 기본 0. */
  grow?: number;
}

/**
 * 이미 그려진 프레임(`ctx`)에 한 마스크를 얹는다: 도형 안쪽만 블러/픽셀
 * 처리한 그림으로 바꿔 그린다. 페더는 마스크를 축소·확대해 부드럽게 만든다.
 */
export function drawMaskEffect(
  ctx: CanvasRenderingContext2D,
  mask: ShapeMask,
  width: number,
  height: number,
  opts: MaskRenderOptions,
): void {
  const strength = clamp(opts.strength, 0, 100);
  if (strength <= 0.5) return;
  const short = Math.max(1, Math.min(width, height));
  const grow = Math.max(0, opts.grow ?? 0);

  // 도형의 경계 상자(회전을 감안해 대각선으로 넉넉히)
  const hw = Math.max(2, (mask.width / 2) * short + grow * short);
  const hh = Math.max(2, (mask.height / 2) * short + grow * short);
  const cx = (0.5 + mask.x) * width;
  const cy = (0.5 + mask.y) * height;
  const diag = Math.sqrt(hw * hw + hh * hh) * 1.05;
  const featherPx = clamp(mask.feather, 0, 1) * short * 0.12 + 1;
  const blurRadius = (strength / 100) * short * 0.09;
  const margin = Math.ceil(blurRadius + featherPx * 2 + 2);

  let rx = Math.floor(cx - diag - margin);
  let ry = Math.floor(cy - diag - margin);
  let rw = Math.ceil(diag * 2 + margin * 2);
  let rh = Math.ceil(diag * 2 + margin * 2);
  // 캔버스 안으로 자르되, 블러가 이웃 화소를 읽을 수 있게 여유를 남긴다.
  const x0 = Math.max(0, rx);
  const y0 = Math.max(0, ry);
  const x1 = Math.min(width, rx + rw);
  const y1 = Math.min(height, ry + rh);
  rw = x1 - x0;
  rh = y1 - y0;
  if (rw < 4 || rh < 4) return;
  rx = x0;
  ry = y0;

  const src = ctx.canvas;
  const processed = makeCanvas(rw, rh);
  const pctx = processed.getContext('2d');
  if (!pctx) return;

  if (opts.mode === 'pixelate') {
    const block = Math.max(2, Math.round((strength / 100) * short * 0.06 + 2));
    const sw = Math.max(1, Math.floor(rw / block));
    const sh = Math.max(1, Math.floor(rh / block));
    const small = makeCanvas(sw, sh);
    const sctx = small.getContext('2d');
    if (!sctx) return;
    sctx.drawImage(src, rx, ry, rw, rh, 0, 0, sw, sh);
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(small, 0, 0, sw, sh, 0, 0, rw, rh);
    pctx.imageSmoothingEnabled = true;
  } else {
    const srcCtx = src.getContext('2d');
    if (!srcCtx) return;
    drawSoftened(pctx, srcCtx, rx, ry, rw, rh, 0, 0, rw, rh, Math.max(2, blurRadius), 3);
  }

  // 마스크(흰 도형) — 좌표를 영역 로컬로 옮겨 그린다.
  const maskCanvas = makeCanvas(rw, rh);
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return;
  mctx.save();
  mctx.translate(-rx, -ry);
  mctx.fillStyle = '#fff';
  const shifted: ShapeMask = mask;
  traceMaskPath(mctx, shifted, width, height);
  mctx.fill();
  mctx.restore();

  if (featherPx > 1.2) {
    const soft = makeCanvas(rw, rh);
    const sctx = soft.getContext('2d');
    if (sctx) {
      const mctx2 = maskCanvas.getContext('2d');
      if (mctx2) drawSoftened(sctx, mctx2, 0, 0, rw, rh, 0, 0, rw, rh, featherPx, 2);
      pctx.globalCompositeOperation = 'destination-in';
      pctx.drawImage(soft, 0, 0);
      pctx.globalCompositeOperation = 'source-over';
    }
  } else {
    pctx.globalCompositeOperation = 'destination-in';
    pctx.drawImage(maskCanvas, 0, 0);
    pctx.globalCompositeOperation = 'source-over';
  }

  if (mask.invert) {
    // 반전 마스크: 처리본을 빼고 원본을 도형 바깥에 남긴다.
    const inverted = makeCanvas(rw, rh);
    const ictx = inverted.getContext('2d');
    if (!ictx) return;
    ictx.drawImage(src, rx, ry, rw, rh, 0, 0, rw, rh);
    ictx.globalCompositeOperation = 'destination-out';
    const keep = makeCanvas(rw, rh);
    const kctx = keep.getContext('2d');
    if (!kctx) return;
    kctx.filter = 'none';
    kctx.drawImage(processed, 0, 0);
    ictx.drawImage(processed, 0, 0);
    ictx.globalCompositeOperation = 'source-over';
    ctx.drawImage(inverted, rx, ry);
    return;
  }

  ctx.drawImage(processed, rx, ry);
}
