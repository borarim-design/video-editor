import { Suspense, lazy, useEffect, useState } from 'react';
import { ModeBar, readMode, writeMode, type AppMode } from './components/ModeBar';
import VideoMode from './VideoMode';

const CardnewsMode = lazy(() => import('./cardnews/App'));

/**
 * 통합 앱 셸 — 영상(모두비 컷)과 카드뉴스가 한 레포·한 번들·한 디자인 루트를 쓴다.
 *
 * 두 모드는 동시에 마운트해 두고 `display` 만 바꾼다. 영상 작업 중 카드뉴스를
 * 잠깐 보고 돌아와도 편집 중이던 컷·타임라인이 사라지지 않는다.
 * (두 모드의 CSS 는 카드뉴스 쪽만 `.cn-scope` 로 격리해 서로 침범하지 않는다.)
 */
export default function App() {
  const [mode, setMode] = useState<AppMode>(() => readMode());
  // 카드뉴스는 처음 열 때 마운트한다. 영상만 쓰는 동안 카드뉴스 폰트(수십 MB)를
  // 미리 받지 않고, 한 번 열면 계속 살려 두어 작업이 사라지지 않는다.
  const [cardnewsReady, setCardnewsReady] = useState(() => mode === 'cardnews');
  // 카드뉴스는 캔버스 측정을 쓰므로 브라우저에서만 마운트한다(SSR 스모크 테스트 대비).
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    writeMode(mode);
    document.documentElement.dataset.mode = mode;
    if (mode === 'cardnews') setCardnewsReady(true);
  }, [mode]);

  return (
    <div className="app-shell" data-testid="app-shell" data-mode={mode}>
      <ModeBar mode={mode} onChange={setMode} />
      <div
        className="mode-pane"
        data-testid="video-mode"
        style={{ display: mode === 'video' ? undefined : 'none' }}
      >
        <VideoMode />
      </div>
      <div
        className="mode-pane"
        data-testid="cardnews-mode"
        style={{ display: mode === 'cardnews' ? undefined : 'none' }}
      >
        {mounted && cardnewsReady ? (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-studio-400">
                카드뉴스 불러오는 중…
              </div>
            }
          >
            <CardnewsMode />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
