/**
 * 캡컷 레시피 프리셋을 `TextDoc` 에 얹는 헬퍼.
 *
 * 자막 시트(새 타이틀을 얹을 때)와 빠른 툴바(이미 얹은 타이틀 스타일만 바꿀 때)가
 * 같은 규칙을 쓰도록 한곳에 모았다. 장식은 `hookStyle` 에 그대로 남겨서 저장한
 * 프로젝트를 다시 열어도 태그·줄 배치가 살아난다.
 */
import type { TextDoc } from '../engine/timeline';
import type { HookTitle } from '../types';
import { FONT_CATALOG } from '../design-kit/font-catalog';
import { ensureFont } from '../design-kit/fonts';
import {
  COLOR_CHIPS,
  DEFAULT_DECOR,
  DEFAULT_HOOK,
  type ColorChipDef,
  type HookPresetDef,
  type PresetDef,
} from '../design-kit/presets';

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

/**
 * 본문 자막 프리셋(PRESETS) → TextDoc 패치.
 * 예전에는 `preset` id 만 바꿔서 색·외곽선이 그대로였다 — 이제 프리셋이 정한
 * 글자색·외곽선·박스·빈속·글로우를 한 번에 얹는다. 폰트·크기는 사용자가 고른 값을 지킨다.
 */
export function subtitleTextPatch(def: PresetDef, text: TextDoc): Partial<TextDoc> {
  const s = def.style;
  if (s.font) {
    const family = FONT_CATALOG.find((f) => f.id === s.font);
    void ensureFont(s.font, s.weight ?? family?.defaultWeight ?? 'regular');
  }
  return {
    preset: def.id,
    hook: false,
    ...(s.color ? { color: s.color } : {}),
    ...(s.accent ? { accent: s.accent } : {}),
    ...(s.strokeColor ? { strokeColor: s.strokeColor } : {}),
    ...(s.strokeWidth != null ? { strokeWidth: s.strokeWidth } : {}),
    ...(s.boxColor ? { boxColor: s.boxColor } : {}),
    ...(s.boxOpacity != null ? { boxOpacity: s.boxOpacity } : {}),
    ...(s.font ? { font: s.font } : {}),
    ...(s.weight ? { weight: s.weight } : {}),
    hollow: s.hollow ?? false,
    glow: Math.max(0, Math.min(1, s.glow ?? 0)),
    shadow: s.shadow ?? text.shadow ?? 0.1,
    // 박스 둥글기·여백·자간·줄높이는 프리셋이 정한다 — 없으면 비워서 기본값으로 되돌린다
    // (각진 박스 프리셋에서 다른 프리셋으로 바꿀 때 반지름 0·좁은 자간이 남지 않게)
    boxRadius: s.boxRadius,
    boxPadX: s.boxPadX,
    boxPadY: s.boxPadY,
    letterSpacing: s.letterSpacing,
    lineHeight: s.lineHeight,
    boxTail: s.boxTail ?? 'none',
    // 크로플 자막 — 박스 모양·줄별 색·줄별 박스·별표는 프리셋이 언제나 정한다
    // (프리셋을 바꾸면 이전 프리셋의 투톤·박스가 남지 않게)
    boxShape: s.boxShape ?? 'rect',
    lineColors: s.lineColors ? [...s.lineColors] : undefined,
    lineBox: s.lineBox ?? 'none',
    lineBoxColors: s.lineBoxColors ? [...s.lineBoxColors] : undefined,
    lineBoxRadius: s.lineBoxRadius,
    asterisk: s.asterisk ?? false,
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
