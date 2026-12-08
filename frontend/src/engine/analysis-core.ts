/**
 * 레퍼런스 영상 로컬 분석의 **순수 계산** 부분.
 *
 * 브라우저에서 캔버스로 뽑은 축소 프레임(회색조)만 받아서
 *   · 컷 전환 지점(샷 경계)
 *   · 컷 템포(평균 샷 길이)
 *   · 움직임·밝기·선명도
 *   · 자막이 앉아 있을 법한 세로 위치
 * 를 계산한다. DOM·영상 API 가 없으므로 Node 엔진 테스트에서 그대로 검증한다.
 *
 * 여기서 나오는 값은 모두 **휴리스틱**이다. 사람이 읽은 편집 지시가 아니라
 * "같은 리듬으로 잘라 보자"는 참고값이며, 사용자가 프리셋에서 토글/수정한다.
 */

export interface GrayFrame {
  /** 영상 안 시각(초) */
  t: number;
  w: number;
  h: number;
  /** 0..1 회색조, 행 우선(row-major) */
  data: Float32Array;
}

export interface Shot {
  index: number;
  start: number;
  end: number;
}

export interface FrameMetrics {
  t: number;
  /** 평균 밝기 0..1 */
  brightness: number;
  /** 가로 경사 평균(선명도 대리값) */
  edge: number;
  /** 바로 앞 프레임과의 평균 차이 0..1 */
  motion: number;
}

export interface AnalysisCoreResult {
  duration: number;
  sampleCount: number;
  shots: Shot[];
  avgShot: number;
  /** 컷을 뺀 평균 프레임 차이(장면 안 움직임) */
  motion: number;
  brightness: number;
  /** 0..1 — 컷 차이가 보통 움직임과 얼마나 뚜렷하게 갈리는지 */
  confidence: number;
  /** 자막 추정 위치(% — 0 위, 100 아래) */
  subtitleY: number;
  subtitleConfidence: number;
  metrics: FrameMetrics[];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function meanAbsDiff(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / n;
}

function brightnessOf(frame: GrayFrame): number {
  const n = frame.data.length || 1;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += frame.data[i];
  return sum / n;
}

function edgeOf(frame: GrayFrame): number {
  const { w, h, data } = frame;
  if (w < 2 || h < 1) return 0;
  let sum = 0;
  let n = 0;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w - 1; x += 1) {
      sum += Math.abs(data[row + x + 1] - data[row + x]);
      n += 1;
    }
  }
  return n ? sum / n : 0;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[idx];
}

/**
 * 샷 경계 검출. 인접 프레임 차이가 (중앙값 + 여유) 보다 크고,
 * 최소 샷 길이를 지난 지점만 컷으로 본다.
 */
export function detectShots(
  times: number[],
  diffs: number[],
  duration: number,
  opts: { minShot?: number; floor?: number } = {},
): { shots: Shot[]; confidence: number; threshold: number } {
  const minShot = opts.minShot ?? 0.35;
  const floor = opts.floor ?? 0.06;
  if (!times.length) {
    return { shots: [{ index: 0, start: 0, end: Math.max(0.01, duration) }], confidence: 0, threshold: floor };
  }
  const med = median(diffs.filter((d) => Number.isFinite(d)));
  const high = percentile(diffs, 0.9);
  const threshold = Math.max(floor, med * 2.4 + 0.015);
  const confidence = clamp01((high - med) / Math.max(1e-6, high) * 1.15);

  const cuts: number[] = [];
  let lastCut = 0;
  for (let i = 0; i < diffs.length; i += 1) {
    const t = times[i];
    if (diffs[i] > threshold && t - lastCut >= minShot) {
      cuts.push(t);
      lastCut = t;
    }
  }
  const bounds = [0, ...cuts, Math.max(duration, times[times.length - 1] ?? duration)];
  const shots: Shot[] = [];
  for (let i = 0; i < bounds.length - 1; i += 1) {
    const start = bounds[i];
    const end = bounds[i + 1];
    if (end - start < 0.08) continue;
    shots.push({ index: shots.length, start, end });
  }
  if (!shots.length) shots.push({ index: 0, start: 0, end: Math.max(0.01, duration) });
  return { shots, confidence, threshold };
}

/**
 * 하단 영역에서 가로로 길게 걸친 고대비 띠(자막)를 찾는다.
 * 찾지 못하면 하단 중앙(82%)을 쓴다 — 값과 신뢰도를 함께 돌려준다.
 */
export function estimateSubtitleY(frames: GrayFrame[]): { yPercent: number; confidence: number } {
  if (frames.length < 2) return { yPercent: 82, confidence: 0 };
  const h = frames[0].h;
  const w = frames[0].w;
  if (h < 8 || w < 4) return { yPercent: 82, confidence: 0 };
  const from = Math.floor(h * 0.5);
  const to = Math.floor(h * 0.97);
  const rows = new Float64Array(h);
  for (const frame of frames) {
    for (let y = from; y < to; y += 1) {
      const row = y * w;
      let sum = 0;
      for (let x = 0; x < w - 1; x += 1) sum += Math.abs(frame.data[row + x + 1] - frame.data[row + x]);
      rows[y] += sum / Math.max(1, w - 1);
    }
  }
  const bandH = Math.max(2, Math.round(h * 0.06));
  let best = -1;
  let bestScore = 0;
  let total = 0;
  for (let y = from; y < to; y += 1) total += rows[y] / frames.length;
  for (let y = from; y < to - bandH; y += 1) {
    let score = 0;
    for (let k = 0; k < bandH; k += 1) score += rows[y + k] / frames.length;
    score /= bandH;
    if (score > bestScore) {
      bestScore = score;
      best = y;
    }
  }
  const rowsInRegion = Math.max(1, to - from);
  const regionMean = total / rowsInRegion;
  if (best < 0 || bestScore < regionMean * 1.9) return { yPercent: 82, confidence: 0.16 };
  const center = (best + bandH / 2) / h;
  return {
    yPercent: Math.round(clamp01(center) * 1000) / 10,
    confidence: clamp01((bestScore - regionMean) / Math.max(1e-6, bestScore)),
  };
}

/** 축소 프레임들 → 분석 결과 전체 */
export function analyzeGrayFrames(frames: GrayFrame[], duration: number): AnalysisCoreResult {
  const metrics: FrameMetrics[] = [];
  const diffs: number[] = [];
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    const motion = i === 0 ? 0 : meanAbsDiff(frames[i - 1].data, frame.data);
    if (i > 0) diffs.push(motion);
    metrics.push({
      t: frame.t,
      brightness: brightnessOf(frame),
      edge: edgeOf(frame),
      motion,
    });
  }
  const times = metrics.slice(1).map((m) => m.t);
  const { shots, confidence } = detectShots(times, diffs, duration);
  const cutTimes = new Set(shots.slice(1).map((s) => Math.round(s.start * 1000)));
  const calm = metrics.filter((m, i) => i > 0 && !cutTimes.has(Math.round(m.t * 1000))).map((m) => m.motion);
  const brightness = metrics.length ? metrics.reduce((s, m) => s + m.brightness, 0) / metrics.length : 0;
  const subtitle = estimateSubtitleY(frames);
  const avgShot = shots.length ? duration / shots.length : duration;
  return {
    duration,
    sampleCount: frames.length,
    shots,
    avgShot: Math.round(avgShot * 100) / 100,
    motion: Math.round((calm.length ? calm.reduce((a, b) => a + b, 0) / calm.length : 0) * 1000) / 1000,
    brightness: Math.round(brightness * 1000) / 1000,
    confidence: Math.round(confidence * 100) / 100,
    subtitleY: subtitle.yPercent,
    subtitleConfidence: Math.round(subtitle.confidence * 100) / 100,
    metrics,
  };
}

export type SceneRoleId = 'opening' | 'space' | 'detail' | 'menu' | 'review' | 'closing';

export const ROLE_LABELS: Record<SceneRoleId, string> = {
  opening: '오프닝',
  space: '공간 소개',
  detail: '음식 완성',
  menu: '메뉴 디테일',
  review: '한 줄 평',
  closing: '엔딩',
};

/**
 * 분석한 샷 개수 → 장면 역할 순서.
 * 맛집 클립의 표준 리듬(음식 완성 → 공간 → 메뉴 → 한 줄 평)을 기본으로 하고,
 * 샷이 적으면 짧은 구성으로 줄인다(원본을 억지로 반복하지 않는다).
 */
export function rolesForShotCount(count: number): SceneRoleId[] {
  if (count <= 1) return ['opening'];
  if (count === 2) return ['opening', 'closing'];
  if (count === 3) return ['opening', 'detail', 'closing'];
  if (count === 4) return ['opening', 'detail', 'space', 'closing'];
  return ['opening', 'detail', 'space', 'menu', 'review', 'closing'];
}

/** 역할별 목표 길이를 컷 템포로 나눈다. tempo 를 끄면 기본 2.4초 리듬을 쓴다. */
export function roleDurations(
  roles: { id: string; weight?: number }[],
  targetLength: number,
  enabled: boolean,
): number[] {
  if (!enabled) {
    return roles.map((role) => (role.id === 'closing' ? 2.9 : 2.4));
  }
  const total = targetLength > 0 ? targetLength : roles.length * 2.6;
  const weights = roles.map((role) => {
    if (role.weight && role.weight > 0) return role.weight;
    return role.id === 'opening' ? 0.85 : role.id === 'review' ? 1.15 : role.id === 'closing' ? 1.2 : 1;
  });
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => Math.round(((total * w) / weightSum) * 100) / 100);
}
