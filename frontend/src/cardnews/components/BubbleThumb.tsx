import type { BubbleShapeKind } from '../types';

/** 만화 외침 버스트 썸네일 — 가운데에서 뾰족뾰족하게 뻗은 별 */
function burstStar(): string {
  const cx = 32;
  const cy = 20;
  const rx = 25;
  const ry = 14;
  const n = 9;
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const k = i % 2 === 0 ? 1 : 0.6;
    pts.push(`${(cx + Math.cos(a) * rx * k).toFixed(1)},${(cy + Math.sin(a) * ry * k).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const COMIC_PATH =
  'M9 6h40a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H17l-5 6 1.4-6H9a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z';
const HAND_PATH =
  'M10 7.4c9-2 27-2 37.6-1 3.8.3 5.8 2 5.4 5-.4 2.9-2.6 4.3-6.4 4.5H19l-4.6 5.2 1-5.4c-4-.1-6.2-1.3-6.4-4.1C8.7 9.3 9 8 10 7.4z';

/**
 * 말풍선 디자인 미리보기 — 말풍선 탭의 모양 칩에 들어가는 작은 SVG.
 * 실제 캔버스 그림과 같은 인상을 주도록 모양·선 두께를 맞췄다.
 */
export function BubbleThumb({ kind }: { kind: BubbleShapeKind }) {
  if (kind === 'imessage') {
    return (
      <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
        <rect x="6" y="6" width="52" height="20" rx="10" fill="#fff" stroke="rgba(0,0,0,0.28)" strokeWidth="1.2" />
        <path
          d="M13 24.6c0 3.2-1.4 5.4-3.2 6.8 3.2-.1 5.9-1.6 7.1-4.2Z"
          fill="#fff"
          stroke="rgba(0,0,0,0.28)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'comic') {
    return (
      <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
        <path d={COMIC_PATH} transform="translate(2.6,2.6)" fill="rgba(0,0,0,0.82)" />
        <path d={COMIC_PATH} fill="#FFD84D" stroke="#141414" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'handdrawn') {
    return (
      <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
        <path d={HAND_PATH} transform="translate(0.8,0.6)" fill="#FFF6EC" stroke="rgba(60,44,34,0.45)" strokeWidth="1.1" />
        <path d={HAND_PATH} fill="#FFFBF5" stroke="rgba(48,36,28,0.85)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'glass') {
    return (
      <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
        <defs>
          <linearGradient id="bubble-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(255,255,255,0.55)" />
            <stop offset="1" stopColor="rgba(255,255,255,0.12)" />
          </linearGradient>
        </defs>
        <rect x="6" y="7" width="52" height="20" rx="10" fill="url(#bubble-glass)" stroke="rgba(255,255,255,0.8)" strokeWidth="1.2" />
        <path d="M13 25.6c0 2.8-1.2 4.6-2.6 5.8 2.6-.1 4.8-1.4 5.8-3.6Z" fill="rgba(255,255,255,0.35)" stroke="rgba(255,255,255,0.7)" strokeWidth="1.1" />
      </svg>
    );
  }
  if (kind === 'cloud') {
    const puffs: Array<[number, number, number]> = [
      [17, 17, 7],
      [27, 12, 8.4],
      [39, 12, 7.6],
      [48, 17, 6.6],
      [40, 21, 6.2],
      [28, 22, 6.2],
      [18, 21, 5.6],
    ];
    return (
      <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
        <g fill="#fff" stroke="rgba(30,26,34,0.62)" strokeWidth="1.4">
          {puffs.map(([x, y, r], i) => (
            <circle key={`o${i}`} cx={x} cy={y} r={r} />
          ))}
        </g>
        <g fill="#fff">
          {puffs.map(([x, y, r], i) => (
            <circle key={`f${i}`} cx={x} cy={y} r={r} />
          ))}
        </g>
        <circle cx="11" cy="30" r="2.8" fill="#fff" stroke="rgba(30,26,34,0.62)" strokeWidth="1.2" />
        <circle cx="6.4" cy="36" r="1.7" fill="#fff" stroke="rgba(30,26,34,0.62)" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 40" className="bubble-thumb" aria-hidden="true">
      <path d={burstStar()} transform="translate(0,2)" fill="rgba(0,0,0,0.22)" />
      <path d={burstStar()} fill="#FFD84D" stroke="#141414" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  );
}
