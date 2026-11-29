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

function Workspace() {
  const [sheet, setSheet] = useState<SheetId>(null);
  const { project, duration } = useEditor();

  useEffect(() => {
    void ensureFontsLoaded();
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-studio-900 text-studio-100">
      <TopBar onExport={() => setSheet('export')} />

      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <PreviewStage />
        <section className="space-y-1 px-3 py-2 text-[10px] leading-relaxed text-studio-400">
          <p className="text-[11px] font-semibold text-studio-300">
            {project.clips.length ? `${project.clips.length}개 클립 · ${duration.toFixed(1)}초 편집 중` : '캡컷 스타일 모바일 영상 편집'}
          </p>
          <p>
            · 영상은 <b className="text-studio-200">여러 개를 한 번에</b> 골라 이어 붙일 수 있어요.
            <br />· 모자이크는 블러↔픽셀 강도 0~100%, 키를 찍으면 움직이는 얼굴을 따라가요.
            <br />· 편집은 기기 안에서만, 완성본은 “비디오 저장”으로 사진 앱에 바로 넣을 수 있어요.
          </p>
        </section>
      </div>

      <TimelinePanel />
      <ToolDock sheet={sheet} setSheet={setSheet} />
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
