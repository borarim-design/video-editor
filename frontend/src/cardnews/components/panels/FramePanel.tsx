import type { Card, CardPhoto, Doc } from '../../types';
import { RATIOS, RATIO_LABEL, RATIO_H, safeGuide } from '../../layout';
import { Section, Slider, Toggle, PositionGrid, Segmented } from '../ui';
import { readImageFile } from '../../images';

export function FramePanel({
  doc,
  updateDoc,
  card,
  updateCard,
  onExport,
  onCopy,
  busy,
}: {
  doc: Doc;
  updateDoc: (patch: Partial<Doc>) => void;
  card: Card;
  updateCard: (patch: Partial<Card>) => void;
  onExport: (kind: 'current' | 'zip' | 'seq' | 'open') => void;
  onCopy: () => void;
  busy: string | null;
}) {
  const guide = safeGuide(doc.ratio);
  const widgets = doc.widgets ?? { viewfinder: false, dateCard: false, placeCard: false };
  const setW = (patch: Partial<typeof widgets>) => updateDoc({ widgets: { ...widgets, ...patch } });
  const photos = card.photos ?? [];
  const setPhotos = (next: CardPhoto[]) => updateCard({ photos: next });
  const addPhoto = async (file: File | null) => {
    if (!file) return;
    const src = await readImageFile(file, 1400);
    const index = photos.length;
    setPhotos([
      ...photos,
      {
        id: `p_${Math.random().toString(36).slice(2, 8)}`,
        src,
        x: 50,
        y: 46 + (index % 3) * 6,
        width: 0.28,
        rotation: index % 2 === 0 ? -3 : 3,
        frame: 'polaroid',
      },
    ]);
  };
  return (
    <>
      <Section title="비율">
        <div className="field">
          <Segmented<'4:5' | '1:1' | '9:16'>
            value={doc.ratio}
            onChange={(v) => updateDoc({ ratio: v })}
            options={RATIOS.map((r) => ({ value: r, label: r }))}
          />
        </div>
        <div className="hint">
          {RATIO_LABEL[doc.ratio]} · 인스타 피드 기본은 <b>4:5</b>, 릴스·스토리는 9:16.
        </div>
      </Section>

      <Section title="안전 영역 가이드">
        <Toggle
          label="가이드 표시"
          hint="미리보기에만 보이고 PNG 에는 들어가지 않습니다"
          checked={doc.showGuides}
          onChange={(v) => updateDoc({ showGuides: v })}
        />
        <div className="legend">
          {guide.areas.map((a) => (
            <span key={a.label}>
              <i style={{ background: '#ff2b64' }} />
              {a.label}
            </span>
          ))}
        </div>
      </Section>

      <Section title="워터마크 (@계정)">
        <Toggle label="모든 장에 표시" checked={doc.watermark.on} onChange={(v) => updateDoc({ watermark: { ...doc.watermark, on: v } })} />
        {doc.watermark.on && (
          <>
            <div className="field">
              <div className="field-label">
                <span>계정명</span>
              </div>
              <input
                type="text"
                data-testid="watermark-input"
                value={doc.watermark.text}
                onChange={(e) => updateDoc({ watermark: { ...doc.watermark, text: e.target.value } })}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <span>위치</span>
              </div>
              <PositionGrid value={doc.watermark.position} onChange={(v) => updateDoc({ watermark: { ...doc.watermark, position: v } })} />
            </div>
            <Slider label="크기" value={doc.watermark.size} min={16} max={56} suffix="px" onChange={(v) => updateDoc({ watermark: { ...doc.watermark, size: v } })} />
            <Slider
              label="불투명도"
              value={Math.round(doc.watermark.opacity * 100)}
              min={10}
              max={100}
              suffix="%"
              onChange={(v) => updateDoc({ watermark: { ...doc.watermark, opacity: v / 100 } })}
            />
          </>
        )}
      </Section>

      <Section title="페이지 번호 (1/N)">
        <Toggle label="모든 장에 표시" checked={doc.pageNumber.on} onChange={(v) => updateDoc({ pageNumber: { ...doc.pageNumber, on: v } })} />
        {doc.pageNumber.on && (
          <>
            <div className="field">
              <div className="field-label">
                <span>스타일</span>
              </div>
              <Segmented<'plain' | 'pill'>
                value={doc.pageNumber.style}
                onChange={(v) => updateDoc({ pageNumber: { ...doc.pageNumber, style: v } })}
                options={[
                  { value: 'plain', label: '숫자만' },
                  { value: 'pill', label: '알약 배지' },
                ]}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <span>위치</span>
              </div>
              <PositionGrid value={doc.pageNumber.position} onChange={(v) => updateDoc({ pageNumber: { ...doc.pageNumber, position: v } })} />
            </div>
            <Slider label="크기" value={doc.pageNumber.size} min={16} max={56} suffix="px" onChange={(v) => updateDoc({ pageNumber: { ...doc.pageNumber, size: v } })} />
          </>
        )}
      </Section>

      <Section title="감성 위젯">
        <div className="hint" style={{ marginBottom: 8 }}>
          사진 앱 화면 같은 오버레이 — 미리보기와 PNG 에 똑같이 들어갑니다.
        </div>
        <Toggle
          label="카메라 뷰파인더"
          hint="눈금 그리드 · 상하단 카메라 바 · 셔터"
          checked={widgets.viewfinder}
          onChange={(v) => setW({ viewfinder: v })}
        />
        <Toggle
          label="날짜 스탬프 카드"
          hint="오늘 날짜가 찍힌 종이 카드"
          checked={widgets.dateCard}
          onChange={(v) => setW({ dateCard: v })}
        />
        <Toggle
          label="여행 장소 카드"
          hint="장소명 · 별점 · 영업 상태 카드"
          checked={widgets.placeCard}
          onChange={(v) => setW({ placeCard: v })}
        />
      </Section>

      <Section title="사진 스티커 (PiP)">
        <div className="sheet-actions">
          <label className="btn block" data-testid="photo-sticker-add">
            📷 사진 추가
            <input
              type="file"
              accept="image/*"
              data-testid="photo-sticker-input"
              hidden
              onChange={(e) => {
                void addPhoto(e.target.files?.[0] ?? null);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </div>
        {photos.length === 0 ? (
          <div className="hint" style={{ marginTop: 8 }}>
            폴라로이드 · 점선 테두리로 사진을 카드 위에 붙일 수 있어요.
          </div>
        ) : (
          photos.map((p, i) => (
            <div key={p.id} className="field" data-testid={`photo-sticker-${i}`} style={{ marginTop: 10 }}>
              <div className="field-label">
                <span>사진 {i + 1}</span>
                <button
                  type="button"
                  className="btn ghost sm"
                  data-testid={`photo-sticker-delete-${i}`}
                  onClick={() => setPhotos(photos.filter((x) => x.id !== p.id))}
                >
                  삭제
                </button>
              </div>
              <img
                src={p.src}
                alt=""
                style={{ width: '100%', maxHeight: 90, objectFit: 'contain', borderRadius: 8, background: '#0f1116' }}
              />
              <Segmented<'polaroid' | 'dashed' | 'rounded' | 'none'>
                value={p.frame}
                onChange={(v) => setPhotos(photos.map((x) => (x.id === p.id ? { ...x, frame: v } : x)))}
                options={[
                  { value: 'polaroid', label: '폴라로이드' },
                  { value: 'dashed', label: '점선' },
                  { value: 'rounded', label: '둥근' },
                  { value: 'none', label: '없음' },
                ]}
              />
              <Slider
                label="크기"
                value={Math.round(p.width * 100)}
                min={12}
                max={72}
                suffix="%"
                onChange={(v) => setPhotos(photos.map((x) => (x.id === p.id ? { ...x, width: v / 100 } : x)))}
              />
              <Slider
                label="기울기"
                value={p.rotation}
                min={-24}
                max={24}
                suffix="°"
                onChange={(v) => setPhotos(photos.map((x) => (x.id === p.id ? { ...x, rotation: v } : x)))}
              />
            </div>
          ))
        )}
      </Section>

      <Section title="내보내기">
        <div className="hint" style={{ marginBottom: 10 }}>
          {RATIO_LABEL[doc.ratio]} · 화면 미리보기와 같은 렌더러로 그려 픽셀이 일치합니다.
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn copy-btn block" data-testid="copy-image-frame" onClick={onCopy} disabled={!!busy}>
            {busy === 'copy' ? <span className="spinner" /> : '📋'} 현재 장 이미지 복사 (블로그 붙여넣기)
          </button>
          <button type="button" className="btn primary block" data-testid="export-current" onClick={() => onExport('current')} disabled={!!busy}>
            {busy === 'current' ? <span className="spinner" /> : '🖼'} 현재 장 PNG 저장
          </button>
          <button type="button" className="btn block" data-testid="export-zip" onClick={() => onExport('zip')} disabled={!!busy}>
            {busy === 'zip' ? <span className="spinner" /> : '🗂'} 전체 {doc.cards.length}장 ZIP 저장
          </button>
          <button type="button" className="btn ghost block" data-testid="export-seq" onClick={() => onExport('seq')} disabled={!!busy}>
            {busy === 'seq' ? <span className="spinner" /> : '⬇️'} 전체 개별 PNG (순차)
          </button>
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          iPhone 에서 ZIP 이 열리지 않으면 ‘전체 개별 PNG’를 쓰거나, PNG 를 길게 눌러 ‘사진에 저장’ 하세요.
        </div>
      </Section>

      <div className="hint" style={{ marginTop: 4 }}>
        내보내기 해상도 1080×{RATIO_H[doc.ratio]}px · 자동저장됨
      </div>
    </>
  );
}
