import { useEffect, useMemo, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import {
  PATTERN_KINDS,
  PATTERNS,
  SCREEN_PATTERN_GROUPS,
  SCREEN_PATTERNS,
  isScreenPatternSrc,
  patternBySrc,
  preloadPatternImage,
  screenPatternBySrc,
  screenPatternsOf,
  type PatternKind,
  type ScreenPatternGroup,
} from '../../design-kit/patterns';
import { ActionButton, ColorRow, Label, RangeRow, SheetShell } from './common';

type BgKind = 'none' | 'solid' | 'pattern' | 'screen';
type KindFilter = PatternKind | 'all';
type ScreenFilter = ScreenPatternGroup | 'all';

/**
 * 영상 배경 시트 — 없음(검정) · 단색 · 패턴 108종 · 텍스트 화면 17종.
 *
 * 패턴은 1920×1080 원본을 cover 로 깔아 9:16 이든 1:1 이든 화면을 다 채운다.
 * 영상 클립이 화면을 꽉 덮고 있으면 배경이 가려지므로, 클립을 85% 로 줄이는
 * 버튼을 함께 둔다(캡컷에서 배경 위에 영상을 얹는 그 모양).
 */
export function BgSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, selectedClipId, showToast, markLocked } = useEditor();
  const bg = project.background;
  const currentScreen = bg?.kind === 'pattern' && isScreenPatternSrc(bg.src) ? screenPatternBySrc(bg.src) : null;
  const current = bg?.kind === 'pattern' && !currentScreen ? patternBySrc(bg.src) : null;
  const kind: BgKind = bg?.kind === 'pattern' && currentScreen ? 'screen' : (bg?.kind ?? 'none');
  const [filter, setFilter] = useState<KindFilter>('all');
  const [screenFilter, setScreenFilter] = useState<ScreenFilter>('all');

  const list = useMemo(
    () => (filter === 'all' ? PATTERNS : PATTERNS.filter((p) => p.patternId === filter)),
    [filter],
  );
  const screenList = useMemo(() => screenPatternsOf(screenFilter), [screenFilter]);

  // 고른 패턴이 이미지 로드를 기다리는 동안 썸네일들이 먼저 올라와 있게 한다.
  useEffect(() => {
    void preloadPatternImage(bg?.kind === 'pattern' ? bg.src : null);
  }, [bg?.kind, bg?.src]);

  const setBackground = (patch: Partial<NonNullable<typeof bg>>, history = true) =>
    setProject((prev) => ({ ...prev, background: { kind: 'none', ...prev.background, ...patch } }), { history });

  const chooseKind = (next: BgKind) => {
    if (next === 'none') setBackground({ kind: 'none' });
    if (next === 'solid') setBackground({ kind: 'solid', color: bg?.color ?? '#F5F1EA' });
    if (next === 'pattern') {
      const first = current ?? PATTERNS[0];
      void preloadPatternImage(first.src);
      setBackground({ kind: 'pattern', src: first.src, name: `${first.colorName} · ${first.patternName}` });
    }
    if (next === 'screen') {
      const first = currentScreen ?? SCREEN_PATTERNS[0];
      void preloadPatternImage(first.src);
      setBackground({ kind: 'pattern', src: first.src, name: `${first.name} (텍스트 화면)` });
    }
  };

  const choosePattern = (id: string) => {
    const pat = PATTERNS.find((p) => p.id === id);
    if (!pat) return;
    void preloadPatternImage(pat.src);
    setBackground({ kind: 'pattern', src: pat.src, name: `${pat.colorName} · ${pat.patternName}` });
  };

  /** 텍스트 화면 배경 — 크로플 스크린샷(IMG_2789)의 도트·모눈·깅엄·그라데이션 */
  const chooseScreen = (id: string) => {
    const pat = SCREEN_PATTERNS.find((p) => p.id === id);
    if (!pat) return;
    void preloadPatternImage(pat.src);
    setBackground({ kind: 'pattern', src: pat.src, name: `${pat.name} (텍스트 화면)` });
  };

  const selectedClip = project.clips.find((c) => c.id === selectedClipId) ?? null;
  const targetClip = selectedClip ?? project.clips[0] ?? null;
  const needsShrink = Boolean(targetClip) && targetClip!.transform.scale >= 0.99;

  const shrink = () => {
    if (!targetClip) return;
    const ids = selectedClip ? [selectedClip.id] : project.clips.map((c) => c.id);
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (ids.includes(c.id) ? { ...c, transform: { ...c.transform, scale: 0.85 } } : c)),
    }));
    ids.forEach((id) => markLocked('clip', id));
    showToast(selectedClip ? '이 클립을 85%로 줄여 배경이 보이게 했어요' : '모든 클립을 85%로 줄여 배경이 보이게 했어요');
  };

  const thumb = 'relative overflow-hidden rounded-lg border bg-studio-950';
  const chip = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
      active ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 bg-studio-800/60 text-studio-300'
    }`;

  return (
    <SheetShell title="배경" onClose={onClose}>
      <div className="grid grid-cols-4 gap-1" data-testid="bg-kind">
        <button type="button" data-testid="bg-kind-none" onClick={() => chooseKind('none')} className={chip(kind === 'none')}>
          없음(검정)
        </button>
        <button type="button" data-testid="bg-kind-solid" onClick={() => chooseKind('solid')} className={chip(kind === 'solid')}>
          단색
        </button>
        <button type="button" data-testid="bg-kind-pattern" onClick={() => chooseKind('pattern')} className={chip(kind === 'pattern')}>
          패턴 108종
        </button>
        <button type="button" data-testid="bg-kind-screen" onClick={() => chooseKind('screen')} className={chip(kind === 'screen')}>
          텍스트 화면
        </button>
      </div>

      {kind !== 'none' && targetClip ? (
        <div className="rounded-lg border border-studio-700 bg-studio-900/60 p-2" data-testid="bg-shrink-box">
          <div className="flex items-center justify-between">
            <Label>배경 보이기</Label>
            <span className="text-[9px] text-studio-500">
              {selectedClip ? '선택한 클립' : '모든 클립'} · 지금 {Math.round(targetClip.transform.scale * 100)}%
            </span>
          </div>
          <div className="mt-1 flex gap-1">
            <ActionButton tone="primary" onClick={shrink} testId="bg-shrink-85" disabled={!needsShrink}>
              영상 85% 축소해 배경 보이기
            </ActionButton>
            {!needsShrink ? (
              <ActionButton
                tone="ghost"
                testId="bg-restore-100"
                onClick={() => {
                  const ids = selectedClip ? [selectedClip.id] : project.clips.map((c) => c.id);
                  setProject((prev) => ({
                    ...prev,
                    clips: prev.clips.map((c) => (ids.includes(c.id) ? { ...c, transform: { ...c.transform, scale: 1 } } : c)),
                  }));
                  showToast('영상을 다시 100%로 채웠어요');
                }}
              >
                100%로
              </ActionButton>
            ) : null}
          </div>
        </div>
      ) : null}


      {kind === 'solid' ? (
        <div className="space-y-1.5">
          <ColorRow label="배경색" value={bg?.color ?? '#F5F1EA'} onChange={(v) => setBackground({ color: v }, false)} />
          <p className="text-[10px] leading-relaxed text-studio-400">
            영상이 화면을 다 덮고 있으면 배경이 보이지 않아요 — 위 ‘영상 85% 축소’를 눌러 보세요.
          </p>
        </div>
      ) : null}

      {kind === 'pattern' ? (
        <>
          <div className="flex gap-1 overflow-x-auto pb-0.5 scroll-thin" data-testid="bg-pattern-kinds">
            <button type="button" data-testid="bg-pattern-kind-all" onClick={() => setFilter('all')} className={chip(filter === 'all')}>
              전체
            </button>
            {PATTERN_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                data-testid={`bg-pattern-kind-${k.id}`}
                onClick={() => setFilter(k.id)}
                className={chip(filter === k.id)}
              >
                {k.name}
              </button>
            ))}
          </div>

          <div className="grid max-h-[42vh] grid-cols-4 gap-1 overflow-y-auto pr-0.5 scroll-thin" data-testid="bg-pattern-grid">
            {list.map((pat) => {
              const active = bg?.kind === 'pattern' && (bg.src === pat.src || current?.id === pat.id);
              return (
                <button
                  key={pat.id}
                  type="button"
                  data-testid={`bg-pattern-${pat.id}`}
                  title={`${pat.colorName} · ${pat.patternName}`}
                  onClick={() => choosePattern(pat.id)}
                  className={`${thumb} aspect-[16/10] ${active ? 'border-neon ring-1 ring-neon' : 'border-studio-600'}`}
                >
                  <img
                    src={pat.thumb}
                    alt={`${pat.colorName} ${pat.patternName}`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  {active ? <span className="absolute right-0.5 top-0.5 rounded bg-neon px-1 text-[8px] font-bold text-white">선택</span> : null}
                </button>
              );
            })}
          </div>

          <p className="text-[10px] text-studio-400" data-testid="bg-pattern-selected">
            {current ? `${current.colorName} · ${current.patternName}` : (bg?.name ?? '패턴을 골라 주세요')} · 모두 {PATTERNS.length}종
          </p>

          <RangeRow
            label="어둡게"
            value={bg?.dim ?? 0}
            min={0}
            max={90}
            suffix="%"
            onChange={(v) => setBackground({ dim: v }, false)}
            testId="bg-pattern-dim"
          />
          <RangeRow
            label="흐림"
            value={bg?.blur ?? 0}
            min={0}
            max={20}
            suffix="px"
            onChange={(v) => setBackground({ blur: v }, false)}
            testId="bg-pattern-blur"
          />
          <p className="text-[10px] leading-relaxed text-studio-400">
            자막이 묻히면 ‘어둡게’를 15~30% 정도 두세요. 패턴은 미리보기와 내보내기에 똑같이 들어갑니다.
          </p>
        </>
      ) : null}

      {kind === 'screen' ? (
        <>
          {/* 크로플 텍스트 화면 — 도트·모눈·깅엄·그라데이션 (IMG_2789) */}
          <div className="flex gap-1 overflow-x-auto pb-0.5 scroll-thin" data-testid="bg-screen-kinds">
            <button type="button" data-testid="bg-screen-kind-all" onClick={() => setScreenFilter('all')} className={chip(screenFilter === 'all')}>
              전체
            </button>
            {SCREEN_PATTERN_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                data-testid={`bg-screen-kind-${g.id}`}
                onClick={() => setScreenFilter(g.id)}
                className={chip(screenFilter === g.id)}
              >
                {g.name}
              </button>
            ))}
          </div>

          <div className="grid max-h-[42vh] grid-cols-4 gap-1 overflow-y-auto pr-0.5 scroll-thin" data-testid="bg-screen-grid">
            {screenList.map((pat) => {
              const active = bg?.kind === 'pattern' && (bg.src === pat.src || currentScreen?.id === pat.id);
              return (
                <button
                  key={pat.id}
                  type="button"
                  data-testid={`bg-screen-${pat.id}`}
                  title={pat.name}
                  onClick={() => chooseScreen(pat.id)}
                  className={`${thumb} aspect-[16/10] ${active ? 'border-neon ring-1 ring-neon' : 'border-studio-600'}`}
                >
                  <img
                    src={pat.thumb}
                    alt={pat.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  {active ? <span className="absolute right-0.5 top-0.5 rounded bg-neon px-1 text-[8px] font-bold text-white">선택</span> : null}
                </button>
              );
            })}
          </div>

          <p className="text-[10px] text-studio-400" data-testid="bg-screen-selected">
            {currentScreen ? `${currentScreen.name} (텍스트 화면)` : (bg?.name ?? '텍스트 화면을 골라 주세요')} · 모두 {SCREEN_PATTERNS.length}종
          </p>

          <RangeRow
            label="어둡게"
            value={bg?.dim ?? 0}
            min={0}
            max={90}
            suffix="%"
            onChange={(v) => setBackground({ dim: v }, false)}
            testId="bg-screen-dim"
          />
          <RangeRow
            label="흐림"
            value={bg?.blur ?? 0}
            min={0}
            max={20}
            suffix="px"
            onChange={(v) => setBackground({ blur: v }, false)}
            testId="bg-screen-blur"
          />
          <p className="text-[10px] leading-relaxed text-studio-400">
            다크 도트·모눈은 흰 자막이 잘 읽히고, 크림·라벤더 그라데이션은 검정 자막과 어울려요.
          </p>
        </>
      ) : null}

      {kind !== 'none' && !targetClip ? (
        <p className="text-[10px] leading-relaxed text-studio-400">영상을 먼저 넣으면 배경이 그 아래에 깔립니다.</p>
      ) : null}
    </SheetShell>
  );
}
