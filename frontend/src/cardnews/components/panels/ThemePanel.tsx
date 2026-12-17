import { useRef, useState } from 'react';
import type { Card, CardStyle, Doc, PhotoAdjust } from '../../types';
import { getTheme, THEMES } from '../../themes';
import { readImageFile, preloadImage } from '../../images';
import { PATTERN_KINDS, PATTERNS, isPatternSrc, patternBySrc, SCREEN_PATTERN_GROUPS, SCREEN_PATTERNS, screenPatternBySrc, screenPatternsOf, isScreenPatternSrc, type PatternKind, type ScreenPatternGroup } from '../../../design-kit/patterns';
import { Section, Slider, ColorField, Segmented } from '../ui';
import { ShapePanel } from './ShapePanel';
import { TextElementPanel } from './TextElementPanel';

type BgMode = 'theme' | 'solid' | 'gradient' | 'photo' | 'pattern' | 'screen';

export function ThemePanel({
  doc,
  index,
  updateStyle,
  updateDoc,
  updateCard,
  onApplyTheme,
  selectedShapeId,
  onSelectShape,
  onDeleteShape,
  notify,
}: {
  doc: Doc;
  index: number;
  updateStyle: (patch: Partial<CardStyle>) => void;
  /** 배경 패턴을 전체 장에 한 번에 — App 이 문서 단위로 처리한다 */
  updateDoc: (patch: Partial<Doc>) => void;
  /** 도형 레이어·카드 내용(도형 목록)을 바꿀 때 */
  updateCard: (patch: Partial<Card>) => void;
  /** force = 직접 고친 글자 설정까지 버리고 테마 처음 상태로 */
  onApplyTheme: (themeId: string, force?: boolean) => void;
  /** 캔버스/목록에서 선택한 도형·테두리 요소 id */
  selectedShapeId: string | null;
  onSelectShape: (id: string | null) => void;
  onDeleteShape?: () => void;
  notify: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const card: Card = doc.cards[index];
  const st = card.style;
  const theme = getTheme(doc.themeId);
  const t = theme.style;

  /** 패턴 탭에서 마지막으로 고른 무늬 필터 — 카드를 넘겨도 유지한다 */
  const [patternKind, setPatternKind] = useState<PatternKind | 'all'>('all');
  /** 텍스트 화면 탭의 무늬 필터 */
  const [screenGroup, setScreenGroup] = useState<ScreenPatternGroup | 'all'>('all');

  const isThemeBg =
    st.bgType !== 'photo' &&
    st.bgType === t.bgType &&
    (st.bgType === 'solid' ? st.bgSolid === t.bgSolid : st.gradFrom === t.gradFrom && st.gradTo === t.gradTo);

  const photoIsPattern = st.bgType === 'photo' && isPatternSrc(st.photo?.src);
  const photoIsScreen = st.bgType === 'photo' && isScreenPatternSrc(st.photo?.src);
  const currentPattern = photoIsPattern && !photoIsScreen ? patternBySrc(st.photo?.src) : null;
  const currentScreen = photoIsScreen ? screenPatternBySrc(st.photo?.src) : null;

  const mode: BgMode = photoIsScreen
    ? 'screen'
    : photoIsPattern
      ? 'pattern'
      : st.bgType === 'photo'
        ? 'photo'
        : isThemeBg
          ? 'theme'
          : (st.bgType as BgMode);

  const patternList = patternKind === 'all' ? PATTERNS : PATTERNS.filter((p) => p.patternId === patternKind);
  const screenList = screenPatternsOf(screenGroup);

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
      if (photoIsPattern && !photoIsScreen) return;
      const first = currentPattern ?? PATTERNS[0];
      applyPattern(first.src);
    }
    if (m === 'screen') {
      if (photoIsScreen) return;
      const first = currentScreen ?? SCREEN_PATTERNS[0];
      applyPattern(first.src);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const src = await readImageFile(file);
      // 이미 사진이 있으면 확대·위치·어둡게·흐림 설정을 그대로 두고 사진만 바꾼다.
      updateStyle({
        bgType: 'photo',
        photo: st.photo ? { ...st.photo, src } : { src, scale: 100, offsetX: 0, offsetY: 0, dim: 25, blur: 0 },
      });
      notify(st.photo ? '사진만 바꿨어요 — 크기·위치·어둡게는 그대로예요' : '사진 배경을 넣었어요');
    } catch (e) {
      notify((e as Error).message);
    }
  };

  /** 어둡게 빠른 선택 — 한 번에 0·20·40% */
  const dimQuick = (dim: number) => {
    if (!st.photo) return;
    updateStyle({ photo: { ...st.photo, dim } });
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
          테마는 <b>처음 초안 잡는 용도</b>예요. 고른 뒤에 ‘글·강조’ 탭에서 직접 바꾼 글자 크기·폰트·색·정렬은
          그대로 남고, 테마를 다시 골라도 되돌아가지 않아요. (배경 사진·패턴도 그대로)
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="btn small ghost"
            data-testid="theme-reset"
            title="직접 고친 글자 설정까지 버리고 지금 테마의 처음 모양으로 되돌립니다"
            onClick={() => onApplyTheme(doc.themeId, true)}
          >
            ↺ 테마 처음 상태로 (내 수정 지우기)
          </button>
        </div>
      </Section>

      <ShapePanel
        doc={doc}
        index={index}
        selectedShapeId={selectedShapeId}
        onSelectShape={onSelectShape}
        onDeleteShape={onDeleteShape}
        updateCard={updateCard}
        updateDoc={updateDoc}
        notify={notify}
      />

      <TextElementPanel doc={doc} index={index} updateStyle={updateStyle} />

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
              { value: 'screen', label: '화면' },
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

        {mode === 'screen' && (
          <div data-testid="screen-panel">
            {/* 크로플 텍스트 화면 배경 — 다크 도트·모눈·깅엄·그라데이션 (IMG_2789) */}
            <div className="pat-chips" data-testid="screen-chips">
              <button
                type="button"
                className={`pat-chip ${screenGroup === 'all' ? 'active' : ''}`}
                data-testid="screen-kind-all"
                onClick={() => setScreenGroup('all')}
              >
                전체
              </button>
              {SCREEN_PATTERN_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`pat-chip ${screenGroup === g.id ? 'active' : ''}`}
                  data-testid={`screen-kind-${g.id}`}
                  onClick={() => setScreenGroup(g.id)}
                >
                  {g.name}
                </button>
              ))}
            </div>

            <div className="pat-grid" data-testid="screen-grid">
              {screenList.map((pat) => {
                const active = st.photo?.src === pat.src;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    className={`pat-cell ${active ? 'active' : ''}`}
                    data-testid={`screen-${pat.id}`}
                    title={pat.name}
                    onClick={() => applyPattern(pat.src)}
                  >
                    <img src={pat.thumb} alt={pat.name} loading="lazy" decoding="async" />
                  </button>
                );
              })}
            </div>

            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn primary" data-testid="screen-apply-all" onClick={() => st.photo && applyPattern(st.photo.src, 'all')}>
                이 배경을 전체 {doc.cards.length}장에
              </button>
              <button type="button" className="btn ghost" data-testid="screen-clear" onClick={() => updateStyle({ bgType: 'solid', photo: null })}>
                배경 빼기
              </button>
            </div>

            {st.photo && (
              <>
                <div className="hint" data-testid="screen-selected" style={{ marginBottom: 6 }}>
                  지금 배경: {currentScreen ? currentScreen.name : '텍스트 화면'} · 모두 {SCREEN_PATTERNS.length}종
                </div>
                <Slider label="확대" value={st.photo.scale} min={100} max={320} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, scale: v } })} />
                <Slider label="어둡게" value={st.photo.dim} min={0} max={90} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, dim: v } })} testId="screen-dim" />
              </>
            )}
            <div className="hint">글자 화면 감성 배경이에요 — 다크 도트·모눈은 흰 글씨, 크림·라벤더는 검정 글씨와 어울립니다.</div>
          </div>
        )}

        {mode === 'photo' && (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <button type="button" className="btn" data-testid="bg-photo-replace" onClick={() => fileRef.current?.click()}>
                {st.photo ? '사진 바꾸기' : '사진 올리기'}
              </button>
              {st.photo && <button type="button" className="btn ghost" data-testid="bg-photo-remove" onClick={() => updateStyle({ bgType: 'solid', photo: null })}>사진 빼기</button>}
            </div>
            {st.photo && (
              <>
                <Slider label="확대" value={st.photo.scale} min={100} max={320} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, scale: v } })} />
                <Slider label="가로 위치" value={st.photo.offsetX} min={-50} max={50} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, offsetX: v } })} />
                <Slider label="세로 위치" value={st.photo.offsetY} min={-50} max={50} suffix="%" onChange={(v) => updateStyle({ photo: { ...st.photo!, offsetY: v } })} />
                <Slider
                  label="어둡게"
                  value={st.photo.dim}
                  min={0}
                  max={90}
                  suffix="%"
                  testId="bg-photo-dim"
                  onChange={(v) => updateStyle({ photo: { ...st.photo!, dim: v } })}
                />
                <div className="row" style={{ gap: 6, marginTop: -4 }} data-testid="bg-dim-quick">
                  {[0, 20, 40, 60].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`btn small ${st.photo!.dim === d ? 'primary' : 'ghost'}`}
                      data-testid={`bg-dim-${d}`}
                      onClick={() => dimQuick(d)}
                    >
                      {d === 0 ? '원본' : `${d}%`}
                    </button>
                  ))}
                </div>
                <Slider label="흐림" value={st.photo.blur} min={0} max={14} onChange={(v) => updateStyle({ photo: { ...st.photo!, blur: v } })} />
              </>
            )}
            <div className="hint">사진 배경 위에서는 글자가 묻히지 않게 ‘어둡게’를 20~40% 정도 두는 게 좋아요. 슬라이드마다 따로 조절되고, PNG 에도 그대로 들어갑니다.</div>
          </>
        )}

        {mode === 'theme' && (
          <div className="hint">‘{theme.name}’ 테마 배경을 쓰고 있어요. 아래에서 장마다 따로 바꿀 수 있습니다.</div>
        )}
      </Section>
    </>
  );
}
