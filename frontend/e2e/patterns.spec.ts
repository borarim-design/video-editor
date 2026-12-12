import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_A = path.join(HERE, 'fixtures', 'sample-a.webm');

/**
 * 패턴 배경 108종 회귀 — 카드뉴스(패턴 탭)와 모두비 컷(배경 시트) 양쪽에서
 * 썸네일·선택·캔버스 렌더·전체 장 적용·클립 축소까지 확인한다.
 */

type Stats = { nonBlack: number; mean: [number, number, number]; colors: number };

async function canvasStats(page: Page, selector: string): Promise<Stats> {
  return page.evaluate((sel) => {
    const canvas = document.querySelector(sel) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let nonBlack = 0;
    let n = 0;
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 16) {
      const R = data[i];
      const G = data[i + 1];
      const B = data[i + 2];
      r += R;
      g += G;
      b += B;
      if (R + G + B > 30) nonBlack += 1;
      seen.add((R >> 3) * 1024 + (G >> 3) * 32 + (B >> 3));
      n += 1;
    }
    return { nonBlack: nonBlack / Math.max(1, n), mean: [r / n, g / n, b / n], colors: seen.size };
  }, selector);
}

test.describe('패턴 배경 108종', () => {
  test('모두비 컷 — 배경 시트에서 패턴을 고르면 캔버스에 깔린다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto('/');
    await expect(page.getByTestId('tool-dock')).toBeVisible();

    await page.getByTestId('tool-media').click();
    await page.getByTestId('media-input').setInputFiles([SAMPLE_A]);
    await expect(page.getByTestId('clip-0')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: '닫기' }).click();

    // 배경 시트 → 패턴 108종
    await page.getByTestId('tool-bg').click();
    await expect(page.getByTestId('bg-kind-pattern')).toBeVisible();
    await page.getByTestId('bg-kind-pattern').click();
    await expect(page.getByTestId('bg-pattern-grid').locator('button')).toHaveCount(108, { timeout: 20_000 });

    // 무늬 필터
    await page.getByTestId('bg-pattern-kind-heart').click();
    await expect(page.getByTestId('bg-pattern-grid').locator('button')).toHaveCount(18);

    await page.getByTestId('bg-pattern-01-heart').click();
    // 클립이 화면을 다 덮고 있으니 85% 로 줄여 배경을 드러낸다.
    await page.getByTestId('bg-shrink-85').click();
    await page.waitForTimeout(700);

    const stats = await canvasStats(page, '[data-testid="preview-canvas"]');
    expect(stats.nonBlack).toBeGreaterThan(0.9);
    expect(stats.colors).toBeGreaterThan(20);

    await page.getByRole('button', { name: '닫기' }).click();
    await page.waitForTimeout(400);
    const after = await canvasStats(page, '[data-testid="preview-canvas"]');
    expect(after.nonBlack).toBeGreaterThan(0.9);

    expect(errors).toEqual([]);
  });

  test('카드뉴스 — 패턴 탭에서 108종을 고르고 전체 장에 적용한다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto('/video-editor/?mode=cardnews');
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

    await page.getByTestId('tab-design').click();
    await page.getByTestId('bg-mode-pattern').click();
    await expect(page.getByTestId('pattern-grid').locator('button')).toHaveCount(108);
    await expect(page.getByTestId('pattern-chips').locator('button')).toHaveCount(7);

    await page.getByTestId('pattern-03-star').click();
    await page.waitForTimeout(600);
    const bg = await canvasStats(page, '[data-testid="card-preview-canvas"]');
    expect(bg.colors).toBeGreaterThan(10);
    expect(bg.mean[0] + bg.mean[1] + bg.mean[2]).toBeGreaterThan(120);

    // 어둡게/흐림 슬라이더가 살아 있다
    await page.getByTestId('pattern-dim').fill('40');
    await page.waitForTimeout(300);
    const dimmed = await canvasStats(page, '[data-testid="card-preview-canvas"]');
    expect(dimmed.mean[0]).toBeLessThan(bg.mean[0]);

    await page.getByTestId('pattern-apply-all').click();
    await page.waitForTimeout(400);
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

    expect(errors).toEqual([]);
  });
});
