import type { FontFamily, SubtitleStyle } from '../types';
import { FONT_CATALOG } from './font-catalog';

/** 로드된 폰트 패밀리 목록(전역) */
export const FONT_REGISTRY: FontFamily[] = [];

export interface FontDef {
  id: string;
  name: string;
  family: string;
  category: string;
  description: string;
  sample: string;
  defaultWeight: string;
  weights: string[];
  files: Record<string, string>;
}

/** 폰트 id 또는 패밀리 이름 → 카탈로그 항목 (FontDef 와 같은 모양) */
export function resolveWeight(familyId: string, weight: string): string {
  const family = FONT_REGISTRY.find((f) => f.id === familyId) ?? FONT_CATALOG.find((f) => f.id === familyId);
  if (!family) return 'regular';
  if (family.weights.includes(weight)) return weight;
  return family.defaultWeight;
}

/** Canvas에서 쓸 CSS font-family 이름. 굵기 파일을 각각 별도 패밀리로 등록해
 *  파일마다 다른 패밀리 이름을 쓰도록 한다(브라우저 합성 볼드 방지). */
export function fontFamilyName(fontId: string, weight: string): string {
  return `VE_${fontId}_${resolveWeight(fontId, weight)}`;
}

export function fontFamilyForStyle(style: SubtitleStyle): string {
  return fontFamilyName(style.font, style.weight);
}

/**
 * 정적으로 번들된 폰트를 @font-face 로 등록한다(서버 호출 없음).
 *
 * 폰트 20개 파일은 합쳐 40MB 가 넘는다 — 아이폰에서 한 번에 받으면 첫 화면이
 * 오래 걸리므로, 처음에는 기본 폰트(프리텐다드)와 후킹 타이틀용 몇 개만
 * 받고 나머지는 그 폰트를 고를 때 `ensureFont` 로 하나씩 받는다.
 */
const CORE_FONTS = ['pretendard', 'gmarket', 'blackhan', 'nanummyeongjo', 'dohyeon'];

let loading: Promise<FontFamily[]> | null = null;
const loadingFamilies = new Map<string, Promise<void>>();

function loadFamily(family: FontFamily, onlyWeight?: string): Promise<void> {
  // Node(엔진 회귀 테스트·SSR)에는 FontFace 가 없다 — 조용히 건너뛴다.
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return Promise.resolve();
  const key = `${family.id}:${onlyWeight ?? '*'}`;
  const cached = loadingFamilies.get(key);
  if (cached) return cached;
  const job = (async () => {
    const jobs: Promise<unknown>[] = [];
    Object.entries(family.files).forEach(([weight, url]) => {
      if (onlyWeight && weight !== onlyWeight) return;
      // 캔버스는 굵기마다 다른 패밀리 이름(VE_*)을 쓰고,
      // 화면(CSS)은 실제 패밀리 이름을 쓴다 — 같은 파일을 두 이름으로 등록한다.
      const faces = [
        new FontFace(fontFamilyName(family.id, weight), `url(${url})`, {
          weight: '400',
          style: 'normal',
          display: 'swap',
        }),
        new FontFace(family.family, `url(${url})`, {
          weight: String(weightNumber(weight)),
          style: 'normal',
          display: 'swap',
        }),
      ];
      for (const face of faces) {
        jobs.push(
          face
            .load()
            .then((loaded) => {
              document.fonts.add(loaded);
            })
            .catch(() => undefined),
        );
      }
    });
    await Promise.all(jobs);
  })();
  loadingFamilies.set(key, job);
  return job;
}

/** 그 폰트를 지금 불러온다(글꼴을 고른 순간). */
export async function ensureFont(fontId: string, weight = 'regular'): Promise<void> {
  const family = FONT_CATALOG.find((f) => f.id === fontId);
  if (!family) return;
  const resolved = resolveWeight(fontId, weight);
  await Promise.all([loadFamily(family, resolved), loadFamily(family, family.defaultWeight)]);
}

export function ensureFontsLoaded(): Promise<FontFamily[]> {
  if (loading) return loading;
  loading = (async () => {
    const fonts = FONT_CATALOG;
    if (FONT_REGISTRY.length === 0) FONT_REGISTRY.push(...fonts);
    if (typeof document === 'undefined' || typeof FontFace === 'undefined') return fonts;
    const core = fonts.filter((family) => CORE_FONTS.includes(family.id));
    await Promise.all(core.map((family) => loadFamily(family)));
    return fonts;
  })();
  return loading;
}

export async function waitForFont(family: string, sizePx = 64): Promise<void> {
  try {
    await document.fonts.load(`400 ${sizePx}px "${family}"`, '가나다 ABC 123');
  } catch {
    /* 폰트가 없어도 미리보기는 계속 */
  }
}

/* ---------------------------------------------------------------- 카드뉴스 호환 API
 *
 * 카드뉴스 스튜디오는 저장본에 **패밀리 이름**(`Pretendard`, `Gmarket Sans` …)을,
 * 모두비 컷은 **폰트 id**(`pretendard`, `gmarket` …)를 쓴다. 같은 카탈로그 하나를
 * 양쪽이 함께 쓰도록 이름↔id 변환과 숫자 굵기 해석을 여기서 맡는다.
 */

/** 숫자 굵기 ↔ 굵기 이름 */
const WEIGHT_NAMES: Record<number, string> = {
  300: 'light',
  400: 'regular',
  500: 'medium',
  600: 'semibold',
  700: 'bold',
  800: 'extrabold',
  900: 'black',
};

/** 이름 → 숫자 (모르면 400) */
export function weightNumber(weight: string | number | undefined): number {
  if (typeof weight === 'number') return weight;
  if (!weight) return 400;
  const hit = Object.entries(WEIGHT_NAMES).find(([, name]) => name === weight);
  if (hit) return Number(hit[0]);
  const n = Number(weight);
  return Number.isFinite(n) ? n : 400;
}

/** 폰트 id 또는 패밀리 이름 → id */
export function normalizeFontId(familyOrId: string): string {
  const raw = (familyOrId ?? '').trim();
  if (!raw) return 'pretendard';
  const byId = FONT_CATALOG.find((f) => f.id === raw);
  if (byId) return byId.id;
  const lower = raw.toLowerCase();
  const byFamily = FONT_CATALOG.find((f) => f.family.toLowerCase() === lower);
  if (byFamily) return byFamily.id;
  const byName = FONT_CATALOG.find((f) => f.name === raw);
  return byName?.id ?? 'pretendard';
}

/** 폰트 id 또는 패밀리 이름 → 카탈로그 항목 */
export function fontDef(familyOrId: string): FontFamily {
  const id = normalizeFontId(familyOrId);
  return FONT_CATALOG.find((f) => f.id === id) ?? FONT_CATALOG[0];
}

/** 그 폰트가 실제 가진 굵기(숫자) */
export function availableWeights(familyOrId: string): number[] {
  return fontDef(familyOrId).weights.map((w) => weightNumber(w));
}

/** 가장 가까운 실제 굵기 */
export function nearestWeight(familyOrId: string, weight: number): number {
  const ws = availableWeights(familyOrId);
  if (!ws.length) return 400;
  if (ws.includes(weight)) return weight;
  return ws.reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a), ws[0]);
}

/** 카드뉴스·모두비 컷 공용 canvas 폰트 문자열 */
export function cssFont(familyOrId: string, weight: number | string, size: number): string {
  const id = normalizeFontId(familyOrId);
  const name = resolveWeight(id, WEIGHT_NAMES[weightNumber(weight)] ?? String(weight));
  return `400 ${size}px "${fontFamilyName(id, name)}", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
}

/** 여러 family/weight 를 한 번에 로드한다(카드뉴스 export 전 준비). */
export async function ensureFontsFor(pairs: Array<{ family: string; weight: number | string }>): Promise<void> {
  await Promise.all(pairs.map((p) => ensureFont(normalizeFontId(p.family), WEIGHT_NAMES[weightNumber(p.weight)])));
}

/** 카드뉴스 화면에 보여줄 폰트 목록 (패밀리 이름 기준) */
export const FONTS = FONT_CATALOG.map((f) => ({
  key: f.id,
  label: f.name,
  family: f.family,
  weights: f.weights.map((w) => weightNumber(w)),
  note: f.description,
}));

export const DEFAULT_FAMILY = 'Pretendard';
