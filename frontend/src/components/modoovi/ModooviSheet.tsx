import { useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { lockedItems, setLocked, type LockKind } from '../../lib/locks';
import { SheetShell } from '../sheets/common';
import { DraftPanel } from './DraftPanel';
import { PresetPanel } from './PresetPanel';
import { ProjectPanel } from './ProjectPanel';
import { CandidatesPanel } from './CandidatesPanel';

type Tab = 'draft' | 'style' | 'cand' | 'project' | 'lock';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'draft', label: '1차 초안', icon: '🎬' },
  { id: 'style', label: '스타일', icon: '🎞' },
  { id: 'cand', label: '대체 컷', icon: '🔁' },
  { id: 'project', label: '프로젝트', icon: '💾' },
  { id: 'lock', label: '잠금', icon: '🔒' },
];

/** 잠긴 항목 목록 — 무엇이 AI 재적용에서 보호되는지 한눈에. */
export function LockList() {
  const { project, setProject, showToast } = useEditor();
  const items = lockedItems(project);
  return (
    <div className="space-y-1.5" data-testid="lock-list">
      <p className="text-[10px] leading-relaxed text-studio-400">
        직접 고친 컷·자막·제목·모자이크는 <b className="text-studio-200">자동으로 잠깁니다</b>. 초안을 다시 만들거나
        한 컷만 다시 고를 때 잠긴 항목은 그대로 남아요.
      </p>
      {items.length ? (
        items.map((item, index) => (
          <div
            key={`${item.kind}-${item.id}`}
            data-testid={`locked-${index}`}
            className="flex items-center gap-1.5 rounded-lg border border-neon-amber/40 bg-neon-amber/5 px-2 py-1"
          >
            <span className="text-[10px]">🔒</span>
            <span className="min-w-0 flex-1 truncate text-[10px] text-studio-200">{item.label}</span>
            <button
              type="button"
              data-testid={`unlock-${index}`}
              onClick={() => {
                setProject((prev) => setLocked(prev, item.kind as LockKind, item.id, false, { log: true }));
                showToast('잠금을 풀었어요');
              }}
              className="shrink-0 rounded border border-studio-600 px-1.5 py-0.5 text-[9px] font-semibold text-studio-300"
            >
              풀기
            </button>
          </div>
        ))
      ) : (
        <p data-testid="lock-empty" className="rounded-lg border border-dashed border-studio-700 px-2 py-3 text-center text-[10px] text-studio-500">
          아직 잠긴 항목이 없어요.
        </p>
      )}
      <p className="text-[9px] text-studio-500">총 {items.length}개 잠김</p>
    </div>
  );
}

/**
 * 모두비 컷 AI 패널 — 모바일에서 초안·스타일·프로젝트·잠금을 한 곳에.
 * (데스크톱에서는 같은 내용이 좌우 패널에 나뉘어 있다)
 */
export function ModooviSheet({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('draft');

  return (
    <SheetShell title="모두비 컷 · AI" onClose={onClose}>
      <div className="flex gap-1 overflow-x-auto pb-0.5 scroll-thin" data-testid="modoovi-tabs">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`modoovi-tab-${item.id}`}
            onClick={() => setTab(item.id)}
            className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-semibold ${
              tab === item.id ? 'border-neon bg-neon/20 text-white' : 'border-studio-600 bg-studio-800/60 text-studio-300'
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>
      <div data-testid={`modoovi-body-${tab}`}>
        {tab === 'draft' ? <DraftPanel /> : null}
        {tab === 'style' ? <PresetPanel /> : null}
        {tab === 'cand' ? <CandidatesPanel /> : null}
        {tab === 'project' ? <ProjectPanel /> : null}
        {tab === 'lock' ? <LockList /> : null}
      </div>
    </SheetShell>
  );
}
