import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestThumbnail, thumbnailTimes } from '../engine/thumbnails';
import { useEditor } from '../editor/EditorContext';
import { layoutSlots } from '../engine/timeline';
import { TRANSITIONS } from '../engine/timeline';
import type { MaskDoc, ProjectDoc, TextDoc } from '../engine/timeline';
import { blockRange, trimBlock, type BlockKind, type TrimEdge } from '../engine/trim';
import { formatTime } from '../lib/format';

/**
 * 멀티트랙 타임라인 — 영상 / 자막 / 모자이크 / 스티커 / 오디오 5트랙.
 *
 * 손가락 하나로: 클립 탭=선택, 양끝 노란 손잡이=트림, 눈금·트랙 드래그=스크럽.
 * 트림 손잡이는 `touch-action:none` + pointer capture 로 잡아 두어 타임라인의
 * 가로 스크롤에 절대 빼앗기지 않는다(아이폰 사진 앱과 같은 방식).
 * 재생 위치선은 React 상태가 아니라 DOM transform 으로 움직인다.
 */

const TRACK_META = [
  { id: 'video', label: '영상', icon: '🎞️', color: 'from-neon/70 to-neon-cyan/50' },
  { id: 'text', label: '자막', icon: '💬', color: 'from-[#f59e0b]/70 to-[#fbbf24]/50' },
  { id: 'mask', label: '모자이크', icon: '🩹', color: 'from-[#ec4899]/70 to-[#f472b6]/50' },
  { id: 'sticker', label: '스티커', icon: '⭐', color: 'from-[#22c55e]/70 to-[#4ade80]/50' },
  { id: 'audio', label: '오디오', icon: '🎵', color: 'from-[#38bdf8]/70 to-[#0ea5e9]/50' },
] as const;

type TrackId = (typeof TRACK_META)[number]['id'];

const LABEL_W = 46;

/** 클립 블록 배경의 프레임 썸네일 스트립(캡컷처럼 실제 영상 프레임이 보인다). */
function ClipThumbs({ src, sourceStart, length }: { src: string; sourceStart: number; length: number }) {
  const [urls, setUrls] = useState<(string | null)[]>([]);
  useEffect(() => {
    let alive = true;
    const times = thumbnailTimes(sourceStart, length, 320);
    void Promise.all(times.map((t) => requestThumbnail(src, t))).then((list) => {
      if (alive) setUrls(list);
    });
    return () => {
      alive = false;
    };
  }, [src, sourceStart, length]);

  if (!urls.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex overflow-hidden rounded-[5px] opacity-90" aria-hidden>
      {urls.map((url, index) =>
        url ? (
          <img key={index} src={url} alt="" className="h-full flex-1 object-cover" draggable={false} />
        ) : (
          <span key={index} className="h-full flex-1 bg-white/10" />
        ),
      )}
      <span className="absolute inset-0 bg-black/25" />
    </div>
  );
}

/**
 * 아이폰 사진 앱 스타일 트림 손잡이.
 * 보이는 막대는 14px, 손가락이 닿는 영역은 28×트랙높이+14px.
 */
function TrimHandle({
  edge,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  edge: TrimEdge;
  onPointerDown: (event: React.PointerEvent) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: (event: React.PointerEvent) => void;
}) {
  return (
    <span
      role="button"
      tabIndex={-1}
      aria-label={edge === 'start' ? '시작점 끌어서 자르기' : '끝점 끌어서 자르기'}
      data-testid="trim-handle"
      data-trim={edge}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`absolute top-1/2 z-30 flex w-7 -translate-y-1/2 touch-none select-none items-center justify-center ${
        edge === 'start' ? '-left-3.5' : '-right-3.5'
      }`}
      style={{ height: 'calc(100% + 16px)', touchAction: 'none' }}
    >
      <span className="flex h-full w-[14px] items-center justify-center gap-[3px] rounded-[5px] bg-neon-amber shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_2px_6px_rgba(0,0,0,0.45)]">
        <span className="h-3 w-px rounded bg-black/55" />
        <span className="h-3 w-px rounded bg-black/55" />
      </span>
    </span>
  );
}

type Drag =
  | { kind: 'scrub' }
  | {
      kind: 'trim';
      block: BlockKind;
      id: string;
      edge: TrimEdge;
      startX: number;
      pps: number;
      base: ProjectDoc;
    }
  | null;

export function TimelinePanel({ compact = false }: { compact?: boolean }) {
  const {
    project,
    setProject,
    duration,
    subscribe,
    getTime,
    seek,
    selectedClipId,
    setSelectedClipId,
    selectedTextId,
    setSelectedTextId,
    selectedMaskId,
    setSelectedMaskId,
    selectedAudioId,
    setSelectedAudioId,
    selectedStickerId,
    setSelectedStickerId,
    playing,
    pause,
    markLocked,
  } = useEditor();

  const [pps, setPps] = useState(compact ? 46 : 56); // px per second
  const [hud, setHud] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag>(null);
  const seekRaf = useRef(0);
  const pendingSeek = useRef<number | null>(null);
  const ppsRef = useRef(pps);
  ppsRef.current = pps;

  const trackH = compact ? 30 : 38;

  // 미리보기는 드래그 중 프레임 요청을 rAF 로 묶어서 보낸다.
  const previewAt = useCallback(
    (t: number) => {
      pendingSeek.current = t;
      if (seekRaf.current) return;
      seekRaf.current = requestAnimationFrame(() => {
        seekRaf.current = 0;
        if (pendingSeek.current == null) return;
        seek(Math.max(0, pendingSeek.current));
        pendingSeek.current = null;
      });
    },
    [seek],
  );
  useEffect(() => () => cancelAnimationFrame(seekRaf.current), []);

  const slots = useMemo(() => layoutSlots(project.clips), [project.clips]);
  const total = Math.max(0.5, duration);
  const contentWidth = Math.max(320, total * pps + 80);

  // 재생 위치선은 DOM 으로 직접 옮긴다.
  useEffect(() => {
    return subscribe((t) => {
      const el = playheadRef.current;
      if (el) el.style.transform = `translateX(${LABEL_W + t * ppsRef.current}px)`;
    });
  }, [subscribe]);

  const timeAtClientX = useCallback((clientX: number) => {
    const scroll = scrollRef.current;
    if (!scroll) return 0;
    const rect = scroll.getBoundingClientRect();
    const x = clientX - rect.left + scroll.scrollLeft - LABEL_W;
    return Math.max(0, x / ppsRef.current);
  }, []);

  const onScrubDown = useCallback(
    (event: React.PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-clip-block]') || target.closest('[data-no-scrub]') || target.closest('[data-trim]')) return;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      dragRef.current = { kind: 'scrub' };
      if (playing) pause();
      seek(timeAtClientX(event.clientX));
    },
    [pause, playing, seek, timeAtClientX],
  );

  const onScrubMove = useCallback(
    (event: React.PointerEvent) => {
      if (dragRef.current?.kind === 'scrub') seek(timeAtClientX(event.clientX));
    },
    [seek, timeAtClientX],
  );

  const onScrubUp = useCallback(() => {
    if (dragRef.current?.kind === 'scrub') dragRef.current = null;
  }, []);

  // ---------------------------------------------------------------- 트림
  const selectBlock = useCallback(
    (block: BlockKind, id: string) => {
      setSelectedClipId(block === 'clip' ? id : null);
      setSelectedTextId(block === 'text' ? id : null);
      setSelectedMaskId(block === 'mask' ? id : null);
      setSelectedStickerId(block === 'sticker' ? id : null);
      setSelectedAudioId(block === 'audio' ? id : null);
    },
    [setSelectedAudioId, setSelectedClipId, setSelectedMaskId, setSelectedStickerId, setSelectedTextId],
  );

  const beginTrim = useCallback(
    (event: React.PointerEvent, block: BlockKind, id: string, edge: TrimEdge) => {
      event.stopPropagation();
      event.preventDefault();
      const el = event.currentTarget as HTMLElement;
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        /* 캡처가 안 되는 브라우저는 그냥 진행 */
      }
      if (playing) pause();
      // 드래그 전 상태를 한 번 기록해 되돌리기가 한 번에 먹게 한다.
      setProject((prev) => ({ ...prev }));
      dragRef.current = { kind: 'trim', block, id, edge, startX: event.clientX, pps: ppsRef.current, base: project };
      selectBlock(block, id);
      const range = blockRange(project, block, id);
      if (range) {
        setHud(`${formatTime(range.start)} → ${formatTime(range.end)} (${(range.end - range.start).toFixed(1)}초)`);
        previewAt(edge === 'start' ? range.start + 0.02 : Math.max(range.start, range.end - 0.05));
      }
    },
    [pause, playing, previewAt, project, selectBlock, setProject],
  );

  const onTrimMove = useCallback(
    (event: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.kind !== 'trim') return;
      event.stopPropagation();
      const delta = (event.clientX - drag.startX) / Math.max(8, drag.pps);
      const next = trimBlock(drag.base, drag.block, drag.id, drag.edge, delta);
      if (next === drag.base) return;
      setProject(() => next, { history: false });
      const range = blockRange(next, drag.block, drag.id);
      if (!range) return;
      setHud(`${formatTime(range.start)} → ${formatTime(range.end)} (${(range.end - range.start).toFixed(1)}초)`);
      previewAt(drag.edge === 'start' ? range.start + 0.02 : Math.max(range.start, range.end - 0.05));
    },
    [previewAt, setProject],
  );

  const onTrimUp = useCallback(
    (event: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.kind !== 'trim') return;
      event.stopPropagation();
      dragRef.current = null;
      setHud(null);
      // 직접 자른 블록은 자동 잠금 — 이후 AI 초안/대체가 건드리지 않는다.
      if (drag.block === 'clip' || drag.block === 'text' || drag.block === 'mask') markLocked(drag.block, drag.id);
    },
    [markLocked],
  );

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  const ticks = useMemo(() => {
    const step = pps >= 90 ? 0.5 : pps >= 45 ? 1 : pps >= 22 ? 2 : 5;
    const out: number[] = [];
    for (let t = 0; t <= total + step; t += step) out.push(Math.round(t * 10) / 10);
    return out;
  }, [pps, total]);

  // 하단 시트가 열려 있으면(compact) 영상 트랙 + 지금 고른 트랙만 남긴다.
  const activeTrack: TrackId = selectedTextId
    ? 'text'
    : selectedMaskId
      ? 'mask'
      : selectedAudioId
        ? 'audio'
        : selectedStickerId
          ? 'sticker'
          : 'video';
  const has = (id: TrackId) =>
    id === 'video'
      ? project.clips.length > 0
      : id === 'text'
        ? project.texts.length > 0
        : id === 'mask'
          ? project.masks.length > 0
          : id === 'sticker'
            ? project.stickers.length > 0
            : project.audio.length > 0;
  // 하단 패널이 열려 있으면(compact) 실제로 내용이 있는 트랙만 남긴다 —
  // 방금 얹은 모자이크가 안 만들어지지 않고 타임라인에 바로 보이도록.
  const tracks = compact
    ? TRACK_META.filter((track) => track.id === 'video' || track.id === activeTrack || has(track.id))
    : TRACK_META;

  const handleProps = (block: BlockKind, id: string, edge: TrimEdge) => ({
    onPointerDown: (event: React.PointerEvent) => beginTrim(event, block, id, edge),
    onPointerMove: onTrimMove,
    onPointerUp: onTrimUp,
  });

  return (
    <section className="relative min-w-0 shrink-0 border-y border-studio-700/80 bg-studio-950/80">
      <div className="flex items-center gap-2 px-3 py-1">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-studio-400">타임라인</span>
        <span className="text-[10px] tabular-nums text-studio-500">
          {project.clips.length}클립 · {fmt(duration)}
        </span>
        <div className="ml-auto flex items-center gap-1" data-no-scrub>
          <button
            type="button"
            aria-label="타임라인 축소"
            onClick={() => setPps((p) => Math.max(12, Math.round(p * 0.72)))}
            className="grid h-6 w-6 place-items-center rounded border border-studio-600 text-xs text-studio-300"
          >
            −
          </button>
          <button
            type="button"
            aria-label="타임라인 확대"
            onClick={() => setPps((p) => Math.min(220, Math.round(p * 1.4)))}
            className="grid h-6 w-6 place-items-center rounded border border-studio-600 text-xs text-studio-300"
          >
            +
          </button>
        </div>
      </div>

      {hud ? (
        <div data-testid="trim-hud" className="pointer-events-none absolute inset-x-0 top-7 z-40 flex justify-center px-3">
          <span className="rounded-full bg-studio-950/95 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-neon-amber shadow-panel ring-1 ring-neon-amber/50">
            {hud}
          </span>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        data-testid="timeline-scroll"
        data-pps={pps}
        className="relative overflow-x-auto overflow-y-hidden scroll-thin"
      >
        <div
          className="relative"
          style={{ width: contentWidth + LABEL_W, minWidth: '100%' }}
          onPointerDown={onScrubDown}
          onPointerMove={onScrubMove}
          onPointerUp={onScrubUp}
          onPointerCancel={onScrubUp}
        >
          {/* 눈금 */}
          <div data-testid="timeline-ruler" className={`relative select-none border-b border-studio-700/60 ${compact ? 'h-4' : 'h-5'}`}>
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute top-0.5 text-[9px] tabular-nums text-studio-500"
                style={{ left: LABEL_W + t * pps }}
              >
                {Number.isInteger(t) ? fmt(t) : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`}
              </span>
            ))}
            {ticks.map((t) => (
              <span
                key={`line-${t}`}
                className="absolute bottom-0 h-1.5 w-px bg-studio-600/70"
                style={{ left: LABEL_W + t * pps }}
              />
            ))}
          </div>

          {tracks.map((track) => (
            <div key={track.id} className="relative flex items-stretch" style={{ height: trackH }}>
              <div
                className="sticky left-0 z-40 flex shrink-0 items-center gap-1 border-r border-studio-700/60 bg-studio-950/95 px-1"
                style={{ width: LABEL_W }}
              >
                <span className="text-[10px]">{track.icon}</span>
                <span className="text-[9px] font-semibold text-studio-400">{track.label}</span>
              </div>
              <div className="relative flex-1 border-b border-studio-800/70">
                {track.id === 'video'
                  ? slots.map((slot) => {
                      const selected = selectedClipId === slot.clip.id;
                      return (
                        <div
                          key={slot.clip.id}
                          data-clip-block
                          data-testid={`clip-${slot.index}`}
                          data-duration={slot.duration.toFixed(3)}
                          data-start={slot.start.toFixed(3)}
                          data-locked={slot.clip.locked ? 'true' : 'false'}
                          data-clip-id={slot.clip.id}
                          data-trim={`${slot.clip.trimStart.toFixed(2)}-${slot.clip.trimEnd.toFixed(2)}`}
                          data-source={slot.clip.sourceId ?? ''}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            selectBlock('clip', slot.clip.id);
                          }}
                          className={`absolute top-0.5 flex h-[calc(100%-4px)] items-center rounded-md border bg-gradient-to-r ${
                            track.color
                          } ${selected ? 'z-20 border-white ring-2 ring-white/70' : 'border-white/20'}`}
                          style={{ left: slot.start * pps, width: Math.max(26, slot.duration * pps) }}
                        >
                          <ClipThumbs src={slot.clip.srcUrl} sourceStart={slot.sourceStart} length={slot.duration} />
                          <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col px-1.5 leading-tight">
                            <span className="truncate text-[9px] font-semibold text-white">
                              {slot.clip.locked ? '🔒 ' : ''}
                              {slot.index + 1}. {slot.clip.name.replace(/\.[^.]+$/, '')}
                            </span>
                            <span className="truncate text-[8px] leading-tight text-white/70">
                              {slot.clip.speed !== 1 ? `${slot.clip.speed.toFixed(2)}× · ` : ''}
                              {TRANSITIONS.find((tr) => tr.id === slot.clip.transition.type)?.label ?? '컷'}
                            </span>
                          </div>
                          {selected ? (
                            <>
                              <TrimHandle edge="start" {...handleProps('clip', slot.clip.id, 'start')} />
                              <TrimHandle edge="end" {...handleProps('clip', slot.clip.id, 'end')} />
                            </>
                          ) : null}
                        </div>
                      );
                    })
                  : null}

                {track.id === 'text'
                  ? project.texts.map((text: TextDoc) => {
                      const selected = selectedTextId === text.id;
                      return (
                        <div
                          key={text.id}
                          data-clip-block
                          data-testid={`text-block-${text.id}`}
                          data-duration={(text.end - text.start).toFixed(3)}
                          data-start={text.start.toFixed(3)}
                          data-locked={text.locked ? 'true' : 'false'}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            selectBlock('text', text.id);
                          }}
                          onClick={() => seek(text.start + 0.05)}
                          className={`absolute top-1 flex h-[calc(100%-8px)] items-center rounded-md border bg-gradient-to-r text-[9px] font-semibold text-white ${
                            selected ? 'z-20 border-white ring-2 ring-white/60' : 'border-white/20'
                          } ${track.color}`}
                          style={{ left: text.start * pps, width: Math.max(26, (text.end - text.start) * pps) }}
                        >
                          <span className="pointer-events-none truncate px-1.5">
                            {text.locked ? '🔒 ' : ''}
                            {text.hook ? '🔥 ' : ''}
                            {text.text.slice(0, 18) || '자막'}
                          </span>
                          {selected ? (
                            <>
                              <TrimHandle edge="start" {...handleProps('text', text.id, 'start')} />
                              <TrimHandle edge="end" {...handleProps('text', text.id, 'end')} />
                            </>
                          ) : null}
                        </div>
                      );
                    })
                  : null}

                {track.id === 'mask'
                  ? project.masks.map((mask: MaskDoc) => {
                      const selected = selectedMaskId === mask.id;
                      return (
                        <div
                          key={mask.id}
                          data-clip-block
                          data-testid={`mask-block-${mask.id}`}
                          data-duration={(mask.end - mask.start).toFixed(3)}
                          data-start={mask.start.toFixed(3)}
                          data-locked={mask.locked ? 'true' : 'false'}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            selectBlock('mask', mask.id);
                          }}
                          onClick={() => seek(mask.start + 0.05)}
                          className={`absolute top-1 flex h-[calc(100%-8px)] items-center rounded-md border bg-gradient-to-r text-[9px] font-semibold text-white ${
                            selected ? 'z-20 border-white ring-2 ring-white/60' : 'border-white/20'
                          } ${track.color}`}
                          style={{ left: mask.start * pps, width: Math.max(26, (mask.end - mask.start) * pps) }}
                        >
                          <span className="pointer-events-none truncate px-1.5">
                            {mask.locked ? '🔒 ' : ''}
                            {mask.mode === 'blur' ? '💨' : '▦'} {mask.strength}%
                            {mask.keys.length ? ` · 키${mask.keys.length}` : ''}
                          </span>
                          {selected ? (
                            <>
                              <TrimHandle edge="start" {...handleProps('mask', mask.id, 'start')} />
                              <TrimHandle edge="end" {...handleProps('mask', mask.id, 'end')} />
                            </>
                          ) : null}
                        </div>
                      );
                    })
                  : null}

                {track.id === 'sticker'
                  ? project.stickers.map((sticker) => {
                      const selected = selectedStickerId === sticker.id;
                      const start = sticker.start ?? 0;
                      const end = sticker.end ?? duration;
                      return (
                        <div
                          key={sticker.id}
                          data-clip-block
                          data-duration={(end - start).toFixed(3)}
                          data-start={start.toFixed(3)}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            selectBlock('sticker', sticker.id);
                          }}
                          className={`absolute top-1 flex h-[calc(100%-8px)] items-center rounded-md border bg-gradient-to-r text-[9px] font-semibold text-white ${
                            selected ? 'z-20 border-white ring-2 ring-white/60' : 'border-white/20'
                          } ${track.color}`}
                          style={{ left: start * pps, width: Math.max(26, (end - start) * pps) }}
                        >
                          <span className="pointer-events-none truncate px-1.5">🖼️ {sticker.name.slice(0, 10)}</span>
                          {selected ? (
                            <>
                              <TrimHandle edge="start" {...handleProps('sticker', sticker.id, 'start')} />
                              <TrimHandle edge="end" {...handleProps('sticker', sticker.id, 'end')} />
                            </>
                          ) : null}
                        </div>
                      );
                    })
                  : null}

                {track.id === 'audio'
                  ? project.audio.map((layer) => {
                      const selected = selectedAudioId === layer.id;
                      return (
                        <div
                          key={layer.id}
                          data-clip-block
                          data-testid={`audio-block-${layer.id}`}
                          data-duration={layer.length.toFixed(3)}
                          data-start={layer.start.toFixed(3)}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            selectBlock('audio', layer.id);
                          }}
                          className={`absolute top-1 flex h-[calc(100%-8px)] items-center rounded-md border bg-gradient-to-r text-[9px] font-semibold text-white ${
                            selected ? 'z-20 border-white ring-2 ring-white/60' : 'border-white/20'
                          } ${track.color}`}
                          style={{ left: layer.start * pps, width: Math.max(26, layer.length * pps) }}
                        >
                          <span className="pointer-events-none truncate px-1.5">
                            {layer.muted ? '🔇' : '🎵'} {layer.name.slice(0, 12)}
                          </span>
                          {selected ? (
                            <>
                              <TrimHandle edge="start" {...handleProps('audio', layer.id, 'start')} />
                              <TrimHandle edge="end" {...handleProps('audio', layer.id, 'end')} />
                            </>
                          ) : null}
                        </div>
                      );
                    })
                  : null}
              </div>
            </div>
          ))}

          {/* 재생 위치선 */}
          <div
            ref={playheadRef}
            className="pointer-events-none absolute top-0 z-30 h-full w-px bg-neon-rose"
            style={{ left: 0, transform: `translateX(${LABEL_W + getTime() * pps}px)` }}
          >
            <span className="absolute -left-1.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-neon-rose shadow" />
          </div>
        </div>
      </div>

      {project.clips.length === 0 ? (
        <p className="px-3 py-2 text-[10px] text-studio-500">
          영상 트랙이 비어 있어요. 아래 “영상” 버튼으로 MP4·MOV·WebM 을 추가하면 여기에 클립이 쌓입니다.
        </p>
      ) : null}
      {!compact && project.clips.length > 0 ? (
        <p className="px-3 pb-1.5 pt-0.5 text-[10px] leading-tight text-studio-500">
          클립을 탭하면 양끝에 <b className="text-neon-amber">노란 손잡이</b>가 생겨요 · 손가락으로 끌어 길이를 조절하세요
        </p>
      ) : null}
    </section>
  );
}
