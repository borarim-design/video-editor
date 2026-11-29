/**
 * 타임라인 블록 트림 — 영상 클립 · 자막 · 모자이크 · 스티커 · 오디오.
 *
 * 손가락으로 블록 양끝 손잡이를 끌 때와 하단 툴바의 `-0.2 / +0.2` 미세 조절이
 * **같은 계산**을 쓰도록 여기 한 곳에 모았다. 모든 시각은 타임라인 초 단위다.
 *
 * - 영상 클립: 리플 트림. 시작을 당기면 클립이 짧아지고 뒤 클립이 따라 붙는다.
 *   (소스 안의 trimStart/trimEnd 를 속도만큼 환산해 움직인다)
 * - 자막·모자이크·스티커·오디오: 화면 위 절대 위치 블록이라 그 끝만 움직인다.
 * - 오디오: 시작을 옮겨도 들리는 부분이 밀리지 않도록 offset 을 같이 보정한다.
 */
import { layoutSlots, totalDuration, type ProjectDoc } from './timeline';

export type BlockKind = 'clip' | 'text' | 'mask' | 'sticker' | 'audio';

export type TrimEdge = 'start' | 'end';

export interface BlockRange {
  /** 타임라인 위 시작(초) */
  start: number;
  /** 타임라인 위 끝(초) */
  end: number;
  /** 이 블록이 가질 수 있는 최소 길이(초) */
  minDuration: number;
}

/** 자막·모자이크·스티커·오디오 블록의 최소 길이 */
export const MIN_BLOCK_DURATION = 0.3;
/** 영상 클립의 최소 소스 길이 */
const MIN_CLIP_SOURCE = 0.12;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 블록의 현재 타임라인 구간. 없는 id 면 null. */
export function blockRange(project: ProjectDoc, kind: BlockKind, id: string): BlockRange | null {
  if (kind === 'clip') {
    const slot = layoutSlots(project.clips).find((s) => s.clip.id === id);
    if (!slot) return null;
    return { start: slot.start, end: slot.end, minDuration: Math.max(0.12, MIN_CLIP_SOURCE / Math.max(0.1, slot.clip.speed)) };
  }
  const fallbackEnd = Math.max(totalDuration(project.clips), 0.5);
  if (kind === 'text') {
    const text = project.texts.find((t) => t.id === id);
    return text ? { start: text.start, end: text.end, minDuration: MIN_BLOCK_DURATION } : null;
  }
  if (kind === 'mask') {
    const mask = project.masks.find((m) => m.id === id);
    return mask ? { start: mask.start, end: mask.end, minDuration: MIN_BLOCK_DURATION } : null;
  }
  if (kind === 'sticker') {
    const sticker = project.stickers.find((s) => s.id === id);
    if (!sticker) return null;
    return { start: sticker.start ?? 0, end: sticker.end ?? fallbackEnd, minDuration: MIN_BLOCK_DURATION };
  }
  const layer = project.audio.find((a) => a.id === id);
  return layer ? { start: layer.start, end: layer.start + layer.length, minDuration: MIN_BLOCK_DURATION } : null;
}

/**
 * 한 번의 드래그에서 계산된 **총 이동량(delta)** 을 기준 프로젝트에 적용한다.
 *
 * 드래그 중에는 매번 "드래그 시작 시점의 프로젝트 + 총 delta" 로 다시 계산해야
 * 손가락을 되돌릴 때 값이 어긋나지 않는다(누적 방식은 한계에 닿으면 밀린다).
 */
export function trimBlock(
  project: ProjectDoc,
  kind: BlockKind,
  id: string,
  edge: TrimEdge,
  deltaSeconds: number,
): ProjectDoc {
  if (!Number.isFinite(deltaSeconds) || Math.abs(deltaSeconds) < 1e-5) return project;
  const total = totalDuration(project.clips);

  if (kind === 'clip') {
    const clip = project.clips.find((c) => c.id === id);
    if (!clip) return project;
    const speed = Math.max(0.1, clip.speed);
    const sourceDelta = deltaSeconds * speed;
    let next = clip;
    if (edge === 'end') {
      const trimEnd = clamp(clip.trimEnd + sourceDelta, clip.trimStart + MIN_CLIP_SOURCE, clip.mediaDuration);
      if (Math.abs(trimEnd - clip.trimEnd) < 1e-6) return project;
      next = { ...clip, trimEnd };
    } else {
      const trimStart = clamp(clip.trimStart + sourceDelta, 0, clip.trimEnd - MIN_CLIP_SOURCE);
      if (Math.abs(trimStart - clip.trimStart) < 1e-6) return project;
      next = { ...clip, trimStart };
    }
    return { ...project, clips: project.clips.map((c) => (c.id === id ? next : c)) };
  }

  if (kind === 'text') {
    const text = project.texts.find((t) => t.id === id);
    if (!text) return project;
    const maxEnd = Math.max(total, text.end);
    const next =
      edge === 'end'
        ? { ...text, end: clamp(text.end + deltaSeconds, text.start + MIN_BLOCK_DURATION, maxEnd) }
        : { ...text, start: clamp(text.start + deltaSeconds, 0, text.end - MIN_BLOCK_DURATION) };
    if (Math.abs(next.start - text.start) < 1e-6 && Math.abs(next.end - text.end) < 1e-6) return project;
    return { ...project, texts: project.texts.map((t) => (t.id === id ? next : t)) };
  }

  if (kind === 'mask') {
    const mask = project.masks.find((m) => m.id === id);
    if (!mask) return project;
    const maxEnd = Math.max(total, mask.end);
    const next =
      edge === 'end'
        ? { ...mask, end: clamp(mask.end + deltaSeconds, mask.start + MIN_BLOCK_DURATION, maxEnd) }
        : { ...mask, start: clamp(mask.start + deltaSeconds, 0, mask.end - MIN_BLOCK_DURATION) };
    if (Math.abs(next.start - mask.start) < 1e-6 && Math.abs(next.end - mask.end) < 1e-6) return project;
    return { ...project, masks: project.masks.map((m) => (m.id === id ? next : m)) };
  }

  if (kind === 'sticker') {
    const sticker = project.stickers.find((s) => s.id === id);
    if (!sticker) return project;
    const start = sticker.start ?? 0;
    const end = sticker.end ?? Math.max(total, start + MIN_BLOCK_DURATION);
    const next =
      edge === 'end'
        ? { ...sticker, start, end: clamp(end + deltaSeconds, start + MIN_BLOCK_DURATION, Math.max(total, end)) }
        : { ...sticker, end, start: clamp(start + deltaSeconds, 0, end - MIN_BLOCK_DURATION) };
    if (Math.abs((next.start ?? 0) - start) < 1e-6 && Math.abs((next.end ?? 0) - end) < 1e-6) return project;
    return { ...project, stickers: project.stickers.map((s) => (s.id === id ? next : s)) };
  }

  const layer = project.audio.find((a) => a.id === id);
  if (!layer) return project;
  const fileRest = Math.max(MIN_BLOCK_DURATION, layer.duration - layer.offset);
  let next = layer;
  if (edge === 'end') {
    const length = clamp(layer.length + deltaSeconds, MIN_BLOCK_DURATION, fileRest);
    if (Math.abs(length - layer.length) < 1e-6) return project;
    next = { ...layer, length };
  } else {
    // 시작을 옮겨도 같은 지점부터 들리게 offset 을 같이 민다.
    const start = clamp(layer.start + deltaSeconds, Math.max(0, layer.start - layer.offset), layer.start + layer.length - MIN_BLOCK_DURATION);
    const moved = start - layer.start;
    if (Math.abs(moved) < 1e-6) return project;
    next = { ...layer, start: Math.max(0, start), offset: Math.max(0, layer.offset + moved), length: layer.length - moved };
  }
  return { ...project, audio: project.audio.map((a) => (a.id === id ? next : a)) };
}

export type TrimTarget = { kind: BlockKind; id: string };
