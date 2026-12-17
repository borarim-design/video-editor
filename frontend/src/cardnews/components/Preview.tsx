import { useCallback, useEffect, useRef, useState } from 'react';
import type { CardShape, Doc } from '../types';
import { drawLayout } from '../render';
import { layoutFor, prepareAssets } from '../export';
import { RATIO_H, safeGuide } from '../layout';
import type { CardLayout } from '../layout';
import { photoStickersFrom } from '../widgets';
import { getStickerImage, stickerHitTest, subscribeStickerImageLoaded } from '../../design-kit/stickers';

type DragState =
  | { kind: 'sticker'; id: string; dx: number; dy: number; w: number; h: number }
  | { kind: 'photo'; id: string; dx: number; dy: number; w: number; h: number }
  | { kind: 'shape'; id: string; dx: number; dy: number; w: number; h: number };

/** 선택한 도형·테두리 요소의 점선 선택 표시 */
function drawShapeSelection(ctx: CanvasRenderingContext2D, s: CardShape, W: number, H: number) {
  const x = (s.x / 100) * W;
  const y = (s.y / 100) * H;
  const w = (s.w / 100) * W;
  const h = (s.h / 100) * H;
  const pad = Math.max(10, W * 0.012);
  ctx.save();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = Math.max(3, W * 0.004);
  ctx.setLineDash([16, 10]);
  ctx.strokeRect(x - pad, y - pad, w + pad * 2, h + pad * 2);
  ctx.setLineDash([]);
  ctx.fillStyle = '#38BDF8';
  const r = Math.max(7, W * 0.009);
  [
    [x - pad, y - pad],
    [x + w + pad, y - pad],
    [x + w + pad, y + h + pad],
    [x - pad, y + h + pad],
  ].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/**
 * 미리보기 캔버스.
 * 말풍선 스티커와 사진 스티커(PiP)를 캔버스에서 손가락/마우스로 끌어 그 자리에서 옮길 수 있다.
 * (좌표는 캔버스 논리 픽셀 1080×H 기준 → %로 환산해 상위에 넘긴다)
 */
export function Preview({
  doc,
  index,
  onStickerMove,
  onPhotoMove,
  onOverflow,
  selectedShapeId,
  onShapeSelect,
  onShapeMove,
}: {
  doc: Doc;
  index: number;
  onStickerMove?: (id: string, x: number, y: number) => void;
  onPhotoMove?: (id: string, x: number, y: number) => void;
  /** 글자가 카드 밖으로 넘치는지 — 고른 크기가 너무 클 때 패널이 알려 준다 */
  onOverflow?: (overflow: boolean) => void;
  /** 선택한 도형·테두리 요소 id — 캔버스에 점선 선택 표시를 그린다 */
  selectedShapeId?: string | null;
  onShapeSelect?: (id: string | null) => void;
  /** 도형을 끌어 옮길 때 — %(왼쪽 위) 좌표로 받는다 */
  onShapeMove?: (id: string, x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<CardLayout | null>(null);
  const drawRef = useRef<() => void>(() => undefined);
  const dragRef = useRef<DragState | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    // 1) 지금 로드된 폰트로 먼저 그린다 — 폰트 로딩이 느려도 화면은 바로 보인다.
    // 2) 폰트/사진이 준비되면 같은 레이아웃을 한 번 더 그린다.
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const lay = layoutFor(doc, index);
      layoutRef.current = lay;
      if (canvas.width !== lay.w || canvas.height !== lay.h) {
        canvas.width = lay.w;
        canvas.height = lay.h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawLayout(ctx, lay, 1);
      if (selectedShapeId) {
        const sel = (lay.shapes ?? []).find((s) => s.id === selectedShapeId);
        if (sel) drawShapeSelection(ctx, sel, lay.w, lay.h);
      }
      setReady(true);
      // 고른 크기가 카드보다 크면 잘러 나간다 — 패널에 알려 준다(자동 맞춤일 때는 넘치지 않는다)
      if (onOverflow) {
        const spilled = lay.blocks.some((b) => b.top + b.height > lay.h - 2 || b.top < -2);
        onOverflow(spilled);
      }
    };
    drawRef.current = draw;
    draw();
    void prepareAssets(doc)
      .then(() => {
        if (!cancelled) draw();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [doc, index, onOverflow, selectedShapeId]);

  // 사진은 data URL 로딩이 끝난 뒤에야 그려진다 — 로딩이 끝나는 순간 다시 그려 깜빡임 없이 붙인다.
  useEffect(
    () =>
      subscribeStickerImageLoaded(() => {
        drawRef.current();
      }),
    [],
  );

  // 장을 바꾸면 선택 표시를 지운다(끄는 도중의 다시 그리기에는 유지).
  useEffect(() => {
    setActive(null);
  }, [index]);

  /** 화면 좌표 → 캔버스 논리 좌표 */
  const toCanvas = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  }, []);

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const lay = layoutRef.current;
    if (!lay) return;
    const p = toCanvas(e);

    // 1) 말풍선 스티커부터 (맨 위에 그려진 것부터 역순) 히트 테스트 — 회전은 대략 bbox로 본다
    if (onStickerMove && lay.stickers.length) {
      for (let i = lay.stickers.length - 1; i >= 0; i -= 1) {
        const s = lay.stickers[i];
        const b = s.bubble;
        const side = b.tail?.side ?? 'bottom';
        const tailLen = b.tail ? b.tail.h : 0;
        const ex = 10 + (b.pad ?? 0) + (side === 'left' || side === 'right' ? tailLen : 0);
        const ey = 10 + (b.pad ?? 0) + (side === 'top' || side === 'bottom' ? tailLen : 0);
        if (p.x >= b.x - ex && p.x <= b.x + b.w + ex && p.y >= b.y - ey && p.y <= b.y + b.h + ey) {
          dragRef.current = { kind: 'sticker', id: s.id, dx: p.x - (b.x + b.w / 2), dy: p.y - (b.y + b.h / 2), w: b.w, h: b.h };
          setActive({ x: b.x, y: b.y, w: b.w, h: b.h });
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
          return;
        }
      }
    }

    // 2) 카드 위 사진 — 회전까지 고려한 히트 테스트
    const photos = doc.cards[index]?.photos ?? [];
    if (onPhotoMove && photos.length) {
      const hit = stickerHitTest(
        photoStickersFrom(photos),
        lay.w,
        lay.h,
        p.x,
        p.y,
        Number.POSITIVE_INFINITY,
      );
      const photo = hit ? photos.find((ph) => ph.id === hit) : null;
      if (hit && photo) {
        const cx = (photo.x / 100) * lay.w;
        const cy = (photo.y / 100) * lay.h;
        const w = Math.max(12, photo.width * lay.w);
        const img = getStickerImage(photo.src);
        const h = img ? w * (img.naturalHeight / Math.max(1, img.naturalWidth)) : w * 0.75;
        dragRef.current = { kind: 'photo', id: hit, dx: p.x - cx, dy: p.y - cy, w, h };
        setActive({ x: cx - w / 2, y: cy - h / 2, w, h });
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }

    // 3) 도형·테두리 레이어 — 맨 위(나중에 그린 것)부터 히트 테스트.
    //    선은 얇으니 여유(pad)를 넉넉히 둔다.
    if (onShapeSelect) {
      const shapes = lay.shapes ?? [];
      const pad = Math.max(14, lay.w * 0.014);
      for (let i = shapes.length - 1; i >= 0; i -= 1) {
        const s = shapes[i];
        const sx = (s.x / 100) * lay.w;
        const sy = (s.y / 100) * lay.h;
        const sw = (s.w / 100) * lay.w;
        const sh = (s.h / 100) * lay.h;
        if (p.x >= sx - pad && p.x <= sx + sw + pad && p.y >= sy - pad && p.y <= sy + sh + pad) {
          onShapeSelect(s.id);
          if (onShapeMove) {
            dragRef.current = { kind: 'shape', id: s.id, dx: p.x - sx, dy: p.y - sy, w: sw, h: sh };
            setActive({ x: sx, y: sy, w: sw, h: sh });
            e.currentTarget.setPointerCapture(e.pointerId);
            e.preventDefault();
          }
          return;
        }
      }
      // 빈 곳을 눌렀으면 선택을 푼다
      onShapeSelect(null);
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const lay = layoutRef.current;
    if (!drag || !lay) return;
    const p = toCanvas(e);
    if (drag.kind === 'shape') {
      if (!onShapeMove) return;
      const nx = Math.max(-20, Math.min(120, ((p.x - drag.dx) / lay.w) * 100));
      const ny = Math.max(-20, Math.min(120, ((p.y - drag.dy) / lay.h) * 100));
      onShapeMove(drag.id, nx, ny);
      setActive({ x: p.x - drag.dx, y: p.y - drag.dy, w: drag.w, h: drag.h });
      return;
    }
    const cx = p.x - drag.dx;
    const cy = p.y - drag.dy;
    const bx = Math.max(0, Math.min(100, (cx / lay.w) * 100));
    const by = Math.max(0, Math.min(100, (cy / lay.h) * 100));
    if (drag.kind === 'sticker') {
      if (!onStickerMove) return;
      onStickerMove(drag.id, bx, by);
    } else {
      if (!onPhotoMove) return;
      onPhotoMove(drag.id, bx, by);
    }
    setActive({ x: cx - drag.w / 2, y: cy - drag.h / 2, w: drag.w, h: drag.h });
  };

  const handleUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setActive(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  const guide = safeGuide(doc.ratio);
  const hasStickers = (doc.cards[index]?.stickers ?? []).length > 0;
  const hasPhotos = (doc.cards[index]?.photos ?? []).length > 0;
  const draggable =
    (hasStickers && !!onStickerMove) || (hasPhotos && !!onPhotoMove) || !!onShapeSelect || !!onShapeMove;

  return (
    <div className="card-frame" data-testid="card-frame">
      <canvas
        ref={canvasRef}
        data-testid="card-preview-canvas"
        data-ready={ready ? 'true' : 'false'}
        data-stickers={hasStickers ? 'true' : 'false'}
        data-photos={hasPhotos ? 'true' : 'false'}
        style={draggable ? { cursor: 'grab' } : undefined}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      />
      {active && (
        <div
          className="sticker-hit"
          data-testid="sticker-hit"
          style={{
            left: `${(active.x / 1080) * 100}%`,
            top: `${(active.y / RATIO_H[doc.ratio]) * 100}%`,
            width: `${(active.w / 1080) * 100}%`,
            height: `${(active.h / RATIO_H[doc.ratio]) * 100}%`,
          }}
        />
      )}
      {doc.showGuides && (
        <div className="guides" data-testid="guides">
          {guide.areas.map((a) => (
            <div
              key={a.label}
              className="guide-box"
              style={{ left: `${a.left}%`, top: `${a.top}%`, right: `${a.right}%`, bottom: `${a.bottom}%` }}
            >
              <span>{a.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
