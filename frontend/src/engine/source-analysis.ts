/**
 * 촬영 원본 한 개의 구간 점수 — "어느 대목을 컷으로 쓰면 좋은가".
 *
 * 영상 내용을 알아보는 AI 가 아니라, 프레임 표본의 **밝기·선명도·움직임·
 * 안정도**로 후보를 줄 세우는 로컬 휴리스틱이다. 사용자는 후보 3개를 보고
 * 직접 고르거나 갈아 끼우므로, 여기 점수는 '고르는 순서'일 뿐이다.
 */
import type { FrameMetrics } from './analysis-core';

export interface SourceSegment {
  start: number;
  end: number;
  /** 기본 점수 0..1 */
  score: number;
  brightness: number;
  sharpness: number;
  motion: number;
  stability: number;
}

export interface SourceAnalysis {
  sourceId: string;
  duration: number;
  metrics: FrameMetrics[];
  segments: SourceSegment[];
}

export type SegmentRole = 'opening' | 'space' | 'detail' | 'menu' | 'review' | 'closing' | 'scene';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function stats(values: number[]): { mean: number; stdev: number; max: number } {
  if (!values.length) return { mean: 0, stdev: 0, max: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / values.length;
  return { mean, stdev: Math.sqrt(variance), max: Math.max(...values) };
}

/** 밝기는 중간(0.5~0.65)이 가장 보기 좋고, 너무 어둡거나 하얗면 감점한다. */
export function exposureScore(brightness: number): number {
  return clamp01(1 - Math.abs(brightness - 0.56) / 0.5);
}

/** 선명도 대리값(가로 경사) 정규화 */
export function sharpnessScore(edge: number): number {
  return clamp01(edge / 0.22);
}

/** 움직임은 적당할 때 점수가 높다(너무 정적이면 심심하고, 너무 흔들리면 나쁘다). */
export function motionScore(motion: number): number {
  if (motion <= 0.004) return 0.45;
  const peak = 0.06;
  if (motion <= peak) return 0.55 + (motion / peak) * 0.45;
  return clamp01(1 - (motion - peak) / 0.12);
}

/**
 * 같은 길이의 후보 구간을 점수순으로 돌려준다.
 * 구간 안에 큰 움직임 급변(컷·손 흔들림)이 있으면 감점한다 — 컷 하나가
 * 중간에 끼면 잘라 쓸 수 없기 때문이다.
 */
export function segmentCandidates(
  metrics: FrameMetrics[],
  duration: number,
  windowLen: number,
  max = 8,
): SourceSegment[] {
  const win = Math.max(0.2, Math.min(windowLen, duration));
  if (!metrics.length) {
    return [{ start: 0, end: Math.min(duration, win), score: 0.5, brightness: 0, sharpness: 0, motion: 0, stability: 0.5 }];
  }
  // 원본이 짧으면 창이 원본을 거의 덮는다 — 이때는 0초부터 원본 전체를 한 후보로 쓴다.
  const full = win >= duration - 0.2;
  const starts = new Set<number>();
  if (full) {
    starts.add(0);
  } else {
    starts.add(0);
    starts.add(Math.round((duration - win) * 100) / 100);
    for (const metric of metrics) {
      if (metric.t + win <= duration + 1e-3) starts.add(Math.round(metric.t * 100) / 100);
    }
  }

  const candidates: SourceSegment[] = [];
  for (const start of [...starts].sort((a, b) => a - b)) {
    if (start < 0 || start >= duration - 0.05) continue;
    const end = full ? Math.min(duration, win) : Math.min(duration, start + win);
    if (end - start < 0.3) continue;
    const inside = metrics.filter((x) => x.t >= start - 1e-6 && x.t <= end + 1e-6);
    if (!inside.length) continue;
    const brightness = stats(inside.map((x) => x.brightness)).mean;
    const sharpness = stats(inside.map((x) => x.edge)).mean;
    const motions = inside.map((x) => x.motion);
    const motion = stats(motions).mean;
    const stability = clamp01(1 - stats(motions).stdev / 0.16);
    const spike = Math.max(0, stats(motions).max - 0.09);
    const score =
      0.3 * sharpnessScore(sharpness) +
      0.22 * exposureScore(brightness) +
      0.2 * motionScore(motion) +
      0.28 * stability -
      spike * 2.6;
    candidates.push({
      start: Math.round(start * 100) / 100,
      end: Math.round(end * 100) / 100,
      score: Math.max(0, Math.min(1, score)),
      brightness: Math.round(brightness * 1000) / 1000,
      sharpness: Math.round(sharpness * 1000) / 1000,
      motion: Math.round(motion * 1000) / 1000,
      stability: Math.round(stability * 1000) / 1000,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked: SourceSegment[] = [];
  for (const candidate of candidates) {
    if (picked.some((p) => candidate.start < p.end - 0.05 && p.start < candidate.end - 0.05)) continue;
    picked.push(candidate);
    if (picked.length >= max) break;
  }
  return picked;
}

export function analyzeSourceMetrics(sourceId: string, duration: number, metrics: FrameMetrics[]): SourceAnalysis {
  const tempo = 2.6;
  return { sourceId, duration, metrics, segments: segmentCandidates(metrics, duration, Math.min(tempo, duration), 8) };
}

/** 장면 역할별로 후보 점수를 다시 매긴다(같은 구간도 역할에 따라 순위가 달라진다). */
export function roleScore(segment: SourceSegment, role: SegmentRole): number {
  const sharp = sharpnessScore(segment.sharpness);
  const bright = exposureScore(segment.brightness);
  const move = motionScore(segment.motion);
  switch (role) {
    case 'opening':
      return 0.4 * bright + 0.3 * move + 0.2 * sharp + 0.1 * segment.stability;
    case 'space':
      return 0.35 * segment.stability + 0.3 * bright + 0.2 * sharp + 0.15 * (1 - Math.abs(move - 0.55));
    case 'detail':
      return 0.45 * sharp + 0.3 * bright + 0.15 * move + 0.1 * segment.stability;
    case 'menu':
      return 0.5 * sharp + 0.25 * segment.stability + 0.25 * bright;
    case 'review':
      return 0.35 * sharp + 0.35 * bright + 0.3 * move;
    case 'closing':
      return 0.35 * bright + 0.3 * segment.stability + 0.2 * sharp + 0.15 * move;
    default:
      return segment.score;
  }
}

/** 창 길이를 바꿔 가며 후보를 다시 만들고, 역할 점수 상위 하나를 고른다. */
export function bestSegmentForRole(
  analysis: SourceAnalysis,
  role: SegmentRole,
  windowLen: number,
  exclude?: { start: number; end: number },
): SourceSegment | null {
  const list = segmentCandidates(analysis.metrics, analysis.duration, windowLen, 10);
  const filtered = exclude
    ? list.filter((s) => !(s.start < exclude.end - 0.05 && exclude.start < s.end - 0.05))
    : list;
  if (!filtered.length) return null;
  return [...filtered].sort((a, b) => roleScore(b, role) - roleScore(a, role))[0];
}
