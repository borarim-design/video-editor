import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHOTO = path.join(HERE, 'fixtures', 'photo.jpg');

/**
 * 카드뉴스 모드 회귀 — 통합 앱 안에서 기존 기능이 그대로 도는지 확인한다.
 * 자동 생성 · 테마 13종 · 레이아웃 10종 · 말풍선 스티커 · 배경(사진) ·
 * PNG 저장 · 클립보드 이미지 복사 · 위젯 · 사진 스티커(PiP).
 */

async function openCardnews(page: Page) {
  await page.goto('/video-editor/?mode=cardnews&v=6');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
}

test('카드뉴스 모드 — 생성·테마·레이아웃·스티커·내보내기', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await openCardnews(page);

  // 1) 글 붙여넣기 → 자동 생성
  await page.getByTestId('paste-text').fill(
    '요즘 카드뉴스 만들 때 제일 많이 쓰는 무료 폰트 5가지\n\n' +
      '첫 번째는 프리텐다드. [본문]에 쓰기 좋은 기본 고딕이에요.\n\n' +
      '두 번째는 G마켓 산스. 제목이 단단해 보여요.\n\n' +
      '세 번째는 검은고딕. 후킹 문구에 딱이에요.\n\n' +
      '마지막으로 오늘의 정리를 남겨요.',
  );
  await page.getByTestId('generate').click();
  const confirm = page.getByTestId('confirm-generate');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(page.getByTestId('card-count')).toContainText('5장');

  // 2) 테마 13종(기존 6 + 오뜨 6 + 살구언니 다크 피드백) 모두 그려진다
  await page.getByTestId('tab-design').click();
  const themes = page.getByTestId('theme-grid').locator('button');
  await expect(themes).toHaveCount(13);
  for (const id of ['taptap', 'charcoal', 'editorial', 'retro', 'handwriting', 'mint', 'ohtteu-y2k', 'ohtteu-cafe', 'ohtteu-tokyo', 'ohtteu-kitsch', 'ohtteu-neon-pink', 'ohtteu-ballet', 'salguunni']) {
    const button = page.locator(`[data-testid="theme-${id}"]`);
    if (await button.count()) {
      await button.click();
      await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
    }
  }

  // 3) 레이아웃 10종
  await page.getByTestId('tab-text').click();
  const layouts = page.locator('[data-layout]');
  await expect(layouts).toHaveCount(10);
  for (const id of ['classic', 'magazine', 'badge-list', 'quote', 'split', 'big-cover', 'top-hero', 'diagonal', 'mint', 'feedback']) {
    await page.locator(`[data-testid="layout-${id}"]`).click();
    await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  }

  // 4) 말풍선 스티커 추가
  await page.getByTestId('tab-sticker').click();
  await page.getByTestId('sticker-add').click();
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-stickers', 'true');

  // 5) 배경 사진 + 카드 위 사진 스티커(PiP)
  await page.getByTestId('tab-design').click();
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await page.waitForTimeout(500);
  await page.getByTestId('tab-sticker').click();
  await page.getByTestId('sticker-mode-photo').click();
  await page.getByTestId('photo-add-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('photo-item-0')).toBeVisible();
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-photos', 'true');
  await page.waitForTimeout(700);
  await page.getByTestId('card-frame').screenshot({ path: `e2e/screenshots/cardnews-${testInfo.project.name}-pip.png` });

  // 6) 감성 위젯 3종
  await page.getByTestId('tab-frame').click();
  await page.getByRole('button', { name: /카메라 뷰파인더/ }).click();
  await page.getByRole('button', { name: /날짜 스탬프 카드/ }).click();
  await page.getByRole('button', { name: /여행 장소 카드/ }).click();
  await page.waitForTimeout(500);

  // 7) PNG 저장
  const download = page.waitForEvent('download');
  await page.getByTestId('export-current').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.png$/);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('카드뉴스 — 클립보드 image/png 복사', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', '클립보드 권한은 chromium 에서만 확인한다');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openCardnews(page);
  await page.getByTestId('copy-image').click();
  await expect(page.getByTestId('card-toast')).toContainText('붙여넣으세요', { timeout: 20000 });
  const types = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    return items.flatMap((i) => i.types);
  });
  expect(types).toContain('image/png');
});
