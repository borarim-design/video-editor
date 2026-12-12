import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHOTO = path.join(HERE, 'fixtures', 'photo.jpg');

/**
 * 카드뉴스 — 테마는 ‘초안용’:
 *  ① 테마를 다시 골라도 내가 맞춘 글자 크기·폰트가 되돌아가지 않는다
 *  ② 사진 배경 어둡게(딤)를 슬라이드별로 조절하면 캔버스에 바로 반영된다
 *  ③ 복제는 템플릿(스타일·배경 사진 위치·어둡기)을 그대로 유지하고 사진만 바꿀 수 있다
 */

async function openCardnews(page: Page) {
  await page.goto('/video-editor/?mode=cardnews');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
}

/** 저장된 문서(자동저장) 읽기 */
async function readDoc(page: Page) {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem('cardnews-studio:v1') ?? '{}') as {
      themeId: string;
      cards: Array<{
        id: string;
        title: string;
        body: string;
        touched?: string[];
        style: Record<string, unknown> & {
          titleSize?: number;
          bodySize?: number;
          titleFont?: string;
          fit?: string;
          textOffsetY?: number;
          photo?: { dim?: number; scale?: number } | null;
        };
      }>;
    },
  );
}

/** range 슬라이더를 React 가 알아듣는 input 이벤트로 설정 */
async function setSlider(page: Page, testId: string, value: number) {
  await page.getByTestId(testId).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/** 캔버스 평균 밝기(0~255) — 어둡게 슬라이더가 실제 그림에 반영됐는지 확인용 */
async function canvasBrightness(page: Page) {
  return page.evaluate(() => {
    const c = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement | null;
    if (!c) return -1;
    const ctx = c.getContext('2d');
    if (!ctx) return -1;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4 * 37) {
      sum += d[i] + d[i + 1] + d[i + 2];
      n += 3;
    }
    return sum / n;
  });
}

test('카드뉴스 — 테마를 다시 골라도 내가 맞춘 글자 설정이 유지된다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await openCardnews(page);

  // 1) 테마 하나 고르고 (초안), 글·강조 탭에서 제목 크기·폰트를 직접 바꾼다
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-taptap').click();
  await page.getByTestId('tab-text').click();
  await page.getByTestId('title-font').selectOption({ index: 2 });
  await setSlider(page, 'title-size', 132);
  await setSlider(page, 'text-offset-y', 40);
  await page.waitForTimeout(600);

  const afterEdit = await readDoc(page);
  const edited = afterEdit.cards[0];
  expect(edited.style.titleSize).toBe(132);
  expect(edited.style.fit).toBe('fixed');
  expect(edited.style.textOffsetY).toBe(40);
  expect(edited.touched).toContain('titleSize');
  const myFont = edited.style.titleFont;

  // 2) 다른 테마를 고른다 — 배경은 바뀌지만 내 글자 설정은 그대로여야 한다
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-charcoal').click();
  await expect(page.getByTestId('card-toast')).toContainText('그대로 뒀어요');
  await page.waitForTimeout(700);

  const afterTheme = await readDoc(page);
  const kept = afterTheme.cards[0];
  expect(afterTheme.themeId).toBe('charcoal');
  expect(kept.style.titleSize).toBe(132);
  expect(kept.style.fit).toBe('fixed');
  expect(kept.style.textOffsetY).toBe(40);
  expect(kept.style.titleFont).toBe(myFont);
  // 배경은 새 테마 값으로 채워진다
  expect(kept.style.bgSolid).toBe('#2B2B2E');

  // 3) 다른 장으로 옮겼다 돌아와도 값이 유지된다(리렌더·이동)
  await page.getByTestId('thumb-1').click();
  await page.getByTestId('thumb-0').click();
  await page.waitForTimeout(500);
  const afterMove = await readDoc(page);
  expect(afterMove.cards[0].style.titleSize).toBe(132);
  expect(afterMove.cards[0].style.titleFont).toBe(myFont);

  // 4) ‘테마 처음 상태로’는 사용자가 명시적으로 눌렀을 때만 되돌린다
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-reset').click();
  await page.waitForTimeout(600);
  const afterReset = await readDoc(page);
  expect(afterReset.cards[0].style.titleSize).not.toBe(132);
  expect(afterReset.cards[0].touched).toBeUndefined();

  await page.getByTestId('tab-text').click();
  await page.screenshot({ path: `e2e/screenshots/cardnews-${testInfo.project.name}-custom-ui.png` });
  await page.getByTestId('card-frame').screenshot({
    path: `e2e/screenshots/cardnews-${testInfo.project.name}-custom.png`,
  });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('카드뉴스 — 고른 글자 크기가 카드 밖으로 넘치면 알려 준다', async ({ page }) => {
  await openCardnews(page);
  await page.getByTestId('tab-text').click();
  await setSlider(page, 'title-size', 150);
  await setSlider(page, 'text-offset-y', 200);
  await page.waitForTimeout(700);

  await expect(page.getByTestId('text-overflow')).toBeVisible();
  await page.getByTestId('fit-auto-on').click();
  await page.waitForTimeout(700);
  await expect(page.getByTestId('text-overflow')).toBeHidden();
  expect((await readDoc(page)).cards[0].style.fit).toBe('auto');
});

test('카드뉴스 — 사진 배경 어둡게를 슬라이드별로 조절하면 캔버스에 반영된다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await openCardnews(page);
  await page.getByTestId('tab-design').click();
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('bg-photo-dim')).toBeVisible();
  await page.waitForTimeout(800);

  const at25 = await canvasBrightness(page);
  await setSlider(page, 'bg-photo-dim', 0);
  await page.waitForTimeout(400);
  const at0 = await canvasBrightness(page);
  expect(at0).toBeGreaterThan(at25 + 10); // 기본 25% 보다 밝게

  await setSlider(page, 'bg-photo-dim', 75);
  await page.waitForTimeout(500);
  const at75 = await canvasBrightness(page);
  expect(at75).toBeLessThan(at25 - 20); // 확실히 어두워진다

  // 슬라이드별 값 — 다른 장은 영향을 받지 않는다
  await page.getByTestId('thumb-1').click();
  await page.waitForTimeout(300);
  const otherCard = (await readDoc(page)).cards[1];
  expect(otherCard.style.photo).toBeNull();

  // 빠른 선택 버튼도 같은 값으로 맞춘다
  await page.getByTestId('thumb-0').click();
  await page.getByTestId('bg-dim-40').click();
  await page.waitForTimeout(400);
  expect((await readDoc(page)).cards[0].style.photo?.dim).toBe(40);

  await page.getByTestId('card-frame').screenshot({
    path: `e2e/screenshots/cardnews-${testInfo.project.name}-dim.png`,
  });

  // 카드 위 사진(PiP)도 어둡게 조절이 된다
  await page.getByTestId('tab-sticker').click();
  await page.getByTestId('sticker-mode-photo').click();
  await page.getByTestId('photo-add-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('photo-item-0')).toBeVisible();
  await page.waitForTimeout(700);
  const beforePip = await canvasBrightness(page);
  await setSlider(page, 'photo-dim', 60);
  await page.waitForTimeout(500);
  const afterPip = await canvasBrightness(page);
  expect(afterPip).toBeLessThan(beforePip);
  expect((await readDoc(page)).cards[0].photos?.[0].dim).toBe(60);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('카드뉴스 — 복제는 템플릿을 그대로 유지하고 사진만 바꿀 수 있다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await openCardnews(page);
  // 사진 배경 + 확대 + 어둡게를 맞춰 둔 장을 만든다
  await page.getByTestId('tab-design').click();
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await page.waitForTimeout(700);
  await setSlider(page, 'bg-photo-dim', 55);
  await page.getByTestId('tab-text').click();
  await setSlider(page, 'title-size', 118);
  await setSlider(page, 'text-offset-y', -60);
  await page.waitForTimeout(600);

  const before = await readDoc(page);
  const src = before.cards[0];
  const count = before.cards.length;

  // 썸네일 위 ⧉ 로 복제
  await page.getByTestId('thumb-dup-0').click();
  await expect(page.getByTestId('card-count')).toContainText(`${count + 1}장`);
  await page.waitForTimeout(700);

  const after = await readDoc(page);
  const copy = after.cards[1];
  expect(copy.id).not.toBe(src.id);
  expect(copy.title).toBe(src.title);
  expect(copy.body).toBe(src.body);
  // 템플릿(글자·배경 사진 설정)이 그대로 복사된다
  expect(copy.style).toEqual(src.style);
  expect(copy.style.photo).not.toBeUndefined();
  expect((copy.style.photo as { dim?: number }).dim).toBe(55);

  // 복제본에서 사진만 교체 — 확대·위치·어둡기가 유지된다
  await page.getByTestId('tab-design').click();
  const scaleBefore = (copy.style.photo as { scale?: number }).scale;
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('card-toast')).toContainText('사진만 바꿨어요');
  await page.waitForTimeout(700);
  const replaced = (await readDoc(page)).cards[1];
  expect(replaced.style.photo?.scale).toBe(scaleBefore);
  expect(replaced.style.photo?.dim).toBe(55);
  expect(replaced.style.titleSize).toBe(118);

  await page.screenshot({ path: `e2e/screenshots/cardnews-${testInfo.project.name}-duplicate-ui.png` });
  await page.getByTestId('card-frame').screenshot({
    path: `e2e/screenshots/cardnews-${testInfo.project.name}-duplicate.png`,
  });
  expect(errors, errors.join('\n')).toEqual([]);
});
