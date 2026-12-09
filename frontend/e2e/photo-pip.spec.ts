import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHOTO = path.join(HERE, 'fixtures', 'photo.jpg');
const DOWNLOADS = path.resolve(process.cwd(), '../../../downloads');

/**
 * 카드 위 사진 스티커(PiP) 실검증.
 *
 * ① 💬 말풍선·사진 탭 → 📷 사진 올리기 → 사진 추가
 * ② 미리보기 캔버스에 실제로 그려지는지(추가 전후 픽셀 차이 · 바뀐 영역 크기)
 * ③ PNG 내보내기에도 반영되는지(내보낸 두 PNG 의 픽셀 차이)
 * ④ 캔버스를 끌어 사진 위치가 바뀌는지
 * ⑤ 크기 90% 가 실제로 90% 폭으로 그려지는지
 * ⑥ 데스크톱·모바일 스크린샷 저장
 */

async function openCardnews(page: Page) {
  await page.goto('/video-editor/?mode=cardnews&v=7');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(700);
}

async function canvasDataUrl(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement;
    return c.toDataURL('image/png');
  });
}

/** 두 이미지(data URL)의 픽셀 차이 개수와 바뀐 영역의 크기 */
async function diffImages(
  page: Page,
  a: string,
  b: string,
): Promise<{ count: number; w: number; h: number }> {
  return page.evaluate(async ({ a, b }) => {
    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('이미지를 열 수 없습니다'));
        img.src = src;
      });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = Math.min(ia.naturalWidth, ib.naturalWidth);
    const h = Math.min(ia.naturalHeight, ib.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(ia, 0, 0);
    const da = ctx.getImageData(0, 0, w, h).data;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(ib, 0, 0);
    const db = ctx.getImageData(0, 0, w, h).data;
    let count = 0;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const d =
          Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        if (d > 24) {
          count += 1;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    return {
      count,
      w: maxX >= minX ? maxX - minX + 1 : 0,
      h: maxY >= minY ? maxY - minY + 1 : 0,
    };
  }, { a, b });
}

async function downloadPng(page: Page): Promise<Buffer> {
  await page.getByTestId('card-open-export').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /현재 장만 저장/ }).click(),
  ]);
  const file = await download.path();
  expect(file).toBeTruthy();
  return readFileSync(file!);
}

async function docOf(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('cardnews-studio:v1');
    return raw ? (JSON.parse(raw) as { cards: Array<{ photos?: Array<{ x: number; y: number; width: number }> }> }) : null;
  });
}

test('카드 위 사진(PiP) — 렌더 · 드래그 · 90% 크기 · PNG 반영', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await openCardnews(page);

  // 기준 PNG — 사진을 얹기 전
  const pngBefore = await downloadPng(page);
  const canvasBefore = await canvasDataUrl(page);

  // ① 탭 라벨이 ‘말풍선·사진’ 이고, 사진 올리기로 바로 들어간다
  await page.getByTestId('tab-sticker').click();
  await expect(page.getByTestId('tab-sticker')).toContainText('말풍선·사진');
  await page.getByTestId('sticker-mode-photo').click();
  await expect(page.getByTestId('photo-add')).toBeVisible();
  await expect(page.getByTestId('photo-empty')).toBeVisible();

  await page.getByTestId('photo-add-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('photo-item-0')).toBeVisible();
  await expect(page.getByTestId('photo-thumb-0')).toBeVisible();
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-photos', 'true');
  await page.waitForTimeout(900);

  // 사진이 실제로 그려졌는지 — 추가 전후 픽셀 차이
  const canvasAfter = await canvasDataUrl(page);
  const drawn = await diffImages(page, canvasBefore, canvasAfter);
  expect(drawn.count, '미리보기 캔버스에 사진 픽셀이 그려져야 합니다').toBeGreaterThan(5000);
  expect(drawn.w, '사진 폭이 카드 폭의 30% 이상이어야 합니다').toBeGreaterThan(1080 * 0.3);

  // ③ PNG 내보내기에도 반영 — 두 PNG 의 픽셀 차이
  const pngAfter = await downloadPng(page);
  const exported = await diffImages(
    page,
    `data:image/png;base64,${pngBefore.toString('base64')}`,
    `data:image/png;base64,${pngAfter.toString('base64')}`,
  );
  expect(exported.count, '내보낸 PNG 에도 사진이 들어가야 합니다').toBeGreaterThan(5000);

  // ④ 미리보기에서 사진을 끌어 옮기기
  const canvas = page.getByTestId('card-preview-canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const startX = box!.x + box!.width * 0.5;
  const startY = box!.y + box!.height * 0.5;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  const beforeDrag = await docOf(page);
  await page.mouse.move(startX + box!.width * 0.18, startY - box!.height * 0.12, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const afterDrag = await docOf(page);
  const photoBefore = beforeDrag?.cards[0]?.photos?.[0];
  const photoAfter = afterDrag?.cards[0]?.photos?.[0];
  expect(photoBefore).toBeTruthy();
  expect(photoAfter).toBeTruthy();
  expect(Math.abs((photoAfter!.x ?? 0) - (photoBefore!.x ?? 0))).toBeGreaterThan(6);
  await expect(page.getByTestId('photo-x')).toHaveValue(String(Math.round(photoAfter!.x)));

  // ⑤ 크기 90% 까지 — 가운데로 되돌린 뒤 슬라이더 끝으로 올리면 폭이 90% 로 그려진다
  await page.getByTestId('photo-reset').click();
  await page.waitForTimeout(300);
  await page.getByTestId('photo-size').focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(700);
  const docWide = await docOf(page);
  expect(docWide?.cards[0]?.photos?.[0]?.width).toBeCloseTo(0.9, 2);
  const canvasWide = await canvasDataUrl(page);
  const widened = await diffImages(page, canvasBefore, canvasWide);
  expect(widened.w, '크기 90% 면 폭이 972px 근처여야 합니다').toBeGreaterThan(1080 * 0.85);

  // 프레임 4종 모두 그려진다
  for (const frame of ['polaroid', 'dashed', 'rounded', 'none']) {
    await page.getByTestId(`photo-frame-${frame}`).click();
    await page.waitForTimeout(250);
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  }
  await page.getByTestId('photo-frame-polaroid').click();

  // 사진 삭제 → 캔버스가 기준으로 돌아온다
  await page.getByTestId('photo-delete').click();
  await expect(page.getByTestId('photo-empty')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-photos', 'false');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('스크린샷 — 카드뉴스 사진 얹기(데스크톱·모바일)', async ({ page }, testInfo) => {
  mkdirSync(DOWNLOADS, { recursive: true });
  await openCardnews(page);
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-mint').click();
  await page.waitForTimeout(500);
  await page.getByTestId('tab-sticker').click();
  await page.getByTestId('sticker-mode-photo').click();
  await page.getByTestId('photo-add-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('photo-item-0')).toBeVisible();
  await page.getByTestId('photo-frame-polaroid').click();
  // 제목을 가리지 않게 사진을 카드 아래쪽으로 끌어 내린다(끄는 동작도 함께 보여 준다)
  const cbox = await page.getByTestId('card-preview-canvas').boundingBox();
  if (cbox) {
    const cx = cbox.x + cbox.width / 2;
    const cy = cbox.y + cbox.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + cbox.height * 0.3, { steps: 10 });
    await page.mouse.up();
  }
  await page.getByTestId('photo-size').focus();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowLeft');
  // 토스트가 사라진 뒤 담는다(안내 문구가 화면을 가리지 않게)
  await page.waitForTimeout(2900);

  const mobile = testInfo.project.name === 'mobile';
  const out = path.join(
    DOWNLOADS,
    mobile ? '모두비-스튜디오-카드뉴스-사진-모바일.png' : '모두비-스튜디오-카드뉴스-사진.png',
  );
  if (mobile) {
    // 폰 화면은 카드와 편집 패널이 한 화면에 다 안 들어간다 — 한 장에 담기게 세로로 넓혀 찍는다.
    await page.setViewportSize({ width: 390, height: 2120 });
    await page.getByTestId('sticker-summary').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: out });
  } else {
    await page.getByTestId('sticker-summary').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: out });
  }
});
