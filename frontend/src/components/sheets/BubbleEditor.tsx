import { useEditor } from '../../editor/EditorContext';
import {
  BUBBLE_COLORS,
  BUBBLE_COLOR_LABEL,
  BUBBLE_PALETTE,
  BUBBLE_SHAPES,
  BUBBLE_SHAPE_HINT,
  BUBBLE_SHAPE_LABEL,
  BUBBLE_TAILS,
  BUBBLE_TAIL_LABEL,
  bubbleSwatch,
  isLightColor,
  newBubble,
} from '../../design-kit/bubbles';
import { FONT_CATALOG } from '../../design-kit/font-catalog';
import { ensureFont, fontFamilyName } from '../../design-kit/fonts';
import { uid } from '../../lib/format';
import type { BubbleColorId, BubbleShapeKind, BubbleStickerDoc, BubbleTailId } from '../../types';
import { ActionButton, Label, RangeRow } from './common';

/**
 * 말풍선 스티커 편집 — 카드뉴스의 6모양 × 9색 × 9꼬리를 영상 위에서.
 * 미리보기에서 손가락으로 끌어 옮기고, 여기서 모양·색·글꼴·시간을 고친다.
 */
export function BubbleEditor() {
  const { project, setProject, selectedBubbleId, setSelectedBubbleId, getTime, duration, showToast } = useEditor();
  const bubbles = project.bubbles ?? [];
  const selected = bubbles.find((b) => b.id === selectedBubbleId) ?? null;

  const patch = (id: string, next: Partial<BubbleStickerDoc>, history = true) =>
    setProject(
      (prev) => ({
        ...prev,
        bubbles: (prev.bubbles ?? []).map((b) => (b.id === id ? { ...b, ...next } : b)),
      }),
      { history },
    );

  const add = () => {
    const created = newBubble(uid('bubble'), bubbles.length);
    // 지금 재생 위치가 있으면 그 시점부터 보이게 — 없으면 전체 구간
    if (duration > 1.5) {
      created.start = Math.min(getTime(), Math.max(0, duration - 1));
      created.end = null;
    }
    setProject((prev) => ({ ...prev, bubbles: [...(prev.bubbles ?? []), created] }));
    setSelectedBubbleId(created.id);
    showToast('말풍선을 얹었어요 — 미리보기에서 끌어 옮겨 보세요');
  };

  return (
    <div className="space-y-2" data-testid="bubble-editor">
      <div className="flex items-center gap-1.5">
        <Label>말풍선 스티커</Label>
        <span className="ml-auto text-[9px] text-studio-500">{bubbles.length}개</span>
      </div>
      <ActionButton tone="primary" onClick={add} testId="bubble-add">
        💬 말풍선 얹기
      </ActionButton>

      {bubbles.length ? (
        <div className="flex gap-1 overflow-x-auto pb-0.5 scroll-thin">
          {bubbles.map((bubble, i) => {
            const pal = BUBBLE_PALETTE[bubble.style];
            return (
              <button
                key={bubble.id}
                type="button"
                data-testid={`bubble-chip-${i}`}
                onClick={() => setSelectedBubbleId(bubble.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                  selected?.id === bubble.id ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 text-studio-300'
                }`}
              >
                <span
                  className="mr-1 inline-block h-2.5 w-2.5 rounded-full border border-black/20 align-middle"
                  style={{ background: bubbleSwatch(pal) }}
                />
                {bubble.text.slice(0, 10) || '(빈 말풍선)'}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[10px] leading-relaxed text-studio-400">
          카톡·만화·손그림·구름·외침 6가지 모양에 색 18가지(유광 그라데이션·얇은 테두리 포함), 꼬리 방향 9가지. 미리보기에서 끌어 옮기고 모서리로 크기를
          맞출 수 있어요.
        </p>
      )}

      {selected ? (
        <div className="space-y-2 rounded-lg border border-studio-700 bg-studio-900/60 p-2" data-testid="bubble-detail">
          <textarea
            value={selected.text}
            data-testid="bubble-text"
            rows={2}
            placeholder="말풍선에 넣을 한 줄"
            onChange={(event) => patch(selected.id, { text: event.target.value }, false)}
            className="field w-full resize-none py-1 text-[11px]"
          />

          <div>
            <Label>모양</Label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {BUBBLE_SHAPES.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  data-testid={`bubble-shape-${kind}`}
                  title={BUBBLE_SHAPE_HINT[kind]}
                  onClick={() => patch(selected.id, { shape: kind as BubbleShapeKind })}
                  className={`rounded-lg border px-1 py-1 text-[10px] font-semibold ${
                    (selected.shape ?? 'imessage') === kind
                      ? 'border-neon bg-neon/20 text-white'
                      : 'border-studio-600 bg-studio-800/60 text-studio-300'
                  }`}
                >
                  {BUBBLE_SHAPE_LABEL[kind]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>색</Label>
            <div className="mt-1 flex flex-wrap gap-1" data-testid="bubble-colors">
              {BUBBLE_COLORS.map((color) => {
                const pal = BUBBLE_PALETTE[color];
                return (
                  <button
                    key={color}
                    type="button"
                    data-testid={`bubble-color-${color}`}
                    title={BUBBLE_COLOR_LABEL[color]}
                    aria-label={BUBBLE_COLOR_LABEL[color]}
                    onClick={() => patch(selected.id, { style: color as BubbleColorId })}
                    className={`h-6 w-6 rounded-full border-2 ${
                      selected.style === color ? 'border-neon' : isLightColor(pal.fill) ? 'border-studio-600' : 'border-studio-500'
                    }`}
                    style={{ background: bubbleSwatch(pal) }}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <Label>꼬리</Label>
            <div className="mt-1 grid grid-cols-3 gap-1" data-testid="bubble-tails">
              {BUBBLE_TAILS.map((tail) => (
                <button
                  key={tail}
                  type="button"
                  data-testid={`bubble-tail-${tail}`}
                  onClick={() => patch(selected.id, { tail: tail as BubbleTailId })}
                  className={`rounded border px-1 py-1 text-[9px] font-semibold ${
                    selected.tail === tail
                      ? 'border-neon bg-neon/20 text-white'
                      : 'border-studio-600 bg-studio-800/60 text-studio-300'
                  }`}
                >
                  {BUBBLE_TAIL_LABEL[tail]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>글꼴</Label>
            <div className="mt-1 flex gap-1 overflow-x-auto pb-0.5 scroll-thin">
              {FONT_CATALOG.map((family) => (
                <button
                  key={family.id}
                  type="button"
                  onClick={() => {
                    void ensureFont(family.id, family.defaultWeight);
                    patch(selected.id, { font: family.id, weight: family.defaultWeight });
                  }}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] ${
                    (selected.font ?? 'pretendard') === family.id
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

          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="크기"
              testId="bubble-size"
              value={selected.size}
              min={3}
              max={14}
              step={0.2}
              suffix="%"
              onChange={(v) => patch(selected.id, { size: v }, false)}
            />
            <RangeRow
              label="기울기"
              value={selected.rotate}
              min={-24}
              max={24}
              suffix="°"
              onChange={(v) => patch(selected.id, { rotate: v }, false)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="가로"
              value={Math.round(selected.x * 100)}
              min={0}
              max={100}
              suffix="%"
              testId="bubble-x"
              onChange={(v) => patch(selected.id, { x: v / 100 }, false)}
            />
            <RangeRow
              label="세로"
              value={Math.round(selected.y * 100)}
              min={0}
              max={100}
              suffix="%"
              testId="bubble-y"
              onChange={(v) => patch(selected.id, { y: v / 100 }, false)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <RangeRow
              label="시작"
              value={selected.start ?? 0}
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              onChange={(v) =>
                patch(selected.id, { start: v, end: selected.end != null ? Math.max(v + 0.4, selected.end) : null })
              }
            />
            <RangeRow
              label="끝"
              value={selected.end ?? Math.max(0.5, duration)}
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              onChange={(v) => patch(selected.id, { end: v })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 text-[10px] text-studio-300">
              <input
                type="checkbox"
                data-testid="bubble-whole"
                checked={selected.start == null && selected.end == null}
                onChange={(event) =>
                  patch(
                    selected.id,
                    event.target.checked
                      ? { start: null, end: null }
                      : { start: Math.min(getTime(), Math.max(0, duration - 1)), end: null },
                  )
                }
              />
              영상 전체에
            </label>
            <ActionButton
              testId="bubble-delete"
              tone="danger"
              onClick={() => {
                setProject((prev) => ({ ...prev, bubbles: (prev.bubbles ?? []).filter((b) => b.id !== selected.id) }));
                setSelectedBubbleId(null);
                showToast('말풍선을 지웠어요');
              }}
            >
              삭제
            </ActionButton>
          </div>
          <div className="flex gap-1">
            {([
              { id: 'left', label: '왼쪽' },
              { id: 'center', label: '가운데' },
              { id: 'right', label: '오른쪽' },
            ] as const).map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() =>
                  patch(selected.id, { x: spot.id === 'left' ? 0.26 : spot.id === 'right' ? 0.74 : 0.5 })
                }
                className="flex-1 rounded-lg border border-studio-600 bg-studio-800/60 px-1 py-1 text-[10px] font-semibold text-studio-300"
              >
                {spot.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
