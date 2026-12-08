/**
 * 레퍼런스 영상 · 촬영 원본의 **브라우저 안 분석**.
 *
 * 파일은 서버로 보내지 않는다. <video> 로 읽어 축소 프레임만 캔버스에 그리고,
 * 모든 판단은 `analysis-core`(순수 함수)와 `source-analysis`(구간 점수)에서 한다.
 */
import { sampleVideo } from './sampling';
import {
  ROLE_LABELS,
  analyzeGrayFrames,
  rolesForShotCount,
  type AnalysisCoreResult,
  type SceneRoleId,
} from './analysis-core';
import type { FrameMetrics } from './analysis-core';

export interface ReferenceRole {
  id: SceneRoleId;
  label: string;
  weight: number;
}

export interface ReferenceReport extends AnalysisCoreResult {
  fileName: string;
  width: number;
  height: number;
  roles: ReferenceRole[];
}

const ROLE_WEIGHTS: Record<SceneRoleId, number> = {
  opening: 0.85,
  detail: 1,
  space: 1,
  menu: 1.1,
  review: 1.15,
  closing: 1.2,
};

export function rolesForReference(shotCount: number): ReferenceRole[] {
  return rolesForShotCount(Math.min(6, Math.max(1, shotCount))).map((id) => ({
    id,
    label: ROLE_LABELS[id],
    weight: ROLE_WEIGHTS[id],
  }));
}

/** 완성 영상 한 편 → 스타일 프리셋 재료 */
export async function analyzeReferenceFile(
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<ReferenceReport> {
  const url = URL.createObjectURL(file);
  try {
    const samples = await sampleVideo(url, {
      maxSamples: 160,
      minInterval: 0.22,
      maxInterval: 0.5,
      width: 64,
      height: 36,
      onProgress: (ratio) => onProgress?.(ratio),
    });
    if (!samples.frames.length) throw new Error('프레임을 읽지 못했어요. 다른 영상으로 시도해 주세요.');
    const core = analyzeGrayFrames(samples.frames, samples.duration);
    return {
      ...core,
      fileName: file.name,
      width: samples.width,
      height: samples.height,
      roles: rolesForReference(core.shots.length),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface SourceSampleReport {
  duration: number;
  width: number;
  height: number;
  metrics: FrameMetrics[];
}

/** 촬영 원본 하나 → 구간 점수 재료 */
export async function analyzeSourceFile(src: string, onProgress?: (ratio: number) => void): Promise<SourceSampleReport> {
  const samples = await sampleVideo(src, {
    maxSamples: 96,
    minInterval: 0.45,
    maxInterval: 0.6,
    width: 56,
    height: 32,
    onProgress: (ratio) => onProgress?.(ratio),
  });
  // 밝기·선명도·움직임만 필요하므로 컷 검출은 생략한 요약을 쓴다.
  const core = analyzeGrayFrames(samples.frames, samples.duration);
  return {
    duration: samples.duration,
    width: samples.width,
    height: samples.height,
    metrics: core.metrics,
  };
}
