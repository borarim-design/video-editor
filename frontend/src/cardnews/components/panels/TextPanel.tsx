import { useRef } from 'react';
import type { Card, CardLayoutPreset, CardStyle, Doc, SubTagStyle } from '../../types';
import { SUB_TAG_LABEL, SUB_TAG_STYLES } from '../../types';
import { FONTS, availableWeights, nearestWeight } from '../../fonts';
import { CAPTION_PRESETS, captionPatch } from '../../captions';
import type { CaptionPresetId } from '../../captions';
import { FEEDBACK_SAMPLE } from '../../layout-presets';
import { Section, Slider, ColorField, Segmented, Toggle } from '../ui';
import { LayoutPicker } from '../LayoutPicker';

const WEIGHT_LABEL: Record<number, string> = { 300: '라이트', 400: '보통', 500: '미디엄', 700: '볼드', 800: '엑스트라' };

export function TextPanel({
  doc,
  index,
  updateCard,
  updateStyle,
  updateDoc,
  onPickLayout,
  onApplyLayout,
  onApplyAllLayouts,
  notify,
  textOverflow,
}: {
  doc: Doc;
  index: number;
  updateCard: (patch: Partial<Card>) => void;
  updateStyle: (patch: Partial<CardStyle>) => void;
  updateDoc: (patch: Partial<Doc>) => void;
  onPickLayout: (layout: CardLayoutPreset) => void;
  onApplyLayout: () => void;
  onApplyAllLayouts: () => void;
  notify: (msg: string) => void;
  /** 고른 글자 크기가 카드 밖으로 넘쳤는지 (미리보기가 알려 준다) */
  textOverflow?: boolean;
}) {
  const card = doc.cards[index];
  const st = card.style;
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);

  const wrapSelection = (which: 'title' | 'body') => {
    const el = which === 'title' ? titleRef.current : bodyRef.current;
    if (!el) return;
    const { selectionStart, selectionEnd, value } = el;
    if (selectionStart === selectionEnd) {
      notify('강조할 단어를 먼저 드래그해 주세요');
      return;
    }
    const next = `${value.slice(0, selectionStart)}[${value.slice(selectionStart, selectionEnd)}]${value.slice(selectionEnd)}`;
    if (which === 'title') updateCard({ title: next });
    else updateCard({ body: next });
    const pos = selectionStart + 1;
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(pos, pos + (selectionEnd - selectionStart));
    }, 0);
  };

  const fontOptions = FONTS.map((f) => (
    <option key={f.key} value={f.family}>
      {f.label} · {f.note}
    </option>
  ));

  const tagStyle: SubTagStyle = st.subTagStyle ?? 'none';
  const layoutPreset = st.layout ?? 'classic';

  return (
    <>
      <LayoutPicker
        doc={doc}
        index={index}
        onPick={onPickLayout}
        onApplyCurrent={onApplyLayout}
        onApplyAll={onApplyAllLayouts}
        onAutoLayout={(on) => updateDoc({ autoLayout: on })}
      />

      <Section
        title="🎬 캡컷 자막 스타일"
        action={<span className="hint">한 번에 입히기</span>}
      >
        <div className="preset-grid">
          {CAPTION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="preset-card"
              data-testid={`caption-preset-${p.id}`}
              onClick={() => {
                updateStyle(captionPatch(st, p.id as CaptionPresetId));
                notify(`‘${p.label}’ 자막 스타일을 입혔어요`);
              }}
            >
              <span className="preset-top">
                <span className="preset-emoji" aria-hidden="true">
                  {p.emoji}
                </span>
                <span className="preset-label">{p.label}</span>
              </span>
              <span className="preset-desc">{p.desc}</span>
            </button>
          ))}
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <div className="field-label">
            <span>서브 태그</span>
            <b data-testid="subtag-current">{SUB_TAG_LABEL[tagStyle]}</b>
          </div>
          <div className="seg-wrap">
            <Segmented<SubTagStyle>
              value={tagStyle}
              onChange={(v) => updateStyle({ subTagStyle: v })}
              options={SUB_TAG_STYLES.map((s) => ({ value: s, label: SUB_TAG_LABEL[s] }))}
            />
          </div>
        </div>
        {tagStyle !== 'none' && (
          <>
            <div className="field">
              <div className="field-label">
                <span>태그 문구</span>
              </div>
              <input
                type="text"
                data-testid="subtag-input"
                value={st.subTagText ?? ''}
                placeholder="비우면 워터마크 계정으로 채워집니다"
                onChange={(e) => updateStyle({ subTagText: e.target.value })}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <span>태그 글꼴</span>
              </div>
              <select
                data-testid="subtag-font"
                value={st.subTagFont ?? 'Pretendard'}
                onChange={(e) => updateStyle({ subTagFont: e.target.value })}
              >
                {fontOptions}
              </select>
            </div>
          </>
        )}
        <Toggle
          label="본문을 말풍선 카드로"
          hint="본문 글자를 둥근 말풍선 안에 담아 그립니다"
          checked={!!st.bubbleBody}
          onChange={(v) => updateStyle({ bubbleBody: v })}
        />
        {/* 오뜨 회전 이모지 데코 — 흰 원에 이모지를 얹어 기울여 붙인다 (✈️ · 🛍️) */}
        <div className="field" data-testid="emoji-deco">
          <div className="field-label">
            <span>회전 이모지 데코</span>
            <b>{st.emojiDeco ? st.emojiDeco.text : '없음'}</b>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className={`btn small ${st.emojiDeco ? 'ghost' : ''}`}
              data-testid="emoji-deco-toggle"
              onClick={() =>
                updateStyle({
                  emojiDeco: st.emojiDeco
                    ? null
                    : { text: '✈️', x: 82, y: 15, rotate: 18, size: 120, border: 'none' },
                })
              }
            >
              {st.emojiDeco ? '빼기' : '✈️ 얹기'}
            </button>
            {st.emojiDeco && (
              <input
                type="text"
                data-testid="emoji-deco-text"
                value={st.emojiDeco.text}
                maxLength={4}
                aria-label="이모지"
                onChange={(e) => updateStyle({ emojiDeco: { ...st.emojiDeco!, text: e.target.value } })}
                style={{ width: 76 }}
              />
            )}
          </div>
          {st.emojiDeco && (
            <>
              <Slider
                label="기울기"
                value={st.emojiDeco.rotate}
                min={-45}
                max={45}
                suffix="°"
                testId="emoji-deco-rotate"
                onChange={(v) => updateStyle({ emojiDeco: { ...st.emojiDeco!, rotate: v } })}
              />
              <Slider
                label="크기"
                value={st.emojiDeco.size}
                min={60}
                max={260}
                suffix="px"
                testId="emoji-deco-size"
                onChange={(v) => updateStyle({ emojiDeco: { ...st.emojiDeco!, size: v } })}
              />
              <Slider
                label="가로 위치"
                value={st.emojiDeco.x}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => updateStyle({ emojiDeco: { ...st.emojiDeco!, x: v } })}
              />
              <Slider
                label="세로 위치"
                value={st.emojiDeco.y}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => updateStyle({ emojiDeco: { ...st.emojiDeco!, y: v } })}
              />
            </>
          )}
        </div>
      </Section>

      <Section
        title={`${index + 1}번 장 글`}
        action={<span className="hint">{'[ ] = 형광펜'}</span>}
      >
        {layoutPreset === 'feedback' && (
          <div className="notice" data-testid="feedback-help">
            <b>🖤 다크 피드백 캡처형 입력법</b>
            <div style={{ marginTop: 6, lineHeight: 1.6 }}>
              · <b>제목</b> = 핑크 헤드라인 (줄바꿈 그대로 2줄)
              <br />· <code>~ 자동화 + 1:1 피드백</code> → 맨 위 작은 회색 서브 텍스트
              <br />· <code># 참가자들이 제일 좋아한 건</code> → 흰 네모 박스 라벨
              <br />· <code>@ 살구언니 1:1 피드백!</code> → 스크린샷 우하단에 겹치는 핑크 네모 박스
              <br />· 나머지 줄 → 하단 설명 · <code>[대괄호]</code> = 볼드 흰색 강조
              <br />· 스크린샷은 ‘말풍선·사진’ 탭에서 사진 추가 → 가운데 프레임에 자동으로 맞춰져요
            </div>
            <div className="notice-actions">
              <button
                type="button"
                className="btn small primary"
                data-testid="feedback-fill-sample"
                onClick={() => {
                  updateCard({ title: FEEDBACK_SAMPLE.title, body: FEEDBACK_SAMPLE.body });
                  notify('살구언니 피드백형 예시 문구를 넣었어요 — 숫자·문구만 바꿔 쓰세요');
                }}
              >
                ✨ 예시 문구로 채우기
              </button>
            </div>
          </div>
        )}
        <div className="field">
          <div className="field-label">
            <span>제목</span>
            <button type="button" className="btn small ghost" onClick={() => wrapSelection('title')}>
              선택 강조
            </button>
          </div>
          <textarea
            ref={titleRef}
            data-testid="title-input"
            rows={2}
            placeholder="표지·엔딩의 큰 제목, 본문 카드의 부제"
            value={card.title}
            onChange={(e) => updateCard({ title: e.target.value })}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <span>본문</span>
            <button type="button" className="btn small ghost" onClick={() => wrapSelection('body')}>
              선택 강조
            </button>
          </div>
          <textarea
            ref={bodyRef}
            data-testid="body-input"
            rows={7}
            placeholder={'줄바꿈 그대로 반영됩니다.\n- 불릿은 줄 앞에 - 를 붙이세요.\n\n[강조할 단어] 는 형광펜으로 칠해집니다.'}
            value={card.body}
            onChange={(e) => updateCard({ body: e.target.value })}
          />
        </div>
        <Toggle
          label="대괄호 강조 사용"
          hint="[이렇게] 감싼 구간을 형광펜으로 칠합니다"
          checked={doc.useBrackets}
          onChange={(v) => updateDoc({ useBrackets: v })}
        />
        <div className="hint">빈 줄은 여백으로만 쓰이고 형광펜이 칠해지지 않습니다.</div>
      </Section>

      <Section title="폰트">
        <div className="field">
          <div className="field-label">
            <span>제목 폰트</span>
          </div>
          <select
            data-testid="title-font"
            value={st.titleFont}
            onChange={(e) => {
              const family = e.target.value;
              updateStyle({ titleFont: family, titleWeight: nearestWeight(family, st.titleWeight) });
            }}
          >
            {fontOptions}
          </select>
          <div className="font-preview" style={{ fontFamily: `'${st.titleFont}', sans-serif`, fontSize: 20, marginTop: 6 }}>
            다람쥐 헌 쳇바퀴에 타고파 Aa
          </div>
        </div>
        <div className="field">
          <div className="field-label">
            <span>본문 폰트</span>
          </div>
          <select
            data-testid="body-font"
            value={st.bodyFont}
            onChange={(e) => {
              const family = e.target.value;
              updateStyle({ bodyFont: family, bodyWeight: nearestWeight(family, st.bodyWeight) });
            }}
          >
            {fontOptions}
          </select>
          <div className="font-preview" style={{ fontFamily: `'${st.bodyFont}', sans-serif`, marginTop: 6 }}>
            오늘도 한 장 더, 카드뉴스 1234
          </div>
        </div>
        <div className="grid2">
          <div className="field">
            <div className="field-label">
              <span>제목 굵기</span>
            </div>
            <div className="seg">
              {availableWeights(st.titleFont).map((w) => (
                <button
                  key={w}
                  type="button"
                  className={nearestWeight(st.titleFont, st.titleWeight) === w ? 'active' : ''}
                  onClick={() => updateStyle({ titleWeight: w })}
                >
                  {WEIGHT_LABEL[w] ?? w}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <div className="field-label">
              <span>본문 굵기</span>
            </div>
            <div className="seg">
              {availableWeights(st.bodyFont).map((w) => (
                <button
                  key={w}
                  type="button"
                  className={nearestWeight(st.bodyFont, st.bodyWeight) === w ? 'active' : ''}
                  onClick={() => updateStyle({ bodyWeight: w })}
                >
                  {WEIGHT_LABEL[w] ?? w}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section title="크기·간격">
        <Slider
          label="제목 크기"
          value={st.titleSize}
          min={48}
          max={150}
          suffix="px"
          testId="title-size"
          onChange={(v) => updateStyle({ titleSize: v, fit: 'fixed' })}
        />
        <div className="hint" style={{ marginTop: -4 }}>
          표지·엔딩 제목과 <b>본문 카드 제목</b> 모두에 적용돼요(본문은 표지의 약 62% 크기로 그려집니다).
        </div>
        <Slider
          label="본문 크기"
          value={st.bodySize}
          min={24}
          max={90}
          suffix="px"
          testId="body-size"
          onChange={(v) => updateStyle({ bodySize: v, fit: 'fixed' })}
        />
        <Slider label="제목 줄간격" value={st.titleLineHeight} min={1} max={2} step={0.02} onChange={(v) => updateStyle({ titleLineHeight: v })} />
        <Slider label="본문 줄간격" value={st.bodyLineHeight} min={1} max={2.4} step={0.02} onChange={(v) => updateStyle({ bodyLineHeight: v })} />
        <Slider label="제목 자간" value={st.titleLetterSpacing} min={-8} max={12} step={0.5} onChange={(v) => updateStyle({ titleLetterSpacing: v })} />
        <Slider label="본문 자간" value={st.bodyLetterSpacing} min={-4} max={8} step={0.5} onChange={(v) => updateStyle({ bodyLetterSpacing: v })} />
        <div className="field">
          <div className="field-label">
            <span>정렬</span>
          </div>
          <Segmented<'left' | 'center' | 'right'>
            value={st.align}
            onChange={(v) => updateStyle({ align: v })}
            options={[
              { value: 'left', label: '왼쪽' },
              { value: 'center', label: '가운데' },
              { value: 'right', label: '오른쪽' },
            ]}
          />
        </div>
        <Toggle
          label="글자 크기 자동 맞춤"
          hint={
            st.fit === 'fixed'
              ? '지금은 내가 고른 크기 그대로 — 넘쳐도 줄이지 않아요. 켜면 카드에 맞춰 자동으로 조절합니다.'
              : '카드에 안 들어가면 줄이고, 비면 조금 키워요. 내가 고른 크기를 지키려면 꺼 두세요.'
          }
          checked={st.fit !== 'fixed'}
          onChange={(v) => updateStyle({ fit: v ? 'auto' : 'fixed' })}
        />
        <div className="hint" data-testid="fit-state">
          지금: <b>{st.fit === 'fixed' ? '내 크기 그대로' : '자동 맞춤'}</b> · 크기 슬라이더를 움직이면 그 값이 그대로 유지돼요.
        </div>
        {st.fit === 'fixed' && textOverflow && (
          <div className="notice" data-testid="text-overflow">
            고른 크기가 커서 글자가 카드 밖으로 넘쳐요. 크기를 줄이거나 자동 맞춤을 켜 주세요.
            <div className="notice-actions">
              <button
                type="button"
                className="btn small primary"
                data-testid="fit-auto-on"
                onClick={() => updateStyle({ fit: 'auto' })}
              >
                자동 맞춤 켜기
              </button>
            </div>
          </div>
        )}
      </Section>

      <Section title="글자 위치">
        <Slider label="세로 위치" value={st.textOffsetY ?? 0} min={-220} max={220} suffix="px" testId="text-offset-y" onChange={(v) => updateStyle({ textOffsetY: v })} />
        <Slider label="좌우 여백" value={st.paddingX} min={40} max={200} suffix="px" testId="padding-x" onChange={(v) => updateStyle({ paddingX: v })} />
        <div className="hint">세로 위치는 글 덩어리를 통째로 올리고 내립니다(음수 = 위로). 레이아웃·장식을 바꿔도 값은 유지돼요.</div>
      </Section>

      <Section title="색">
        <div className="grid2">
          <ColorField label="글자" value={st.textColor} onChange={(v) => updateStyle({ textColor: v })} />
          <ColorField label="본문 글자" value={st.subColor} onChange={(v) => updateStyle({ subColor: v })} />
          <ColorField label="형광펜" value={st.accent} onChange={(v) => updateStyle({ accent: v })} />
          <ColorField label="형광펜 글자" value={st.accentText} onChange={(v) => updateStyle({ accentText: v })} />
        </div>
      </Section>

      <Section title="효과">
        <Slider
          label="제목 기울기"
          value={st.titleRotate ?? 0}
          min={-15}
          max={15}
          suffix="°"
          onChange={(v) => updateStyle({ titleRotate: v })}
        />
        <Toggle
          label="속이 빈 글자(외곽선만)"
          hint="글자 채우기 없이 외곽선만 그립니다 — 제주 레시피 스타일"
          checked={!!st.hollow}
          onChange={(v) => updateStyle({ hollow: v })}
        />
        <Toggle label="외곽선" checked={st.outline} onChange={(v) => updateStyle({ outline: v })} />
        {st.outline && (
          <>
            <Slider label="외곽선 두께" value={st.outlineWidth} min={1} max={16} onChange={(v) => updateStyle({ outlineWidth: v })} />
            <ColorField label="외곽선 색" value={st.outlineColor} onChange={(v) => updateStyle({ outlineColor: v })} />
          </>
        )}
        <Toggle label="그림자" checked={st.shadow} onChange={(v) => updateStyle({ shadow: v })} />
        {st.shadow && (
          <>
            <Slider label="그림자 번짐" value={st.shadowBlur} min={0} max={40} onChange={(v) => updateStyle({ shadowBlur: v })} />
            <ColorField label="그림자 색" value={st.shadowColor.slice(0, 7)} onChange={(v) => updateStyle({ shadowColor: v })} />
          </>
        )}
      </Section>
    </>
  );
}
