/**
 * iOS Safari 에서도 끊기지 않는 영상 디코더 풀.
 *
 * 이전 버전이 아이폰에서 "아무것도 안 됨/재생이 안 됨"이 됐던 원인을 하나씩
 * 막는다.
 *  1. `<video>` 는 문서에 붙어 있어야 iOS 가 디코딩을 계속한다(숨김 컨테이너).
 *  2. `playsInline` · `preload="auto"` · `muted` 로 첫 프레임을 받는다.
 *  3. `loadeddata` 뒤 `currentTime = 0.04` 로 강제 탐색해 첫 프레임 검은
 *     화면을 없앤다.
 *  4. 스크럽은 **seek 잠금**으로 큐잉한다 — iOS 디코더는 탐색이 겹치면
 *     멈춰 버리므로, 진행 중인 탐색이 끝난 뒤 최신 목표만 다시 찾는다.
 */

export interface PoolEntry {
  el: HTMLVideoElement;
  src: string;
  ready: boolean;
  seeking: boolean;
  pending: number | null;
  lastSeekAt: number;
}

type SeekWaiter = () => void;

const FIRST_FRAME = 0.04;

export class VideoPool {
  /** 탐색이 끝나면 알린다 — 일시정지 상태에서 정확한 프레임을 다시 그리기 위해. */
  onFrameSeeked: (() => void) | null = null;
  private readonly container: HTMLDivElement;
  private readonly entries = new Map<string, PoolEntry>();
  private readonly waiters = new Map<string, SeekWaiter[]>();

  constructor() {
    // 서버 렌더(SSR 스모크 테스트)에서는 DOM 이 없다 — 만들지 않고 넘어간다.
    if (typeof document === 'undefined') {
      this.container = null as unknown as HTMLDivElement;
      return;
    }
    const div = document.createElement('div');
    div.setAttribute('data-video-pool', '');
    div.style.cssText =
      'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1;';
    document.body.appendChild(div);
    this.container = div;
  }

  /** 소스 하나에 대한 요소를 준다(없으면 만들어 문서에 붙인다). */
  element(src: string, muted = true): HTMLVideoElement {
    if (typeof document === 'undefined') {
      return { muted, readyState: 0, videoWidth: 0, play: async () => undefined, pause: () => undefined } as unknown as HTMLVideoElement;
    }
    const existing = this.entries.get(src);
    if (existing) {
      if (existing.el.muted !== muted) existing.el.muted = muted;
      return existing.el;
    }
    const el = document.createElement('video');
    el.src = src;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.preload = 'auto';
    el.muted = muted;
    el.volume = 1;
    el.loop = false;
    el.controls = false;
    el.crossOrigin = 'anonymous';
    el.style.cssText = 'width:1px;height:1px;';
    this.container?.appendChild(el);
    this.entries.set(src, { el, src, ready: false, seeking: false, pending: null, lastSeekAt: 0 });
    el.addEventListener('seeked', () => this.onSeeked(src));
    el.addEventListener('loadeddata', () => {
      const entry = this.entries.get(src);
      if (!entry) return;
      entry.ready = true;
      // 첫 프레임 강제 디코딩 — iOS 에서 0초는 종종 검은 화면이다.
      if (el.currentTime < FIRST_FRAME - 1e-3) {
        try {
          el.currentTime = Math.min(FIRST_FRAME, Math.max(0, (el.duration || 1) - 0.001));
        } catch {
          /* 무시 */
        }
      }
      this.flush(src);
    });
    return el;
  }

  entry(src: string): PoolEntry | undefined {
    return this.entries.get(src);
  }

  /** 메타데이터까지 기다린다. */
  async prepare(src: string): Promise<HTMLVideoElement> {
    const el = this.element(src);
    if (el.readyState >= 2) return el;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        el.removeEventListener('loadeddata', finish);
        el.removeEventListener('loadedmetadata', finish);
        el.removeEventListener('error', finish);
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(finish, 6000);
      el.addEventListener('loadeddata', finish);
      el.addEventListener('loadedmetadata', finish);
      el.addEventListener('error', finish);
    });
    return el;
  }

  private onSeeked(src: string): void {
    const entry = this.entries.get(src);
    if (!entry) return;
    entry.seeking = false;
    entry.ready = true;
    const queued = entry.pending;
    entry.pending = null;
    if (queued != null && Math.abs(queued - entry.el.currentTime) > 0.004) {
      this.requestSeek(src, queued);
      return;
    }
    const list = this.waiters.get(src);
    if (list?.length) {
      this.waiters.delete(src);
      list.forEach((fn) => fn());
    }
    this.onFrameSeeked?.();
  }

  private requestSeek(src: string, time: number): void {
    const entry = this.entries.get(src);
    if (!entry) return;
    entry.seeking = true;
    entry.lastSeekAt = performance.now();
    try {
      entry.el.currentTime = Math.max(0, time);
    } catch {
      entry.seeking = false;
      this.flush(src);
    }
  }

  /**
   * 목표 시각으로 탐색한다. 이미 그 근처면 즉시 반환하고, 탐색 중이면
   * **최신 목표만** 남겨 다시 찾는다(연속 스크럽에서 디코더가 멈추지 않는다).
   */
  seek(src: string, time: number): Promise<void> {
    const entry = this.entries.get(src);
    if (!entry) return Promise.resolve();
    const el = entry.el;
    if (Math.abs(el.currentTime - time) < 0.005 && !entry.seeking) return Promise.resolve();
    if (entry.seeking) {
      entry.pending = time;
      return new Promise<void>((resolve) => {
        const list = this.waiters.get(src) ?? [];
        list.push(resolve);
        this.waiters.set(src, list);
        window.setTimeout(resolve, 400);
      });
    }
    return new Promise<void>((resolve) => {
      const list = this.waiters.get(src) ?? [];
      list.push(resolve);
      this.waiters.set(src, list);
      window.setTimeout(resolve, 1200);
      this.requestSeek(src, time);
    });
  }

  private flush(src: string): void {
    const list = this.waiters.get(src);
    if (!list?.length) return;
    this.waiters.delete(src);
    list.forEach((fn) => fn());
  }

  /** 재생 시작. iOS 에서 거부되면 muted 로 한 번 더 시도한다. */
  async play(src: string, muted: boolean): Promise<boolean> {
    const entry = this.entries.get(src);
    if (!entry) return false;
    const el = entry.el;
    el.muted = muted;
    try {
      await el.play();
      return true;
    } catch {
      try {
        el.muted = true;
        await el.play();
        return true;
      } catch {
        return false;
      }
    }
  }

  pause(src: string): void {
    this.entries.get(src)?.el.pause();
  }

  pauseAll(): void {
    this.entries.forEach((entry) => {
      try {
        entry.el.pause();
      } catch {
        /* 무시 */
      }
    });
  }

  /** `keep` 에 없는 요소만 멈춘다(재생 중 활성 클립이 아닌 것은 쉬게 한다). */
  pauseAllExcept(keep: Set<string>): void {
    this.entries.forEach((entry, src) => {
      if (keep.has(src)) return;
      try {
        if (!entry.el.paused) entry.el.pause();
      } catch {
        /* 무시 */
      }
    });
  }

  /** 재생 중 드리프트 보정: 목표와 0.2초 이상 벌어졌을 때만 탐색한다. */
  correctDrift(src: string, target: number, tolerance = 0.2): void {
    const entry = this.entries.get(src);
    if (!entry) return;
    if (entry.seeking) return;
    if (Math.abs(entry.el.currentTime - target) <= tolerance) return;
    if (performance.now() - entry.lastSeekAt < 260) return;
    this.requestSeek(src, target);
  }

  currentTime(src: string): number {
    return this.entries.get(src)?.el.currentTime ?? 0;
  }

  /** 그릴 수 있는 프레임이 있는지. */
  drawable(src: string): boolean {
    const entry = this.entries.get(src);
    if (!entry) return false;
    return entry.el.readyState >= 2 && entry.el.videoWidth > 0;
  }

  dispose(): void {
    this.entries.forEach((entry) => {
      try {
        entry.el.pause();
        entry.el.removeAttribute('src');
        entry.el.load();
      } catch {
        /* 무시 */
      }
    });
    this.entries.clear();
    this.container?.remove();
  }
}

/** 파일에서 영상 메타데이터를 읽어 클립을 만든다(서버 없이). */
export async function probeVideoFile(file: File): Promise<{
  url: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}> {
  const url = URL.createObjectURL(file);
  const el = document.createElement('video');
  el.src = url;
  el.muted = true;
  el.playsInline = true;
  el.preload = 'metadata';
  const cleanup = () => {
    el.removeAttribute('src');
    try {
      el.load();
    } catch {
      /* 무시 */
    }
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('영상 정보를 읽지 못했어요. 다른 파일로 시도해 주세요.')), 15000);
      el.addEventListener(
        'loadedmetadata',
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      el.addEventListener(
        'error',
        () => {
          window.clearTimeout(timer);
          reject(new Error('이 영상 형식은 브라우저가 읽지 못해요. MP4(H.264)·MOV·WebM 을 써 주세요.'));
        },
        { once: true },
      );
    });
    let duration = el.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        el.addEventListener('durationchange', done, { once: true });
        try {
          el.currentTime = 1e7;
        } catch {
          /* 무시 */
        }
        window.setTimeout(done, 1200);
      });
      duration = el.duration;
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('영상 길이를 읽지 못했어요.');
    let hasAudio = true;
    try {
      const capture = (el as HTMLVideoElement & { captureStream?: () => MediaStream; mozHasAudio?: boolean })
        .captureStream;
      if (typeof capture === 'function') {
        const stream = capture.call(el);
        hasAudio = stream.getAudioTracks().length > 0;
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      hasAudio = true;
    }
    return {
      url,
      name: file.name,
      duration,
      width: el.videoWidth,
      height: el.videoHeight,
      hasAudio,
    };
  } finally {
    cleanup();
  }
}
