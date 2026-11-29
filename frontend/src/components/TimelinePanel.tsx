import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestThumbnail, thumbnailTimes } from '../engine/thumbnails';
import { useEditor } from '../editor/EditorContext';
import { layoutSlots, totalDuration } from '../engine/timeline';
import { TRANSITIONS } from '../engine/timeline';
import type { ClipDoc, MaskDoc, TextDoc } from '../engine/timeline';

/**
 * 멀티트랙 타임라인 — 영상 / 자막 / 모자이크 / 스티커 / 오디오 5트랙.
 *
 * 손가락 하나로: 클립 탭=선택, 양끝 손잡이=트림, 눈금·트랙 드래그=스크럽.
 * 재생 위치선은 React 상태가 아니라 DOM transform 으로 움직인다.
 */

const TRACK_H = 34;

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
    <div className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-90" aria-hidden>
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
const LABEL_W = 46;

const TRACK_META = [
  { id: 'video', label: '영상', icon: '🎞️', color: 'from-neon/70 to-neon-cyan/50' },
  { id: 'text', label: '자막', icon: '💬', color: 'from-[#f59e0b]/70 to-[#fbbf24]/50' },
  { id: 'mask', label: '모자이크', icon: '🩹', color: 'from-[#ec4899]/70 to-[#f472b6]/50' },
  { id: 'sticker', label: '스티커', icon: '⭐', color: 'from-[#22c55e]/70 to-[#4ade80]/50' },
  { id: 'audio', label: '오디오', icon: '🎵', color: 'from-[#38bdf8]/70 to-[#0ea5e9]/50' },
] as const;

export function TimelinePanel() {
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
    setSelectedStickerId,
    playing,
    pause,
  } = useEditor();

  const [pps, setPps] = useState(56); // px per second
  const scrollRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<
    | { kind: 'scrub' }
    | { kind: 'trim'; clipId: string; edge: 'start' | 'end'; lastX: number }
    | { kind: 'move'; clipId: string; lastX: number }
    | null
  >(null);
  const ppsRef = useRef(pps);
  ppsRef.current = pps;

  const slots = useMemo(() => layoutSlots(project.clips), [project.clips]);
  const total = duration || 1;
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
      if (target.closest('[data-clip-block]') || target.closest('[data-no-scrub]')) return;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      dragRef.current = { kind: 'scrub' };
      if (playing) pause();
      seek(timeAtClientX(event.clientX));
    },
    [pause, playing, seek, timeAtClientX],
  );

  const onScrubMove = useCallback(
    (event: React.PointerEvent) => {
      if (dragRef.current?.kind === 'scrub') {
        seek(timeAtClientX(event.clientX));
      }
    },
    [seek, timeAtClientX],
  );

  const onScrubUp = useCallback(() => {
    if (dragRef.current?.kind === 'scrub') dragRef.current = null;
  }, []);

  const beginTrim = useCallback(
    (event: React.PointerEvent, clip: ClipDoc, edge: 'start' | 'end') => {
      event.stopPropagation();
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      // 드래그 전 상태를 한 번 기록해 되돌리기가 한 번에 먹게 한다.
      setProject((prev) => ({ ...prev }));
      dragRef.current = { kind: 'trim', clipId: clip.id, edge, lastX: event.clientX };
      setSelectedClipId(clip.id);
    },
    [setProject, setSelectedClipId],
  );

  const onBlockMove = useCallback(
    (event: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.kind === 'trim') {
        const dx = event.clientX - drag.lastX;
        const seconds = dx / ppsRef.current;
        if (Math.abs(dx) < 1.2) return;
        drag.lastX = event.clientX;
        setProject((prev) => ({
          ...prev,
          clips: prev.clips.map((clip) => {
            if (clip.id !== drag.clipId) return clip;
            const speed = Math.max(0.1, clip.speed);
            if (drag.edge === 'start') {
              const next = Math.min(clip.trimEnd - 0.2, Math.max(0, clip.trimStart + seconds * speed));
              return { ...clip, trimStart: next };
            }
            const next = Math.max(clip.trimStart + 0.2, Math.min(clip.mediaDuration, clip.trimEnd + seconds * speed));
            return { ...clip, trimEnd: next };
          }),
        }), { history: false });
      }
    },
    [setProject],
  );

  const onBlockUp = useCallback(() => {
    dragRef.current = null;
  }, []);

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

  return (
    <section className="shrink-0 border-y border-studio-700/80 bg-studio-950/80">
      <div className="flex items-center gap-2 px-3 py-1.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-studio-400">타임라인</span>
        <span className="text-[10px] tabular-nums text-studio-500">
          {project.clips.length}클립 · {fmt(duration)}
        </span>
        <div className="ml-auto flex items-center gap-1" data-no-scrub>
          <button
            type="button"
            aria-label="타임라인 축소"
            onClick={() => setPps((p) => Math.max(14, Math.round(p * 0.72)))}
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

      <div ref={scrollRef} data-testid="timeline-scroll" data-pps={pps} className="relative overflow-x-auto overflow-y-hidden scroll-thin">
        <div
          className="relative"
          style={{ width: contentWidth + LABEL_W, minWidth: '100%' }}
          onPointerDown={onScrubDown}
          onPointerMove={onScrubMove}
          onPointerUp={onScrubUp}
          onPointerCancel={onScrubUp}
        >
          {/* 눈금 */}
          <div data-testid="timeline-ruler" className="relative h-5 select-none border-b border-studio-700/60">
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

          {TRACK_META.map((track) => (
            <div key={track.id} className="relative flex items-stretch" style={{ height: TRACK_H }}>
              <div
                className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-studio-700/60 bg-studio-950/95 px-1"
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
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            setSelectedClipId(slot.clip.id);
                            setSelectedTextId(null);
                            setSelectedMaskId(null);
                            setSelectedAudioId(null);
                          }}
                          className={`absolute top-0.5 flex h-[calc(100%-4px)] items-center overflow-hidden rounded-md border bg-gradient-to-r ${
                            track.color
                          } ${selected ? 'border-white ring-2 ring-white/70' : 'border-white/20'}`}
                          style={{ left: slot.start * pps, width: Math.max(18, slot.duration * pps) }}
                        >
                          <button
                            type="button"
                            aria-label="앞부분 자르기"
                            data-no-scrub
                            onPointerDown={(event) => beginTrim(event, slot.clip, 'start')}
                            onPointerMove={onBlockMove}
                            onPointerUp={onBlockUp}
                            className="h-full w-3 shrink-0 cursor-ew-resize bg-black/30"
                          />
                          <ClipThumbs src={slot.clip.srcUrl} sourceStart={slot.sourceStart} length={slot.duration} />
                          <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col px-1 leading-tight">
                            <span className="truncate text-[9px] font-semibold text-white">
                              {slot.index + 1}. {slot.clip.name.replace(/\.[^.]+$/, '')}
                            </span>
                            <span className="truncate text-[8px] text-white/70">
                              {slot.clip.speed !== 1 ? `${slot.clip.speed.toFixed(2)}× · ` : ''}
                              {TRANSITIONS.find((tr) => tr.id === slot.clip.transition.type)?.label ?? '컷'}
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label="뒷부분 자르기"
                            data-no-scrub
                            onPointerDown={(event) => beginTrim(event, slot.clip, 'end')}
                            onPointerMove={onBlockMove}
                            onPointerUp={onBlockUp}
                            className="h-full w-3 shrink-0 cursor-ew-resize bg-black/30"
                          />
                        </div>
                      );
                    })
                  : null}

                {track.id === 'text'
                  ? project.texts.map((text: TextDoc) => (
                      <button
                        key={text.id}
                        type="button"
                        data-clip-block
                        data-testid={`text-block-${text.id}`}
                        onClick={() => {
                          setSelectedTextId(text.id);
                          setSelectedClipId(null);
                          setSelectedMaskId(null);
                          seek(text.start + 0.05);
                        }}
                        className={`absolute top-1 h-[calc(100%-8px)] truncate rounded-md border px-1 text-left text-[9px] font-semibold text-white ${
                          selectedTextId === text.id ? 'border-white ring-2 ring-white/60' : 'border-white/20'
                        } bg-gradient-to-r ${track.color}`}
                        style={{
                          left: text.start * pps,
                          width: Math.max(22, (text.end - text.start) * pps),
                        }}
                      >
                        {text.hook ? '🔥 ' : ''}
                        {text.text.slice(0, 18) || '자막'}
                      </button>
                    ))
                  : null}

                {track.id === 'mask'
                  ? project.masks.map((mask: MaskDoc) => (
                      <button
                        key={mask.id}
                        type="button"
                        data-clip-block
                        data-testid={`mask-block-${mask.id}`}
                        onClick={() => {
                          setSelectedMaskId(mask.id);
                          setSelectedClipId(null);
                          setSelectedTextId(null);
                          seek(mask.start + 0.05);
                        }}
                        className={`absolute top-1 flex h-[calc(100%-8px)] items-center gap-1 truncate rounded-md border px-1 text-left text-[9px] font-semibold text-white ${
                          selectedMaskId === mask.id ? 'border-white ring-2 ring-white/60' : 'border-white/20'
                        } bg-gradient-to-r ${track.color}`}
                        style={{ left: mask.start * pps, width: Math.max(22, (mask.end - mask.start) * pps) }}
                      >
                        {mask.mode === 'blur' ? '💨' : '▦'} {mask.strength}%
                        {mask.keys.length ? ` · 키${mask.keys.length}` : ''}
                      </button>
                    ))
                  : null}

                {track.id === 'sticker'
                  ? project.stickers.map((sticker) => (
                      <button
                        key={sticker.id}
                        type="button"
                        data-clip-block
                        onClick={() => setSelectedStickerId(sticker.id)}
                        className={`absolute top-1 h-[calc(100%-8px)] truncate rounded-md border border-white/20 px-1 text-left text-[9px] font-semibold text-white bg-gradient-to-r ${track.color}`}
                        style={{
                          left: (sticker.start ?? 0) * pps,
                          width: Math.max(22, ((sticker.end ?? duration) - (sticker.start ?? 0)) * pps),
                        }}
                      >
                        🖼️ {sticker.name.slice(0, 10)}
                      </button>
                    ))
                  : null}

                {track.id === 'audio'
                  ? project.audio.map((layer) => (
                      <button
                        key={layer.id}
                        type="button"
                        data-clip-block
                        onClick={() => {
                          setSelectedAudioId(layer.id);
                          setSelectedClipId(null);
                        }}
                        className={`absolute top-1 truncate rounded-md border px-1 text-left text-[9px] font-semibold text-white ${
                          selectedAudioId === layer.id ? 'border-white ring-2 ring-white/60' : 'border-white/20'
                        } bg-gradient-to-r ${track.color}`}
                        style={{ left: layer.start * pps, width: Math.max(22, layer.length * pps) }}
                      >
                        {layer.muted ? '🔇' : '🎵'} {layer.name.slice(0, 12)}
                      </button>
                    ))
                  : null}
              </div>
            </div>
          ))}

          {/* 재생 위치선 */}
          <div
            ref={playheadRef}
            className="pointer-events-none absolute top-0 z-20 h-full w-px bg-neon-rose"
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
      {totalDuration(project.clips) > 0 && project.clips.length > 1 ? (
        <p className="px-3 pb-1.5 text-[10px] text-studio-500">
          클립 블록의 양끝 회색 손잡이를 좌우로 끌면 그 자리에서 잘려요 · 탭하면 분할·속도·트랜지션 메뉴가 열립니다
        </p>
      ) : null}
    </section>
  );
}
