import { expect, test, type Page } from '@playwright/test';

/**
 * 2026-12-18 @salguunni 다크 피드백 캡처 서식 회귀.
 *  · 새 테마(`salguunni`) + 레이아웃(`feedback`) + 예시 문구 버튼
 *  · `[강조]` 가 글자/단어별이 아닌 통짜 네모 박스 하나로 그려지는지
 */

async function pixel(page: Page, x: number, y: number): Promise<[number, number, number]> {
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

test('살구언니 다크 피드백 — 테마·레이아웃·예시 문구·가운데 프레임', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));

  await page.goto('/video-editor/?mode=cardnews&v=6');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-salguunni').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-feedback').click();
  await expect(page.getByTestId('feedback-help')).toBeVisible();
  await page.getByTestId('feedback-fill-sample').click();
  await page.waitForTimeout(700);

  await expect(page.getByTestId('stage-meta')).toContainText('다크 피드백 캡처형');
  await expect(page.getByTestId('title-input')).toHaveValue(/일주일에 두 번/);
  await expect(page.getByTestId('body-input')).toHaveValue(/^~ 자동화 \+ 1:1 피드백/m);

  // 배경: 딥 차콜 (#161616)
  const bg = await pixel(page, 0.04, 0.5);
  expect(bg[0]).toBeLessThan(40);
  expect(bg[1]).toBeLessThan(40);
  expect(bg[2]).toBeLessThan(40);

  // 좌측 정렬 흰 네모 라벨 박스 (글자 왼쪽 여백 자리)
  const whiteBox = await pixel(page, 0.13, 0.325);
  expect(whiteBox[0]).toBeGreaterThan(240);
  expect(whiteBox[1]).toBeGreaterThan(240);
  expect(whiteBox[2]).toBeGreaterThan(240);

  // 가운데 스크린샷 플레이스홀더 프레임(연한 회색)
  const placeholder = await pixel(page, 0.35, 0.45);
  expect(placeholder[0]).toBeGreaterThan(225);
  expect(placeholder[0]).toBeLessThan(250);

  // 우하단 핫핑크 네모 라벨 (#FF6EA8)
  const pinkBox = await pixel(page, 0.87, 0.675);
  expect(pinkBox[0]).toBeGreaterThan(240);
  expect(pinkBox[1]).toBeLessThan(130);
  expect(pinkBox[2]).toBeGreaterThan(150);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('하이라이트 — 연속된 [강조] 구간이 통짜 네모 박스 하나로 그려진다', async ({ page }) => {
  await page.goto('/video-editor/?mode=cardnews&v=6');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-salguunni').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-classic').click();
  await page.getByTestId('title-input').fill('강조 박스 점검');
  await page.getByTestId('body-input').fill('[키워드 숫자부터 제목·본문·사진까지] 고칠 곳을 짚고');
  await page.waitForTimeout(700);

  // 캔버스에서 강조 박스 색(#FF6EA8) 가로 연속 구간을 찾는다.
  const scan = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const W = canvas.width;
    const H = canvas.height;
    const img = ctx.getImageData(0, 0, W, H).data;
    const isAccent = (i: number) => img[i] > 240 && img[i + 1] > 90 && img[i + 1] < 130 && img[i + 2] > 150 && img[i + 2] < 190;
    let bestRun = 0;
    let bestRunsAtRow = 0;
    for (let y = Math.floor(H * 0.25); y < Math.floor(H * 0.85); y += 2) {
      let run = 0;
      let runs = 0;
      let rowBest = 0;
      for (let x = 0; x < W; x += 1) {
        const i = (y * W + x) * 4;
        if (isAccent(i)) {
          run += 1;
          if (run === 1) runs += 1;
          if (run > rowBest) rowBest = run;
        } else {
          run = 0;
        }
      }
      if (rowBest > bestRun) {
        bestRun = rowBest;
        bestRunsAtRow = runs;
      }
    }
    return { bestRun, bestRunsAtRow };
  });

  // 단어별 박스였다면 단어 폭(200px 안팎)에서 끊긴다 — 통짜 박스는 400px 이상 이어져야 한다.
  expect(scan.bestRun, `accent run = ${JSON.stringify(scan)}`).toBeGreaterThan(400);
  expect(scan.bestRunsAtRow, `accent runs in that row = ${JSON.stringify(scan)}`).toBe(1);
});
