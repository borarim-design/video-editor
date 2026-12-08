import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { analyzeReferenceFile, type ReferenceReport } from '../../engine/reference';
import {
  BUILTIN_PRESETS,
  DEFAULT_SCOPE,
  allPresets,
  deleteCustomPreset,
  findPreset,
  presetFromReference,
  saveCustomPreset,
  type PresetScope,
  type StylePreset,
} from '../../lib/style-presets';
import { uid } from '../../lib/format';

const SCOPE_LABELS: { id: keyof PresetScope; label: string; hint: string }[] = [
  { id: 'opening', label: '오프닝', hint: '첫 컷 배치와 후킹 타이틀' },
  { id: 'tempo', label: '컷 템포', hint: '컷 길이 리듬' },
  { id: 'subtitle', label: '자막', hint: '자막 위치·크기' },
  { id: 'audio', label: '오디오', hint: '현장음 볼륨' },
];

/**
 * 스타일 프리셋 — 기본 내장 + 레퍼런스 분석 + 적용 범위 토글.
 * 레퍼런스 영상은 브라우저 안에서만 분석되고 서버로 나가지 않는다.
 */
export function PresetPanel() {
  const { project, setProject, showToast } = useEditor();
  const [presets, setPresets] = useState<StylePreset[]>(() => allPresets());
  const selectedId = project.presetId ?? BUILTIN_PRESETS[0].id;
  const base = useMemo(() => findPreset(selectedId) ?? BUILTIN_PRESETS[0], [selectedId, presets]);

  const [scope, setScope] = useState<PresetScope>({ ...DEFAULT_SCOPE, ...base.scope });
  const [targetLength, setTargetLength] = useState(base.targetLength);
  const [tempo, setTempo] = useState(base.cutTempo);
  const [subtitleY, setSubtitleY] = useState(base.subtitle.yPercent);

  useEffect(() => {
    setScope({ ...DEFAULT_SCOPE, ...base.scope });
    setTargetLength(base.targetLength);
    setTempo(base.cutTempo);
    setSubtitleY(base.subtitle.yPercent);
  }, [base]);

  const referenceRef = useRef<HTMLInputElement>(null);
  const [refBusy, setRefBusy] = useState(false);
  const [refStatus, setRefStatus] = useState<string | null>(null);
  const [refReport, setRefReport] = useState<ReferenceReport | null>(null);
  const [refName, setRefName] = useState('');

  /** 수정값을 '수정' 프리셋으로 저장하고 그 프리셋을 쓴다. */
  const tune = useCallback(
    (patch: Partial<StylePreset> & { scope?: PresetScope }) => {
      const source = findPreset(selectedId) ?? BUILTIN_PRESETS[0];
      const id = source.id.startsWith('tuned-') ? source.id : `tuned-${source.id}`;
      const tuned: StylePreset = {
        ...source,
        ...patch,
        id,
        name: source.name.replace(/ \(수정\)$/, '') + ' (수정)',
        kind: 'custom',
        createdAt: Date.now(),
        scope: patch.scope ?? { ...DEFAULT_SCOPE, ...scope },
        subtitle: { ...source.subtitle, yPercent: patch.subtitle?.yPercent ?? subtitleY },
      };
      saveCustomPreset(tuned);
      setPresets(allPresets());
      setProject((prev) => ({ ...prev, presetId: tuned.id }), { history: false });
    },
    [scope, selectedId, setProject, subtitleY],
  );

  const toggleScope = (key: keyof PresetScope) => {
    const next = { ...scope, [key]: !scope[key] };
    setScope(next);
    tune({ scope: next });
  };

  const analyze = async (file: File) => {
    setRefBusy(true);
    setRefReport(null);
    setRefStatus('프레임 읽는 중… 0%');
    try {
      const report = await analyzeReferenceFile(file, (ratio) => {
        setRefStatus(`프레임 읽는 중… ${Math.round(ratio * 100)}%`);
      });
      setRefReport(report);
      setRefName(`${file.name.replace(/\.[^.]+$/, '').slice(0, 18)} 스타일`);
      setRefStatus(
        `샷 ${report.shots.length}개 · 평균 ${report.avgShot.toFixed(2)}초 · 자막 ${report.subtitleY}% · 신뢰도 ${Math.round(
          report.confidence * 100,
        )}%`,
      );
      showToast(`레퍼런스를 분석했어요 — 샷 ${report.shots.length}개`);
    } catch (err) {
      setRefStatus(null);
      showToast(err instanceof Error ? err.message : '레퍼런스를 분석하지 못했어요', 'error');
    } finally {
      setRefBusy(false);
    }
  };

  const saveReference = () => {
    if (!refReport) return;
    const preset = presetFromReference(refReport, refReport.roles, refName || undefined);
    const withScope: StylePreset = {
      ...preset,
      scope: { ...DEFAULT_SCOPE, ...scope },
      subtitle: { ...preset.subtitle, yPercent: subtitleY },
      targetLength: Math.round(targetLength),
      cutTempo: tempo,
      createdAt: Date.now(),
    };
    saveCustomPreset(withScope);
    setPresets(allPresets());
    setProject((prev) => ({ ...prev, presetId: withScope.id }), { history: false });
    showToast(`프리셋 “${withScope.name}” 을 저장했어요`);
  };

  const saveTuned = () => {
    const source = findPreset(selectedId) ?? BUILTIN_PRESETS[0];
    const preset: StylePreset = {
      ...source,
      id: `custom-${uid('p')}`,
      name: `${source.name.replace(/ \(수정\)$/, '')} 복사 ${new Date().getHours()}시`,
      kind: 'custom',
      createdAt: Date.now(),
      targetLength: Math.round(targetLength),
      cutTempo: tempo,
      scope: { ...scope },
      subtitle: { ...source.subtitle, yPercent: subtitleY },
    };
    saveCustomPreset(preset);
    setPresets(allPresets());
    setProject((prev) => ({ ...prev, presetId: preset.id }), { history: false });
    showToast(`프리셋 “${preset.name}” 을 저장했어요`);
  };

  const removePreset = () => {
    const preset = findPreset(selectedId);
    if (!preset || preset.kind === 'builtin') {
      showToast('기본 프리셋은 지울 수 없어요', 'error');
      return;
    }
    setPresets(deleteCustomPreset(preset.id));
    setProject((prev) => ({ ...prev, presetId: BUILTIN_PRESETS[0].id }), { history: false });
    showToast('프리셋을 지웠어요');
  };

  return (
    <div className="space-y-1.5" data-testid="preset-panel">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-studio-400">스타일 프리셋</span>
        <button
          type="button"
          onClick={removePreset}
          className="ml-auto text-[9px] text-studio-500 underline decoration-dotted"
        >
          선택 삭제
        </button>
      </div>

      <select
        data-testid="preset-select"
        value={selectedId}
        onChange={(event) => setProject((prev) => ({ ...prev, presetId: event.target.value }), { history: false })}
        className="field w-full py-1 text-[11px]"
      >
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.kind === 'builtin' ? '기본 · ' : preset.kind === 'reference' ? '레퍼런스 · ' : '내 프리셋 · '}
            {preset.name}
          </option>
        ))}
      </select>

      <div data-testid="preset-scope" className="grid grid-cols-4 gap-1">
        {SCOPE_LABELS.map((item) => (
          <label
            key={item.id}
            title={item.hint}
            className={`flex cursor-pointer flex-col items-center rounded border px-1 py-1 text-[9px] font-semibold ${
              scope[item.id] ? 'border-neon/60 bg-neon/15 text-white' : 'border-studio-600 bg-studio-800/50 text-studio-400'
            }`}
          >
            <input
              type="checkbox"
              data-testid={`scope-${item.id}`}
              checked={scope[item.id]}
              onChange={() => toggleScope(item.id)}
              className="sr-only"
            />
            {item.label}
          </label>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1">
        <label className="block">
          <span className="text-[9px] text-studio-400">목표(초)</span>
          <input
            type="number"
            data-testid="preset-target"
            min={4}
            max={120}
            value={targetLength}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (!Number.isFinite(value)) return;
              setTargetLength(value);
              tune({ targetLength: value });
            }}
            className="field w-full py-0.5 text-[10px]"
          />
        </label>
        <label className="block">
          <span className="text-[9px] text-studio-400">컷(초)</span>
          <input
            type="number"
            data-testid="preset-tempo"
            min={0.5}
            max={8}
            step={0.1}
            value={tempo}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (!Number.isFinite(value)) return;
              setTempo(value);
              tune({ cutTempo: value });
            }}
            className="field w-full py-0.5 text-[10px]"
          />
        </label>
        <label className="block">
          <span className="text-[9px] text-studio-400">자막(%)</span>
          <input
            type="number"
            data-testid="preset-subtitle-y"
            min={40}
            max={96}
            value={subtitleY}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (!Number.isFinite(value)) return;
              setSubtitleY(value);
              tune({ subtitle: { ...base.subtitle, yPercent: value } });
            }}
            className="field w-full py-0.5 text-[10px]"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={saveTuned}
        data-testid="preset-save-tuned"
        className="w-full rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1 text-[10px] font-semibold text-studio-200"
      >
        이 설정을 내 프리셋으로 저장
      </button>

      <div className="mt-1 space-y-1 rounded-lg border border-studio-700/80 bg-studio-900/60 p-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-studio-300">레퍼런스 영상 분석</span>
          <span className="ml-auto text-[9px] text-studio-500">로컬 분석</span>
        </div>
        <input
          ref={referenceRef}
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm"
          data-testid="reference-input"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void analyze(file);
          }}
        />
        <button
          type="button"
          data-testid="reference-analyze"
          onClick={() => referenceRef.current?.click()}
          disabled={refBusy}
          className="w-full rounded-lg border border-neon/40 bg-neon/10 px-2 py-1 text-[10px] font-bold text-neon-soft disabled:opacity-50"
        >
          {refBusy ? '분석 중…' : '🎞 완성 영상 한 편 넣기'}
        </button>
        {refStatus ? (
          <p data-testid="reference-status" className="text-[10px] leading-tight text-neon-amber">
            {refStatus}
          </p>
        ) : null}
        {refReport ? (
          <div data-testid="preset-summary" className="space-y-1">
            <p className="text-[10px] leading-relaxed text-studio-300">
              장면 역할 <b className="text-white">{refReport.roles.map((role) => role.label).join(' → ')}</b>
              <br />
              컷 템포 {refReport.avgShot.toFixed(2)}초 · 목표 {Math.round(Math.min(60, Math.max(8, refReport.duration)))}초 · 자막{' '}
              {refReport.subtitleY}%
            </p>
            <div className="flex gap-1">
              <input
                data-testid="preset-name"
                value={refName}
                onChange={(event) => setRefName(event.target.value)}
                placeholder="프리셋 이름"
                className="field min-w-0 flex-1 py-0.5 text-[10px]"
              />
              <button
                type="button"
                data-testid="preset-save"
                onClick={saveReference}
                className="shrink-0 rounded-lg bg-neon px-2 py-1 text-[10px] font-bold text-white"
              >
                저장
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
