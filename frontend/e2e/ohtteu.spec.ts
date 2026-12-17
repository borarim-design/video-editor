import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_A = path.join(HERE, 'fixtures', 'sample-a.webm');
const SHOTS = path.join(HERE, 'screenshots');

/**
 * 오뜨 캡컷 자막 세트 회귀 — 2026-12-16 보라님이 공유한 구글 드라이브
 * `[오뜨] 캡컷 자막 세트 공유`(draft_info.json 텍스트 34개) 6종.
 *
 *  ① 로컬 산책 Y2K — 기울인 라임 라벨 + 라벤더·흰 외곽선
 *  ② 느좋 카페 도트 — 크림레몬 라벨 + 파스텔하늘 도트 시간 배지
 *  ③ 도쿄 이모지 — 형광레몬·그린 + 회전한 흰 원 이모지
 *  ④ 키치 명조 — 버건디 네모 박스 + 스카이 명조 + 버건디 그림자
 *  ⑤ 네온핑크 잘산템 — 마젠타 외곽선 + 흰 원 이모지
 *  ⑥ 발레코어 파스텔 — 더스티핑크·라임 바
 *
 * 데스크톱(1280×900)·모바일(390×844) 모두에서 모두비 컷과 카드뉴스 양쪽을 돌리고,
 * 캔버스 픽셀에 실제로 잉크가 찍혔는지와 콘솔 에러 0건을 함께 본다.
 */

type Box = { x: number; y: number; w: number; h: number };

async function ink(page: Page, box: Box, threshold = 40): Promise<number> {
  return page.evaluate(
    ({ b, t }) => {
      const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      const x = Math.max(0, Math.floor(b.x * canvas.width));
      const y = Math.max(0, Math.floor(b.y * canvas.height));
      const w = Math.max(1, Math.min(canvas.width - x, Math.floor(b.w * canvas.width)));
      const h = Math.max(1, Math.min(canvas.height - y, Math.floor(b.h * canvas.height)));
      const data = ctx.getImageData(x, y, w, h).data;
      let hit = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > t) hit += 1;
        n += 1;
      }
      return hit / Math.max(1, n);
    },
    { b: box, t: threshold },
  );
}

async function closeSheet(page: Page) {
  const close = page.getByRole('button', { name: '닫기' });
  if (await close.isVisible().catch(() => false)) await close.click();
}

async function scrubTo(page: Page, seconds: number) {
  const ruler = page.getByTestId('timeline-ruler');
  const rbox = (await ruler.boundingBox())!;
  const scroll = page.getByTestId('timeline-scroll');
  const sbox = (await scroll.boundingBox())!;
  const pps = Number(await scroll.getAttribute('data-pps'));
  const x = rbox.x + 46 + seconds * pps;
  await page.mouse.click(Math.min(sbox.x + sbox.width - 3, Math.max(sbox.x + 48, x)), rbox.y + rbox.height / 2);
  await page.waitForTimeout(300);
}

async function snapCanvas(page: Page, file: string) {
  const dataUrl = await page.evaluate(() =>
    (document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement).toDataURL('image/png'),
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

/** 오뜨 타이틀 6종 — 캡컷 샘플 문구 그대로 */
const OHTTEU_HOOKS = [
  { id: 'ohtteu-y2k-walk', text: '망원동\n비밀산책코스' },
  { id: 'ohtteu-cafe-dot', text: '대전 느좋 카페' },
  { id: 'ohtteu-tokyo-emoji', text: '도쿄행 비행기\n놓친 썰' },
  { id: 'ohtteu-kitsch-burgundy', text: '인생 렌즈 추천\n만나는 사람마다 물어본' },
  { id: 'ohtteu-neon-pink', text: '지그재그 잘산템' },
  { id: 'ohtteu-ballet-pastel', text: '소녀들이 좋아하는\n발레코어 아이템' },
];

const OHTTEU_SUBTITLES = [
  'ohtteu-lime-neon',
  'ohtteu-cream-label',
  'ohtteu-sky-dot',
  'ohtteu-burgundy-box',
  'ohtteu-magenta-outline',
  'ohtteu-ballet-pastel',
];

const OHTTEU_THEMES = ['ohtteu-y2k', 'ohtteu-cafe', 'ohtteu-tokyo', 'ohtteu-kitsch', 'ohtteu-neon-pink', 'ohtteu-ballet'];

const OHTTEU_CAPTIONS = ['ohtteu-y2k', 'ohtteu-dot', 'ohtteu-tokyo', 'ohtteu-burgundy', 'ohtteu-neon-pink', 'ohtteu-ballet'];

test.describe('오뜨 캡컷 자막 세트', () => {
  test('모두비 컷: 오뜨 타이틀 6종 · 자막 6종이 그려진다', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto('/');
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await page.getByTestId('tool-media').click();
    await page.getByTestId('media-input').setInputFiles([SAMPLE_A]);
    await expect(page.getByTestId('clip-0')).toBeVisible({ timeout: 20_000 });
    await closeSheet(page);
    await page.waitForTimeout(600);

    // ---------------------------------------------------------------- 후킹 타이틀 6종
    await page.getByTestId('tool-hook').click();
    await page.getByTestId('hook-add').click();
    await expect(page.getByTestId('text-input')).toBeVisible();
    const titleArea: Box = { x: 0.02, y: 0.02, w: 0.96, h: 0.62 };
    for (const preset of OHTTEU_HOOKS) {
      await page.getByTestId(`hook-preset-${preset.id}`).click();
      await expect(page.getByTestId('text-input')).toHaveValue(preset.text);
      await page.waitForTimeout(330);
      expect(await ink(page, titleArea, 40), `오뜨 타이틀 ${preset.id} 가 캔버스에 찍힌다`).toBeGreaterThan(0.02);
    }

    // Y2K 스타일로 돌려 두고 애니메이션이 끝난 시점을 찍는다
    await page.getByTestId('hook-preset-ohtteu-y2k-walk').click();
    await closeSheet(page);
    await scrubTo(page, 1.2);
    await page.waitForTimeout(320);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-ohtteu-hook.png`));
    await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-ohtteu-editor.png`) });

    // ---------------------------------------------------------------- 본문 자막 6종
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('오뜨 자막 스타일 확인');
    await expect(page.getByTestId('text-style-grid')).toBeVisible();
    await closeSheet(page);
    await scrubTo(page, 2.0);
    await page.getByTestId('tool-text').click();
    await page.waitForTimeout(280);

    const textBand: Box = { x: 0.06, y: 0.56, w: 0.88, h: 0.28 };
    for (const id of OHTTEU_SUBTITLES) {
      await page.getByTestId(`text-style-${id}`).click();
      await page.waitForTimeout(240);
      expect(await ink(page, textBand, 60), `오뜨 자막 ${id} 가 캔버스에 찍힌다`).toBeGreaterThan(0.015);
    }

    // 발레코어 파스텔(줄별 박스)로 두고 한 장 더 — 박스가 글자 뒤에 깔린다
    await page.getByTestId('text-style-ohtteu-ballet-pastel').click();
    await page.waitForTimeout(260);
    await closeSheet(page);
    await scrubTo(page, 2.0);
    await page.waitForTimeout(260);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-ohtteu-subtitle.png`));

    expect(errors, `콘솔 에러 0건: ${errors.join(' | ')}`).toEqual([]);
  });

  test('카드뉴스: 오뜨 테마 6종 · 자막 스타일 6종 · 라벨 · 회전 이모지', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto('/video-editor/?mode=cardnews&v=6');
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

    await page.getByTestId('paste-text').fill(
      '대전 느좋 카페 다녀왔어요\n\n창가 자리에서 [크림라떼] 한 잔. 오후 두 시가 제일 예뻐요.\n\n다음엔 발레코어 소품 구경하러.',
    );
    await page.getByTestId('generate').click();
    const confirm = page.getByTestId('confirm-generate');
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await expect(page.getByTestId('card-count')).toContainText('3장');

    // ---------------------------------------------------------------- 테마 13종(기존 6 + 오뜨 6 + 살구언니 다크 피드백)
    await page.getByTestId('tab-design').click();
    await expect(page.getByTestId('theme-grid').locator('button')).toHaveCount(13);
    for (const id of OHTTEU_THEMES) {
      await page.getByTestId(`theme-${id}`).click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
      await page.waitForTimeout(160);
    }

    // ---------------------------------------------------------------- 오뜨 자막 스타일 6종
    await page.getByTestId('tab-text').click();
    for (const id of OHTTEU_CAPTIONS) {
      await page.getByTestId(`caption-preset-${id}`).click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
      await page.waitForTimeout(180);
    }

    // ---------------------------------------------------------------- 오뜨 라벨·배지 3종
    for (const label of ['오뜨 라임 라벨', '오뜨 도트 배지', '오뜨 버건디 박스']) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
      await page.waitForTimeout(160);
    }
    await expect(page.getByTestId('subtag-current')).toHaveText('오뜨 버건디 박스');

    // ---------------------------------------------------------------- 회전 이모지 데코
    // 도쿄 스타일이 이모지 데코(✈️)를 함께 켠다
    await page.getByTestId('caption-preset-ohtteu-tokyo').click();
    await page.waitForTimeout(220);
    await expect(page.getByTestId('emoji-deco-text')).toHaveValue('✈️');
    await page.getByTestId('emoji-deco-rotate').click();
    await page.waitForTimeout(160);
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

    await page.getByTestId('card-preview-canvas').screenshot({
      path: path.join(SHOTS, `${testInfo.project.name}-ohtteu-cardnews.png`),
    });
    await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-ohtteu-cardnews-panel.png`) });

    // 이모지 데코는 끌 수 있다
    await page.getByTestId('emoji-deco-toggle').click();
    await expect(page.getByTestId('emoji-deco-text')).toHaveCount(0);

    expect(errors, `콘솔 에러 0건: ${errors.join(' | ')}`).toEqual([]);
  });
});
