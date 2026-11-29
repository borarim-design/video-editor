import { useEditor } from '../editor/EditorContext';
import { ANIM_PRESETS } from '../engine/ease';
import { TimelineEditor, layoutSlots } from '../engine/timeline';
import { MediaSheet, StickerSheet, AudioSheet } from './sheets/MediaSheet';
import { TextSheet } from './sheets/TextSheet';
import { MaskSheet } from './sheets/MaskSheet';
import { LookSheet, TransitionSheet } from './sheets/LookSheet';
import { ClipSheet } from './sheets/ClipSheet';
import { ExportSheet } from './sheets/ExportSheet';

export type SheetId =
  | 'media'
  | 'text'
  | 'hook'
  | 'mask'
  | 'look'
  | 'transition'
  | 'sticker'
  | 'audio'
  | 'clip'
  | 'export'
  | 'anim'
  | null;

const TOOLS: { id: Exclude<SheetId, null | 'clip' | 'transition' | 'export' | 'anim'>; label: string; icon: string }[] = [
  { id: 'media', label: '영상', icon: '🎞️' },
  { id: 'text', label: '자막', icon: '💬' },
  { id: 'hook', label: '후킹', icon: '🔥' },
  { id: 'mask', label: '모자이크', icon: '🩹' },
  { id: 'look', label: '필터', icon: '🎨' },
  { id: 'sticker', label: '스티커', icon: '⭐' },
  { id: 'audio', label: '오디오', icon: '🎵' },
];

/**
 * 하단 컨텍스트 툴바 + 컴팩트 편집 시트.
 * 기본은 7개 도구, 클립을 고르면 그 클립의 동작(분할·속도·애니메이션…)으로 바뀐다.
 */
export function ToolDock({ sheet, setSheet }: { sheet: SheetId; setSheet: (id: SheetId) => void }) {
  const {
    project,
    setProject,
    selectedClipId,
    setSelectedClipId,
    selectedTextId,
    selectedMaskId,
    selectedAudioId,
    selectedStickerId,
    getTime,
    showToast,
    duration,
  } = useEditor();

  const editor = new TimelineEditor(project.fps);
  const slot = layoutSlots(project.clips).find((s) => s.clip.id === selectedClipId) ?? null;
  const clip = slot?.clip ?? null;

  const anySelection = Boolean(selectedClipId || selectedTextId || selectedMaskId || selectedAudioId || selectedStickerId);
  const close = () => setSheet(null);
  const toggle = (id: SheetId) => setSheet(sheet === id ? null : id);

  const quickSplit = () => {
    if (!slot) return;
    const t = getTime();
    if (t <= slot.start + 0.05 || t >= slot.end - 0.05) {
      showToast('재생 위치를 클립 안쪽으로 옮긴 뒤 눌러 주세요', 'error');
      return;
    }
    setProject((prev) => ({ ...prev, clips: editor.split(prev.clips, t) }));
    showToast('분할했어요');
  };

  return (
    <div className="shrink-0">
      {sheet === 'media' ? <MediaSheet onClose={close} /> : null}
      {sheet === 'text' ? <TextSheet onClose={close} /> : null}
      {sheet === 'hook' ? <TextSheet onClose={close} hookMode /> : null}
      {sheet === 'mask' ? <MaskSheet onClose={close} /> : null}
      {sheet === 'look' ? <LookSheet onClose={close} /> : null}
      {sheet === 'transition' ? <TransitionSheet onClose={close} /> : null}
      {sheet === 'sticker' ? <StickerSheet onClose={close} /> : null}
      {sheet === 'audio' ? <AudioSheet onClose={close} /> : null}
      {sheet === 'clip' ? (
        <ClipSheet onClose={close} onOpenTransition={() => setSheet('transition')} />
      ) : null}
      {sheet === 'anim' && clip ? (
        <div className="mx-auto w-full max-w-[640px] border-t border-studio-700/80 bg-studio-850/95 px-3 py-2">
          <div className="flex items-center">
            <span className="text-[12px] font-bold text-studio-100">클립 등장 애니메이션</span>
            <button
              type="button"
              onClick={close}
              aria-label="닫기"
              className="ml-auto grid h-6 w-6 place-items-center rounded-full border border-studio-600 text-[11px] text-studio-300"
            >
              ✕
            </button>
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {ANIM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  setProject((prev) => ({
                    ...prev,
                    clips: prev.clips.map((c) =>
                      c.id === clip.id ? { ...c, anim: { ...c.anim, preset: preset.id } } : c,
                    ),
                  }))
                }
                className={`rounded-lg border px-1 py-1.5 text-[10px] font-semibold ${
                  clip.anim.preset === preset.id
                    ? 'border-neon bg-neon/20 text-white'
                    : 'border-studio-600 text-studio-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {sheet === 'export' ? <ExportSheet onClose={close} /> : null}

      {clip ? (
        <div className="mx-auto flex w-full max-w-[560px] items-center gap-1 overflow-x-auto border-t border-studio-700/80 bg-studio-900/95 px-2 py-1.5 scroll-thin">
          <span className="shrink-0 rounded bg-neon/20 px-1.5 py-0.5 text-[9px] font-bold text-neon-soft">
            {(slot?.index ?? 0) + 1}번 클립
          </span>
          <button
            type="button"
            onClick={quickSplit}
            data-testid="quick-split"
            className="shrink-0 rounded-lg border border-studio-600 px-1.5 py-1.5 text-[9px] font-semibold text-studio-200"
          >
            ✂️ 분할
          </button>
          <button
            type="button"
            onClick={() => toggle('clip')}
            className={`shrink-0 rounded-lg border px-1.5 py-1.5 text-[9px] font-semibold ${
              sheet === 'clip' ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-200'
            }`}
          >
            ⚙️ 속도·소리
          </button>
          <button
            type="button"
            onClick={() => toggle('anim')}
            className={`shrink-0 rounded-lg border px-1.5 py-1.5 text-[9px] font-semibold ${
              sheet === 'anim' ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-200'
            }`}
          >
            ✨ 애니메이션
          </button>
          <button
            type="button"
            onClick={() => toggle('transition')}
            data-testid="quick-transition"
            className={`shrink-0 rounded-lg border px-1.5 py-1.5 text-[9px] font-semibold ${
              sheet === 'transition' ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-200'
            }`}
          >
            🔀 트랜지션
          </button>
          <button
            type="button"
            onClick={() => {
              setProject((prev) => ({ ...prev, clips: editor.duplicate(prev.clips, clip.id) }));
              showToast('복제했어요');
            }}
            data-testid="quick-duplicate"
            className="shrink-0 rounded-lg border border-studio-600 px-1.5 py-1.5 text-[9px] font-semibold text-studio-200"
          >
            ⧉ 복제
          </button>
          <button
            type="button"
            onClick={() => {
              setProject((prev) => ({ ...prev, clips: editor.rippleDelete(prev.clips, clip.id) }));
              setSelectedClipId(null);
              showToast('지웠어요');
            }}
            data-testid="quick-delete"
            className="shrink-0 rounded-lg border border-red-500/40 px-1.5 py-1.5 text-[9px] font-semibold text-red-300"
          >
            🗑 삭제
          </button>
          <button
            type="button"
            onClick={() => setSelectedClipId(null)}
            className="shrink-0 rounded-lg px-1 py-1.5 text-[9px] text-studio-400"
          >
            해제
          </button>
        </div>
      ) : null}

      <nav
        className="mx-auto grid w-full max-w-[560px] grid-cols-7 gap-0.5 border-t border-studio-700/80 bg-studio-950/95 px-1 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5"
        data-testid="tool-dock"
      >
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            data-testid={`tool-${tool.id}`}
            onClick={() => toggle(tool.id)}
            className={`flex flex-col items-center gap-0.5 rounded-lg py-1 ${
              sheet === tool.id ? 'bg-neon/20 text-white' : 'text-studio-300'
            }`}
          >
            <span className="text-[15px] leading-none">{tool.icon}</span>
            <span className="text-[9px] font-semibold">{tool.label}</span>
          </button>
        ))}
      </nav>

      {!anySelection && project.clips.length > 0 && sheet === null ? (
        <p className="bg-studio-950/95 px-3 pb-1 text-center text-[9px] text-studio-500">
          {duration.toFixed(1)}초 · 클립을 탭하면 분할·속도·트랜지션 메뉴가 열려요
        </p>
      ) : null}
    </div>
  );
}
