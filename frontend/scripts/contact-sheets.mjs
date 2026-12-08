/**
 * 연락 시트 · 검증 스크린샷 생성 — `npm run shots`
 *
 *   · gallery.html(앱과 같은 캔버스 렌더러)을 열어 프리셋·말풍선·프레임 연락 시트를 찍고
 *   · 실제 앱(데스크톱 1280×900 / 모바일 390×844)에서 민트 박스·말풍선·프레임을 얹어 찍는다.
 *
 * 결과는 `downloads/모두비-컷-프리셋/` 에 저장한다.
 * 미리보기 서버(`npm run preview -- --port 4173`)가 떠 있어야 한다.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '..');
const OUT = path.resolve(FRONTEND, '../../..', 'downloads', '모두비-컷-프리셋');
const FIXTURES = path.join(FRONTEND, 'e2e', 'fixtures');
const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173/video-editor/';
const SYSROOT = '/workspace/.local/sysroot/usr/lib/x86_64-linux-gnu';
const env = {
  ...process.env,
  ...(existsSync(SYSROOT) ? { LD_LIBRARY_PATH: [SYSROOT, process.env.LD_LIBRARY_PATH ?? ''].filter(Boolean).join(':') } : {}),
};

const die = (msg) => {
  console.error('✗', msg);
  process.exit(1);
};

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-sandbox'],
  env,
});

const errors = [];
function watch(page, label) {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${label} console: ${msg.text()}`);
  });
}

// ---------------------------------------------------------------- 1. 연락 시트(gallery)
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(page, 'gallery');
  await page.goto(`${BASE}gallery.html`, { waitUntil: 'load' });
  await page
    .waitForFunction(() => !document.body.innerText.includes('폰트 불러오는 중'), null, { timeout: 60_000 })
    .catch(() => die('gallery 폰트 로딩이 끝나지 않았습니다'));
  await page.waitForTimeout(800);

  const shot = async (file, target) => {
    const pathName = path.join(OUT, file);
    if (target) await page.locator(target).screenshot({ path: pathName });
    else await page.screenshot({ path: pathName, fullPage: true });
    console.log('✓', file);
  };

  await shot('00-전체-연락시트.png');
  await shot('01-타이틀-프리셋.png', 'section:nth-of-type(1)');
  await shot('02-자막-프리셋.png', 'section:nth-of-type(2)');
  await shot('03-컬러-조합.png', 'section:nth-of-type(3)');
  await shot('11-말풍선-모양-6종.png', '#bubble-shapes');
  await shot('12-말풍선-색-9종.png', '#bubble-colors');
  await shot('13-말풍선-꼬리-9방향.png', '#bubble-tails');
  await shot('14-프레임-장식.png', '#frame-decor');
  await page.close();
}

// ---------------------------------------------------------------- 2. 데스크톱 앱
async function addClip(page, file) {
  await page.getByTestId('tool-media').click();
  await page.getByTestId('media-input').setInputFiles(file);
  await page.getByTestId('clip-0').waitFor({ timeout: 30_000 });
  const close = page.getByRole('button', { name: '닫기' });
  if (await close.isVisible().catch(() => false)) await close.click();
  await page.waitForTimeout(700);
}

async function snapCanvas(page, file) {
  const dataUrl = await page.evaluate(
    () => document.querySelector('[data-testid="preview-canvas"]').toDataURL('image/png'),
  )
  const target = path.join(OUT, file);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(target, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('✓', file);
}

const CLIP = path.join(FIXTURES, '오롯실비', 'moksal.webm');

{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(page, 'desktop');
  await page.goto(BASE);
  await page.getByTestId('preview-canvas').waitFor();
  await addClip(page, CLIP);

  // 민트 빅타이틀 (레퍼런스 1)
  await page.getByTestId('tool-hook').click();
  await page.getByTestId('hook-add').click();
  await page.getByTestId('hook-preset-cut-mint').click();
  await page.waitForTimeout(500);
  await snapCanvas(page, '15-민트-빅타이틀.png');
  await page.screenshot({ path: path.join(OUT, '06-라이브-적용화면.png') });
  console.log('✓ 06-라이브-적용화면.png');

  // 민트 번호 박스 + 진행 바 (레퍼런스 2)
  await page.getByTestId('hook-preset-cut-mint-number').click();
  await page.getByTestId('text-input').fill('Claude Pro 결제');
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '닫기' }).click();
  await page.getByTestId('tool-look').click();
  await page.getByTestId('frame-progress-toggle').click();
  await page.waitForTimeout(500);
  await snapCanvas(page, '16-민트-번호박스-진행바.png');
  await page.getByTestId('frame-progress-toggle').click();

  // 말풍선 6종을 앱 캔버스에서 한 번에 확인(모양만 바꿔 찍는다)
  await page.getByRole('button', { name: '닫기' }).click();
  await page.getByTestId('tool-sticker').click();
  await page.getByTestId('bubble-add').click();
  await page.getByTestId('bubble-text').fill('이거 진짜 대박');
  await page.getByTestId('bubble-size').fill('7');
  await page.waitForTimeout(400);
  await snapCanvas(page, '17-앱-말풍선-스티커.png');
  await page.screenshot({ path: path.join(OUT, '18-데스크톱-말풍선-패널.png') });
  console.log('✓ 18-데스크톱-말풍선-패널.png');
  await page.close();
}

// ---------------------------------------------------------------- 3. 모바일 앱
{
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  });
  watch(page, 'mobile');
  await page.goto(BASE);
  await page.getByTestId('preview-canvas').waitFor();
  await addClip(page, CLIP);

  // 후킹 시트 — 민트 박스가 칩으로 보인다
  await page.getByTestId('tool-hook').click();
  await page.getByTestId('hook-add').click();
  await page.getByTestId('hook-preset-cut-mint').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '04-모바일-후킹시트.png') });
  console.log('✓ 04-모바일-후킹시트.png');

  await page.getByTestId('hook-preset-cut-mint-number').click();
  await page.waitForTimeout(450);
  await snapCanvas(page, '19-모바일-민트-번호박스.png');
  await page.getByRole('button', { name: '닫기' }).click();

  // 빠른 툴바(제목 선택 상태)
  await page.getByTestId('quick-hook-presets').waitFor();
  await page.screenshot({ path: path.join(OUT, '07-모바일-빠른툴바.png') });
  console.log('✓ 07-모바일-빠른툴바.png');

  // 스티커 시트 — 말풍선 편집
  await page.getByTestId('tool-sticker').click();
  await page.getByTestId('bubble-add').click();
  await page.getByTestId('bubble-text').fill('말풍선 스티커');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, '20-모바일-말풍선-시트.png') });
  console.log('✓ 20-모바일-말풍선-시트.png');
  await page.getByRole('button', { name: '닫기' }).click();

  // 필터 시트 — 프레임 장식
  await page.getByTestId('tool-look').click();
  await page.getByTestId('frame-browser-toggle').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '21-모바일-프레임-장식.png') });
  console.log('✓ 21-모바일-프레임-장식.png');
  await page.getByTestId('frame-pixel-toggle').click();
  await page.getByTestId('frame-progress-toggle').click();
  await page.waitForTimeout(400);
  await snapCanvas(page, '22-모바일-프레임-셋.png');
  await page.close();
}

await browser.close();
if (errors.length) {
  console.error('\n콘솔 에러', errors.length, '건');
  errors.forEach((line) => console.error(' ·', line));
  process.exitCode = 1;
} else {
  console.log('\n콘솔 에러 0건 · 스크린샷 저장 위치:', OUT);
}
