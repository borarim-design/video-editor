import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const DOWNLOADS = path.resolve(process.cwd(), '../../../downloads/shape-elements');

/**
 * 카드뉴스 도형·요소 레이어 — 파워포인트 도형처럼 개별 편집.
 *  ① 테마(레트로 픽셀)를 적용하면 장식이 개별 선·모서리 요소로 펼쳐진다
 *  ② 캔버스에서 요소 하나를 탭해 선택 → 끌어 옮기기 → 그 요소만 삭제
 *     (다른 도형과 글자 서식은 그대로)
 *  ③ 새 도형을 넣고 색·두께를 수정 + 글자 서식(제목 색·크기 등)을 더 수정
 *  ④ 테마를 다시 골라도 내가 만진 도형과 글자 서식이 유지된다
 * 스크린샷은 downloads/shape-elements/ 에 저장한다.
 */

type DocLike = {
  themeId: string;
  cards: Array<{
    id: string;
    touched?: string[];
    shapes?: Array<{
      id: string;
      name: string;
      kind: string;
      x: number;
      y: number;
      w: number;
      h: number;
      fill?: string | null;
      stroke?: string | null;
      strokeWidth?: number;
      from?: string;
    }>;
    shapesTouched?: boolean;
    style: Record<string, unknown>;
  }>;
};

async function openCardnews(page: Page) {
  await page.goto('/video-editor/?mode=cardnews');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(500);
}

async function readDoc(page: Page): Promise<DocLike> {
  await page.waitForTimeout(650);
  return page.evaluate(() => JSON.parse(localStorage.getItem('cardnews-studio:v1') ?? '{}') as DocLike);
}

/** range 입력을 React 가 알아듣는 이벤트로 설정 */
async function setSlider(page: Page, testId: string, value: number) {
  await page.getByTestId(testId).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/** color 입력 설정 */
async function setColor(page: Page, testId: string, value: string) {
  await page.getByTestId(testId).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/** 캔버스 한 점의 RGB */
async function pixelAt(page: Page, xPct: number, yPct: number): Promise<[number, number, number]> {
  return page.evaluate(
    ({ px, py }) => {
      const canvas = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      const d = ctx.getImageData(Math.floor(px * canvas.width), Math.floor(py * canvas.height), 1, 1).data;
      return [d[0], d[1], d[2]] as [number, number, number];
    },
    { px: xPct, py: yPct },
  );
}

async function saveCanvas(page: Page, file: string) {
  const dataUrl = await page.evaluate(() =>
    (document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement).toDataURL('image/png'),
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function savePage(page: Page, file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: false });
}

test('도형 레이어 — 테마 장식을 개별로 골라 지우고, 새 도형·글자 서식을 더한다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  const tier = testInfo.project.name === 'mobile' ? 'mobile' : 'desktop';

  await openCardnews(page);

  // ① 테마 적용 — 레트로 픽셀(장식이 4면 테두리 + 모서리 4개로 펼쳐진다)
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-retro').click();
  await page.waitForTimeout(600);

  await expect(page.getByTestId('shape-count')).toHaveText('8개');
  await expect(page.locator('[data-shape-name="왼쪽 테두리"]')).toBeVisible();
  await expect(page.locator('[data-shape-name="윗 테두리"]')).toBeVisible();
  const afterTheme = await readDoc(page);
  expect(afterTheme.cards[0].shapes?.length).toBe(8);
  expect(afterTheme.cards[0].style.titleFont).toBe('Galmuri11');
  expect(afterTheme.cards[0].style.titleSize).toBe(76);
  expect(afterTheme.cards[0].shapesTouched).toBeFalsy();

  // 왼쪽 테두리 픽셀은 검정(#1A1A1A), 배경은 노랑(#FAED27)
  const leftBefore = await pixelAt(page, 0.024, 0.5);
  expect(leftBefore[0]).toBeLessThan(50);
  expect(leftBefore[1]).toBeLessThan(50);
  await saveCanvas(page, path.join(DOWNLOADS, `${tier}-01-before-delete.png`));
  await savePage(page, path.join(DOWNLOADS, `${tier}-01-before-delete-page.png`));

  // ② 캔버스에서 윗 테두리를 탭해 선택 → 끌어 옮기기 → 삭제
  const canvas = page.getByTestId('card-preview-canvas');
  const cbox = (await canvas.boundingBox())!;
  const tapX = cbox.x + cbox.width * 0.5;
  const tapY = cbox.y + cbox.height * (26 / 1350);
  await page.mouse.click(tapX, tapY);
  await expect(page.getByTestId('shape-editor')).toBeVisible();
  await expect(page.getByTestId('shape-name')).toHaveValue('윗 테두리');

  // 끌어서 오른쪽으로 이동
  const beforeDrag = await readDoc(page);
  const topBefore = beforeDrag.cards[0].shapes!.find((s) => s.name === '윗 테두리')!;
  await page.mouse.move(tapX, tapY);
  await page.mouse.down();
  await page.mouse.move(tapX + cbox.width * 0.06, tapY + cbox.height * 0.03, { steps: 10 });
  await page.mouse.up();
  const afterDrag = await readDoc(page);
  const topAfter = afterDrag.cards[0].shapes!.find((s) => s.name === '윗 테두리')!;
  expect(topAfter.x).toBeGreaterThan(topBefore.x + 2);
  expect(topAfter.y).toBeGreaterThan(topBefore.y + 1);

  // 이 요소만 삭제 — 나머지 도형 7개와 글자 서식은 그대로
  await page.getByTestId('shape-delete').click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('shape-count')).toHaveText('7개');
  await expect(page.locator('[data-shape-name="윗 테두리"]')).toHaveCount(0);
  await expect(page.locator('[data-shape-name="왼쪽 테두리"]')).toBeVisible();
  const afterDelete = await readDoc(page);
  expect(afterDelete.cards[0].shapes?.length).toBe(7);
  expect(afterDelete.cards[0].shapesTouched).toBe(true);
  // 글자 서식 보존
  expect(afterDelete.cards[0].style.titleFont).toBe('Galmuri11');
  expect(afterDelete.cards[0].style.titleSize).toBe(76);
  expect(afterDelete.cards[0].style.bodySize).toBe(34);
  expect(afterDelete.cards[0].style.textColor).toBe('#1A1A1A');
  // 왼쪽 테두리는 캔버스에 그대로 남아 있다
  const leftStill = await pixelAt(page, 0.024, 0.5);
  expect(leftStill[0]).toBeLessThan(50);
  await saveCanvas(page, path.join(DOWNLOADS, `${tier}-02-after-single-delete.png`));

  // ③ 새 도형 추가 — 사각 테두리 + 4면 외곽선
  await page.getByTestId('shape-add-box').click();
  await page.waitForTimeout(400);
  await expect(page.getByTestId('shape-count')).toHaveText('8개');
  await expect(page.getByTestId('shape-editor')).toBeVisible();
  await expect(page.getByTestId('shape-name')).toHaveValue('사각 테두리');
  await setSlider(page, 'shape-stroke-width', 12);
  await setColor(page, 'shape-stroke-color', '#00ff00');
  await page.waitForTimeout(400);
  const afterAdd = await readDoc(page);
  const box = afterAdd.cards[0].shapes!.find((s) => s.name === '사각 테두리')!;
  expect(box.from).toBe('user');
  expect(box.stroke).toBe('#00ff00');
  expect(box.strokeWidth).toBe(12);

  await page.getByTestId('shape-add-outline4').click();
  await page.waitForTimeout(400);
  await expect(page.getByTestId('shape-count')).toHaveText('12개');
  await expect(page.getByTestId('shape-name')).toHaveValue('윗 테두리');
  await savePage(page, path.join(DOWNLOADS, `${tier}-03-shape-panel.png`));

  // 글자 서식 추가 수정 — 제목 색·크기, 하이라이트 박스 색·모서리
  await page.getByTestId('tab-text').click();
  await setSlider(page, 'title-size', 96);
  await page.waitForTimeout(300);
  await page.getByTestId('tab-design').click();
  await page.locator('[data-testid="text-elements-acc"] summary').click();
  await setColor(page, 'el-title-color', '#ff3366');
  await setColor(page, 'el-hl-fill', '#00ffd5');
  await page.getByTestId('el-hl-radius-round').click();
  await page.waitForTimeout(400);

  const afterTextEdit = await readDoc(page);
  expect(afterTextEdit.cards[0].style.titleSize).toBe(96);
  expect(afterTextEdit.cards[0].style.textColor).toBe('#ff3366');
  expect(afterTextEdit.cards[0].style.hlFill).toBe('#00ffd5');
  expect(afterTextEdit.cards[0].style.hlRadius).toBe(28);
  expect(afterTextEdit.cards[0].touched).toEqual(
    expect.arrayContaining(['titleSize', 'textColor', 'hlFill', 'hlRadius']),
  );
  // 도형은 그대로 12개
  expect(afterTextEdit.cards[0].shapes?.length).toBe(12);

  // ④ 테마를 다시 골라도 내가 만진 도형·글자 서식은 유지된다
  await page.getByTestId('theme-charcoal').click();
  await page.waitForTimeout(600);
  await expect(page.getByTestId('shape-count')).toHaveText('12개');
  const afterRetheme = await readDoc(page);
  expect(afterRetheme.themeId).toBe('charcoal');
  expect(afterRetheme.cards[0].shapes?.length).toBe(12);
  expect(afterRetheme.cards[0].style.titleSize).toBe(96);
  expect(afterRetheme.cards[0].style.textColor).toBe('#ff3366');
  // 테마 배경은 새 테마 것
  expect(afterRetheme.cards[0].style.bgSolid).toBe('#2B2B2E');
  await saveCanvas(page, path.join(DOWNLOADS, `${tier}-04-after-text-edit.png`));
  await savePage(page, path.join(DOWNLOADS, `${tier}-04-after-text-edit-page.png`));

  // 모바일 패널이 가로로 넘치지 않는지
  const overflow = await page.evaluate(() => {
    const panel = document.querySelector('.panel') as HTMLElement | null;
    return panel ? panel.scrollWidth - panel.clientWidth : 0;
  });
  expect(overflow, `panel horizontal overflow = ${overflow}`).toBeLessThanOrEqual(1);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('요소별 서식 — 살구언니 다크 피드백 라벨 박스 색·테두리도 따로 조절한다', async ({ page }) => {
  await openCardnews(page);
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-salguunni').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-feedback').click();
  await page.getByTestId('feedback-fill-sample').click();
  await page.waitForTimeout(500);

  // 기본 흰 박스(#FFFFFF)·핑크 박스(#FF6EA8) 확인
  const white0 = await pixelAt(page, 0.13, 0.325);
  expect(white0[0]).toBeGreaterThan(240);
  expect(white0[1]).toBeGreaterThan(240);

  await page.getByTestId('tab-design').click();
  await page.locator('[data-testid="text-elements-acc"] summary').click();
  await setColor(page, 'el-fb-white-box', '#00ff00');
  await setColor(page, 'el-fb-pink-box', '#0000ff');
  await page.getByTestId('el-fb-border').click();
  await setSlider(page, 'el-fb-border-width', 10);
  await page.waitForTimeout(500);

  const white1 = await pixelAt(page, 0.13, 0.325);
  expect(white1[1]).toBeGreaterThan(220);
  expect(white1[0]).toBeLessThan(80);
  const pink1 = await pixelAt(page, 0.87, 0.675);
  expect(pink1[2]).toBeGreaterThan(220);
  expect(pink1[0]).toBeLessThan(80);

  const doc = await readDoc(page);
  expect(doc.cards[0].style.fbWhiteBox).toBe('#00ff00');
  expect(doc.cards[0].style.fbPinkBox).toBe('#0000ff');
  expect(doc.cards[0].style.fbBoxBorder).toBe(true);
  expect(doc.cards[0].style.fbBoxBorderWidth).toBe(10);
  // 글자 서식은 그대로
  expect(doc.cards[0].style.titleFont).toBe('Pretendard');
  expect(doc.cards[0].style.titleSize).toBe(68);

  // 되돌리기
  await page.getByTestId('el-fb-reset').click();
  await page.waitForTimeout(400);
  const white2 = await pixelAt(page, 0.13, 0.325);
  expect(white2[0]).toBeGreaterThan(240);
  expect(white2[1]).toBeGreaterThan(240);
});

test('하이라이트 박스 — 색 override 와 둥근 모서리가 캔버스에 그려진다', async ({ page }) => {
  await openCardnews(page);
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-salguunni').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-classic').click();
  await page.getByTestId('title-input').fill('하이라이트 점검');
  await page.getByTestId('body-input').fill('[강조 박스] 확인');
  await page.waitForTimeout(500);

  await page.getByTestId('tab-design').click();
  await page.locator('[data-testid="text-elements-acc"] summary').click();
  await setColor(page, 'el-hl-fill', '#00ffd5');
  await page.getByTestId('el-hl-radius-round').click();
  await page.waitForTimeout(500);

  const scan = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const W = canvas.width;
    const H = canvas.height;
    const img = ctx.getImageData(0, 0, W, H).data;
    const isTeal = (i: number) => img[i] < 90 && img[i + 1] > 200 && img[i + 2] > 170;
    let count = 0;
    let minX = W;
    let minY = H;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (isTeal((y * W + x) * 4)) {
          count += 1;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (count === 0) return { count, cornerTeal: false, midTeal: false, minX, minY, maxX, maxY };
    const at = (x: number, y: number) => isTeal((y * W + x) * 4);
    const midY = Math.round((minY + maxY) / 2);
    const midX = Math.round((minX + maxX) / 2);
    // 박스 왼쪽 중앙(가장자리)은 칠해지고, 둥근 모서리의 바깥 귀퉁이는 배경색이어야 한다
    return {
      count,
      cornerTeal: at(minX + 1, minY + 1),
      midTeal: at(minX + 2, midY) && at(midX, midY),
      minX,
      minY,
      maxX,
      maxY,
    };
  });
  expect(scan.count, `teal highlight pixels = ${JSON.stringify(scan)}`).toBeGreaterThan(1500);
  expect(scan.midTeal, '하이라이트 박스 가운데가 새 색으로 칠해진다').toBe(true);
  expect(scan.cornerTeal, `둥근 모서리 귀퉁이는 비어 있어야 한다 (${JSON.stringify(scan)})`).toBe(false);
});
