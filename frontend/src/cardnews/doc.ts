import type { Card, CardStyle, Doc } from './types';
import { DEFAULT_LAYOUT } from './types';
import { getTheme, styleFromTheme } from './themes';
import { generateCards, SAMPLE_TEXT } from './autogen';
import { RATIO_H } from './layout-types';
import { newShapeId, themeShapes } from './shapes';

const STORAGE_KEY = 'cardnews-studio:v1';

export function uid(): string {
  return `c_${Math.random().toString(36).slice(2, 9)}`;
}

/** 스티커·사진용 짧은 id */
export function sid(prefix: 's' | 'p'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 카드 스타일 깊은 복사 — 사진 설정 객체까지 새로 만든다 */
export function cloneStyle(s: CardStyle): CardStyle {
  return { ...s, photo: s.photo ? { ...s.photo } : null };
}

/** 도형 레이어 깊은 복사 — 새 카드에서는 요소 id 를 새로 발급한다 */
function cloneShapesFresh(card: Card) {
  return card.shapes
    ? card.shapes.map((s) => ({ ...s, id: newShapeId() }))
    : undefined;
}

/** 편집 중인 장과 같은 템플릿(레이아웃·폰트·크기·색·배경·어둡기·도형)의 새 장 */
export function blankCardLike(card: Card, role: Card['role'] = 'body'): Card {
  return {
    id: uid(),
    role,
    title: '',
    body: '',
    style: cloneStyle(card.style),
    shapes: cloneShapesFresh(card),
    shapesTouched: card.shapesTouched,
    touched: card.touched ? [...card.touched] : undefined,
  };
}

/**
 * 템플릿을 그대로 유지한 복제본.
 * 글자·스타일·배경 사진과 그 위치·어둡기는 그대로 두고, 스티커·사진만 새 id 로 깊은 복사한다.
 */
export function duplicateCard(card: Card): Card {
  return {
    id: uid(),
    role: card.role,
    title: card.title,
    body: card.body,
    style: cloneStyle(card.style),
    shapes: cloneShapesFresh(card),
    shapesTouched: card.shapesTouched,
    stickers: (card.stickers ?? []).map((s) => ({ ...s, id: sid('s') })),
    photos: (card.photos ?? []).map((p) => ({ ...p, id: sid('p') })),
    touched: card.touched ? [...card.touched] : undefined,
  };
}

export function defaultDoc(): Doc {
  const theme = getTheme('taptap');
  const cards = generateCards(SAMPLE_TEXT, styleFromTheme(theme.id), { autoLayout: true });
  return {
    themeId: theme.id,
    ratio: '4:5',
    cards: cards.length ? cards : [emptyCard(theme.id, 'cover')],
    watermark: { on: true, text: '@your_id', position: 'bottom-left', size: 26, opacity: 0.75, color: null },
    pageNumber: { on: true, position: 'bottom-right', style: 'plain', size: 26 },
    showGuides: false,
    useBrackets: true,
    autoLayout: true,
  };
}

export function emptyCard(themeId: string, role: Card['role']): Card {
  return { id: uid(), role, title: '', body: '', style: styleFromTheme(themeId) };
}

/** 테마 스타일에서 글자가 아닌 항목 — 테마를 다시 골라도 늘 새로 채운다 */
const THEME_EXCLUDED: ReadonlyArray<keyof CardStyle> = ['layout', 'photo'];

export interface ThemeApplyResult {
  doc: Doc;
  /** 테마가 덮어쓰지 않고 그대로 둔 사용자 설정 수(장 × 항목) */
  kept: number;
}

/**
 * 테마를 모든 장에 한 번에 적용한다. — **초안 잡기용**
 *
 * 사용자가 직접 만진 항목(`card.touched`)은 그대로 둔다. 그래서 테마를 다시 골라도
 * 내가 맞춰 둔 글자 크기·폰트·색·정렬이 되돌아가지 않는다.
 * `force` 를 주면 그때만 테마 값으로 전부 새로 채운다(‘테마 처음 상태로’).
 */
export function applyTheme(doc: Doc, themeId: string, force = false): Doc {
  return applyThemeDetailed(doc, themeId, force).doc;
}

export function applyThemeDetailed(doc: Doc, themeId: string, force = false): ThemeApplyResult {
  const fresh = styleFromTheme(themeId);
  const active = getTheme(themeId);
  const H = RATIO_H[doc.ratio];
  let kept = 0;
  const cards = doc.cards.map((c) => {
    const style: CardStyle = { ...fresh };
    if (!force) {
      for (const key of c.touched ?? []) {
        if (THEME_EXCLUDED.includes(key as keyof CardStyle)) continue;
        // 테마 스타일에 없는 항목(자동 맞춤·세로 위치 등)도 사용자가 정한 값이면 그대로 둔다.
        if (!(key in c.style)) continue;
        (style as unknown as Record<string, unknown>)[key] = (c.style as unknown as Record<string, unknown>)[key];
        kept += 1;
      }
    }
    const nextStyle: CardStyle = {
      ...style,
      layout: c.style.layout ?? DEFAULT_LAYOUT,
      photo: c.style.photo,
      // 사진 배경 위에 테마 배경색을 덮어쓰지 않는다
      bgType: c.style.photo ? 'photo' : style.bgType,
    };
    // 도형·테두리 레이어 — 사용자가 직접 만진 카드(shapesTouched)는 빼고 새 테마 장식으로 펼친다.
    const keepShapes = !force && !!c.shapesTouched && c.shapes !== undefined;
    const shapes = keepShapes ? c.shapes : themeShapes(active.deco, nextStyle, H);
    return {
      ...c,
      style: nextStyle,
      shapes,
      // 처음 상태로 되돌리면 ‘내가 만진 항목’ 기록도 함께 지운다
      shapesTouched: force ? undefined : c.shapesTouched,
      touched: force ? undefined : c.touched,
    };
  });
  return { doc: { ...doc, themeId, cards }, kept };
}

/** 옛 저장본(레이아웃·자동 추천 필드 없음)을 지금 스키마로 맞춤 */
export function normalizeDoc(doc: Doc): Doc {
  const theme = getTheme(doc.themeId);
  return {
    ...doc,
    themeId: theme.id,
    autoLayout: doc.autoLayout !== false,
    cards: doc.cards.map((c) => ({
      ...c,
      style: { ...c.style, layout: c.style.layout ?? DEFAULT_LAYOUT },
    })),
  };
}

export function loadDoc(): Doc | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Doc;
    if (!parsed || !Array.isArray(parsed.cards) || !parsed.cards.length) return null;
    return normalizeDoc(parsed);
  } catch {
    return null;
  }
}

export function saveDoc(doc: Doc): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    return true;
  } catch {
    // 사진 data URL 이 커서 저장 공간을 넘기면 조용히 건너뛴다(호출한 쪽이 안내한다)
    return false;
  }
}

export function clearSaved(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

export function moveCard(doc: Doc, index: number, delta: number): Doc {
  const target = index + delta;
  if (target < 0 || target >= doc.cards.length) return doc;
  const cards = doc.cards.slice();
  const [c] = cards.splice(index, 1);
  cards.splice(target, 0, c);
  return { ...doc, cards };
}
