import { useCallback } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { ANIM_PRESETS, DEFAULT_ANIM, type AnimSpec } from '../../engine/ease';
import type { TextDoc } from '../../engine/timeline';
import { FONT_CATALOG } from '../../lib/font-catalog';
import { ensureFont, fontFamilyName } from '../../lib/fonts';
import { DEFAULT_HOOK, DEFAULT_STYLE, PRESETS } from '../../lib/presets';
import { uid } from '../../lib/format';
import { ActionButton, Chips, ColorRow, Label, RangeRow, SheetShell } from './common';

const STYLE_PRESETS = PRESETS.map((preset) => ({ id: preset.id, label: preset.name }));

function newText(options: { hook: boolean; start: number; text: string }): TextDoc {
  const base = options.hook ? DEFAULT_HOOK : DEFAULT_STYLE;
  return {
    id: uid(options.hook ? 'hook' : 'text'),
    text: options.text,
    start: Math.max(0, options.start),
    end: Math.max(0, options.start) + (options.hook ? 3 : 2.6),
    x: 0.5,
    y: options.hook ? 0.24 : (DEFAULT_STYLE.yPercent as number) / 100,
    fontSize: options.hook ? 9 : DEFAULT_STYLE.fontSize,
    font: options.hook ? DEFAULT_HOOK.font : DEFAULT_STYLE.font,
    weight: DEFAULT_STYLE.weight,
    color: '#FFFFFF',
    accent: options.hook ? DEFAULT_HOOK.accent : DEFAULT_STYLE.accent,
    strokeColor: '#000000',
    strokeWidth: options.hook ? 0.14 : 0.1,
    boxOpacity: 0,
    boxColor: '#000000',
    preset: options.hook ? 'plain' : 'highlight',
    anim: options.hook ? { ...DEFAULT_ANIM, preset: 'pop', inDur: 0.2, outDur: 0.12 } : { ...DEFAULT_ANIM, preset: 'fade' },
    hook: options.hook,
  };
  void base;
}

/**
 * 자막 · 후킹 타이틀.
 * 캡컷처럼 "현재 재생 위치"에 바로 얹고, 폰트·색·애니메이션을 그 자리에서 바꾼다.
 */
export function TextSheet({ onClose, hookMode = false }: { onClose: () => void; hookMode?: boolean }) {
  const { project, setProject, getTime, selectedTextId, setSelectedTextId, duration, showToast, seek, markLocked } = useEditor();
  const selected = project.texts.find((t) => t.id === selectedTextId) ?? null;

  const patch = useCallback(
    (id: string, next: Partial<TextDoc>, history = true) => {
      setProject(
        (prev) => ({ ...prev, texts: prev.texts.map((t) => (t.id === id ? { ...t, ...next } : t)) }),
        { history },
      );
      markLocked('text', id);
    },
    [markLocked, setProject],
  );

  const add = useCallback(() => {
    const start = Math.min(getTime(), Math.max(0, duration - 0.3));
    const created = newText({ hook: hookMode, start, text: hookMode ? '여기서부터 달라집니다' : '자막을 입력하세요' });
    if (created.end > duration && duration > 0.5) created.end = Math.max(created.start + 0.6, duration);
    setProject((prev) => ({ ...prev, texts: [...prev.texts, created] }));
    setSelectedTextId(created.id);
    markLocked('text', created.id);
    showToast(hookMode ? '후킹 타이틀을 얹었어요 — 글자를 고쳐 보세요' : '자막을 얹었어요');
  }, [duration, getTime, hookMode, markLocked, setProject, setSelectedTextId, showToast]);

  const list = project.texts.filter((t) => t.hook === hookMode);

  return (
    <SheetShell
      title={hookMode ? '후킹 타이틀' : '자막'}
      onClose={onClose}
      right={
        <span className="text-[10px] text-studio-400">
          {getTime().toFixed(1)}초 위치
        </span>
      }
    >
      {/* 얹기 + 이 트랙의 자막 목록을 한 줄로 — 입력창이 최대한 위에 오게 */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scroll-thin">
        <span className="shrink-0">
          <ActionButton tone="primary" onClick={add} testId={hookMode ? 'hook-add' : 'text-add'}>
            {hookMode ? '🔥 후킹 얹기' : '＋ 자막 얹기'}
          </ActionButton>
        </span>
        {list.map((text) => (
          <button
            key={text.id}
            type="button"
            onClick={() => {
              setSelectedTextId(text.id);
              seek(text.start + 0.05);
            }}
            className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] ${
              selected?.id === text.id ? 'border-neon bg-neon/15 text-white' : 'border-studio-600 text-studio-300'
            }`}
          >
            {text.text.slice(0, 12) || '(빈 자막)'}
          </button>
        ))}
      </div>

      {selected ? (
        <div className="space-y-2">
          <textarea
            value={selected.text}
            data-testid="text-input"
            onChange={(event) => patch(selected.id, { text: event.target.value }, false)}
            rows={2}
            placeholder={hookMode ? '첫 3초를 잡는 한 줄' : '자막 내용'}
            className="field max-h-[64px] resize-none py-1.5 text-sm leading-snug"
          />

          <div>
            <Label>스타일</Label>
            <div className="mt-1">
              <Chips value={selected.preset} options={STYLE_PRESETS} onChange={(v) => patch(selected.id, { preset: v })} scroll />
            </div>
          </div>

          {/* 폰트는 그 폰트의 글씨로 보이는 가로 스크롤 칩 — 키보드가 올라와도 한 줄 */}
          <div>
            <Label>폰트</Label>
            <div className="mt-1 flex gap-1 overflow-x-auto pb-0.5 scroll-thin">
              {FONT_CATALOG.map((family) => (
                <button
                  key={family.id}
                  type="button"
                  onClick={() => {
                    const weight = family.defaultWeight;
                    void ensureFont(family.id, weight).then(() => showToast(`${family.name} 폰트를 불러왔어요`));
                    patch(selected.id, { font: family.id, weight });
                  }}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[13px] ${
                    selected.font === family.id
                      ? 'border-neon bg-neon/20 text-white'
                      : 'border-studio-600 bg-studio-800/60 text-studio-200'
                  }`}
                  style={{ fontFamily: `"${fontFamilyName(family.id, family.defaultWeight)}", sans-serif` }}
                >
                  {family.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Label>색</Label>
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              글자
              <input
                type="color"
                value={selected.color}
                onChange={(event) => patch(selected.id, { color: event.target.value }, false)}
                className="h-7 w-9"
              />
            </label>
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              포인트
              <input
                type="color"
                value={selected.accent}
                onChange={(event) => patch(selected.id, { accent: event.target.value }, false)}
                className="h-7 w-9"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="크기"
              value={selected.fontSize}
              min={3}
              max={20}
              step={0.5}
              suffix="%"
              onChange={(v) => patch(selected.id, { fontSize: v }, false)}
            />
            <RangeRow
              label="세로 위치"
              value={Math.round(selected.y * 100)}
              min={5}
              max={95}
              suffix="%"
              onChange={(v) => patch(selected.id, { y: v / 100 }, false)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="가로 위치"
              value={Math.round(selected.x * 100)}
              min={10}
              max={90}
              suffix="%"
              onChange={(v) => patch(selected.id, { x: v / 100 }, false)}
            />
            <RangeRow
              label="외곽선"
              value={selected.strokeWidth}
              min={0}
              max={0.4}
              step={0.02}
              onChange={(v) => patch(selected.id, { strokeWidth: v }, false)}
            />
          </div>

          <div>
            <Label>애니메이션 (등장·반복)</Label>
            <div className="mt-1">
              <Chips
                value={selected.anim.preset}
                options={ANIM_PRESETS}
                onChange={(v) =>
                  patch(selected.id, {
                    anim: { ...(selected.anim as AnimSpec), preset: v, loopAmount: selected.anim.loopAmount || 0.06 },
                  })
                }
                scroll
              />
            </div>
            {selected.anim.preset !== 'none' ? (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <RangeRow
                  label="등장 길이"
                  value={Math.round(selected.anim.inDur * 100)}
                  min={3}
                  max={45}
                  suffix="%"
                  onChange={(v) => patch(selected.id, { anim: { ...selected.anim, inDur: v / 100 } }, false)}
                />
                <RangeRow
                  label="퇴장 길이"
                  value={Math.round(selected.anim.outDur * 100)}
                  min={3}
                  max={45}
                  suffix="%"
                  onChange={(v) => patch(selected.id, { anim: { ...selected.anim, outDur: v / 100 } }, false)}
                />
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="시작"
              value={selected.start}
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              onChange={(v) => patch(selected.id, { start: v, end: Math.max(v + 0.4, selected.end) })}
            />
            <RangeRow
              label="끝"
              value={selected.end}
              min={selected.start + 0.4}
              max={Math.max(selected.start + 0.5, duration)}
              step={0.1}
              onChange={(v) => patch(selected.id, { end: v })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              <input
                type="checkbox"
                checked={selected.boxOpacity > 0}
                onChange={(event) =>
                  patch(selected.id, {
                    boxOpacity: event.target.checked ? 0.55 : 0,
                    boxColor: selected.boxColor || '#000000',
                  })
                }
              />
              배경 박스
            </label>
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              <input
                type="checkbox"
                checked={selected.hook}
                onChange={(event) => patch(selected.id, { hook: event.target.checked })}
              />
              상단 후킹 타이틀 모드
            </label>
            <div className="ml-auto flex gap-1">
              <ActionButton
                onClick={() => {
                  const copy: TextDoc = { ...selected, id: uid('text'), start: selected.end + 0.05, end: selected.end + 0.05 + (selected.end - selected.start) };
                  setProject((prev) => ({ ...prev, texts: [...prev.texts, copy] }));
                  setSelectedTextId(copy.id);
                }}
              >
                복제
              </ActionButton>
              <ActionButton
                tone="danger"
                onClick={() => {
                  setProject((prev) => ({ ...prev, texts: prev.texts.filter((t) => t.id !== selected.id) }));
                  setSelectedTextId(null);
                }}
              >
                삭제
              </ActionButton>
            </div>
          </div>
          <ColorRow label="외곽선 색" value={selected.strokeColor} onChange={(v) => patch(selected.id, { strokeColor: v }, false)} />
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-studio-400">
          {hookMode
            ? '릴스·쇼츠 첫 3초를 잡는 큰 타이틀. 얹은 뒤 글자·폰트·팝 애니메이션을 고르세요.'
            : '재생 위치에 자막을 얹고, 단어 하이라이트·바운스·타자기 같은 효과를 고를 수 있어요.'}
        </p>
      )}
    </SheetShell>
  );
}
