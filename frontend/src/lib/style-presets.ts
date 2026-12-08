/**
 * 스타일 프리셋 — 레퍼런스에서 읽은 편집 규칙(또는 기본 내장값).
 *
 * 서버가 없으므로 저장 위치는 `localStorage` 다. 프리셋은 순수 데이터라
 * 프로젝트 파일(.modoovi.json)에도 함께 담긴다.
 */
import type { AspectId } from '../engine/timeline';
import { ROLE_LABELS, type SceneRoleId } from '../engine/analysis-core';

export interface PresetRole {
  id: SceneRoleId | 'scene';
  label: string;
  /** 컷 길이 가중치(1 = 기본) */
  weight: number;
}

export interface PresetScope {
  /** 오프닝(첫 컷 배치·후킹 타이틀)을 프리셋대로 */
  opening: boolean;
  /** 컷 템포(컷 길이)를 프리셋대로 */
  tempo: boolean;
  /** 자막 위치·크기를 프리셋대로 */
  subtitle: boolean;
  /** 오디오(현장음 볼륨)를 프리셋대로 */
  audio: boolean;
}

export interface StylePreset {
  id: string;
  name: string;
  kind: 'builtin' | 'reference' | 'custom';
  createdAt: number;
  /** 목표 길이(초) */
  targetLength: number;
  /** 평균 컷 길이(초) */
  cutTempo: number;
  roles: PresetRole[];
  aspect: AspectId;
  subtitle: { yPercent: number; fontSize: number; preset: 'highlight' | 'plain' | 'box' | 'outline' | 'bounce' };
  opening: { titleFromFolder: boolean; hook: boolean; firstCuts: number };
  audio: { keepOriginal: boolean; volume: number };
  scope: PresetScope;
  /** 레퍼런스 분석 지표(내장·수동 프리셋은 없음) */
  metrics?: {
    shotCount: number;
    avgShot: number;
    motion: number;
    brightness: number;
    subtitleY: number;
    confidence: number;
    fileName?: string;
  };
}

export const DEFAULT_SCOPE: PresetScope = { opening: true, tempo: true, subtitle: true, audio: true };

const role = (id: SceneRoleId, weight = 1): PresetRole => ({ id, label: ROLE_LABELS[id], weight });

export const BUILTIN_PRESETS: StylePreset[] = [
  {
    id: 'food-30',
    name: '맛집 클립 30초',
    kind: 'builtin',
    createdAt: 0,
    targetLength: 30,
    cutTempo: 2.6,
    roles: [role('opening', 0.85), role('detail'), role('space'), role('menu', 1.1), role('review', 1.15), role('closing', 1.2)],
    aspect: '9:16',
    subtitle: { yPercent: 80, fontSize: 7, preset: 'highlight' },
    opening: { titleFromFolder: true, hook: true, firstCuts: 2 },
    audio: { keepOriginal: true, volume: 1 },
    scope: { ...DEFAULT_SCOPE },
  },
  {
    id: 'travel-20',
    name: '여행 브이로그 20초',
    kind: 'builtin',
    createdAt: 0,
    targetLength: 20,
    cutTempo: 2.2,
    roles: [role('opening', 0.85), role('space', 1.1), role('detail'), role('closing', 1.15)],
    aspect: '9:16',
    subtitle: { yPercent: 84, fontSize: 6.6, preset: 'highlight' },
    opening: { titleFromFolder: true, hook: true, firstCuts: 1 },
    audio: { keepOriginal: true, volume: 1 },
    scope: { ...DEFAULT_SCOPE },
  },
  {
    id: 'wedding-40',
    name: '웨딩 하이라이트 40초',
    kind: 'builtin',
    createdAt: 0,
    targetLength: 40,
    cutTempo: 3.4,
    roles: [role('opening', 0.9), role('space', 1.1), role('detail'), role('review', 1.2), role('closing', 1.25)],
    aspect: '9:16',
    subtitle: { yPercent: 82, fontSize: 6.8, preset: 'plain' },
    opening: { titleFromFolder: true, hook: true, firstCuts: 1 },
    audio: { keepOriginal: true, volume: 1 },
    scope: { ...DEFAULT_SCOPE },
  },
];

const STORAGE_KEY = 'modoovi.presets.v1';

function safeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCustomPresets(): StylePreset[] {
  const storage = safeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StylePreset => Boolean(item) && typeof item === 'object' && typeof (item as StylePreset).id === 'string')
      .map((item) => ({ ...item, scope: { ...DEFAULT_SCOPE, ...item.scope } }));
  } catch {
    return [];
  }
}

function writeCustomPresets(list: StylePreset[]): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    /* 저장 공간이 없으면 조용히 넘어간다 */
  }
}

export function saveCustomPreset(preset: StylePreset): StylePreset[] {
  const list = loadCustomPresets().filter((p) => p.id !== preset.id);
  list.unshift(preset);
  writeCustomPresets(list);
  return list;
}

export function deleteCustomPreset(id: string): StylePreset[] {
  const list = loadCustomPresets().filter((p) => p.id !== id);
  writeCustomPresets(list);
  return list;
}

export function allPresets(): StylePreset[] {
  return [...BUILTIN_PRESETS, ...loadCustomPresets()];
}

export function findPreset(id: string | null | undefined): StylePreset | null {
  if (!id) return null;
  return allPresets().find((p) => p.id === id) ?? null;
}

/**
 * 레퍼런스 분석 결과 → 프리셋.
 * 역할 순서·컷 템포·목표 길이·자막 위치를 옮기고, 오프닝/오디오 규칙은
 * 맛집 클립 기본값을 이어받는다(영상만으로는 음원·문구를 알 수 없다).
 */
export function presetFromReference(
  report: {
    fileName: string;
    duration: number;
    avgShot: number;
    shots: { start: number; end: number }[];
    motion: number;
    brightness: number;
    subtitleY: number;
    confidence: number;
  },
  roles: PresetRole[],
  name?: string,
): StylePreset {
  const idBase = report.fileName.replace(/\.[^.]+$/, '').slice(0, 18) || 'reference';
  return {
    id: `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: name?.trim() || `${idBase} 스타일`,
    kind: 'reference',
    createdAt: Date.now(),
    targetLength: Math.round(Math.min(60, Math.max(8, report.duration))),
    cutTempo: Math.round(Math.min(4, Math.max(0.7, report.avgShot)) * 100) / 100,
    roles,
    aspect: '9:16',
    subtitle: { yPercent: report.subtitleY, fontSize: 7, preset: 'highlight' },
    opening: { titleFromFolder: true, hook: true, firstCuts: Math.min(2, Math.max(1, report.shots.length - 2)) },
    audio: { keepOriginal: true, volume: 1 },
    scope: { ...DEFAULT_SCOPE },
    metrics: {
      shotCount: report.shots.length,
      avgShot: report.avgShot,
      motion: report.motion,
      brightness: report.brightness,
      subtitleY: report.subtitleY,
      confidence: report.confidence,
      fileName: report.fileName,
    },
  };
}
