import type { Doc } from '../../types';
import { FONTS, availableWeights, nearestWeight } from '../../fonts';
import { Slider, ColorField, Segmented, Toggle } from '../ui';

const WEIGHT_LABEL: Record<number, string> = { 300: '라이트', 400: '보통', 500: '미디엄', 700: '볼드', 800: '엑스트라' };

/**
 * 🎨 글자·하이라이트 요소별 서식.
 * 테마(템플릿)를 적용한 뒤에도 제목·본문·하이라이트 박스·(살구언니 피드백이면)
 * 라벨 박스 색을 각각 따로 더 고칠 수 있다. 모든 값은 `updateStyle` 로 들어가
 * `touched` 에 기록되므로 테마를 다시 골라도 내가 고친 값이 유지된다.
 */
export function TextElementPanel({
  doc,
  index,
  updateStyle,
}: {
  doc: Doc;
  index: number;
  updateStyle: (patch: Partial<Doc['cards'][number]['style']>) => void;
}) {
  const card = doc.cards[index];
  const st = card.style;
  const isFeedback = (st.layout ?? 'classic') === 'feedback';
  const hlRound = (st.hlRadius ?? 0) > 0;

  return (
    <details className="acc" data-testid="text-elements-acc">
      <summary>
        <span>🎨 글자·하이라이트 서식 (요소별)</span>
        <span className="hint">제목 · 본문 · 강조 박스{isFeedback ? ' · 피드백 라벨' : ''}</span>
      </summary>

      <div className="acc-body">
        {/* ── 제목 */}
        <div className="field">
          <div className="field-label">
            <span>제목 폰트</span>
          </div>
          <select
            data-testid="el-title-font"
            value={st.titleFont}
            onChange={(e) => {
              const family = e.target.value;
              updateStyle({ titleFont: family, titleWeight: nearestWeight(family, st.titleWeight) });
            }}
          >
            {FONTS.map((f) => (
              <option key={f.key} value={f.family}>
                {f.label} · {f.note}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <div className="field-label">
            <span>제목 굵기</span>
          </div>
          <div className="seg" data-testid="el-title-weight">
            {availableWeights(st.titleFont).map((w) => (
              <button
                key={w}
                type="button"
                className={nearestWeight(st.titleFont, st.titleWeight) === w ? 'active' : ''}
                data-testid={`el-title-weight-${w}`}
                onClick={() => updateStyle({ titleWeight: w })}
              >
                {WEIGHT_LABEL[w] ?? w}
              </button>
            ))}
          </div>
        </div>
        <Slider
          label="제목 크기"
          value={st.titleSize}
          min={48}
          max={150}
          suffix="px"
          testId="el-title-size"
          onChange={(v) => updateStyle({ titleSize: v, fit: 'fixed' })}
        />
        <ColorField label="제목 색" testId="el-title-color" value={st.textColor} onChange={(v) => updateStyle({ textColor: v })} />

        {/* ── 본문 */}
        <div className="field">
          <div className="field-label">
            <span>본문 폰트</span>
          </div>
          <select
            data-testid="el-body-font"
            value={st.bodyFont}
            onChange={(e) => {
              const family = e.target.value;
              updateStyle({ bodyFont: family, bodyWeight: nearestWeight(family, st.bodyWeight) });
            }}
          >
            {FONTS.map((f) => (
              <option key={f.key} value={f.family}>
                {f.label} · {f.note}
              </option>
            ))}
          </select>
        </div>
        <Slider
          label="본문 크기"
          value={st.bodySize}
          min={24}
          max={90}
          suffix="px"
          testId="el-body-size"
          onChange={(v) => updateStyle({ bodySize: v, fit: 'fixed' })}
        />
        <ColorField label="본문 색" testId="el-body-color" value={st.subColor} onChange={(v) => updateStyle({ subColor: v })} />
        <div className="field">
          <div className="field-label">
            <span>정렬</span>
          </div>
          <Segmented<'left' | 'center' | 'right'>
            value={st.align}
            onChange={(v) => updateStyle({ align: v })}
            testId="el-align"
            options={[
              { value: 'left', label: '왼쪽' },
              { value: 'center', label: '가운데' },
              { value: 'right', label: '오른쪽' },
            ]}
          />
        </div>

        {/* ── 하이라이트 박스 */}
        <div className="el-subhead">형광펜 · 강조 박스</div>
        <div className="grid2">
          <ColorField
            label="박스 색"
            testId="el-hl-fill"
            value={st.hlFill ?? st.accent}
            onChange={(v) => updateStyle({ hlFill: v })}
          />
          <ColorField
            label="박스 글자색"
            testId="el-hl-text"
            value={st.hlText ?? st.accentText}
            onChange={(v) => updateStyle({ hlText: v })}
          />
        </div>
        <div className="shape-actions" style={{ marginTop: -6, marginBottom: 8 }}>
          <button type="button" className="btn small ghost" data-testid="el-hl-fill-reset" onClick={() => updateStyle({ hlFill: null })}>
            박스 색 테마값
          </button>
          <button type="button" className="btn small ghost" data-testid="el-hl-text-reset" onClick={() => updateStyle({ hlText: null })}>
            글자색 테마값
          </button>
        </div>
        <div className="field">
          <div className="field-label">
            <span>박스 모서리</span>
          </div>
          <Segmented<'square' | 'round'>
            value={hlRound ? 'round' : 'square'}
            onChange={(v) => updateStyle({ hlRadius: v === 'round' ? 28 : 0 })}
            testId="el-hl-radius"
            options={[
              { value: 'square', label: '각진 네모' },
              { value: 'round', label: '둥근 네모' },
            ]}
          />
        </div>
        <Slider
          label="모서리 둥글기"
          value={st.hlRadius ?? 0}
          min={0}
          max={48}
          suffix="px"
          testId="el-hl-radius-slider"
          onChange={(v) => updateStyle({ hlRadius: v })}
        />

        {/* ── 살구언니 다크 피드백 라벨 박스 */}
        {isFeedback && (
          <>
            <div className="el-subhead">🖤 다크 피드백 라벨 박스</div>
            <div className="grid2">
              <ColorField label="서브 텍스트 색" testId="el-fb-sub" value={st.subColor} onChange={(v) => updateStyle({ subColor: v })} />
              <ColorField label="제목(헤드라인) 색" testId="el-fb-title" value={st.textColor} onChange={(v) => updateStyle({ textColor: v })} />
              <ColorField
                label="# 흰 박스 색"
                testId="el-fb-white-box"
                value={st.fbWhiteBox ?? '#FFFFFF'}
                onChange={(v) => updateStyle({ fbWhiteBox: v })}
              />
              <ColorField
                label="# 흰 박스 글자색"
                testId="el-fb-white-text"
                value={st.fbWhiteText ?? '#141414'}
                onChange={(v) => updateStyle({ fbWhiteText: v })}
              />
              <ColorField
                label="@ 핑크 박스 색"
                testId="el-fb-pink-box"
                value={st.fbPinkBox ?? st.accent}
                onChange={(v) => updateStyle({ fbPinkBox: v })}
              />
              <ColorField
                label="@ 핑크 박스 글자색"
                testId="el-fb-pink-text"
                value={st.fbPinkText ?? st.accentText}
                onChange={(v) => updateStyle({ fbPinkText: v })}
              />
            </div>
            <Toggle
              label="라벨 박스 테두리"
              hint="흰 박스·핑크 박스에 테두리를 그립니다"
              testId="el-fb-border"
              checked={!!st.fbBoxBorder}
              onChange={(v) => updateStyle({ fbBoxBorder: v })}
            />
            {st.fbBoxBorder && (
              <>
                <ColorField
                  label="라벨 테두리 색"
                  testId="el-fb-border-color"
                  value={st.fbBoxBorderColor ?? st.textColor}
                  onChange={(v) => updateStyle({ fbBoxBorderColor: v })}
                />
                <Slider
                  label="라벨 테두리 두께"
                  value={st.fbBoxBorderWidth ?? 4}
                  min={1}
                  max={16}
                  suffix="px"
                  testId="el-fb-border-width"
                  onChange={(v) => updateStyle({ fbBoxBorderWidth: v })}
                />
              </>
            )}
            <div className="shape-actions" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className="btn small ghost"
                data-testid="el-fb-reset"
                onClick={() =>
                  updateStyle({
                    fbWhiteBox: null,
                    fbWhiteText: null,
                    fbPinkBox: null,
                    fbPinkText: null,
                    fbBoxBorder: false,
                    fbBoxBorderColor: null,
                    fbBoxBorderWidth: 4,
                  })
                }
              >
                ↺ 피드백 라벨 색 되돌리기
              </button>
            </div>
          </>
        )}
        <div className="hint">
          여기서 바꾼 값은 테마를 다시 골라도 유지돼요. 도형 요소를 지우거나 넣어도 글자 서식은 초기화되지 않습니다.
        </div>
      </div>
    </details>
  );
}
