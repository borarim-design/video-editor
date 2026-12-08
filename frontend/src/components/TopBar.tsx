import { useEditor } from '../editor/EditorContext';
import type { AspectId } from '../engine/timeline';

const ASPECTS: { id: AspectId; label: string }[] = [
  { id: '9:16', label: '9:16' },
  { id: '3:4', label: '3:4' },
  { id: '1:1', label: '1:1' },
  { id: '16:9', label: '16:9' },
];

export function TopBar({ onExport }: { onExport: () => void }) {
  const { project, setProject, undo, redo, canUndo, canRedo } = useEditor();

  return (
    <header className="flex h-11 shrink-0 items-center gap-1.5 border-b border-studio-700/80 bg-studio-950/95 px-2.5">
      <span className="flex items-center gap-1 text-[13px] font-black tracking-tight text-white">
        <span className="grid h-5 w-5 place-items-center rounded-md bg-gradient-to-br from-neon to-neon-cyan text-[10px]">
          ✂
        </span>
        모두비 컷
        <span className="hidden text-[9px] font-semibold text-studio-500 sm:inline">AI 영상 편집기</span>
      </span>

      <div className="ml-1 flex overflow-hidden rounded-lg border border-studio-600">
        {ASPECTS.map((aspect) => (
          <button
            key={aspect.id}
            type="button"
            onClick={() => setProject((prev) => ({ ...prev, aspect: aspect.id }))}
            data-testid={`aspect-${aspect.id}`}
            className={`px-1.5 py-1 text-[10px] font-bold ${
              project.aspect === aspect.id ? 'bg-neon text-white' : 'bg-studio-800/70 text-studio-300'
            }`}
          >
            {aspect.label}
          </button>
        ))}
      </div>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          aria-label="되돌리기"
          data-testid="undo"
          className="grid h-7 w-7 place-items-center rounded-lg border border-studio-600 text-[11px] text-studio-200 disabled:opacity-30"
        >
          ↺
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          aria-label="다시 실행"
          data-testid="redo"
          className="grid h-7 w-7 place-items-center rounded-lg border border-studio-600 text-[11px] text-studio-200 disabled:opacity-30"
        >
          ↻
        </button>
        <button
          type="button"
          onClick={onExport}
          data-testid="open-export"
          className="rounded-lg bg-neon px-2.5 py-1.5 text-[11px] font-bold text-white shadow-glow"
        >
          내보내기
        </button>
      </div>
    </header>
  );
}
