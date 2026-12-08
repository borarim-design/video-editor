/**
 * 캡컷 레시피 프리셋을 `TextDoc` 에 얹는 헬퍼.
 *
 * 자막 시트(새 타이틀을 얹을 때)와 빠른 툴바(이미 얹은 타이틀 스타일만 바꿀 때)가
 * 같은 규칙을 쓰도록 한곳에 모았다. 장식은 `hookStyle` 에 그대로 남겨서 저장한
 * 프로젝트를 다시 열어도 태그·줄 배치가 살아난다.
 */
import type { TextDoc } from '../engine/timeline';
import type { HookTitle } from '../types';
import { FONT_CATALOG } from './font-catalog';
import { ensureFont } from './fonts';
import {
  COLOR_CHIPS,
  DEFAULT_DECOR,
  DEFAULT_HOOK,
  type ColorChipDef,
  type HookPresetDef,
} from './presets';

/** 프리셋이 쓰는 폰트를 미리 불러온다(줄별·태그 폰트 포함) */
export function preloadPresetFonts(def: HookPresetDef): void {
  const ids = new Set<string>();
  if (def.style.font) ids.add(def.style.font);
  def.style.decor?.lineFonts?.forEach((id) => ids.add(id));
  if (def.style.decor?.tag?.font) ids.add(def.style.decor.tag.font);
  ids.forEach((id) => {
    const family = FONT_CATALOG.find((f) => f.id === id);
    void ensureFont(id, family?.defaultWeight ?? 'regular');
  });
}

/**
 * 프리셋 → TextDoc 패치.
 * `keepText` 면 지금 쓰고 있는 문구를 그대로 두고 스타일만 바꾼다(빠른 툴바).
 */
export function hookTextPatch(
  def: HookPresetDef,
  text: TextDoc,
  options: { keepText?: boolean } = {},
): Partial<TextDoc> {
  const style = def.style;
  const decor = { ...DEFAULT_DECOR, ...(style.decor ?? {}) };
  const hookStyle: Partial<HookTitle> = {
    ...style,
    decor,
    speedLines: { ...DEFAULT_HOOK.speedLines, ...(style.speedLines ?? {}), enabled: false },
  };
  return {
    hook: true,
    hookPreset: def.id,
    ...(options.keepText && text.text.trim() ? {} : { text: def.sampleTitle }),
    fontSize: style.fontSize ?? text.fontSize,
    y: (style.yPercent ?? 24) / 100,
    font: style.font ?? text.font,
    weight: style.weight ?? text.weight,
    color: style.color ?? text.color,
    accent: style.accent ?? text.accent,
    strokeColor: style.strokeColor ?? text.strokeColor,
    strokeWidth: style.strokeWidth ?? text.strokeWidth,
    boxColor: style.boxColor ?? text.boxColor,
    boxOpacity: style.boxOpacity ?? text.boxOpacity,
    hookStyle,
  };
}

/** 컬러 조합 칩 → TextDoc 패치 */
export function colorChipPatch(chip: ColorChipDef): Partial<TextDoc> {
  const family = FONT_CATALOG.find((f) => f.id === chip.font);
  void ensureFont(chip.font, chip.weight);
  void family;
  return {
    font: chip.font,
    weight: chip.weight,
    color: chip.color,
    boxColor: chip.background,
    boxOpacity: 1,
    strokeWidth: 0,
  };
}

export { COLOR_CHIPS };
