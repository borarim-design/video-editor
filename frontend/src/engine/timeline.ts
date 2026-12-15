/**
 * 편집본 자체: 프로젝트 · 트랙 · 클립 — Concat `concat-core/src/timeline.rs` 이식.
 *
 * Concat 처럼 클립은 **시작 시각 + 길이 + 소스 시작점 + 속도**로 정의한다.
 * 타임라인 위 시각은 여기서만 계산하고, 렌더러·타임라인 UI·내보내기가 같은
 * 값을 본다. 빈틈은 두지 않는다(리플): 클립을 지우면 뒤가 당겨지고, 자르면
 * 전체 길이가 줄어든다 — 캡컷의 기본 동작과 같다.
 *
 * 트랜지션은 Concat 의 크로스디졸브 설명 그대로다: 들어오는 클립이 앞
 * 클립과 **겹치면서** 위로 올라온다. 그래서 겹친 만큼 전체 길이가 짧아진다.
 */
import { FrameRate, Rational } from './rational';
import { type Animation, type AnimSpec, type Transform, IDENTITY_TRANSFORM } from './ease';
import { type GradeSpec } from './looks';
import type { BoxTail, BubbleStickerDoc, HookTitle, OverlayState, Preset } from '../types';

export type TransitionType = 'cut' | 'crossfade' | 'slide' | 'zoom' | 'flash';

export interface TransitionSpec {
  type: TransitionType;
  /** 초 */
  duration: number;
}

export const TRANSITIONS: { id: TransitionType; label: string }[] = [
  { id: 'cut', label: '컷' },
  { id: 'crossfade', label: '크로스디졸브' },
  { id: 'slide', label: '슬라이드' },
  { id: 'zoom', label: '줌' },
  { id: 'flash', label: '화이트 플래시' },
];

export interface ClipDoc {
  id: string;
  /** 같은 파일을 여러 번 잘라 쓸 수 있으므로 클립마다 URL 을 들고 있다. */
  srcUrl: string;
  name: string;
  /** 원본 라이브러리(SourceDoc) 식별자 — 프로젝트를 다시 열 때 파일을 다시 연결하는 열쇠 */
  sourceId?: string;
  /** 장면 역할(오프닝·음식 완성·공간 소개…) — 초안 생성·대체 후보가 쓴다 */
  role?: string;
  /** 사용자가 직접 고친 컷 — AI 초안 재적용/부분 재생성에서 보호된다 */
  locked?: boolean;
  /** 원본 길이(초) */
  mediaDuration: number;
  mediaWidth: number;
  mediaHeight: number;
  hasAudio: boolean;
  /** 원본 안에서 쓰기 시작/끝지점(초) */
  trimStart: number;
  trimEnd: number;
  /** 0.5 ~ 2.0 — 타임라인 1초가 소스 몇 초를 쓰는지 */
  speed: number;
  /** 클립 소리 0..1 */
  volume: number;
  muted: boolean;
  /** 앞 클립에서 이 클립으로 넘어오는 방식 */
  transition: TransitionSpec;
  transform: Transform;
  animation: Animation | null;
  /** 이 클립만의 색 보정. null 이면 프로젝트 룩을 따른다. */
  look: GradeSpec | null;
  /** 이 클립의 등장/퇴장/반복 움직임 */
  anim: AnimSpec;
}

export interface TextDoc {
  id: string;
  /** 'draft' = 초안이 만든 자막(메모 기반), 'manual' = 사용자가 얹은 자막 */
  source?: 'draft' | 'manual';
  /** 사용자가 직접 고친 자막 — 초안 재적용에서 보호된다 */
  locked?: boolean;
  text: string;
  start: number;
  /** 표시가 끝나는 시각(초). start 보다 크다. */
  end: number;
  /** 0..1 — 출력 프레임 기준 중심 */
  x: number;
  y: number;
  /** 출력 높이 대비 글자 크기(%) */
  fontSize: number;
  font: string;
  weight: string;
  color: string;
  accent: string;
  strokeColor: string;
  strokeWidth: number;
  /** 배경 박스 0..1 */
  boxOpacity: number;
  boxColor: string;
  /** 단어 하이라이트 프리셋 */
  preset: Preset;
  /** 속이 빈 글자(외곽선만) — 없으면 false */
  hollow?: boolean;
  /** 네온 글로우 세기 0~1 — 없으면 0 */
  glow?: number;
  /** 아래로 떨어지는 그림자 세기(글자 크기 대비) — 없으면 기본 0.1 */
  shadow?: number;
  /** 배경 박스 모서리 둥글기(글자 크기 대비) — 0 이면 각진 네모. 없으면 기본 0.35 */
  boxRadius?: number;
  /** 배경 박스 가로 여백(글자 크기 대비) — 없으면 기본값 */
  boxPadX?: number;
  /** 배경 박스 세로 여백(글자 크기 대비) — 없으면 기본값 */
  boxPadY?: number;
  /** 자간(글자 크기 대비) — 음수면 좁아진다. 없으면 0 */
  letterSpacing?: number;
  /** 줄높이 배수 — 없으면 기본값 */
  lineHeight?: number;
  /** 자막 박스 꼬리 — 없으면 꼬리 없음 */
  boxTail?: BoxTail;
  /** 자막 박스 모양 — 크로플 라벨 감성. 없으면 'rect'(둥근 네모) */
  boxShape?: 'rect' | 'pill' | 'burst';
  /** 줄마다 다른 글자색 — 투톤 자막 */
  lineColors?: string[];
  /** 줄마다 배경 박스 — 네모 박스 자막 */
  lineBox?: 'none' | 'per-line';
  /** 줄별 박스 색 — 없으면 boxColor */
  lineBoxColors?: string[];
  /** 줄별 박스 모서리(글자 크기 대비) — 0 이면 각진 네모 */
  lineBoxRadius?: number;
  /** 블록 양열 ✳ 별표 데코 — `* 문구 *` */
  asterisk?: boolean;
  anim: AnimSpec;
  /** 후킹 타이틀(릴스 상단 고정 헤드라인)로 그릴지 */
  hook: boolean;
  /** 후킹 프리셋 id — 장식(태그·바·줄 배치)까지 함께 살린다. 없으면 plain */
  hookPreset?: string;
  /** 후킹 프리셋 중 저장 프로젝트가 그대로 다시 그릴 수 있게 남겨 두는 세부 스타일 */
  hookStyle?: Partial<HookTitle>;
}

export interface MaskKey {
  /** 마스크 구간 안에서의 위치 0..1 */
  t: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MaskDoc {
  id: string;
  /** 사용자가 지정한 모자이크 — 초안 재적용에서 보호된다 */
  locked?: boolean;
  shape: 'rectangle' | 'circle' | 'heart' | 'star' | 'linear' | 'mirror';
  mode: 'blur' | 'pixelate';
  /** 0..100 */
  strength: number;
  start: number;
  end: number;
  /** 중심·크기(출력 프레임 대비 0..1) — 키가 없을 때의 기준값 */
  x: number;
  y: number;
  w: number;
  h: number;
  feather: number;
  rotation: number;
  roundness: number;
  invert: boolean;
  /** 시작·중간·끝에 찍는 키프레임(있으면 x/y/w/h 를 덮는다) */
  keys: MaskKey[];
}

export interface StickerDoc {
  id: string;
  src: string;
  name: string;
  x: number;
  y: number;
  width: number;
  rotation: number;
  opacity: number;
  start: number | null;
  end: number | null;
  frame: 'none' | 'dashed' | 'polaroid' | 'rounded';
  frameColor: string;
}

export interface AudioDoc {
  id: string;
  locked?: boolean;
  name: string;
  src: string;
  duration: number;
  /** 타임라인 위 시작(초) */
  start: number;
  /** 파일 안에서 시작 지점(초) */
  offset: number;
  /** 타임라인에 놓인 길이(초) */
  length: number;
  volume: number;
  muted: boolean;
}

export type AspectId = '9:16' | '3:4' | '1:1' | '16:9' | '4:5';

/**
 * 촬영 폴더에서 불러온 원본 하나.
 * 프로젝트는 이 목록의 `id` 만 기억하고, 재생은 `url`(blob:)로 한다.
 * 파일 자체는 기기 밖으로 나가지 않는다.
 */
export interface SourceDoc {
  id: string;
  name: string;
  /** 폴더를 통째로 열었을 때의 상대 경로(webkitRelativePath) */
  path?: string;
  url: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  sizeBytes?: number;
  lastModified?: number;
  addedAt: number;
}

/** 무엇이 바뀌었는지 남기는 편집 이력 한 줄 */
export interface ChangeLogEntry {
  at: number;
  kind: string;
  detail: string;
}

/**
 * 영상 배경 — 클립 밑에 깔리는 바탕.
 *
 * 기본(필드 없음)은 지금까지처럼 검정이다. `solid` 는 한 색, `pattern` 은
 * `design-kit/patterns` 의 108종 패턴 이미지(1920×1080)를 cover 로 깐다.
 * 옛 저장본에는 이 필드가 없으므로 `kind` 를 생략한 것과 같게 다룬다.
 */
export interface ProjectBackground {
  kind: 'none' | 'solid' | 'pattern';
  /** solid 일 때의 색 */
  color?: string;
  /** pattern 일 때 이미지 경로(`…/patterns/01-flower.png`) */
  src?: string;
  /** 사람이 알아볼 이름(패턴 컬러셋·무늬) — 시트 표시용 */
  name?: string;
  /** 0~90 — 패턴을 어둡게 덮는 정도(%) */
  dim?: number;
  /** 0~20 — 패턴 흐림(px @1080) */
  blur?: number;
}

export interface ProjectDoc {
  name: string;
  /** 촬영 폴더 원본 라이브러리(초안 생성·대체 후보의 재료) */
  sources?: SourceDoc[];
  /** 한 줄 메모 — 무음 영상의 자막 재료 */
  memo?: string;
  /** 마지막으로 적용한 스타일 프리셋 id */
  presetId?: string | null;
  /** 편집 이력(저장·재적용·교체 기록) */
  log?: ChangeLogEntry[];
  aspect: AspectId;
  /** 원본(첫 클립) 해상도 — 비율 변환의 기준 */
  sourceWidth: number;
  sourceHeight: number;
  fps: number;
  clips: ClipDoc[];
  texts: TextDoc[];
  masks: MaskDoc[];
  stickers: StickerDoc[];
  /** 말풍선 스티커 — 사진 스티커 위에 얹는다. 없으면(옛 프로젝트) 없음. */
  bubbles?: BubbleStickerDoc[];
  audio: AudioDoc[];
  grade: GradeSpec;
  /** 감성 위젯 · 프레임 장식 — 없으면(옛 프로젝트) 기본값(모두 꿼짐) */
  overlays?: OverlayState;
  /** 클립 사이 무음 기본값 등 */
  masterVolume: number;
  /** 영상 배경(없으면 검정) — 옛 프로젝트 호환을 위해 선택 필드 */
  background?: ProjectBackground;
}

export interface Slot {
  clip: ClipDoc;
  index: number;
  start: number;
  duration: number;
  end: number;
  /** 트랜지션이 시작되는 시각(이 클립으로 넘어오는 구간) */
  transitionStart: number;
  transitionDuration: number;
  /** 원본에서 읽기 시작하는 지점 */
  sourceStart: number;
}

export function clipSourceLength(clip: ClipDoc): number {
  return Math.max(0.05, clip.trimEnd - clip.trimStart);
}

/** 타임라인 위에서 이 클립이 차지하는 길이(속도 반영). */
export function clipTimelineLength(clip: ClipDoc): number {
  return clipSourceLength(clip) / Math.max(0.1, clip.speed);
}

/**
 * 클립 목록 → 타임라인 배치. 트랜지션은 앞 클립과 겹치므로 전체 길이가
 * 그만큼 짧아진다(Concat 의 크로스디졸브와 같은 방식).
 */
export function layoutSlots(clips: ClipDoc[]): Slot[] {
  const slots: Slot[] = [];
  let cursor = 0;
  clips.forEach((clip, index) => {
    const duration = clipTimelineLength(clip);
    let transitionDuration = 0;
    if (index > 0 && clip.transition.type !== 'cut') {
      const prevDuration = slots[index - 1].duration;
      transitionDuration = Math.min(
        Math.max(0.05, clip.transition.duration),
        duration * 0.45,
        prevDuration * 0.45,
      );
    }
    const start = Math.max(0, cursor - transitionDuration);
    slots.push({
      clip,
      index,
      start,
      duration,
      end: start + duration,
      transitionStart: start,
      transitionDuration,
      sourceStart: clip.trimStart,
    });
    cursor = start + duration;
  });
  return slots;
}

export function totalDuration(clips: ClipDoc[], slots?: Slot[]): number {
  const list = slots ?? layoutSlots(clips);
  return list.length ? list[list.length - 1].end : 0;
}

export interface LocatedSlot {
  slot: Slot;
  /** 클립 안에서의 시각(초) */
  local: number;
  /** 원본 파일 안에서의 시각(초) */
  source: number;
  /** 클립 길이에 대한 진행 0..1 */
  progress: number;
}

export function locateTime(slots: Slot[], t: number): LocatedSlot | null {
  if (!slots.length) return null;
  const time = Math.max(0, t);
  for (const slot of slots) {
    if (time < slot.end - 1e-6) {
      const local = Math.max(0, Math.min(slot.duration, time - slot.start));
      return {
        slot,
        local,
        source: slot.sourceStart + local * Math.max(0.1, slot.clip.speed),
        progress: slot.duration > 0 ? local / slot.duration : 0,
      };
    }
  }
  const last = slots[slots.length - 1];
  return {
    slot: last,
    local: last.duration,
    source: last.sourceStart + last.duration * Math.max(0.1, last.clip.speed),
    progress: 1,
  };
}

/** 한 시각에 화면에 보이는 클립들(트랜지션 중이면 둘). 아래에서 위로. */
export function visibleSlotsAt(slots: Slot[], t: number): { slot: Slot; local: number; progress: number }[] {
  const out: { slot: Slot; local: number; progress: number }[] = [];
  for (const slot of slots) {
    if (t >= slot.start - 1e-6 && t <= slot.end + 1e-6) {
      const local = Math.max(0, Math.min(slot.duration, t - slot.start));
      out.push({ slot, local, progress: slot.duration > 0 ? local / slot.duration : 0 });
    }
  }
  return out;
}

/**
 * 정밀 타임라인 연산 — 분할 · 트림 · 리플 삭제 · 이동 · 복제.
 * 모든 시각은 프로젝트 프레임레이트의 프레임 격자에 맞춘다(Concat 이
 * Rational 로 하는 일을 웹에서는 프레임 정수로 보장한다).
 */
export class TimelineEditor {
  readonly rate: FrameRate;

  constructor(fps: number) {
    this.rate = FrameRate.fps(fps);
  }

  /** 초를 프레임 격자로 스냅. */
  snap(seconds: number): number {
    return this.rate.snapSeconds(seconds);
  }

  frameOf(seconds: number): number {
    return this.rate.framesOfSeconds(seconds);
  }

  timeOf(frame: number): Rational {
    return this.rate.timeOfFrame(frame);
  }

  /** `t` 에서 클립을 둘로 나눈다. 경계는 프레임에 맞춘다. */
  split(clips: ClipDoc[], t: number): ClipDoc[] {
    const slots = layoutSlots(clips);
    const target = this.snap(t);
    const located = slots.find((slot) => target > slot.start + 1e-4 && target < slot.end - 1e-4);
    if (!located) return clips;
    const local = target - located.start;
    const sourceCut = this.rate.snapSeconds(located.sourceStart + local * Math.max(0.1, located.clip.speed));
    const first: ClipDoc = {
      ...located.clip,
      trimEnd: Math.min(located.clip.trimEnd, sourceCut),
      transition: { ...located.clip.transition },
    };
    const second: ClipDoc = {
      ...located.clip,
      id: `${located.clip.id}-b${Math.random().toString(36).slice(2, 6)}`,
      trimStart: Math.max(located.clip.trimStart, sourceCut),
      // 나뉜 뒤 클립은 컷으로 시작한다(캡컷과 같은 기본값).
      transition: { type: 'cut', duration: 0.3 },
    };
    if (clipSourceLength(first) < 0.05 || clipSourceLength(second) < 0.05) return clips;
    const next = [...clips];
    next.splice(located.index, 1, first, second);
    return next;
  }

  /** 앞/뒤를 자른다. `edge` 쪽 끝을 `deltaSeconds` 만큼 움직인다(양수면 늘림). */
  trim(clips: ClipDoc[], id: string, edge: 'start' | 'end', deltaSeconds: number): ClipDoc[] {
    return clips.map((clip) => {
      if (clip.id !== id) return clip;
      if (edge === 'start') {
        const next = Math.min(
          clip.trimEnd - 0.1,
          Math.max(0, this.rate.snapSeconds(clip.trimStart + deltaSeconds * Math.max(0.1, clip.speed))),
        );
        return { ...clip, trimStart: next };
      }
      const next = Math.max(
        clip.trimStart + 0.1,
        Math.min(
          clip.mediaDuration,
          this.rate.snapSeconds(clip.trimEnd + deltaSeconds * Math.max(0.1, clip.speed)),
        ),
      );
      return { ...clip, trimEnd: next };
    });
  }

  /** 클립을 지우고 뒤를 당긴다(리플). */
  rippleDelete(clips: ClipDoc[], id: string): ClipDoc[] {
    return clips.filter((clip) => clip.id !== id);
  }

  /** 순서 바꾸기. */
  move(clips: ClipDoc[], from: number, to: number): ClipDoc[] {
    if (from === to || from < 0 || to < 0 || from >= clips.length || to >= clips.length) return clips;
    const next = [...clips];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  }

  /** 바로 뒤에 복제. */
  duplicate(clips: ClipDoc[], id: string): ClipDoc[] {
    const index = clips.findIndex((clip) => clip.id === id);
    if (index < 0) return clips;
    const copy: ClipDoc = {
      ...clips[index],
      id: `${clips[index].id}-c${Math.random().toString(36).slice(2, 6)}`,
      transition: { ...clips[index].transition },
    };
    const next = [...clips];
    next.splice(index + 1, 0, copy);
    return next;
  }

  setSpeed(clips: ClipDoc[], id: string, speed: number): ClipDoc[] {
    const clamped = Math.min(2, Math.max(0.5, Math.round(speed * 100) / 100));
    return clips.map((clip) => (clip.id === id ? { ...clip, speed: clamped } : clip));
  }

  /** 클립 하나의 [시작, 끝] — 트림 핸들·타임라인 그리기가 쓴다. */
  spanOf(clips: ClipDoc[], id: string): { start: number; end: number } | null {
    const slot = layoutSlots(clips).find((s) => s.clip.id === id);
    return slot ? { start: slot.start, end: slot.end } : null;
  }
}

/** 새 클립 기본값. */
export function makeClip(params: {
  id: string;
  srcUrl: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}): ClipDoc {
  return {
    id: params.id,
    srcUrl: params.srcUrl,
    name: params.name,
    mediaDuration: params.duration,
    mediaWidth: params.width,
    mediaHeight: params.height,
    hasAudio: params.hasAudio,
    trimStart: 0,
    trimEnd: params.duration,
    speed: 1,
    volume: 1,
    muted: false,
    transition: { type: 'cut', duration: 0.3 },
    transform: { ...IDENTITY_TRANSFORM },
    animation: null,
    look: null,
    anim: { preset: 'none', inDur: 0.15, outDur: 0.15, loopAmount: 0 },
  };
}

export function emptyProject(width = 1080, height = 1920): ProjectDoc {
  return {
    name: '새 영상',
    aspect: '9:16',
    sourceWidth: width,
    sourceHeight: height,
    fps: 30,
    clips: [],
    texts: [],
    masks: [],
    stickers: [],
    bubbles: [],
    audio: [],
    grade: { look: 'none', lookAmount: 100, adjust: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, vignette: 0, grain: 0 } },
    masterVolume: 1,
    sources: [],
    memo: '',
    presetId: null,
    log: [],
    background: { kind: 'none' },
  };
}
