import { useCallback } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { ANIM_PRESETS, DEFAULT_ANIM, type AnimSpec } from '../../engine/ease';
import type { TextDoc } from '../../engine/timeline';
import { FONT_CATALOG } from '../../design-kit/font-catalog';
import { ensureFont, fontFamilyName } from '../../design-kit/fonts';
import {
  COLOR_CHIPS,
  DEFAULT_DECOR,
  DEFAULT_HOOK,
  DEFAULT_STYLE,
  HOOK_PRESET_ORDER,
  SUBTITLE_PRESET_ORDER,
  type HookPresetDef,
  type PresetDef,
} from '../../design-kit/presets';
import { colorChipPatch, hookTextPatch, preloadPresetFonts, subtitleTextPatch } from '../../lib/hook-presets';
import { uid } from '../../lib/format';
import { ActionButton, Chips, ColorRow, Label, RangeRow, SheetShell } from './common';

/**
 * 자막 스타일 칩 안의 미리보기 — 프리셋이 입히는 색·박스를 두 줄 샘플로 보여 준다.
 * 다크 모드 패널에서도 박스 색이 보이도록 바탕은 중간 회색을 깐다.
 */
function StylePreview({ def }: { def: PresetDef }) {
  const s = def.style;
  const perLine = s.lineBox === 'per-line';
  const lineBoxColors = s.lineBoxColors?.length ? s.lineBoxColors : [s.boxColor ?? '#FFFFFF', s.boxColor ?? '#FFFFFF'];
  const hasBlock = !perLine && (s.boxOpacity ?? 0) > 0.05;
  const shape = s.boxShape ?? 'rect';
  const blockRadius = shape === 'pill' ? 999 : shape === 'burst' ? 7 : Math.round((s.boxRadius ?? 0.35) * 12);
  const lineColor = (i: number) => (s.lineColors?.length ? s.lineColors[i % s.lineColors.length] : s.color ?? '#FFFFFF') ?? '#FFFFFF';
  return (
    <span
      aria-hidden="true"
      className="flex h-[36px] w-full items-center justify-center overflow-hidden rounded bg-[#4A4B51]"
    >
      {s.asterisk ? <span className="mr-0.5 text-[8px]" style={{ color: lineColor(0) }}>✳</span> : null}
      <span
        className="flex flex-col items-center"
        style={{
          background: hasBlock ? (s.boxColor ?? '#FFFFFF') : undefined,
          borderRadius: hasBlock ? blockRadius : undefined,
          padding: hasBlock ? '1px 4px' : undefined,
        }}
      >
        {['안녕하세요', '크로플입니다'].map((sample, i) => (
          <span
            key={sample}
            className="whitespace-nowrap text-[8px] font-extrabold leading-[1.25]"
            style={{
              color: lineColor(i),
              background: perLine ? lineBoxColors[i % lineBoxColors.length] : undefined,
              borderRadius: perLine ? Math.round((s.lineBoxRadius ?? 0) * 8) : undefined,
              padding: perLine ? '0 2px' : undefined,
              WebkitTextStroke: (s.strokeWidth ?? 0) > 0.05 && !(s.boxOpacity ?? 0) ? '0.4px #000' : undefined,
            }}
          >
            {sample}
          </span>
        ))}
      </span>
      {s.asterisk ? <span className="ml-0.5 text-[8px]" style={{ color: lineColor(0) }}>✳</span> : null}
    </span>
  );
}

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

  /** 후킹 프리셋 칩 — 선택된 타이틀에 얹고, 없으면 새로 만든다. */
  const applyHookPresetChip = useCallback(
    (def: HookPresetDef) => {
      preloadPresetFonts(def);
      if (selected) {
        patch(selected.id, hookTextPatch(def, selected));
        seek(selected.start + 0.05);
        showToast(`${def.name} 적용 — 글자를 고쳐 쓰세요`);
        return;
      }
      const start = Math.min(getTime(), Math.max(0, duration - 0.3));
      const seeded = newText({ hook: true, start, text: def.sampleTitle });
      const created: TextDoc = { ...seeded, ...hookTextPatch(def, seeded) } as TextDoc;
      if (created.end > duration && duration > 0.5) created.end = Math.max(created.start + 0.6, duration);
      setProject((prev) => ({ ...prev, texts: [...prev.texts, created] }));
      setSelectedTextId(created.id);
      markLocked('text', created.id);
      seek(created.start + 0.05);
      showToast(`${def.name} 로 타이틀을 얹었어요`);
    },
    [duration, getTime, markLocked, patch, seek, selected, setProject, setSelectedTextId, showToast],
  );

  /** 컬러 조합 칩 — 글자색·배경·폰트를 한 번에 */
  const applyColorChip = useCallback(
    (chipId: string) => {
      if (!selected) return;
      const chip = COLOR_CHIPS.find((c) => c.id === chipId);
      if (!chip) return;
      patch(selected.id, colorChipPatch(chip));
    },
    [patch, selected],
  );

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

      {hookMode ? (
        <div>
          <Label>캡컷 레시피 타이틀</Label>
          <div className="mt-1 flex gap-1 overflow-x-auto pb-0.5 scroll-thin">
            {HOOK_PRESET_ORDER.map((def) => (
              <button
                key={def.id}
                type="button"
                data-testid={`hook-preset-${def.id}`}
                title={def.tagline}
                onClick={() => applyHookPresetChip(def)}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-left text-[10px] font-semibold leading-tight ${
                  selected?.hookPreset === def.id
                    ? 'border-neon bg-neon/20 text-white'
                    : 'border-studio-600 bg-studio-800/60 text-studio-200'
                }`}
              >
                <span className="mr-0.5">{def.emoji}</span>
                {def.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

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

          {hookMode ? null : (
            <div>
              <div className="flex items-center justify-between">
                <Label>스타일</Label>
                <span className="text-[9px] text-studio-500">{SUBTITLE_PRESET_ORDER.length}종</span>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1" data-testid="text-style-grid">
                {SUBTITLE_PRESET_ORDER.map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    data-testid={`text-style-${def.id}`}
                    title={def.tagline}
                    aria-pressed={selected.preset === def.id}
                    onClick={() => patch(selected.id, subtitleTextPatch(def, selected))}
                    className={`flex flex-col gap-1 rounded-lg border p-1 text-left ${
                      selected.preset === def.id
                        ? 'border-neon bg-neon/20'
                        : 'border-studio-600 bg-studio-800/60'
                    }`}
                  >
                    <StylePreview def={def} />
                    <span className="truncate text-[9px] font-semibold leading-tight text-studio-200">{def.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 컬러 조합 — 글자색·배경·폰트를 한 번에 (2026-11-27 @taptap_mkt 카드) */}
          <div>
            <Label>컬러 조합</Label>
            <div className="mt-1 flex gap-1 overflow-x-auto pb-0.5 scroll-thin">
              {COLOR_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`color-chip-${chip.id}`}
                  title={chip.substitutedFrom ? `${chip.substitutedFrom} 대신 가장 가까운 폰트` : chip.name}
                  onClick={() => applyColorChip(chip.id)}
                  className="shrink-0 rounded-lg border border-studio-600 px-2 py-1 text-[10px] font-semibold"
                  style={{ background: chip.background, color: chip.color }}
                >
                  {chip.name}
                </button>
              ))}
            </div>
          </div>

          {hookMode && selected.hookStyle?.decor?.tag ? (
            <label className="block">
              <Label>태그 문구</Label>
              <input
                value={selected.hookStyle.decor.tag.text}
                data-testid="hook-tag-input"
                onChange={(event) => {
                  const style = selected.hookStyle ?? {};
                  const decor = { ...DEFAULT_DECOR, ...(style.decor ?? {}) };
                  patch(selected.id, {
                    hookStyle: { ...style, decor: { ...decor, tag: { ...decor.tag!, text: event.target.value } } },
                  }, false);
                }}
                className="field mt-1 w-full py-1 text-[11px]"
              />
            </label>
          ) : null}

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
              testId="text-stroke"
              value={selected.strokeWidth}
              min={0}
              max={0.4}
              step={0.02}
              onChange={(v) => patch(selected.id, { strokeWidth: v }, false)}
            />
          </div>

          <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2" data-testid="text-effects">
            <div className="flex items-center justify-between">
              <Label>글자 효과</Label>
              <span className="text-[9px] text-studio-500">외곽선 · 그림자와 함께</span>
            </div>
            <label className="mt-1 flex items-center gap-1 text-[10px] text-studio-300">
              <input
                type="checkbox"
                data-testid="effect-hollow"
                checked={Boolean(selected.hollow)}
                onChange={(event) => {
                  const on = event.target.checked;
                  patch(selected.id, {
                    hollow: on,
                    // 외곽선이 없으면 빈속이 보이지 않는다 — 켜면 외곽선을 같이 준다
                    ...(on && selected.strokeWidth < 0.02 ? { strokeWidth: 0.045 } : {}),
                  });
                }}
              />
              🫧 빈속 3D (속을 빈 글자)
            </label>
            <div className="mt-1 space-y-1.5">
              <RangeRow
                label="네온 글로우"
                value={Math.round((selected.glow ?? 0) * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => patch(selected.id, { glow: v / 100 }, false)}
                testId="effect-glow"
              />
              <RangeRow
                label="그림자"
                value={Math.round((selected.shadow ?? 0.1) * 100)}
                min={0}
                max={45}
                suffix="%"
                onChange={(v) => patch(selected.id, { shadow: v / 100 }, false)}
              />
            </div>
            {selected.hook ? null : (
              <div className="mt-2">
                <Label>말풍선 꼬리</Label>
                <div className="mt-1">
                  <Chips
                    value={selected.boxTail ?? 'none'}
                    options={[
                      { id: 'none', label: '없음' },
                      { id: 'bottom', label: '아래' },
                      { id: 'bottom-left', label: '아래 왼쪽' },
                      { id: 'bottom-right', label: '아래 오른쪽' },
                    ]}
                    onChange={(v) => patch(selected.id, { boxTail: v, ...(v !== 'none' && selected.boxOpacity < 0.1 ? { boxOpacity: 0.97, boxColor: '#FFFFFF' } : {}) })}
                    cols={4}
                  />
                </div>
              </div>
            )}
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
          {selected.hook ? null : (
            <div className="grid grid-cols-2 gap-2">
              <RangeRow
                label="박스 둥글기"
                testId="text-box-radius"
                value={Math.round((selected.boxRadius ?? DEFAULT_STYLE.boxRadius) * 100)}
                min={0}
                max={60}
                suffix="%"
                onChange={(v) => patch(selected.id, { boxRadius: v / 100 }, false)}
              />
              <RangeRow
                label="자간"
                testId="text-letter-spacing"
                value={Math.round((selected.letterSpacing ?? 0) * 100)}
                min={-5}
                max={10}
                suffix="%"
                onChange={(v) => patch(selected.id, { letterSpacing: v / 100 }, false)}
              />
            </div>
          )}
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
