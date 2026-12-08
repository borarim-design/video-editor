/**
 * 프로젝트 저장 · 재열기 — 서버 없이 브라우저 안에서만.
 *
 *   · 작업 화면(IndexedDB): 원본은 **이름·길이 같은 참조**만 저장하고
 *     영상 파일 자체는 저장하지 않는다(수 GB 가 될 수 있으므로).
 *   · 파일(.modoovi.json): 같은 스냅샷을 사용자가 들고 다닐 수 있게 내보낸다.
 *
 * 원본 파일은 기기 밖으로 나가지 않고, 다시 열 때 파일을 고르면 참조를
 * 이름으로 맞춰 되살린다(`relinkSnapshot`).
 */
import { probeVideoFile } from '../engine/media';
import {
  type AudioDoc,
  type ClipDoc,
  type ProjectDoc,
  type SourceDoc,
  type StickerDoc,
} from '../engine/timeline';
import type { StylePreset } from './style-presets';

export interface SourceRef {
  id: string;
  name: string;
  path?: string;
  duration: number;
  width: number;
  height: number;
  sizeBytes?: number;
  lastModified?: number;
}

export interface ProjectSnapshot {
  format: 'modoovi-cut';
  version: 1;
  id: string;
  name: string;
  savedAt: number;
  memo: string;
  presetId: string | null;
  preset: StylePreset | null;
  sourceRefs: SourceRef[];
  /** blob: URL 을 빈 문자열로 지운 프로젝트 문서 */
  doc: ProjectDoc;
  /** 이 스냅샷을 만든 앱 버전(추적용) */
  appVersion: string;
}

export interface SavedProjectMeta {
  id: string;
  name: string;
  savedAt: number;
  clipCount: number;
  duration: number;
  missingNote?: string;
}

const DB_NAME = 'modoovi-cut';
const DB_VERSION = 1;
const STORE = 'projects';
export const APP_VERSION = '0.3.0';

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 를 열지 못했어요.'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  if (!hasIndexedDb()) throw new Error('이 브라우저에서는 프로젝트 저장을 쓸 수 없어요.');
  const db = await openDb();
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let request: IDBRequest<T> | null = null;
      try {
        const out = fn(store);
        if (out) request = out;
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(request ? (request.result as T) : null);
      tx.onerror = () => reject(tx.error ?? new Error('저장소 작업에 실패했어요.'));
      tx.onabort = () => reject(tx.error ?? new Error('저장소 작업이 취소됐어요.'));
    });
  } finally {
    db.close();
  }
}

export function stripProject(project: ProjectDoc): ProjectDoc {
  return {
    ...project,
    sources: (project.sources ?? []).map((source) => ({ ...source, url: '' })),
    clips: project.clips.map((clip) => ({ ...clip, srcUrl: '' })),
    stickers: project.stickers.map((sticker) => ({ ...sticker, src: '' })),
    audio: project.audio.map((layer) => ({ ...layer, src: '' })),
  };
}

export function makeSnapshot(project: ProjectDoc, preset: StylePreset | null): ProjectSnapshot {
  const sources = project.sources ?? [];
  return {
    format: 'modoovi-cut',
    version: 1,
    id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: project.name || '새 영상',
    savedAt: Date.now(),
    memo: project.memo ?? '',
    presetId: project.presetId ?? null,
    preset,
    sourceRefs: sources.map((source) => ({
      id: source.id,
      name: source.name,
      path: source.path,
      duration: source.duration,
      width: source.width,
      height: source.height,
      sizeBytes: source.sizeBytes,
      lastModified: source.lastModified,
    })),
    doc: stripProject(project),
    appVersion: APP_VERSION,
  };
}

export async function saveSnapshot(snapshot: ProjectSnapshot): Promise<void> {
  await withStore('readwrite', (store) => store.put(snapshot) as unknown as IDBRequest<unknown>);
}

export async function listSnapshots(): Promise<SavedProjectMeta[]> {
  const all = (await withStore<ProjectSnapshot[]>('readonly', (store) => store.getAll())) ?? [];
  return all
    .map((snapshot) => ({
      id: snapshot.id,
      name: snapshot.name,
      savedAt: snapshot.savedAt,
      clipCount: snapshot.doc.clips.length,
      duration: snapshot.doc.clips.reduce(
        (sum, clip) => sum + Math.max(0.1, (clip.trimEnd - clip.trimStart) / Math.max(0.1, clip.speed)),
        0,
      ),
      missingNote: snapshot.sourceRefs.length ? undefined : '원본 없음',
    }))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export async function loadSnapshot(id: string): Promise<ProjectSnapshot | null> {
  return (await withStore<ProjectSnapshot>('readonly', (store) => store.get(id))) ?? null;
}

export async function deleteSnapshot(id: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(id) as unknown as IDBRequest<undefined>);
}

export interface RelinkResult {
  doc: ProjectDoc;
  missing: SourceRef[];
  rebound: { video: number; image: number; audio: number };
  notes: string[];
}

function fileKey(name: string): string {
  return name.trim().toLowerCase();
}

async function toSourceDoc(ref: SourceRef, file: File): Promise<SourceDoc> {
  const meta = await probeVideoFile(file);
  return {
    id: ref.id,
    name: ref.name || file.name,
    path: ref.path || (file as File & { webkitRelativePath?: string }).webkitRelativePath,
    url: meta.url,
    duration: meta.duration || ref.duration,
    width: meta.width || ref.width,
    height: meta.height || ref.height,
    hasAudio: meta.hasAudio,
    sizeBytes: file.size || ref.sizeBytes,
    lastModified: file.lastModified,
    addedAt: Date.now(),
  };
}

/**
 * 저장된 스냅샷에 원본 파일을 다시 연결한다.
 * 파일 이름을 기준으로 맞추고, 현재 프로젝트에 같은 원본이 있으면 그것을 재사용한다.
 */
export async function relinkSnapshot(
  snapshot: ProjectSnapshot,
  files: File[],
  currentSources: SourceDoc[] = [],
): Promise<RelinkResult> {
  const notes: string[] = [];
  const byName = new Map<string, File>();
  for (const file of files) byName.set(fileKey(file.name), file);

  const sources: SourceDoc[] = [];
  const missing: SourceRef[] = [];
  let reboundVideo = 0;
  for (const ref of snapshot.sourceRefs) {
    const existing =
      currentSources.find((source) => source.id === ref.id) ?? currentSources.find((source) => fileKey(source.name) === fileKey(ref.name));
    if (existing) {
      sources.push({ ...existing, id: ref.id, name: ref.name });
      continue;
    }
    const file = byName.get(fileKey(ref.name));
    if (!file) {
      missing.push(ref);
      sources.push({
        id: ref.id,
        name: ref.name,
        path: ref.path,
        url: '',
        duration: ref.duration,
        width: ref.width,
        height: ref.height,
        hasAudio: true,
        sizeBytes: ref.sizeBytes,
        lastModified: ref.lastModified,
        addedAt: Date.now(),
      });
      continue;
    }
    try {
      sources.push(await toSourceDoc(ref, file));
      reboundVideo += 1;
    } catch {
      missing.push(ref);
      notes.push(`${ref.name} 을 읽지 못했어요.`);
    }
  }

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const sourceByName = new Map(sources.map((source) => [fileKey(source.name), source]));
  const clips: ClipDoc[] = snapshot.doc.clips.map((clip) => {
    const source =
      (clip.sourceId ? sourceById.get(clip.sourceId) : undefined) ?? sourceByName.get(fileKey(clip.name));
    return {
      ...clip,
      sourceId: source?.id ?? clip.sourceId,
      srcUrl: source?.url ?? '',
      trimEnd: Math.min(clip.trimEnd, source?.duration ?? clip.mediaDuration),
      mediaDuration: source?.duration ?? clip.mediaDuration,
    };
  });

  let reboundImage = 0;
  const stickers: StickerDoc[] = snapshot.doc.stickers.map((sticker) => {
    const file = byName.get(fileKey(sticker.name));
    if (!file) return sticker;
    reboundImage += 1;
    return { ...sticker, src: URL.createObjectURL(file) };
  });

  let reboundAudio = 0;
  const audio: AudioDoc[] = snapshot.doc.audio.map((layer) => {
    const file = byName.get(fileKey(layer.name));
    if (!file) return layer;
    reboundAudio += 1;
    return { ...layer, src: URL.createObjectURL(file) };
  });

  const lostStickers = snapshot.doc.stickers.filter((sticker) => !sticker.src && !byName.get(fileKey(sticker.name))).length;
  const lostAudio = snapshot.doc.audio.filter((layer) => !layer.src && !byName.get(fileKey(layer.name))).length;
  if (lostStickers) notes.push(`스티커 ${lostStickers}개는 다시 추가해야 해요.`);
  if (lostAudio) notes.push(`오디오 ${lostAudio}개는 다시 추가해야 해요.`);

  const doc: ProjectDoc = {
    ...snapshot.doc,
    sources,
    clips,
    stickers,
    audio,
    memo: snapshot.memo,
    presetId: snapshot.presetId,
  };

  return { doc, missing, rebound: { video: reboundVideo, image: reboundImage, audio: reboundAudio }, notes };
}

export function snapshotToJson(snapshot: ProjectSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function downloadJson(snapshot: ProjectSnapshot): string {
  const fileName = `${(snapshot.name || 'modoovi').replace(/[\\/:*?"<>|]+/g, '_')}.modoovi.json`;
  const blob = new Blob([snapshotToJson(snapshot)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}

export async function parseSnapshotFile(file: File): Promise<ProjectSnapshot> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('프로젝트 파일을 읽지 못했어요(JSON 형식이 아니에요).');
  }
  const snapshot = parsed as ProjectSnapshot;
  if (!snapshot || snapshot.format !== 'modoovi-cut' || !snapshot.doc || !Array.isArray(snapshot.doc.clips)) {
    throw new Error('모두비 컷 프로젝트 파일이 아니에요.');
  }
  return {
    ...snapshot,
    memo: snapshot.memo ?? snapshot.doc.memo ?? '',
    presetId: snapshot.presetId ?? snapshot.doc.presetId ?? null,
    preset: snapshot.preset ?? null,
    sourceRefs: snapshot.sourceRefs ?? [],
    appVersion: snapshot.appVersion ?? 'unknown',
  };
}
