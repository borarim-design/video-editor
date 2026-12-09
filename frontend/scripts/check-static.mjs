/**
 * 정적 빌드 산출물 검사 — GitHub Pages 에 그대로 올릴 수 있는지 확인한다.
 *
 *   1) dist/index.html 의 자산 경로가 base(`/video-editor/`) 로 시작하는지
 *   2) `src/design-kit/font-catalog.ts` 에 선언된 모든 폰트 파일이 dist/fonts 에 존재하는지
 *   3) JS 번들이 같은 base 로 폰트를 찾는지 (서버 API 호출이 없는지)
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.env.VITE_BASE_PATH || '/video-editor/';
const dist = join(root, 'dist');

const fail = (msg) => {
  console.error('✗', msg);
  process.exitCode = 1;
};
const ok = (msg) => console.log('✓', msg);

if (!existsSync(dist)) {
  fail('dist 가 없습니다. 먼저 `npm run build` 를 실행하세요.');
  process.exit(1);
}

// 1) index.html
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const assetRefs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const badRefs = assetRefs.filter((u) => u.startsWith('/') && !u.startsWith(base));
if (badRefs.length) fail(`base(${base}) 가 아닌 절대 경로: ${badRefs.join(', ')}`);
else ok(`index.html 자산 ${assetRefs.length}개 모두 base 경로 사용`);

if (!new RegExp(`(?:src|href)="${base}assets/`).test(html)) fail('번들 자산 경로가 base 아래에 없습니다');
if (!html.includes(`${base}favicon.svg`)) fail('favicon 경로가 base 아래에 없습니다');

// 2) 폰트 — font-catalog.ts 를 단일 원본으로 삼아 모든 선언 파일(.ttf/.woff/.woff2) 확인
const catalogSrc = readFileSync(join(root, 'src/design-kit/font-catalog.ts'), 'utf8');
const declaredFonts = [...new Set([...catalogSrc.matchAll(/'([a-z0-9-]+\.(?:ttf|woff2?))'/gi)].map((m) => m[1]))];
if (!declaredFonts.length) fail('font-catalog.ts 에서 폰트 파일 목록을 읽지 못했습니다');

const fontsDir = join(dist, 'fonts');
const fonts = existsSync(fontsDir) ? readdirSync(fontsDir) : [];
const missingFonts = declaredFonts.filter((f) => !fonts.includes(f));
if (missingFonts.length) fail(`누락된 폰트 파일: ${missingFonts.join(', ')}`);
else ok(`카탈로그 폰트 ${declaredFonts.length}개 파일 모두 존재 (dist/fonts 총 ${fonts.length}개)`);

// 3) JS 번들
const assetDir = join(dist, 'assets');
const jsFiles = existsSync(assetDir) ? readdirSync(assetDir).filter((f) => f.endsWith('.js')) : [];
if (!jsFiles.length) fail('dist/assets 에 JS 번들이 없습니다');
const js = jsFiles.map((f) => readFileSync(join(assetDir, f), 'utf8')).join('\n');
if (!js.includes(base)) fail(`번들에 base(${base}) 문자열이 없습니다`);
else ok(`번들에 base(${base}) 포함`);
if (!js.includes('/fonts/')) fail('번들에 /fonts/ 경로가 없습니다');
else ok('번들이 정적 /fonts/ 경로를 사용');

const apiHits = [...js.matchAll(/[`'"]\/api\//g)].length;
if (apiHits > 0) fail(`번들에 서버 API 경로가 ${apiHits}곳 남아 있습니다`);
else ok('번들에 /api/ 호출 없음');

console.log(process.exitCode ? '\n정적 빌드 검사 실패' : '\n정적 빌드 검사 통과');
