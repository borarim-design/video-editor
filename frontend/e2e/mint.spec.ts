import { expect, test, type Page } from '@playwright/test';

/**
 * 크리에이터 민트 박스 — 레퍼런스 2장(표지 민트 빅타이틀, 본문 번호 헤더 +
 * 진행 바)이 실제 캔버스에 그려지는지 확인하고 스크린샷을 남긴다.
 */

async function canvasPixel(page: Page, x: number, y: number): Promise<[number, number, number]> {
  return page.evaluate(
    ({ px, py }) => {
      const canvas = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      const d = ctx.getImageData(Math.floor(px * canvas.width), Math.floor(py * canvas.height), 1, 1).data;
      return [d[0], d[1], d[2]] as [number, number, number];
    },
    { px: x, py: y },
  );
}

test('민트 박스 테마 — 표지·본문·진행 바', async ({ page }, testInfo) => {
  await page.goto('/video-editor/?mode=cardnews&v=6');
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-mint').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-mint').click();
  await page.waitForTimeout(600);

  // 표지: 민트 빅타이틀이 캔버스 가운데에 있다
  await page.screenshot({ path: `e2e/screenshots/mint-${testInfo.project.name}-cover.png` });

  // 본문 장으로 이동
  const thumbs = page.getByTestId('thumbs').locator('button');
  await thumbs.nth(2).click();
  await page.waitForTimeout(300);
  await page.getByTestId('layout-mint').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `e2e/screenshots/mint-${testInfo.project.name}-body.png` });

  // 하단 진행 바 자리에 민트색이 칠해져 있다
  const bar = await canvasPixel(page, 0.5, 0.965);
  expect(bar[1], `progress bar pixel = ${bar.join(',')}`).toBeGreaterThan(150);
});
