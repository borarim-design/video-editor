/**
 * 디자인 루트 — 텍스트 그리기 공통 도구.
 *
 * 말풍선(모두비 컷·카드뉴스), 프레임 라벨, 위젯이 모두 같은 줄바꿈·말줄임
 * 규칙을 쓰도록 한곳에 둔다.
 */

type Ctx = CanvasRenderingContext2D;

export function measure(ctx: Ctx, text: string): number {
  return text ? ctx.measureText(text).width : 0;
}

/**
 * 글자를 폭에 맞춰 나눈다. 한 단어가 폭보다 길면 글자 단위로 쪼갠다.
 * `\n` 은 그대로 줄바꿈으로 존중한다.
 */
export function wrapText(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  const raw = (text ?? '').replace(/\r\n?/g, '\n');
  for (const rawLine of raw.split('\n')) {
    const lineText = rawLine.trim();
    if (!lineText) {
      out.push('');
      continue;
    }
    const words = lineText.split(/\s+/);
    let line = '';
    for (const word of words) {
      const cand = line ? `${line} ${word}` : word;
      if (line && measure(ctx, cand) > maxW) {
        out.push(line);
        line = word;
      } else {
        line = cand;
      }
      if (!line.includes(' ') && measure(ctx, line) > maxW) {
        let piece = '';
        for (const ch of line) {
          if (measure(ctx, piece + ch) > maxW && piece) {
            out.push(piece);
            piece = ch;
          } else {
            piece += ch;
          }
        }
        line = piece;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

/** 폭을 넘으면 끝을 …로 줄인다. */
export function fitText(ctx: Ctx, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
  return `${out}…`;
}

/** 사각형 모서리 — 브라우저가 roundRect 를 지원하면 그대로 쓴다. */
export function roundRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
}

/** 문자열 → 0~1 사이 결정적 시드 (손그림 흔들림이 매번 같게) */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 10000;
}
