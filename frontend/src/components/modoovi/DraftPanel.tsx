import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { probeVideoFile } from '../../engine/media';
import { IDENTITY_TRANSFORM, DEFAULT_ANIM } from '../../engine/ease';
import { layoutSlots, type ClipDoc, type SourceDoc } from '../../engine/timeline';
import { uid } from '../../lib/format';
import { ensureAnalysis } from '../../lib/analysis-cache';
import { applyDraftToProject, buildDraftPlan, type DraftPlan } from '../../lib/draft';
import { BUILTIN_PRESETS, findPreset } from '../../lib/style-presets';
import { FrameThumb } from './FrameThumb';

const VIDEO_RE = /\.(mp4|m4v|mov|webm|ogv|ogg|mkv)$/i;
const isVideo = (file: File) => file.type.startsWith('video/') || VIDEO_RE.test(file.name);

export function folderNameOf(sources: SourceDoc[]): string {
  const withPath = sources.find((source) => source.path && source.path.includes('/'));
  if (!withPath?.path) return '';
  return withPath.path.split('/')[0] ?? '';
}

/** 여러 파일을 원본 라이브러리에 등록한다(같은 이름·크기는 건너뛴다). */
export function useAddSources() {
  const { project, setProject, showToast } = useEditor();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);

  const addFiles = useCallback(
    async (files: FileList | File[] | null) => {
      const list = Array.from(files ?? []).filter(isVideo);
      if (!list.length) {
        showToast('영상 파일이 없어요 — MP4 · MOV · WebM 을 골라 주세요', 'error');
        return 0;
      }
      setBusy(true);
      const existing = project.sources ?? [];
      const known = new Set(existing.map((source) => `${source.name}|${source.sizeBytes ?? 0}`));
      const added: SourceDoc[] = [];
      const failed: string[] = [];
      setFailures([]);
      for (let i = 0; i < list.length; i += 1) {
        const file = list[i];
        setStatus(`영상 확인 ${i + 1}/${list.length} — ${file.name}`);
        if (known.has(`${file.name}|${file.size}`)) continue;
        try {
          const meta = await probeVideoFile(file);
          if (!meta.width || !meta.height) throw new Error('해상도를 읽지 못했어요');
          added.push({
            id: uid('src'),
            name: file.name,
            path: file.webkitRelativePath || undefined,
            url: meta.url,
            duration: meta.duration,
            width: meta.width,
            height: meta.height,
            hasAudio: meta.hasAudio,
            sizeBytes: file.size,
            lastModified: file.lastModified,
            addedAt: Date.now(),
          });
        } catch (err) {
          failed.push(`${file.name}${err instanceof Error ? ` (${err.message})` : ''}`);
        }
      }
      if (added.length) {
        setProject(
          (prev) => ({
            ...prev,
            sources: [...(prev.sources ?? []), ...added],
            sourceWidth: prev.clips.length ? prev.sourceWidth : added[0].width,
            sourceHeight: prev.clips.length ? prev.sourceHeight : added[0].height,
            aspect: prev.clips.length ? prev.aspect : '9:16',
          }),
          { history: true },
        );
        showToast(`원본 ${added.length}개를 불러왔어요${failed.length ? ` (${failed.length}개 실패)` : ''}`);
      } else if (failed.length) {
        showToast(failed[0], 'error');
      } else {
        showToast('이미 불러온 영상이에요');
      }
      setBusy(false);
      setStatus(null);
      setFailures(failed);
      return added.length;
    },
    [project.sources, setProject, showToast],
  );

  return { addFiles, busy, status, failures };
}

function SourceRow({ source, index }: { source: SourceDoc; index: number }) {
  const { project, setProject, showToast, seek } = useEditor();
  const used = project.clips.some((clip) => clip.sourceId === source.id);
  const thumbTime = Math.min(Math.max(0.2, source.duration / 2), source.duration - 0.2);

  const addToTimeline = () => {
    const slot: ClipDoc = {
      id: uid('clip'),
      srcUrl: source.url,
      name: source.name,
      sourceId: source.id,
      locked: false,
      mediaDuration: source.duration,
      mediaWidth: source.width,
      mediaHeight: source.height,
      hasAudio: source.hasAudio,
      trimStart: 0,
      trimEnd: source.duration,
      speed: 1,
      volume: 1,
      muted: false,
      transition: { type: 'cut', duration: 0.3 },
      transform: { ...IDENTITY_TRANSFORM },
      animation: null,
      look: null,
      anim: { ...DEFAULT_ANIM },
    };
    setProject((prev) => ({
      ...prev,
      clips: [...prev.clips, slot],
      sourceWidth: prev.clips.length ? prev.sourceWidth : source.width,
      sourceHeight: prev.clips.length ? prev.sourceHeight : source.height,
      aspect: prev.clips.length ? prev.aspect : '9:16',
    }));
    showToast(`${source.name} 을 타임라인에 붙였어요`);
    seek(Math.max(0, layoutSlots([...project.clips, slot])[project.clips.length]?.start ?? 0));
  };

  const remove = () => {
    if (used) {
      showToast('이 원본을 쓰는 컷이 있어요 — 컷을 지운 뒤 빼 주세요', 'error');
      return;
    }
    setProject((prev) => ({ ...prev, sources: (prev.sources ?? []).filter((s) => s.id !== source.id) }));
  };

  return (
    <div
      data-testid={`source-${index}`}
      className="flex items-center gap-1.5 rounded-lg border border-studio-700/80 bg-studio-800/50 p-1"
    >
      <FrameThumbLazy src={source.url} time={thumbTime} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10px] font-semibold text-studio-100">{source.name}</span>
        <span className="block text-[9px] tabular-nums text-studio-400">
          {source.duration.toFixed(1)}초 · {source.width}×{source.height}
        </span>
      </span>
      <button
        type="button"
        onClick={addToTimeline}
        data-testid={`source-add-${index}`}
        aria-label={`${source.name} 타임라인에 추가`}
        className="grid h-6 w-6 shrink-0 place-items-center rounded border border-studio-600 text-[11px] text-studio-200"
      >
        ＋
      </button>
      <button
        type="button"
        onClick={remove}
        aria-label={`${source.name} 목록에서 빼기`}
        className="grid h-6 w-6 shrink-0 place-items-center rounded border border-studio-600 text-[9px] text-studio-400"
      >
        ✕
      </button>
    </div>
  );
}

function FrameThumbLazy({ src, time }: { src: string; time: number }) {
  return <FrameThumb src={src} time={time} className="h-9 w-9 shrink-0 rounded border border-studio-700" />;
}

export function DraftPanel() {
  const { project, setProject, showToast, seek } = useEditor();
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const { addFiles, busy: loading, status: loadStatus, failures } = useAddSources();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [plan, setPlan] = useState<DraftPlan | null>(null);
  const [runCount, setRunCount] = useState(0);

  // Safari/Chrome 에서 폴더 선택 input 으로 만들기
  useEffect(() => {
    const el = folderRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
    el.setAttribute('mozdirectory', '');
  }, []);

  const sources = project.sources ?? [];
  const folder = useMemo(() => folderNameOf(sources), [sources]);

  const generate = useCallback(async () => {
    if (!sources.length) {
      showToast('먼저 촬영 폴더나 영상 파일을 불러와 주세요', 'error');
      return;
    }
    setBusy(true);
    setPlan(null);
    try {
      const analyses = new Map();
      for (let i = 0; i < sources.length; i += 1) {
        setStatus(`원본 분석 ${i + 1}/${sources.length} — ${sources[i].name}`);
        analyses.set(sources[i].id, await ensureAnalysis(sources[i]));
      }
      const preset = findPreset(project.presetId) ?? BUILTIN_PRESETS[0];
      setStatus('장면 배치 중…');
      const next = buildDraftPlan({
        sources,
        analyses,
        preset,
        memo: project.memo,
        titleName: folder || undefined,
        projectName: project.name,
      });
      setProject((prev) => {
        const autoName = prev.name === '새 영상' && folder ? `${folder} 클립` : prev.name;
        const applied = applyDraftToProject(prev, next, { presetId: preset.id, memo: prev.memo, name: autoName });
        const first = next.clips[0];
        return {
          ...applied,
          sourceWidth: prev.clips.length ? prev.sourceWidth : first?.mediaWidth ?? prev.sourceWidth,
          sourceHeight: prev.clips.length ? prev.sourceHeight : first?.mediaHeight ?? prev.sourceHeight,
          aspect: prev.clips.length ? prev.aspect : '9:16',
        };
      });
      setPlan(next);
      setRunCount((count) => count + 1);
      setStatus(null);
      seek(0);
      showToast(`초안 완성 — 컷 ${next.clips.length}개 · 자막 ${next.summary.subtitleCount}개`);
    } catch (err) {
      setStatus(null);
      showToast(err instanceof Error ? err.message : '초안을 만들지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  }, [folder, project.memo, project.name, project.presetId, seek, setProject, showToast, sources]);

  const presetName = (findPreset(project.presetId) ?? BUILTIN_PRESETS[0]).name;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-studio-400">1 · 촬영 폴더</span>
        <span className="ml-auto text-[9px] text-studio-500">{sources.length}개 원본</span>
      </div>

      <input
        ref={folderRef}
        type="file"
        multiple
        data-testid="source-folder-input"
        className="hidden"
        onChange={(event) => {
          void addFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={filesRef}
        type="file"
        multiple
        accept="video/*,.mp4,.mov,.m4v,.webm"
        data-testid="source-files-input"
        className="hidden"
        onChange={(event) => {
          void addFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="source-folder"
          onClick={() => folderRef.current?.click()}
          disabled={loading}
          className="rounded-lg bg-neon px-2 py-2 text-[11px] font-bold text-white shadow-glow disabled:opacity-50"
        >
          📁 촬영 폴더 열기
        </button>
        <button
          type="button"
          data-testid="source-files"
          onClick={() => filesRef.current?.click()}
          disabled={loading}
          className="rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-2 text-[11px] font-bold text-studio-200 disabled:opacity-50"
        >
          ＋ 영상 파일
        </button>
      </div>
      {loadStatus ? <p className="text-[10px] text-neon-amber">{loadStatus}</p> : null}
      {failures.length ? (
        <ul data-testid="source-failures" className="space-y-0.5 rounded border border-red-500/40 bg-red-500/10 px-1.5 py-1 text-[9px] text-red-300">
          {failures.slice(0, 4).map((name) => (
            <li key={name}>· {name}</li>
          ))}
        </ul>
      ) : null}

      <label className="block">
        <span className="text-[10px] font-semibold text-studio-300">한 줄 메모</span>
        <textarea
          data-testid="memo-input"
          value={project.memo ?? ''}
          onChange={(event) => setProject((prev) => ({ ...prev, memo: event.target.value }), { history: false })}
          rows={2}
          placeholder="우니크림파스타는 그릇을 긁어 먹었어요"
          className="field mt-0.5 max-h-[64px] w-full resize-none py-1.5 text-[11px] leading-snug"
        />
      </label>

      <div className="flex items-center gap-1.5">
        <span className="shrink-0 rounded bg-neon/15 px-1.5 py-1 text-[10px] font-bold text-neon-soft">
          {presetName}
        </span>
        <button
          type="button"
          data-testid="draft-generate"
          onClick={() => void generate()}
          disabled={busy || loading || !sources.length}
          className="ml-auto rounded-lg bg-gradient-to-r from-neon to-neon-cyan px-2.5 py-1.5 text-[11px] font-bold text-white shadow-glow disabled:opacity-40"
        >
          {busy ? '만드는 중…' : '✨ 1차 초안 만들기'}
        </button>
      </div>
      <span data-testid="draft-run" data-run={runCount} className="hidden" aria-hidden />
      {status ? (
        <p data-testid="draft-status" className="text-[10px] text-neon-amber">
          {status}
        </p>
      ) : null}

      {plan ? (
        <div data-testid="draft-summary" className="rounded-lg border border-neon/30 bg-neon/5 p-1.5 text-[10px] leading-relaxed text-studio-200">
          <b className="text-white">초안 · 컷 {plan.summary.clipCount}개 · {plan.summary.totalLength.toFixed(1)}초</b>
          <br />
          역할 {plan.summary.roleCount}장면 · 자막 {plan.summary.subtitleCount}개 · 제목 “{plan.summary.title}”
          {plan.warnings.map((warning) => (
            <span key={warning} className="mt-0.5 block text-neon-amber">
              · {warning}
            </span>
          ))}
        </div>
      ) : null}

      {sources.length ? (
        <div className="space-y-1" data-testid="source-list">
          <span className="text-[10px] font-semibold text-studio-400">원본 {sources.length}개</span>
          {sources.map((source, index) => (
            <SourceRow key={source.id} source={source} index={index} />
          ))}
        </div>
      ) : (
        <p className="text-[10px] leading-relaxed text-studio-500">
          촬영 폴더를 통째로 열면 영상이 많은 날도 한 번에 불러옵니다. 파일은 기기 밖으로 나가지 않아요.
        </p>
      )}
    </div>
  );
}
