/**
 * 필터 · 컬러 룩 — Concat `concat-effects/packages/*` 의 룩들을 웹으로 옮긴 것.
 *
 * Concat 의 룩은 WGSL 셰이더 + `.cube` LUT 로 GPU 에서 돈다. 브라우저에서는
 * 같은 의도를 두 겹으로 만든다.
 *   1) `filter`: 밝기·대비·채도·색온도·세피아 — Canvas 2D `ctx.filter`
 *   2) `layers`: 색 유리(곱하기/스크린/오버레이)와 비네팅·그레인 — 도형으로
 * 두 겹을 겹치면 미리보기와 내보내기가 언제나 같은 그림이 된다(둘 다 같은
 * 캔버스 함수를 지나므로).
 */

export interface LookLayer {
  /** 겹칠 색 */
  color: string;
  /** 합성 방식 */
  mode: GlobalCompositeOperation;
  /** 0..1 */
  opacity: number;
  /** 이 겹에만 거는 블러(px, 출력 높이 1000 기준 상대값) */
  blur?: number;
}

export interface Look {
  id: string;
  label: string;
  /** Concat 패키지 이름(있으면) */
  source?: string;
  filter: {
    brightness: number;
    contrast: number;
    saturate: number;
    sepia: number;
    hueRotate: number;
    grayscale: number;
  };
  layers: LookLayer[];
  /** 비네팅 0..1 */
  vignette: number;
  /** 필름 그레인 0..1 */
  grain: number;
}

const N = { brightness: 1, contrast: 1, saturate: 1, sepia: 0, hueRotate: 0, grayscale: 0 };

export const LOOKS: Look[] = [
  {
    id: 'none',
    label: '원본',
    filter: { ...N },
    layers: [],
    vignette: 0,
    grain: 0,
  },
  {
    id: 'golden-hour',
    label: '골든아워',
    source: 'concat.golden-hour',
    filter: { ...N, brightness: 1.06, contrast: 1.04, saturate: 1.12, sepia: 0.12, hueRotate: -6 },
    layers: [{ color: '#ffb15c', mode: 'soft-light', opacity: 0.34 }],
    vignette: 0.14,
    grain: 0.04,
  },
  {
    id: 'cinematic',
    label: '시네마틱',
    source: 'concat.color-wheels',
    filter: { ...N, brightness: 0.98, contrast: 1.16, saturate: 1.05, hueRotate: 4 },
    layers: [
      { color: '#0d3b66', mode: 'soft-light', opacity: 0.28 },
      { color: '#ffd9a0', mode: 'overlay', opacity: 0.12 },
    ],
    vignette: 0.24,
    grain: 0.03,
  },
  {
    id: 'cyberpunk',
    label: '사이버펑크',
    source: 'concat.cyberpunk',
    filter: { ...N, brightness: 1.02, contrast: 1.22, saturate: 1.4, hueRotate: 12 },
    layers: [
      { color: '#ff00a8', mode: 'soft-light', opacity: 0.34 },
      { color: '#00e5ff', mode: 'screen', opacity: 0.16 },
    ],
    vignette: 0.2,
    grain: 0.05,
  },
  {
    id: 'film',
    label: '필름',
    source: 'concat.film',
    filter: { ...N, brightness: 1.02, contrast: 1.08, saturate: 0.88, sepia: 0.14 },
    layers: [
      { color: '#f4e4c1', mode: 'soft-light', opacity: 0.3 },
      { color: '#26303c', mode: 'multiply', opacity: 0.12 },
    ],
    vignette: 0.3,
    grain: 0.16,
  },
  {
    id: 'retro',
    label: '레트로',
    source: 'concat.instant-print',
    filter: { ...N, brightness: 1.05, contrast: 0.92, saturate: 0.82, sepia: 0.3, hueRotate: -8 },
    layers: [{ color: '#ffd479', mode: 'soft-light', opacity: 0.26 }],
    vignette: 0.34,
    grain: 0.12,
  },
  {
    id: 'vlog',
    label: '브이로그',
    filter: { ...N, brightness: 1.1, contrast: 0.96, saturate: 1.18 },
    layers: [{ color: '#ffffff', mode: 'soft-light', opacity: 0.14 }],
    vignette: 0.06,
    grain: 0,
  },
  {
    id: 'clean',
    label: '맑게',
    source: 'concat.clean',
    filter: { ...N, brightness: 1.04, contrast: 1.02, saturate: 1.06 },
    layers: [],
    vignette: 0.04,
    grain: 0,
  },
  {
    id: 'cool',
    label: '쿨블루',
    source: 'concat.cool-blue',
    filter: { ...N, brightness: 0.98, contrast: 1.1, saturate: 0.96, hueRotate: -12 },
    layers: [{ color: '#7fb3ff', mode: 'soft-light', opacity: 0.3 }],
    vignette: 0.18,
    grain: 0.02,
  },
  {
    id: 'duotone',
    label: '듀오톤',
    source: 'concat.duotone',
    filter: { ...N, contrast: 1.12, saturate: 0.2 },
    layers: [
      { color: '#1b2a4a', mode: 'multiply', opacity: 0.55 },
      { color: '#ff9f6b', mode: 'screen', opacity: 0.3 },
    ],
    vignette: 0.22,
    grain: 0.06,
  },
  {
    id: 'night',
    label: '나이트',
    source: 'concat.night',
    filter: { ...N, brightness: 1.12, contrast: 1.08, saturate: 1.08, hueRotate: -6 },
    layers: [{ color: '#2b4a8b', mode: 'soft-light', opacity: 0.24 }],
    vignette: 0.3,
    grain: 0.14,
  },
  {
    id: 'bleach',
    label: '블리치',
    source: 'concat.bleach-bypass',
    filter: { ...N, brightness: 1.05, contrast: 1.3, saturate: 0.62 },
    layers: [{ color: '#e8e2d0', mode: 'soft-light', opacity: 0.24 }],
    vignette: 0.2,
    grain: 0.08,
  },
  {
    id: 'warm',
    label: '따뜻하게',
    source: 'concat.bright',
    filter: { ...N, brightness: 1.04, contrast: 1.04, saturate: 1.1, sepia: 0.18 },
    layers: [{ color: '#ffbd7a', mode: 'soft-light', opacity: 0.2 }],
    vignette: 0.1,
    grain: 0.02,
  },
  {
    id: 'mono',
    label: '흑백',
    source: 'concat.high-contrast-mono',
    filter: { ...N, contrast: 1.18, grayscale: 1 },
    layers: [],
    vignette: 0.2,
    grain: 0.05,
  },
];

export function lookById(id: string): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[0];
}

/** 수동 색 보정 — Concat `concat.adjust` 의 패널에서 웹에 맞는 항목만. */
export interface Adjust {
  exposure: number;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  vignette: number;
  grain: number;
}

export const DEFAULT_ADJUST: Adjust = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  vignette: 0,
  grain: 0,
};

export function adjustIsDefault(a: Adjust): boolean {
  return (
    a.exposure === 0 &&
    a.brightness === 0 &&
    a.contrast === 0 &&
    a.saturation === 0 &&
    a.temperature === 0 &&
    a.tint === 0 &&
    a.vignette === 0 &&
    a.grain === 0
  );
}

export interface GradeSpec {
  look: string;
  /** 룩 세기 0..100 */
  lookAmount: number;
  adjust: Adjust;
}

export const DEFAULT_GRADE: GradeSpec = { look: 'none', lookAmount: 100, adjust: DEFAULT_ADJUST };

export interface ResolvedGrade {
  /** Canvas `ctx.filter` 문자열(빈 문자열이면 필터 없음) */
  filter: string;
  layers: LookLayer[];
  vignette: number;
  grain: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** 룩 + 수동 보정 → 캔버스에 그대로 넘길 수 있는 값. */
export function resolveGrade(grade: GradeSpec | null | undefined): ResolvedGrade {
  const g = grade ?? DEFAULT_GRADE;
  const look = lookById(g.look);
  const amt = clamp(g.lookAmount, 0, 100) / 100;
  const adj = g.adjust;

  const lerp = (from: number, to: number) => from + (to - from) * amt;

  // 노출은 스톱 단위(Concat adjust 와 같다): 1스톱 = 밝기 ×2
  const exposureGain = Math.pow(2, clamp(adj.exposure, -3, 3));
  const tempShift = clamp(adj.temperature, -100, 100) / 100;
  const tintShift = clamp(adj.tint, -100, 100) / 100;

  const brightness =
    lerp(1, look.filter.brightness) * exposureGain * (1 + clamp(adj.brightness, -100, 100) / 200);
  const contrast = lerp(1, look.filter.contrast) * (1 + clamp(adj.contrast, -100, 100) / 160);
  const saturate = lerp(1, look.filter.saturate) * (1 + clamp(adj.saturation, -100, 100) / 100);
  const sepia = lerp(0, look.filter.sepia) + Math.max(0, tempShift) * 0.3;
  const hueRotate = lerp(0, look.filter.hueRotate) - tempShift * 12;
  const grayscale = lerp(0, look.filter.grayscale);

  const parts: string[] = [];
  if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.005) parts.push(`saturate(${saturate.toFixed(3)})`);
  if (sepia > 0.005) parts.push(`sepia(${sepia.toFixed(3)})`);
  if (Math.abs(hueRotate) > 0.5) parts.push(`hue-rotate(${hueRotate.toFixed(1)}deg)`);
  if (grayscale > 0.005) parts.push(`grayscale(${grayscale.toFixed(3)})`);

  const layers: LookLayer[] = look.layers.map((layer) => ({
    ...layer,
    opacity: layer.opacity * amt,
  }));

  // 색온도/틴트는 룩 위에 얇은 유리 한 장으로 더한다.
  if (tempShift < -0.01) layers.push({ color: '#4f83ff', mode: 'soft-light', opacity: -tempShift * 0.22 });
  if (tintShift > 0.01) layers.push({ color: '#ff6bb3', mode: 'soft-light', opacity: tintShift * 0.18 });
  if (tintShift < -0.01) layers.push({ color: '#4be08a', mode: 'soft-light', opacity: -tintShift * 0.18 });

  return {
    filter: parts.join(' '),
    layers: layers.filter((l) => l.opacity > 0.004),
    vignette: clamp(lerp(0, look.vignette) + clamp(adj.vignette, 0, 100) / 100, 0, 1),
    grain: clamp(lerp(0, look.grain) + clamp(adj.grain, 0, 100) / 100, 0, 1),
  };
}

/**
 * 캔버스가 `ctx.filter` 를 지원하는지. iOS Safari 17.4 이전에는 없어서
 * 그때는 색 유리 겹만 남기고 필터는 건너뛴다(콘솔 에러 없이 부드럽게 낮춘다).
 */
let filterSupport: boolean | null = null;
export function canvasFilterSupported(): boolean {
  if (filterSupport !== null) return filterSupport;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    filterSupport = Boolean(ctx && 'filter' in ctx);
  } catch {
    filterSupport = false;
  }
  return filterSupport;
}
