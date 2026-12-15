import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures');
const SHOOT_DIR = path.join(FIXTURES, '오롯실비');
const SHOOT_FILES = ['uni_pasta.webm', 'agwi.webm', 'moksal.webm', 'toast.webm'].map((name) =>
  path.join(SHOOT_DIR, name),
);
const REFERENCE = path.join(FIXTURES, 'reference_food.webm');
const SHOTS = path.join(HERE, 'screenshots');
const BROWSER_DIR = path.resolve(HERE, '../../../../browser');

/**
 * 모두비 컷 고도화 E2E — 데스크톱(1280×900)과 모바일(390×844)에서 같은 흐름.
 *
 *  · 레퍼런스 분석 → 스타일 프리셋 저장(localStorage)
 *  · 촬영 폴더 + 한 줄 메모 → 1차 초안(컷·제목·자막)
 *  · 수정 잠금(🔒) · 대체 컷 3개 교체
 *  · 프로젝트 저장 → 새로고침 → 원본 재연결 → 복구, JSON 내보내기/가져오기
 *
 * 모바일에서는 왼쪽/오른쪽 패널 대신 하단 툴바의 “모두비” 시트를 쓴다.
 */
const isMobile = (page: Page) => page.viewportSize()!.width < 1024;

async function openAi(page: Page, tab: 'draft' | 'style' | 'cand' | 'project' | 'lock') {
  if (!isMobile(page)) return;
  const tabs = page.getByTestId('modoovi-tabs');
  if (!(await tabs.isVisible().catch(() => false))) {
    await page.getByTestId('tool-ai').click();
    await expect(tabs).toBeVisible();
  }
  await page.getByTestId(`modoovi-tab-${tab}`).click();
}

async function closeSheet(page: Page) {
  if (!isMobile(page)) return;
  const close = page.getByRole('button', { name: '닫기' });
  if (await close.isVisible().catch(() => false)) await close.click();
}

async function canvasNonBlack(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonBlack = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 30) nonBlack += 1;
      n += 1;
    }
    return nonBlack / Math.max(1, n);
  });
}

function attachErrorCollector(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

test.describe('모두비 컷 · 스타일 재사용 워크플로', () => {
  test('레퍼런스 프리셋 · 폴더 초안 · 잠금 · 대체 컷', async ({ page }, testInfo) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.getByTestId('preview-canvas')).toBeVisible();

    // ---------------------------------------------------------- 1. 레퍼런스 분석
    await openAi(page, 'style');
    await expect(page.getByTestId('preset-select')).toBeVisible();
    // 기본 내장 프리셋이 이미 선택돼 있다(파일 없이도 테스트 가능).
    await expect(page.getByTestId('preset-select')).toHaveValue('food-30');

    await page.getByTestId('reference-input').setInputFiles(REFERENCE);
    await expect(page.getByTestId('preset-summary')).toBeVisible({ timeout: 60_000 });
    const refStatus = await page.getByTestId('reference-status').innerText();
    expect(refStatus).toMatch(/샷 \d+개/);
    expect(refStatus).toMatch(/자막 [\d.]+%/);
    // 하드 컷 4곳 → 샷 5개, 자막 띠는 하단(70~95%)
    const shotCount = Number(refStatus.match(/샷 (\d+)개/)?.[1] ?? '0');
    expect(shotCount).toBeGreaterThanOrEqual(3);
    expect(shotCount).toBeLessThanOrEqual(6);
    const subtitleY = Number(refStatus.match(/자막 ([\d.]+)%/)?.[1] ?? '0');
    expect(subtitleY).toBeGreaterThan(65);
    expect(subtitleY).toBeLessThan(96);

    await page.getByTestId('preset-name').fill('내 맛집 스타일');
    await page.getByTestId('preset-save').click();
    await expect
      .poll(async () => page.evaluate(() => localStorage.getItem('modoovi.presets.v1') ?? ''))
      .toContain('내 맛집 스타일');
    // 저장한 프리셋이 선택돼 다음 초안에 쓰인다
    const selected = await page.getByTestId('preset-select').inputValue();
    expect(selected).not.toBe('food-30');

    // ---------------------------------------------------------- 2. 촬영 폴더 + 메모 → 초안
    await openAi(page, 'draft');
    const folderInput = page.getByTestId('source-folder-input');
    await folderInput.setInputFiles(SHOOT_DIR);
    await expect(page.getByTestId('source-3')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('source-list')).toContainText('uni_pasta');

    await page.getByTestId('memo-input').fill('우니크림파스타는 그릇을 긁어 먹었어요. 아귀 가라아게는 바삭했어요.');
    await page.getByTestId('draft-generate').click();
    await expect(page.getByTestId('draft-summary')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('draft-summary')).toContainText('컷 4개');

    // 타임라인: 컷 4개 + 제목(🔥) + 메모 자막
    for (let i = 0; i < 4; i += 1) await expect(page.getByTestId(`clip-${i}`)).toBeVisible();
    await expect(page.getByTestId('clip-4')).toHaveCount(0);
    const textBlocks = page.locator('[data-testid^="text-block-"]');
    expect(await textBlocks.count()).toBeGreaterThanOrEqual(3);
    const hookBlock = page.locator('[data-testid^="text-block-"]').filter({ hasText: '🔥' });
    await expect(hookBlock.first()).toBeVisible();
    await expect(hookBlock.first()).toContainText('오롯실비');
    await expect(page.locator('[data-testid^="text-block-"]').filter({ hasText: '우니크림파스타' }).first()).toBeVisible();
    // 클립마다 원본 참조가 붙어 있다(프로젝트 재열기의 열쇠)
    const firstClipId = await page.getByTestId('clip-0').getAttribute('data-clip-id');
    expect(firstClipId).toBeTruthy();

    // 실행 화면 스크린샷 (계획서에 지정된 경로)
    fs.mkdirSync(BROWSER_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(BROWSER_DIR, isMobile(page) ? 'video_editor_mobile_v3.png' : 'video_editor_desktop_v3.png'),
      fullPage: false,
    });
    await page.screenshot({
      path: path.join(SHOTS, `${testInfo.project.name}-modoovi-draft.png`),
      fullPage: false,
    });

    // ---------------------------------------------------------- 3. 대체 컷 3개 + 교체
    await closeSheet(page);
    await page.getByTestId('clip-0').click();
    await openAi(page, 'cand');
    await expect(page.getByTestId('candidates')).toBeVisible();
    await expect(page.getByTestId('candidate-0')).toBeVisible({ timeout: 60_000 });
    const candidateCount = await page.locator('[data-testid^="candidate-"]').count();
    expect(candidateCount).toBeGreaterThanOrEqual(1);
    expect(candidateCount).toBeLessThanOrEqual(3);

    const trimBefore = await page.getByTestId('clip-0').getAttribute('data-trim');
    const textsBefore = await textBlocks.count();
    await expect(page.getByTestId('replace-keep-subtitles')).toBeChecked();
    await page.getByTestId('candidate-0').click();
    await expect
      .poll(async () => page.getByTestId('clip-0').getAttribute('data-trim'))
      .not.toBe(trimBefore);
    expect(await textBlocks.count()).toBe(textsBefore); // 자막 유지
    await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-modoovi-candidate.png`) });

    // ---------------------------------------------------------- 4. 잠금 → 재적용에서 보존
    await closeSheet(page);
    const lockedClip = page.getByTestId('clip-1');
    await lockedClip.click();
    const lockedId = await lockedClip.getAttribute('data-clip-id');
    await openAi(page, 'cand');
    await page.getByTestId('lock-toggle-clip').click();
    await expect(page.getByTestId('lock-toggle-clip')).toHaveAttribute('data-locked', 'true');
    await expect(page.getByTestId('clip-1')).toHaveAttribute('data-locked', 'true');
    // 잠긴 컷은 대체 후보를 적용할 수 없다
    await expect(page.getByTestId('candidates-locked')).toBeVisible();

    // 초안을 다시 만들어도 잠긴 컷은 그대로 남고, 나머지 컷은 새로 만들어진다
    await openAi(page, 'draft');
    const unlockedBefore = await page.getByTestId('clip-0').getAttribute('data-clip-id');
    await page.getByTestId('draft-generate').click();
    await expect
      .poll(async () => page.getByTestId('clip-0').getAttribute('data-clip-id'), { timeout: 120_000 })
      .not.toBe(unlockedBefore);
    await expect(page.locator(`[data-clip-id="${lockedId}"]`)).toHaveCount(1);
    await expect(page.locator(`[data-clip-id="${lockedId}"]`)).toHaveAttribute('data-locked', 'true');

    // 잠금 목록에서 확인하고 풀기
    await openAi(page, 'lock');
    await expect(page.getByTestId('lock-list')).toContainText('1개 잠김');
    await page.getByTestId('unlock-0').click();
    await expect(page.getByTestId('lock-empty')).toBeVisible();

    expect(errors, `콘솔 에러: ${errors.join(' | ')}`).toHaveLength(0);
  });

  test('프로젝트 저장 · 재열기 · 원본 재연결 · JSON', async ({ page }, testInfo) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.getByTestId('preview-canvas')).toBeVisible();

    // 원본 2개를 타임라인에 붙인다(분석 없이 빠르게)
    await openAi(page, 'draft');
    await page.getByTestId('source-folder-input').setInputFiles(SHOOT_DIR);
    await expect(page.getByTestId('source-3')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('source-add-0').click();
    await page.getByTestId('source-add-1').click();
    await expect(page.getByTestId('clip-1')).toBeVisible();
    await closeSheet(page);

    const clipIds = await page.locator('[data-testid^="clip-"][data-clip-id]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-clip-id')),
    );
    expect(clipIds.length).toBe(2);

    // ---------------------------------------------------------- 저장
    await openAi(page, 'project');
    await page.getByTestId('project-name').fill('오롯실비 30초');
    await page.getByTestId('project-save').click();
    await expect(page.getByTestId('project-status')).toContainText('저장 완료');
    await expect(page.getByTestId('project-list')).toContainText('오롯실비 30초');

    // ---------------------------------------------------------- 새로고침 → 재열기 → 원본 재연결
    await page.reload();
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await openAi(page, 'project');
    await expect(page.getByTestId('project-open-0')).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('project-open-0').click();
    await expect(page.getByTestId('missing-sources')).toBeVisible();
    await expect(page.getByTestId('missing-sources')).toContainText('원본 4개');

    await page.getByTestId('relink-input').setInputFiles(SHOOT_FILES);
    await expect(page.getByTestId('clip-1')).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => canvasNonBlack(page), { timeout: 25_000 }).toBeGreaterThan(0.05);
    const restored = await page.locator('[data-testid^="clip-"][data-clip-id]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-clip-id')),
    );
    expect(restored).toEqual(clipIds);
    await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-modoovi-reopened.png`) });

    // ---------------------------------------------------------- JSON 내보내기 / 가져오기
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('project-export').click();
    const download = await downloadPromise;
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const json = fs.readFileSync(filePath!, 'utf8');
    expect(json).toContain('"format": "modoovi-cut"');
    expect(json).not.toContain('blob:');
    expect(json).toContain('uni_pasta.webm');
    expect(json).toContain('"locked"');

    // 가져오기 — 지금 연결된 원본과 이름이 같아 바로 열린다
    await page.getByTestId('project-import-input').setInputFiles(filePath!);
    await expect(page.getByTestId('clip-1')).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => canvasNonBlack(page), { timeout: 25_000 }).toBeGreaterThan(0.05);

    expect(errors, `콘솔 에러: ${errors.join(' | ')}`).toHaveLength(0);
  });

  test('레이아웃: 데스크톱 3단 · 모바일 9버튼/시트', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('preview-canvas')).toBeVisible();

    const sheetButtons = page.locator('[data-testid="tool-dock"] button');
    // 영상·자막·후킹·모자이크·필터·배경·스티커·오디오 + 모두비(ai) = 9개
    expect(await sheetButtons.count()).toBe(9);
    await expect(page.getByTestId('tool-ai')).toBeVisible();

    if (isMobile(page)) {
      await expect(page.getByTestId('source-sidebar')).toHaveCount(0);
      await expect(page.getByTestId('inspector-sidebar')).toHaveCount(0);
      const layout = await page.evaluate(() => {
        const doc = document.documentElement;
        const buttons = Array.from(document.querySelectorAll('[data-testid="tool-dock"] button')).map((b) => {
          const r = b.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
        let overlap = 0;
        for (let i = 0; i < buttons.length; i += 1) {
          for (let j = i + 1; j < buttons.length; j += 1) {
            const a = buttons[i];
            const b = buttons[j];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap += 1;
          }
        }
        return {
          overflowX: doc.scrollWidth - window.innerWidth,
          overlap,
          inside: buttons.every((b) => b.left >= -1 && b.right <= window.innerWidth + 1),
        };
      });
      expect(layout.overflowX).toBeLessThanOrEqual(1);
      expect(layout.overlap).toBe(0);
      expect(layout.inside).toBe(true);
      await page.getByTestId('tool-ai').click();
      for (const tab of ['draft', 'style', 'cand', 'project', 'lock']) {
        await page.getByTestId(`modoovi-tab-${tab}`).click();
        await expect(page.getByTestId(`modoovi-body-${tab}`)).toBeVisible();
      }
      await page.screenshot({ path: path.join(SHOTS, 'mobile-modoovi-tabs.png') });
    } else {
      await expect(page.getByTestId('desktop-shell')).toBeVisible();
      await expect(page.getByTestId('source-sidebar')).toBeVisible();
      await expect(page.getByTestId('inspector-sidebar')).toBeVisible();
      const geometry = await page.evaluate(() => {
        const box = (id: string) => {
          const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, width: r.width };
        };
        const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLElement;
        const c = canvas.getBoundingClientRect();
        return {
          source: box('source-sidebar'),
          center: box('editor-center'),
          canvas: { left: c.left, width: c.width, height: c.height },
          inspector: box('inspector-sidebar'),
          width: window.innerWidth,
        };
      });
      expect(geometry.source.width).toBeGreaterThan(240);
      expect(geometry.inspector.width).toBeGreaterThan(260);
      expect(geometry.source.right).toBeLessThanOrEqual(geometry.center.left + 1);
      expect(geometry.inspector.left).toBeGreaterThanOrEqual(geometry.center.left + geometry.center.width - 1);
      expect(geometry.inspector.right).toBeLessThanOrEqual(geometry.width + 1);
      // 가운데 편집 영역이 화면의 절반 이상, 미리보기 캔버스는 세로로 300px 이상
      expect(geometry.center.width).toBeGreaterThan(geometry.width * 0.45);
      expect(geometry.canvas.height).toBeGreaterThan(300);
    }
  });
});
