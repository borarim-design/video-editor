import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

/**
 * 이 작업 환경은 chromium 이 필요로 하는 시스템 라이브러리를 별도 sysroot 에
 * 풀어 두었다. 브라우저 프로세스에만 LD_LIBRARY_PATH 로 알려 준다.
 * (일반 PC 에서는 이 경로가 없으므로 아무 일도 하지 않는다.)
 */
const SYSROOT = '/workspace/.local/sysroot/usr/lib/x86_64-linux-gnu';
const browserEnv: Record<string, string> = {
  ...(process.env as Record<string, string>),
  ...(existsSync(SYSROOT)
    ? { LD_LIBRARY_PATH: [SYSROOT, process.env.LD_LIBRARY_PATH ?? ''].filter(Boolean).join(':') }
    : {}),
};

/**
 * 실제 브라우저 E2E — 데스크톱(1280×900)과 모바일(390×844, 터치) 두 프로젝트.
 *
 *   npm run e2e            (dist 빌드 후 preview 서버를 자동으로 띄운다)
 *
 * 샘플 영상은 `python3 e2e/make_samples.py` 로 만든다(커밋된 fixtures 사용).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173/video-editor/',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 900 },
        launchOptions: {
          args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-sandbox'],
          env: browserEnv,
        },
      },
    },
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        launchOptions: {
          args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-sandbox'],
          env: browserEnv,
        },
      },
    },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/video-editor/',
    reuseExistingServer: true,
    timeout: 90_000,
  },
});
