import { expect, test, type Page } from '@playwright/test';

/**
 * 릴스 영상 포인트 폰트 13종 (2026-12-12) — 공통 디자인 키트 반영 확인.
 * 카드뉴스와 모두비 컷이 같은 `design-kit/font-catalog.ts` 를 쓰므로
 * 한 번 등록하면 두 모드 폰트 목록에 함께 나오고, 실제로 그 폰트 파일로 그려져야 한다.
 */

/** 이번에 추가된 11종 — id, 카드뉴스에서 쓰는 패밀리 이름 */
const NEW_FONTS: Array<{ id: string; family: string; name: string; weight: string }> = [
  { id: 'tteoksang', family: 'Tteoksang', name: '떡상체', weight: 'regular' },
  { id: 'mango', family: 'Mango Bingsoo', name: '망고빙수', weight: 'regular' },
  { id: 'dalockwide', family: 'Darak Wide', name: '다락 넓쩍체', weight: 'regular' },
  { id: 'wildgag', family: 'Wild Gag', name: '와일드각', weight: 'bold' },
  { id: 'jejudoldam', family: 'Jeju Doldam', name: '제주돌담체', weight: 'regular' },
  { id: 'polfairness', family: 'Griun PolFairness', name: '그리운 경찰공평체', weight: 'regular' },
  { id: 'nelna', family: 'Nelna Yesam', name: '낼나 예샘체', weight: 'regular' },
  { id: 'hippie', family: 'Hippie', name: '히피체', weight: 'regular' },
  { id: 'mitmi', family: 'Ownglyph Meetme', name: '온글잎 밑미', weight: 'regular' },
  { id: 'wantedsans', family: 'Wanted Sans', name: '원티드 산스', weight: 'regular' },
  { id: 'neujo', family: 'Neujo', name: '느좋체', weight: 'regular' },
];

/** 이미 카탈로그에 있어 이번에 중복 추가하지 않은 2종 */
const EXISTING = ['페이퍼로지', '조선굴림체'];

async function canvasHash(page: Page) {
  const data = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="card-preview-canvas"]') as HTMLCanvasElement | null;
    if (!c) return '';
    return c.toDataURL('image/png');
  });
  return data.length + ':' + data.slice(-4000);
}

async function fontReady(page: Page, familyName: string) {
  await page.waitForFunction(
    (fam) => Array.from(document.fonts).some((f) => f.family === fam && f.status === 'loaded'),
    familyName,
    { timeout: 25000 },
  );
}

test('릴스 포인트 폰트 11종 — 카드뉴스 목록에 나오고 실제로 그려진다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await page.goto('/video-editor/?mode=cardnews');
  await expect(page.getByTestId('card-preview-canvas')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('tab-text').click();

  // 목록에 11종 + 기존 2종이 있다
  const labels = await page.getByTestId('title-font').locator('option').allInnerTexts();
  for (const font of [...NEW_FONTS, ...EXISTING.map((name) => ({ name }))]) {
    expect(labels.join('|'), `${font.name} 이(가) 폰트 목록에 없습니다`).toContain(font.name);
  }
  // 중복 등록 없음
  expect(labels.filter((l) => l.includes('페이퍼로지')).length).toBe(1);
  expect(labels.filter((l) => l.includes('조선굴림체')).length).toBe(1);

  // 기본(프레타다드) 그림과 다른지 비교할 기준
  await page.getByTestId('title-font').selectOption('Pretendard');
  await page.waitForTimeout(900);
  const base = await canvasHash(page);

  const distinct = new Set<string>();
  for (const font of NEW_FONTS) {
    await page.getByTestId('title-font').selectOption(font.family);
    await fontReady(page, `VE_${font.id}_${font.weight}`);
    await page.waitForTimeout(450); // 준비된 폰트로 다시 그리는 프레임
    const hash = await canvasHash(page);
    expect(hash, `${font.name} 이 기본 폰트와 똑같이 그려졌습니다(글꼴 미적용 의심)`).not.toBe(base);
    distinct.add(hash);
  }
  // 11종이 서로 다른 그림을 만든다(모두 같은 대체 글꼴로 그려지지 않았는지)
  expect(distinct.size).toBeGreaterThanOrEqual(10);

  // 마지막 폰트로 캔버스와 UI 를 남긴다
  await page.getByTestId('title-font').selectOption('Nelna Yesam');
  await page.waitForTimeout(900);
  await page.getByTestId('card-frame').screenshot({ path: `e2e/screenshots/fonts-${testInfo.project.name}-cardnews.png` });
  await page.screenshot({ path: `e2e/screenshots/fonts-${testInfo.project.name}-cardnews-ui.png` });

  expect(errors, errors.join('\n')).toEqual([]);
});

test('릴스 포인트 폰트 11종 — 모두비 컷 자막 폰트 목록에 나오고 그려진다', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await page.goto('/video-editor/?v=7');
  await expect(page.getByTestId('tool-text')).toBeVisible();
  await page.getByTestId('tool-text').click();
  // 자막을 하나 얹어야 폰트 칩(선택된 자막 기준)이 나온다
  await page.getByTestId('text-add').click();
  await expect(page.getByTestId('text-input')).toBeVisible();

  // 자막 시트 안 폰트 칩에 11종이 모두 있다
  const sheet = page.getByTestId('sheet-area');
  for (const font of NEW_FONTS) {
    await expect(sheet.getByRole('button', { name: font.name, exact: true })).toBeVisible();
  }
  for (const name of EXISTING) {
    await expect(sheet.getByRole('button', { name, exact: true })).toBeVisible();
  }

  // 폰트를 고르면 실제 파일을 불러오고 알려 준다
  await sheet.getByRole('button', { name: '떡상체', exact: true }).click();
  await fontReady(page, 'VE_tteoksang_regular');
  await expect(page.getByText('떡상체 폰트를 불러왔어요')).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/fonts-${testInfo.project.name}-video-ui.png` });

  // 조금 내려 히피체도 골라 본다(스크롤 행 끝쪽)
  const hippie = sheet.getByRole('button', { name: '히피체', exact: true });
  await hippie.scrollIntoViewIfNeeded();
  await hippie.click();
  await fontReady(page, 'VE_hippie_regular');

  expect(errors, errors.join('\n')).toEqual([]);
});
