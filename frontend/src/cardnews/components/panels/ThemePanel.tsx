import { useRef, useState } from 'react';
import type { Card, CardStyle, Doc, PhotoAdjust } from '../../types';
import { getTheme, THEMES } from '../../themes';
import { readImageFile, preloadImage } from '../../images';
import { PATTERN_KINDS, PATTERNS, isPatternSrc, patternBySrc, type PatternKind } from '../../../design-kit/patterns';
import { Section, Slider, ColorField, Segmented } from '../ui';

type BgMode = 'theme' | 'solid' | 'gradient' | 'photo' | 'pattern';

export function ThemePanel({
  doc,
  index,
  updateStyle,
  updateDoc,
  onApplyTheme,
  notify,
}: {
  doc: Doc;
  index: number;
  updateStyle: (patch: Partial<CardStyle>) => void;
  /** 배경 패턴을 전체 장에 한 번에 — App 이 문서 단위로 처리한다 */
  updateDoc?: (patch: Partial<Doc>) => void;
  onApplyTheme: (themeId: string) => void;
  notify: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const card: Card = doc.cards[index];
  const st = card.style;
  const theme = getTheme(doc.themeId);
  const t = theme.style;

  /** 패턴 탭에서 마지막으로 고른 무늬 필터 — 카드를 넘겨도 유지한다 */
  const [patternKind, setPatternKind] = useState<PatternKind | 'all'>('all');

  const isThemeBg =
    st.bgType !== 'photo' &&
    st.bgType === t.bgType &&
    (st.bgType === 'solid' ? st.bgSolid === t.bgSolid : st.gradFrom === t.gradFrom && st.gradTo === t.gradTo);

  const photoIsPattern = st.bgType === 'photo' && isPatternSrc(st.photo?.src);
  const currentPattern = photoIsPattern ? patternBySrc(st.photo?.src) : null;

  const mode: BgMode = photoIsPattern ? 'pattern' : st.bgType === 'photo' ? 'photo' : isThemeBg ? 'theme' : (st.bgType as BgMode);

  const patternList = patternKind === 'all' ? PATTERNS : PATTERNS.filter((p) => p.patternId === patternKind);

  /** 패턴 하나를 이 장의 사진 배경으로 얹는다(사진 배경과 같은 렌더 경로). */
  const applyPattern = (src: string, target: 'card' | 'all' = 'card') => {
    const photo: PhotoAdjust = {
      src,
      scale: 100,
      offsetX: 0,
      offsetY: 0,
      dim: st.photo?.dim ?? 0,
      blur: 0,
    };
    void preloadImage(src).catch(() => undefined);
    if (target === 'all' && updateDoc) {
      updateDoc({
        cards: doc.cards.map((c) => ({
          ...c,
          style: {
            ...c.style,
            bgType: 'photo',
            photo: { ...photo, dim: c.style.photo?.dim ?? 0 },
          },
        })),
      });
      return;
    }
    updateStyle({ bgType: 'photo', photo });
  };

  const chooseMode = (m: BgMode) => {
    if (m === 'theme') updateStyle({ bgType: t.bgType, bgSolid: t.bgSolid, gradFrom: t.gradFrom, gradTo: t.gradTo, gradAngle: t.gradAngle });
    if (m === 'solid') updateStyle({ bgType: 'solid', bgSolid: st.bgSolid === t.bgSolid ? '#FFFFFF' : st.bgSolid });
    if (m === 'gradient') updateStyle({ bgType: 'gradient' });
    if (m === 'photo') {
      // 패턴이 깔려 있었다면 사진 올리기로 넘어간다.
      if (st.photo && !photoIsPattern) updateStyle({ bgType: 'photo' });
      else fileRef.current?.click();
    }
    if (m === 'pattern') {
      if (photoIsPattern) return;
      const first = currentPattern ?? PATTERNS[0];
      applyPattern(first.src);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const src = await readImageFile(file);
      updateStyle({
        bgType: 'photo',
        photo: { src, scale: 100, offsetX: 0, offsetY: 0, dim: st.photo?.dim ?? 25, blur: 0 },
      });
      notify('사진 배경을 넣었어요');
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <>
      <Section title="테마 (전체 장 한 번에)">
        <div className="theme-grid" data-testid="theme-grid">
          {THEMES.map((th) => {
            const bg =
              th.style.bgType === 'gradient'
                ? `linear-gradient(${th.style.gradAngle}deg, ${th.style.gradFrom}, ${th.style.gradTo})`
                : th.style.bgSolid;
            return (
              <button
                key={th.id}
                type="button"
                className={`theme-card ${doc.themeId === th.id ? 'active' : ''}`}
                data-testid={`theme-${th.id}`}
                onClick={() => onApplyTheme(th.id)}
              >
                <span
                  className="theme-swatch"
                  style={{ background: bg, color: th.style.textColor, fontFamily: `'${th.style.titleFont}', sans-serif` }}
                >
                  가나다 Aa
                </span>
                <span className="theme-name">{th.name}</span>
                <span className="theme-tag">{th.tagline}</span>
              </button>
            );
          })}
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          테마를 고르면 {doc.cards.length}장 전체의 배경·폰트·색이 한 번에 바뀝니다. 사진·패턴 배경은 그대로 둡니다.
        </div>
      </Section>

      <Section title={`${index + 1}번 장 배경`}>
        <div className="field">
          <Segmented<BgMode>
            value={mode}
            onChange={chooseMode}
            testId="bg-mode"
            options={[
              { value: 'theme', label: '테마' },
              { value: 'solid', label: '단색' },
              { value: 'gradient', label: '그라데이션' },
              { value: 'photo', label: '사진' },
              { value: 'pattern', label: '패턴' },
            ]}
          />
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          data-testid="photo-input"
          style={{ display: 'none' }}
          onChange={(e) => onFile(e.target.files?.[0])}
        />

        {mode === 'solid' && <ColorField label="배경색" value={st.bgSolid} onChange={(v) => updateStyle({ bgSolid: v, bgType: 'solid' })} />}

        {mode === 'gradient' && (
          <>
            <div className="grid2">
              <ColorField label="시작색" value={st.gradFrom} onChange={(v) => updateStyle({ gradFrom: v, bgType: 'gradient' })} />
              <ColorField label="끝색" value={st.gradTo} onChange={(v) => updateStyle({ gradTo: v, bgType: 'gradient' })} />
            </div>
            <Slider label="각도" value={st.gradAngle} min={0} max={360} suffix="°" onChange={(v) => updateStyle({ gradAngle: v, bgType: 'gradient' })} />
          </>
        )}

        {mode === 'pattern' && (
          <div data-testid="pattern-panel">
            <div className="pat-chips" data-testid="pattern-chips">
              <button
                type="button"
                className={`pat-chip ${patternKind === 'all' ? 'active' : ''}`}
                data-testid="pattern-kind-all"
                onClick={() => setPatternKind('all')}
              >
                전체
              </button>
              {PATTERN_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`pat-chip ${patternKind === k.id ? 'active' : ''}`}
                  data-testid={`pattern-kind-${k.id}`}
                  onClick={() => setPatternKind(k.id)}
                >
                  {k.name}
                </button>
              ))}
            </div>

            <div className="pat-grid" data-testid="pattern-grid">
              {patternList.map((pat) => {
                const active = st.photo?.src === pat.src;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    className={`pat-cell ${active ? 'active' : ''}`}
                    data-testid={`pattern-${pat.id}`}
                    title={`${pat.colorName} · ${pat.patternName}`}
                    onClick={() => applyPattern(pat.src)}
                  >
                    <img src={pat.thumb} alt={`${pat.colorName} ${pat.patternName}`} loading="lazy" decoding="async" />
                  </button>
                );
              })}
            </div>

            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn primary" data-testid="pattern-apply-all" onClick={() => st.photo && applyPattern(st.photo.src, 'all')}>
                이 패턴을 전체 {doc.cards.length}장에
              </button>
              <button type="button" className="btn ghost" data-testid="pattern-clear" onClick={() => updateStyle({ bgType: 'solid', photo: null })}>
                패턴 빼기
              </button>
            </div>

            {st.photo && (
              <>
                <div className="hint" data-testid="pattern-selected" style={{ marginBottom: 6 }}>
                  지금 배경: {currentPattern ? `${currentPattern.colorName} · ${currentPattern.patternName}` : '패턴'} · 모두 {PATTERNS.length}종
                </div>
                <Slider label="확대" value={st.photo.scale} min={100} max={320} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, scale: v } })} />
                <Slider label="어둡게" value={st.photo.dim} min={0} max={90} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, dim: v } })} testId="pattern-dim" />
                <Slider label="흐림" value={st.photo.blur} min={0} max={14} onChange={(v) => updateStyle({ photo: { ...st.photo!, blur: v } })} testId="pattern-blur" />
              </>
            )}
            <div className="hint">패턴 위에 글자가 묻히면 ‘어둡게’를 15~30% 정도 두세요. 내보낸 PNG 에도 그대로 들어갑니다.</div>
          </div>
        )}

        {mode === 'photo' && (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                {st.photo ? '사진 바꾸기' : '사진 올리기'}
              </button>
              {st.photo && <button type="button" className="btn ghost" onClick={() => updateStyle({ bgType: 'solid', photo: null })}>사진 빼기</button>}
            </div>
            {st.photo && (
              <>
                <Slider label="확대" value={st.photo.scale} min={100} max={320} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, scale: v } })} />
                <Slider label="가로 위치" value={st.photo.offsetX} min={-50} max={50} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, offsetX: v } })} />
                <Slider label="세로 위치" value={st.photo.offsetY} min={-50} max={50} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, offsetY: v } })} />
                <Slider label="어둡게" value={st.photo.dim} min={0} max={90} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, dim: v } })} />
                <Slider label="흐림" value={st.photo.blur} min={0} max={14} onChange={(v) => updateStyle({ photo: { ...st.photo!, blur: v } })} />
              </>
            )}
            <div className="hint">사진 배경 위에서는 글자가 묻히지 않게 ‘어둡게’를 20~40% 정도 두는 게 좋아요.</div>
          </>
        )}

        {mode === 'theme' && (
          <div className="hint">‘{theme.name}’ 테마 배경을 쓰고 있어요. 아래에서 장마다 따로 바꿀 수 있습니다.</div>
        )}
      </Section>
    </>
  );
}
