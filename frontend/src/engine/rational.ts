/**
 * 정확한 유리수 시간 — Concat `concat-core/src/time.rs` 이식.
 *
 * 영상 편집은 이진 부동소수로 딱 떨어지지 않는 비율(29.97 = 30000/1001) 위의
 * 프레임 단위 산술이다. f64 로 1/29.97 을 한 시간 더하면 눈에 보이게 밀린다.
 * 그래서 Concat 은 모든 시각을 **초 단위 유리수**로 두고, f64 로 바꾸는 일은
 * 화면 표시와 디코더에 넘길 때만 한다.
 *
 * JS 에는 i128 이 없으므로 분모·분자를 number 로 두되, 편집이 실제로 쓰는
 * 정밀도(프레임 격자)는 정수 카운트로 유지한다 — `FrameRate.frameAt` /
 * `timeOfFrame` 이 그 왕복을 보장한다.
 */

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/** 초 단위 유리수. 항상 기약분수, 분모는 양수. */
export class Rational {
  readonly num: number;
  readonly den: number;

  private constructor(num: number, den: number) {
    this.num = num;
    this.den = den;
  }

  static readonly ZERO = new Rational(0, 1);
  static readonly ONE = new Rational(1, 1);

  /** num/den 을 기약분수로. */
  static of(num: number, den = 1): Rational {
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return Rational.ZERO;
    const sign = num < 0 !== den < 0 ? -1 : 1;
    const n = Math.abs(num);
    const d = Math.abs(den);
    // 소수 입력이 들어와도 기약분수로 떨어지게 정수화한다.
    const scale = Number.isInteger(n) && Number.isInteger(d) ? 1 : 1e6;
    const ni = Math.round(n * scale);
    const di = Math.round(d * scale);
    const g = gcd(ni, di);
    return new Rational((sign * ni) / g, di / g);
  }

  static fromInt(value: number): Rational {
    return Rational.of(Math.round(value), 1);
  }

  /** FFmpeg 의 "30000/1001" 표기, 소수, 정수를 모두 받는다. */
  static parse(text: string): Rational | null {
    const t = text.trim();
    if (!t) return null;
    const slash = t.split('/');
    if (slash.length === 2) {
      const num = Number(slash[0]);
      const den = Number(slash[1]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
      return Rational.of(num, den);
    }
    const value = Number(t);
    if (!Number.isFinite(value)) return null;
    return Rational.of(value);
  }

  /** 화면·디코더에 넘길 때만 쓰는 근사값. */
  toNumber(): number {
    return this.num / this.den;
  }

  add(other: Rational): Rational {
    return Rational.of(this.num * other.den + other.num * this.den, this.den * other.den);
  }

  sub(other: Rational): Rational {
    return Rational.of(this.num * other.den - other.num * this.den, this.den * other.den);
  }

  mul(other: Rational): Rational {
    return Rational.of(this.num * other.num, this.den * other.den);
  }

  div(other: Rational): Rational {
    if (other.num === 0) return Rational.ZERO;
    return Rational.of(this.num * other.den, this.den * other.num);
  }

  neg(): Rational {
    return new Rational(-this.num, this.den);
  }

  cmp(other: Rational): number {
    const left = this.num * other.den;
    const right = other.num * this.den;
    return left === right ? 0 : left < right ? -1 : 1;
  }

  equals(other: Rational): boolean {
    return this.num === other.num && this.den === other.den;
  }

  isZero(): boolean {
    return this.num === 0;
  }

  isNegative(): boolean {
    return this.num < 0;
  }

  max(other: Rational): Rational {
    return this.cmp(other) >= 0 ? this : other;
  }

  min(other: Rational): Rational {
    return this.cmp(other) <= 0 ? this : other;
  }

  clamp(lo: Rational, hi: Rational): Rational {
    return this.max(lo).min(hi);
  }

  toString(): string {
    return `${this.num}/${this.den}`;
  }
}

/** 초 단위 유리수를 다루는 편의 함수. */
export const R = (seconds: number): Rational => Rational.of(seconds);

/**
 * 프레임레이트 — Concat `FrameRate` 이식.
 * 29.97fps 는 정확히 30000/1001 이고, 그 왕복은 영원히 어긋나지 않는다.
 */
export class FrameRate {
  readonly num: number;
  readonly den: number;

  private constructor(num: number, den: number) {
    this.num = num;
    this.den = den;
  }

  static of(num: number, den = 1): FrameRate {
    const g = gcd(num, den);
    return new FrameRate(num / g, den / g);
  }

  /** 정수 fps. */
  static fps(n: number): FrameRate {
    return FrameRate.of(Math.max(1, Math.round(n)), 1);
  }

  /** 드롭 프레임이 아닌 NTSC 29.97 (30000/1001). */
  static readonly NTSC_30 = FrameRate.of(30000, 1001);
  /** NTSC 23.976 (24000/1001). */
  static readonly NTSC_24 = FrameRate.of(24000, 1001);

  toNumber(): number {
    return this.num / this.den;
  }

  /** 프레임 번호 → 그 프레임이 시작하는 시각. */
  timeOfFrame(frame: number): Rational {
    return Rational.of(frame * this.den, this.num);
  }

  /** 시각 → 그 시각을 담고 있는 프레임 번호(내림). */
  frameAt(time: Rational): number {
    const exact = time.toNumber() * (this.num / this.den);
    return Math.max(0, Math.floor(exact + 1e-9));
  }

  /** 시각을 가장 가까운 프레임 경계로 스냅한다. */
  snap(time: Rational): Rational {
    return this.timeOfFrame(Math.round(time.toNumber() * this.toNumber()));
  }

  /** 초를 프레임 격자에 맞춘 초로. */
  snapSeconds(seconds: number): number {
    if (!Number.isFinite(seconds)) return 0;
    return this.timeOfFrame(Math.round(seconds * this.toNumber())).toNumber();
  }

  /** 프레임 수 → 초. */
  secondsOfFrames(frames: number): number {
    return this.timeOfFrame(Math.round(frames)).toNumber();
  }

  /** 초 → 프레임 수(가장 가까운 정수). */
  framesOfSeconds(seconds: number): number {
    return Math.max(0, Math.round(seconds * this.toNumber()));
  }
}

/** [start, start+duration] 구간. Concat `TimeRange` 이식. */
export interface TimeRange {
  start: Rational;
  duration: Rational;
}

export function rangeEnd(range: TimeRange): Rational {
  return range.start.add(range.duration);
}

export function rangeContains(range: TimeRange, time: Rational): boolean {
  return time.cmp(range.start) >= 0 && time.cmp(rangeEnd(range)) < 0;
}

/** 두 구간이 겹치는 길이(초). */
export function overlapSeconds(a: TimeRange, b: TimeRange): number {
  const start = Math.max(a.start.toNumber(), b.start.toNumber());
  const end = Math.min(rangeEnd(a).toNumber(), rangeEnd(b).toNumber());
  return Math.max(0, end - start);
}
