import { expect, test, type Page } from '@playwright/test';

/**
 * 통합 앱 확인용 — 모드 바에서 두 모드를 오가며 화면을 찍는다.
 */
async function shot(page: Page, name: string) {
  await page.screenshot({ path: `e2e/screenshots/unified-${name}.png` });
}

test('통합 앱 — 영상 ↔ 카드뉴스 전환', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await page.goto('/video-editor/?v=6');
  await expect(page.getByTestId('mode-bar')).toBeVisible();
  await expect(page.getByTestId('mode-video')).toHaveAttribute('aria-selected', 'true');
  await shot(page, `${testInfo.project.name}-video`);

  await page.getByTestId('mode-cardnews').click();
  await expect(page.getByTestId('card-frame')).toBeVisible();
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(700);
  await shot(page, `${testInfo.project.name}-cardnews`);

  await page.getByTestId('mode-video').click();
  await expect(page.getByTestId('timeline-ruler')).toBeVisible();

  expect(errors, errors.join('\n')).toEqual([]);
});
