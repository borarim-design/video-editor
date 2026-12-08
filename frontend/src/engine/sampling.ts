/**
 * 브라우저에서 영상을 **축소 프레임**으로 표본 추출한다.
 *
 * 레퍼런스 분석과 촬영 원본 구간 점수가 같은 표본을 쓰도록 한 곳에 모았다.
 * `<video>` 를 하나만 만들어 순서대로 seek 하므로, 재생용 풀(`media.ts`)과
 * 디코더를 다투지 않는다.
 */
import type { GrayFrame } from './analysis-core';

export interface SampleOptions {
  /** 최대 표본 수 (기본 120) */
  maxSamples?: number;
  /** 표본 간격 상한/하한(초) */
  minInterval?: number;
  maxInterval?: number;
  /** 축소 프레임 크기 */
  width?: number;
  height?: number;
  onProgress?: (ratio: number, t: number) => void;
}

export interface VideoSamples {
  duration: number;
  width: number;
  height: number;
  interval: number;
  frames: GrayFrame[];
}

function waitEvent(el: HTMLVideoElement, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.removeEventListener(event, finish);
      el.removeEventListener('error', finish);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    el.addEventListener(event, finish, { once: true });
    el.addEventListener('error', finish, { once: true });
  });
}

function seekTo(el: HTMLVideoElement, time: number, timeoutMs = 1800): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.removeEventListener('seeked', finish);
      window.clearTimeout(timer);
      resolve();
    };
    if (el.readyState >= 2 && Math.abs(el.currentTime - time) < 0.02) {
      finish();
      return;
    }
    const timer = window.setTimeout(finish, timeoutMs);
    el.addEventListener('seeked', finish, { once: true });
    try {
      el.currentTime = Math.max(0, time);
    } catch {
      finish();
    }
  });
}

function toGray(ctx: CanvasRenderingContext2D, w: number, h: number): Float32Array {
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    out[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
  }
  return out;
}

/**
 * 영상 URL(blob:)의 프레임을 일정 간격으로 읽는다.
 * 파일이 없거나 브라우저가 읽지 못하면 Error 를 던진다.
 */
export async function sampleVideo(src: string, options: SampleOptions = {}): Promise<VideoSamples> {
  if (typeof document === 'undefined') throw new Error('브라우저에서만 분석할 수 있어요.');
  const maxSamples = Math.max(4, options.maxSamples ?? 120);
  const minInterval = options.minInterval ?? 0.25;
  const maxInterval = options.maxInterval ?? 1;
  const w = options.width ?? 64;
  const h = options.height ?? 36;

  const el = document.createElement('video');
  el.src = src;
  el.muted = true;
  el.playsInline = true;
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1;';
  document.body.appendChild(el);

  try {
    await waitEvent(el, 'loadedmetadata', 12_000);
    let duration = el.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      await waitEvent(el, 'durationchange', 1500);
      duration = el.duration;
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('영상 길이를 읽지 못했어요.');

    const targetCount = Math.min(maxSamples, Math.max(6, Math.ceil(duration / minInterval)));
    const interval = Math.min(maxInterval, Math.max(minInterval, duration / targetCount));
    const count = Math.max(1, Math.floor(duration / interval));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('분석 캔버스를 만들지 못했어요.');

    const frames: GrayFrame[] = [];
    for (let i = 0; i < count; i += 1) {
      const t = Math.min(Math.max(0.03, i * interval + interval / 2), Math.max(0.03, duration - 0.03));
      await seekTo(el, t);
      try {
        ctx.drawImage(el, 0, 0, w, h);
        frames.push({ t, w, h, data: toGray(ctx, w, h) });
      } catch {
        /* 프레임 하나를 못 그리면 건너뛴다 */
      }
      options.onProgress?.(count > 0 ? (i + 1) / count : 1, t);
    }
    return { duration, width: el.videoWidth, height: el.videoHeight, interval, frames };
  } finally {
    el.pause();
    el.removeAttribute('src');
    try {
      el.load();
    } catch {
      /* 무시 */
    }
    el.remove();
  }
}
