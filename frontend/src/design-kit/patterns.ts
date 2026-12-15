/**
 * 패턴 배경 108종 — 카드뉴스 배경과 모두비 컷 영상 배경이 함께 쓴다.
 *
 * 원본: `downloads/patternming-reels-bg-108/패턴밍_릴스배경_108종/` (1920×1080 PNG)
 * → `public/patterns/{01..18}-{flower|dot|star|stripe|check|heart}.png` 로 이름을
 *   ASCII 로 바꿔 넣었다(한글 NFD/NFC 차이로 GitHub Pages 에서 404 가 나지 않게).
 *
 * 18개 컬러셋 × 6개 패턴 = 108종. 컬러셋 이름은 원본 파일명(`01_더스티블루_초코_꽃.png`)을
 * 그대로 살렸다.
 *
 * 이미지는 `import.meta.env.BASE_URL` 아래 경로를 쓴다 — GitHub Pages 의
 * `/video-editor/` 하위 배포에서도 그대로 찾는다.
 */

const BASE = import.meta.env.BASE_URL || '/';

/** 패턴 무늬 6종 */
export type PatternKind = 'flower' | 'dot' | 'star' | 'stripe' | 'check' | 'heart';

export interface PatternKindDef {
  id: PatternKind;
  name: string;
}

export const PATTERN_KINDS: PatternKindDef[] = [
  { id: 'flower', name: '꽃' },
  { id: 'dot', name: '도트' },
  { id: 'star', name: '별' },
  { id: 'stripe', name: '줄무늬' },
  { id: 'check', name: '체크' },
  { id: 'heart', name: '하트' },
];

export interface PatternColorDef {
  id: string;
  name: string;
}

/** 컬러셋 18종 — 원본 파일명 순서 그대로 */
export const PATTERN_COLORS: PatternColorDef[] = [
  { id: '01', name: '더스티블루·초코' },
  { id: '02', name: '버건디·크림' },
  { id: '03', name: '아이보리·에스프레소' },
  { id: '04', name: '모카·바닐라' },
  { id: '05', name: '밀키라일락·블랙' },
  { id: '06', name: '블러시·로즈' },
  { id: '07', name: '버터·스카이' },
  { id: '08', name: '핑크·코코아' },
  { id: '09', name: '베이비핑크·화이트' },
  { id: '10', name: '아쿠아·캔디핑크' },
  { id: '11', name: '밀크핑크·브라운' },
  { id: '12', name: '민트·차콜' },
  { id: '13', name: '다크초코·핑크' },
  { id: '14', name: '커스터드·초코' },
  { id: '15', name: '크림·연두' },
  { id: '16', name: '화이트·아쿠아' },
  { id: '17', name: '화이트·연회색' },
  { id: '18', name: '말차크림·밀키허니' },
];

export interface PatternItem {
  /** `01-flower` — 파일 이름과 같다(저장본에 이 id 만 남겨도 다시 찾을 수 있다) */
  id: string;
  colorId: string;
  colorName: string;
  patternId: PatternKind;
  patternName: string;
  /** 실제 이미지 경로(`/video-editor/patterns/01-flower.png`) — 1920×1080 원본 */
  src: string;
  /**
   * 그리드 썸네일(320×180 JPEG). 108장을 한 화면에 늘어놓으므로 원본(장당 약 94KB,
   * 디코드하면 8MB)을 그대로 쓰면 브라우저가 버티지 못한다 — 썸네일로만 보여 주고
   * 실제 배경은 고른 뒤에 원본을 올린다.
   */
  thumb: string;
}

function buildPatterns(): PatternItem[] {
  const list: PatternItem[] = [];
  for (const color of PATTERN_COLORS) {
    for (const kind of PATTERN_KINDS) {
      const id = `${color.id}-${kind.id}`;
      list.push({
        id,
        colorId: color.id,
        colorName: color.name,
        patternId: kind.id,
        patternName: kind.name,
        src: `${BASE}patterns/${id}.png`,
        thumb: `${BASE}patterns/thumbs/${id}.jpg`,
      });
    }
  }
  return list;
}

/** 108종 전체 — 컬러셋 순서 → 무늬 순서 */
export const PATTERNS: PatternItem[] = buildPatterns();

/** `patterns/` 아래를 가리키는 경로인지 — 저장본의 사진 배경이 패턴인지 판별할 때 쓴다. */
export function isPatternSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  return src.includes('/patterns/') || src.startsWith('patterns/');
}

export function patternById(id: string | null | undefined): PatternItem | null {
  if (!id) return null;
  return PATTERNS.find((p) => p.id === id) ?? null;
}

/** 저장된 src 로 패턴을 찾는다(옛 저장본·직접 넣은 문서 호환). */
export function patternBySrc(src: string | null | undefined): PatternItem | null {
  if (!src) return null;
  const file = src.split('/').pop() ?? '';
  const id = file.replace(/\.(png|svg)$/i, '');
  return patternById(id);
}

/* ------------------------------------------------------------ 텍스트 화면 배경
 *
 * 2026-12-15 보라님이 보낸 크로플(VLLO) '텍스트 화면' 스크린샷(IMG_2789)을 그대로
 * 옮긴 배경 17종. 원본은 108종처럼 완성된 그림이 아니라 **무늬 자체**가 디자인이라
 * `public/patterns/screen/{id}.svg` 로 직접 그렸다(용량 72KB · 배율 손실 없음).
 * 그리는 방식은 108종과 같다 — 문자열 src 만 저장하고 캔버스에 cover 로 깐다.
 */

export type ScreenPatternGroup = 'dark' | 'grid' | 'dot' | 'gingham' | 'stripe' | 'fade';

export interface ScreenPatternGroupDef {
  id: ScreenPatternGroup;
  name: string;
}

export const SCREEN_PATTERN_GROUPS: ScreenPatternGroupDef[] = [
  { id: 'grid', name: '모눈' },
  { id: 'dot', name: '도트' },
  { id: 'gingham', name: '깅엄' },
  { id: 'dark', name: '다크' },
  { id: 'stripe', name: '줄무늬' },
  { id: 'fade', name: '그라데이션' },
];

export interface ScreenPatternItem {
  /** `screen-dark-dot` — 파일 이름과 같다(저장본에 src 만 남아도 다시 찾는다) */
  id: string;
  name: string;
  group: ScreenPatternGroup;
  groupName: string;
  /** `/video-editor/patterns/screen/dark-dot.svg` — 1920×1080 */
  src: string;
  /** SVG 는 장당 수 KB 라 썸네일을 따로 두지 않고 같은 파일을 쓴다. */
  thumb: string;
  /** 바탕이 어두워 흰 글자가 잘 읽히는 배경 */
  dark: boolean;
}

interface ScreenPatternDef {
  /** 파일 이름 — `patterns/screen/{file}.svg` */
  file: string;
  name: string;
  group: ScreenPatternGroup;
  dark?: boolean;
}

/** 화면 배경 17종 — 무늬(그룹) 순서 그대로 */
const SCREEN_PATTERN_DEFS: ScreenPatternDef[] = [
  { file: 'grid-white', name: '화이트 모눈', group: 'grid' },
  { file: 'grid-ivory', name: '아이보리 모눈', group: 'grid' },
  { file: 'grid-gray', name: '연회색 모눈', group: 'grid' },
  { file: 'grid-sage', name: '세이지 모눈', group: 'grid' },
  { file: 'dot-white', name: '화이트 도트', group: 'dot' },
  { file: 'dot-pink', name: '핑크 도트', group: 'dot' },
  { file: 'dot-mint', name: '민트 도트', group: 'dot' },
  { file: 'gingham-sage', name: '세이지 깅엄', group: 'gingham' },
  { file: 'gingham-blue', name: '스카이 깅엄', group: 'gingham' },
  { file: 'gingham-pink', name: '핑크 깅엄', group: 'gingham' },
  { file: 'dark-dot', name: '다크 도트', group: 'dark', dark: true },
  { file: 'dark-grid', name: '다크 모눈', group: 'dark', dark: true },
  { file: 'stripe-cream', name: '크림 줄무늬', group: 'stripe' },
  { file: 'stripe-sky', name: '스카이 줄무늬', group: 'stripe' },
  { file: 'fade-cream', name: '크림 그라데이션', group: 'fade' },
  { file: 'fade-lavender', name: '라벤더 그라데이션', group: 'fade' },
  { file: 'fade-mint', name: '민트 그라데이션', group: 'fade' },
];

function buildScreenPatterns(): ScreenPatternItem[] {
  return SCREEN_PATTERN_DEFS.map((def) => {
    const src = `${BASE}patterns/screen/${def.file}.svg`;
    return {
      id: `screen-${def.file}`,
      name: def.name,
      group: def.group,
      groupName: SCREEN_PATTERN_GROUPS.find((g) => g.id === def.group)?.name ?? '화면',
      src,
      thumb: src,
      dark: Boolean(def.dark),
    };
  });
}

/** 텍스트 화면 배경 17종 — 108종 패턴과 별도 목록(패널에서 탭이 나뉜다) */
export const SCREEN_PATTERNS: ScreenPatternItem[] = buildScreenPatterns();

export function screenPatternsOf(group: ScreenPatternGroup | 'all'): ScreenPatternItem[] {
  return group === 'all' ? SCREEN_PATTERNS : SCREEN_PATTERNS.filter((p) => p.group === group);
}

export function screenPatternById(id: string | null | undefined): ScreenPatternItem | null {
  if (!id) return null;
  return SCREEN_PATTERNS.find((p) => p.id === id) ?? null;
}

/** 저장된 src 로 화면 배경을 찾는다 — 파일 이름(`screen-…`)으로 맞춘다. */
export function screenPatternBySrc(src: string | null | undefined): ScreenPatternItem | null {
  if (!src) return null;
  const file = (src.split('/').pop() ?? '').replace(/\.(svg|png)$/i, '');
  return screenPatternById(`screen-${file}`);
}

/** 이 src 가 화면 배경(텍스트 화면)인지 */
export function isScreenPatternSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  return src.includes('/patterns/screen/');
}

/** 108종 패턴이든 화면 배경이든 — 배경 src 전체에서 이름을 찾는다. */
export function patternLabelOf(src: string | null | undefined): string | null {
  const pat = patternBySrc(src);
  if (pat) return `${pat.colorName} · ${pat.patternName}`;
  const screen = screenPatternBySrc(src);
  if (screen) return `${screen.name} (텍스트 화면)`;
  return null;
}

export function patternsOf(kind: PatternKind | 'all'): PatternItem[] {
  return kind === 'all' ? PATTERNS : PATTERNS.filter((p) => p.patternId === kind);
}

/* ------------------------------------------------------------ 이미지 로더 */

/**
 * 미리보기·내보내기는 캔버스에 곧바로 그리므로 **이미 로드된 이미지**만 쓸 수 있다.
 * 그래서 로더를 하나 두고, 로드가 끝나면 구독자(미리보기)에게 알린다 —
 * 패턴을 고른 직후 화면이 비어 보이지 않게.
 */
const cache = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();
const listeners = new Set<() => void>();

function notifyLoaded(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* 구독자 하나가 죽어도 나머지는 계속 */
    }
  });
}

export function getPatternImage(src: string | null | undefined): HTMLImageElement | null {
  if (!src) return null;
  const img = cache.get(src);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export function preloadPatternImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const hit = cache.get(src);
  if (hit && hit.complete && hit.naturalWidth > 0) return Promise.resolve(hit);
  const inflight = pending.get(src);
  if (inflight) return inflight;
  const task = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      cache.set(src, img);
      pending.delete(src);
      resolve(img);
      notifyLoaded();
    };
    img.onerror = () => {
      pending.delete(src);
      resolve(null);
    };
    img.src = src;
  });
  pending.set(src, task);
  return task;
}

/** 패턴 이미지가 하나 로드될 때마다 불린다 — 미리보기를 다시 그리는 데 쓴다. */
export function subscribePatternLoaded(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 여러 장(예: 내보내기 전)을 한 번에 기다린다. 실패한 것은 null 로 넘어간다. */
export async function preloadPatterns(srcs: Array<string | null | undefined>): Promise<void> {
  await Promise.all(srcs.map((src) => preloadPatternImage(src).catch(() => null)));
}
