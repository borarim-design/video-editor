/**
 * 카드뉴스 모드의 폰트 API — 실제 카탈로그·로더는 단일 디자인 루트
 * (`src/design-kit/fonts.ts`)에 있다. 카드뉴스는 저장본에 패밀리 이름을 쓰므로
 * 여기서 이름↔id 변환만 감싼다.
 */
import {
  DEFAULT_FAMILY,
  FONTS,
  availableWeights,
  cssFont,
  ensureFont as ensureFontById,
  ensureFontsFor as ensureFontsForCatalog,
  fontDef,
  nearestWeight,
  normalizeFontId,
  weightNumber,
  type FontDef,
} from '../design-kit/fonts';

export type { FontDef };
export { FONTS, DEFAULT_FAMILY, fontDef, availableWeights, nearestWeight, cssFont };

const WEIGHT_NAMES: Record<number, string> = {
  300: 'light',
  400: 'regular',
  500: 'medium',
  600: 'semibold',
  700: 'bold',
  800: 'extrabold',
  900: 'black',
};

/** Canvas 에 글자를 그리기 전에 실제 폰트가 로드됐는지 보장한다. */
export function ensureFont(family: string, weight: number): Promise<void> {
  const id = normalizeFontId(family);
  const name = WEIGHT_NAMES[nearestWeight(id, weightNumber(weight))] ?? 'regular';
  return ensureFontById(id, name);
}

export async function ensureFontsFor(pairs: Array<{ family: string; weight: number }>): Promise<void> {
  await ensureFontsForCatalog(pairs);
}
