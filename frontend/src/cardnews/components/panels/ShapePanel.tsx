import type { Card, CardShape, Doc } from '../../types';
import { getTheme } from '../../themes';
import { RATIO_H } from '../../layout';
import {
  SHAPE_TEMPLATES,
  cloneShape,
  newShapeId,
  shapeMeta,
  templateShapes,
  themeShapes,
  type ShapeTemplate,
} from '../../shapes';
import { Section, Slider, ColorField, Toggle } from '../ui';

/**
 * 🧩 도형·요소 레이어 — 테마 장식(외곽 테두리·측면 선·점·라벨 박스 등)을
 * 통째로 그리지 않고 개별 요소로 펼쳐, 캔버스에서 하나만 골라 지우거나 옮기고
 * 색·두께를 바꾸거나 새 도형을 더할 수 있게 한다.
 */
export function ShapePanel({
  doc,
  index,
  selectedShapeId,
  onSelectShape,
  onDeleteShape,
  updateCard,
  updateDoc,
  notify,
}: {
  doc: Doc;
  index: number;
  selectedShapeId: string | null;
  onSelectShape: (id: string | null) => void;
  /** 선택한 요소 삭제(Delete 키와 같은 동작) */
  onDeleteShape?: () => void;
  updateCard: (patch: Partial<Card>) => void;
  updateDoc: (patch: Partial<Doc>) => void;
  notify: (msg: string) => void;
}) {
  const card: Card = doc.cards[index];
  const theme = getTheme(doc.themeId);
  const H = RATIO_H[doc.ratio];
  const st = card.style;
  // 카드에 저장된 도형이 없으면 테마 장식을 그대로 펼쳐 보여 준다(아직 안 만진 상태)
  const shapes: CardShape[] = card.shapes ?? themeShapes(theme.deco, st, H);
  const selected = shapes.find((s) => s.id === selectedShapeId) ?? null;
  const touched = !!card.shapesTouched;

  const commit = (next: CardShape[]) => updateCard({ shapes: next, shapesTouched: true });

  const patchSelected = (patch: Partial<CardShape>) => {
    if (!selected) return;
    commit(shapes.map((s) => (s.id === selected.id ? { ...s, ...patch } : s)));
  };

  const addTemplate = (id: ShapeTemplate) => {
    const created = templateShapes(id, st, H);
    if (!created.length) return;
    commit([...shapes, ...created]);
    onSelectShape(created[0].id);
    notify(
      created.length > 1
        ? `‘${created[0].name.replace(/ (윗|아래|왼쪽|오른쪽)$/, '')}’ 선 ${created.length}개를 넣었어요 — 하나씩 골라 지우거나 옮길 수 있어요`
        : `‘${created[0].name}’ 도형을 넣었어요 — 캔버스에서 끌어 옮길 수 있어요`,
    );
  };

  const removeSelected = () => {
    if (!selected) return;
    if (onDeleteShape) {
      onDeleteShape();
      return;
    }
    commit(shapes.filter((s) => s.id !== selected.id));
    onSelectShape(null);
    notify(`‘${selected.name}’ 요소를 뺐어요 — 글자 서식은 그대로예요`);
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const copy = cloneShape(selected, 4);
    commit([...shapes, copy]);
    onSelectShape(copy.id);
    notify(`‘${selected.name}’ 도형을 복제했어요`);
  };

  const resetToTheme = () => {
    updateCard({ shapes: undefined, shapesTouched: false });
    onSelectShape(null);
    notify(`‘${theme.name}’ 테마 기본 장식으로 되돌렸어요`);
  };

  const clearAll = () => {
    commit([]);
    onSelectShape(null);
    notify('이 장의 도형·테두리를 모두 뺐어요 — 글자 서식은 그대로예요');
  };

  const applyToAll = () => {
    const toastDone = () => notify(`이 도형 구성을 전체 ${doc.cards.length}장에 넣었어요`);
    if (!shapes.length) {
      notify('먼저 이 장에 도형을 넣어 주세요');
      return;
    }
    updateDoc({
      cards: doc.cards.map((c) => ({
        ...c,
        shapes: c.id === card.id ? shapes : shapes.map((s) => ({ ...s, id: newShapeId() })),
        shapesTouched: true,
      })),
    });
    toastDone();
  };

  return (
    <Section
      title="🧩 도형·요소 (이 장)"
      action={
        <span className="hint" data-testid="shape-count">
          {shapes.length}개
        </span>
      }
    >
      <div className="shape-list" data-testid="shape-list">
        {shapes.length === 0 && (
          <div className="hint" data-testid="shape-empty">
            지금 이 장에는 도형·테두리가 없어요. 아래 ‘도형·테두리 추가’로 넣거나 ‘테마 기본 장식’을 되돌려 보세요.
          </div>
        )}
        {shapes.map((s, i) => {
          const icon = s.kind === 'ellipse' ? '○' : s.h < 1.2 ? '─' : s.w < 1.2 ? '│' : '□';
          const swatch = s.fill || s.stroke || 'transparent';
          return (
            <button
              key={s.id}
              type="button"
              className={`shape-item ${selectedShapeId === s.id ? 'active' : ''}`}
              data-testid={`shape-item-${i}`}
              data-shape-id={s.id}
              data-shape-name={s.name}
              onClick={() => onSelectShape(selectedShapeId === s.id ? null : s.id)}
            >
              <span className="shape-icon" aria-hidden="true">
                {icon}
              </span>
              <span className="shape-dot" style={{ background: swatch }} aria-hidden="true" />
              <span className="shape-name">{s.name}</span>
              <span className="shape-meta">{shapeMeta(s)}</span>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="shape-editor" data-testid="shape-editor">
          <div className="field">
            <div className="field-label">
              <span>요소 이름</span>
              <b>{selected.from === 'theme' ? '테마 장식' : '내 도형'}</b>
            </div>
            <input
              type="text"
              data-testid="shape-name"
              value={selected.name}
              onChange={(e) => patchSelected({ name: e.target.value })}
            />
          </div>
          <div className="grid2">
            <Slider label="가로 위치" value={selected.x} min={0} max={100} step={0.5} suffix="%" testId="shape-x" onChange={(v) => patchSelected({ x: v })} />
            <Slider label="세로 위치" value={selected.y} min={0} max={100} step={0.5} suffix="%" testId="shape-y" onChange={(v) => patchSelected({ y: v })} />
          </div>
          <div className="grid2">
            <Slider label="너비" value={selected.w} min={0.2} max={100} step={0.2} suffix="%" testId="shape-w" onChange={(v) => patchSelected({ w: v })} />
            <Slider label="높이(선 두께)" value={selected.h} min={0.2} max={100} step={0.2} suffix="%" testId="shape-h" onChange={(v) => patchSelected({ h: v })} />
          </div>
          {selected.kind === 'rect' && (
            <Slider label="모서리 둥글기" value={selected.r ?? 0} min={0} max={80} suffix="px" testId="shape-radius" onChange={(v) => patchSelected({ r: v })} />
          )}
          <Toggle
            label="채우기"
            testId="shape-fill-toggle"
            checked={selected.fill != null}
            onChange={(v) => patchSelected({ fill: v ? selected.fill || st.accent : null })}
          />
          {selected.fill != null && (
            <ColorField label="채우기 색" testId="shape-fill-color" value={selected.fill} onChange={(v) => patchSelected({ fill: v })} />
          )}
          <Toggle
            label="테두리"
            testId="shape-stroke-toggle"
            checked={selected.stroke != null}
            onChange={(v) => patchSelected({ stroke: v ? selected.stroke || st.textColor : null })}
          />
          {selected.stroke != null && (
            <>
              <ColorField label="테두리 색" testId="shape-stroke-color" value={selected.stroke} onChange={(v) => patchSelected({ stroke: v })} />
              <Slider
                label="테두리 두께"
                value={selected.strokeWidth ?? 3}
                min={1}
                max={30}
                suffix="px"
                testId="shape-stroke-width"
                onChange={(v) => patchSelected({ strokeWidth: v })}
              />
            </>
          )}
          <Slider
            label="투명도"
            value={Math.round((selected.opacity ?? 1) * 100)}
            min={10}
            max={100}
            suffix="%"
            testId="shape-opacity"
            onChange={(v) => patchSelected({ opacity: v / 100 })}
          />
          <div className="shape-actions">
            <button type="button" className="btn small ghost" data-testid="shape-duplicate" onClick={duplicateSelected}>
              ⧉ 복제
            </button>
            <button type="button" className="btn small danger" data-testid="shape-delete" onClick={removeSelected}>
              🗑 이 요소 삭제
            </button>
          </div>
        </div>
      ) : (
        <div className="hint" data-testid="shape-select-hint" style={{ marginTop: 6 }}>
          캔버스에서 테두리·도형을 탭하거나 위 목록에서 고르면 끌어 옮기고, 색·두께를 바꾸고, 그 요소만 뺄 수 있어요.
          (PC 는 Delete 키로도 삭제)
        </div>
      )}

      <div className="field" style={{ marginTop: 10 }}>
        <div className="field-label">
          <span>도형·테두리 추가</span>
        </div>
        <div className="shape-add-grid" data-testid="shape-add">
          {SHAPE_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="shape-add-btn"
              data-testid={`shape-add-${t.id}`}
              onClick={() => addTemplate(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="shape-actions" data-testid="shape-resets">
        <button type="button" className="btn small ghost" data-testid="shape-reset-theme" onClick={resetToTheme}>
          ↺ 테마 기본 장식
        </button>
        <button type="button" className="btn small ghost" data-testid="shape-clear-all" onClick={clearAll}>
          이 장 도형 전부 빼기
        </button>
        <button type="button" className="btn small ghost" data-testid="shape-apply-all" onClick={applyToAll}>
          전체 {doc.cards.length}장에 이 도형
        </button>
      </div>
      <div className="hint">
        테마를 처음 고르면 장식이 요소별로 펼쳐져요. 요소 하나를 지우거나 옮겨도 글자 서식(폰트·크기·색·하이라이트)은 그대로
        남고, 내가 만진 도형은 테마를 다시 골라도 유지돼요.{touched ? ' · 이 장은 내가 고친 도형을 쓰고 있어요' : ''}
      </div>
    </Section>
  );
}
