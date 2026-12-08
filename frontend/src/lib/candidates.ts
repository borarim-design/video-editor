/**
 * 대체 컷 후보 — "마음에 안 드는 컷만 다른 장면으로".
 *
 * 선택한 컷과 같은 길이의 구간을 다른 원본(또는 같은 원본의 다른 대목)에서
 * 골라 최대 3개를 보여 준다. 교체할 때 기존 자막을 유지하거나 새 장면에 맞게
 * 다시 쓸 수 있다(기획안의 잠금 규칙).
 */
import { bestSegmentForRole, roleScore, type SegmentRole } from '../engine/source-analysis';
import type { SourceAnalysis } from '../engine/source-analysis';
import { layoutSlots, type ClipDoc, type ProjectDoc, type SourceDoc, type TextDoc } from '../engine/timeline';
import { uid } from './format';

export interface ClipCandidate {
  key: string;
  sourceId: string;
  name: string;
  srcUrl: string;
  start: number;
  end: number;
  score: number;
  roleLabel: string;
}

const ROLE_BY_LABEL: Record<string, SegmentRole> = {
  오프닝: 'opening',
  '공간 소개': 'space',
  '음식 완성': 'detail',
  '메뉴 디테일': 'menu',
  '한 줄 평': 'review',
  엔딩: 'closing',
};

export function roleIdOf(clip: ClipDoc): SegmentRole {
  if (clip.role && ROLE_BY_LABEL[clip.role]) return ROLE_BY_LABEL[clip.role];
  return 'detail';
}

/** 같은 길이의 후보를 원본별로 하나씩, 점수순 최대 `max` 개. */
export function rankCandidates(
  clip: ClipDoc,
  sources: SourceDoc[],
  analyses: Map<string, SourceAnalysis>,
  max = 3,
): ClipCandidate[] {
  const role = roleIdOf(clip);
  const window = Math.max(0.6, clip.trimEnd - clip.trimStart);
  const best: ClipCandidate[] = [];
  for (const source of sources) {
    const analysis = analyses.get(source.id);
    if (!analysis) continue;
    const exclude =
      source.id === clip.sourceId ? { start: clip.trimStart - 0.12, end: clip.trimEnd + 0.12 } : undefined;
    const segment = bestSegmentForRole(analysis, role, Math.min(window, Math.max(0.5, source.duration - 0.2)), exclude);
    if (!segment) continue;
    best.push({
      key: `${source.id}:${segment.start.toFixed(2)}-${segment.end.toFixed(2)}`,
      sourceId: source.id,
      name: source.name,
      srcUrl: source.url,
      start: segment.start,
      end: segment.end,
      score: Math.round(roleScore(segment, role) * 1000) / 1000,
      roleLabel: clipRoleLabel(role),
    });
  }
  const flatten = [...best].sort((a, b) => b.score - a.score);

  const picked: ClipCandidate[] = [];
  const seen = new Set<string>();
  for (const candidate of flatten) {
    if (picked.length >= max) break;
    if (seen.has(candidate.sourceId)) continue;
    seen.add(candidate.sourceId);
    picked.push(candidate);
  }
  // 원본이 부족하면 같은 원본의 다른 구간으로 채운다.
  for (const candidate of flatten) {
    if (picked.length >= max) break;
    if (picked.some((p) => p.sourceId === candidate.sourceId && Math.abs(p.start - candidate.start) < 0.05)) continue;
    picked.push(candidate);
  }
  return picked.slice(0, max);
}

function clipRoleLabel(role: SegmentRole): string {
  const found = Object.entries(ROLE_BY_LABEL).find(([, id]) => id === role);
  return found?.[0] ?? '장면';
}

export interface ReplaceOutcome {
  project: ProjectDoc;
  error?: string;
  replacedTexts: number;
}

/**
 * 선택한 컷을 후보로 교체한다.
 * · 잠긴 컷은 건드리지 않는다.
 * · `keepSubtitles=false` 면 그 구간의 **잠기지 않은 초안 자막**만 다시 쓴다.
 */
export function replaceClip(
  project: ProjectDoc,
  clipId: string,
  candidate: ClipCandidate,
  options: { keepSubtitles: boolean; memo?: string },
): ReplaceOutcome {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return { project, error: '클립을 찾지 못했어요.', replacedTexts: 0 };
  if (clip.locked) return { project, error: '잠긴 컷이에요 — 먼저 잠금(🔒)을 풀어 주세요.', replacedTexts: 0 };
  const slot = layoutSlots(project.clips).find((s) => s.clip.id === clipId);
  const nextClip: ClipDoc = {
    ...clip,
    srcUrl: candidate.srcUrl,
    name: candidate.name,
    sourceId: candidate.sourceId,
    trimStart: candidate.start,
    trimEnd: candidate.end,
    role: candidate.roleLabel,
  };

  let texts: TextDoc[] = project.texts;
  let replacedTexts = 0;
  if (!options.keepSubtitles && slot) {
    const line = (options.memo ?? project.memo ?? '').split(/[\n.!?。！？]+/).map((s) => s.trim()).filter(Boolean)[0];
    const overlapping = (text: TextDoc) => text.start < slot.end - 0.01 && text.end > slot.start + 0.01;
    const keep = project.texts.filter((text) => text.locked || !overlapping(text) || text.hook);
    const removed = project.texts.filter((text) => !text.locked && overlapping(text) && !text.hook);
    replacedTexts = removed.length;
    if (removed.length) {
      const source = removed[0];
      const start = Math.max(slot.start + 0.2, source.start);
      const end = Math.min(slot.end - 0.1, start + Math.min(2.8, slot.end - slot.start - 0.3));
      if (end - start > 0.6) {
        const rewritten: TextDoc = {
          ...source,
          id: uid('text'),
          source: 'draft',
          text: line || candidate.roleLabel,
          start,
          end,
        };
        texts = [...keep, rewritten].sort((a, b) => a.start - b.start);
      } else {
        texts = keep;
      }
    }
  }

  const log = [
    ...(project.log ?? []),
    {
      at: Date.now(),
      kind: 'replace',
      detail: `컷 교체 — ${clip.name} → ${candidate.name} ${candidate.start.toFixed(1)}~${candidate.end.toFixed(1)}초${
        options.keepSubtitles ? ' (자막 유지)' : replacedTexts ? ` (자막 ${replacedTexts}개 재작성)` : ''
      }`,
    },
  ].slice(-60);

  return {
    project: {
      ...project,
      clips: project.clips.map((c) => (c.id === clipId ? nextClip : c)),
      texts,
      log,
    },
    replacedTexts,
  };
}
