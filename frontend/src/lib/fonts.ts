import type { FontFamily, SubtitleStyle } from '../types';
import { FONT_CATALOG } from './font-catalog';

/** 로드된 폰트 패밀리 목록(전역) */
export const FONT_REGISTRY: FontFamily[] = [];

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
      const face = new FontFace(fontFamilyName(family.id, weight), `url(${url})`, {
        weight: '400',
        style: 'normal',
        display: 'swap',
      });
      jobs.push(
        face
          .load()
          .then((loaded) => {
            document.fonts.add(loaded);
          })
          .catch(() => undefined),
      );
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
