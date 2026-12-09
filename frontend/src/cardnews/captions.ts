import type { CardStyle } from './types';
import type { CaptionPresetId } from '../design-kit/presets';
import { isLight } from './colors';

/**
 * 캡컷 자막 레시피(인스타 릴스/캐러셀 자막)를 카드뉴스 스타일로 옮긴 원클릭 프리셋.
 *
 * `captionPatch(style, id)` 는 **효과·색·서브태그만** 바꾼다(폰트·크기·배경은 그대로).
 * 글자색은 지금 배경이 밝은지 어두운지 보고 골라서, 흰 배경에 흰 글씨가 되는 일을 막는다.
 */

export type { CaptionPreset, CaptionPresetId } from '../design-kit/presets';

/** 지금 배경(사진 포함)이 밝은 편인지 — 사진은 어둡다고 보고 판단한다. */
function lightBg(st: CardStyle): boolean {
  if (st.bgType === 'photo') return false;
  if (st.bgType === 'gradient') return isLight(st.gradFrom) && isLight(st.gradTo);
  return isLight(st.bgSolid);
}
export { CAPTION_PRESETS, captionPreset } from '../design-kit/presets';

/** 프리셋이 입히는 스타일 조각 */
export function captionPatch(st: CardStyle, id: CaptionPresetId): Partial<CardStyle> {
  const light = lightBg(st);
  switch (id) {
    case 'neon-outline':
      return {
        outline: true,
        outlineColor: '#111111',
        outlineWidth: 13,
        shadow: true,
        shadowColor: '#00000066',
        shadowBlur: 10,
        shadowOffsetX: 0,
        shadowOffsetY: 3,
        textColor: '#E9FF70',
        subColor: '#FFFFFF',
        accent: '#DBFE59',
        accentText: '#141414',
        subTagStyle: 'tilted-hl',
        titleRotate: 0,
        hollow: false,
      };
    case 'label-box':
      return {
        outline: false,
        shadow: true,
        shadowColor: '#00000055',
        shadowBlur: 14,
        shadowOffsetX: 0,
        shadowOffsetY: 2,
        textColor: light ? '#1A1A1A' : '#FFFFFF',
        subColor: light ? '#3A3A3A' : '#F2F2F2',
        accent: '#FF5C8A',
        accentText: '#FFFFFF',
        subTagStyle: 'pill-white',
        titleRotate: 0,
        hollow: false,
      };
    case 'jeju-3d':
      return {
        outline: true,
        outlineColor: '#1B2A41',
        outlineWidth: 14,
        shadow: true,
        shadowColor: '#0B1220CC',
        shadowBlur: 24,
        shadowOffsetX: 10,
        shadowOffsetY: 15,
        textColor: '#FFFFFF',
        subColor: '#FFF6E4',
        accent: '#FFB876',
        accentText: '#3A2410',
        subTagStyle: 'none',
        titleRotate: 0,
        hollow: false,
      };
    case 'clean':
      return {
        outline: false,
        shadow: true,
        shadowColor: light ? '#00000044' : '#00000059',
        shadowBlur: 12,
        shadowOffsetX: 0,
        shadowOffsetY: 2,
        textColor: light ? '#141414' : '#FFFFFF',
        subColor: light ? '#4A4A4A' : '#F0F0F0',
        subTagStyle: 'none',
        titleRotate: 0,
        hollow: false,
      };
    case 'bubble':
      return {
        outline: false,
        shadow: true,
        shadowColor: light ? '#00000033' : '#00000066',
        shadowBlur: 16,
        shadowOffsetX: 0,
        shadowOffsetY: 4,
        textColor: light ? '#1A1A1A' : '#FFFFFF',
        subColor: light ? '#3A3A3A' : '#F2F2F2',
        accent: light ? '#FFD84D' : '#FFE066',
        accentText: '#1A1A1A',
        subTagStyle: 'speech-bubble',
        bubbleBody: true,
        titleRotate: 0,
        hollow: false,
      };
    case 'neon-purple':
      return {
        outline: true,
        outlineColor: '#111111',
        outlineWidth: 15,
        shadow: true,
        shadowColor: '#00000055',
        shadowBlur: 6,
        shadowOffsetX: 0,
        shadowOffsetY: 4,
        textColor: '#D7A8FF',
        subColor: '#FFFFFF',
        accent: '#C9F04B',
        accentText: '#141414',
        subTagStyle: 'tilted-hl',
        titleRotate: 0,
        hollow: false,
      };
    case 'hollow-3d':
      return {
        outline: true,
        outlineColor: '#FFFFFF',
        outlineWidth: 7,
        shadow: true,
        shadowColor: '#1B2A41AA',
        shadowBlur: 20,
        shadowOffsetX: 7,
        shadowOffsetY: 11,
        hollow: true,
        textColor: '#FFFFFF',
        subColor: '#FFF6E4',
        accent: '#8FD3FF',
        accentText: '#0E2438',
        subTagStyle: 'none',
        titleRotate: 0,
      };
    case 'tilt-pop':
      return {
        outline: true,
        outlineColor: '#111111',
        outlineWidth: 12,
        shadow: true,
        shadowColor: '#00000066',
        shadowBlur: 4,
        shadowOffsetX: 8,
        shadowOffsetY: 9,
        hollow: false,
        textColor: '#B6F06A',
        subColor: '#FFFFFF',
        accent: '#FF7AD1',
        accentText: '#1A1A1A',
        subTagStyle: 'none',
        titleRotate: -8,
      };
    case 'glow-soft':
      return {
        outline: false,
        shadow: true,
        shadowColor: light ? '#00000059' : '#FFFFFFAA',
        shadowBlur: 28,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        hollow: false,
        titleRotate: 0,
        textColor: light ? '#141414' : '#FFFFFF',
        subColor: light ? '#4A4A4A' : '#F4F4F4',
        subTagStyle: 'none',
      };
    default:
      return {};
  }
}
