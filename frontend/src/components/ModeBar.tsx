/**
 * 앱 상단 모드 바 — 모두비 컷(영상) ↔ 카드뉴스.
 *
 * 두 모드는 하나의 앱·하나의 URL(`?mode=`)을 쓰고, 이 바가 그 전환을 맡는다.
 * 높이는 `--mode-bar-h` 로 고정하고 각 모드 화면이 그만큼을 빼고 채운다.
 */
import { FONT_CATALOG } from '../design-kit/font-catalog';

export type AppMode = 'video' | 'cardnews';

export function readMode(): AppMode {
  if (typeof window === 'undefined') return 'video';
  const fromUrl = new URLSearchParams(window.location.search).get('mode');
  if (fromUrl === 'cardnews' || fromUrl === 'video') return fromUrl;
  try {
    const saved = window.localStorage.getItem('modoovi:mode');
    if (saved === 'cardnews' || saved === 'video') return saved;
  } catch {
    /* 저장소를 못 쓰면 영상 모드로 시작 */
  }
  return 'video';
}

export function writeMode(mode: AppMode): void {
  try {
    window.localStorage.setItem('modoovi:mode', mode);
  } catch {
    /* noop */
  }
  const url = new URL(window.location.href);
  if (mode === 'video') url.searchParams.delete('mode');
  else url.searchParams.set('mode', mode);
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

const MODES: Array<{ id: AppMode; emoji: string; label: string; title: string }> = [
  { id: 'video', emoji: '🎬', label: '모두비 컷', title: '영상 편집 — 모두비 컷' },
  { id: 'cardnews', emoji: '🎨', label: '카드뉴스', title: '인스타 카드뉴스 만들기' },
];

export function ModeBar({ mode, onChange }: { mode: AppMode; onChange: (mode: AppMode) => void }) {
  return (
    <header className="modebar" data-testid="mode-bar">
      <div className="modebar-tabs" role="tablist" aria-label="모드 선택">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            title={m.title}
            data-testid={`mode-${m.id}`}
            onClick={() => onChange(m.id)}
            className={`modebar-tab ${mode === m.id ? 'is-active' : ''}`}
          >
            <span aria-hidden="true">{m.emoji}</span>
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      <span className="modebar-note">
        디자인 세트 · 폰트 {FONT_CATALOG.length} · 말풍선 · 프리셋 공유
      </span>
    </header>
  );
}
