import type { CardShape, Deco, ShapeKind, ThemeStyle } from './types';
import { CANVAS_W, type EllipseShape, type RectShape } from './layout-types';

/**
 * 카드뉴스 도형·테두리 레이어.
 *
 * 테마의 장식(deco)은 통째로 그리지 않고 개별 `CardShape`(선·테두리·점·박스)로
 * 펼쳐서 카드에 올린다. 사용자는 캔버스나 목록에서 요소 하나만 골라 지우거나
 * 옮기고, 색·두께를 바꾸고, 새 도형을 더할 수 있다 — 파워포인트 도형처럼.
 *
 * 좌표는 캔버스 대비 %(x·w 는 1080 기준, y·h 는 현재 비율 높이 기준)라서
 * 비율을 바꿔도 같은 자리에 남는다.
 */

const W = CANVAS_W;

/** px(@1080 폭) → 가로 % */
function xp(px: number): number {
  return Math.round((px / W) * 10000) / 100;
}
/** px(현재 높이 H 기준) → 세로 % */
function yp(px: number, H: number): number {
  return Math.round((px / H) * 10000) / 100;
}

let seq = 0;
export function newShapeId(): string {
  seq += 1;
  return `sh_${Math.random().toString(36).slice(2, 8)}${seq.toString(36)}`;
}

/** 테마 장식 하나를 개별 도형 요소들로 펼친다. ids 는 deco별로 고정적이라 새로고침에도 선택이 유지된다. */
export function themeShapes(deco: Deco, st: ThemeStyle, H: number): CardShape[] {
  const out: CardShape[] = [];
  const push = (id: string, name: string, kind: ShapeKind, g: Omit<CardShape, 'id' | 'name' | 'kind' | 'from'>) => {
    out.push({ id: `th-${deco}-${id}`, name, kind, from: 'theme', ...g });
  };

  switch (deco) {
    case 'browser': {
      // 창 전체 테두리 — 얇은 선
      push('frame', '브라우저 창 테두리', 'rect', {
        x: xp(30),
        y: yp(30, H),
        w: xp(W - 60),
        h: yp(H - 60, H),
        r: 32,
        fill: null,
        stroke: '#111111',
        strokeWidth: 3,
        opacity: 0.55,
      });
      // 상단 바 (둥근 윗 모서리 + 아래 채움)
      push('bar', '브라우저 상단 바', 'rect', {
        x: xp(30),
        y: yp(30, H),
        w: xp(W - 60),
        h: yp(56, H),
        r: 28,
        fill: '#FCFCFA',
        opacity: 0.96,
      });
      push('bar-fill', '상단 바 아래 채움', 'rect', {
        x: xp(30),
        y: yp(62, H),
        w: xp(W - 60),
        h: yp(24, H),
        r: 0,
        fill: '#FCFCFA',
        opacity: 0.96,
      });
      push('bar-line', '브라우저 구분선', 'rect', {
        x: xp(30),
        y: yp(86, H),
        w: xp(W - 60),
        h: yp(2, H),
        r: 0,
        fill: '#111111',
        opacity: 0.14,
      });
      push('dot-red', '브라우저 빨간 점', 'ellipse', {
        x: xp(70),
        y: yp(53, H),
        w: xp(12),
        h: yp(12, H),
        fill: '#FF6058',
      });
      push('dot-yellow', '브라우저 노란 점', 'ellipse', {
        x: xp(96),
        y: yp(53, H),
        w: xp(12),
        h: yp(12, H),
        fill: '#FFBD2E',
      });
      push('dot-green', '브라우저 초록 점', 'ellipse', {
        x: xp(122),
        y: yp(53, H),
        w: xp(12),
        h: yp(12, H),
        fill: '#28C840',
      });
      push('address', '브라우저 주소창', 'rect', {
        x: xp(W / 2 - 160),
        y: yp(48, H),
        w: xp(320),
        h: yp(22, H),
        r: 11,
        fill: '#E9E9E4',
      });
      break;
    }
    case 'pixel': {
      // 4면 테두리를 각각 따로 — 옆면 하나만 빼는 식으로 고칠 수 있다
      const t = 12;
      push('top', '윗 테두리', 'rect', {
        x: xp(20),
        y: yp(20, H),
        w: xp(W - 40),
        h: yp(t, H),
        r: 0,
        fill: '#1A1A1A',
      });
      push('bottom', '아래 테두리', 'rect', {
        x: xp(20),
        y: yp(H - 20 - t, H),
        w: xp(W - 40),
        h: yp(t, H),
        r: 0,
        fill: '#1A1A1A',
      });
      push('left', '왼쪽 테두리', 'rect', {
        x: xp(20),
        y: yp(20, H),
        w: xp(t),
        h: yp(H - 40, H),
        r: 0,
        fill: '#1A1A1A',
      });
      push('right', '오른쪽 테두리', 'rect', {
        x: xp(W - 20 - t),
        y: yp(20, H),
        w: xp(t),
        h: yp(H - 40, H),
        r: 0,
        fill: '#1A1A1A',
      });
      const sq = 22;
      const corners: Array<[string, string, number, number]> = [
        ['c1', '모서리 ■ 1', 20, 20],
        ['c2', '모서리 ■ 2', W - 20 - sq, 20],
        ['c3', '모서리 ■ 3', 20, H - 20 - sq],
        ['c4', '모서리 ■ 4', W - 20 - sq, H - 20 - sq],
      ];
      for (const [id, name, px, py] of corners) {
        push(id, name, 'rect', {
          x: xp(px),
          y: yp(py, H),
          w: xp(sq),
          h: yp(sq, H),
          r: 0,
          fill: '#1A1A1A',
        });
      }
      break;
    }
    case 'rule': {
      const padX = st.paddingX;
      const by = Math.round(H * 0.11);
      push('bar', '포인트 바', 'rect', {
        x: xp(padX),
        y: yp(by - 56, H),
        w: xp(72),
        h: yp(6, H),
        r: 3,
        fill: st.textColor,
      });
      push('line', '구분선', 'rect', {
        x: xp(padX),
        y: yp(by - 26, H),
        w: xp(W - padX * 2),
        h: yp(1, H),
        r: 0,
        fill: st.textColor,
        opacity: 0.16,
      });
      break;
    }
    case 'bar': {
      const padX = st.paddingX;
      const bx = padX + 30;
      const by = Math.round(H * 0.115);
      const bottomPad = Math.round(H * 0.14);
      push('side', '좌측 세로선', 'rect', {
        x: xp(bx - 30),
        y: yp(by, H),
        w: xp(8),
        h: yp(H - by - bottomPad, H),
        r: 4,
        fill: st.accent,
      });
      push('top-line', '상단 가는선', 'rect', {
        x: xp(bx),
        y: yp(by - 48, H),
        w: xp(W - bx * 2),
        h: yp(1, H),
        r: 0,
        fill: '#FFFFFF',
        opacity: 0.18,
      });
      break;
    }
    case 'frame': {
      push('frame', '외곽 프레임', 'rect', {
        x: xp(28),
        y: yp(28, H),
        w: xp(W - 56),
        h: yp(H - 56, H),
        r: 24,
        fill: null,
        stroke: st.textColor,
        strokeWidth: 4,
      });
      break;
    }
    // blob(파스텔)은 쓰지 않는다 · mint 는 진행 바만 레이아웃이 그린다 · none 은 장식 없음
    default:
      break;
  }
  return out;
}

export type ShapeTemplate = 'outline4' | 'box' | 'fillrect' | 'hlbox' | 'hline' | 'vline' | 'ellipse';

export const SHAPE_TEMPLATES: Array<{ id: ShapeTemplate; label: string }> = [
  { id: 'outline4', label: '▢ 4면 외곽선' },
  { id: 'box', label: '□ 사각 테두리' },
  { id: 'fillrect', label: '■ 채운 사각형' },
  { id: 'hlbox', label: '▬ 강조 네모박스' },
  { id: 'hline', label: '─ 가로선' },
  { id: 'vline', label: '│ 세로선' },
  { id: 'ellipse', label: '○ 타원' },
];

export const SHAPE_TEMPLATE_LABEL: Record<ShapeTemplate, string> = {
  outline4: '4면 외곽선',
  box: '사각 테두리',
  fillrect: '채운 사각형',
  hlbox: '강조 네모박스',
  hline: '가로선',
  vline: '세로선',
  ellipse: '타원',
};

/** 새 도형 추가용 템플릿 — 카드 스타일의 글자색/포인트 색과 현재 비율 높이를 쓴다. */
export function templateShapes(template: ShapeTemplate, st: ThemeStyle, H: number): CardShape[] {
  const mk = (name: string, kind: ShapeKind, g: Omit<CardShape, 'id' | 'name' | 'kind' | 'from'>): CardShape => ({
    id: newShapeId(),
    name,
    kind,
    from: 'user',
    ...g,
  });
  const lineThick = 5;
  switch (template) {
    case 'outline4': {
      const insetX = 3;
      const insetY = 3;
      const tx = xp(lineThick);
      const ty = yp(lineThick, H);
      return [
        mk('윗 테두리', 'rect', { x: insetX, y: insetY, w: 100 - insetX * 2, h: ty, r: 0, fill: st.textColor }),
        mk('아래 테두리', 'rect', { x: insetX, y: 100 - insetY - ty, w: 100 - insetX * 2, h: ty, r: 0, fill: st.textColor }),
        mk('왼쪽 테두리', 'rect', { x: insetX, y: insetY, w: tx, h: 100 - insetY * 2, r: 0, fill: st.textColor }),
        mk('오른쪽 테두리', 'rect', { x: 100 - insetX - tx, y: insetY, w: tx, h: 100 - insetY * 2, r: 0, fill: st.textColor }),
      ];
    }
    case 'box':
      return [
        mk('사각 테두리', 'rect', {
          x: 8,
          y: 8,
          w: 84,
          h: 84,
          r: 24,
          fill: null,
          stroke: st.textColor,
          strokeWidth: 4,
        }),
      ];
    case 'fillrect':
      return [mk('채운 사각형', 'rect', { x: 20, y: 40, w: 60, h: 14, r: 0, fill: st.accent })];
    case 'hlbox':
      return [mk('강조 네모박스', 'rect', { x: 18, y: 42, w: 64, h: 14, r: 0, fill: st.accent })];
    case 'hline':
      return [mk('가로선', 'rect', { x: 10, y: 50, w: 80, h: yp(lineThick, H), r: 0, fill: st.textColor })];
    case 'vline':
      return [mk('세로선', 'rect', { x: 50, y: 10, w: xp(lineThick), h: 80, r: 0, fill: st.textColor })];
    case 'ellipse':
      return [mk('타원', 'ellipse', { x: 35, y: 38, w: 30, h: 24, fill: st.accent })];
    default:
      return [];
  }
}

/** 도형 % 좌표 → 실제 캔버스 px 박스 (히트 테스트·선택 표시용) */
export function shapeBoxPx(s: CardShape, Wpx: number, Hpx: number): { x: number; y: number; w: number; h: number } {
  return {
    x: (s.x / 100) * Wpx,
    y: (s.y / 100) * Hpx,
    w: (s.w / 100) * Wpx,
    h: (s.h / 100) * Hpx,
  };
}

/** CardShape 목록 → 렌더러가 그리는 사각형/타원 목록 */
export function shapesToDrawables(
  shapes: CardShape[],
  Wpx: number,
  Hpx: number,
): { rects: RectShape[]; ellipses: EllipseShape[] } {
  const rects: RectShape[] = [];
  const ellipses: EllipseShape[] = [];
  for (const s of shapes) {
    const b = shapeBoxPx(s, Wpx, Hpx);
    if (!(b.w > 0) || !(b.h > 0)) continue;
    if (s.kind === 'ellipse') {
      ellipses.push({
        x: b.x + b.w / 2,
        y: b.y + b.h / 2,
        rx: b.w / 2,
        ry: b.h / 2,
        fill: s.fill ?? '',
        stroke: s.stroke ?? undefined,
        lw: s.strokeWidth ?? 3,
        opacity: s.opacity,
      });
    } else {
      rects.push({
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        r: s.r ?? 0,
        fill: s.fill ?? undefined,
        stroke: s.stroke ?? undefined,
        lw: s.strokeWidth ?? 3,
        opacity: s.opacity,
      });
    }
  }
  return { rects, ellipses };
}

/** 요소 목록에 붙는 짧은 설명 — 예: '가로선 · #111111' */
export function shapeMeta(s: CardShape): string {
  const color = s.fill || s.stroke || '';
  const kind = s.kind === 'ellipse' ? '타원' : s.h < 1.2 ? '가로선' : s.w < 1.2 ? '세로선' : '사각형';
  return color ? `${kind} · ${color}` : kind;
}

/** 도형을 복사할 때 새 id 로 — 위치를 살짝 비켜 둔다 */
export function cloneShape(s: CardShape, offset = 0): CardShape {
  return {
    ...s,
    id: newShapeId(),
    from: 'user',
    x: Math.max(0, Math.min(100, Math.round((s.x + offset) * 10) / 10)),
    y: Math.max(0, Math.min(100, Math.round((s.y + offset) * 10) / 10)),
  };
}
