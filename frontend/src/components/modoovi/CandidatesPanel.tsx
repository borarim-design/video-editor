import { useEffect, useMemo, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { layoutSlots } from '../../engine/timeline';
import { cachedAnalysis, ensureAnalysis } from '../../lib/analysis-cache';
import { rankCandidates, replaceClip, type ClipCandidate } from '../../lib/candidates';
import type { SourceAnalysis } from '../../engine/source-analysis';
import { FrameThumb } from './FrameThumb';

/**
 * 선택한 컷의 **대체 장면 후보 최대 3개**.
 * 원본마다 같은 길이의 다른 구간을 골라 보여 주고, 한 번 눌러 갈아 끼운다.
 */
export function CandidatesPanel() {
  const { project, selectedClipId, setProject, showToast, seek, toggleLock } = useEditor();
  const [candidates, setCandidates] = useState<ClipCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [keepSubtitles, setKeepSubtitles] = useState(true);

  const clip = project.clips.find((item) => item.id === selectedClipId) ?? null;
  const slots = useMemo(() => layoutSlots(project.clips), [project.clips]);
  const slot = slots.find((item) => item.clip.id === selectedClipId) ?? null;
  const sourcesKey = (project.sources ?? []).map((source) => source.id).join(',');

  useEffect(() => {
    let alive = true;
    if (!clip) {
      setCandidates([]);
      return;
    }
    const sources = project.sources ?? [];
    setLoading(true);
    void (async () => {
      const analyses = new Map<string, SourceAnalysis>();
      const ready = sources.filter((source) => cachedAnalysis(source));
      const targets = ready.length >= 2 ? ready : sources.slice(0, 6);
      for (const source of targets) {
        const analysis = cachedAnalysis(source) ?? (await ensureAnalysis(source));
        analyses.set(source.id, analysis);
        if (!alive) return;
      }
      if (!alive) return;
      setCandidates(rankCandidates(clip, sources, analyses, 3));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [clip, project.sources, sourcesKey]);

  if (!clip || !slot) {
    return (
      <div className="rounded-lg border border-dashed border-studio-700 p-2 text-[10px] leading-relaxed text-studio-500">
        왼쪽 원본에서 컷을 추가하고, 타임라인에서 컷을 누르면 <b className="text-studio-300">대체 장면 후보 3개</b>가
        여기에 나옵니다.
      </div>
    );
  }

  const apply = (candidate: ClipCandidate) => {
    const outcome = replaceClip(project, clip.id, candidate, { keepSubtitles, memo: project.memo });
    if (outcome.error) {
      showToast(outcome.error, 'error');
      return;
    }
    setProject(() => outcome.project);
    seek(slot.start + 0.05);
    showToast(
      `컷을 바꿨어요${outcome.replacedTexts ? ` · 자막 ${outcome.replacedTexts}개 다시 씀` : keepSubtitles ? ' · 자막 유지' : ''}`,
    );
    setCandidates((list) => list.filter((item) => item.key !== candidate.key));
  };

  return (
    <div className="space-y-1.5" data-testid="candidates">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-studio-400">대체 장면 후보</span>
        <button
          type="button"
          data-testid="lock-toggle-clip"
          data-locked={clip.locked ? 'true' : 'false'}
          onClick={() => toggleLock('clip', clip.id)}
          className={`ml-auto rounded border px-1.5 py-0.5 text-[9px] font-bold ${
            clip.locked
              ? 'border-neon-amber/60 bg-neon-amber/15 text-neon-amber'
              : 'border-studio-600 bg-studio-800/60 text-studio-300'
          }`}
        >
          {clip.locked ? '🔒 잠김' : '🔓 잠금'}
        </button>
        <span className="text-[9px] text-studio-500">{clip.role ?? '장면'} · {(clip.trimEnd - clip.trimStart).toFixed(1)}초</span>
      </div>
      {clip.locked ? (
        <p data-testid="candidates-locked" className="rounded border border-neon-amber/40 bg-neon-amber/10 px-1.5 py-1 text-[10px] text-neon-amber">
          🔒 잠긴 컷이라 교체할 수 없어요. 잠금을 풀고 다시 시도해 주세요.
        </p>
      ) : null}
      <label className="flex items-center gap-1.5 text-[10px] text-studio-300">
        <input
          type="checkbox"
          data-testid="replace-keep-subtitles"
          checked={keepSubtitles}
          onChange={(event) => setKeepSubtitles(event.target.checked)}
          className="h-3 w-3 accent-[#7c5cff]"
        />
        교체할 때 기존 자막 유지 <span className="text-studio-500">(끄면 새 장면에 맞게 다시 씀)</span>
      </label>

      {loading && !candidates.length ? (
        <p data-testid="candidates-loading" className="text-[10px] text-neon-amber">
          원본에서 비슷한 길이의 장면을 찾는 중…
        </p>
      ) : null}

      {candidates.map((candidate, index) => (
        <button
          key={candidate.key}
          type="button"
          disabled={clip.locked}
          data-testid={`candidate-${index}`}
          onClick={() => apply(candidate)}
          className="flex w-full items-center gap-2 rounded-lg border border-studio-600 bg-studio-800/60 p-1 text-left transition hover:border-neon/60 disabled:opacity-40"
        >
          <FrameThumb
            src={candidate.srcUrl}
            time={(candidate.start + candidate.end) / 2}
            className="h-10 w-10 shrink-0 rounded border border-studio-700"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[10px] font-semibold text-studio-100">
              {index + 1}. {candidate.name}
            </span>
            <span className="block text-[9px] tabular-nums text-studio-400">
              {candidate.start.toFixed(1)}–{candidate.end.toFixed(1)}초 · 점수 {Math.round(candidate.score * 100)}
            </span>
          </span>
          <span className="shrink-0 rounded bg-neon/20 px-1.5 py-1 text-[9px] font-bold text-neon-soft">교체</span>
        </button>
      ))}

      {!loading && !candidates.length ? (
        <p className="text-[10px] text-studio-500">쓸 만한 다른 구간을 찾지 못했어요. 원본을 더 불러와 보세요.</p>
      ) : null}
    </div>
  );
}
