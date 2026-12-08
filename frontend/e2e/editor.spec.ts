import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * 실제 브라우저 E2E — 샘플 영상 2개를 올려 멀티클립 · 재생 · 스크럽 · 분할 ·
 * 자막 · 후킹 타이틀 · 모자이크 키프레임 · 필터 · 오디오 · 내보내기까지
 * 한 흐름으로 확인한다. 데스크톱과 모바일(390×844) 두 프로젝트에서 같은
 * 테스트가 돌고, 모바일에서는 가로 넘침·버튼 겹침까지 본다.
 */

const FIXTURES = path.join(HERE, 'fixtures');
const SAMPLE_A = path.join(FIXTURES, 'sample-a.webm');
const SAMPLE_B = path.join(FIXTURES, 'sample-b.webm');
const TONE = path.join(FIXTURES, 'tone.wav');

type Stats = {
  width: number;
  height: number;
  mean: [number, number, number];
  nonBlack: number;
  variance: number;
};

async function canvasStats(page: Page, region?: { x: number; y: number; w: number; h: number }): Promise<Stats> {
  return page.evaluate((box) => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const x = box ? Math.floor(box.x * canvas.width) : 0;
    const y = box ? Math.floor(box.y * canvas.height) : 0;
    const w = box ? Math.max(2, Math.floor(box.w * canvas.width)) : canvas.width;
    const h = box ? Math.max(2, Math.floor(box.h * canvas.height)) : canvas.height;
    const data = ctx.getImageData(x, y, w, h).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let nonBlack = 0;
    let n = 0;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < data.length; i += 4) {
      const R = data[i];
      const G = data[i + 1];
      const B = data[i + 2];
      r += R;
      g += G;
      b += B;
      const lum = 0.299 * R + 0.587 * G + 0.114 * B;
      sum += lum;
      sumSq += lum * lum;
      if (R + G + B > 24) nonBlack += 1;
      n += 1;
    }
    const mean = sum / n;
    return {
      width: canvas.width,
      height: canvas.height,
      mean: [r / n, g / n, b / n] as [number, number, number],
      nonBlack: nonBlack / n,
      variance: sumSq / n - mean * mean,
    };
  }, region ?? null);
}

async function waitForVideoFrame(page: Page) {
  await expect
    .poll(async () => (await canvasStats(page)).nonBlack, {
      message: '미리보기 캔버스에 영상 프레임이 그려져야 한다',
      timeout: 25_000,
    })
    .toBeGreaterThan(0.05);
}

/** 캔버스 픽셀만 그대로 PNG 로 저장한다(화면 캡처가 아니라 실제 합성 결과). */
async function snapCanvas(page: Page, file: string) {
  const dataUrl = await page.evaluate(() =>
    (document.querySelector('[data-testid="preview-canvas"]') as HTMLCanvasElement).toDataURL('image/png'),
  );
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function timecode(page: Page): Promise<number> {
  const text = (await page.getByTestId('timecode').innerText()).trim();
  const match = text.match(/(\d+):(\d+\.\d+)/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

async function scrubTo(page: Page, seconds: number) {
  const ruler = page.getByTestId('timeline-ruler');
  const rbox = (await ruler.boundingBox())!;
  const scroll = page.getByTestId('timeline-scroll');
  const sbox = (await scroll.boundingBox())!;
  const pps = Number(await scroll.getAttribute('data-pps'));
  const x = rbox.x + 46 + seconds * pps;
  await page.mouse.click(Math.min(sbox.x + sbox.width - 3, Math.max(sbox.x + 48, x)), rbox.y + rbox.height / 2);
  await page.waitForTimeout(260);
}

test.describe('릴컷 스튜디오 편집 흐름', () => {
  test('멀티클립 · 재생 · 자막 · 모자이크 · 필터 · 오디오 · 내보내기', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });

    await page.goto('/');
    await expect(page.getByText('모두비 컷').first()).toBeVisible();
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await expect(page.getByTestId('tool-dock')).toBeVisible();

    // ---------------------------------------------------------------- 1. 멀티 영상 업로드
    await page.getByTestId('tool-media').click();
    await page.getByTestId('media-input').setInputFiles([SAMPLE_A, SAMPLE_B]);
    await expect(page.getByTestId('clip-0')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('clip-1')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: '닫기' }).click();

    await waitForVideoFrame(page);
    const first = await canvasStats(page);
    expect(first.width).toBeGreaterThan(200);
    expect(first.nonBlack).toBeGreaterThan(0.5);
    expect(first.mean[2]).toBeGreaterThan(20); // 샘플 A 는 파란 배경

    // ---------------------------------------------------------------- 2. 재생 · 일시정지
    await page.getByTestId('play-toggle').click();
    await page.waitForTimeout(900);
    const playingStats = await canvasStats(page);
    const playingTime = await timecode(page);
    expect(playingTime).toBeGreaterThan(0.25);
    // 프레임이 실제로 바뀌었는지(움직이는 사각형)
    const diff = Math.abs(playingStats.mean[0] - first.mean[0]) + Math.abs(playingStats.mean[1] - first.mean[1]);
    expect(diff).toBeGreaterThan(0.3);
    expect(playingStats.nonBlack).toBeGreaterThan(0.5);

    await page.getByTestId('play-toggle').click();
    const pausedAt = await timecode(page);
    await page.waitForTimeout(400);
    expect(Math.abs((await timecode(page)) - pausedAt)).toBeLessThan(0.15);

    // ---------------------------------------------------------------- 3. 스크럽
    await scrubTo(page, 2.0);
    const scrubbed = await timecode(page);
    expect(scrubbed).toBeGreaterThan(1.2);
    expect(scrubbed).toBeLessThan(2.8);
    const afterScrub = await canvasStats(page);
    expect(afterScrub.nonBlack).toBeGreaterThan(0.4);

    // ---------------------------------------------------------------- 4. 분할 (Split)
    await page.getByTestId('clip-0').click();
    await expect(page.getByTestId('quick-split')).toBeVisible();
    await page.getByTestId('quick-split').click();
    await expect(page.getByTestId('clip-2')).toBeVisible({ timeout: 10_000 });

    // ---------------------------------------------------------------- 5. 자막 + 애니메이션
    await page.getByTestId('tool-text').click();
    await page.getByTestId('text-add').click();
    await page.getByTestId('text-input').fill('오늘도 릴컷으로 자막 테스트');
    await page.waitForTimeout(200);
    const withText = await canvasStats(page);
    expect(withText.nonBlack).toBeGreaterThan(0.4);
    // 팝 애니메이션 선택 → 캔버스가 계속 그려진다(에러 없이)
    await page.getByRole('button', { name: '팝', exact: true }).click();
    await page.waitForTimeout(250);
    expect((await canvasStats(page)).nonBlack).toBeGreaterThan(0.3);

    // ---------------------------------------------------------------- 6. 후킹 타이틀
    const shotsDir = path.join(HERE, 'screenshots');
    await snapCanvas(page, path.join(shotsDir, `${testInfo.project.name}-subtitle.png`));
    await page.getByTestId('tool-hook').click();
    await page.getByTestId('hook-add').click();
    await page.getByTestId('text-input').fill('결혼준비 3개월 단축한 이유');
    await page.waitForTimeout(250);
    const hookStats = await canvasStats(page, { x: 0.05, y: 0.12, w: 0.9, h: 0.22 });
    expect(hookStats.nonBlack).toBeGreaterThan(0.02);

    // ---------------------------------------------------------------- 7. 모자이크 + 키프레임 2개
    await page.getByTestId('tool-mask').click();
    await page.getByTestId('mask-add').click();
    await page.getByTestId('mask-strength').fill('75');
    await page.getByTestId('mask-keyframe').click();
    const maskBlock = page.locator('[data-testid^="mask-block-"]').first();
    await expect(maskBlock).toContainText('키1', { timeout: 5000 });

    // 다른 시점으로 옮긴 뒤, 프리뷰에서 모자이크 박스를 끌어 옮기고 키를 또 찍는다
    await scrubTo(page, 3.4);
    const canvas = page.getByTestId('preview-canvas');
    const cbox = (await canvas.boundingBox())!;
    await page.mouse.move(cbox.x + cbox.width * 0.5, cbox.y + cbox.height * 0.33);
    await page.mouse.down();
    await page.mouse.move(cbox.x + cbox.width * 0.58, cbox.y + cbox.height * 0.52, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const maskKeysBefore = Number((await maskBlock.innerText()).match(/키(\d+)/)?.[1] ?? '0');
    await page.getByTestId('mask-keyframe').click();
    await page.waitForTimeout(300);
    const maskKeysAfter = Number((await maskBlock.innerText()).match(/키(\d+)/)?.[1] ?? '0');
    expect(maskKeysBefore).toBe(1);
    expect(maskKeysAfter).toBe(2);

    await snapCanvas(page, path.join(shotsDir, `${testInfo.project.name}-mask-keys.png`));

    // 모자이크가 실제로 픽셀을 바꾸는지: 마스크 영역 평균이 지우기 전후로 달라진다
    const box = { x: 0.25, y: 0.2, w: 0.5, h: 0.4 };
    const masked = await canvasStats(page, box);
    await page.getByRole('button', { name: '모자이크 삭제' }).click();
    await page.waitForTimeout(250);
    const unmasked = await canvasStats(page, box);
    const maskDelta =
      Math.abs(masked.mean[0] - unmasked.mean[0]) +
      Math.abs(masked.mean[1] - unmasked.mean[1]) +
      Math.abs(masked.mean[2] - unmasked.mean[2]);
    expect(maskDelta).toBeGreaterThan(0.5);
    // 되돌리기로 모자이크 복구
    await page.getByTestId('undo').click();
    await page.waitForTimeout(250);

    // ---------------------------------------------------------------- 8. 필터
    await page.getByTestId('tool-look').click();
    const beforeFilter = await canvasStats(page);
    await page.getByTestId('look-duotone').click();
    await page.waitForTimeout(300);
    const afterFilter = await canvasStats(page);
    const filterDelta =
      Math.abs(beforeFilter.mean[0] - afterFilter.mean[0]) +
      Math.abs(beforeFilter.mean[1] - afterFilter.mean[1]) +
      Math.abs(beforeFilter.mean[2] - afterFilter.mean[2]);
    expect(filterDelta).toBeGreaterThan(2);
    await snapCanvas(page, path.join(shotsDir, `${testInfo.project.name}-look.png`));
    await page.getByTestId('look-none').click();

    // ---------------------------------------------------------------- 9. 오디오 레이어
    await page.getByTestId('tool-audio').click();
    await page.getByTestId('audio-input').setInputFiles(TONE);
    await expect(page.locator('text=tone.wav').first()).toBeVisible({ timeout: 10_000 });

    // ---------------------------------------------------------------- 10. 트랜지션
    await page.getByTestId('tool-media').click();
    await page.getByRole('button', { name: '닫기' }).click();
    await page.getByTestId('clip-2').click();
    await page.getByTestId('quick-transition').click();
    await page.getByRole('button', { name: '크로스디졸브' }).click();
    await expect(page.getByTestId('clip-2')).toContainText('크로스디졸브');
    // 겹치는 길이를 0.8초로 늘려 중간 프레임을 확인한다
    await page.locator('input[type="range"]').first().fill('0.8');

    // ---------------------------------------------------------------- 11. 되돌리기 / 다시 실행
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('clip-2')).toContainText('컷');
    await page.getByTestId('redo').click();
    await expect(page.getByTestId('clip-2')).toContainText('크로스디졸브');
    // 트랜지션 한가운데: 두 클립이 섞여 그려진다(한쪽 색만 보이지 않는다)
    await page.getByRole('button', { name: '닫기' }).click();
    await scrubTo(page, 4.2);
    const onlyB = await canvasStats(page);
    await scrubTo(page, 2.78);
    const transitionFrame = await canvasStats(page);
    expect(transitionFrame.nonBlack).toBeGreaterThan(0.4);
    // sample-b(초록)만 있는 프레임과 비교해 파랑(앞 클립) 성분이 섞여 있어야 한다
    const blueGap = Math.abs(transitionFrame.mean[2] - onlyB.mean[2]);
    const greenGap = Math.abs(transitionFrame.mean[1] - onlyB.mean[1]);
    expect(blueGap).toBeGreaterThan(2);
    await snapCanvas(page, path.join(shotsDir, `${testInfo.project.name}-transition.png`));

    // ---------------------------------------------------------------- 12. 내보내기
    await page.getByTestId('open-export').click();
    await page.getByTestId('export-start').click();
    await expect(page.getByTestId('export-result')).toBeVisible({ timeout: 150_000 });
    const exported = await page.evaluate(() => {
      const video = document.querySelector('video[controls]') as HTMLVideoElement | null;
      return {
        hasVideo: Boolean(video),
        src: video?.src?.slice(0, 5) ?? '',
        size: video ? video.videoWidth * video.videoHeight : 0,
      };
    });
    expect(exported.hasVideo).toBe(true);
    expect(exported.src).toBe('blob:');
    await expect(page.getByTestId('export-share')).toBeVisible();

    // 결과물 안에 실제 영상 프레임이 들어 있는지(검은 화면이 아닌지) 직접 확인
    const outFrame = await page.evaluate(async () => {
      const video = document.querySelector('video[controls]') as HTMLVideoElement;
      const probe = document.createElement('video');
      probe.src = video.src;
      probe.muted = true;
      probe.playsInline = true;
      await new Promise<void>((resolve) => {
        probe.onloadeddata = () => resolve();
        probe.onerror = () => resolve();
        window.setTimeout(resolve, 6000);
      });
      probe.currentTime = 0.6;
      await new Promise<void>((resolve) => {
        probe.onseeked = () => resolve();
        window.setTimeout(resolve, 2500);
      });
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 320;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonBlack = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 30) nonBlack += 1;
        n += 1;
      }
      return { w: probe.videoWidth, h: probe.videoHeight, duration: probe.duration, nonBlack: nonBlack / n };
    });
    expect(outFrame.w).toBeGreaterThan(500);
    expect(outFrame.h).toBeGreaterThan(800);
    expect(outFrame.nonBlack).toBeGreaterThan(0.3);

    // ---------------------------------------------------------------- 화면 검증
    const shots = path.join(HERE, 'screenshots');
    await page.getByRole('button', { name: '닫기' }).click();
    await page.screenshot({ path: path.join(shots, `${testInfo.project.name}-editor.png`), fullPage: false });

    if (testInfo.project.name === 'mobile') {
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
          overflowY: doc.scrollHeight - window.innerHeight,
          overlap,
          dockInside: buttons.every((b) => b.left >= -1 && b.right <= window.innerWidth + 1),
        };
      });
      expect(layout.overflowX).toBeLessThanOrEqual(1);
      expect(layout.overlap).toBe(0);
      expect(layout.dockInside).toBe(true);
      await page.screenshot({ path: path.join(shots, 'mobile-toolbar.png') });
    }

    // 콘솔 에러 0건
    expect(errors, `콘솔 에러: ${errors.join(' | ')}`).toHaveLength(0);
  });
});
