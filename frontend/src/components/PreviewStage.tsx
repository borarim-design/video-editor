import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../editor/EditorContext';
import { outputGeometry } from '../lib/layout';
import { renderFrame, maskAt } from '../engine/renderer';
import { layoutSlots, visibleSlotsAt } from '../engine/timeline';
import { bubbleBoxes } from '../design-kit/bubbles';
import { preloadPatternImage, subscribePatternLoaded } from '../design-kit/patterns';
import { formatTime } from '../lib/format';

/**
 * 상단 고정 프리뷰 스테이지.
 *
 * 바깥 페이지는 절대 스크롤되지 않는다(100dvh 락 레이아웃). 이 스테이지는
 * `shrink-0` 으로 화면 위쪽에 붙박이고, 아래 편집 패널(자막·모자이크·필터…)을
 * 열어도 프리뷰 높이는 그대로다 — 그래서 무엇을 고치는지 보면서 편집할 수 있다.
 * 캔버스는 재생 시계를 직접 구독해 그린다(React 상태를 초당 60번 바꾸지 않는다).
 * 모자이크 박스는 캔버스 위에서 손가락으로 옮기고 늘릴 수 있다.
 */
type DragMode =
  | { kind: 'mask-move'; maskId: string; startX: number; startY: number; base: { x: number; y: number; w: number; h: number } }
  | { kind: 'mask-resize'; maskId: string; startX: number; startY: number; base: { x: number; y: number; w: number; h: number } }
  | { kind: 'text-move'; textId: string; startX: number; startY: number; base: { x: number; y: number } }
  | { kind: 'bubble-move'; bubbleId: string; startX: number; startY: number; base: { x: number; y: number } }
  | { kind: 'sticker-move'; stickerId: string; startX: number; startY: number; base: { x: number; y: number } }
  | null;

export function PreviewStage({ compact = false }: { compact?: boolean }) {
  const {
    project,
    pool,
    subscribe,
    getTime,
    playing,
    toggle,
    seek,
    soundOn,
    setSoundOn,
    selectedMaskId,
    setSelectedMaskId,
    selectedTextId,
    setSelectedTextId,
    setSelectedStickerId,
    setSelectedBubbleId,
    setSelectedClipId,
    duration,
    setProject,
    markLocked,
  } = useEditor();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const selectionRef = useRef({ selectedMaskId, selectedTextId });
  selectionRef.current = { selectedMaskId, selectedTextId };
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const dragRef = useRef<DragMode>(null);
  const [timecode, setTimecode] = useState(0);

  const geo = useMemo(
    () => outputGeometry(project.sourceWidth, project.sourceHeight, project.aspect),
    [project.sourceWidth, project.sourceHeight, project.aspect],
  );

  const draw = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      try {
        renderFrame({
          canvas,
          project: projectRef.current,
          t,
          pool,
          maxDimension: 720,
          guides: {
            selectedMaskId: selectionRef.current.selectedMaskId,
            draftMask: draftRef.current,
          },
        });
      } catch {
        /* 한 프레임 실패는 무시하고 다음 프레임을 그린다 */
      }
    },
    [pool],
  );

  // 재생 시계 구독 — 시간이 바뀔 때마다 캔버스를 다시 그린다.
  useEffect(() => {
    return subscribe((t) => {
      draw(t);
      setTimecode(t);
    });
  }, [subscribe, draw]);

  // 프로젝트가 바뀌면(자막·모자이크·필터·배경 편집) 같은 시각을 다시 그린다.
  useEffect(() => {
    draw(getTime());
  }, [project, draft, getTime, draw, selectedMaskId, selectedTextId]);

  // 배경 패턴은 이미지가 로드된 뒤에야 캔버스에 그려진다 — 골랐을 때 바로 올리고, 로드되면 다시 그린다.
  useEffect(() => {
    void preloadPatternImage(project.background?.kind === 'pattern' ? project.background.src : null);
  }, [project.background?.kind, project.background?.src]);

  useEffect(() => subscribePatternLoaded(() => draw(getTime())), [draw, getTime]);

  // 클립이 추가되면 첫 프레임을 미리 받아 둔다.
  useEffect(() => {
    let alive = true;
    const first = project.clips[0];
    if (!first) return;
    void (async () => {
      await pool.prepare(first.srcUrl);
      await pool.seek(first.srcUrl, project.clips[0].trimStart);
      if (alive) draw(getTime());
    })();
    return () => {
      alive = false;
    };
  }, [project.clips, pool, getTime, draw]);

  const toNorm = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = event.currentTarget;
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / Math.max(1, rect.width),
        y: (event.clientY - rect.top) / Math.max(1, rect.height),
      };
    },
    [],
  );

  const hitMask = useCallback(
    (nx: number, ny: number, t: number) => {
      const list = [...project.masks].reverse();
      for (const mask of list) {
        if (t < mask.start - 1e-6 || t > mask.end + 1e-6) continue;
        const rect = maskAt(mask, t);
        if (nx >= rect.x - 0.02 && nx <= rect.x + rect.w + 0.02 && ny >= rect.y - 0.02 && ny <= rect.y + rect.h + 0.02) {
          return { mask, rect };
        }
      }
      return null;
    },
    [project.masks],
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const t = getTime();
      const { x: nx, y: ny } = toNorm(event);
      const canvas = event.currentTarget;
      canvas.setPointerCapture(event.pointerId);

      // 선택된 모자이크의 오른쪽 아래 손잡이 → 크기 조절
      const selected = project.masks.find((m) => m.id === selectedMaskId);
      if (selected && t >= selected.start - 1e-6 && t <= selected.end + 1e-6) {
        const rect = maskAt(selected, t);
        const hx = rect.x + rect.w;
        const hy = rect.y + rect.h;
        if (Math.abs(nx - hx) < 0.07 && Math.abs(ny - hy) < 0.07) {
          dragRef.current = { kind: 'mask-resize', maskId: selected.id, startX: nx, startY: ny, base: rect };
          return;
        }
      }

      const hit = hitMask(nx, ny, t);
      if (hit) {
        setSelectedMaskId(hit.mask.id);
        setSelectedTextId(null);
        setSelectedClipId(null);
        dragRef.current = { kind: 'mask-move', maskId: hit.mask.id, startX: nx, startY: ny, base: hit.rect };
        return;
      }

      // 스티커(말풍선) 선택 — 마지막으로 그린 프레임의 실제 박스로 판정
      const boxes = bubbleBoxes();
      for (const bubble of [...(project.bubbles ?? [])].reverse()) {
        const box = boxes.get(bubble.id);
        if (!box) continue;
        if (nx >= box.x - 0.01 && nx <= box.x + box.w + 0.01 && ny >= box.y - 0.01 && ny <= box.y + box.h + 0.01) {
          setSelectedBubbleId(bubble.id);
          setSelectedStickerId(null);
          setSelectedMaskId(null);
          setSelectedTextId(null);
          setSelectedClipId(null);
          dragRef.current = {
            kind: 'bubble-move',
            bubbleId: bubble.id,
            startX: nx,
            startY: ny,
            base: { x: bubble.x, y: bubble.y },
          };
          return;
        }
      }

      // 스티커(사진) 선택 — 중심과 크기로 대략 판정
      for (const sticker of [...project.stickers].reverse()) {
        const hx = sticker.width / 2;
        const hy = (sticker.width * (project.sourceWidth || 1080)) / 2 / (project.sourceHeight || 1920);
        if (Math.abs(nx - sticker.x) <= hx && Math.abs(ny - sticker.y) <= Math.max(hy, hx * 0.5)) {
          setSelectedStickerId(sticker.id);
          setSelectedMaskId(null);
          setSelectedTextId(null);
          dragRef.current = {
            kind: 'sticker-move',
            stickerId: sticker.id,
            startX: nx,
            startY: ny,
            base: { x: sticker.x, y: sticker.y },
          };
          return;
        }
      }

      // 텍스트(자막) 선택 — y 위치로 대략 판정
      const activeTexts = project.texts.filter((text) => t >= text.start - 1e-6 && t <= text.end + 1e-6);
      for (const text of activeTexts) {
        if (Math.abs(ny - text.y) < 0.08) {
          setSelectedTextId(text.id);
          setSelectedMaskId(null);
          setSelectedClipId(null);
          dragRef.current = {
            kind: 'text-move',
            textId: text.id,
            startX: nx,
            startY: ny,
            base: { x: text.x, y: text.y },
          };
          return;
        }
      }

      setSelectedMaskId(null);
      setSelectedTextId(null);
      setSelectedStickerId(null);
      setSelectedBubbleId(null);
      dragRef.current = null;
    },
    [getTime, toNorm, project.masks, project.texts, project.stickers, project.bubbles, project.sourceWidth, project.sourceHeight, selectedMaskId, setSelectedMaskId, setSelectedTextId, setSelectedStickerId, setSelectedBubbleId, setSelectedClipId],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const { x: nx, y: ny } = toNorm(event);
      const dx = nx - drag.startX;
      const dy = ny - drag.startY;
      if (drag.kind === 'mask-move') {
        setDraft({
          x: Math.min(1 - drag.base.w, Math.max(0, drag.base.x + dx)),
          y: Math.min(1 - drag.base.h, Math.max(0, drag.base.y + dy)),
          w: drag.base.w,
          h: drag.base.h,
        });
      } else if (drag.kind === 'mask-resize') {
        const w = Math.min(1 - drag.base.x, Math.max(0.04, drag.base.w + dx));
        const h = Math.min(1 - drag.base.y, Math.max(0.04, drag.base.h + dy));
        setDraft({ x: drag.base.x, y: drag.base.y, w, h });
      } else if (drag.kind === 'bubble-move') {
        const nextX = Math.min(1.02, Math.max(-0.02, drag.base.x + dx));
        const nextY = Math.min(1.02, Math.max(-0.02, drag.base.y + dy));
        setProject(
          (prev) => ({
            ...prev,
            bubbles: (prev.bubbles ?? []).map((item) =>
              item.id === drag.bubbleId ? { ...item, x: nextX, y: nextY } : item,
            ),
          }),
          { history: false },
        );
      } else if (drag.kind === 'sticker-move') {
        const nextX = Math.min(1.05, Math.max(-0.05, drag.base.x + dx));
        const nextY = Math.min(1.05, Math.max(-0.05, drag.base.y + dy));
        setProject(
          (prev) => ({
            ...prev,
            stickers: prev.stickers.map((item) =>
              item.id === drag.stickerId ? { ...item, x: nextX, y: nextY } : item,
            ),
          }),
          { history: false },
        );
      } else if (drag.kind === 'text-move') {
        const nextY = Math.min(0.94, Math.max(0.06, drag.base.y + dy));
        const nextX = Math.min(0.9, Math.max(0.1, drag.base.x + dx));
        setProject(
          (prev) => ({
            ...prev,
            texts: prev.texts.map((item) =>
              item.id === drag.textId ? { ...item, x: nextX, y: nextY } : item,
            ),
          }),
          { history: false },
        );
      }
    },
    [toNorm, setProject],
  );

  const onPointerUp = useCallback(() => {
    const drag = dragRef.current;
    const box = draftRef.current;
    dragRef.current = null;
    setDraft(null);
    if (drag?.kind === 'text-move') markLocked('text', drag.textId);
    if (!drag || !box) return;
    if (drag.kind === 'mask-move' || drag.kind === 'mask-resize') {
      setProject((prev) => ({
        ...prev,
        masks: prev.masks.map((mask) =>
          mask.id === drag.maskId ? { ...mask, x: box.x, y: box.y, w: box.w, h: box.h } : mask,
        ),
      }));
      markLocked('mask', drag.maskId);
    }
  }, [markLocked, setProject]);

  const visible = visibleSlotsAt(layoutSlots(project.clips), getTime());
  const empty = project.clips.length === 0;

  return (
    <section
      data-testid="preview-stage"
      className="min-w-0 shrink-0 bg-studio-900/95 backdrop-blur supports-[backdrop-filter]:bg-studio-900/80"
    >
      <div
        data-testid="preview-box"
        className={`flex items-center justify-center px-3 pt-2 ${compact ? 'preview-box-compact' : 'preview-box'}`}
      >
        <div className="relative flex h-full w-fit max-w-full items-center justify-center overflow-hidden rounded-xl bg-black">
          <canvas
            ref={canvasRef}
            data-testid="preview-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="block max-h-full max-w-full touch-none"
            style={{
              maxHeight: '100%',
              maxWidth: 'min(100%, 520px)',
              aspectRatio: `${geo.outW} / ${geo.outH}`,
              width: 'auto',
              height: 'auto',
            }}
          />
          {empty ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 p-4 text-center">
              <span className="text-2xl">🎬</span>
              <p className="text-xs font-semibold text-white/80">영상을 추가해 시작하세요</p>
              <p className="text-[10px] text-white/50">아래 “영상” 버튼에서 여러 개를 한 번에 고를 수 있어요</p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-1 flex items-center gap-2 px-3 pb-1.5">
        <button
          type="button"
          onClick={toggle}
          data-testid="play-toggle"
          disabled={empty}
          aria-label={playing ? '일시정지' : '재생'}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-neon text-white shadow-glow disabled:opacity-30"
        >
          {playing ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
          )}
        </button>
        <button
          type="button"
          onClick={() => seek(0)}
          className="grid h-7 w-7 place-items-center rounded-full border border-studio-600 text-[10px] text-studio-300"
          aria-label="처음으로"
        >
          ⏮
        </button>
        <span className="font-mono text-[11px] tabular-nums text-studio-200" data-testid="timecode">
          {formatTime(timecode, true)} <span className="text-studio-500">/ {formatTime(duration, true)}</span>
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          {visible.length > 1 ? (
            <span className="rounded-full bg-neon/20 px-2 py-0.5 text-[10px] font-semibold text-neon-soft">트랜지션</span>
          ) : null}
          <button
            type="button"
            onClick={() => setSoundOn(!soundOn)}
            className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${
              soundOn ? 'border-studio-600 text-studio-200' : 'border-neon-amber/50 bg-neon-amber/10 text-neon-amber'
            }`}
            data-testid="sound-toggle"
          >
            {soundOn ? '🔊 소리' : '🔇 소리 켜기'}
          </button>
        </span>
      </div>
      {empty || compact ? null : (
        <p className="px-3 pb-1 text-[10px] leading-tight text-studio-400">
          자막·모자이크를 누르면 여기서 손가락으로 옮기고 늘릴 수 있어요.
        </p>
      )}
      <div className="h-px w-full bg-studio-700/70" />
    </section>
  );
}
