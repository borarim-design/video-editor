import { useCallback } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { MASK_SHAPES } from '../../engine/mask';
import type { MaskDoc } from '../../engine/timeline';
import { maskAt } from '../../engine/renderer';
import { uid } from '../../lib/format';
import { ActionButton, Chips, Label, RangeRow, SheetShell } from './common';

/**
 * 모자이크 · 블러 마스크 — Blur 강도 0~100% 를 픽셀 모자이크까지.
 * 시작·중간·끝에 키를 찍으면 그 사이 위치와 크기가 자동으로 보간된다.
 */
export function MaskSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, getTime, duration, selectedMaskId, setSelectedMaskId, showToast, seek, markLocked } = useEditor();
  const selected = project.masks.find((m) => m.id === selectedMaskId) ?? null;

  const patch = useCallback(
    (id: string, next: Partial<MaskDoc>, history = true) => {
      setProject((prev) => ({ ...prev, masks: prev.masks.map((m) => (m.id === id ? { ...m, ...next } : m)) }), {
        history,
      });
      markLocked('mask', id);
    },
    [markLocked, setProject],
  );

  const add = useCallback(() => {
    const start = Math.min(getTime(), Math.max(0, duration - 0.2));
    const end = Math.max(start + 2, Math.min(duration || start + 3, start + 3));
    const created: MaskDoc = {
      id: uid('mask'),
      shape: 'rectangle',
      mode: 'pixelate',
      strength: 55,
      start,
      end,
      x: 0.28,
      y: 0.22,
      w: 0.44,
      h: 0.22,
      feather: 0.1,
      rotation: 0,
      roundness: 0.18,
      invert: false,
      keys: [],
    };
    setProject((prev) => ({ ...prev, masks: [...prev.masks, created] }));
    setSelectedMaskId(created.id);
    markLocked('mask', created.id);
    showToast('모자이크를 얹었어요 — 미리보기에서 끌어 옮기세요');
  }, [duration, getTime, markLocked, setProject, setSelectedMaskId, showToast]);

  const addKey = useCallback(() => {
    if (!selected) return;
    const t = Math.max(selected.start, Math.min(selected.end, getTime()));
    const span = Math.max(0.001, selected.end - selected.start);
    const at = Math.min(1, Math.max(0, (t - selected.start) / span));
    const rect = maskAt(selected, t);
    const keys = selected.keys.filter((k) => Math.abs(k.t - at) > 0.02);
    keys.push({ t: at, ...rect });
    patch(selected.id, { keys: keys.sort((a, b) => a.t - b.t) });
    showToast(`키프레임 ${keys.length}개 — 사이는 부드럽게 이어져요`);
  }, [getTime, patch, selected, showToast]);

  return (
    <SheetShell
      title="모자이크 · 블러"
      onClose={onClose}
      right={<span className="text-[10px] text-studio-400">{getTime().toFixed(1)}초</span>}
    >
      <div className="flex gap-1">
        <ActionButton tone="primary" onClick={add} testId="mask-add">
          ＋ 모자이크 얹기
        </ActionButton>
        {project.masks.length > 1 ? (
          <span className="self-center text-[10px] text-studio-400">이 영상에 {project.masks.length}개</span>
        ) : null}
      </div>

      {project.masks.length ? (
        <div className="flex gap-1 overflow-x-auto scroll-thin">
          {project.masks.map((mask, index) => (
            <button
              key={mask.id}
              type="button"
              onClick={() => {
                setSelectedMaskId(mask.id);
                seek(mask.start + 0.05);
                setSelectedMaskId(mask.id);
              }}
              className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] ${
                selected?.id === mask.id ? 'border-neon bg-neon/15 text-white' : 'border-studio-600 text-studio-300'
              }`}
            >
              {mask.mode === 'blur' ? '💨' : '▦'} {index + 1}
            </button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <div className="space-y-2">
          <div>
            <Label>도형</Label>
            <div className="mt-1">
              <Chips
                value={selected.shape}
                options={MASK_SHAPES}
                onChange={(v) => patch(selected.id, { shape: v })}
                cols={3}
              />
            </div>
          </div>

          <div>
            <Label>처리 방식</Label>
            <div className="mt-1 flex gap-1">
              <button
                type="button"
                onClick={() => patch(selected.id, { mode: 'blur' })}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  selected.mode === 'blur' ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-300'
                }`}
              >
                💨 블러
              </button>
              <button
                type="button"
                onClick={() => patch(selected.id, { mode: 'pixelate' })}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  selected.mode === 'pixelate' ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-300'
                }`}
              >
                ▦ 픽셀 모자이크
              </button>
            </div>
          </div>

          <RangeRow
            label={selected.mode === 'blur' ? '블러 강도' : '모자이크 강도'}
            value={selected.strength}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => patch(selected.id, { strength: v }, false)}
            testId="mask-strength"
          />
          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="가장자리 부드럽게"
              value={Math.round(selected.feather * 100)}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patch(selected.id, { feather: v / 100 }, false)}
            />
            <RangeRow
              label="모서리 둥글기"
              value={Math.round(selected.roundness * 100)}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patch(selected.id, { roundness: v / 100 }, false)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="가로 크기"
              value={Math.round(selected.w * 100)}
              min={4}
              max={100}
              suffix="%"
              onChange={(v) => patch(selected.id, { w: v / 100 }, false)}
            />
            <RangeRow
              label="세로 크기"
              value={Math.round(selected.h * 100)}
              min={4}
              max={100}
              suffix="%"
              onChange={(v) => patch(selected.id, { h: v / 100 }, false)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="시작"
              value={selected.start}
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              onChange={(v) => patch(selected.id, { start: Math.min(v, selected.end - 0.2) })}
            />
            <RangeRow
              label="끝"
              value={selected.end}
              min={0.2}
              max={Math.max(1, duration)}
              step={0.1}
              onChange={(v) => patch(selected.id, { end: Math.max(v, selected.start + 0.2) })}
            />
          </div>

          <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2">
            <div className="flex items-center justify-between">
              <Label>움직임 추적 키프레임</Label>
              <span className="text-[10px] text-studio-400">{selected.keys.length}개</span>
            </div>
            <p className="mt-0.5 text-[10px] leading-relaxed text-studio-400">
              위치·크기를 맞춘 뒤 아래 버튼을 누르면 그 시점이 키가 됩니다. 시작·중간·끝에 찍으면 그 사이를 부드럽게 따라가요.
            </p>
            <div className="mt-1.5">
              <ActionButton tone="primary" onClick={addKey} testId="mask-keyframe">
                ◆ 이 지점에 키 찍기
              </ActionButton>
            </div>
            {selected.keys.length ? (
              <div className="mt-1.5 space-y-1">
                {selected.keys.map((k, index) => (
                  <div key={`${k.t}-${index}`} className="flex items-center gap-2 text-[10px] text-studio-300">
                    <span className="tabular-nums">
                      +{(k.t * (selected.end - selected.start)).toFixed(1)}s
                    </span>
                    <span className="text-studio-500">
                      x {Math.round(k.x * 100)}% · y {Math.round(k.y * 100)}% · {Math.round(k.w * 100)}×
                      {Math.round(k.h * 100)}
                    </span>
                    <button
                      type="button"
                      aria-label="키 삭제"
                      onClick={() => patch(selected.id, { keys: selected.keys.filter((_, i) => i !== index) })}
                      className="ml-auto grid h-5 w-5 place-items-center rounded border border-studio-600 text-[9px]"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              <input
                type="checkbox"
                checked={selected.invert}
                onChange={(event) => patch(selected.id, { invert: event.target.checked })}
              />
              바깥을 가리기
            </label>
            <ActionButton
              tone="danger"
              onClick={() => {
                setProject((prev) => ({ ...prev, masks: prev.masks.filter((m) => m.id !== selected.id) }));
                setSelectedMaskId(null);
              }}
            >
              모자이크 삭제
            </ActionButton>
          </div>
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-studio-400">
          얼굴·번호판을 가릴 사각형/원을 얹고, 블러부터 픽셀 모자이크까지 세기를 고르세요. 미리보기에서 손가락으로 옮기고
          늘릴 수 있어요.
        </p>
      )}
    </SheetShell>
  );
}
