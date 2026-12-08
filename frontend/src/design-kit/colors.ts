/**
 * 디자인 루트 — 색 도구와 기본 팔레트.
 *
 * 카드뉴스 스튜디오의 `src/colors.ts` 를 그대로 옮겨 와 모두비 컷과 함께 쓴다.
 * CSS 색 문자열(#rgb, #rrggbb, #rrggbbaa, rgb(), rgba())을 다룬다.
 */

export type Rgb = [number, number, number];

export function parseColor(color: string): { rgb: Rgb; alpha: number } | null {
  const s = (color ?? '').trim().toLowerCase();
  if (s.startsWith('#')) {
    const m = s.slice(1);
    if (m.length === 3) {
      const rgb: Rgb = [parseInt(m[0] + m[0], 16), parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16)];
      return Number.isNaN(rgb[0]) ? null : { rgb, alpha: 1 };
    }
    if (m.length === 6 || m.length === 8) {
      const rgb: Rgb = [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
      const alpha = m.length === 8 ? parseInt(m.slice(6, 8), 16) / 255 : 1;
      return Number.isNaN(rgb[0]) ? null : { rgb, alpha };
    }
    return null;
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((p) => p.trim());
    const rgb: Rgb = [Number(parts[0]), Number(parts[1]), Number(parts[2])];
    const alpha = parts.length > 3 ? Number(parts[3]) : 1;
    if (rgb.some((v) => Number.isNaN(v))) return null;
    return { rgb, alpha: Number.isNaN(alpha) ? 1 : alpha };
  }
  return null;
}

export function hexToRgb(hex: string): Rgb | null {
  const parsed = parseColor(hex);
  return parsed ? parsed.rgb : null;
}

/** a → b 로 t(0~1) 만큼 섞은 rgb 문자열 */
export function mix(a: string, b: string, t: number): string {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb) return a;
  const k = Math.max(0, Math.min(1, t));
  const c = ca.rgb.map((v, i) => Math.round(v + (cb.rgb[i] - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** 같은 색에 알파만 붙인다. */
export function withAlpha(color: string, alpha: number): string {
  const c = parseColor(color);
  if (!c) return color;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${c.rgb[0]}, ${c.rgb[1]}, ${c.rgb[2]}, ${Math.round(a * 1000) / 1000})`;
}

/** 0(검정) ~ 1(흰색) 상대 밝기 */
export function luminance(color: string): number {
  const c = parseColor(color);
  if (!c) return 0;
  const [r, g, b] = c.rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLight(color: string): boolean {
  return luminance(color) > 0.55;
}

/** 말풍선 쪽에서 쓰던 이름 — 밝은 바탕인지(단순 평균 밝기) */
export function isLightColor(color: string): boolean {
  const rgb = hexToRgb(color);
  if (!rgb) return false;
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 > 0.6;
}

/* ---------------------------------------------------------------- 디자인 토큰 */

/**
 * 크리에이터 민트 박스 템플릿의 기본 색.
 * 2026-12-09 보라님이 보낸 레퍼런스(`attachments/2026-12-09/A1F94C56…jpg`,
 * `IMG_2453…jpg`)에서 뽑았다 — 형광 민트 바탕 + 얇은 검정 테두리 + 흰 종이.
 */
export const DESIGN_TOKENS = {
  mint: '#00F5D4',
  ink: '#111111',
  paper: '#FFFFFF',
  lime: '#DBFE59',
  sky: '#98CFE0',
  charcoal: '#2B2B2E',
  blush: '#FFD1E3',
  stroke: '#111111',
  /** 민트 박스 테두리 두께(짧은 변 대비) */
  borderWidth: 0.0035,
  /** 민트 박스 안쪽 여백(짧은 변 대비) */
  pad: 0.045,
} as const;
