import { useCallback, useRef, useState } from 'react';
import { useEditor } from '../../editor/EditorContext';
import {
  canShareFile,
  downloadBlob,
  exportVideo,
  shareFile,
  type ExportResult,
} from '../../engine/exporter';
import { outputGeometry } from '../../lib/layout';
import { ActionButton, SheetShell } from './common';
import { ProgressBar } from '../ui';

/** 내보내기 — 실시간 녹화 후 iOS 공유 시트(비디오 저장) 또는 다운로드. */
export function ExportSheet({ onClose }: { onClose: () => void }) {
  const { project, pool, pause, showToast, duration, getTime, seek } = useEditor();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const geo = outputGeometry(project.sourceWidth, project.sourceHeight, project.aspect);

  const start = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (duration <= 0.1) {
      showToast('먼저 영상을 추가해 주세요', 'error');
      return;
    }
    pause();
    seek(0);
    setError(null);
    setResult(null);
    setRunning(true);
    setProgress(0);
    setNote('준비 중…');
    cancelRef.current = false;
    try {
      const out = await exportVideo({
        project,
        pool,
        canvas,
        fps: project.fps || 30,
        maxDimension: 1080,
        onProgress: (ratio, message) => {
          setProgress(ratio);
          setNote(message);
        },
        shouldStop: () => cancelRef.current,
      });
      setResult(out);
      setProgress(1);
      setNote('완료');
      showToast('영상을 만들었어요');
    } catch (err) {
      setError(err instanceof Error ? err.message : '내보내기에 실패했어요');
    } finally {
      setRunning(false);
    }
  }, [duration, pause, pool, project, seek, showToast]);

  const share = useCallback(async () => {
    if (!result) return;
    const file = new File([result.blob], result.fileName, { type: result.mimeType });
    if (canShareFile(file)) {
      const ok = await shareFile(file);
      if (ok) showToast('공유 시트에서 “비디오 저장”을 눌러 주세요');
      else downloadBlob(result.url, result.fileName);
    } else {
      downloadBlob(result.url, result.fileName);
    }
  }, [result, showToast]);

  return (
    <SheetShell
      title="내보내기"
      onClose={onClose}
      right={<span className="text-[10px] text-studio-400">세로 숏폼 · MP4</span>}
    >
      <canvas
        ref={canvasRef}
        style={{ position: 'fixed', left: 0, bottom: 0, width: 2, height: 2, opacity: 0.01, pointerEvents: 'none' }}
        aria-hidden
      />
      <div className="grid grid-cols-3 gap-1 text-center text-[10px] text-studio-300">
        <div className="rounded-lg border border-studio-700 bg-studio-800/60 py-1.5">
          <div className="font-bold text-studio-100">{geo.outW}×{geo.outH}</div>
          <div className="text-[9px] text-studio-500">해상도</div>
        </div>
        <div className="rounded-lg border border-studio-700 bg-studio-800/60 py-1.5">
          <div className="font-bold text-studio-100">{duration.toFixed(1)}초</div>
          <div className="text-[9px] text-studio-500">길이</div>
        </div>
        <div className="rounded-lg border border-studio-700 bg-studio-800/60 py-1.5">
          <div className="font-bold text-studio-100">{project.clips.length}개</div>
          <div className="text-[9px] text-studio-500">클립 · {getTime() > 0 ? '편집중' : '대기'}</div>
        </div>
      </div>

      {running ? (
        <div className="space-y-1.5">
          <ProgressBar value={progress} label={note || '녹화 중…'} />
          <p className="text-[10px] leading-relaxed text-studio-400">
            영상 길이만큼 실시간으로 녹화해요. 화면을 끄거나 앱을 떠나지 마세요.
          </p>
          <ActionButton tone="danger" onClick={() => (cancelRef.current = true)}>
            중지
          </ActionButton>
        </div>
      ) : (
        <ActionButton tone="primary" onClick={() => void start()} testId="export-start">
          🎬 영상 만들기
        </ActionButton>
      )}

      {error ? <p className="text-[11px] font-semibold text-red-300">{error}</p> : null}

      {result ? (
        <div data-testid="export-result" className="space-y-1.5 rounded-lg border border-studio-700 bg-studio-900/60 p-2">
          <p className="text-[11px] font-semibold text-studio-100">
            완성 · {result.extension.toUpperCase()} · {(result.blob.size / 1_000_000).toFixed(1)}MB
            {result.hasAudio ? ' · 소리 포함' : ' · 무음'}
          </p>
          <video src={result.url} controls playsInline className="max-h-40 w-full rounded bg-black" />
          <div className="flex gap-1">
            <ActionButton tone="primary" onClick={() => void share()} testId="export-share">
              📲 비디오 저장 / 공유
            </ActionButton>
            <ActionButton onClick={() => downloadBlob(result.url, result.fileName)}>⬇ 다운로드</ActionButton>
          </div>
          <p className="text-[9px] leading-relaxed text-studio-500">
            아이폰은 공유 시트에서 “비디오 저장”을 누르면 사진 앱에 저장돼요. 안 되면 다운로드를 눌러 파일 앱에서 열어
            주세요.
          </p>
        </div>
      ) : null}
    </SheetShell>
  );
}
