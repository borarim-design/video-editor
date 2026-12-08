/**
 * 1차 타임라인 초안 생성 — 촬영 폴더 + 한 줄 메모 + 스타일 프리셋 → 컷·제목·자막.
 *
 * 로컬 분석(구간 점수)으로 각 원본에서 쓸 구간을 고르고, 프리셋의 역할 순서와
 * 컷 템포에 맞춰 배치한다. 원본이 모자라면 **구성을 줄인다**(같은 원본을 억지로
 * 반복하지 않는다 — 기획안의 규칙).
 *
 * 잠금(🔒)이 걸린 기존 컷·자막은 재적용에서 그대로 보존한다.
 */
import { DEFAULT_ANIM, IDENTITY_TRANSFORM } from '../engine/ease';
import { roleDurations } from '../engine/analysis-core';
import { roleScore, segmentCandidates, type SourceAnalysis, type SourceSegment } from '../engine/source-analysis';
import {
  type ClipDoc,
  type ChangeLogEntry,
  type ProjectDoc,
  type SourceDoc,
  type TextDoc,
} from '../engine/timeline';
import { uid } from './format';
import type { PresetRole, StylePreset } from './style-presets';

export interface DraftPlan {
  clips: ClipDoc[];
  texts: TextDoc[];
  summary: {
    roleCount: number;
    totalLength: number;
    targetLength: number;
    tempo: number;
    clipCount: number;
    subtitleCount: number;
    title: string;
  };
  warnings: string[];
}

export interface DraftInput {
  sources: SourceDoc[];
  analyses: Map<string, SourceAnalysis>;
  preset: StylePreset;
  memo?: string;
  /** 폴더 이름(가게 이름처럼 제목으로 쓸 수 있는 값) */
  titleName?: string;
  projectName?: string;
}

/** 메모 한 줄(또는 여러 문장)을 자막 줄로 나눈다. */
export function memoLines(memo: string | undefined | null): string[] {
  if (!memo) return [];
  return memo
    .split(/[\n]+|(?<=[.!?。！？])\s+/)
    .map((line) => line.replace(/^[-•*\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 8);
}

/** 짧은 자막으로 다듬기 — 너무 길면 첫 절만 쓴다(줄바꿈은 렌더러가 처리). */
export function shortenLine(text: string, max = 44): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= max) return cleaned;
  const cut = cleaned.slice(0, max);
  const at = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf(','));
  return (at > max * 0.55 ? cut.slice(0, at) : cut).trim();
}

function cleanTitle(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(20\d{2})[.\-]?\d{0,2}[.\-]?\d{0,2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 22);
}

function draftText(params: {
  text: string;
  start: number;
  end: number;
  y: number;
  fontSize: number;
  preset: TextDoc['preset'];
  hook: boolean;
}): TextDoc {
  return {
    id: uid(params.hook ? 'hook' : 'text'),
    source: 'draft',
    locked: false,
    text: params.text,
    start: Math.max(0, params.start),
    end: Math.max(params.start + 0.4, params.end),
    x: 0.5,
    y: Math.min(0.94, Math.max(0.06, params.y)),
    fontSize: params.fontSize,
    font: 'pretendard',
    weight: params.hook ? 'extrabold' : 'bold',
    color: '#FFFFFF',
    accent: params.hook ? '#FFD84D' : '#FFE14D',
    strokeColor: '#000000',
    strokeWidth: params.hook ? 0.14 : 0.1,
    boxOpacity: 0,
    boxColor: '#000000',
    preset: params.preset,
    anim: params.hook
      ? { ...DEFAULT_ANIM, preset: 'pop', inDur: 0.2, outDur: 0.12 }
      : { ...DEFAULT_ANIM, preset: 'fade', inDur: 0.18, outDur: 0.18 },
    hook: params.hook,
  };
}

/**
 * 초안 계획 만들기. 분석이 없는 원본은 `segments` 가 비므로 앞부분을 쓴다.
 */
export function buildDraftPlan(input: DraftInput): DraftPlan {
  const { preset, sources, analyses, titleName, projectName } = input;
  const warnings: string[] = [];
  if (!sources.length) throw new Error('먼저 촬영 폴더나 영상 파일을 불러와 주세요.');

  const roles: PresetRole[] = preset.roles.slice(0, Math.min(preset.roles.length, sources.length));
  if (!roles.length) throw new Error('프리셋에 장면 역할이 없어요.');
  if (roles.length < preset.roles.length) {
    warnings.push(`원본이 ${sources.length}개라 ${roles.length}장면으로 짧게 구성했어요.`);
  }

  const lengths = roleDurations(roles, preset.targetLength, preset.scope.tempo).map((len) =>
    Math.min(6, Math.max(0.9, len)),
  );

  const used = new Set<string>();
  const chosen: { source: SourceDoc; segment: SourceSegment; role: PresetRole; length: number }[] = [];
  roles.forEach((role, index) => {
    const window = lengths[index] * 1;
    let best: { source: SourceDoc; segment: SourceSegment; score: number } | null = null;
    const pool = sources.filter((s) => !used.has(s.id));
    const candidates = pool.length ? pool : sources;
    for (const source of candidates) {
      const analysis = analyses.get(source.id);
      const segment = pickSegmentForRole(analysis, source, role, window);
      if (!segment) continue;
      const score = roleScore(segment, role.id as Parameters<typeof roleScore>[1]) + (pool.length ? 0.05 : 0);
      if (!best || score > best.score) best = { source, segment, score };
    }
    if (!best && candidates.length) {
      // 분석이 실패한 원본이라도 앞부분을 쓴다 — 초안은 언제나 뭔가를 만든다.
      const source = candidates[0];
      const segment = fallbackSegment(source, window);
      best = { source, segment, score: 0.1 };
      warnings.push(`${source.name} 은 구간 분석 없이 앞부분을 사용했어요.`);
    }
    if (!best) return;
    used.add(best.source.id);
    chosen.push({ source: best.source, segment: best.segment, role, length: window });
  });

  if (!chosen.length) throw new Error('초안을 만들 구간을 찾지 못했어요.');

  const clips: ClipDoc[] = chosen.map(({ source, segment, role }) => ({
    id: uid('clip'),
    srcUrl: source.url,
    name: source.name,
    sourceId: source.id,
    role: role.label,
    locked: false,
    mediaDuration: source.duration,
    mediaWidth: source.width,
    mediaHeight: source.height,
    hasAudio: source.hasAudio,
    trimStart: Math.max(0, Math.min(segment.start, Math.max(0, source.duration - 0.4))),
    trimEnd: Math.min(source.duration, Math.max(segment.start + 0.4, segment.end)),
    speed: 1,
    volume: preset.scope.audio ? preset.audio.volume : 1,
    muted: false,
    transition: { type: 'cut', duration: 0.3 },
    transform: { ...IDENTITY_TRANSFORM },
    animation: null,
    look: null,
    anim: { ...DEFAULT_ANIM },
  }));

  const boundaries: number[] = [];
  let cursor = 0;
  for (const clip of clips) {
    boundaries.push(cursor);
    cursor += Math.max(0.1, clip.trimEnd - clip.trimStart) / Math.max(0.1, clip.speed);
  }
  const total = cursor;

  const texts: TextDoc[] = [];
  const title = cleanTitle(titleName) || cleanTitle(projectName) || '오늘의 클립';
  if (preset.scope.opening && preset.opening.hook && total > 1.2) {
    texts.push(
      draftText({
        text: title,
        start: 0,
        end: Math.min(total, Math.max(1.6, boundaries[1] ?? total)),
        y: 0.22,
        fontSize: 9,
        preset: 'plain',
        hook: true,
      }),
    );
  }

  if (preset.scope.subtitle) {
    const lines = memoLines(input.memo).map((line) => shortenLine(line));
    if (lines.length) {
      // 첫 문장은 오프닝 위에 바로(기획안: 0~3초 한 줄 평), 나머지는 컷마다 하나.
      const first = lines[0];
      texts.push(
        draftText({
          text: first,
          start: 0.15,
          end: Math.min(total, Math.max(2.2, Math.min(4, boundaries[1] ?? total))),
          y: preset.subtitle.yPercent / 100,
          fontSize: preset.subtitle.fontSize,
          preset: preset.subtitle.preset,
          hook: false,
        }),
      );
      let remaining = lines.slice(1);
      for (let i = 1; i < clips.length && remaining.length; i += 1) {
        const start = boundaries[i] + 0.25;
        const end = Math.min(total - 0.05, start + Math.min(2.8, boundaries[i + 1] - boundaries[i] - 0.35 || 2.4));
        if (end - start < 0.8) continue;
        texts.push(
          draftText({
            text: remaining[0],
            start,
            end,
            y: preset.subtitle.yPercent / 100,
            fontSize: preset.subtitle.fontSize,
            preset: preset.subtitle.preset,
            hook: false,
          }),
        );
        remaining = remaining.slice(1);
      }
      if (remaining.length) {
        warnings.push(`컷이 모자라 메모 ${remaining.length}줄은 넣지 못했어요.`);
      }
    }
  }

  return {
    clips,
    texts,
    summary: {
      roleCount: roles.length,
      totalLength: Math.round(total * 10) / 10,
      targetLength: preset.targetLength,
      tempo: preset.cutTempo,
      clipCount: clips.length,
      subtitleCount: texts.filter((t) => !t.hook).length,
      title,
    },
    warnings,
  };
}


function pickSegmentForRole(
  analysis: SourceAnalysis | undefined,
  source: SourceDoc,
  role: PresetRole,
  window: number,
): SourceSegment | null {
  if (!analysis || !analysis.metrics.length) return null;
  const safeWindow = Math.min(window, Math.max(0.4, source.duration - 0.2));
  const list = segmentCandidatesSafe(analysis, safeWindow);
  if (!list.length) return null;
  return [...list].sort(
    (a, b) => roleScore(b, role.id as Parameters<typeof roleScore>[1]) - roleScore(a, role.id as Parameters<typeof roleScore>[1]),
  )[0];
}

function segmentCandidatesSafe(analysis: SourceAnalysis, window: number): SourceSegment[] {
  // 역할별 창 길이로 후보를 다시 만든다(기본 창과 길이가 다를 수 있다).
  return segmentCandidates(analysis.metrics, analysis.duration, window, 10);
}

function fallbackSegment(source: SourceDoc, window: number): SourceSegment {
  const len = Math.min(window, Math.max(0.5, source.duration - 0.1));
  return { start: 0, end: len, score: 0.4, brightness: 0.5, sharpness: 0.1, motion: 0.02, stability: 0.6 };
}

/**
 * 초안을 기존 프로젝트에 적용한다.
 * 잠긴 컷·자막은 그대로 두고, 나머지만 초안으로 바꾼다.
 */
export function applyDraftToProject(
  existing: ProjectDoc,
  plan: DraftPlan,
  opts: { presetId?: string | null; memo?: string; name?: string } = {},
): ProjectDoc {
  const lockedClips = existing.clips.filter((clip) => clip.locked);
  const clips = [...plan.clips];
  lockedClips.forEach((clip) => {
    const at = Math.min(existing.clips.indexOf(clip), clips.length);
    clips.splice(at, 0, clip);
  });

  const total = clips.reduce((sum, clip) => sum + Math.max(0.1, (clip.trimEnd - clip.trimStart) / Math.max(0.1, clip.speed)), 0);
  const lockedTexts = existing.texts
    .filter((text) => text.locked)
    .map((text) => ({ ...text, start: Math.min(text.start, Math.max(0, total - 0.4)), end: Math.min(text.end, Math.max(text.start + 0.4, total)) }));
  const texts = [...plan.texts, ...lockedTexts].sort((a, b) => a.start - b.start);

  const log: ChangeLogEntry[] = [
    ...(existing.log ?? []),
    {
      at: Date.now(),
      kind: 'draft',
      detail: `AI 초안 적용 — 컷 ${plan.clips.length}개 · 자막 ${plan.texts.length}개 (잠금 보존 ${lockedClips.length + lockedTexts.length}개)`,
    },
  ].slice(-60);

  return {
    ...existing,
    name: opts.name?.trim() || existing.name,
    memo: opts.memo ?? existing.memo ?? '',
    presetId: opts.presetId !== undefined ? opts.presetId : existing.presetId ?? null,
    clips,
    texts,
    sources: existing.sources ?? [],
    log,
  };
}
