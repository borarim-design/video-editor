import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_A = path.join(HERE, 'fixtures', 'sample-a.webm');
const SHOTS = path.join(HERE, 'screenshots');

/**
 * 카드뉴스 디자인 이식 E2E — 말풍선 스티커(6모양 × 9색 × 9꼬리), 빈속 3D ·
 * 네온 글로우, 브라우저 창 · 레트로 픽셀 프레임이 **실제 캔버스에** 그려지는지
 * 데스크톱(1280×900)과 모바일(390×844)에서 같은 흐름으로 확인한다.
 *
 * 픽셀을 재서 판단한다 — 흰 말풍선이 덮였는지(백색 비율), 빈속일 때 안쪽이
 * 비었는지, 글로우가 번지는지(밝기 상승), 프레임이 테두리에 얹히는지.
 * 샘플 영상은 파란 배경(밝기 ≈ 76)이라 흰색·검정이 모두 배경과 구분된다.
 */

type Box = { x: number; y: number; w: number; h: number };

/** 박스 안에서 세 채널 합이 threshold 를 넘는 픽셀 비율 */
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

/** 박스 안 평균 밝기(0~255) */
async function brightness(page: Page, box: Box): Promise<number> {
  return page.evaluate((b) => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const x = Math.max(0, Math.floor(b.x * canvas.width));
    const y = Math.max(0, Math.floor(b.y * canvas.height));
    const w = Math.max(1, Math.min(canvas.width - x, Math.floor(b.w * canvas.width)));
    const h = Math.max(1, Math.min(canvas.height - y, Math.floor(b.h * canvas.height)));
    const data = ctx.getImageData(x, y, w, h).data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      n += 1;
    }
    return sum / Math.max(1, n);
  }, box);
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

test.describe('말풍선 · 빈속 3D · 글로우 · 프레임 장식', () => {
  test('6모양·9색·9꼬리 말풍선과 빈속·글로우·프레임이 캔버스에 그려진다', async ({ page }, testInfo) => {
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
    await closeSheet(page);
    await page.waitForTimeout(700);

    // ---------------------------------------------------------------- 1. 말풍선 스티커
    const bubbleArea: Box = { x: 0.1, y: 0.12, w: 0.8, h: 0.55 };
    const baseline = await brightness(page, bubbleArea);

    await page.getByTestId('tool-sticker').click();
    await page.getByTestId('bubble-add').click();
    await expect(page.getByTestId('bubble-detail')).toBeVisible();
    await page.waitForTimeout(200);

    const whiteBubble = await ink(page, bubbleArea, 600);
    expect(whiteBubble, '흰 말풍선이 캔버스에 그려져야 한다').toBeGreaterThan(0.02);
    expect(Math.abs((await brightness(page, bubbleArea)) - baseline), '말풍선이 영상 위에 얹힌다').toBeGreaterThan(1);

    // 모양 6종이 모두 그려진다
    for (const shape of ['imessage', 'comic', 'handdrawn', 'glass', 'cloud', 'burst']) {
      await page.getByTestId(`bubble-shape-${shape}`).click();
      await page.waitForTimeout(170);
      expect(await ink(page, bubbleArea, 600), `${shape} 모양이 그려져야 한다`).toBeGreaterThan(0.01);
    }

    // 색 9종 — 어떤 색이든 영상 배경(파란색)과 밝기가 달라진다
    await page.getByTestId('bubble-shape-imessage').click();
    for (const color of ['white', 'yellow', 'pink', 'lime', 'black', 'sky', 'coral', 'blue', 'kakao']) {
      await page.getByTestId(`bubble-color-${color}`).click();
      await page.waitForTimeout(110);
      expect(Math.abs((await brightness(page, bubbleArea)) - baseline), `색 ${color}`).toBeGreaterThan(1);
    }
    await page.getByTestId('bubble-color-white').click();
    await page.waitForTimeout(120);

    // 꼬리 9방향
    for (const tail of ['bottom', 'bottom-left', 'bottom-right', 'top', 'top-left', 'top-right', 'left', 'right', 'bottom']) {
      await page.getByTestId(`bubble-tail-${tail}`).click();
      await page.waitForTimeout(80);
      expect(await ink(page, bubbleArea, 600), `꼬리 ${tail}`).toBeGreaterThan(0.01);
    }

    // 글자·크기
    await page.getByTestId('bubble-text').fill('말풍선 스티커');
    await page.getByTestId('bubble-size').fill('9');
    await page.waitForTimeout(200);

    // 미리보기에서 끌어 옮긴다 — 화면 좌표가 바뀌면 말풍선 x 값도 바뀐다
    const canvas = page.getByTestId('preview-canvas');
    const cbox = (await canvas.boundingBox())!;
    const startX = Number(await page.getByTestId('bubble-x').inputValue());
    await page.mouse.move(cbox.x + cbox.width * 0.42, cbox.y + cbox.height * 0.32);
    await page.mouse.down();
    await page.mouse.move(cbox.x + cbox.width * 0.62, cbox.y + cbox.height * 0.45, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Number(await page.getByTestId('bubble-x').inputValue()), { timeout: 5000 }).not.toBe(startX);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-bubble-sticker.png`));

    // ---------------------------------------------------------------- 2. 빈속 3D · 네온 글로우
    await closeSheet(page);
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('가나다');
    // 등장 페이드가 끝난 시점으로 옮겨야 글자가 보인다
    await closeSheet(page);
    await scrubTo(page, 1.2);
    await page.getByTestId('tool-text').click();
    await page.waitForTimeout(200);

    // 자막 프리셋이 실제 스타일을 입힌다 — 제주 빈속 3D 는 흰 외곽선만 남긴다
    const textBand: Box = { x: 0.12, y: 0.7, w: 0.76, h: 0.15 };
    await page.getByRole('button', { name: '제주 빈속 3D', exact: true }).click();
    await page.waitForTimeout(340);
    const hollowInk = await ink(page, textBand, 620);
    expect(hollowInk, '빈속이라도 흰 외곽선은 그려진다').toBeGreaterThan(0.003);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-hollow-3d.png`));

    // 같은 색으로 채우기를 켜면 안쪽이 채워져 흰 픽셀이 늘어난다
    await page.getByTestId('effect-hollow').uncheck();
    await page.waitForTimeout(320);
    const filledInk = await ink(page, textBand, 620);
    expect(filledInk, '빈속을 끄면 글자 안쪽이 채워진다').toBeGreaterThan(hollowInk * 1.15);

    // 네온 글로우 — 외곽선 없이 빛그림자만 얹으면 글자 둘레가 밝아진다
    await page.getByRole('button', { name: '네온 글로우', exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByTestId('effect-hollow').uncheck();
    await page.getByTestId('effect-glow').fill('0');
    await page.waitForTimeout(320);
    const noGlow = await brightness(page, textBand);
    await page.getByTestId('effect-glow').fill('100');
    await page.waitForTimeout(360);
    const withGlow = await brightness(page, textBand);
    expect(withGlow, '글로우는 글자 둘레로 번진다').toBeGreaterThan(noGlow + 0.4);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-glow-soft.png`));

    // 꼬리 달린 말풍선 자막
    await page.getByRole('button', { name: '말풍선 자막', exact: true }).click();
    await page.waitForTimeout(340);
    // 꼬리 달린 흰 박스가 글자 뒤에 깔린다(박스가 영역을 거의 채운다)
    expect(await ink(page, { x: 0.12, y: 0.7, w: 0.76, h: 0.13 }, 600), '말풍선 박스').toBeGreaterThan(0.25);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-bubble-subtitle.png`));
    await closeSheet(page);

    // ---------------------------------------------------------------- 3. 프레임 장식
    await page.getByTestId('tool-look').click();
    await expect(page.getByTestId('frame-decor')).toBeVisible();
    const topBand: Box = { x: 0.06, y: 0.012, w: 0.88, h: 0.06 };
    const beforeTop = await brightness(page, topBand);
    await page.getByTestId('frame-browser-toggle').click();
    await expect(page.getByTestId('frame-browser-controls')).toBeVisible();
    await page.waitForTimeout(320);
    const withBrowser = await brightness(page, topBand);
    expect(withBrowser, '브라우저 창의 밝은 상단 바').toBeGreaterThan(beforeTop + 4);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-browser-frame.png`));

    // 어두운 창으로 바꾸면 상단 바가 어두워진다
    await page.getByRole('button', { name: '어두운 창' }).click();
    await page.waitForTimeout(300);
    expect(await brightness(page, topBand)).toBeLessThan(withBrowser);
    await page.getByTestId('frame-browser-toggle').click();
    await page.waitForTimeout(200);

    // 픽셀 테두리 — 화면 가장자리를 어두운 띠로 덮는다
    const edgeBand: Box = { x: 0, y: 0.25, w: 0.01, h: 0.5 };
    const beforeEdge = await brightness(page, edgeBand);
    await page.getByTestId('frame-pixel-toggle').click();
    await expect(page.getByTestId('frame-pixel-controls')).toBeVisible();
    await page.waitForTimeout(320);
    const withPixel = await brightness(page, edgeBand);
    expect(withPixel, '픽셀 테두리는 가장자리를 덮는다').toBeLessThan(beforeEdge - 2);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-pixel-frame.png`));

    expect(errors, errors.join('\n')).toEqual([]);
  });
});
