import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { VideoPool } from '../engine/media';
import { onStickerImageLoaded } from '../design-kit/stickers';
import { DEFAULT_OVERLAYS } from '../design-kit/presets';
import { layoutSlots, totalDuration, type ProjectDoc } from '../engine/timeline';
import { isLocked, setLocked, type LockKind } from '../lib/locks';

/**
 * 편집기 하나의 상태: 프로젝트 · 되돌리기 · 선택 · 재생 시계.
 *
 * 재생 시각은 React 상태가 아니라 ref 로 둔다(초당 60번 리렌더하면 아이폰이
 * 버벅인다). 화면은 `subscribe` 로 직접 갱신하고, React 상태는 "재생 중인가"
 * 처럼 드문 변화에만 쓴다.
 */

export interface Toast {
  id: number;
  message: string;
  tone: 'ok' | 'error';
}

interface EditorState {
  project: ProjectDoc;
  setProject: (updater: (prev: ProjectDoc) => ProjectDoc, opts?: { history?: boolean }) => void;
  replaceProject: (next: ProjectDoc, opts?: { history?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;

  selectedClipId: string | null;
  setSelectedClipId: (id: string | null) => void;
  selectedTextId: string | null;
  setSelectedTextId: (id: string | null) => void;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  selectedStickerId: string | null;
  setSelectedStickerId: (id: string | null) => void;
  selectedBubbleId: string | null;
  setSelectedBubbleId: (id: string | null) => void;
  selectedAudioId: string | null;
  setSelectedAudioId: (id: string | null) => void;

  playing: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (t: number) => void;
  getTime: () => number;
  subscribe: (fn: (t: number, playing: boolean) => void) => () => void;
  soundOn: boolean;
  setSoundOn: (on: boolean) => void;

  pool: VideoPool;
  duration: number;

  /** 직접 고친 블록을 잠근다(이미 잠겼으면 아무 일도 하지 않는다). */
  markLocked: (kind: LockKind, id: string) => void;
  /** 잠금 토글 — 사용자가 명시적으로 켜고 끈 것은 이력에 남긴다. */
  toggleLock: (kind: LockKind, id: string) => void;
  isLocked: (kind: LockKind, id: string) => boolean;

  toast: Toast | null;
  showToast: (message: string, tone?: 'ok' | 'error') => void;
}

const EditorContext = createContext<EditorState | null>(null);

const HISTORY_LIMIT = 40;

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [project, setProjectState] = useState<ProjectDoc>(() => ({
    name: '새 영상',
    aspect: '9:16',
    sourceWidth: 1080,
    sourceHeight: 1920,
    fps: 30,
    clips: [],
    texts: [],
    masks: [],
    stickers: [],
    bubbles: [],
    audio: [],
    overlays: {
      ...DEFAULT_OVERLAYS,
      browserFrame: { ...DEFAULT_OVERLAYS.browserFrame! },
      pixelFrame: { ...DEFAULT_OVERLAYS.pixelFrame! },
    },
    grade: {
      look: 'none',
      lookAmount: 100,
      adjust: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, vignette: 0, grain: 0 },
    },
    masterVolume: 1,
    sources: [],
    memo: '',
    presetId: null,
    log: [],
  }));

  const undoStack = useRef<ProjectDoc[]>([]);
  const redoStack = useRef<ProjectDoc[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);

  const poolRef = useRef<VideoPool | null>(null);
  if (!poolRef.current) poolRef.current = new VideoPool();
  const pool = poolRef.current;

  const projectRef = useRef(project);
  projectRef.current = project;

  const duration = useMemo(() => totalDuration(project.clips), [project.clips]);

  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const clockRef = useRef({ anchor: 0, base: 0, lastAudio: -1 });
  const listeners = useRef(new Set<(t: number, playing: boolean) => void>());
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  const notify = useCallback(() => {
    const t = timeRef.current;
    listeners.current.forEach((fn) => fn(t, playingRef.current));
  }, []);

  const subscribe = useCallback((fn: (t: number, playing: boolean) => void) => {
    listeners.current.add(fn);
    fn(timeRef.current, playingRef.current);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const getTime = useCallback(() => timeRef.current, []);

  /** 재생 중 활성 클립만 재생하고, 목표 시각과 어긋나면 보정한다. */
  const syncVideos = useCallback(
    (t: number, force: boolean) => {
      const slots = layoutSlots(projectRef.current.clips);
      const playingSrc = new Set<string>();
      for (const slot of slots) {
        const src = slot.clip.srcUrl;
        const inside = t >= slot.start - 0.06 && t <= slot.end + 0.12;
        if (!inside) continue;
        playingSrc.add(src);
        const el = pool.element(src, !soundRef.current || !slot.clip.hasAudio || slot.clip.muted);
        const target = slot.sourceStart + Math.max(0, t - slot.start) * Math.max(0.1, slot.clip.speed);
        if (force || !playingRef.current) {
          void pool.seek(src, target);
          continue;
        }
        if (el.paused) {
          try {
            el.playbackRate = Math.min(2, Math.max(0.5, slot.clip.speed));
          } catch {
            /* 무시 */
          }
          void pool.play(src, !soundRef.current || !slot.clip.hasAudio || slot.clip.muted);
        }
        pool.correctDrift(src, target, 0.22);
      }
      pool.pauseAllExcept(playingSrc);
    },
    [pool],
  );

  const loopRef = useRef(0);

  // ---- 오디오 레이어 미리보기(BGM). 내보내기와 달리 <audio> 로 직접 재생한다 ----
  const audioEls = useRef(new Map<string, HTMLAudioElement>());

  const pauseAudio = useCallback(() => {
    audioEls.current.forEach((el) => {
      try {
        if (!el.paused) el.pause();
      } catch {
        /* 무시 */
      }
    });
  }, []);

  const syncAudio = useCallback(
    (t: number, force: boolean) => {
      if (typeof document === 'undefined') return;
      const p = projectRef.current;
      if (!p.audio.length) return;
      for (const layer of p.audio) {
        let el = audioEls.current.get(layer.id);
        if (!el) {
          el = document.createElement('audio');
          el.src = layer.src;
          el.preload = 'auto';
          audioEls.current.set(layer.id, el);
        }
        el.volume = Math.min(1, Math.max(0, layer.muted ? 0 : layer.volume * p.masterVolume));
        const rel = t - layer.start;
        const inside = rel >= 0 && rel < layer.length;
        if (!playingRef.current || !inside) {
          if (!el.paused) el.pause();
          continue;
        }
        const target = Math.max(0, layer.offset + rel);
        if (force || el.paused || Math.abs(el.currentTime - target) > 0.35) {
          try {
            el.currentTime = target;
          } catch {
            /* 무시 */
          }
          void el.play().catch(() => undefined);
        }
      }
    },
    [],
  );

  const tick = useCallback(() => {
    if (!playingRef.current) return;
    const now = performance.now();
    let t = clockRef.current.base + (now - clockRef.current.anchor) / 1000;
    const total = durationRef.current;
    if (t >= total) {
      t = total;
      timeRef.current = t;
      playingRef.current = false;
      setPlaying(false);
      pool.pauseAll();
      notify();
      return;
    }
    timeRef.current = t;
    syncVideos(t, false);
    if (Math.floor(t * 5) !== Math.floor(clockRef.current.lastAudio ?? -1)) {
      clockRef.current.lastAudio = t;
      syncAudio(t, false);
    }
    notify();
    loopRef.current = requestAnimationFrame(tick);
  }, [notify, pool, syncVideos]);

  const play = useCallback(() => {
    if (durationRef.current <= 0.02) return;
    if (timeRef.current >= durationRef.current - 0.02) timeRef.current = 0;
    clockRef.current = { base: timeRef.current, anchor: performance.now(), lastAudio: -1 };
    playingRef.current = true;
    setPlaying(true);
    syncVideos(timeRef.current, true);
    syncAudio(timeRef.current, true);
    cancelAnimationFrame(loopRef.current);
    loopRef.current = requestAnimationFrame(tick);
  }, [syncAudio, syncVideos, tick]);

  const pause = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    cancelAnimationFrame(loopRef.current);
    pool.pauseAll();
    pauseAudio();
    notify();
  }, [notify, pauseAudio, pool]);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const seek = useCallback(
    (t: number) => {
      const total = durationRef.current;
      const clamped = Math.min(total, Math.max(0, t));
      timeRef.current = clamped;
      if (playingRef.current) {
        clockRef.current = { base: clamped, anchor: performance.now(), lastAudio: -1 };
      }
      syncVideos(clamped, true);
      syncAudio(clamped, true);
      notify();
      // 탐색이 끝나면 한 번 더 그려 정확한 프레임을 보여 준다.
      window.setTimeout(notify, 90);
    },
    [notify, syncAudio, syncVideos],
  );

  const setProject = useCallback((updater: (prev: ProjectDoc) => ProjectDoc, opts?: { history?: boolean }) => {
    setProjectState((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      if (opts?.history !== false) {
        undoStack.current.push(prev);
        if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
        redoStack.current = [];
      }
      setHistoryVersion((v) => v + 1);
      return next;
    });
  }, []);

  const replaceProject = useCallback((next: ProjectDoc, opts?: { history?: boolean }) => {
    setProjectState((prev) => {
      if (opts?.history !== false) {
        undoStack.current.push(prev);
        if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
        redoStack.current = [];
      }
      setHistoryVersion((v) => v + 1);
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    setProjectState((current) => {
      redoStack.current.push(current);
      return prev;
    });
    setHistoryVersion((v) => v + 1);
    timeRef.current = Math.min(timeRef.current, totalDuration(prev.clips));
    notify();
  }, [notify]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    setProjectState((current) => {
      undoStack.current.push(current);
      return next;
    });
    setHistoryVersion((v) => v + 1);
    timeRef.current = Math.min(timeRef.current, totalDuration(next.clips));
    notify();
  }, [notify]);

  const showToast = useCallback((message: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ id: Date.now(), message, tone });
    window.setTimeout(() => setToast((cur) => (cur && cur.message === message ? null : cur)), 2600);
  }, []);

  const markLocked = useCallback(
    (kind: LockKind, id: string) => {
      setProjectState((prev) => {
        if (isLocked(prev, kind, id)) return prev;
        return setLocked(prev, kind, id, true);
      });
    },
    [],
  );

  const toggleLock = useCallback((kind: LockKind, id: string) => {
    setProjectState((prev) => {
      const next = setLocked(prev, kind, id, !isLocked(prev, kind, id), { log: true });
      undoStack.current.push(prev);
      if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
      redoStack.current = [];
      setHistoryVersion((v) => v + 1);
      return next;
    });
  }, []);

  const isLockedHere = useCallback((kind: LockKind, id: string) => isLocked(projectRef.current, kind, id), []);

  useEffect(() => {
    // 일시정지 상태에서 탐색이 끝나면 정확한 프레임을 다시 그린다.
    pool.onFrameSeeked = () => notify();
    // 스티커 이미지가 늦게 도착해도 한 번 더 그린다.
    onStickerImageLoaded(() => notify());
    return () => {
      pool.onFrameSeeked = null;
      onStickerImageLoaded(null);
    };
  }, [pool, notify]);

  // 클립을 지워 길이가 줄면 재생 위치를 끝으로 당긴다(시간이 영상 밖으로 나가지 않게).
  useEffect(() => {
    if (timeRef.current > duration) {
      timeRef.current = duration;
      notify();
    }
  }, [duration, notify]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(loopRef.current);
      pool.dispose();
      audioEls.current.forEach((el) => {
        try {
          el.pause();
          el.removeAttribute('src');
        } catch {
          /* 무시 */
        }
      });
      audioEls.current.clear();
    };
  }, [pool]);

  const value: EditorState = {
    project,
    setProject,
    replaceProject,
    undo,
    redo,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
    selectedClipId,
    setSelectedClipId,
    selectedTextId,
    setSelectedTextId,
    selectedMaskId,
    setSelectedMaskId,
    selectedStickerId,
    setSelectedStickerId,
    selectedBubbleId,
    setSelectedBubbleId,
    selectedAudioId,
    setSelectedAudioId,
    playing,
    play,
    pause,
    toggle,
    seek,
    getTime,
    subscribe,
    soundOn,
    setSoundOn,
    pool,
    duration,
    markLocked,
    toggleLock,
    isLocked: isLockedHere,
    toast,
    showToast,
  };
  // historyVersion 은 canUndo/canRedo 표시를 갱신하기 위한 의존성이다.
  void historyVersion;

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorState {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('EditorProvider 안에서만 쓸 수 있어요.');
  return ctx;
}
