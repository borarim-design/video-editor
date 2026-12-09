import type { Card, CardLayoutPreset, CardStyle, Role } from './types';
import { charCount, chunkText, splitSentences } from './format';

type Block = { kind: 'p'; text: string } | { kind: 'list'; items: string[] };

const BULLET = /^\s*(?:[-*•·▶→]|\d{1,2}[.)]|[①-⑩])\s+/;

function isBullet(line: string): boolean {
  return BULLET.test(line);
}

function stripBullet(line: string): string {
  return line.replace(BULLET, '').trim();
}

function buildBlocks(text: string): Block[] {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const blocks: Block[] = [];
  for (const para of paragraphs) {
    const lines = para.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every(isBullet)) {
      blocks.push({ kind: 'list', items: lines.map(stripBullet) });
    } else if (lines.length > 1 && lines.filter(isBullet).length >= Math.ceil(lines.length * 0.6)) {
      blocks.push({ kind: 'list', items: lines.map((l) => (isBullet(l) ? stripBullet(l) : l)) });
    } else {
      blocks.push({ kind: 'p', text: lines.join('\n') });
    }
  }
  return blocks;
}

function newId(): string {
  return `c_${Math.random().toString(36).slice(2, 9)}`;
}

function makeCard(role: Role, title: string, body: string, style: CardStyle): Card {
  return {
    id: newId(),
    role,
    title: title.trim(),
    body: body.trim(),
    style: { ...style, photo: null },
  };
}

/** 표지 문단 → (제목, 리드 문장) */
function splitCover(block: Block): { title: string; body: string } {
  if (block.kind === 'list') {
    return { title: block.items[0] ?? '', body: block.items.slice(1).join('\n') };
  }
  const lines = block.text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) {
    return { title: lines[0], body: lines.slice(1).join('\n') };
  }
  const single = lines[0] ?? '';
  const sents = splitSentences(single);
  if (charCount(single) > 70 && sents.length > 1) {
    return { title: sents[0], body: sents.slice(1).join(' ') };
  }
  return { title: single, body: '' };
}

/** 본문 문단 → 카드 (부제 + 본문) */
function bodyCards(block: Block, style: CardStyle): Card[] {
  if (block.kind === 'list') {
    const chunks: string[][] = [];
    let cur: string[] = [];
    for (const item of block.items) {
      const projected = cur.reduce((n, t) => n + charCount(t) + 2, 0) + charCount(item);
      if (cur.length >= 5 || (cur.length >= 2 && projected > 190)) {
        chunks.push(cur);
        cur = [];
      }
      cur.push(item);
    }
    if (cur.length) chunks.push(cur);
    return chunks.map((items) => makeCard('body', '', items.join('\n'), style));
  }

  const srcLines = block.text.split('\n').map((l) => l.trim()).filter(Boolean);
  let title = '';
  let rest = block.text;
  if (srcLines.length > 1 && charCount(srcLines[0]) <= 34) {
    title = srcLines[0];
    rest = srcLines.slice(1).join('\n');
  }
  const pieces = chunkText(rest, 165);
  return pieces.map((piece, i) => makeCard('body', i === 0 ? title : '', piece, style));
}

function mergeShortest(cards: Card[]): Card[] {
  const out = cards.slice();
  while (out.length > 10) {
    let bestIdx = 1;
    let bestLen = Infinity;
    for (let i = 1; i < out.length - 1; i += 1) {
      const len = charCount(out[i].body) + charCount(out[i].title);
      if (len < bestLen) {
        bestLen = len;
        bestIdx = i;
      }
    }
    const prev = out[bestIdx - 1];
    const cur = out[bestIdx];
    const joiner = prev.body || prev.title ? '\n' : '';
    prev.body = `${prev.body}${joiner}${cur.title ? cur.title + '\n' : ''}${cur.body}`.trim();
    out.splice(bestIdx, 1);
  }
  return out;
}

function padToThree(cards: Card[], style: CardStyle): Card[] {
  if (cards.length >= 3) return cards;
  if (cards.length === 2) {
    const [cover, second] = cards;
    if (cover.body) {
      return [cover, makeCard('body', '', cover.body, style), { ...second, body: second.body || second.title, title: second.body ? second.title : '' }];
    }
    const sents = splitSentences(`${second.title} ${second.body}`.trim());
    if (sents.length >= 3) {
      return [
        cover,
        makeCard('body', sents[0], sents.slice(1, -1).join(' '), style),
        makeCard('ending', sents[sents.length - 1], '', style),
      ];
    }
    return cards;
  }
  const only = cards[0];
  const sents = splitSentences(`${only.title} ${only.body}`.trim());
  if (sents.length >= 3) {
    const mid = Math.max(1, Math.floor((sents.length - 1) / 2));
    return [
      makeCard('cover', sents[0], '', style),
      makeCard('body', '', sents.slice(1, 1 + mid).join(' '), style),
      makeCard('ending', '', sents.slice(1 + mid).join(' '), style),
    ];
  }
  return cards;
}

/**
 * 긴 글·블로그 초안·메모를 한 번에 받아 표지 1장 + 본문 N장 + 엔딩 1장의
 * 3~10장 캐러셀로 나눈다.
 *
 * `opts.autoLayout` 이 켜져 있으면 장마다 어울리는 레이아웃을 함께 골라 넣는다
 * (`recommendLayout`).
 */
export function generateCards(
  rawText: string,
  style: CardStyle,
  opts: { autoLayout?: boolean } = {},
): Card[] {
  const text = rawText.replace(/\r\n?/g, '\n').trim();
  if (!text) return [];
  const blocks = buildBlocks(text);
  if (!blocks.length) return [];

  const cover = splitCover(blocks[0]);
  const cards: Card[] = [makeCard('cover', cover.title, cover.body, style)];

  for (const block of blocks.slice(1)) {
    cards.push(...bodyCards(block, style));
  }

  let out = mergeShortest(cards);
  out = padToThree(out, style);
  out = out.map((c, i) => ({
    ...c,
    role: i === 0 ? 'cover' : i === out.length - 1 ? 'ending' : 'body',
  }));
  if (opts.autoLayout) out = applyRecommendedLayouts(out);
  return out;
}

/* ---------------------------------------------------------------- 레이아웃 추천 */

export interface LayoutRecommendation {
  layout: CardLayoutPreset;
  /** 왜 이 배치를 골랐는지 한 줄 */
  reason: string;
}

/** 줄 앞머리 목록 표시(불릿·번호·체크) */
const LIST_LINE = /^\s*(?:[-*•·▶→✓☑✔●○■]|\d{1,2}[.)]|[①-⑩]|[OX]\s)\s*/;
const NUMBERED_LINE = /^\s*(?:\d{1,2}[.)]|[①-⑩])\s*/;
const COMPARE = /(?:^|\s)(?:vs\.?|VS\.?|V\.S\.?)(?:\s|$)|비교|차이|장단점|장점|단점|대신|:|｜|\|/;
const SUMMARY = /(정리|요약|마무리|결론|한 줄|기억해|저장해|저장해두|참고)/;

/**
 * 장의 글 내용·역할·사진 여부를 보고 어울리는 글 배치를 고른다.
 * 우선순위: 표지 → 엔딩 → 사진 본문 → 리스트 → 짧은 자막(대각선) → 비교/구분 → 기본.
 */
export function recommendLayout(card: Card, index: number, total: number): LayoutRecommendation {
  const title = card.title.trim();
  const body = card.body.trim();
  const all = `${title}\n${body}`;
  const hasPhoto = card.style.bgType === 'photo' && !!card.style.photo?.src;
  const isCover = card.role === 'cover' || index === 0;
  const isEnding = card.role === 'ending' || (total > 1 && index === total - 1);

  if (isCover) {
    if (hasPhoto) {
      return { layout: 'top-hero', reason: '사진 속 피사체를 가리지 않게 제목을 위로 올리는 상단 히어로형이 좋아요' };
    }
    if (!title) {
      return { layout: 'classic', reason: '표지 제목이 비어 있어 기본 중앙형으로 둡니다' };
    }
    if (charCount(title) > 32) {
      return { layout: 'classic', reason: '표지 제목이 길어 기본 중앙형이 읽기 편해요' };
    }
    return { layout: 'big-cover', reason: '첫 장은 큰 제목으로 눈을 잡는 게 저장·클릭에 유리해요' };
  }

  if (isEnding) {
    if (card.body.split('\n').filter((l) => l.trim()).length >= 4) {
      return { layout: 'badge-list', reason: '마지막 장에 챙길 항목이 여러 줄이라 리스트형이 읽기 좋아요' };
    }
    return { layout: 'quote', reason: '마지막 한 문장은 인용구처럼 강조하면 여운이 남아요' };
  }

  if (hasPhoto) {
    return { layout: 'magazine', reason: '사진 배경을 살리고 글은 아래쪽에 두는 배치예요' };
  }

  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => LIST_LINE.test(l)).length;
  const numbered = lines.filter((l) => NUMBERED_LINE.test(l)).length;
  const shortLines = lines.filter((l) => charCount(l) <= 30).length;

  if (bullets >= 2 || numbered >= 2 || (lines.length >= 3 && shortLines === lines.length)) {
    const n = Math.max(bullets, numbered, lines.length);
    return { layout: 'badge-list', reason: `목록이 ${n}줄이라 번호 배지로 정리하면 한눈에 들어와요` };
  }

  // 제목 + 짧은 자막 한두 줄 → 좌상단 제목 · 우하단 본문의 대각선 배치
  if (title && lines.length <= 2 && charCount(body) <= 70) {
    return { layout: 'diagonal', reason: '짧은 자막 한두 줄이라 제목·본문을 대각선으로 나누면 여백이 살아나요' };
  }

  if (COMPARE.test(all) || SUMMARY.test(all)) {
    return { layout: 'split', reason: '비교·정리 항목이 있어 위아래로 나눠 보여주면 대비가 살아요' };
  }

  return { layout: 'classic', reason: '짧은 문단 한 덩어리라 기본 중앙형이 가장 안정적이에요' };
}

/** 모든 장의 추천 레이아웃을 계산한다. */
export function recommendLayouts(cards: Card[]): LayoutRecommendation[] {
  return cards.map((c, i) => recommendLayout(c, i, cards.length));
}

/** 모든 장에 추천 레이아웃을 적용한 새 배열을 돌려준다. */
export function applyRecommendedLayouts(cards: Card[]): Card[] {
  return cards.map((c, i) => ({
    ...c,
    style: { ...c.style, layout: recommendLayout(c, i, cards.length).layout },
  }));
}

export const SAMPLE_TEXT = `요즘 카드뉴스 만들 때 제일 많이 쓰는 무료 폰트 5가지 뽑아봤어요.

릴스 자막이나 카드뉴스 만들면서 "이거 무슨 폰트지?" 싶었던 순간 있죠.

1. 갈무리11
닌텐도 DS 감성의 픽셀 서체. 작은 글씨로 넣으면 분위기가 확 살아나요.

2. 페이퍼로지
카드뉴스, 매거진에서 가장 많이 쓰는 기본 중의 기본. 정보량이 많을 때 좋아요.

3. 지마켓산스
광고처럼 또렷하게 보여야 하는 제목에 딱이에요.

4. 나눔명조
웨딩, 브랜드 카드뉴스에 차분하게 어울립니다.

5. 개구체
꾸불꾸불한 손글씨로 친근한 본문을 만들 수 있어요.

저장해두고 다음 카드뉴스에 바로 써보세요.
`;
