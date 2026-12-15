import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_A = path.join(HERE, 'fixtures', 'sample-a.webm');
const SHOTS = path.join(HERE, 'screenshots');

/**
 * 크로플(VLLO) 스타일 4종 회귀 — 2026-12-15 보라님이 보낸 스크린샷 4장.
 *
 *  ① 텍스트 화면 배경(IMG_2789) — 다크 도트·모눈·깅엄·그라데이션 17종
 *  ② 그라데이션·테두리 말풍선(IMG_2788)
 *  ③ 라벨·폭발 배지·별표 강조(IMG_2787)
 *  ④ 자막 스타일 — 말풍선·투톤·네모 박스(C2DC5F65)
 *
 * 데스크톱(1280×900)과 모바일(390×844)에서 같은 흐름을 돌리고, 캔버스 픽셀을
 * 재서 판단한다(배경이 실제로 밝아졌는지, 자막·라벨 잉크가 찍혔는지).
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

test.describe('크로플 스타일 — 배경·말풍선·라벨·자막', () => {
  test('모두비 컷: 텍스트 화면 배경 · 그라데이션 말풍선 · 라벨 타이틀 · 크로플 자막', async ({ page }, testInfo) => {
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

    // ---------------------------------------------------------------- ① 텍스트 화면 배경
    await page.getByTestId('tool-bg').click();
    await page.getByTestId('bg-kind-screen').click();
    await expect(page.getByTestId('bg-screen-grid').locator('button')).toHaveCount(17);
    await page.getByTestId('bg-shrink-85').click();
    await page.waitForTimeout(300);

    const bgBand: Box = { x: 0.02, y: 0.02, w: 0.96, h: 0.08 };
    await page.getByTestId('bg-screen-screen-dark-dot').click();
    await page.waitForTimeout(500);
    const dark = await brightness(page, bgBand);
    expect(dark, '다크 도트 배경은 어두워야 한다').toBeLessThan(90);

    await page.getByTestId('bg-screen-screen-grid-white').click();
    await page.waitForTimeout(500);
    const white = await brightness(page, bgBand);
    expect(white, '화이트 모눈 배경은 밝아야 한다').toBeGreaterThan(180);
    expect(white - dark, '두 배경의 밝기가 뚜렷이 다르다').toBeGreaterThan(60);

    // 다크 도트로 되돌려 말풍선·자막이 잘 보이게
    await page.getByTestId('bg-screen-screen-dark-dot').click();
    await page.waitForTimeout(400);
    const darkBand: Box = { x: 0.02, y: 0.02, w: 0.4, h: 0.06 };
    // 도트가 찍혀 있어야 한다(단색 검정이 아니다)
    expect(await ink(page, darkBand, 90), '다크 도트 무늬가 보인다').toBeGreaterThan(0.004);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-bg-dark.png`));
    await closeSheet(page);

    // ---------------------------------------------------------------- ② 그라데이션·테두리 말풍선
    const bubbleArea: Box = { x: 0.1, y: 0.12, w: 0.8, h: 0.55 };
    await page.getByTestId('tool-sticker').click();
    await page.getByTestId('bubble-add').click();
    await expect(page.getByTestId('bubble-detail')).toBeVisible();
    for (const color of ['grad-sky', 'grad-pink', 'grad-mint', 'grad-lavender', 'grad-lime', 'grad-silver', 'grad-charcoal', 'outline-white', 'outline-ink']) {
      await page.getByTestId(`bubble-color-${color}`).click();
      await page.waitForTimeout(160);
      expect(await ink(page, bubbleArea, 420), `말풍선 ${color} 가 그려진다`).toBeGreaterThan(0.01);
    }
    await page.getByTestId('bubble-color-grad-pink').click();
    await page.waitForTimeout(200);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-bubble-grad.png`));
    await closeSheet(page);

    // ---------------------------------------------------------------- ③ 라벨·폭발 배지·별표 타이틀
    await page.getByTestId('tool-hook').click();
    await page.getByTestId('hook-add').click();
    await expect(page.getByTestId('text-input')).toBeVisible();
    const hookBand: Box = { x: 0.04, y: 0.05, w: 0.92, h: 0.3 };
    for (const preset of [
      'crop-label-magenta',
      'crop-label-lime',
      'crop-label-butter',
      'crop-label-black',
      'crop-label-white',
      'crop-label-burgundy',
      'crop-capsule',
      'crop-burst-badge',
      'crop-asterisk',
    ]) {
      await page.getByTestId(`hook-preset-${preset}`).click();
      await page.waitForTimeout(230);
      expect(await ink(page, hookBand, 60), `라벨 프리셋 ${preset} 가 그려진다`).toBeGreaterThan(0.02);
    }
    await page.getByTestId('hook-preset-crop-burst-badge').click();
    await closeSheet(page);
    // 등장 애니메이션이 끝난 시점에서 찍어야 배지 색이 그대로 보인다
    await scrubTo(page, 1.2);
    await page.waitForTimeout(300);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-label-burst.png`));

    // ---------------------------------------------------------------- ④ 자막 스타일
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('안녕하세요 크로플입니다');
    await expect(page.getByTestId('text-style-grid')).toBeVisible();
    await closeSheet(page);
    // 등장 페이드가 끝난 시점으로 옮겨야 글자가 보인다
    await scrubTo(page, 2.2);
    await page.getByTestId('tool-text').click();
    await page.waitForTimeout(250);

    const textBand: Box = { x: 0.08, y: 0.58, w: 0.84, h: 0.22 };
    for (const preset of ['crop-bubble', 'crop-two-tone', 'crop-two-tone-mint', 'crop-box-pink', 'crop-box-mint', 'crop-box-black', 'crop-box-white', 'crop-burst', 'crop-sparkle']) {
      await page.getByTestId(`text-style-${preset}`).click();
      await page.waitForTimeout(230);
      expect(await ink(page, textBand, 70), `자막 프리셋 ${preset} 가 그려진다`).toBeGreaterThan(0.02);
    }

    // 네모 박스 자막 — 핑크 박스가 글자 뒤에 깔린다(핑크 픽셀 비율)
    await page.getByTestId('text-style-crop-box-pink').click();
    await page.waitForTimeout(260);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-subtitle-box.png`));
    const pinkBand: Box = { x: 0.1, y: 0.66, w: 0.8, h: 0.16 };
    const pink = await page.evaluate((b) => {
      const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      const data = ctx.getImageData(
        Math.floor(b.x * canvas.width),
        Math.floor(b.y * canvas.height),
        Math.max(1, Math.floor(b.w * canvas.width)),
        Math.max(1, Math.floor(b.h * canvas.height)),
      ).data;
      let hit = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 180 && data[i + 2] > 120 && data[i + 1] < 200) hit += 1;
        n += 1;
      }
      return hit / Math.max(1, n);
    }, pinkBand);
    expect(pink, '핑크 네모 박스가 깔린다').toBeGreaterThan(0.01);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-subtitle-box.png`));

    // 투톤 자막 — 둘째 줄이 핑크로 다르게 칠해진다
    await page.getByTestId('text-style-crop-two-tone').click();
    await page.waitForTimeout(260);
    await snapCanvas(page, path.join(SHOTS, `${testInfo.project.name}-croffle-subtitle-two-tone.png`));

    expect(errors, `콘솔 에러 0건: ${errors.join(' | ')}`).toEqual([]);
  });

  test('카드뉴스: 화면 배경 · 그라데이션 말풍선 · 라벨 서브 태그', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto('/video-editor/?mode=cardnews&v=6');
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');

    await page.getByTestId('paste-text').fill('크로플 감성 카드뉴스\n\n본문 첫 장이에요. [강조]도 넣어 봐요.\n\n두 번째 장은 배경을 바꿔요.');
    await page.getByTestId('generate').click();
    const confirm = page.getByTestId('confirm-generate');
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await expect(page.getByTestId('card-count')).toContainText('3장');

    // ① 텍스트 화면 배경
    await page.getByTestId('tab-design').click();
    await page.getByTestId('bg-mode-screen').click();
    await expect(page.getByTestId('screen-grid').locator('button')).toHaveCount(17);
    await page.getByTestId('screen-screen-dark-dot').click();
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
    await page.waitForTimeout(400);
    await page.getByTestId('screen-screen-grid-white').click();
    await page.waitForTimeout(400);

    // ② 그라데이션 말풍선
    await page.getByTestId('tab-sticker').click();
    await page.getByTestId('sticker-add').click();
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-stickers', 'true');
    for (const style of ['grad-sky', 'grad-pink', 'grad-mint', 'outline-white', 'outline-ink']) {
      await page.getByTestId(`sticker-style-${style}`).click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
      await page.waitForTimeout(120);
    }

    // ③ 라벨 서브 태그 — 각진 네모 · 폭발 · 별표
    await page.getByTestId('tab-text').click();
    for (const label of ['각진 네모 라벨', '폭발 라벨', '별표 데코']) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
      await page.waitForTimeout(150);
    }
    await expect(page.getByTestId('subtag-current')).toHaveText('별표 데코');

    await page.getByTestId('card-preview-canvas').screenshot({
      path: path.join(SHOTS, `${testInfo.project.name}-croffle-cardnews.png`),
    });
    expect(errors, `콘솔 에러 0건: ${errors.join(' | ')}`).toEqual([]);
  });
});
