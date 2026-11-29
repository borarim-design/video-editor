/**
 * 타임라인 클립의 프레임 썸네일 — 가벼운 전용 `<video>` 하나로 순서대로 뽑는다.
 *
 * 재생용 풀(`media.ts`)과 분리해 두어 재생 중인 영상의 탐색과 부딪히지 않는다.
 * 요청은 큐에 쌓여 하나씩 처리되고, 같은 (소스, 시각)은 캐시에서 바로 돌려준다.
 */

export interface ThumbRequest {
  src: string;
  time: number;
  resolve: (url: string | null) => void;
}

const SIZE = 72;
const cache = new Map<string, string>();
const queue: ThumbRequest[] = [];
let running = false;
let el: HTMLVideoElement | null = null;

function key(src: string, time: number): string {
  return `${src}#${time.toFixed(2)}`;
}

function ensureEl(): HTMLVideoElement {
  if (el) return el;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1;';
  document.body.appendChild(video);
  el = video;
  return video;
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.max(0, Math.min(Math.max(0, (video.duration || time + 0.1) - 0.05), time));
    if (Math.abs(video.currentTime - target) < 0.01 && video.readyState >= 2) {
      resolve();
      return;
    }
    const done = () => {
      video.removeEventListener('seeked', done);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, 2500);
    video.addEventListener('seeked', done);
    try {
      video.currentTime = target;
    } catch {
      done();
    }
  });
}

function ready(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener('loadeddata', done);
      video.removeEventListener('error', done);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, 4000);
    video.addEventListener('loadeddata', done);
    video.addEventListener('error', done);
  });
}

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  const video = ensureEl();
  while (queue.length) {
    const job = queue.shift();
    if (!job) break;
    const hit = cache.get(key(job.src, job.time));
    if (hit) {
      job.resolve(hit);
      continue;
    }
    try {
      if (video.src !== job.src) {
        video.src = job.src;
        await ready(video);
      }
      await ready(video);
      await seek(video, job.time);
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx || !video.videoWidth) {
        job.resolve(null);
        continue;
      }
      const cover = Math.max(SIZE / video.videoWidth, SIZE / video.videoHeight);
      const dw = video.videoWidth * cover;
      const dh = video.videoHeight * cover;
      ctx.drawImage(video, (SIZE - dw) / 2, (SIZE - dh) / 2, dw, dh);
      const url = canvas.toDataURL('image/jpeg', 0.6);
      cache.set(key(job.src, job.time), url);
      job.resolve(url);
    } catch {
      job.resolve(null);
    }
  }
  running = false;
}

export function requestThumbnail(src: string, time: number): Promise<string | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const hit = cache.get(key(src, time));
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    queue.push({ src, time, resolve });
    void pump();
  });
}

/** 클립 하나에 쓸 시각 목록(초) — 클립 폭에 맞춰 최대 6장. */
export function thumbnailTimes(sourceStart: number, length: number, widthPx: number): number[] {
  const count = Math.max(1, Math.min(6, Math.round(widthPx / 46)));
  const step = length / count;
  return Array.from({ length: count }, (_, i) => sourceStart + step * (i + 0.5));
}
