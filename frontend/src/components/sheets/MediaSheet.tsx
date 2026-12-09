import { useCallback, useRef, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import { probeVideoFile } from '../../engine/media';
import { makeClip, layoutSlots, type AudioDoc, type ClipDoc, type SourceDoc } from '../../engine/timeline';
import { uid } from '../../lib/format';
import { ActionButton, Chips, Label, RangeRow, SheetShell } from './common';
import { BubbleEditor } from './BubbleEditor';
import { STICKER_FRAMES } from '../../design-kit/presets';

/** 영상 추가 — 여러 개를 한 번에 고르면 타임라인에 차례로 붙는다. */
export function MediaSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, showToast, pool, seek, selectedClipId, setSelectedClipId, setProject: _sp } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  void _sp;
  void selectedClipId;

  const addFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || !files.length) return;
      setBusy(true);
      const added: ClipDoc[] = [];
      const addedSources: SourceDoc[] = [];
      for (const file of Array.from(files)) {
        try {
          const meta = await probeVideoFile(file);
          if (!meta.width || !meta.height) {
            showToast(`${file.name}: 해상도를 읽지 못했어요`, 'error');
            continue;
          }
          const sourceId = uid('src');
          addedSources.push({
            id: sourceId,
            name: meta.name,
            path: file.webkitRelativePath || undefined,
            url: meta.url,
            duration: meta.duration,
            width: meta.width,
            height: meta.height,
            hasAudio: meta.hasAudio,
            sizeBytes: file.size,
            lastModified: file.lastModified,
            addedAt: Date.now(),
          });
          added.push({
            ...makeClip({
              id: uid('clip'),
              srcUrl: meta.url,
              name: meta.name,
              duration: meta.duration,
              width: meta.width,
              height: meta.height,
              hasAudio: meta.hasAudio,
            }),
            sourceId,
          });
        } catch (err) {
          showToast(err instanceof Error ? err.message : `${file.name} 을 열지 못했어요`, 'error');
        }
      }
      if (added.length) {
        setProject((prev) => ({
          ...prev,
          clips: [...prev.clips, ...added],
          sources: [...(prev.sources ?? []), ...addedSources],
          sourceWidth: prev.clips.length ? prev.sourceWidth : added[0].mediaWidth,
          sourceHeight: prev.clips.length ? prev.sourceHeight : added[0].mediaHeight,
          // 첫 영상의 비율을 그대로 시작값으로
          aspect: prev.clips.length
            ? prev.aspect
            : added[0].mediaHeight > added[0].mediaWidth * 1.2
              ? '9:16'
              : added[0].mediaWidth > added[0].mediaHeight * 1.2
                ? '16:9'
                : '1:1',
        }));
        setSelectedClipId(added[0].id);
        showToast(`영상 ${added.length}개를 붙였어요`, 'ok');
        const first = added[0];
        await pool.prepare(first.srcUrl);
        seek(0);
      }
      setBusy(false);
    },
    [pool, seek, setProject, setSelectedClipId, showToast],
  );

  const slots = layoutSlots(project.clips);

  return (
    <SheetShell
      title="영상 추가"
      onClose={onClose}
      right={<span className="text-[10px] text-studio-400">여러 개 선택 가능</span>}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*,.mp4,.mov,.m4v,.webm"
        multiple
        data-testid="media-input"
        className="hidden"
        onChange={(event) => void addFiles(event.target.files)}
      />
      <ActionButton tone="primary" onClick={() => inputRef.current?.click()} disabled={busy} testId="media-add">
        {busy ? '불러오는 중…' : '＋ 기기에서 영상 고르기'}
      </ActionButton>

      {slots.length ? (
        <div className="space-y-1">
          <Label>타임라인 클립 {slots.length}개</Label>
          {slots.map((slot) => (
            <div
              key={slot.clip.id}
              className="flex items-center gap-2 rounded-lg border border-studio-700 bg-studio-800/60 px-2 py-1.5"
            >
              <span className="grid h-5 w-5 place-items-center rounded bg-neon/20 text-[10px] font-bold text-neon-soft">
                {slot.index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-studio-200">{slot.clip.name}</span>
              <span className="text-[10px] tabular-nums text-studio-400">{slot.duration.toFixed(1)}s</span>
              <button
                type="button"
                aria-label="이 클립 지우기"
                onClick={() =>
                  setProject((prev) => ({ ...prev, clips: prev.clips.filter((c) => c.id !== slot.clip.id) }))
                }
                className="grid h-5 w-5 place-items-center rounded border border-studio-600 text-[10px] text-studio-300"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-studio-400">
          MP4(H.264)·MOV·WebM 을 고르세요. 파일은 기기 밖으로 나가지 않고 브라우저 안에서만 편집됩니다.
        </p>
      )}
    </SheetShell>
  );
}

/** 사진 스티커 — 영상 위에 얹는 이미지. */
export function StickerSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, selectedStickerId, setSelectedStickerId, showToast } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = project.stickers.find((s) => s.id === selectedStickerId) ?? null;

  const addFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return;
      const added = Array.from(files).map((file) => ({
        id: uid('sticker'),
        src: URL.createObjectURL(file),
        name: file.name,
        x: 0.5,
        y: 0.5,
        width: 0.42,
        rotation: 0,
        opacity: 1,
        start: null,
        end: null,
        frame: 'none' as const,
        frameColor: '#ffffff',
      }));
      setProject((prev) => ({ ...prev, stickers: [...prev.stickers, ...added] }));
      setSelectedStickerId(added[0].id);
      showToast(`스티커 ${added.length}개를 얹었어요`);
    },
    [setProject, setSelectedStickerId, showToast],
  );

  const patch = (id: string, next: Partial<(typeof project.stickers)[number]>) =>
    setProject((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, ...next } : s)),
    }));

  return (
    <SheetShell title="스티커" onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => void addFiles(event.target.files)}
      />
      <ActionButton tone="primary" onClick={() => inputRef.current?.click()}>
        ＋ 사진 스티커 얹기
      </ActionButton>

      {project.stickers.length ? (
        <div className="flex flex-wrap gap-1">
          {project.stickers.map((sticker) => (
            <button
              key={sticker.id}
              type="button"
              onClick={() => setSelectedStickerId(sticker.id)}
              className={`rounded-lg border p-1 ${
                selectedStickerId === sticker.id ? 'border-neon bg-neon/10' : 'border-studio-600'
              }`}
            >
              <img src={sticker.src} alt={sticker.name} className="h-10 w-10 rounded object-cover" />
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-studio-400">PNG·JPG 를 얹으면 영상 위에 합성돼요.</p>
      )}
      {selected ? (
        <div className="space-y-2 rounded-lg border border-studio-700 bg-studio-900/60 p-2">
          <RangeRow label="크기" value={selected.width} min={0.1} max={0.9} step={0.01} onChange={(v) => patch(selected.id, { width: v })} />
          <div className="grid grid-cols-2 gap-2">
            <RangeRow label="가로" value={selected.x} min={0} max={1} step={0.01} onChange={(v) => patch(selected.id, { x: v })} />
            <RangeRow label="세로" value={selected.y} min={0} max={1} step={0.01} onChange={(v) => patch(selected.id, { y: v })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RangeRow label="기울기" value={selected.rotation} min={-45} max={45} onChange={(v) => patch(selected.id, { rotation: v })} />
            <RangeRow
              label="투명도"
              value={selected.opacity}
              min={0.1}
              max={1}
              step={0.05}
              onChange={(v) => patch(selected.id, { opacity: v })}
            />
          </div>
          <Chips
            value={selected.frame}
            options={STICKER_FRAMES.map((f) => ({ id: f.id, label: f.name }))}
            onChange={(v) => patch(selected.id, { frame: v })}
            cols={4}
          />
          <ActionButton
            tone="danger"
            onClick={() => {
              setProject((prev) => ({ ...prev, stickers: prev.stickers.filter((s) => s.id !== selected.id) }));
              setSelectedStickerId(null);
            }}
          >
            스티커 삭제
          </ActionButton>
        </div>
      ) : null}

      <div className="h-px w-full bg-studio-700/70" />
      <BubbleEditor />
    </SheetShell>
  );
}

async function audioDuration(src: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.src = src;
    audio.preload = 'metadata';
    const done = (value: number) => {
      audio.removeAttribute('src');
      resolve(value);
    };
    audio.addEventListener('loadedmetadata', () => done(Number.isFinite(audio.duration) ? audio.duration : 0), {
      once: true,
    });
    audio.addEventListener('error', () => done(0), { once: true });
    window.setTimeout(() => done(Number.isFinite(audio.duration) ? audio.duration : 0), 4000);
  });
}

/** 오디오 — BGM·효과음을 타임라인에 얹는다. */
export function AudioSheet({ onClose }: { onClose: () => void }) {
  const { project, setProject, getTime, duration, showToast, selectedAudioId, setSelectedAudioId } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const addFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return;
      setBusy(true);
      const layers: AudioDoc[] = [];
      for (const file of Array.from(files)) {
        if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|aac|ogg)$/i.test(file.name)) continue;
        const src = URL.createObjectURL(file);
        const len = await audioDuration(src);
        if (!len) {
          showToast(`${file.name} 길이를 읽지 못했어요`, 'error');
          continue;
        }
        layers.push({
          id: uid('audio'),
          name: file.name,
          src,
          duration: len,
          start: Math.min(getTime(), Math.max(0, duration - 0.2)),
          offset: 0,
          length: Math.min(len, Math.max(1, duration - getTime() || len)),
          volume: 0.8,
          muted: false,
        });
      }
      if (layers.length) {
        setProject((prev) => ({ ...prev, audio: [...prev.audio, ...layers] }));
        setSelectedAudioId(layers[0].id);
        showToast(`오디오 ${layers.length}개를 얹었어요`);
      }
      setBusy(false);
    },
    [duration, getTime, setProject, setSelectedAudioId, showToast],
  );

  const selected = project.audio.find((a) => a.id === selectedAudioId) ?? null;
  const patch = (id: string, next: Partial<(typeof project.audio)[number]>) =>
    setProject((prev) => ({ ...prev, audio: prev.audio.map((a) => (a.id === id ? { ...a, ...next } : a)) }));

  return (
    <SheetShell title="오디오 · BGM" onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav"
        multiple
        data-testid="audio-input"
        className="hidden"
        onChange={(event) => void addFiles(event.target.files)}
      />
      <ActionButton tone="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? '불러오는 중…' : '＋ 오디오 파일 고르기'}
      </ActionButton>
      <RangeRow
        label="전체 볼륨"
        value={project.masterVolume}
        min={0}
        max={1}
        step={0.05}
        onChange={(v) => setProject((prev) => ({ ...prev, masterVolume: v }), { history: false })}
        format={(v) => `${Math.round(v * 100)}`}
        suffix="%"
      />
      {project.audio.length ? (
        <div className="space-y-1">
          {project.audio.map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setSelectedAudioId(layer.id)}
              className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${
                selectedAudioId === layer.id ? 'border-neon bg-neon/10' : 'border-studio-700 bg-studio-800/60'
              }`}
            >
              <span className="text-[11px]">{layer.muted ? '🔇' : '🎵'}</span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-studio-200">{layer.name}</span>
              <span className="text-[10px] tabular-nums text-studio-400">{layer.start.toFixed(1)}s~</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-studio-400">BGM 을 얹으면 미리보기와 내보내기에 함께 섞여요.</p>
      )}
      {selected ? (
        <div className="space-y-2 rounded-lg border border-studio-700 bg-studio-900/60 p-2">
          <RangeRow label="볼륨" value={selected.volume} min={0} max={1} step={0.05} onChange={(v) => patch(selected.id, { volume: v })} format={(v) => `${Math.round(v * 100)}`} suffix="%" />
          <div className="grid grid-cols-2 gap-2">
            <RangeRow label="시작" value={selected.start} min={0} max={Math.max(0.5, duration)} step={0.1} onChange={(v) => patch(selected.id, { start: v })} />
            <RangeRow label="길이" value={selected.length} min={0.5} max={Math.max(1, selected.duration)} step={0.1} onChange={(v) => patch(selected.id, { length: v })} />
          </div>
          <div className="flex gap-1">
            <ActionButton onClick={() => patch(selected.id, { muted: !selected.muted })}>
              {selected.muted ? '소리 켜기' : '음소거'}
            </ActionButton>
            <ActionButton
              tone="danger"
              onClick={() => {
                setProject((prev) => ({ ...prev, audio: prev.audio.filter((a) => a.id !== selected.id) }));
                setSelectedAudioId(null);
              }}
            >
              삭제
            </ActionButton>
          </div>
        </div>
      ) : null}
    </SheetShell>
  );
}
