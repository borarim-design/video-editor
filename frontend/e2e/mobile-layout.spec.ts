import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 모바일 전용 검증 — 보라님이 아이폰 Safari에서 지적한 두 가지.
 *
 *  1) 어떤 편집 패널(자막·후킹·모자이크·필터·스티커·오디오·영상)을 열어도
 *     상단 미리보기가 화면 안에 100% 남아 있는지 — 실제 390×844 뷰포트에서
 *     캔버스 사각형을 재고, 스크린샷을 남긴다.
 *  2) 타임라인 클립·자막 블록의 양끝 노란 손잡이를 **터치 드래그**해서
 *     길이가 실제로 바뀌는지(그리고 드래그 중 길이 배지가 뜨는지).
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures');
const SAMPLE_A = path.join(FIXTURES, 'sample-a.webm');
const SAMPLE_B = path.join(FIXTURES, 'sample-b.webm');
const SHOTS = path.join(HERE, 'screenshots');

type Box = { x: number; y: number; w: number; h: number };

async function previewMetrics(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
    const stage = document.querySelector('[data-testid="preview-stage"]') as HTMLElement;
    const sheet = document.querySelector('[data-testid="sheet"]') as HTMLElement | null;
    const c = canvas.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const sh = sheet?.getBoundingClientRect() ?? null;
    const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
    return {
      canvas: { x: c.x, y: c.y, w: c.width, h: c.height },
      stageTop: s.top,
      stageBottom: s.bottom,
      stageHeight: s.height,
      sheetTop: sh ? sh.top : null,
      sheetHeight: sh ? sh.height : null,
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth,
      hitIsCanvas: hit === canvas,
    };
  });
}

async function expectPreviewFullyVisible(page: Page, label: string) {
  const m = await previewMetrics(page);
  expect(m.canvas.y, `${label}: 프리뷰 윗부분이 잘리지 않아야`).toBeGreaterThanOrEqual(-0.5);
  expect(m.canvas.x, `${label}: 프리뷰 왼쪽이 잘리지 않아야`).toBeGreaterThanOrEqual(-0.5);
  expect(m.canvas.y + m.canvas.h, `${label}: 프리뷰 아랫부분이 화면 안`).toBeLessThanOrEqual(m.vh + 0.5);
  expect(m.canvas.x + m.canvas.w, `${label}: 프리뷰 오른쪽이 화면 안`).toBeLessThanOrEqual(m.vw + 0.5);
  expect(m.canvas.h, `${label}: 프리뷰가 읽을 만한 크기`).toBeGreaterThan(120);
  expect(m.hitIsCanvas, `${label}: 프리뷰 가운데가 다른 패널에 가리지 않아야`).toBe(true);
  expect(m.scrollH, `${label}: 페이지 세로 스크롤이 없어야(dvh 락)`).toBeLessThanOrEqual(m.vh + 1);
  expect(m.scrollW, `${label}: 가로 넘침 없음`).toBeLessThanOrEqual(m.vw + 1);
  if (m.sheetTop != null) {
    expect(m.sheetTop, `${label}: 편집 패널은 프리뷰 아래에서 시작`).toBeGreaterThanOrEqual(m.stageBottom - 1);
  }
  return m;
}

/**
 * 실제 터치 입력. 한 테스트 안에서 CDP 세션 하나를 재사용한다
 * (세션을 자주 갈면 브라우저 입력 상태가 꼬여 `Invalid parameters` 가 난다).
 */
class Toucher {
  private client: Awaited<ReturnType<Page['context']>> extends never ? never : any;
  private pointId = 1;
  private page: Page;

  private constructor(page: Page, client: any) {
    this.page = page;
    this.client = client;
  }

  static async create(page: Page) {
    const client = await page.context().newCDPSession(page);
    return new Toucher(page, client);
  }

  /** CDP 가 첫 터치를 `Invalid parameters` 로 튕길 때가 있어 한 번 더 시도한다. */
  private async send(params: Record<string, unknown>) {
    try {
      await this.client.send('Input.dispatchTouchEvent', params);
    } catch (err) {
      if (!String(err).includes('Invalid parameters')) throw err;
      await this.page.waitForTimeout(120);
      await this.client.send('Input.dispatchTouchEvent', params);
    }
  }

  async tap(x: number, y: number) {
    const id = this.pointId++;
    await this.send({ type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id }] });
    await this.send({ type: 'touchEnd', touchPoints: [] });
    await this.page.waitForTimeout(160);
  }

  /** 손가락으로 끌기 — 이동 중에 whatToDo 를 끼워 넣어 드래그 중 상태를 볼 수 있다. */
  async drag(
    from: { x: number; y: number },
    to: { x: number; y: number },
    steps = 10,
    duringDrag?: () => Promise<void>,
  ) {
    const fx = Math.round(from.x);
    const fy = Math.round(from.y);
    const id = this.pointId++;
    await this.send({ type: 'touchStart', touchPoints: [{ x: fx, y: fy, id }] });
    for (let i = 1; i <= steps; i += 1) {
      await this.send({
        type: 'touchMove',
        touchPoints: [{ x: Math.round(fx + ((to.x - fx) * i) / steps), y: Math.round(fy + ((to.y - fy) * i) / steps), id }],
      });
      await this.page.waitForTimeout(20);
    }
    if (duringDrag) await duringDrag();
    await this.send({ type: 'touchEnd', touchPoints: [] });
    await this.page.waitForTimeout(180);
  }

  async dispose() {
    await this.client.detach().catch(() => undefined);
  }
}

async function loadTwoClips(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('preview-canvas')).toBeVisible();
  await page.getByTestId('tool-media').click();
  await page.getByTestId('media-input').setInputFiles([SAMPLE_A, SAMPLE_B]);
  await expect(page.getByTestId('clip-0')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('clip-1')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: '닫기' }).click();
  await page.waitForTimeout(300);
}

async function boxOf(page: Page, testId: string): Promise<Box> {
  const b = (await page.getByTestId(testId).first().boundingBox())!;
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}

test.describe('모바일: 프리뷰 고정 · 터치 트림', () => {
  test.skip(({ isMobile }) => !isMobile, '모바일 뷰포트 전용');

  test('어떤 편집 패널을 열어도 프리뷰가 화면 안에 그대로 있다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });

    await loadTwoClips(page);
    await expectPreviewFullyVisible(page, '패널 닫힘');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-locked-closed.png') });

    const panels: { id: string; name: string }[] = [
      { id: 'text', name: '자막' },
      { id: 'hook', name: '후킹' },
      { id: 'mask', name: '모자이크' },
      { id: 'look', name: '필터' },
      { id: 'sticker', name: '스티커' },
      { id: 'audio', name: '오디오' },
      { id: 'media', name: '영상' },
    ];

    for (const panel of panels) {
      await page.getByTestId(`tool-${panel.id}`).click();
      await expect(page.getByTestId('sheet')).toBeVisible();
      await page.waitForTimeout(220);
      const m = await expectPreviewFullyVisible(page, panel.name);
      // 패널 본문은 실제로 화면 안에서 스크롤된다(문서 전체 스크롤이 아니라).
      expect(m.sheetHeight!, `${panel.name}: 패널이 그려져 있어야`).toBeGreaterThan(80);
      await page.screenshot({ path: path.join(SHOTS, `mobile-locked-${panel.id}.png`) });
      await page.getByRole('button', { name: '닫기' }).click();
      await page.waitForTimeout(150);
    }

    // 자막 패널을 연 채로 자막을 얹고 입력창을 눌러도 프리뷰는 그대로.
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').click();
    await page.waitForTimeout(250);
    await expectPreviewFullyVisible(page, '자막 입력 포커스');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-locked-text-editing.png') });

    expect(errors, `콘솔 에러: ${errors.join(' | ')}`).toHaveLength(0);
  });

  test('작은 화면(390×720 / 390×560)에서도 프리뷰가 남는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 720 });
    await loadTwoClips(page);
    for (const id of ['text', 'mask', 'media']) {
      await page.getByTestId(`tool-${id}`).click();
      await page.waitForTimeout(200);
      await expectPreviewFullyVisible(page, `${id} @720`);
      await page.getByRole('button', { name: '닫기' }).click();
      await page.waitForTimeout(120);
    }
    await page.screenshot({ path: path.join(SHOTS, 'mobile-locked-720.png') });

    // 아이폰 키보드가 올라온 만큼 줄어든 화면(≈560)에서도 프리뷰/입력창이 함께 보인다.
    await page.setViewportSize({ width: 390, height: 560 });
    await page.waitForTimeout(250);
    await page.getByTestId('tool-text').click();
    await page.waitForTimeout(250);
    const m = await expectPreviewFullyVisible(page, '자막 @560(키보드 근사)');
    const inputVisible = await page.getByTestId('text-input').isVisible().catch(() => false);
    expect(m.canvas.h).toBeGreaterThan(100);
    expect(inputVisible || (await page.getByTestId('text-add').isVisible())).toBe(true);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-locked-keyboard.png') });
  });

  test('터치로 클립·자막 길이를 끌어서 조절한다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });

    await loadTwoClips(page);
    const touch = await Toucher.create(page);

    // ---- 1. 영상 클립: 선택하면 양끝에 노란 손잡이
    const clipBox = await boxOf(page, 'clip-0');
    await touch.tap(clipBox.x + clipBox.w / 2, clipBox.y + clipBox.h / 2);
    const clip = page.getByTestId('clip-0');
    const before = Number(await clip.getAttribute('data-duration'));
    const handle = clip.locator('[data-trim="end"]');
    await expect(handle).toBeVisible();
    const hb = (await handle.boundingBox())!;
    expect(hb.width, '손잡이 터치 영역 가로 ≥ 28px').toBeGreaterThanOrEqual(28);
    expect(hb.height, '손잡이 터치 영역 세로 ≥ 40px').toBeGreaterThanOrEqual(40);
    expect(Math.abs(hb.x + hb.width / 2 - (clipBox.x + clipBox.w)), '손잡이는 클립 오른쪽 끝').toBeLessThan(4);

    let hudSeen = '';
    let timecodeDuringDrag = '';
    await touch.drag(
      { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 },
      { x: hb.x + hb.width / 2 - 56, y: hb.y + hb.height / 2 },
      12,
      async () => {
        hudSeen = (await page.getByTestId('trim-hud').innerText().catch(() => '')) || '';
        timecodeDuringDrag = (await page.getByTestId('timecode').innerText()).trim();
        await page.screenshot({ path: path.join(SHOTS, 'mobile-trim-dragging.png') });
      },
    );

    expect(hudSeen, '드래그 중 길이 배지가 보여야').toMatch(/→/);
    expect(hudSeen).toMatch(/초\)/);
    // 프리뷰도 드래그 중인 트림 지점 프레임으로 따라간다
    expect(timecodeDuringDrag, `드래그 중 재생 위치(${timecodeDuringDrag})`).not.toBe('00:00.0');
    const after = Number(await clip.getAttribute('data-duration'));
    expect(before - after, `클립 길이가 줄어야 (${before} → ${after})`).toBeGreaterThan(0.5);
    expect(before - after).toBeLessThan(1.8);
    await expect(page.getByTestId('trim-hud')).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-trim-clip-after.png') });

    // ---- 2. 자막 블록: 같은 방식으로 오른쪽 손잡이를 끌어 줄인다
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('터치로 길이 조절');
    await page.getByRole('button', { name: '닫기' }).click();
    await page.waitForTimeout(250);

    // 자막은 얹는 순간 선택되어 양끝 손잡이가 이미 붙어 있다.
    const textBlock = page.locator('[data-testid^="text-block-"]').first();
    await expect(textBlock.locator('[data-trim="end"]')).toBeVisible();
    const textBefore = Number(await textBlock.getAttribute('data-duration'));
    const th = (await textBlock.locator('[data-trim="end"]').boundingBox())!;
    await touch.drag(
      { x: th.x + th.width / 2, y: th.y + th.height / 2 },
      { x: th.x + th.width / 2 - 42, y: th.y + th.height / 2 },
      10,
    );
    const textAfter = Number(await textBlock.getAttribute('data-duration'));
    expect(textBefore - textAfter, `자막 길이가 줄어야 (${textBefore} → ${textAfter})`).toBeGreaterThan(0.4);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-trim-text-after.png') });

    // ---- 3. 드래그 한 번은 되돌리기 한 번으로 통째로 취소된다
    await page.getByTestId('undo').click();
    await page.waitForTimeout(160);
    const undone = Number(await textBlock.getAttribute('data-duration'));
    expect(Math.abs(undone - textBefore), `되돌리면 드래그 전 길이 (${undone} vs ${textBefore})`).toBeLessThan(0.07);

    // ---- 4. 손가락이 어려울 때: 0.2초 미세 조절 버튼(같은 계산)
    await page.getByTestId('trim-end-minus').click();
    await page.waitForTimeout(140);
    const minusAfter = Number(await textBlock.getAttribute('data-duration'));
    expect(undone - minusAfter, `끝 −0.2 (${undone} → ${minusAfter})`).toBeGreaterThan(0.12);
    expect(undone - minusAfter).toBeLessThan(0.3);
    await page.getByTestId('trim-end-plus').click();
    await page.waitForTimeout(140);
    expect(Math.abs(Number(await textBlock.getAttribute('data-duration')) - undone)).toBeLessThan(0.07);

    await touch.dispose();
    expect(errors, `콘솔 에러: ${errors.join(' | ')}`).toHaveLength(0);
  });
});
