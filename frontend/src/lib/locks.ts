/**
 * 수정 잠금(🔒) — 사용자가 직접 고친 컷·자막·제목·모자이크를 AI 재적용에서 지킨다.
 *
 * 잠금은 "다시 만들지 마"라는 표시일 뿐, 사용자가 계속 고치는 것은 막지 않는다.
 * 직접 고치면 자동으로 잠기고(컴포넌트에서 `markLocked` 호출), 패널에서 풀 수 있다.
 */
import type { ChangeLogEntry, ProjectDoc } from '../engine/timeline';

export type LockKind = 'clip' | 'text' | 'mask';

export interface LockedItem {
  kind: LockKind;
  id: string;
  label: string;
}

export function lockedItems(project: ProjectDoc): LockedItem[] {
  const items: LockedItem[] = [];
  project.clips.forEach((clip, i) => {
    if (clip.locked) items.push({ kind: 'clip', id: clip.id, label: `${i + 1}번 컷 · ${clip.role ?? clip.name}` });
  });
  project.texts.forEach((text) => {
    if (text.locked) items.push({ kind: 'text', id: text.id, label: `${text.hook ? '제목' : '자막'} · ${text.text.slice(0, 16)}` });
  });
  project.masks.forEach((mask, i) => {
    if (mask.locked) items.push({ kind: 'mask', id: mask.id, label: `모자이크 ${i + 1} · ${mask.strength}%` });
  });
  return items;
}

export function isLocked(project: ProjectDoc, kind: LockKind, id: string): boolean {
  if (kind === 'clip') return Boolean(project.clips.find((clip) => clip.id === id)?.locked);
  if (kind === 'text') return Boolean(project.texts.find((text) => text.id === id)?.locked);
  return Boolean(project.masks.find((mask) => mask.id === id)?.locked);
}

export function setLocked(
  project: ProjectDoc,
  kind: LockKind,
  id: string,
  locked: boolean,
  opts: { log?: boolean } = {},
): ProjectDoc {
  let next = project;
  if (kind === 'clip') {
    next = { ...project, clips: project.clips.map((clip) => (clip.id === id ? { ...clip, locked } : clip)) };
  } else if (kind === 'text') {
    next = { ...project, texts: project.texts.map((text) => (text.id === id ? { ...text, locked } : text)) };
  } else {
    next = { ...project, masks: project.masks.map((mask) => (mask.id === id ? { ...mask, locked } : mask)) };
  }
  if (opts.log) {
    const log: ChangeLogEntry[] = [
      ...(project.log ?? []),
      {
        at: Date.now(),
        kind: locked ? 'lock' : 'unlock',
        detail: `${kind === 'clip' ? '컷' : kind === 'text' ? '자막' : '모자이크'} ${locked ? '잠금' : '잠금 해제'}`,
      },
    ].slice(-60);
    next = { ...next, log };
  }
  return next;
}

export function appendLog(project: ProjectDoc, kind: string, detail: string): ProjectDoc {
  return { ...project, log: [...(project.log ?? []), { at: Date.now(), kind, detail }].slice(-60) };
}
