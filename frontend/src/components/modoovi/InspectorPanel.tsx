import { useCallback, useMemo, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { layoutSlots, type ClipDoc, type ProjectDoc } from '../../engine/timeline';
import { trimBlock } from '../../engine/trim';
import { cachedAnalysis, ensureAnalysis } from '../../lib/analysis-cache';
import { rankCandidates, replaceClip } from '../../lib/candidates';
import { findPreset } from '../../lib/style-presets';
import { formatTime } from '../../lib/format';

function LockButton({ kind, id }: { kind: 'clip' | 'text' | 'mask'; id: string }) {
  const { project, toggleLock } = useEditor();
  const item =
    kind === 'clip'
      ? project.clips.find((clip) => clip.id === id)
      : kind === 'text'
        ? project.texts.find((text) => text.id === id)
        : project.masks.find((mask) => mask.id === id);
  const locked = Boolean(item?.locked);
  return (
    <button
      type="button"
      data-testid="lock-toggle"
      data-locked={locked ? 'true' : 'false'}
      onClick={() => toggleLock(kind, id)}
      title={locked ? '잠금을 풀면 AI 재적용에서 바뀔 수 있어요' : '직접 고친 부분을 AI 재적용에서 지킵니다'}
      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
        locked ? 'border-neon-amber/60 bg-neon-amber/15 text-neon-amber' : 'border-studio-600 bg-studio-800/60 text-studio-300'
      }`}
    >
      {locked ? '🔒 잠김' : '🔓 잠금'}
    </button>
  );
}

function Summary({ project }: { project: ProjectDoc }) {
  const preset = findPreset(project.presetId);
  const total = project.clips.reduce(
    (sum, clip) => sum + Math.max(0.1, (clip.trimEnd - clip.trimStart) / Math.max(0.1, clip.speed)),
    0,
  );
  const lockedCount = project.clips.filter((clip) => clip.locked).length + project.texts.filter((text) => text.locked).length;
  return (
    <div className="space-y-1 text-[10px] leading-relaxed text-studio-300" data-testid="project-summary">
      <p>
        <b className="text-studio-100">{project.name || '이름 없는 프로젝트'}</b>
        <br />
        {project.aspect} · {formatTime(total, false)} · 컷 {project.clips.length}개 · 자막 {project.texts.length}개
      </p>
      <p className="text-studio-400">프리셋 · {preset?.name ?? '없음'}</p>
      <p className="text-studio-400">
        원본 {project.sources?.length ?? 0}개 · 잠금 {lockedCount}개
      </p>
      {project.memo ? <p className="rounded bg-studio-800/60 px-1.5 py-1 text-[10px] text-studio-200">“{project.memo}”</p> : null}
    </div>
  );
}

function ChangeLog({ project }: { project: ProjectDoc }) {
  const log = [...(project.log ?? [])].reverse().slice(0, 6);
  if (!log.length) return null;
  return (
    <div className="space-y-0.5" data-testid="change-log">
      <span className="text-[9px] font-semibold text-studio-500">최근 이력</span>
      {log.map((entry) => (
        <p key={`${entry.at}-${entry.detail}`} className="truncate text-[9px] text-studio-400" title={entry.detail}>
          · {entry.detail}
        </p>
      ))}
    </div>
  );
}

/** 오른쪽 패널 — 선택한 요소의 속성과 잠금 상태. */
export function InspectorPanel() {
  const {
    project,
    setProject,
    selectedClipId,
    selectedTextId,
    selectedMaskId,
    selectedStickerId,
    selectedBubbleId,
    selectedAudioId,
    setSelectedClipId,
    setSelectedTextId,
    setSelectedMaskId,
    setSelectedBubbleId,
    markLocked,
    showToast,
    seek,
  } = useEditor();

  const clip = project.clips.find((item) => item.id === selectedClipId) ?? null;
  const text = project.texts.find((item) => item.id === selectedTextId) ?? null;
  const mask = project.masks.find((item) => item.id === selectedMaskId) ?? null;
  const sticker = project.stickers.find((item) => item.id === selectedStickerId) ?? null;
  const bubble = (project.bubbles ?? []).find((item) => item.id === selectedBubbleId) ?? null;
  const audio = project.audio.find((item) => item.id === selectedAudioId) ?? null;
  const [busy, setBusy] = useState(false);

  const slot = useMemo(
    () => (clip ? layoutSlots(project.clips).find((item) => item.clip.id === clip.id) ?? null : null),
    [clip, project.clips],
  );

  const patchClip = useCallback(
    (patch: Partial<ClipDoc>) => {
      if (!clip) return;
      setProject((prev) => ({
        ...prev,
        clips: prev.clips.map((item) => (item.id === clip.id ? { ...item, ...patch } : item)),
      }));
      markLocked('clip', clip.id);
    },
    [clip, markLocked, setProject],
  );

  const regenerate = async () => {
    if (!clip) return;
    if (clip.locked) {
      showToast('잠긴 컷이에요 — 먼저 잠금을 풀어 주세요', 'error');
      return;
    }
    setBusy(true);
    try {
      const sources = project.sources ?? [];
      const analyses = new Map();
      for (const source of sources) {
        analyses.set(source.id, cachedAnalysis(source) ?? (await ensureAnalysis(source)));
      }
      const candidates = rankCandidates(clip, sources, analyses, 3);
      if (!candidates.length) {
        showToast('이 컷을 대신할 장면을 찾지 못했어요', 'error');
        return;
      }
      const outcome = replaceClip(project, clip.id, candidates[0], { keepSubtitles: true, memo: project.memo });
      if (outcome.error) {
        showToast(outcome.error, 'error');
        return;
      }
      setProject(() => outcome.project);
      if (slot) seek(slot.start + 0.05);
      showToast('이 컷만 다른 장면으로 바꿨어요');
    } catch {
      showToast('다시 고르지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 p-2.5" data-testid="inspector">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-studio-400">속성 · 잠금</span>
        <span className="ml-auto text-[9px] text-studio-500">
          {clip ? '컷' : text ? (text.hook ? '제목' : '자막') : mask ? '모자이크' : sticker ? '스티커' : bubble ? '말풍선' : audio ? '오디오' : '프로젝트'}
        </span>
      </div>

      {clip ? (
        <div className="space-y-1.5" data-testid="inspector-clip">
          <p className="truncate text-[11px] font-bold text-studio-100">{clip.name}</p>
          <p className="text-[10px] leading-tight text-studio-400">
            {clip.role ?? '장면'} · {slot ? `${formatTime(slot.start)}–${formatTime(slot.end)}` : ''} ·{' '}
            {(clip.trimEnd - clip.trimStart).toFixed(1)}초
          </p>
          <div className="grid grid-cols-2 gap-1">
            <label className="block">
              <span className="text-[9px] text-studio-400">속도</span>
              <input
                type="number"
                data-testid="clip-speed"
                min={0.5}
                max={2}
                step={0.05}
                value={clip.speed}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  patchClip({ speed: Math.min(2, Math.max(0.5, value)) });
                }}
                className="field w-full py-0.5 text-[10px]"
              />
            </label>
            <label className="block">
              <span className="text-[9px] text-studio-400">볼륨</span>
              <input
                type="number"
                data-testid="clip-volume"
                min={0}
                max={1}
                step={0.05}
                value={clip.volume}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  patchClip({ volume: Math.min(1, Math.max(0, value)) });
                }}
                className="field w-full py-0.5 text-[10px]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <LockButton kind="clip" id={clip.id} />
            <button
              type="button"
              data-testid="regenerate-clip"
              onClick={() => void regenerate()}
              disabled={busy || Boolean(clip.locked)}
              className="rounded-lg border border-neon/50 bg-neon/10 px-2 py-1 text-[10px] font-bold text-neon-soft disabled:opacity-40"
            >
              {busy ? '찾는 중…' : '↻ 이 컷만 다시 고르기'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => {
                const start = trimBlock(project, 'clip', clip.id, 'start', 0.2);
                setProject(() => start);
                markLocked('clip', clip.id);
              }}
              className="rounded border border-studio-600 py-1 text-[9px] text-studio-300"
            >
              시작 +0.2초
            </button>
            <button
              type="button"
              onClick={() => {
                const end = trimBlock(project, 'clip', clip.id, 'end', -0.2);
                setProject(() => end);
                markLocked('clip', clip.id);
              }}
              className="rounded border border-studio-600 py-1 text-[9px] text-studio-300"
            >
              끝 −0.2초
            </button>
          </div>
          <button
            type="button"
            data-testid="inspector-delete"
            onClick={() => {
              setProject((prev) => ({ ...prev, clips: prev.clips.filter((item) => item.id !== clip.id) }));
              setSelectedClipId(null);
              showToast('컷을 지웠어요');
            }}
            className="w-full rounded border border-red-500/40 py-1 text-[9px] font-semibold text-red-300"
          >
            이 컷 삭제
          </button>
        </div>
      ) : null}

      {text ? (
        <div className="space-y-1.5" data-testid="inspector-text">
          <textarea
            data-testid="inspector-text-input"
            value={text.text}
            rows={2}
            onChange={(event) => {
              setProject(
                (prev) => ({
                  ...prev,
                  texts: prev.texts.map((item) => (item.id === text.id ? { ...item, text: event.target.value } : item)),
                }),
                { history: false },
              );
              markLocked('text', text.id);
            }}
            className="field w-full resize-none py-1 text-[11px]"
          />
          <p className="text-[10px] text-studio-400">
            {formatTime(text.start)}–{formatTime(text.end)} · {text.hook ? '제목' : '자막'}
          </p>
          <div className="grid grid-cols-2 gap-1">
            <label className="block">
              <span className="text-[9px] text-studio-400">세로 %</span>
              <input
                type="number"
                data-testid="text-y"
                min={6}
                max={94}
                value={Math.round(text.y * 100)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  setProject((prev) => ({
                    ...prev,
                    texts: prev.texts.map((item) =>
                      item.id === text.id ? { ...item, y: Math.min(0.94, Math.max(0.06, value / 100)) } : item,
                    ),
                  }));
                  markLocked('text', text.id);
                }}
                className="field w-full py-0.5 text-[10px]"
              />
            </label>
            <label className="block">
              <span className="text-[9px] text-studio-400">크기</span>
              <input
                type="number"
                data-testid="text-size"
                min={3}
                max={16}
                step={0.2}
                value={text.fontSize}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  setProject((prev) => ({
                    ...prev,
                    texts: prev.texts.map((item) => (item.id === text.id ? { ...item, fontSize: Math.min(16, Math.max(3, value)) } : item)),
                  }));
                  markLocked('text', text.id);
                }}
                className="field w-full py-0.5 text-[10px]"
              />
            </label>
          </div>
          <div className="flex items-center gap-1">
            <LockButton kind="text" id={text.id} />
            <button
              type="button"
              onClick={() => {
                setProject((prev) => ({ ...prev, texts: prev.texts.filter((item) => item.id !== text.id) }));
                setSelectedTextId(null);
              }}
              className="ml-auto rounded border border-red-500/40 px-2 py-1 text-[9px] font-semibold text-red-300"
            >
              삭제
            </button>
          </div>
        </div>
      ) : null}

      {mask ? (
        <div className="space-y-1.5" data-testid="inspector-mask">
          <p className="text-[11px] font-bold text-studio-100">{mask.mode === 'blur' ? '블러 모자이크' : '픽셀 모자이크'}</p>
          <p className="text-[10px] text-studio-400">
            {formatTime(mask.start)}–{formatTime(mask.end)} · 키 {mask.keys.length}개
          </p>
          <label className="block">
            <span className="text-[9px] text-studio-400">강도</span>
            <input
              type="number"
              data-testid="mask-strength-number"
              min={1}
              max={100}
              value={mask.strength}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (!Number.isFinite(value)) return;
                setProject((prev) => ({
                  ...prev,
                  masks: prev.masks.map((item) =>
                    item.id === mask.id ? { ...item, strength: Math.min(100, Math.max(1, value)) } : item,
                  ),
                }));
                markLocked('mask', mask.id);
              }}
              className="field w-full py-0.5 text-[10px]"
            />
          </label>
          <div className="flex items-center gap-1">
            <LockButton kind="mask" id={mask.id} />
            <button
              type="button"
              onClick={() => {
                setProject((prev) => ({ ...prev, masks: prev.masks.filter((item) => item.id !== mask.id) }));
                setSelectedMaskId(null);
              }}
              className="ml-auto rounded border border-red-500/40 px-2 py-1 text-[9px] font-semibold text-red-300"
            >
              삭제
            </button>
          </div>
        </div>
      ) : null}

      {sticker ? (
        <p className="text-[10px] text-studio-400">
          스티커 · {sticker.name}
          <br />
          미리보기에서 끌어 옮기고, 아래 “스티커” 패널에서 크기를 바꿔요.
        </p>
      ) : null}

      {bubble ? (
        <div className="space-y-1.5" data-testid="inspector-bubble">
          <textarea
            data-testid="inspector-bubble-text"
            value={bubble.text}
            rows={2}
            onChange={(event) => {
              const value = event.target.value;
              setProject(
                (prev) => ({
                  ...prev,
                  bubbles: (prev.bubbles ?? []).map((item) =>
                    item.id === bubble.id ? { ...item, text: value } : item,
                  ),
                }),
                { history: false },
              );
            }}
            className="field w-full resize-none py-1 text-[11px]"
          />
          <p className="text-[10px] text-studio-400">
            {bubble.shape ?? 'imessage'} · {bubble.tail} · {bubble.size}%
            <br />
            미리보기에서 끌어 옮기고, 아래 “스티커” 패널에서 모양·색·꼬리를 고쳐요.
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedBubbleId(null)}
              className="rounded border border-studio-600 px-2 py-1 text-[9px] text-studio-300"
            >
              선택 해제
            </button>
            <button
              type="button"
              onClick={() => {
                setProject((prev) => ({ ...prev, bubbles: (prev.bubbles ?? []).filter((item) => item.id !== bubble.id) }));
                setSelectedBubbleId(null);
                showToast('말풍선을 지웠어요');
              }}
              className="ml-auto rounded border border-red-500/40 px-2 py-1 text-[9px] font-semibold text-red-300"
            >
              삭제
            </button>
          </div>
        </div>
      ) : null}

      {audio ? (
        <p className="text-[10px] text-studio-400">
          오디오 · {audio.name}
          <br />
          {formatTime(audio.start)}부터 {audio.length.toFixed(1)}초 · 볼륨 {Math.round(audio.volume * 100)}%
        </p>
      ) : null}

      {!clip && !text && !mask && !sticker && !bubble && !audio ? (
        <div className="space-y-2">
          <Summary project={project} />
          {project.clips.length ? <p className="text-[10px] leading-relaxed text-studio-500">타임라인에서 컷·자막·모자이크를 누르면 여기에서 바로 고치고 잠글 수 있어요.</p> : null}
          <ChangeLog project={project} />
        </div>
      ) : null}

      {clip || text || mask || bubble ? <ChangeLog project={project} /> : null}

      {!project.sources?.length ? (
        <p className="mt-auto rounded-lg border border-dashed border-studio-700 p-2 text-[10px] leading-relaxed text-studio-500">
          왼쪽 <b className="text-studio-300">촬영 폴더 열기</b>로 원본을 불러오면 AI 초안을 만들 수 있어요.
        </p>
      ) : null}
    </div>
  );
}
