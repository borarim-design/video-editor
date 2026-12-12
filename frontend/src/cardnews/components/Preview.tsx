import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doc } from '../types';
import { drawLayout } from '../render';
import { layoutFor, prepareAssets } from '../export';
import { RATIO_H, safeGuide } from '../layout';
import type { CardLayout } from '../layout';
import { photoStickersFrom } from '../widgets';
import { getStickerImage, stickerHitTest, subscribeStickerImageLoaded } from '../../design-kit/stickers';

type DragState =
  | { kind: 'sticker'; id: string; dx: number; dy: number; w: number; h: number }
  | { kind: 'photo'; id: string; dx: number; dy: number; w: number; h: number };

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
}: {
  doc: Doc;
  index: number;
  onStickerMove?: (id: string, x: number, y: number) => void;
  onPhotoMove?: (id: string, x: number, y: number) => void;
  /** 글자가 카드 밖으로 넘치는지 — 고른 크기가 너무 클 때 패널이 알려 준다 */
  onOverflow?: (overflow: boolean) => void;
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
  }, [doc, index, onOverflow]);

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
      }
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const lay = layoutRef.current;
    if (!drag || !lay) return;
    const p = toCanvas(e);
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
  const draggable = (hasStickers && !!onStickerMove) || (hasPhotos && !!onPhotoMove);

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
