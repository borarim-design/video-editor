import { useEditor } from '../../editor/EditorContext';
import { DEFAULT_ADJUST, LOOKS, adjustIsDefault } from '../../engine/looks';
import { DEFAULT_OVERLAYS } from '../../design-kit/presets';
import type { BrowserFrameOverlay, PixelFrameOverlay, ProgressBarOverlay } from '../../types';
import { Label, RangeRow, SheetShell } from './common';

/**
 * 프레임 장식 — 브라우저 창 · 레트로 픽셀 테두리.
 * 둘 다 출력 캔버스 크기 기준으로 그려져 9:16 · 4:5 · 1:1 · 16:9 어디서든 같은 비율로 보인다.
 */
function FrameDecor() {
  const { project, setProject } = useEditor();
  const overlays = project.overlays ?? DEFAULT_OVERLAYS;
  const browser = overlays.browserFrame ?? DEFAULT_OVERLAYS.browserFrame!;
  const pixel = overlays.pixelFrame ?? DEFAULT_OVERLAYS.pixelFrame!;
  const progress = overlays.progressBar ?? DEFAULT_OVERLAYS.progressBar!;

  const setBrowser = (patch: Partial<BrowserFrameOverlay>) =>
    setProject((prev) => {
      const base = prev.overlays ?? DEFAULT_OVERLAYS;
      return {
        ...prev,
        overlays: {
          ...DEFAULT_OVERLAYS,
          ...base,
          browserFrame: { ...(base.browserFrame ?? DEFAULT_OVERLAYS.browserFrame!), ...patch },
        },
      };
    });

  const setPixel = (patch: Partial<PixelFrameOverlay>) =>
    setProject((prev) => {
      const base = prev.overlays ?? DEFAULT_OVERLAYS;
      return {
        ...prev,
        overlays: {
          ...DEFAULT_OVERLAYS,
          ...base,
          pixelFrame: { ...(base.pixelFrame ?? DEFAULT_OVERLAYS.pixelFrame!), ...patch },
        },
      };
    });

  const setProgress = (patch: Partial<ProgressBarOverlay>) =>
    setProject((prev) => {
      const base = prev.overlays ?? DEFAULT_OVERLAYS;
      return {
        ...prev,
        overlays: {
          ...DEFAULT_OVERLAYS,
          ...base,
          progressBar: { ...(base.progressBar ?? DEFAULT_OVERLAYS.progressBar!), ...patch },
        },
      };
    });

  return (
    <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2" data-testid="frame-decor">
      <div className="flex items-center justify-between">
        <Label>프레임 장식</Label>
        <span className="text-[9px] text-studio-500">화면 비율에 맞춰 자동 크기</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="frame-browser-toggle"
          aria-pressed={browser.enabled}
          onClick={() => setBrowser({ enabled: !browser.enabled })}
          className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
            browser.enabled ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 bg-studio-800/60 text-studio-300'
          }`}
        >
          🖥 브라우저 창
        </button>
        <button
          type="button"
          data-testid="frame-pixel-toggle"
          aria-pressed={pixel.enabled}
          onClick={() => setPixel({ enabled: !pixel.enabled })}
          className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
            pixel.enabled ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 bg-studio-800/60 text-studio-300'
          }`}
        >
          👾 픽셀 테두리
        </button>
        <button
          type="button"
          data-testid="frame-progress-toggle"
          aria-pressed={progress.enabled}
          onClick={() => setProgress({ enabled: !progress.enabled })}
          className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
            progress.enabled ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 bg-studio-800/60 text-studio-300'
          }`}
        >
          🟩 민트 진행 바
        </button>
      </div>

      {browser.enabled ? (
        <div className="mt-2 space-y-1.5" data-testid="frame-browser-controls">
          <label className="block">
            <span className="text-[9px] text-studio-400">주소창 문구</span>
            <input
              data-testid="frame-browser-url"
              value={browser.url}
              onChange={(event) => setBrowser({ url: event.target.value })}
              placeholder="modoovi.cut"
              className="field w-full py-0.5 text-[10px]"
            />
          </label>
          <div className="flex gap-1">
            {(['light', 'dark'] as const).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => setBrowser({ tone })}
                className={`flex-1 rounded border px-1 py-1 text-[9px] font-semibold ${
                  browser.tone === tone
                    ? 'border-neon bg-neon/20 text-white'
                    : 'border-studio-600 bg-studio-800/60 text-studio-300'
                }`}
              >
                {tone === 'light' ? '밝은 창' : '어두운 창'}
              </button>
            ))}
          </div>
          <RangeRow
            label="모서리 둥글기"
            value={Math.round(browser.radius * 1000) / 10}
            min={1}
            max={12}
            step={0.5}
            suffix="%"
            onChange={(v) => setBrowser({ radius: v / 100 })}
          />
          <RangeRow
            label="불투명도"
            value={Math.round(browser.opacity * 100)}
            min={20}
            max={100}
            suffix="%"
            onChange={(v) => setBrowser({ opacity: v / 100 })}
          />
        </div>
      ) : null}

      {pixel.enabled ? (
        <div className="mt-2 space-y-1.5" data-testid="frame-pixel-controls">
          <label className="flex items-center justify-between gap-2 rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1">
            <span className="text-[10px] font-semibold text-studio-300">테두리 색</span>
            <input
              type="color"
              value={pixel.color}
              onChange={(event) => setPixel({ color: event.target.value })}
              className="h-6 w-10"
            />
          </label>
          <RangeRow
            label="두께"
            value={Math.round(pixel.thickness * 1000) / 10}
            min={0.4}
            max={10}
            step={0.2}
            suffix="%"
            onChange={(v) => setPixel({ thickness: v / 100 })}
          />
          <label className="flex items-center gap-1 text-[10px] text-studio-300">
            <input
              type="checkbox"
              data-testid="frame-pixel-dots"
              checked={pixel.dots}
              onChange={(event) => setPixel({ dots: event.target.checked })}
            />
            네 모서리 도트
          </label>
        </div>
      ) : null}

      {progress.enabled ? (
        <div className="mt-2 space-y-1.5" data-testid="frame-progress-controls">
          <label className="flex items-center justify-between gap-2 rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1">
            <span className="text-[10px] font-semibold text-studio-300">바 색</span>
            <input
              type="color"
              data-testid="frame-progress-color"
              value={progress.color}
              onChange={(event) => setProgress({ color: event.target.value })}
              className="h-6 w-10"
            />
          </label>
          <RangeRow
            label="두께"
            value={Math.round(progress.thickness * 1000) / 10}
            min={0.4}
            max={6}
            step={0.2}
            suffix="%"
            onChange={(v) => setProgress({ thickness: v / 100 })}
          />
          <div className="flex gap-1">
            {(['none', 'percent'] as const).map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setProgress({ label })}
                className={`flex-1 rounded border px-1 py-1 text-[9px] font-semibold ${
                  progress.label === label
                    ? 'border-neon bg-neon/20 text-white'
                    : 'border-studio-600 bg-studio-800/60 text-studio-300'
                }`}
              >
                {label === 'none' ? '숫자 없음' : '퍼센트 표시'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1 text-[10px] text-studio-300">
            <input
              type="checkbox"
              data-testid="frame-progress-border"
              checked={progress.border}
              onChange={(event) => setProgress({ border: event.target.checked })}
            />
            검정 테두리
          </label>
        </div>
      ) : null}
    </div>
  );
}

/** 필터 · 컬러 룩 — Concat 의 룩들을 브라우저 필터로 옮긴 것. */
export function LookSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject } = useEditor();
  const grade = project.grade;

  const setGrade = (next: Partial<typeof grade>, history = true) =>
    setProject((prev) => ({ ...prev, grade: { ...prev.grade, ...next } }), { history });

  const setAdjust = (key: keyof typeof DEFAULT_ADJUST, value: number, history = false) =>
    setProject(
      (prev) => ({ ...prev, grade: { ...prev.grade, adjust: { ...prev.grade.adjust, [key]: value } } }),
      { history },
    );

  return (
    <SheetShell title="필터 · 컬러 룩" onClose={onClose}>
      <div className="grid grid-cols-4 gap-1.5">
        {LOOKS.map((look) => (
          <button
            key={look.id}
            type="button"
            onClick={() => setGrade({ look: look.id })}
            data-testid={`look-${look.id}`}
            className={`overflow-hidden rounded-lg border text-left ${
              grade.look === look.id ? 'border-neon ring-1 ring-neon' : 'border-studio-600'
            }`}
          >
            <span
              className="block h-9 w-full"
              style={{
                background:
                  look.id === 'none'
                    ? 'linear-gradient(135deg,#2a3244,#0f141d)'
                    : `linear-gradient(135deg, ${look.layers[0]?.color ?? '#ffffff'}, ${look.layers[1]?.color ?? look.layers[0]?.color ?? '#888'})`,
                filter: `saturate(${look.filter.saturate}) brightness(${look.filter.brightness}) contrast(${look.filter.contrast})`,
              }}
            />
            <span className="block truncate px-1 py-0.5 text-[9px] font-semibold text-studio-200">{look.label}</span>
          </button>
        ))}
      </div>

      <RangeRow
        label="룩 세기"
        value={grade.lookAmount}
        min={0}
        max={100}
        suffix="%"
        onChange={(v) => setGrade({ lookAmount: v }, false)}
        testId="look-amount"
      />

      <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2">
        <div className="flex items-center justify-between">
          <Label>세부 보정</Label>
          <button
            type="button"
            onClick={() =>
              setProject((prev) => ({ ...prev, grade: { ...prev.grade, adjust: { ...DEFAULT_ADJUST } } }))
            }
            className={`text-[10px] font-semibold ${
              adjustIsDefault(grade.adjust) ? 'text-studio-500' : 'text-neon-soft'
            }`}
          >
            초기화
          </button>
        </div>
        <div className="mt-1 space-y-1.5">
          <RangeRow label="노출(스톱)" value={grade.adjust.exposure} min={-2} max={2} step={0.1} onChange={(v) => setAdjust('exposure', v)} format={(v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))} />
          <div className="grid grid-cols-2 gap-2">
            <RangeRow label="밝기" value={grade.adjust.brightness} min={-50} max={50} onChange={(v) => setAdjust('brightness', v)} />
            <RangeRow label="대비" value={grade.adjust.contrast} min={-50} max={50} onChange={(v) => setAdjust('contrast', v)} />
            <RangeRow label="채도" value={grade.adjust.saturation} min={-100} max={100} onChange={(v) => setAdjust('saturation', v)} />
            <RangeRow label="색온도" value={grade.adjust.temperature} min={-100} max={100} onChange={(v) => setAdjust('temperature', v)} />
            <RangeRow label="틴트" value={grade.adjust.tint} min={-100} max={100} onChange={(v) => setAdjust('tint', v)} />
            <RangeRow label="비네팅" value={grade.adjust.vignette} min={0} max={100} onChange={(v) => setAdjust('vignette', v)} />
            <RangeRow label="그레인" value={grade.adjust.grain} min={0} max={100} onChange={(v) => setAdjust('grain', v)} />
          </div>
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-studio-400">
        필터는 미리보기와 내보내기에 똑같이 적용돼요. 클립을 고르면 그 클립에만 다른 룩을 줄 수도 있습니다.
      </p>
      <FrameDecor />
    </SheetShell>
  );
}

export function TransitionSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, selectedClipId } = useEditor();
  const clip = project.clips.find((c) => c.id === selectedClipId) ?? null;
  const index = project.clips.findIndex((c) => c.id === selectedClipId);

  const options = [
    { id: 'cut', label: '컷' },
    { id: 'crossfade', label: '크로스디졸브' },
    { id: 'slide', label: '슬라이드' },
    { id: 'zoom', label: '줌' },
    { id: 'flash', label: '화이트 플래시' },
  ] as const;

  return (
    <SheetShell title="트랜지션" onClose={onClose}>
      {!clip || index <= 0 ? (
        <p className="text-[11px] leading-relaxed text-studio-400">
          두 번째 클립부터 트랜지션을 줄 수 있어요. 타임라인에서 앞 클립 뒤에 붙은 클립을 골라 주세요.
        </p>
      ) : (
        <>
          <p className="text-[11px] text-studio-300">
            {index}번 → {index + 1}번 클립 사이 · {clip.name}
          </p>
          <div className="grid grid-cols-2 gap-1">
            {options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setProject((prev) => ({
                    ...prev,
                    clips: prev.clips.map((c) =>
                      c.id === clip.id ? { ...c, transition: { ...c.transition, type: opt.id } } : c,
                    ),
                  }))
                }
                className={`rounded-lg border px-2 py-2 text-[11px] font-semibold ${
                  clip.transition.type === opt.id
                    ? 'border-neon bg-neon/20 text-white'
                    : 'border-studio-600 text-studio-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {clip.transition.type !== 'cut' ? (
            <RangeRow
              label="겹치는 길이"
              value={clip.transition.duration}
              min={0.1}
              max={2}
              step={0.1}
              suffix="초"
              onChange={(v) =>
                setProject((prev) => ({
                  ...prev,
                  clips: prev.clips.map((c) =>
                    c.id === clip.id ? { ...c, transition: { ...c.transition, duration: v } } : c,
                  ),
                }), { history: false })
              }
            />
          ) : null}
        </>
      )}
      <p className="text-[10px] leading-relaxed text-studio-400">
        트랜지션은 들어오는 클립이 앞 클립과 겹치며 올라옵니다(크로스디졸브 방식). 겹친 만큼 전체 길이가 짧아져요.
      </p>
    </SheetShell>
  );
}
