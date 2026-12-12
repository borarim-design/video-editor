import { useCallback, useEffect, useRef, useState } from 'react';
import './styles.css';
import { ensureFontsLoaded } from '../design-kit/fonts';
import type { Card, CardLayoutPreset, CardStyle, Doc } from './types';
import { applyTheme, defaultDoc, emptyCard, loadDoc, moveCard, saveDoc, uid } from './doc';
import { getTheme, styleFromTheme } from './themes';
import { applyRecommendedLayouts, generateCards, recommendLayout } from './autogen';
import { LAYOUT_PRESET_LABEL, RATIO_H } from './layout';
import {
  ClipboardCopyError,
  clipboardSupported,
  copyCardToClipboard,
  downloadBlob,
  exportAllSequential,
  exportAllZip,
  exportCardBlob,
  exportFileName,
  openBlobInNewTab,
} from './export';
import { Preview } from './components/Preview';
import { Thumbs } from './components/Thumbs';
import { ExportSheet } from './components/ExportSheet';
import { AutoPanel } from './components/panels/AutoPanel';
import { ThemePanel } from './components/panels/ThemePanel';
import { TextPanel } from './components/panels/TextPanel';
import { StickerPanel } from './components/panels/StickerPanel';
import { FramePanel } from './components/panels/FramePanel';

type Tab = 'auto' | 'design' | 'text' | 'sticker' | 'frame';

const TABS: Array<{ id: Tab; ico: string; label: string }> = [
  { id: 'auto', ico: '✨', label: '자동생성' },
  { id: 'design', ico: '🎨', label: '테마' },
  { id: 'text', ico: '✍️', label: '글·강조' },
  { id: 'sticker', ico: '💬', label: '말풍선·사진' },
  { id: 'frame', ico: '📐', label: '비율' },
];

const ROLE_LABEL: Record<Card['role'], string> = { cover: '표지', body: '본문', ending: '엔딩' };

export default function App() {
  const [doc, setDoc] = useState<Doc>(() => loadDoc() ?? defaultDoc());
  const [currentId, setCurrentId] = useState<string>(() => doc.cards[0].id);
  const [tab, setTab] = useState<Tab>('auto');
  const [stickerMode, setStickerMode] = useState<'bubble' | 'photo'>('bubble');
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const storageWarned = useRef(false);

  const index = Math.max(
    0,
    doc.cards.findIndex((c) => c.id === currentId),
  );
  const card = doc.cards[index] ?? doc.cards[0];

  const notify = useCallback((msg: string, ms = 2400) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  useEffect(() => {
    // 화면(CSS)도 같은 폰트를 쓰도록 핵심 폰트를 한 번 올린다.
    void ensureFontsLoaded();
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (saveDoc(doc)) {
        storageWarned.current = false;
        return;
      }
      // 사진을 많이·크게 얹으면 브라우저 저장 공간을 넘길 수 있다 — 모르고 날리지 않게 한 번 알린다.
      if (!storageWarned.current) {
        storageWarned.current = true;
        notify('사진이 커서 자동저장 공간이 부족해요 — 큰 사진은 줄여서 올리거나 PNG 로 먼저 저장해 주세요', 6000);
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [doc, notify]);

  const updateDoc = useCallback((patch: Partial<Doc>) => setDoc((d) => ({ ...d, ...patch })), []);

  const updateCard = useCallback(
    (patch: Partial<Card>) =>
      setDoc((d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? { ...c, ...patch } : c)) })),
    [card.id],
  );

  const updateStyle = useCallback(
    (patch: Partial<CardStyle>) =>
      setDoc((d) => ({
        ...d,
        cards: d.cards.map((c) => (c.id === card.id ? { ...c, style: { ...c.style, ...patch } } : c)),
      })),
    [card.id],
  );

  /** 미리보기에서 말풍선을 끌어 옮길 때 — %(중심) 좌표로 받는다 */
  const onStickerMove = useCallback(
    (id: string, x: number, y: number) =>
      setDoc((d) => ({
        ...d,
        cards: d.cards.map((c) =>
          c.id === card.id
            ? {
                ...c,
                stickers: (c.stickers ?? []).map((s) =>
                  s.id === id ? { ...s, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : s,
                ),
              }
            : c,
        ),
      })),
    [card.id],
  );

  /** 미리보기에서 사진 스티커를 끌어 옮길 때 — %(중심) 좌표로 받는다 */
  const onPhotoMove = useCallback(
    (id: string, x: number, y: number) =>
      setDoc((d) => ({
        ...d,
        cards: d.cards.map((c) =>
          c.id === card.id
            ? {
                ...c,
                photos: (c.photos ?? []).map((p) =>
                  p.id === id ? { ...p, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : p,
                ),
              }
            : c,
        ),
      })),
    [card.id],
  );

  const onApplyTheme = useCallback(
    (themeId: string) => {
      setDoc((d) => applyTheme(d, themeId));
      notify(`‘${getTheme(themeId).name}’ 테마를 전체 장에 적용했어요`);
    },
    [notify],
  );

  const onGenerate = useCallback(
    (text: string) => {
      const cards = generateCards(text, styleFromTheme(doc.themeId), { autoLayout: doc.autoLayout });
      if (!cards.length) {
        notify('글이 비어 있어 카드를 만들지 못했어요');
        return;
      }
      setDoc((d) => ({ ...d, cards }));
      setCurrentId(cards[0].id);
      notify(
        doc.autoLayout
          ? `${cards.length}장 카드뉴스를 만들고 배치도 추천했어요`
          : `${cards.length}장 카드뉴스를 만들었어요`,
      );
    },
    [doc.themeId, doc.autoLayout, notify],
  );

  const onPickLayout = useCallback(
    (layout: CardLayoutPreset) => {
      updateStyle({ layout });
      notify(`‘${LAYOUT_PRESET_LABEL[layout]}’ 배치로 바꿨어요`);
    },
    [notify, updateStyle],
  );

  const onApplyLayout = useCallback(() => {
    setDoc((d) => {
      const i = d.cards.findIndex((c) => c.id === card.id);
      if (i < 0) return d;
      const layout = recommendLayout(d.cards[i], i, d.cards.length).layout;
      return {
        ...d,
        cards: d.cards.map((c) => (c.id === card.id ? { ...c, style: { ...c.style, layout } } : c)),
      };
    });
    notify('이 장에 추천 배치를 적용했어요');
  }, [card.id, notify]);

  const onApplyAllLayouts = useCallback(() => {
    setDoc((d) => ({ ...d, cards: applyRecommendedLayouts(d.cards) }));
    notify('전체 장에 글에 맞는 배치를 골라 넣었어요');
  }, [notify]);

  const onCardOp = useCallback(
    (op: 'add' | 'duplicate' | 'delete' | 'up' | 'down') => {
      setDoc((d) => {
        const i = d.cards.findIndex((c) => c.id === card.id);
        if (i < 0) return d;
        if (op === 'delete') {
          if (d.cards.length <= 1) {
            notify('카드가 한 장뿐이라 삭제할 수 없어요');
            return d;
          }
          const cards = d.cards.filter((_, k) => k !== i);
          const next = cards[Math.min(i, cards.length - 1)];
          setCurrentId(next.id);
          return { ...d, cards };
        }
        if (op === 'duplicate') {
          const src = d.cards[i];
          const copy: Card = {
            ...src,
            id: uid(),
            style: { ...src.style, photo: src.style.photo },
            stickers: (src.stickers ?? []).map((s) => ({ ...s, id: `s_${Math.random().toString(36).slice(2, 8)}` })),
            photos: (src.photos ?? []).map((p) => ({ ...p, id: `p_${Math.random().toString(36).slice(2, 8)}` })),
          };
          const cards = d.cards.slice();
          cards.splice(i + 1, 0, copy);
          setCurrentId(copy.id);
          return { ...d, cards };
        }
        if (op === 'add') {
          const fresh = emptyCard(d.themeId, 'body');
          const cards = d.cards.slice();
          cards.splice(i + 1, 0, fresh);
          setCurrentId(fresh.id);
          return { ...d, cards };
        }
        const delta = op === 'up' ? -1 : 1;
        return moveCard(d, i, delta);
      });
      if (op === 'add' || op === 'duplicate') setTab('text');
    },
    [card.id, doc.themeId, notify],
  );

  const onMove = useCallback((from: number, delta: number) => {
    setDoc((d) => moveCard(d, from, delta));
  }, []);

  const onAddAtEnd = useCallback(() => {
    const fresh = emptyCard(doc.themeId, 'body');
    setDoc((d) => ({ ...d, cards: [...d.cards, fresh] }));
    setCurrentId(fresh.id);
    setTab('text');
  }, [doc.themeId]);

  const runExport = useCallback(
    async (kind: 'current' | 'zip' | 'seq' | 'open') => {
      if (busy) return;
      setBusy(kind);
      const started = Date.now();
      try {
        if (kind === 'current') {
          const blob = await exportCardBlob(doc, index);
          downloadBlob(blob, exportFileName(doc, index));
          notify(`${exportFileName(doc, index)} 저장을 시작했어요`);
        } else if (kind === 'open') {
          const blob = await exportCardBlob(doc, index);
          openBlobInNewTab(blob);
          notify('새 창에서 이미지를 길게 눌러 저장하세요');
        } else if (kind === 'zip') {
          const blob = await exportAllZip(doc);
          downloadBlob(blob, `cardnews_${doc.ratio.replace(':', 'x')}_${doc.cards.length}장.zip`);
          notify(`ZIP 저장을 시작했어요 (${doc.cards.length}장)`);
        } else {
          await exportAllSequential(doc, (i, total) => notify(`${i}/${total}장 저장 중…`));
          if (Date.now() - started > 1200) notify(`${doc.cards.length}장 개별 저장 완료`);
        }
        setSheet(false);
      } catch (e) {
        notify(`저장 실패: ${(e as Error).message}`);
      } finally {
        setBusy(null);
      }
    },
    [busy, doc, index, notify],
  );

  /** 현재 장을 PNG 로 그려 클립보드에 복사 — 블로그 편집기에 그대로 붙여넣기 */
  const onCopyImage = useCallback(async () => {
    if (busy) return;
    if (!clipboardSupported()) {
      notify('이 브라우저는 이미지 복사를 지원하지 않아요 · PNG 저장을 이용해 주세요', 4000);
      return;
    }
    // ⚠️ await 없이 바로 호출해야 클릭 제스처 안에서 clipboard.write 가 실행된다(Safari).
    setBusy('copy');
    try {
      await copyCardToClipboard(doc, index);
      setSheet(false);
      notify('블로그 편집기에 ⌘V / Ctrl+V로 바로 붙여넣으세요 (대표 이미지 지정 가능)', 4200);
    } catch (e) {
      const denied = e instanceof ClipboardCopyError && e.reason === 'denied';
      notify(
        denied
          ? '클립보드 권한이 막혀 있어요 · PNG 저장으로 받아 주세요'
          : '이미지를 복사하지 못했어요 · PNG 저장으로 받아 주세요',
        4200,
      );
    } finally {
      setBusy(null);
    }
  }, [busy, doc, index, notify]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void runExport('current');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runExport]);

  return (
    <div className="cn-scope">
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-name">카드뉴스 스튜디오</span>
          <span className="brand-sub">글만 붙여넣으면 캐러셀 완성</span>
        </div>
        <div className="topbar-spacer" />
        <span className="pill" data-testid="card-count">
          {doc.cards.length}장 · {doc.ratio}
        </span>
        <button
          type="button"
          className="btn copy-btn"
          data-testid="copy-image"
          aria-label="현재 장 이미지 복사"
          title="현재 장을 클립보드에 복사해 블로그에 바로 붙여넣기"
          onClick={onCopyImage}
          disabled={!!busy}
        >
          {busy === 'copy' ? <span className="spinner" /> : <span aria-hidden="true">📋</span>}
          <span className="copy-btn-label">이미지 복사</span>
        </button>
        <button type="button" className="btn primary" data-testid="card-open-export" onClick={() => setSheet(true)}>
          PNG 저장
        </button>
      </header>

      <div className="workspace">
        <main className="stage-area">
          <div className="stagewrap">
            <div className="stage">
              <Preview doc={doc} index={index} onStickerMove={onStickerMove} onPhotoMove={onPhotoMove} />
            </div>
            <div className="stage-meta">
              <span data-testid="stage-meta">
                {index + 1} / {doc.cards.length}장 · {ROLE_LABEL[card.role]} ·{' '}
                {LAYOUT_PRESET_LABEL[card.style.layout ?? 'classic']} · 1080×{RATIO_H[doc.ratio]}
              </span>
            </div>
          </div>
          <Thumbs
            doc={doc}
            currentIndex={index}
            onSelect={(i) => setCurrentId(doc.cards[i].id)}
            onAdd={onAddAtEnd}
            onMove={onMove}
          />
        </main>

        <aside className="editor">
          <nav className="tabs" role="tablist" aria-label="편집 탭">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`tab ${tab === t.id ? 'active' : ''}`}
                data-testid={`tab-${t.id}`}
                onClick={() => setTab(t.id)}
              >
                <span className="tab-ico">{t.ico}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          <div className="panel" data-testid={`panel-${tab}`}>
            {tab === 'auto' && (
              <AutoPanel
                doc={doc}
                index={index}
                onGenerate={onGenerate}
                onCardOp={onCardOp}
                onRole={(role) => updateCard({ role })}
              />
            )}
            {tab === 'design' && (
              <ThemePanel doc={doc} index={index} updateStyle={updateStyle} updateDoc={updateDoc} onApplyTheme={onApplyTheme} notify={notify} />
            )}
            {tab === 'text' && (
              <TextPanel
                doc={doc}
                index={index}
                updateCard={updateCard}
                updateStyle={updateStyle}
                updateDoc={updateDoc}
                onPickLayout={onPickLayout}
                onApplyLayout={onApplyLayout}
                onApplyAllLayouts={onApplyAllLayouts}
                notify={notify}
              />
            )}
            {tab === 'sticker' && (
              <StickerPanel
                card={card}
                style={card.style}
                updateCard={updateCard}
                notify={notify}
                mode={stickerMode}
                onModeChange={setStickerMode}
              />
            )}
            {tab === 'frame' && (
              <FramePanel
                doc={doc}
                updateDoc={updateDoc}
                onExport={runExport}
                onCopy={onCopyImage}
                busy={busy}
                onGoPhoto={() => {
                  setStickerMode('photo');
                  setTab('sticker');
                }}
              />
            )}
          </div>
        </aside>
      </div>

      <ExportSheet
        open={sheet}
        doc={doc}
        busy={busy}
        copySupported={clipboardSupported()}
        onCopy={onCopyImage}
        onClose={() => setSheet(false)}
        onExport={runExport}
      />
      {toast && (
        <div className="toast" data-testid="card-toast" role="status">
          {toast}
        </div>
      )}
    </div>
    </div>
  );
}
