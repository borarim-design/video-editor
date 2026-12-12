/**
 * 내보내기 — Canvas captureStream + MediaRecorder (서버 없이, 브라우저 안에서만).
 *
 * 미리보기와 **같은 렌더러**(`renderFrame`)로 프레임을 그리면서 실시간으로
 * 녹화한다. 그래서 화면에서 본 것과 결과물이 같다.
 *
 * iOS Safari 대응:
 *  - `video/mp4` 를 먼저 시도하고, 없으면 `video/webm` 으로 떨어진다.
 *  - 완료되면 `navigator.share({files})` 로 **"비디오 저장"** 시트를 바로
 *    띄운다(사진 앱에 저장). 공유를 못 쓰는 환경은 다운로드 링크를 준다.
 *  - 오디오는 Web Audio 로 섞어 같은 MediaStream 에 붙인다.
 */
import { VideoPool } from './media';
import { renderFrame } from './renderer';
import { layoutSlots, totalDuration, type ProjectDoc } from './timeline';
import { preloadPatternImage } from '../design-kit/patterns';

const AUDIO_CODECS = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=h264,aac',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

const SILENT_CODECS = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=h264',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function pickMimeType(withAudio: boolean): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
  const list = withAudio ? AUDIO_CODECS : SILENT_CODECS;
  for (const type of list) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      /* 다음 후보 */
    }
  }
  return null;
}

export interface ExportOptions {
  project: ProjectDoc;
  pool: VideoPool;
  /** 녹화할 캔버스(문서에 붙어 있어야 Safari 가 프레임을 계속 잡는다) */
  canvas: HTMLCanvasElement;
  fps?: number;
  /** 출력 최대 변 길이(px). 기본 1080 */
  maxDimension?: number;
  onProgress?: (ratio: number, note: string) => void;
  /** 중간에 멈추기 */
  shouldStop?: () => boolean;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  duration: number;
  hasAudio: boolean;
  width: number;
  height: number;
}

function audioContextCtor(): typeof AudioContext | null {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

async function decodeAudio(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url);
    const data = await res.arrayBuffer();
    return await ctx.decodeAudioData(data);
  } catch {
    return null;
  }
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/**
 * 프로젝트를 MP4(가능하면) 로 내보낸다. 실시간 녹화이므로 길이만큼 걸린다.
 */
export async function exportVideo(opts: ExportOptions): Promise<ExportResult> {
  const { project, pool, canvas } = opts;
  const duration = totalDuration(project.clips);
  if (duration <= 0.05) throw new Error('먼저 영상을 추가해 주세요.');

  const fps = Math.max(12, Math.min(60, opts.fps ?? project.fps ?? 30));
  const maxDim = opts.maxDimension ?? 1080;
  const slots = layoutSlots(project.clips);

  // 모든 소스를 미리 준비한다(첫 프레임 검은 화면 방지).
  const sources = Array.from(new Set(project.clips.map((c) => c.srcUrl)));
  opts.onProgress?.(0, '영상을 준비하는 중…');
  await Promise.all(sources.map((src) => pool.prepare(src)));

  // 배경 패턴은 캔버스에 바로 그려야 하므로 이미지가 올라올 때까지 기다린다.
  const bg = project.background;
  if (bg?.kind === 'pattern' && bg.src) {
    opts.onProgress?.(0, '배경 패턴을 준비하는 중…');
    await preloadPatternImage(bg.src);
  }

  const wantClipAudio = project.clips.some((c) => c.hasAudio && !c.muted && c.volume > 0);
  const wantLayerAudio = project.audio.some((a) => !a.muted && a.volume > 0);
  const wantAudio = (wantClipAudio || wantLayerAudio) && project.masterVolume > 0;

  let actx: AudioContext | null = null;
  let dest: MediaStreamAudioDestinationNode | null = null;
  const layerNodes: AudioBufferSourceNode[] = [];
  const clipGains = new Map<string, GainNode>();

  if (wantAudio) {
    const Ctor = audioContextCtor();
    if (Ctor) {
      try {
        actx = new Ctor();
        await actx.resume();
        dest = actx.createMediaStreamDestination();
        for (const clip of project.clips) {
          const el = pool.element(clip.srcUrl, false);
          try {
            const source = actx.createMediaElementSource(el);
            const gain = actx.createGain();
            gain.gain.value = clip.muted ? 0 : Math.min(1, clip.volume) * project.masterVolume;
            source.connect(gain);
            gain.connect(dest);
            clipGains.set(clip.srcUrl, gain);
          } catch {
            /* 이 클립은 소리 없이 나간다 */
          }
        }
        for (const layer of project.audio) {
          const buffer = await decodeAudio(actx, layer.src);
          if (!buffer) continue;
          const gain = actx.createGain();
          gain.gain.value = layer.muted ? 0 : Math.min(1, layer.volume) * project.masterVolume;
          const node = actx.createBufferSource();
          node.buffer = buffer;
          node.connect(gain);
          gain.connect(dest);
          const offset = Math.max(0, layer.offset);
          const playable = Math.min(layer.length, Math.max(0, buffer.duration - offset));
          if (playable <= 0.02) continue;
          node.start(actx.currentTime + 0.12 + Math.max(0, layer.start), offset, playable);
          layerNodes.push(node);
        }
      } catch {
        actx = null;
        dest = null;
      }
    }
  }

  const capture = (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
  if (typeof capture !== 'function') {
    throw new Error('이 브라우저는 영상 녹화(captureStream)를 지원하지 않아요. 최신 브라우저로 열어 주세요.');
  }
  const canvasStream = capture.call(canvas, fps);
  const stream = new MediaStream();
  canvasStream.getVideoTracks().forEach((track) => stream.addTrack(track));
  const audioTrack = dest?.stream.getAudioTracks()[0] ?? null;
  if (audioTrack) stream.addTrack(audioTrack);

  const mimeType = pickMimeType(Boolean(audioTrack));
  if (!mimeType) {
    canvasStream.getTracks().forEach((t) => t.stop());
    throw new Error('이 브라우저에서는 MP4/WebM 녹화를 지원하지 않아요. 최신 사파리·크롬으로 열어 주세요.');
  }

  const bitrate = Math.round(Math.min(20_000_000, Math.max(4_000_000, 1080 * 1920 * fps * 0.08)));
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 128_000 });
  } catch {
    recorder = new MediaRecorder(stream, { mimeType });
  }

  const chunks: BlobPart[] = [];
  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
    recorder.onerror = (event) => {
      const detail = (event as unknown as { error?: { message?: string } }).error;
      reject(new Error(detail?.message ? `녹화 오류: ${detail.message}` : '녹화 중 오류가 났어요.'));
    };
  });

  // 시작 전에 첫 프레임을 그려 두면 iOS 가 검은 화면으로 시작하지 않는다.
  pool.pauseAll();
  const first = slots[0];
  if (first) await pool.seek(first.clip.srcUrl, first.sourceStart);
  renderFrame({ canvas, project, t: 0, pool, maxDimension: maxDim });

  const startAt = performance.now() + 120;
  recorder.start(250);

  let raf = 0;
  let finished = false;
  const activeSrc = new Set<string>();

  const tick = () => {
    if (finished) return;
    const now = performance.now();
    const t = Math.max(0, (now - startAt) / 1000);
    const clamped = Math.min(duration, t);

    const playing = new Set<string>();
    for (const slot of slots) {
      const inside = t >= slot.start - 0.05 && t <= slot.end + 0.1;
      const src = slot.clip.srcUrl;
      if (inside) {
        playing.add(src);
        if (!activeSrc.has(src)) {
          activeSrc.add(src);
          const el = pool.element(src, false);
          el.muted = !slot.clip.hasAudio || slot.clip.muted;
          try {
            el.playbackRate = Math.min(2, Math.max(0.5, slot.clip.speed));
          } catch {
            /* 무시 */
          }
          void pool.play(src, !slot.clip.hasAudio || slot.clip.muted);
        }
        const target = slot.sourceStart + Math.max(0, t - slot.start) * Math.max(0.1, slot.clip.speed);
        pool.correctDrift(src, target, 0.28);
      }
    }
    activeSrc.forEach((src) => {
      if (!playing.has(src)) {
        activeSrc.delete(src);
        pool.pause(src);
      }
    });

    renderFrame({ canvas, project, t: clamped, pool, maxDimension: maxDim });
    opts.onProgress?.(Math.min(1, clamped / duration), `녹화 중… ${Math.round((clamped / duration) * 100)}%`);

    if (opts.shouldStop?.()) {
      finished = true;
      stop();
      return;
    }
    if (clamped >= duration - 1e-3) {
      finished = true;
      // 마지막 프레임이 인코더에 들어가도록 잠깐 더 그린다.
      window.setTimeout(stop, 320);
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const cleanup = () => {
    window.cancelAnimationFrame(raf);
    pool.pauseAll();
    layerNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        /* 무시 */
      }
    });
    canvasStream.getTracks().forEach((track) => track.stop());
    clipGains.forEach((gain) => {
      try {
        gain.disconnect();
      } catch {
        /* 무시 */
      }
    });
    if (actx) {
      void actx.close();
      actx = null;
    }
  };

  const stop = () => {
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* 무시 */
    }
  };

  raf = requestAnimationFrame(tick);

  let blob: Blob;
  try {
    blob = await stopped;
  } finally {
    cleanup();
  }
  if (blob.size < 2048) throw new Error('녹화된 영상이 비어 있어요. 다시 시도해 주세요.');

  const extension: 'mp4' | 'webm' = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
  const geoW = canvas.width;
  const geoH = canvas.height;
  opts.onProgress?.(1, '완료');
  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName: `릴컷-${stamp()}.${extension}`,
    mimeType: mimeType.split(';')[0],
    extension,
    duration,
    hasAudio: Boolean(audioTrack),
    width: geoW,
    height: geoH,
  };
}

/** iOS 공유 시트(파일 → "비디오 저장")를 띄울 수 있는지. */
export function canShareFile(file: File): boolean {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
}

/** 공유 시트로 저장. 사용자가 취소하면 false. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch {
    return false;
  }
}

export function downloadBlob(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
