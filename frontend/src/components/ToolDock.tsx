import { useEditor } from '../editor/EditorContext';
import { ANIM_PRESETS } from '../engine/ease';
import { TimelineEditor, layoutSlots } from '../engine/timeline';
import { blockRange, trimBlock, type BlockKind, type TrimEdge } from '../engine/trim';
import { formatTime } from '../lib/format';
import { hookTextPatch, preloadPresetFonts } from '../lib/hook-presets';
import { HOOK_PRESETS } from '../design-kit/presets';

/** 빠른 툴바에 늘어놓는 캡컷 레시피 — 2026-12-01 보라님 레퍼런스 6종 */
const CUT_HOOK_CHIPS = HOOK_PRESETS.filter((preset) => preset.id.startsWith('cut-'));
import { MediaSheet, StickerSheet, AudioSheet } from './sheets/MediaSheet';
import { TextSheet } from './sheets/TextSheet';
import { MaskSheet } from './sheets/MaskSheet';
import { LookSheet, TransitionSheet } from './sheets/LookSheet';
import { ClipSheet } from './sheets/ClipSheet';
import { ExportSheet } from './sheets/ExportSheet';
import { ModooviSheet } from './modoovi/ModooviSheet';
import { BgSheet } from './sheets/BgSheet';

export type SheetId =
  | 'media'
  | 'text'
  | 'hook'
  | 'mask'
  | 'look'
  | 'bg'
  | 'transition'
  | 'sticker'
  | 'audio'
  | 'clip'
  | 'export'
  | 'anim'
  | 'ai'
  | null;

const TOOLS: { id: Exclude<SheetId, null | 'clip' | 'transition' | 'export' | 'anim'>; label: string; icon: string }[] = [
  { id: 'media', label: '영상', icon: '🎞️' },
  { id: 'text', label: '자막', icon: '💬' },
  { id: 'hook', label: '후킹', icon: '🔥' },
  { id: 'mask', label: '모자이크', icon: '🩹' },
  { id: 'look', label: '필터', icon: '🎨' },
  { id: 'bg', label: '배경', icon: '🖼️' },
  { id: 'sticker', label: '스티커', icon: '⭐' },
  { id: 'audio', label: '오디오', icon: '🎵' },
  { id: 'ai', label: '모두비', icon: '✨' },
];

const KIND_LABEL: Record<BlockKind, string> = {
  clip: '영상 클립',
  text: '자막',
  mask: '모자이크',
  sticker: '스티커',
  audio: '오디오',
};

/**
 * 선택한 블록의 구간을 보여 주고 0.2초씩 미세 조절한다.
 * 손가락 드래그(타임라인 손잡이)가 어려울 때 쓰는 보조 수단 — 같은 계산
 * (`engine/trim`)을 쓴다.
 */
function TrimBar() {
  const {
    project,
    setProject,
    selectedClipId,
    selectedTextId,
    selectedMaskId,
    selectedStickerId,
    selectedAudioId,
    showToast,
    markLocked,
  } = useEditor();

  const target: { kind: BlockKind; id: string } | null = selectedClipId
    ? { kind: 'clip', id: selectedClipId }
    : selectedTextId
      ? { kind: 'text', id: selectedTextId }
      : selectedMaskId
        ? { kind: 'mask', id: selectedMaskId }
        : selectedStickerId
          ? { kind: 'sticker', id: selectedStickerId }
          : selectedAudioId
            ? { kind: 'audio', id: selectedAudioId }
            : null;
  if (!target) return null;
  const range = blockRange(project, target.kind, target.id);
  if (!range) return null;

  const nudge = (edge: TrimEdge, delta: number) => {
    const next = trimBlock(project, target.kind, target.id, edge, delta);
    if (next === project) {
      showToast('더는 조절할 수 없어요', 'error');
      return;
    }
    setProject(() => next);
    if (target.kind === 'clip' || target.kind === 'text' || target.kind === 'mask') {
      markLocked(target.kind, target.id);
    }
  };

  const btn =
    'grid h-6 w-7 shrink-0 place-items-center rounded-md border border-studio-600 bg-studio-800/70 text-[11px] font-bold leading-none text-studio-200';

  return (
    <div
      data-testid="trim-bar"
      className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-studio-700/80 bg-studio-900/95 px-2 py-1 scroll-thin"
    >
      <span className="shrink-0 rounded bg-neon-amber/15 px-1 py-0.5 text-[9px] font-bold text-neon-amber">
        {KIND_LABEL[target.kind]}
      </span>
      <span data-testid="trim-range" className="shrink-0 font-mono text-[10px] tabular-nums text-studio-300">
        {formatTime(range.start)} – {formatTime(range.end)}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-0.5">
        <span className="text-[9px] font-semibold text-studio-400">시작</span>
        <button type="button" aria-label="시작 0.2초 앞으로" data-testid="trim-start-minus" onClick={() => nudge('start', -0.2)} className={btn}>
          −
        </button>
        <button type="button" aria-label="시작 0.2초 뒤로" data-testid="trim-start-plus" onClick={() => nudge('start', 0.2)} className={btn}>
          +
        </button>
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        <span className="text-[9px] font-semibold text-studio-400">끝</span>
        <button type="button" aria-label="끝 0.2초 앞으로" data-testid="trim-end-minus" onClick={() => nudge('end', -0.2)} className={btn}>
          −
        </button>
        <button type="button" aria-label="끝 0.2초 뒤로" data-testid="trim-end-plus" onClick={() => nudge('end', 0.2)} className={btn}>
          +
        </button>
      </span>
    </div>
  );
}

/**
 * 하단 컨텍스트 툴바 + 컴팩트 편집 시트.
 *
 * 시트가 열려 있으면 이 덕 전체가 남은 높이를 채우고(`flex-1 min-h-0`),
 * 시트 본문만 안에서 스크롤된다 — 그래서 위쪽 프리뷰는 절대 밀리지 않는다.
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
    markLocked,
  } = useEditor();

  const editor = new TimelineEditor(project.fps);
  const slot = layoutSlots(project.clips).find((s) => s.clip.id === selectedClipId) ?? null;
  const clip = slot?.clip ?? null;

  const close = () => setSheet(null);
  const toggle = (id: SheetId) => setSheet(sheet === id ? null : id);
  const open = sheet !== null;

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

  const anySelection = Boolean(selectedClipId || selectedTextId || selectedMaskId || selectedAudioId || selectedStickerId);
  const selectedHookText = project.texts.find((item) => item.id === selectedTextId && item.hook) ?? null;

  return (
    <div className={open ? 'flex min-h-0 flex-1 flex-col bg-studio-900' : 'shrink-0 bg-studio-900'}>
      {open ? (
        <div data-testid="sheet-area" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {sheet === 'media' ? <MediaSheet onClose={close} /> : null}
          {sheet === 'text' ? <TextSheet onClose={close} /> : null}
          {sheet === 'hook' ? <TextSheet onClose={close} hookMode /> : null}
          {sheet === 'mask' ? <MaskSheet onClose={close} /> : null}
          {sheet === 'look' ? <LookSheet onClose={close} /> : null}
          {sheet === 'bg' ? <BgSheet onClose={close} /> : null}
          {sheet === 'transition' ? <TransitionSheet onClose={close} /> : null}
          {sheet === 'sticker' ? <StickerSheet onClose={close} /> : null}
          {sheet === 'audio' ? <AudioSheet onClose={close} /> : null}
          {sheet === 'clip' ? <ClipSheet onClose={close} onOpenTransition={() => setSheet('transition')} /> : null}
          {sheet === 'anim' && clip ? (
            <div className="min-h-0 flex-1 overflow-y-auto border-t border-studio-700/80 bg-studio-850/95 px-3 py-2 scroll-thin">
              <div className="mx-auto flex w-full max-w-[640px] items-center">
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
              <div className="mx-auto mt-1.5 grid w-full max-w-[640px] grid-cols-4 gap-1">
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
          {sheet === 'ai' ? <ModooviSheet onClose={close} /> : null}
        </div>
      ) : null}

      {clip && !open ? (
        <div className="flex w-full shrink-0 items-center gap-1 overflow-x-auto border-t border-studio-700/80 bg-studio-900/95 px-2 py-1.5 scroll-thin">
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

      {/* 제목 블록을 고른 채로는 스타일만 바로 바꿀 수 있게 — 문구는 그대로 둔다 */}
      {!open && selectedHookText ? (
        <div
          data-testid="quick-hook-presets"
          className="flex shrink-0 items-center gap-1 overflow-x-auto border-t border-studio-700/80 bg-studio-900/95 px-2 py-1 scroll-thin"
        >
          <span className="shrink-0 rounded bg-neon/20 px-1.5 py-0.5 text-[9px] font-bold text-neon-soft">
            캡컷 레시피
          </span>
          {CUT_HOOK_CHIPS.map((def) => (
            <button
              key={def.id}
              type="button"
              data-testid={`quick-hook-${def.id}`}
              title={def.tagline}
              onClick={() => {
                preloadPresetFonts(def);
                setProject((prev) => ({
                  ...prev,
                  texts: prev.texts.map((item) =>
                    item.id === selectedHookText.id ? { ...item, ...hookTextPatch(def, item, { keepText: true }) } : item,
                  ),
                }));
                markLocked('text', selectedHookText.id);
                showToast(`${def.name} 스타일로 바꿨어요`);
              }}
              className={`shrink-0 whitespace-nowrap rounded-lg border px-1.5 py-1 text-[9px] font-semibold ${
                selectedHookText.hookPreset === def.id
                  ? 'border-neon bg-neon/20 text-white'
                  : 'border-studio-600 text-studio-200'
              }`}
            >
              {def.emoji} {def.name.replace('캡컷 ', '')}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSheet('hook')}
            className="ml-auto shrink-0 rounded-lg px-1 py-1 text-[9px] text-studio-400 underline decoration-dotted"
          >
            전체 {HOOK_PRESETS.length}종
          </button>
        </div>
      ) : null}

      {/* 시트가 닫혀 있을 때만: 선택 블록의 구간 + 0.2초 미세 조절 */}
      {!open && anySelection ? <TrimBar /> : null}

      <nav
        className="mx-auto grid w-full max-w-[600px] shrink-0 grid-cols-9 gap-0.5 border-t border-studio-700/80 bg-studio-950/95 px-1 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5"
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
    </div>
  );
}
