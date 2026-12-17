import { useEffect, useState } from 'react';
import type {
  BubbleShapeKind,
  BubbleSticker,
  BubbleStyle,
  BubbleTail,
  Card,
  CardPhoto,
  CardStyle,
  PhotoStickerFrame,
} from '../../types';
import {
  BUBBLE_SHAPE_HINT,
  BUBBLE_SHAPE_LABEL,
  BUBBLE_SHAPES,
  BUBBLE_STYLE_LABEL,
  BUBBLE_STYLES,
  BUBBLE_TAIL_LABEL,
  BUBBLE_TAILS,
  DEFAULT_BUBBLE_SHAPE,
  PHOTO_FRAME_HINT,
  PHOTO_FRAME_LABEL,
  PHOTO_FRAMES,
  PHOTO_ROTATION_MAX,
  PHOTO_WIDTH_MAX,
  PHOTO_WIDTH_MIN,
} from '../../types';
import { BUBBLE_PALETTE, bubbleSwatch } from '../../layout';
import { FONTS, availableWeights, nearestWeight } from '../../fonts';
import { readImageFile } from '../../images';
import { Section, Slider, Segmented, ColorField } from '../ui';
import { BubbleThumb } from '../BubbleThumb';

/** 말풍선 위치 프리셋 — 캔버스 대비 %(말풍선 중심) */
const POS_PRESETS: Array<{ id: string; label: string; x: number; y: number }> = [
  { id: 'top-left', label: '왼쪽 위', x: 20, y: 15 },
  { id: 'top-center', label: '가운데 위', x: 50, y: 14 },
  { id: 'top-right', label: '오른쪽 위', x: 80, y: 15 },
  { id: 'mid-left', label: '왼쪽', x: 22, y: 50 },
  { id: 'mid-center', label: '가운데', x: 50, y: 50 },
  { id: 'mid-right', label: '오른쪽', x: 78, y: 50 },
  { id: 'bottom-left', label: '왼쪽 아래', x: 22, y: 84 },
  { id: 'bottom-center', label: '가운데 아래', x: 50, y: 85 },
  { id: 'bottom-right', label: '오른쪽 아래', x: 78, y: 84 },
];

const WEIGHT_LABEL: Record<number, string> = { 300: '라이트', 400: '보통', 500: '미디엄', 700: '볼드', 800: '엑스트라' };

/** 새 사진 스티커 기본값 — 카드 가운데에 살짝 기울여 얹는다 */
export function newPhoto(over: Partial<CardPhoto> = {}): CardPhoto {
  return {
    id: `p_${Math.random().toString(36).slice(2, 8)}`,
    src: '',
    x: 50,
    y: 50,
    width: 0.36,
    rotation: -2.5,
    frame: 'rounded',
    ...over,
  };
}

export function newSticker(over: Partial<BubbleSticker> = {}): BubbleSticker {
  return {
    id: `s_${Math.random().toString(36).slice(2, 8)}`,
    text: '여기!',
    x: 50,
    y: 16,
    size: 46,
    style: 'white',
    shape: DEFAULT_BUBBLE_SHAPE,
    tail: 'bottom',
    rotate: 0,
    weight: 700,
    font: 'Pretendard',
    ...over,
  };
}

export function StickerPanel({
  card,
  style,
  updateCard,
  notify,
  mode,
  onModeChange,
}: {
  card: Card;
  style: CardStyle;
  updateCard: (patch: Partial<Card>) => void;
  notify: (msg: string) => void;
  /** 위쪽 전환(💬 말풍선 / 📷 사진 올리기) — 다른 탭에서 바로 사진으로 보낼 수 있게 상위가 갖는다 */
  mode: 'bubble' | 'photo';
  onModeChange: (mode: 'bubble' | 'photo') => void;
}) {
  const stickers = card.stickers ?? [];
  const photos = card.photos ?? [];
  const [selId, setSelId] = useState<string | null>(stickers[0]?.id ?? null);
  const [selPhotoId, setSelPhotoId] = useState<string | null>(photos[0]?.id ?? null);

  // 카드를 바꾸거나 스티커가 지워지면 선택을 다시 잡는다
  useEffect(() => {
    if (!stickers.length) {
      if (selId !== null) setSelId(null);
      return;
    }
    if (!selId || !stickers.some((s) => s.id === selId)) setSelId(stickers[0].id);
  }, [card.id, stickers, selId]);

  useEffect(() => {
    if (!photos.length) {
      if (selPhotoId !== null) setSelPhotoId(null);
      return;
    }
    if (!selPhotoId || !photos.some((p) => p.id === selPhotoId)) setSelPhotoId(photos[0].id);
  }, [card.id, photos, selPhotoId]);

  const sel = stickers.find((s) => s.id === selId) ?? null;
  const selPhoto = photos.find((p) => p.id === selPhotoId) ?? null;
  const curShape: BubbleShapeKind = sel?.shape ?? DEFAULT_BUBBLE_SHAPE;

  const patch = (p: Partial<BubbleSticker>) => {
    if (!sel) return;
    updateCard({ stickers: stickers.map((s) => (s.id === sel.id ? { ...s, ...p } : s)) });
  };

  const add = (over: Partial<BubbleSticker> = {}) => {
    const made = newSticker(over);
    updateCard({ stickers: [...stickers, made] });
    setSelId(made.id);
    notify('말풍선을 붙였어요 — 글자를 고치고 위치를 옮겨보세요');
  };

  const remove = () => {
    if (!sel) return;
    const next = stickers.filter((s) => s.id !== sel.id);
    updateCard({ stickers: next });
    setSelId(next[0]?.id ?? null);
    notify('말풍선을 지웠어요');
  };

  const copy = () => {
    if (!sel) return;
    const made = { ...sel, id: `s_${Math.random().toString(36).slice(2, 8)}`, y: Math.min(96, sel.y + 8) };
    updateCard({ stickers: [...stickers, made] });
    setSelId(made.id);
  };

  const patchPhoto = (p: Partial<CardPhoto>) => {
    if (!selPhoto) return;
    updateCard({ photos: photos.map((x) => (x.id === selPhoto.id ? { ...x, ...p } : x)) });
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const picked = Array.from(files).slice(0, 6);
    const made: CardPhoto[] = [];
    for (const file of picked) {
      try {
        const src = await readImageFile(file, 1600, true);
        made.push(
          newPhoto({
            src,
            y: 50 + (made.length % 3) * 4,
            rotation: made.length % 2 === 0 ? -2.5 : 2.5,
          }),
        );
      } catch {
        notify('사진을 읽지 못했어요 — 다른 파일로 해 주세요');
      }
    }
    if (!made.length) return;
    updateCard({ photos: [...photos, ...made] });
    setSelPhotoId(made[0].id);
    notify(
      made.length === 1
        ? '사진을 카드 위에 얹었어요 — 미리보기에서 끌어 옮겨보세요'
        : `사진 ${made.length}장을 카드 위에 얹었어요`,
    );
  };

  const removePhoto = () => {
    if (!selPhoto) return;
    const next = photos.filter((p) => p.id !== selPhoto.id);
    updateCard({ photos: next });
    setSelPhotoId(next[0]?.id ?? null);
    notify('사진을 지웠어요');
  };

  const fontOptions = FONTS.map((f) => (
    <option key={f.key} value={f.family}>
      {f.label}
    </option>
  ));

  return (
    <>
      <Section
        title="무엇을 얹을까요?"
        action={
          <span className="hint" data-testid="sticker-summary">
            말풍선 {stickers.length} · 사진 {photos.length}
          </span>
        }
      >
        <Segmented<'bubble' | 'photo'>
          value={mode}
          onChange={onModeChange}
          testId="sticker-mode"
          options={[
            { value: 'bubble', label: '💬 말풍선' },
            { value: 'photo', label: '📷 사진 올리기' },
          ]}
        />
        <div className="hint" style={{ marginTop: 8 }}>
          {mode === 'bubble'
            ? '카드 위에 붙이는 꼬리 달린 말풍선이에요. 미리보기에서 말풍선을 손가락으로 끌어 옮길 수 있어요.'
            : '블로그 본문 캡처·인스타 화면·사진을 카드 위에 얹어요. 카드 배경을 바꾸지 않고 사진만 스티커처럼 붙습니다.'}
        </div>
      </Section>

      {mode === 'bubble' ? (
        <>
          <Section
            title="💬 말풍선 스티커"
            action={
              <button type="button" className="btn small" data-testid="sticker-add" onClick={() => add()}>
                + 말풍선
              </button>
            }
          >
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn small ghost" data-testid="sticker-add-big" onClick={() => add({ size: 68, y: 50, style: 'lime', shape: 'comic' })}>
                크게 붙이기
              </button>
              <button
                type="button"
                className="btn small ghost"
                data-testid="sticker-add-shout"
                onClick={() => add({ size: 52, style: 'yellow', shape: 'burst', tail: 'bottom-left', rotate: -4 })}
              >
                만화 외침
              </button>
              <button type="button" className="btn small ghost" data-testid="sticker-add-dark" onClick={() => add({ size: 38, style: 'black', tail: 'bottom-left', rotate: -6, shape: 'comic' })}>
                검정 + 살짝 기울여
              </button>
            </div>

            {stickers.length === 0 ? (
              <div className="hint" style={{ marginTop: 10 }} data-testid="sticker-empty">
                아직 말풍선이 없어요. ‘+ 말풍선’을 누르면 이 장 위에 하나 붙습니다.
              </div>
            ) : (
              <div className="sticker-list" data-testid="sticker-list">
                {stickers.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sticker-chip ${s.id === selId ? 'active' : ''}`}
                    data-testid={`sticker-item-${i}`}
                    onClick={() => setSelId(s.id)}
                  >
                    <span
                      className="sticker-dot"
                      style={{ background: bubbleSwatch(BUBBLE_PALETTE[s.style] ?? BUBBLE_PALETTE.white) }}
                      aria-hidden="true"
                    />
                    <span className="sticker-chip-text">{(s.text || '(빈 말풍선)').split('\n')[0]}</span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          {sel && (
            <Section title="선택한 말풍선" action={<span className="hint" data-testid="sticker-count">{stickers.length}개</span>}>
              <div className="field">
                <div className="field-label">
                  <span>말풍선 글자</span>
                  <span className="hint">줄바꿈 가능</span>
                </div>
                <textarea
                  data-testid="sticker-text"
                  rows={2}
                  value={sel.text}
                  placeholder="말풍선에 넣을 문구"
                  onChange={(e) => patch({ text: e.target.value })}
                />
              </div>

              <div className="field">
                <div className="field-label">
                  <span>위치</span>
                  <span className="hint">프리셋 → 미세조정</span>
                </div>
                <div className="pos-grid wide" data-testid="sticker-pos-grid">
                  {POS_PRESETS.map((p) => {
                    const active = Math.abs(sel.x - p.x) < 1.5 && Math.abs(sel.y - p.y) < 1.5;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={active ? 'active' : ''}
                        aria-label={p.label}
                        data-testid={`sticker-pos-${p.id}`}
                        onClick={() => patch({ x: p.x, y: p.y })}
                      />
                    );
                  })}
                </div>
              </div>
              <Slider label="가로 위치" value={sel.x} min={0} max={100} suffix="%" onChange={(v) => patch({ x: v })} />
              <Slider label="세로 위치" value={sel.y} min={0} max={100} suffix="%" onChange={(v) => patch({ y: v })} />
              <div className="row" style={{ gap: 6, marginTop: -4 }}>
                <button type="button" className="btn small ghost" data-testid="sticker-nudge-left" onClick={() => patch({ x: Math.max(0, sel.x - 2) })}>
                  ← 조금
                </button>
                <button type="button" className="btn small ghost" data-testid="sticker-nudge-right" onClick={() => patch({ x: Math.min(100, sel.x + 2) })}>
                  조금 →
                </button>
                <button type="button" className="btn small ghost" data-testid="sticker-nudge-up" onClick={() => patch({ y: Math.max(0, sel.y - 2) })}>
                  ↑ 위로
                </button>
                <button type="button" className="btn small ghost" data-testid="sticker-nudge-down" onClick={() => patch({ y: Math.min(100, sel.y + 2) })}>
                  ↓ 아래로
                </button>
              </div>

              <Slider label="말풍선 크기" value={sel.size} min={18} max={96} suffix="px" onChange={(v) => patch({ size: v })} />
              <Slider label="기울기" value={sel.rotate} min={-24} max={24} suffix="°" onChange={(v) => patch({ rotate: v })} />

              <div className="field">
                <div className="field-label">
                  <span>말풍선 디자인</span>
                  <b data-testid="sticker-shape-current">{BUBBLE_SHAPE_LABEL[curShape]}</b>
                </div>
                <div className="shape-grid" data-testid="sticker-shape-grid">
                  {BUBBLE_SHAPES.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`shape-btn ${curShape === k ? 'active' : ''}`}
                      data-testid={`sticker-shape-${k}`}
                      aria-label={BUBBLE_SHAPE_LABEL[k]}
                      title={BUBBLE_SHAPE_LABEL[k]}
                      onClick={() => patch({ shape: k as BubbleShapeKind })}
                    >
                      <BubbleThumb kind={k} />
                      <span>{BUBBLE_SHAPE_LABEL[k]}</span>
                    </button>
                  ))}
                </div>
                <div className="hint" style={{ marginTop: 6 }} data-testid="sticker-shape-hint">
                  {BUBBLE_SHAPE_HINT[curShape]}
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span>말풍선 색</span>
                  <b data-testid="sticker-style-current">{BUBBLE_STYLE_LABEL[sel.style]}</b>
                </div>
                <div className="swatches">
                  {BUBBLE_STYLES.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`swatch ${sel.style === id ? 'active' : ''}`}
                      data-testid={`sticker-style-${id}`}
                      aria-label={BUBBLE_STYLE_LABEL[id]}
                      title={BUBBLE_STYLE_LABEL[id]}
                      style={{ background: bubbleSwatch(BUBBLE_PALETTE[id]), color: BUBBLE_PALETTE[id].text }}
                      onClick={() => patch({ style: id as BubbleStyle })}
                    >
                      가
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span>꼬리 방향</span>
                  <b data-testid="sticker-tail-current">{BUBBLE_TAIL_LABEL[sel.tail]}</b>
                </div>
                <div className="seg-wrap">
                  <Segmented<BubbleTail>
                    value={sel.tail}
                    onChange={(v) => patch({ tail: v })}
                    options={BUBBLE_TAILS.map((t) => ({ value: t, label: BUBBLE_TAIL_LABEL[t] }))}
                  />
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span>말풍선 글꼴</span>
                </div>
                <select
                  data-testid="sticker-font"
                  value={sel.font ?? 'Pretendard'}
                  onChange={(e) => {
                    const family = e.target.value;
                    patch({ font: family, weight: nearestWeight(family, sel.weight ?? 700) });
                  }}
                >
                  {fontOptions}
                </select>
              </div>
              <div className="field">
                <div className="field-label">
                  <span>글자 굵기</span>
                </div>
                <div className="seg">
                  {availableWeights(sel.font ?? 'Pretendard').map((w) => (
                    <button
                      key={w}
                      type="button"
                      className={nearestWeight(sel.font ?? 'Pretendard', sel.weight ?? 700) === w ? 'active' : ''}
                      onClick={() => patch({ weight: w })}
                    >
                      {WEIGHT_LABEL[w] ?? w}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hint" style={{ marginBottom: 8 }}>
                말풍선 글자는 카드 제목·본문 스타일과 따로 움직여요(외곽선은 그리지 않음).
              </div>

              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="btn small ghost" data-testid="sticker-copy" onClick={copy}>
                  ⧉ 복사
                </button>
                <button type="button" className="btn small danger" data-testid="sticker-delete" onClick={remove}>
                  🗑 말풍선 삭제
                </button>
              </div>
            </Section>
          )}

          <Section title="참고" action={<span className="hint">자막 레시피에 붙이기</span>}>
            <div className="hint">
              {style.subTagStyle && style.subTagStyle !== 'none'
                ? '지금 장에는 서브 태그도 켜져 있어요. 태그는 제목 위에, 말풍선은 원하는 자리에 따로 붙습니다.'
                : '‘캡컷 자막 스타일’에서 제목 효과를 먼저 입히고, 말풍선으로 손글씨 포인트를 더하면 레시피처럼 됩니다.'}
            </div>
          </Section>
        </>
      ) : (
        <>
          <Section
            title="📷 사진·캡처 올리기"
            action={<span className="hint" data-testid="photo-count">{photos.length}장</span>}
          >
            <label className="btn block" data-testid="photo-add">
              📷 사진 추가 (여러 장 한 번에)
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                data-testid="photo-add-input"
                onChange={(e) => {
                  void addPhotos(e.target.files);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            <div className="hint" style={{ marginTop: 8 }}>
              카드 배경이 아니라 <b>카드 위에 얹는 사진</b>이에요. 본문 캡처는 폭 <b>90%</b>까지 크게 붙일 수 있어요.
            </div>

            {photos.length === 0 ? (
              <div className="hint" style={{ marginTop: 10 }} data-testid="photo-empty">
                아직 사진이 없어요. ‘사진 추가’로 블로그 본문 캡처나 사진을 올려 보세요.
              </div>
            ) : (
              <div className="photo-list" data-testid="photo-list">
                {photos.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`photo-chip ${p.id === selPhotoId ? 'active' : ''}`}
                    data-testid={`photo-item-${i}`}
                    onClick={() => setSelPhotoId(p.id)}
                    title={`사진 ${i + 1}`}
                  >
                    <img src={p.src} alt="" data-testid={`photo-thumb-${i}`} />
                    <span>{i + 1}</span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          {selPhoto && (
            <Section
              title="선택한 사진"
              action={<span className="hint">미리보기에서 끌어 옮겨도 돼요</span>}
            >
              <img
                className="photo-preview"
                src={selPhoto.src}
                alt=""
                data-testid="photo-preview"
              />

              <div className="field">
                <div className="field-label">
                  <span>테두리</span>
                  <b data-testid="photo-frame-current">{PHOTO_FRAME_LABEL[selPhoto.frame]}</b>
                </div>
                <Segmented<PhotoStickerFrame>
                  value={selPhoto.frame}
                  onChange={(v) => patchPhoto({ frame: v })}
                  testId="photo-frame"
                  options={PHOTO_FRAMES.map((f) => ({ value: f, label: PHOTO_FRAME_LABEL[f] }))}
                />
                <div className="hint" style={{ marginTop: 6 }} data-testid="photo-frame-hint">
                  {PHOTO_FRAME_HINT[selPhoto.frame]}
                </div>
              </div>
              {(selPhoto.frame === 'dashed' || selPhoto.frame === 'rounded') && (
                <ColorField
                  label="프레임 테두리 색"
                  testId="photo-frame-color"
                  value={selPhoto.frameColor ?? '#FFFFFF'}
                  onChange={(v) => patchPhoto({ frameColor: v })}
                />
              )}

              <Slider
                label="사진 크기"
                value={Math.round(selPhoto.width * 100)}
                min={Math.round(PHOTO_WIDTH_MIN * 100)}
                max={Math.round(PHOTO_WIDTH_MAX * 100)}
                suffix="%"
                testId="photo-size"
                onChange={(v) => patchPhoto({ width: v / 100 })}
              />
              <Slider
                label="기울기"
                value={selPhoto.rotation}
                min={-PHOTO_ROTATION_MAX}
                max={PHOTO_ROTATION_MAX}
                suffix="°"
                testId="photo-rotation"
                onChange={(v) => patchPhoto({ rotation: v })}
              />
              <Slider
                label="어둡게"
                value={selPhoto.dim ?? 0}
                min={0}
                max={90}
                suffix="%"
                testId="photo-dim"
                onChange={(v) => patchPhoto({ dim: v })}
              />
              <div className="row" style={{ gap: 6, marginTop: -4 }} data-testid="photo-dim-quick">
                {[0, 30, 60].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`btn small ${(selPhoto.dim ?? 0) === d ? 'primary' : 'ghost'}`}
                    data-testid={`photo-dim-${d}`}
                    onClick={() => patchPhoto({ dim: d })}
                  >
                    {d === 0 ? '원본' : `${d}%`}
                  </button>
                ))}
              </div>
              <div className="hint" style={{ marginTop: -2 }}>
                카드 위 사진만 어둡게 — 글자를 사진 위에 얹을 때 써요. 배경 사진 어둡게는 🎨 테마 탭 → 배경에 있어요.
              </div>

              <div className="field">
                <div className="field-label">
                  <span>위치</span>
                  <span className="hint">프리셋 → 미세조정</span>
                </div>
                <div className="pos-grid wide" data-testid="photo-pos-grid">
                  {POS_PRESETS.map((p) => {
                    const active = Math.abs(selPhoto.x - p.x) < 1.5 && Math.abs(selPhoto.y - p.y) < 1.5;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={active ? 'active' : ''}
                        aria-label={p.label}
                        data-testid={`photo-pos-${p.id}`}
                        onClick={() => patchPhoto({ x: p.x, y: p.y })}
                      />
                    );
                  })}
                </div>
              </div>
              <Slider
                label="가로 위치"
                value={selPhoto.x}
                min={0}
                max={100}
                suffix="%"
                testId="photo-x"
                onChange={(v) => patchPhoto({ x: v })}
              />
              <Slider
                label="세로 위치"
                value={selPhoto.y}
                min={0}
                max={100}
                suffix="%"
                testId="photo-y"
                onChange={(v) => patchPhoto({ y: v })}
              />
              <div className="row" style={{ gap: 6, marginTop: -4 }}>
                <button type="button" className="btn small ghost" data-testid="photo-nudge-left" onClick={() => patchPhoto({ x: Math.max(0, selPhoto.x - 2) })}>
                  ← 조금
                </button>
                <button type="button" className="btn small ghost" data-testid="photo-nudge-right" onClick={() => patchPhoto({ x: Math.min(100, selPhoto.x + 2) })}>
                  조금 →
                </button>
                <button type="button" className="btn small ghost" data-testid="photo-nudge-up" onClick={() => patchPhoto({ y: Math.max(0, selPhoto.y - 2) })}>
                  ↑ 위로
                </button>
                <button type="button" className="btn small ghost" data-testid="photo-nudge-down" onClick={() => patchPhoto({ y: Math.min(100, selPhoto.y + 2) })}>
                  ↓ 아래로
                </button>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn small ghost"
                  data-testid="photo-reset"
                  onClick={() => patchPhoto({ x: 50, y: 50, rotation: 0, width: 0.36 })}
                >
                  ↺ 가운데 · 크기 초기화
                </button>
                <button type="button" className="btn small danger" data-testid="photo-delete" onClick={removePhoto}>
                  🗑 사진 삭제
                </button>
              </div>
            </Section>
          )}
        </>
      )}
    </>
  );
}
