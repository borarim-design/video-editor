/**
 * 클립 위에서 변하는 값 — Concat `concat-core/src/animate.rs` 이식.
 *
 * 클립의 배치(scale/offset/rotation)와 불투명도는 각각 하나의 값이다.
 * *애니메이션*은 그 위에 얹는 키의 묶음이다: 속성마다 `(at, value)` 목록을
 * 두고 `at` 은 클립 길이에 대한 비율(0..1), 이웃 키 사이는 CSS 큐빅베지어로
 * 이징한다. 값은 클립 자신의 값에 *상대적*이다 — scale 키는 배수, offset 키는
 * 더하기, opacity 키는 배수 — 그래서 같은 프리셋이 어떤 클립에서도 같은
 * 움직임이 된다.
 *
 * 이 파일이 프레임별 산술의 유일한 자리다. 렌더러는 클립에 묻고, 클립이
 * 여기에 묻는다.
 */

/** 키를 앞 키에서부터 어떻게 다가갈지: CSS 타이밍 함수, 두 조절점으로. */
export class Ease {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;

  constructor(x1: number, y1: number, x2: number, y2: number) {
    this.x1 = clamp01(x1);
    this.y1 = y1;
    this.x2 = clamp01(x2);
    this.y2 = y2;
  }

  static readonly LINEAR = new Ease(0, 0, 1, 1);
  /** 천천히 시작해 빠르게 도착. CSS ease-in. */
  static readonly IN = new Ease(0.42, 0, 1, 1);
  /** 빠르게 시작해 천천히 도착. CSS ease-out. */
  static readonly OUT = new Ease(0, 0, 0.58, 1);
  /** 양끝이 느리다. CSS ease-in-out. */
  static readonly IN_OUT = new Ease(0.42, 0, 0.58, 1);
  /** 살짝 지나쳤다 돌아오는 백 아웃. */
  static readonly BACK_OUT = new Ease(0.34, 1.56, 0.64, 1);
  /** 튕기듯 도착. */
  static readonly SPRING = new Ease(0.2, 1.6, 0.3, 1);

  isLinear(): boolean {
    return Math.abs(this.x1 - this.y1) < 1e-6 && Math.abs(this.x2 - this.y2) < 1e-6;
  }

  /** 선형 진행 t 에 대한 이징된 값. */
  apply(t: number): number {
    if (this.isLinear()) return clamp01(t);
    return bezierYAtX(this.x1, this.y1, this.x2, this.y2, t);
  }

  get key(): string {
    return `${this.x1},${this.y1},${this.x2},${this.y2}`;
  }
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function bezierAxis(p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

function bezierAxisSlope(p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * p1 + 6 * u * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

/**
 * x 가 주어졌을 때의 y. 뉴턴법 먼저, 곡선이 평평해 뉴턴이 멈추는 곳은
 * 이분법으로. 미리보기와 내보내기가 같은 해를 쓰도록 해법은 여기 하나뿐이다.
 */
export function bezierYAtX(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const target = clamp01(x);
  let t = target;

  for (let i = 0; i < 8; i += 1) {
    const error = bezierAxis(x1, x2, t) - target;
    if (Math.abs(error) < 1e-7) return bezierAxis(y1, y2, t);
    const slope = bezierAxisSlope(x1, x2, t);
    if (Math.abs(slope) < 1e-9) break;
    t -= error / slope;
  }

  let lo = 0;
  let hi = 1;
  t = target;
  for (let i = 0; i < 32; i += 1) {
    const at = bezierAxis(x1, x2, t);
    if (Math.abs(at - target) < 1e-7) break;
    if (at > target) hi = t;
    else lo = t;
    t = (lo + hi) / 2;
  }
  return bezierAxis(y1, y2, t);
}

/** 한 속성의 키 하나. */
export interface Key {
  /** 클립 안에서의 위치, 0..1 */
  at: number;
  /** 그 자리의 값 */
  value: number;
  /** 앞 키에서 이 키로 다가가는 방식 */
  ease: Ease;
}

export function key(at: number, value: number, ease: Ease = Ease.LINEAR): Key {
  return { at: clamp01(at), value, ease };
}

/** 한 속성의 키 목록. 항상 `at` 순으로 정렬돼 있다. */
export class Track {
  private readonly list: Key[];

  constructor(keys: Key[] = []) {
    this.list = keys
      .filter((k) => Number.isFinite(k.at) && Number.isFinite(k.value))
      .map((k) => ({ at: clamp01(k.at), value: k.value, ease: k.ease ?? Ease.LINEAR }))
      .sort((a, b) => a.at - b.at);
  }

  static empty(): Track {
    return new Track([]);
  }

  keys(): readonly Key[] {
    return this.list;
  }

  isEmpty(): boolean {
    return this.list.length === 0;
  }

  /**
   * x(0..1) 에서의 값: 키가 없으면 `rest`, 첫 키보다 앞이면 첫 키의 값,
   * 마지막 키보다 뒤면 마지막 키의 값, 사이는 이징 보간.
   */
  valueAt(x: number, rest: number): number {
    const keys = this.list;
    if (!keys.length) return rest;
    if (x <= keys[0].at) return keys[0].value;
    for (let i = 1; i < keys.length; i += 1) {
      const a = keys[i - 1];
      const b = keys[i];
      if (x <= b.at) {
        if (b.at <= a.at) return b.value;
        const t = b.ease.apply((x - a.at) / (b.at - a.at));
        return a.value + (b.value - a.value) * t;
      }
    }
    return keys[keys.length - 1].value;
  }

  /** 같은 모양을 선형 구간으로 잘게 편 것 — 이징을 모르는 쪽(오디오 램프)에 넘길 때. */
  resample(steps: number): Track {
    const n = Math.max(1, Math.round(steps));
    if (this.list.length < 2 || this.list.every((k) => k.ease.isLinear())) return this;
    const out: Key[] = [this.list[0]];
    for (let i = 1; i < this.list.length; i += 1) {
      const a = this.list[i - 1];
      const b = this.list[i];
      if (b.ease.isLinear() || b.at <= a.at) {
        out.push({ ...b, ease: Ease.LINEAR });
        continue;
      }
      for (let step = 1; step <= n; step += 1) {
        const t = step / n;
        out.push({
          at: a.at + (b.at - a.at) * t,
          value: a.value + (b.value - a.value) * b.ease.apply(t),
          ease: Ease.LINEAR,
        });
      }
    }
    return new Track(out);
  }

  /** 키를 더하거나 같은 자리의 키를 바꾼다. */
  withKey(k: Key): Track {
    const rest = this.list.filter((item) => Math.abs(item.at - k.at) > 1e-4);
    return new Track([...rest, k]);
  }

  /** 그 자리(±tol)의 키를 지운다. */
  withoutKeyAt(at: number, tol = 0.02): Track {
    return new Track(this.list.filter((item) => Math.abs(item.at - at) > tol));
  }

  /** 그 자리에 키가 있는지(±tol). */
  hasKeyAt(at: number, tol = 0.02): boolean {
    return this.list.some((item) => Math.abs(item.at - at) <= tol);
  }
}

/** 애니메이션되는 모든 속성의 키. */
export interface Animation {
  /** 클립 scale 에 대한 배수. 1이면 그대로. */
  scale: Track;
  /** 클립 가로 오프셋에 더하는 값(프레임 폭 기준). */
  offsetX: Track;
  /** 세로 오프셋에 더하는 값(프레임 높이 기준). */
  offsetY: Track;
  /** 회전에 더하는 각도. */
  rotation: Track;
  /** 불투명도에 대한 배수. */
  opacity: Track;
  /** 볼륨에 대한 배수. */
  volume: Track;
}

export function emptyAnimation(): Animation {
  return {
    scale: Track.empty(),
    offsetX: Track.empty(),
    offsetY: Track.empty(),
    rotation: Track.empty(),
    opacity: Track.empty(),
    volume: Track.empty(),
  };
}

export function animationIsEmpty(a: Animation | null | undefined): boolean {
  if (!a) return true;
  return (
    a.scale.isEmpty() &&
    a.offsetX.isEmpty() &&
    a.offsetY.isEmpty() &&
    a.rotation.isEmpty() &&
    a.opacity.isEmpty() &&
    a.volume.isEmpty()
  );
}

export interface Transform {
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
}

export const IDENTITY_TRANSFORM: Transform = { scale: 1, offsetX: 0, offsetY: 0, rotation: 0 };

/** 클립 길이의 `x`(0..1) 지점에서의 배치. */
export function transformAt(a: Animation | null | undefined, base: Transform, x: number): Transform {
  if (!a) return base;
  return {
    scale: Math.max(0.001, base.scale * a.scale.valueAt(x, 1)),
    offsetX: base.offsetX + a.offsetX.valueAt(x, 0),
    offsetY: base.offsetY + a.offsetY.valueAt(x, 0),
    rotation: base.rotation + a.rotation.valueAt(x, 0),
  };
}

export function opacityAt(a: Animation | null | undefined, base: number, x: number): number {
  if (!a) return clamp01(base);
  return clamp01(base * a.opacity.valueAt(x, 1));
}

export function volumeAt(a: Animation | null | undefined, base: number, x: number): number {
  if (!a) return Math.max(0, base);
  return Math.max(0, base * a.volume.valueAt(x, 1));
}

/** 마스크 숫자들의 키. 값은 절대값이다(마스크에는 기준이 될 프리셋이 없다). */
export interface MaskTracks {
  x: Track;
  y: Track;
  width: Track;
  height: Track;
  rotation: Track;
  scale: Track;
  feather: Track;
  opacity: Track;
}

export function emptyMaskTracks(): MaskTracks {
  return {
    x: Track.empty(),
    y: Track.empty(),
    width: Track.empty(),
    height: Track.empty(),
    rotation: Track.empty(),
    scale: Track.empty(),
    feather: Track.empty(),
    opacity: Track.empty(),
  };
}

export function maskTracksEmpty(t: MaskTracks | null | undefined): boolean {
  if (!t) return true;
  return (
    t.x.isEmpty() &&
    t.y.isEmpty() &&
    t.width.isEmpty() &&
    t.height.isEmpty() &&
    t.rotation.isEmpty() &&
    t.scale.isEmpty() &&
    t.feather.isEmpty() &&
    t.opacity.isEmpty()
  );
}

/**
 * In / Out / Loop 프리셋 — 캡컷의 등장·퇴장·반복 애니메이션에 대응한다.
 * 값은 모두 클립 자신의 값에 상대적이며, 길이는 클립 길이에 대한 비율이다.
 */
export type AnimPreset =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'slide-left'
  | 'zoom-in'
  | 'zoom-out'
  | 'typewriter'
  | 'pulse'
  | 'float'
  | 'shake';

export interface AnimSpec {
  preset: AnimPreset;
  /** 등장 길이(클립 길이 비율, 0..1) */
  inDur: number;
  /** 퇴장 길이 */
  outDur: number;
  /** 반복 세기 0..1 */
  loopAmount: number;
}

export const DEFAULT_ANIM: AnimSpec = { preset: 'none', inDur: 0.15, outDur: 0.15, loopAmount: 0 };

export const ANIM_PRESETS: { id: AnimPreset; label: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'fade', label: '페이드' },
  { id: 'pop', label: '팝' },
  { id: 'slide-up', label: '아래→위' },
  { id: 'slide-left', label: '오른쪽→왼쪽' },
  { id: 'zoom-in', label: '줌인' },
  { id: 'zoom-out', label: '줌아웃' },
  { id: 'typewriter', label: '타자기' },
  { id: 'pulse', label: '펄스(반복)' },
  { id: 'float', label: '둥실(반복)' },
  { id: 'shake', label: '흔들(반복)' },
];

export interface AnimState {
  /** 불투명도 배수 */
  alpha: number;
  /** 크기 배수 */
  scale: number;
  /** 프레임 폭 대비 이동 */
  dx: number;
  /** 프레임 높이 대비 이동 */
  dy: number;
  /** 회전(도) */
  rotate: number;
  /** 0..1 — 타자기처럼 왼쪽부터 드러내는 비율(1이면 전부) */
  reveal: number;
}

/**
 * 클립 안의 진행 `x`(0..1)에서의 애니메이션 상태.
 * `durRatio` 는 등장/퇴장 기본 길이(클립 길이 비율)를 짧은 클립에서 줄여 준다.
 */
export function animStateAt(spec: AnimSpec | null | undefined, x: number): AnimState {
  const out: AnimState = { alpha: 1, scale: 1, dx: 0, dy: 0, rotate: 0, reveal: 1 };
  if (!spec || spec.preset === 'none') return out;
  const t = clamp01(x);
  const inDur = Math.max(0.001, Math.min(0.49, spec.inDur));
  const outDur = Math.max(0.001, Math.min(0.49, spec.outDur));
  const inP = t < inDur ? t / inDur : 1;
  const outP = t > 1 - outDur ? (1 - t) / outDur : 1;
  const easeIn = Ease.OUT.apply(inP);
  const easeOut = Ease.IN.apply(clamp01(outP));

  switch (spec.preset) {
    case 'fade':
      out.alpha = Math.min(easeIn, easeOut);
      break;
    case 'pop': {
      const pop = Ease.BACK_OUT.apply(inP);
      out.scale = 0.35 + 0.65 * pop;
      out.alpha = Math.min(1, inP * 3, easeOut);
      break;
    }
    case 'slide-up':
      out.dy = (1 - easeIn) * 0.14 - (1 - easeOut) * 0.06;
      out.alpha = Math.min(clamp01(inP * 1.6), clamp01(outP * 1.6));
      break;
    case 'slide-left':
      out.dx = (1 - easeIn) * 0.5 - (1 - easeOut) * 0.5;
      out.alpha = Math.min(clamp01(inP * 1.6), clamp01(outP * 1.6));
      break;
    case 'zoom-in':
      out.scale = 1.35 - 0.35 * easeIn;
      out.alpha = Math.min(clamp01(inP * 1.4), easeOut);
      break;
    case 'zoom-out':
      out.scale = 0.7 + 0.3 * easeIn;
      out.alpha = Math.min(clamp01(inP * 1.4), easeOut);
      break;
    case 'typewriter':
      out.reveal = easeIn;
      out.alpha = Math.min(clamp01(inP * 4), easeOut);
      break;
    case 'pulse': {
      const amount = spec.loopAmount || 0.06;
      const wave = Math.sin(t * Math.PI * 2 * 4);
      out.scale = 1 + wave * amount;
      out.alpha = Math.min(easeIn, easeOut);
      break;
    }
    case 'float': {
      const amount = spec.loopAmount || 0.02;
      out.dy = Math.sin(t * Math.PI * 2 * 2) * amount;
      break;
    }
    case 'shake': {
      const amount = spec.loopAmount || 0.012;
      out.dx = Math.sin(t * Math.PI * 2 * 18) * amount;
      out.alpha = Math.min(easeIn, easeOut);
      break;
    }
    default:
      break;
  }
  return out;
}
