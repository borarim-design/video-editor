import { expect, test, type Page } from '@playwright/test';

/**
 * 초록우산 만세 (YoonChildfundkoreaManSeh) — 2026-12-19 추가.
 * 카드뉴스 폰트 선택 목록에 나오고, 고르면 woff2 파일을 실제로 받아
 * `VE_manseh_regular` 패밀리로 캔버스에 그려지는지 확인한다.
 */

const FAMILY = 'YoonChildfundkoreaManSeh';
const NAME = '초록우산 만세';

async function canvasHash(page: Page) {
  const data = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement | null;
    if (!c) return '';
    return c.toDataURL('image/png');
  });
  return data.length + ':' + data.slice(-4000);
}

test('초록우산 만세 — 카드뉴스 폰트 목록에 나오고 실제로 그려진다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const fontResponses: Array<{ url: string; status: number }> = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.url().includes('manseh-regular.woff2')) fontResponses.push({ url: r.url(), status: r.status() });
  });

  await page.goto('/video-editor/?mode=cardnews');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('tab-text').click();

  const labels = await page.getByTestId('title-font').locator('option').allInnerTexts();
  expect(labels.join('|')).toContain(NAME);
  const values = await page.getByTestId('title-font').locator('option').evaluateAll((els) =>
    els.map((el) => (el as HTMLOptionElement).value),
  );
  expect(values).toContain(FAMILY);

  // 기본(프리텐다드) 그림과 다른지 비교할 기준
  await page.getByTestId('title-font').selectOption('Pretendard');
  await page.waitForTimeout(900);
  const base = await canvasHash(page);

  await page.getByTestId('title-font').selectOption(FAMILY);
  await page.waitForFunction(
    (fam) => Array.from(document.fonts).some((f) => f.family === fam && f.status === 'loaded'),
    'VE_manseh_regular',
    { timeout: 25000 },
  );
  await page.waitForTimeout(500);
  const rendered = await canvasHash(page);
  expect(rendered, '초록우산 만세가 기본 폰트와 똑같이 그려졌습니다(글꼴 미적용 의심)').not.toBe(base);

  expect(fontResponses.some((r) => r.status === 200 && r.url.endsWith('/fonts/manseh-regular.woff2'))).toBe(true);

  await page.getByTestId('card-frame').screenshot({
    path: `e2e/screenshots/manseh-${testInfo.project.name}-cardnews.png`,
  });
  expect(errors, errors.join('\n')).toEqual([]);
});
