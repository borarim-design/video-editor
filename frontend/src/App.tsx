import { useEffect, useState } from 'react';
import { EditorProvider, useEditor } from './editor/EditorContext';
import { TopBar } from './components/TopBar';
import { PreviewStage } from './components/PreviewStage';
import { TimelinePanel } from './components/TimelinePanel';
import { ToolDock, type SheetId } from './components/ToolDock';
import { ensureFontsLoaded } from './lib/fonts';

function Toast() {
  const { toast } = useEditor();
  if (!toast) return null;
  return (
    <div
      data-testid="toast"
      className={`pointer-events-none fixed inset-x-0 bottom-28 z-50 mx-auto w-fit max-w-[92vw] rounded-xl px-3 py-2 text-[12px] font-semibold shadow-panel ${
        toast.tone === 'error' ? 'bg-red-500/90 text-white' : 'bg-studio-100 text-studio-900'
      }`}
    >
      {toast.message}
    </div>
  );
}

/**
 * iOS Safari 주소창·키보드까지 반영한 실제 보이는 높이.
 * 100dvh 만으로는 키보드가 올라올 때 레이아웃이 줄지 않아 프리뷰가 가려진다.
 */
function useVisibleHeight() {
  useEffect(() => {
    const apply = () => {
      const vv = window.visualViewport;
      const next = Math.round(vv?.height ?? window.innerHeight);
      if (next > 240) document.documentElement.style.setProperty('--app-h', `${next}px`);
    };
    apply();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    window.addEventListener('orientationchange', apply);
    window.addEventListener('resize', apply);
    return () => {
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      window.removeEventListener('orientationchange', apply);
      window.removeEventListener('resize', apply);
    };
  }, []);
}

function Workspace() {
  const [sheet, setSheet] = useState<SheetId>(null);
  useVisibleHeight();

  useEffect(() => {
    void ensureFontsLoaded();
  }, []);

  const open = sheet !== null;

  /* 높이 잠금 레이아웃:
     TopBar + 프리뷰는 화면 위쪽에 붙박이고, 아래 영역만 남은 높이를 나눠 쓴다.
     어떤 편집 패널(자막·후킹·모자이크·필터·스티커·오디오)을 열어도 프리뷰는
     줄어들지도, 화면 밖으로 밀리지도 않는다. */
  return (
    <div
      className="grid w-full overflow-hidden bg-studio-900 text-studio-100"
      style={{
        height: 'var(--app-h, 100dvh)',
        gridTemplateRows: 'auto auto minmax(0, 1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
      }}
    >
      <TopBar onExport={() => setSheet('export')} />
      <PreviewStage compact={open} />

      <div className="flex min-h-0 min-w-0 flex-col">
        {/* 패널이 닫혀 있을 때는 남는 높이를 프리뷰와 타임라인 사이에 둔다
            (타임라인은 늘 하단 툴바 바로 위). 패널을 열면 그 자리를 패널이 쓴다. */}
        {open ? null : <div className="min-h-0 flex-1" />}
        <TimelinePanel compact={open} />
        <ToolDock sheet={sheet} setSheet={setSheet} />
      </div>

      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <EditorProvider>
      <Workspace />
    </EditorProvider>
  );
}
