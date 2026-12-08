import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { findPreset, saveCustomPreset } from '../../lib/style-presets';
import {
  deleteSnapshot,
  downloadJson,
  listSnapshots,
  loadSnapshot,
  makeSnapshot,
  parseSnapshotFile,
  relinkSnapshot,
  saveSnapshot,
  type ProjectSnapshot,
  type SavedProjectMeta,
  type SourceRef,
} from '../../lib/project-store';
import { appendLog } from '../../lib/locks';
import { formatTime } from '../../lib/format';

const CURRENT_KEY = 'modoovi.current';

function savedAtText(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 프로젝트 저장 · 재열기.
 * 브라우저(IndexedDB)에 저장하고, `.modoovi.json` 으로 내보내/가져온다.
 * 원본 파일은 저장하지 않고 이름·길이만 기억하며, 다시 열 때 재연결한다.
 */
export function ProjectPanel() {
  const { project, setProject, replaceProject, showToast, seek, setSelectedClipId, setSelectedTextId, setSelectedMaskId } = useEditor();
  const [saved, setSaved] = useState<SavedProjectMeta[]>([]);
  const [savedId, setSavedId] = useState<string | null>(() => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(CURRENT_KEY) : null;
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<{ snapshot: ProjectSnapshot; missing: SourceRef[] } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const relinkRef = useRef<HTMLInputElement>(null);
  const relinkFolderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = relinkFolderRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  const refresh = useCallback(async () => {
    try {
      setSaved(await listSnapshots());
    } catch {
      setSaved([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const applySnapshot = useCallback(
    (snapshot: ProjectSnapshot, doc: Parameters<typeof replaceProject>[0]) => {
      // 다른 기기/브라우저에서 가져온 프로젝트라면 파일에 담긴 프리셋을 등록해 준다.
      if (snapshot.preset && !findPreset(snapshot.preset.id)) {
        saveCustomPreset({ ...snapshot.preset, kind: 'custom' });
      }
      replaceProject(doc, { history: true });
      setSelectedClipId(null);
      setSelectedTextId(null);
      setSelectedMaskId(null);
      setSavedId(snapshot.id);
      try {
        localStorage.setItem(CURRENT_KEY, snapshot.id);
      } catch {
        /* 저장 공간이 없으면 넘어간다 */
      }
      seek(0);
      showToast(`“${snapshot.name}” 을 열었어요`);
    },
    [replaceProject, seek, setSelectedClipId, setSelectedMaskId, setSelectedTextId, showToast],
  );

  const save = async () => {
    setBusy(true);
    setStatus('저장 중…');
    try {
      const snapshot = makeSnapshot(project, findPreset(project.presetId));
      if (savedId) snapshot.id = savedId;
      await saveSnapshot(snapshot);
      setSavedId(snapshot.id);
      try {
        localStorage.setItem(CURRENT_KEY, snapshot.id);
      } catch {
        /* 무시 */
      }
      await refresh();
      setStatus(`저장 완료 · ${savedAtText(snapshot.savedAt)} · 원본 ${snapshot.sourceRefs.length}개 참조`);
      showToast('프로젝트를 저장했어요 — 브라우저에 남아 있어요');
      setProject((prev) => appendLog(prev, 'save', `프로젝트 저장 — 컷 ${prev.clips.length}개`), { history: false });
    } catch (err) {
      setStatus(null);
      showToast(err instanceof Error ? err.message : '저장하지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  const open = async (id: string) => {
    setBusy(true);
    try {
      const snapshot = await loadSnapshot(id);
      if (!snapshot) {
        showToast('저장된 프로젝트를 찾지 못했어요', 'error');
        return;
      }
      const result = await relinkSnapshot(snapshot, [], project.sources ?? []);
      if (result.missing.length) {
        setPending({ snapshot, missing: result.missing });
        setStatus(`원본 ${result.missing.length}개를 다시 연결해 주세요`);
        showToast(`원본 ${result.missing.length}개가 필요해요 — 아래에서 다시 연결해 주세요`, 'error');
        return;
      }
      applySnapshot(snapshot, result.doc);
      setStatus(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '열지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteSnapshot(id);
      if (savedId === id) setSavedId(null);
      await refresh();
      showToast('저장된 프로젝트를 지웠어요');
    } catch {
      showToast('지우지 못했어요', 'error');
    }
  };

  const relink = async (files: FileList | null) => {
    if (!pending) return;
    const list = Array.from(files ?? []);
    if (!list.length) return;
    setBusy(true);
    setStatus('원본 연결 중…');
    try {
      const result = await relinkSnapshot(pending.snapshot, list, project.sources ?? []);
      if (result.missing.length) {
        setPending({ snapshot: pending.snapshot, missing: result.missing });
        setStatus(`아직 ${result.missing.length}개가 없어요`);
        showToast(`${result.missing.join(', ')} 이(가) 필요해요`, 'error');
        return;
      }
      applySnapshot(pending.snapshot, result.doc);
      setPending(null);
      setStatus(result.notes.length ? result.notes.join(' · ') : null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '연결하지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
    setBusy(true);
    try {
      const snapshot = await parseSnapshotFile(file);
      const result = await relinkSnapshot(snapshot, [], project.sources ?? []);
      if (result.missing.length) {
        setPending({ snapshot, missing: result.missing });
        setStatus(`프로젝트 파일을 읽었어요 — 원본 ${result.missing.length}개를 연결해 주세요`);
        showToast('원본 파일을 다시 골라 주세요', 'error');
        return;
      }
      applySnapshot(snapshot, result.doc);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '가져오지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5" data-testid="project-panel">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-studio-400">프로젝트</span>
        <span className="ml-auto text-[9px] text-studio-500">브라우저 저장</span>
      </div>

      <label className="block">
        <span className="text-[9px] text-studio-400">이름</span>
        <input
          data-testid="project-name"
          value={project.name}
          onChange={(event) => setProject((prev) => ({ ...prev, name: event.target.value }), { history: false })}
          className="field w-full py-0.5 text-[11px]"
        />
      </label>

      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="project-save"
          onClick={() => void save()}
          disabled={busy}
          className="rounded-lg bg-neon px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
        >
          💾 저장
        </button>
        <button
          type="button"
          data-testid="project-export"
          onClick={() => {
            const snapshot = makeSnapshot(project, findPreset(project.presetId));
            const fileName = downloadJson(snapshot);
            showToast(`${fileName} 내려받았어요`);
          }}
          className="rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1.5 text-[10px] font-semibold text-studio-200"
        >
          📤 JSON 내보내기
        </button>
      </div>

      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        data-testid="project-import-input"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFile(file);
        }}
      />
      <button
        type="button"
        data-testid="project-import"
        onClick={() => importRef.current?.click()}
        disabled={busy}
        className="w-full rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1 text-[10px] font-semibold text-studio-200 disabled:opacity-50"
      >
        📥 .modoovi.json 가져오기
      </button>

      {status ? (
        <p data-testid="project-status" className="text-[10px] leading-tight text-neon-amber">
          {status}
        </p>
      ) : null}

      {pending ? (
        <div data-testid="missing-sources" className="space-y-1 rounded-lg border border-neon-amber/40 bg-neon-amber/10 p-1.5">
          <p className="text-[10px] font-bold text-neon-amber">
            원본 {pending.missing.length}개 다시 연결 필요
          </p>
          <p className="text-[9px] leading-tight text-studio-300">
            {pending.missing.map((ref) => ref.name).join(', ')}
          </p>
          <input
            ref={relinkRef}
            type="file"
            multiple
            accept="video/*,image/*,audio/*,.mp4,.mov,.m4v,.webm,.png,.jpg,.jpeg,.mp3,.wav,.m4a"
            data-testid="relink-input"
            className="hidden"
            onChange={(event) => {
              void relink(event.target.files);
              event.target.value = '';
            }}
          />
          <input
            ref={relinkFolderRef}
            type="file"
            multiple
            data-testid="relink-folder-input"
            className="hidden"
            onChange={(event) => {
              void relink(event.target.files);
              event.target.value = '';
            }}
          />
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid="relink-files"
              onClick={() => relinkRef.current?.click()}
              className="rounded border border-neon-amber/50 px-1 py-1 text-[10px] font-semibold text-neon-amber"
            >
              파일 다시 연결
            </button>
            <button
              type="button"
              data-testid="relink-folder"
              onClick={() => relinkFolderRef.current?.click()}
              className="rounded border border-neon-amber/50 px-1 py-1 text-[10px] font-semibold text-neon-amber"
            >
              폴더 다시 연결
            </button>
          </div>
        </div>
      ) : null}

      {saved.length ? (
        <div className="space-y-1" data-testid="project-list">
          <span className="text-[9px] font-semibold text-studio-400">저장된 프로젝트 {saved.length}개</span>
          {saved.map((item, index) => (
            <div key={item.id} className="flex items-center gap-1 rounded border border-studio-700 bg-studio-800/50 px-1 py-1">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold text-studio-100">{item.name}</span>
                <span className="block text-[9px] tabular-nums text-studio-400">
                  {savedAtText(item.savedAt)} · 컷 {item.clipCount} · {formatTime(item.duration, false)}
                </span>
              </span>
              <button
                type="button"
                data-testid={`project-open-${index}`}
                onClick={() => void open(item.id)}
                disabled={busy}
                className="shrink-0 rounded bg-neon/20 px-1.5 py-0.5 text-[9px] font-bold text-neon-soft disabled:opacity-40"
              >
                열기
              </button>
              <button
                type="button"
                data-testid={`project-delete-${index}`}
                onClick={() => void remove(item.id)}
                aria-label={`${item.name} 지우기`}
                className="shrink-0 rounded border border-studio-600 px-1 py-0.5 text-[9px] text-studio-400"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-studio-500">저장한 프로젝트가 아직 없어요.</p>
      )}
    </div>
  );
}
