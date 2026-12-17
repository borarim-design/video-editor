/**
 * 카드뉴스 모드의 위젯·사진 스티커 변환.
 *
 * 실제 그리기는 단일 디자인 루트(`src/design-kit/widgets.ts`,
 * `src/design-kit/stickers.ts`)가 맡고, 여기서는 카드뉴스 문서 모양
 * (`Doc.widgets`, `Card.photos`)을 그쪽 입력으로 바꿔 준다.
 */
import { DEFAULT_OVERLAYS } from '../design-kit/presets';
import type { ImageSticker, OverlayState } from '../types';
import type { Card, CardPhoto, CardWidgets } from './types';
import { PHOTO_ROTATION_MAX, PHOTO_WIDTH_MAX, PHOTO_WIDTH_MIN } from './types';

const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** 켜진 위젯만 담은 오버레이 설정. 아무것도 안 켰으면 null. */
export function overlaysFor(widgets?: CardWidgets): OverlayState | null {
  if (!widgets) return null;
  if (!widgets.viewfinder && !widgets.dateCard && !widgets.placeCard) return null;
  const now = new Date();
  return {
    ...DEFAULT_OVERLAYS,
    viewfinder: {
      ...DEFAULT_OVERLAYS.viewfinder,
      enabled: widgets.viewfinder,
      topLeft: 'CREATOR STUDIO',
      topRight: '4K · 60',
      bandOpacity: 0.28,
      bottomLabels: 'PHOTO|VIDEO|SNS|STORY',
    },
    dateCard: {
      ...DEFAULT_OVERLAYS.dateCard,
      enabled: widgets.dateCard,
      eyebrow: 'view of today',
      weekday: WEEK[now.getDay()],
      day: String(now.getDate()).padStart(2, '0'),
      monthYear: `${MONTH[now.getMonth()]} ${now.getFullYear()}`,
      x: 0.72,
      y: 0.38,
      scale: 0.4,
      rotation: -4,
    },
    placeCard: {
      ...DEFAULT_OVERLAYS.placeCard,
      enabled: widgets.placeCard,
      title: '오늘의 장소',
      rating: 4.6,
      reviews: '1,204',
      duration: '1시간 20분',
      status: '영업 중 · 오후 9:00에 영업 종료',
      x: 0.5,
      y: 0.76,
      scale: 0.74,
    },
  };
}

/** 카드의 사진 스티커 → 디자인 루트가 이해하는 이미지 스티커 */
export function photoStickersFor(card: Card): ImageSticker[] {
  return photoStickersFrom(card.photos ?? []);
}

export function photoStickersFrom(photos: CardPhoto[]): ImageSticker[] {
  return photos.map((p, i) => ({
    id: p.id || `photo-${i}`,
    name: `사진 ${i + 1}`,
    src: p.src,
    x: Math.max(0, Math.min(1, p.x / 100)),
    y: Math.max(0, Math.min(1, p.y / 100)),
    width: Math.max(PHOTO_WIDTH_MIN, Math.min(PHOTO_WIDTH_MAX, p.width)),
    rotation: Math.max(-PHOTO_ROTATION_MAX, Math.min(PHOTO_ROTATION_MAX, p.rotation ?? 0)),
    frame: p.frame ?? 'polaroid',
    frameColor: p.frameColor || '#FFFFFF',
    opacity: 1,
    dim: Math.max(0, Math.min(90, p.dim ?? 0)),
    start: null,
    end: null,
    enabled: true,
  }));
}
