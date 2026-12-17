import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * 카드뉴스 스튜디오만 따로 빌드하는 설정.
 *
 * `bora-blog-lab`(Cloudflare Workers) 안에서 카드뉴스가 독립 실행되도록, 영상
 * 모드·앱 셸 없이 카드뉴스 화면만 번들한다. 결과물은 기본적으로
 * `projects/bora-blog-lab/public/cardnews-app/` 로 떨어지고, 폰트(36종)·패턴 배경
 * 이미지(108종)도 `public/` 에서 함께 복사되어 `/cardnews-app/fonts/…` 로 잡힌다.
 *
 *   npm run build:cardnews                     (기본: bora-blog-lab/public/cardnews-app)
 *   VITE_CARDNEWS_OUT=/tmp/cn npm run build:cardnews   (다른 곳으로 뽑을 때)
 *
 * 영상 앱 배포(`npm run build`)에는 영향이 없다.
 */
const here = import.meta.dirname ?? process.cwd();
const base = process.env.VITE_CARDNEWS_BASE || '/cardnews-app/';
const outDir =
  process.env.VITE_CARDNEWS_OUT || resolve(here, '../../bora-blog-lab/public/cardnews-app');

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      // Vite 는 진입 html 이름을 그대로 낸다 — `/cardnews-app/`(디렉터리 인덱스)로
      // 바로 열리도록 cardnews.html → index.html 로 바꿔 둔다.
      name: 'cardnews-index-html',
      closeBundle() {
        const from = resolve(outDir, 'cardnews.html');
        if (!existsSync(from)) return;
        const to = resolve(outDir, 'index.html');
        rmSync(to, { force: true });
        renameSync(from, to);
      },
    },
  ],
  // 폰트·패턴 배경은 카드뉴스가 직접 쓰는 정적 에셋이라 함께 복사한다.
  publicDir: resolve(here, 'public'),
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: resolve(here, 'cardnews.html'),
    },
  },
});
