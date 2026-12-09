import type { Card, CardLayoutPreset, Doc } from '../types';
import { CARD_LAYOUTS, DEFAULT_LAYOUT } from '../types';
import { LAYOUT_PRESET_LABEL } from '../layout';
import { recommendLayout } from '../autogen';
import { Section, Toggle } from './ui';

/** 레이아웃 8종 선택 + 추천 표시 */
export function LayoutPicker({
  doc,
  index,
  onPick,
  onApplyCurrent,
  onApplyAll,
  onAutoLayout,
}: {
  doc: Doc;
  index: number;
  onPick: (layout: CardLayoutPreset) => void;
  onApplyCurrent: () => void;
  onApplyAll: () => void;
  onAutoLayout: (on: boolean) => void;
}) {
  const card: Card = doc.cards[index];
  const current: CardLayoutPreset = card.style.layout ?? DEFAULT_LAYOUT;
  const rec = recommendLayout(card, index, doc.cards.length);

  return (
    <Section
      title="글 배치 (레이아웃)"
      action={<span className="hint" data-testid="layout-current">{LAYOUT_PRESET_LABEL[current]}</span>}
    >
      <div className="layout-grid">
        {CARD_LAYOUTS.map((id) => {
          const recommended = rec.layout === id;
          return (
            <button
              key={id}
              type="button"
              className={`layout-card ${current === id ? 'active' : ''}`}
              data-testid={`layout-${id}`}
              data-layout={id}
              data-active={current === id ? 'true' : 'false'}
              data-recommend={recommended ? 'true' : 'false'}
              onClick={() => onPick(id)}
            >
              <span className={`lp-thumb lp-${id}`} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="layout-name">{LAYOUT_PRESET_LABEL[id]}</span>
              {recommended && <span className="layout-badge">추천</span>}
            </button>
          );
        })}
      </div>

      <div className="hint" style={{ marginTop: 8 }} data-testid="layout-reason">
        추천: <b>{LAYOUT_PRESET_LABEL[rec.layout]}</b> — {rec.reason}
      </div>

      <button type="button" className="btn block" data-testid="layout-apply-current" onClick={onApplyCurrent}>
        ✨ 이 장에 추천 배치 적용
      </button>
      <button type="button" className="btn block ghost" data-testid="layout-apply-all" onClick={onApplyAll} style={{ marginTop: 8 }}>
        ✨ 모든 장에 추천 배치 일괄 적용
      </button>

      <Toggle
        label="글 자동 분할 때 배치도 추천"
        hint="붙여넣은 글을 카드로 나눌 때 장마다 어울리는 배치를 함께 골라요"
        checked={doc.autoLayout}
        onChange={onAutoLayout}
      />
    </Section>
  );
}
