import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doc } from '../types';
import { drawLayout } from '../render';
import { layoutFor, prepareAssets } from '../export';
import { RATIO_H, safeGuide } from '../layout';
import type { CardLayout } from '../layout';

/**
 * 미리보기 캔버스.
 * 말풍선 스티커가 있으면 캔버스를 손가락/마우스로 끌어 그 자리에서 옮길 수 있다.
 * (좌표는 캔버스 논리 픽셀 1080×H 기준 → %로 환산해 상위에 넘긴다)
 */
export function Preview({
  doc,
  index,
  onStickerMove,
}: {
  doc: Doc;
  index: number;
  onStickerMove?: (id: string, x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<CardLayout | null>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setActive(null);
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
    };
    draw();
    void prepareAssets(doc)
      .then(() => {
        if (!cancelled) draw();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [doc, index]);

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
    if (!lay || !onStickerMove || !lay.stickers.length) return;
    const p = toCanvas(e);
    // 위에 그려진 스티커부터 (역순) 히트 테스트 — 회전은 대략 bbox로 본다
    for (let i = lay.stickers.length - 1; i >= 0; i -= 1) {
      const s = lay.stickers[i];
      const b = s.bubble;
      const side = b.tail?.side ?? 'bottom';
      const tailLen = b.tail ? b.tail.h : 0;
      const ex = 10 + (b.pad ?? 0) + (side === 'left' || side === 'right' ? tailLen : 0);
      const ey = 10 + (b.pad ?? 0) + (side === 'top' || side === 'bottom' ? tailLen : 0);
      if (p.x >= b.x - ex && p.x <= b.x + b.w + ex && p.y >= b.y - ey && p.y <= b.y + b.h + ey) {
        dragRef.current = { id: s.id, dx: p.x - (b.x + b.w / 2), dy: p.y - (b.y + b.h / 2) };
        setActive({ x: b.x, y: b.y, w: b.w, h: b.h });
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const lay = layoutRef.current;
    if (!drag || !lay || !onStickerMove) return;
    const p = toCanvas(e);
    const cx = p.x - drag.dx;
    const cy = p.y - drag.dy;
    const bx = Math.max(0, Math.min(100, (cx / lay.w) * 100));
    const by = Math.max(0, Math.min(100, (cy / lay.h) * 100));
    onStickerMove(drag.id, bx, by);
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

  return (
    <div className="card-frame" data-testid="card-frame">
      <canvas
        ref={canvasRef}
        data-testid="card-preview-canvas"
        data-ready={ready ? 'true' : 'false'}
        data-stickers={hasStickers ? 'true' : 'false'}
        style={hasStickers ? { cursor: 'grab' } : undefined}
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
