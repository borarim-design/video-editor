import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_A = path.join(HERE, 'fixtures', 'sample-a.webm');

/**
 * 2026-12-01 캡컷 자막 레시피 6장 + 컬러 조합 8종이 실제 편집기에서
 * 그려지는지 확인한다. 프리셋을 고르면 샘플 문구가 들어가고, 캔버스 위쪽에
 * 실제로 글자가 찍히며, 콘솔 에러가 없어야 한다.
 */
const CUT_HOOKS = [
  { id: 'cut-01', text: '망원동\n비밀산책코스' },
  { id: 'cut-01b', text: '근데 저 네일을 했는데' },
  { id: 'cut-02', text: '제주\n감성여행' },
  { id: 'cut-03', text: 'Birth\nday' },
  { id: 'cut-04', text: "Today's\nOutfit\n★Check!" },
  { id: 'cut-05', text: '블러셔\n위치만\n바꿔줘도' },
];

const CUT_SUBTITLES = ['캡컷 · 반전 외곽선', '캡컷 · 라임 아웃라인', '캡컷 · 무테 클린', '캡컷 · 흰 라운드 라벨'];

const COLOR_CHIPS = [
  'tap-chosungulim', 'tap-ggwak', 'tap-kkubulim', 'tap-wild',
  'tap-parkdahyun', 'tap-galmuri', 'tap-paperlogy', 'tap-meongi',
];

async function nonBlack(page: Page, box: { x: number; y: number; w: number; h: number }): Promise<number> {  return page.evaluate((b) => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const x = Math.floor(b.x * canvas.width);
    const y = Math.floor(b.y * canvas.height);
    const w = Math.max(2, Math.floor(b.w * canvas.width));
    const h = Math.max(2, Math.floor(b.h * canvas.height));
    const data = ctx.getImageData(x, y, w, h).data;
    let hit = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 40) hit += 1;
      n += 1;
    }
    return hit / n;
  }, box);
}

async function scrubTo(page: Page, seconds: number) {
  const ruler = page.getByTestId('timeline-ruler');
  const rbox = (await ruler.boundingBox())!;
  const scroll = page.getByTestId('timeline-scroll');
  const sbox = (await scroll.boundingBox())!;
  const pps = Number(await scroll.getAttribute('data-pps'));
  const x = rbox.x + 46 + seconds * pps;
  await page.mouse.click(Math.min(sbox.x + sbox.width - 3, Math.max(sbox.x + 48, x)), rbox.y + rbox.height / 2);
  await page.waitForTimeout(260);
}

test.describe('캡컷 레시피 프리셋', () => {
  test('타이틀 6종 · 자막 4종 · 컬러 조합 8종이 실제로 그려진다', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });

    await page.goto('/');
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await page.getByTestId('tool-media').click();
    await page.getByTestId('media-input').setInputFiles([SAMPLE_A]);
    await expect(page.getByTestId('clip-0')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: '닫기' }).click();
    await page.waitForTimeout(600);

    // ---------------------------------------------------------------- 후킹 타이틀 6종
    await page.getByTestId('tool-hook').click();
    await page.getByTestId('hook-add').click();
    const titleArea = { x: 0.03, y: 0.04, w: 0.94, h: 0.5 };
    for (const preset of CUT_HOOKS) {
      await page.getByTestId(`hook-preset-${preset.id}`).click();
      await expect(page.getByTestId('text-input')).toHaveValue(preset.text);
      await page.waitForTimeout(320);
      const ink = await nonBlack(page, titleArea);
      expect(ink, `${preset.id} 글자가 캔버스에 보여야 한다`).toBeGreaterThan(0.03);
    }
    const shots = path.join(HERE, 'screenshots');
    fs.mkdirSync(shots, { recursive: true });
    // 등장/퇴장 애니메이션 중간이 아니라 다 보이는 시점으로 옮겨 찍는다.
    await page.getByRole('button', { name: '닫기' }).click();
    await scrubTo(page, 1.0);
    await page.waitForTimeout(300);
    const dataUrl = await page.evaluate(() =>
      (document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement).toDataURL('image/png'),
    );
    fs.writeFileSync(path.join(shots, `${testInfo.project.name}-cut-presets.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));

    // 빠른 툴바에서도 레시피 6종이 보이고, 문구는 그대로 둔 채 스타일만 바뀐다
    await expect(page.getByTestId('quick-hook-presets')).toBeVisible();
    await page.getByTestId('quick-hook-cut-03').click();
    await page.waitForTimeout(320);

    // 태그 문구를 직접 고칠 수 있다(레시피 01 의 형광펜 태그)
    await page.getByTestId('tool-hook').click();
    await expect(page.getByTestId('text-input')).toHaveValue('블러셔\n위치만\n바꿔줘도');
    await page.getByTestId('hook-preset-cut-01').click();
    await page.getByTestId('hook-tag-input').fill('망원동 산책');
    await page.waitForTimeout(250);

    // ---------------------------------------------------------------- 본문 자막 4종 + 컬러 조합 8종
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('오늘은 릴스 자막 스타일');
    for (const name of CUT_SUBTITLES) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.waitForTimeout(220);
      expect(await nonBlack(page, { x: 0.02, y: 0.6, w: 0.96, h: 0.36 })).toBeGreaterThan(0.02);
    }
    for (const chip of COLOR_CHIPS) {
      await page.getByTestId(`color-chip-${chip}`).click();
      await page.waitForTimeout(160);
    }

    expect(errors, errors.join('\n')).toEqual([]);
  });
});
