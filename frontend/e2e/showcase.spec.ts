import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHOTO = path.join(HERE, 'fixtures', 'photo.jpg');
const OUT = path.join(HERE, 'screenshots');

/**
 * 전달용 화면 — 민트 박스 표지(라벨 박스)·본문(번호 헤더·진행 바)·위젯·사진 스티커.
 */
test('민트 박스 쇼케이스', async ({ page }, testInfo) => {
  const tag = testInfo.project.name;
  await page.goto('/video-editor/?mode=cardnews&v=6');
  await page.getByTestId('tab-design').click();
  await page.getByTestId('theme-mint').click();

  // 표지: 제목 두 줄 + 위/아래 라벨 두 줄
  await page.getByTestId('tab-text').click();
  await page.getByTestId('layout-mint').click();
  await page.getByTestId('title-input').fill('크리에이터\n시험요원');
  await page.getByTestId('body-input').fill('일정 관리? AI 시키자...\n프롬프트 공개');
  await page.waitForTimeout(900);
  await page.getByTestId('card-frame').screenshot({ path: path.join(OUT, `mint-${tag}-cover-label.png`) });
  await page.screenshot({ path: path.join(OUT, `mint-${tag}-cover-ui.png`) });

  // 본문: 번호 헤더 + 진행 바 + 사진 배경 + 위젯 + 사진 스티커
  await page.getByTestId('thumbs').locator('button').nth(2).click();
  await page.waitForTimeout(300);
  await page.getByTestId('layout-mint').click();
  await page.waitForTimeout(300);
  await page.getByTestId('tab-design').click();
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await page.waitForTimeout(400);
  await page.getByTestId('tab-frame').click();
  await page.getByRole('button', { name: /카메라 뷰파인더/ }).click();
  await page.getByRole('button', { name: /날짜 스탬프 카드/ }).click();
  await page.waitForTimeout(700);
  await page.getByTestId('card-frame').screenshot({ path: path.join(OUT, `mint-${tag}-body-widget.png`) });

  // 사진 스티커 추가 (💬 말풍선·사진 탭 → 📷 사진 올리기)
  await page.getByTestId('tab-sticker').click();
  await page.getByTestId('sticker-mode-photo').click();
  await page.getByTestId('photo-add-input').setInputFiles(PHOTO);
  await expect(page.getByTestId('photo-item-0')).toBeVisible();
  await page.getByTestId('photo-frame-polaroid').click();
  await page.waitForTimeout(800);
  await page.getByTestId('card-frame').screenshot({ path: path.join(OUT, `mint-${tag}-body-pip.png`) });
  await page.screenshot({ path: path.join(OUT, `cardnews-${tag}-ui.png`) });
});
