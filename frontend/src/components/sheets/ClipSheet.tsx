import { useEditor } from '../../editor/EditorContext';
import { ANIM_PRESETS, DEFAULT_ANIM } from '../../engine/ease';
import { TimelineEditor, layoutSlots } from '../../engine/timeline';
import { ActionButton, Chips, Label, RangeRow, SheetShell } from './common';

/** 선택한 클립의 컨텍스트 메뉴 — 분할 · 속도 · 애니메이션 · 트랜지션 · 복제 · 삭제. */
export function ClipSheet({
  onClose,
  onOpenTransition,
}: {
  onClose: () => void;
  onOpenTransition: () => void;
}) {
  const { project, setProject, selectedClipId, setSelectedClipId, getTime, showToast, seek, markLocked } = useEditor();
  const clip = project.clips.find((c) => c.id === selectedClipId) ?? null;
  const slots = layoutSlots(project.clips);
  const slot = slots.find((s) => s.clip.id === selectedClipId) ?? null;
  const index = slot?.index ?? -1;
  const editor = new TimelineEditor(project.fps);

  if (!clip || !slot) {
    return (
      <SheetShell title="클립 편집" onClose={onClose}>
        <p className="text-[11px] text-studio-400">타임라인에서 영상 클립을 먼저 골라 주세요.</p>
      </SheetShell>
    );
  }

  const split = () => {
    const t = getTime();
    if (t <= slot.start + 0.05 || t >= slot.end - 0.05) {
      showToast('재생 위치를 클립 안쪽으로 옮긴 뒤 눌러 주세요', 'error');
      return;
    }
    setProject((prev) => ({ ...prev, clips: editor.split(prev.clips, t) }));
    showToast('그 자리에서 둘로 나눴어요');
  };

  const move = (dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.clips.length) return;
    setProject((prev) => ({ ...prev, clips: editor.move(prev.clips, index, target) }));
  };

  return (
    <SheetShell
      title={`클립 ${index + 1} · ${clip.name}`}
      onClose={onClose}
      right={<span className="text-[10px] text-studio-400">{slot.duration.toFixed(2)}초</span>}
    >
      <div className="grid grid-cols-3 gap-1">
        <ActionButton onClick={split} testId="clip-split">
          ✂️ 분할
        </ActionButton>
        <ActionButton
          onClick={() => {
            setProject((prev) => ({ ...prev, clips: editor.duplicate(prev.clips, clip.id) }));
            showToast('클립을 복제했어요');
          }}
          testId="clip-duplicate"
        >
          ⧉ 복제
        </ActionButton>
        <ActionButton
          tone="danger"
          onClick={() => {
            setProject((prev) => ({ ...prev, clips: editor.rippleDelete(prev.clips, clip.id) }));
            setSelectedClipId(null);
            showToast('클립을 지우고 뒤를 당겼어요');
          }}
          testId="clip-delete"
        >
          🗑 삭제
        </ActionButton>
        <ActionButton onClick={() => move(-1)} disabled={index <= 0}>
          ← 앞으로
        </ActionButton>
        <ActionButton onClick={() => move(1)} disabled={index >= project.clips.length - 1}>
          뒤로 →
        </ActionButton>
        <ActionButton onClick={onOpenTransition}>🔀 트랜지션</ActionButton>
      </div>

      <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2">
        <div className="flex items-center justify-between">
          <Label>속도</Label>
          <span className="text-[10px] font-bold tabular-nums text-studio-100">{clip.speed.toFixed(2)}×</span>
        </div>
        <RangeRow
          label="느리게 ← → 빠르게"
          value={clip.speed}
          min={0.5}
          max={2}
          step={0.05}
          onChange={(v) => {
            setProject((prev) => ({ ...prev, clips: editor.setSpeed(prev.clips, clip.id, v) }), { history: false });
            markLocked('clip', clip.id);
          }}
          testId="clip-speed"
        />
        <div className="mt-1 flex gap-1">
          {[0.5, 0.75, 1, 1.5, 2].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setProject((prev) => ({ ...prev, clips: editor.setSpeed(prev.clips, clip.id, value) }));
                markLocked('clip', clip.id);
              }}
              className={`flex-1 rounded border px-1 py-1 text-[10px] font-semibold ${
                Math.abs(clip.speed - value) < 0.01
                  ? 'border-neon bg-neon/20 text-white'
                  : 'border-studio-600 text-studio-300'
              }`}
            >
              {value}×
            </button>
          ))}
        </div>
      </div>

      <RangeRow
        label="이 클립 소리"
        value={clip.muted ? 0 : clip.volume}
        min={0}
        max={1}
        step={0.05}
        suffix="%"
        format={(v) => `${Math.round(v * 100)}`}
        onChange={(v) => {
          setProject(
            (prev) => ({
              ...prev,
              clips: prev.clips.map((c) => (c.id === clip.id ? { ...c, volume: v, muted: v <= 0.01 } : c)),
            }),
            { history: false },
          );
          markLocked('clip', clip.id);
        }}
      />

      <div>
        <Label>클립 등장 애니메이션</Label>
        <div className="mt-1">
          <Chips
            value={clip.anim.preset}
            options={ANIM_PRESETS}
            onChange={(preset) => {
              setProject((prev) => ({
                ...prev,
                clips: prev.clips.map((c) =>
                  c.id === clip.id
                    ? { ...c, anim: { ...(c.anim ?? DEFAULT_ANIM), preset, loopAmount: c.anim.loopAmount || 0.05 } }
                    : c,
                ),
              }));
              markLocked('clip', clip.id);
            }}
            cols={4}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <RangeRow
          label="원본 시작"
          value={clip.trimStart}
          min={0}
          max={Math.max(0.1, clip.trimEnd - 0.2)}
          step={0.05}
          suffix="초"
          onChange={(v) => {
            setProject(
              (prev) => ({ ...prev, clips: prev.clips.map((c) => (c.id === clip.id ? { ...c, trimStart: v } : c)) }),
              { history: false },
            );
            markLocked('clip', clip.id);
          }}
        />
        <RangeRow
          label="원본 끝"
          value={clip.trimEnd}
          min={clip.trimStart + 0.2}
          max={clip.mediaDuration}
          step={0.05}
          suffix="초"
          onChange={(v) => {
            setProject(
              (prev) => ({ ...prev, clips: prev.clips.map((c) => (c.id === clip.id ? { ...c, trimEnd: v } : c)) }),
              { history: false },
            );
            markLocked('clip', clip.id);
          }}
        />
      </div>

      <div className="flex gap-1">
        <ActionButton onClick={() => seek(slot.start)}>이 클립 시작으로</ActionButton>
        <ActionButton onClick={() => seek(Math.max(slot.start, slot.end - 0.1))}>끝으로</ActionButton>
      </div>
    </SheetShell>
  );
}
