/**
 * 엔진 회귀 테스트 — Concat 에서 옮긴 시간·키프레임·마스크·타임라인 계산을
 * 브라우저 없이 검증한다.
 *
 *   npm run check:engine
 *
 * 화면(캔버스)과 무관한 순수 계산만 다루므로 Node 에서 돈다. 캔버스·영상이
 * 얽힌 부분은 Playwright E2E(`npm run e2e`)가 맡는다.
 */
import assert from 'node:assert/strict';
import { FrameRate, Rational } from '../src/engine/rational';
import { Ease, Track, key, animStateAt, transformAt, emptyAnimation, DEFAULT_ANIM } from '../src/engine/ease';
import { coverage, defaultShapeMask, shapeDistance } from '../src/engine/mask';
import { DEFAULT_GRADE, LOOKS, adjustIsDefault, resolveGrade } from '../src/engine/looks';
import { TimelineEditor, emptyProject, layoutSlots, makeClip, totalDuration, type ClipDoc } from '../src/engine/timeline';
import { blockRange, trimBlock } from '../src/engine/trim';
import { maskAt } from '../src/engine/renderer';
import { analyzeGrayFrames, estimateSubtitleY, roleDurations, type GrayFrame } from '../src/engine/analysis-core';
import { analyzeSourceMetrics, segmentCandidates } from '../src/engine/source-analysis';
import { buildDraftPlan, applyDraftToProject } from '../src/lib/draft';
import { rankCandidates } from '../src/lib/candidates';
import { makeSnapshot, parseSnapshotFile, relinkSnapshot, snapshotToJson } from '../src/lib/project-store';
import { BUILTIN_PRESETS, presetFromReference } from '../src/lib/style-presets';
import {
  BUBBLE_COLORS,
  BUBBLE_PALETTE,
  BUBBLE_SHAPES,
  BUBBLE_TAILS,
  bubbleMetrics,
  estimateBubbleSize,
  isLightColor,
  newBubble,
} from '../src/design-kit/bubbles';
import { DEFAULT_OVERLAYS, DEFAULT_STYLE, HOOK_PRESETS, PRESETS } from '../src/design-kit/presets';
import { CAPTION_PRESETS, captionPreset } from '../src/design-kit/presets';
import { LABEL_PALETTES, labelPalette } from '../src/design-kit/labels';
import { CARD_LAYOUTS, SUB_TAG_STYLES } from '../src/cardnews/types';
import { THEMES, getTheme, styleFromTheme } from '../src/cardnews/themes';
import { themeShapes, templateShapes, shapesToDrawables } from '../src/cardnews/shapes';
import { applyThemeDetailed } from '../src/cardnews/doc';
import type { Doc } from '../src/cardnews/types';
import { captionPatch } from '../src/cardnews/captions';
import { hookTextPatch, subtitleTextPatch } from '../src/lib/hook-presets';
import { computeLayout } from '../src/lib/layout';
import type { TextDoc } from '../src/engine/timeline';
import type { SourceDoc } from '../src/engine/timeline';

let passed = 0;
const pending: Promise<void>[] = [];
function test(name: string, fn: () => void | Promise<void>) {
  const task = (async () => {
    try {
      await fn();
      passed += 1;
      console.log(`✓ ${name}`);
    } catch (err) {
      console.error(`✗ ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  })();
  pending.push(task);
}

// ---------------------------------------------------------------- 시간 모델
test('Rational 왕복: 29.97fps 에서도 프레임이 어긋나지 않는다', () => {
  const rate = FrameRate.NTSC_30;
  for (const frame of [0, 1, 29, 1800, 108000, 259200]) {
    const time = rate.timeOfFrame(frame);
    assert.equal(rate.frameAt(time), frame, `frame ${frame}`);
  }
});

test('Rational 은 기약분수로 줄고 사칙연산이 정확하다', () => {
  const a = Rational.of(1, 3);
  const b = Rational.of(1, 6);
  const sum = a.add(b);
  assert.equal(sum.toString(), '1/2');
  assert.equal(a.sub(b).toString(), '1/6');
  assert.equal(a.mul(Rational.of(3, 1)).toString(), '1/1');
});

test('FrameRate.snapSeconds 는 프레임 격자에 맞춘다', () => {
  const rate = FrameRate.fps(30);
  assert.equal(rate.snapSeconds(1.016), 1);
  assert.ok(Math.abs(rate.snapSeconds(1.017) - 31 / 30) < 1e-12);
  assert.ok(Math.abs(rate.snapSeconds(4.017) - 121 / 30) < 1e-12);
  assert.equal(rate.framesOfSeconds(2.0), 60);
  assert.equal(rate.secondsOfFrames(45), 1.5);
});

// ---------------------------------------------------------------- 이징 · 키
test('이징: 양끝 고정, ease-in 은 느리게 시작, ease-out 은 빠르게', () => {
  for (const ease of [Ease.LINEAR, Ease.IN, Ease.OUT, Ease.IN_OUT, Ease.BACK_OUT]) {
    assert.ok(Math.abs(ease.apply(0)) < 1e-6);
    assert.ok(Math.abs(ease.apply(1) - 1) < 1e-6);
  }
  assert.ok(Ease.IN.apply(0.5) < 0.5);
  assert.ok(Ease.OUT.apply(0.5) > 0.5);
  assert.ok(Math.abs(Ease.IN_OUT.apply(0.5) - 0.5) < 1e-6);
});

test('Track: 첫 키 앞·마지막 키 뒤는 값이 유지되고 사이는 보간된다', () => {
  const track = new Track([key(0.2, 10), key(0.8, 20)]);
  assert.equal(track.valueAt(0, 99), 10);
  assert.equal(track.valueAt(0.5, 99), 15);
  assert.equal(track.valueAt(1, 99), 20);
  assert.equal(Track.empty().valueAt(0.5, 7), 7);
});

test('Animation 은 클립 값에 상대적이다', () => {
  const anim = emptyAnimation();
  anim.scale = new Track([key(0, 0.5), key(1, 2)]);
  anim.offsetY = new Track([key(0, 0.1)]);
  const tf = transformAt(anim, { scale: 2, offsetX: 0.1, offsetY: -0.2, rotation: 5 }, 0.5);
  assert.ok(Math.abs(tf.scale - 2.5) < 1e-9, `scale ${tf.scale}`);
  assert.ok(Math.abs(tf.offsetY - -0.1) < 1e-9);
  assert.equal(tf.rotation, 5);
});

test('In/Out 애니메이션 프리셋: 페이드·팝·타자기가 시간에 따라 변한다', () => {
  const fade = animStateAt({ preset: 'fade', inDur: 0.2, outDur: 0.2, loopAmount: 0 }, 0);
  assert.ok(fade.alpha < 0.05, `fade in alpha ${fade.alpha}`);
  const mid = animStateAt({ preset: 'fade', inDur: 0.2, outDur: 0.2, loopAmount: 0 }, 0.5);
  assert.ok(mid.alpha > 0.99);
  const out = animStateAt({ preset: 'fade', inDur: 0.2, outDur: 0.2, loopAmount: 0 }, 1);
  assert.ok(out.alpha < 0.05);

  const pop = animStateAt({ preset: 'pop', inDur: 0.2, outDur: 0.2, loopAmount: 0 }, 0);
  assert.ok(pop.scale < 0.45, `pop start scale ${pop.scale}`);
  const popMid = animStateAt({ preset: 'pop', inDur: 0.2, outDur: 0.2, loopAmount: 0 }, 0.5);
  assert.ok(Math.abs(popMid.scale - 1) < 0.08, `pop mid ${popMid.scale}`);

  const type1 = animStateAt({ preset: 'typewriter', inDur: 0.5, outDur: 0.02, loopAmount: 0 }, 0.1);
  const type2 = animStateAt({ preset: 'typewriter', inDur: 0.5, outDur: 0.02, loopAmount: 0 }, 0.4);
  assert.ok(type1.reveal < type2.reveal && type2.reveal < 1);
});

// ---------------------------------------------------------------- 마스크
test('마스크 해석적 거리: 사각형 안은 음수, 밖은 양수', () => {
  const inside = shapeDistance('rectangle', 0, 0, 0.2, 0.1, 0);
  const outside = shapeDistance('rectangle', 0.5, 0.5, 0.2, 0.1, 0);
  assert.ok(inside < 0 && outside > 0);
});

test('마스크 coverage: 가운데 1, 모서리 0, 페더는 단조 감소', () => {
  const mask = defaultShapeMask('circle');
  mask.width = 0.5;
  mask.height = 0.5;
  mask.feather = 0.2;
  const center = coverage(mask, 0.5, 0.5, 1000, 1000);
  const corner = coverage(mask, 0.02, 0.02, 1000, 1000);
  assert.ok(center > 0.99, `center ${center}`);
  assert.ok(corner < 0.01, `corner ${corner}`);
  const samples = [0.5, 0.6, 0.7, 0.75, 0.8].map((u) => coverage(mask, u, 0.5, 1000, 1000));
  for (let i = 1; i < samples.length; i += 1) {
    assert.ok(samples[i] <= samples[i - 1] + 1e-6, `monotonic at ${i}: ${samples.join(',')}`);
  }
});

test('모자이크 키프레임: 중간 지점이 두 키 사이를 부드럽게 보간한다', () => {
  const mask = {
    id: 'm',
    shape: 'rectangle' as const,
    mode: 'pixelate' as const,
    strength: 60,
    start: 0,
    end: 4,
    x: 0.1,
    y: 0.1,
    w: 0.2,
    h: 0.2,
    feather: 0,
    rotation: 0,
    roundness: 0,
    invert: false,
    keys: [
      { t: 0, x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
      { t: 1, x: 0.6, y: 0.5, w: 0.4, h: 0.3 },
    ],
  };
  const start = maskAt(mask, 0);
  const mid = maskAt(mask, 2);
  const end = maskAt(mask, 4);
  assert.ok(Math.abs(start.x - 0.1) < 1e-6);
  assert.ok(Math.abs(mid.x - 0.35) < 1e-6, `mid x ${mid.x}`);
  assert.ok(Math.abs(end.x - 0.6) < 1e-6);
  assert.ok(mid.w > 0.2 && mid.w < 0.4, `mid w ${mid.w}`);
  // 단조 증가(부드러운 이동)
  const xs = [0, 1, 2, 3, 4].map((t) => maskAt(mask, t).x);
  for (let i = 1; i < xs.length; i += 1) assert.ok(xs[i] >= xs[i - 1] - 1e-9);
});

// ---------------------------------------------------------------- 룩
test('룩 카탈로그: Concat 패키지에서 옮긴 룩이 10개 이상 있고 기본은 필터 없음', () => {
  assert.ok(LOOKS.length >= 10);
  const base = resolveGrade(DEFAULT_GRADE);
  assert.equal(base.filter, '');
  assert.equal(base.layers.length, 0);
  const film = resolveGrade({ look: 'film', lookAmount: 100, adjust: DEFAULT_GRADE.adjust });
  assert.ok(film.filter.includes('contrast'));
  assert.ok(film.grain > 0.1);
  const half = resolveGrade({ look: 'cyberpunk', lookAmount: 50, adjust: DEFAULT_GRADE.adjust });
  const full = resolveGrade({ look: 'cyberpunk', lookAmount: 100, adjust: DEFAULT_GRADE.adjust });
  assert.ok(half.layers[0].opacity < full.layers[0].opacity);
  assert.ok(adjustIsDefault(DEFAULT_GRADE.adjust));
});

// ---------------------------------------------------------------- 타임라인
function clip(id: string, duration: number, patch: Partial<ClipDoc> = {}): ClipDoc {
  const made = makeClip({ id, srcUrl: `blob:${id}`, name: `${id}.mp4`, duration, width: 1080, height: 1920, hasAudio: true });
  return { ...made, ...patch };
}

test('클립을 이어 붙이면 길이가 합산된다', () => {
  const clips = [clip('a', 5), clip('b', 3), clip('c', 4)];
  const slots = layoutSlots(clips);
  assert.equal(totalDuration(clips), 12);
  assert.equal(slots[1].start, 5);
  assert.equal(slots[2].start, 8);
});

test('트랜지션은 겹친 만큼 전체 길이를 줄인다', () => {
  const clips = [clip('a', 5), clip('b', 3, { transition: { type: 'crossfade', duration: 0.5 } })];
  const slots = layoutSlots(clips);
  assert.ok(Math.abs(slots[1].start - 4.5) < 1e-6, `start ${slots[1].start}`);
  assert.ok(Math.abs(totalDuration(clips) - 7.5) < 1e-6);
});

test('분할: 길이가 보존되고 소스 시작점이 이어진다', () => {
  const clips = [clip('a', 10)];
  const editor = new TimelineEditor(30);
  const split = editor.split(clips, 4);
  assert.equal(split.length, 2);
  assert.ok(Math.abs(split[0].trimEnd - 4) < 1e-6);
  assert.ok(Math.abs(split[1].trimStart - 4) < 1e-6);
  assert.ok(Math.abs(totalDuration(split) - totalDuration(clips)) < 1e-6);
});

test('분할 경계는 프레임 격자에 맞춘다', () => {
  const clips = [clip('a', 10)];
  const editor = new TimelineEditor(30);
  const split = editor.split(clips, 4.017);
  const frames = Math.round(split[0].trimEnd * 30);
  assert.ok(Math.abs(split[0].trimEnd * 30 - frames) < 1e-6, `trimEnd ${split[0].trimEnd}`);
});

test('트림 · 리플 삭제 · 이동 · 복제 · 속도', () => {
  const editor = new TimelineEditor(30);
  let clips = [clip('a', 5), clip('b', 4), clip('c', 3)];

  clips = editor.trim(clips, 'a', 'end', -1);
  assert.ok(Math.abs(clips[0].trimEnd - 4) < 1e-6);
  assert.ok(Math.abs(totalDuration(clips) - 11) < 1e-6);

  clips = editor.rippleDelete(clips, 'b');
  assert.equal(clips.length, 2);
  assert.ok(Math.abs(totalDuration(clips) - 7) < 1e-6);
  assert.deepEqual(clips.map((c) => c.id), ['a', 'c']);

  clips = editor.move(clips, 0, 1);
  assert.deepEqual(clips.map((c) => c.id), ['c', 'a']);

  clips = editor.duplicate(clips, 'c');
  assert.equal(clips.length, 3);
  assert.equal(clips[0].id, 'c');
  assert.ok(clips[1].id.startsWith('c-'), `복제 id ${clips[1].id}`);
  assert.equal(clips[1].trimStart, clips[0].trimStart);

  const slowed = editor.setSpeed(clips, 'c', 0.5);
  const slot = layoutSlots(slowed).find((s) => s.clip.id === 'c');
  assert.ok(slot && Math.abs(slot.duration - 6) < 1e-6, `slowed duration ${slot?.duration}`);
  assert.ok(editor.setSpeed(clips, 'c', 9)[0].speed <= 2, '속도 상한 2배');
});

test('빈 프로젝트에서도 레이아웃이 안전하다', () => {
  assert.equal(totalDuration([]), 0);
  assert.deepEqual(layoutSlots([]), []);
});

// ---------------------------------------------------------------- 트림(손가락 드래그)
function trimProject() {
  const project = emptyProject();
  const clips = [makeClip({ id: 'a', srcUrl: 'blob:a', name: 'a', duration: 5, width: 1080, height: 1920, hasAudio: true })];
  const slots = layoutSlots(clips);
  return {
    ...project,
    clips,
    texts: [
      {
        id: 't1',
        text: '자막',
        start: 1,
        end: 3,
        x: 0.5,
        y: 0.8,
        fontSize: 8,
        font: 'pretendard',
        weight: 'bold',
        color: '#FFFFFF',
        accent: '#FFE066',
        strokeColor: '#000000',
        strokeWidth: 0.1,
        boxOpacity: 0,
        boxColor: '#000000',
        preset: 'highlight' as const,
        anim: { preset: 'none' as const, inDur: 0.15, outDur: 0.15, loopAmount: 0 },
        hook: false,
      },
    ],
    masks: [],
    stickers: [
      {
        id: 's1',
        src: 'blob:s',
        name: 'sticker',
        x: 0.5,
        y: 0.5,
        width: 0.2,
        rotation: 0,
        opacity: 1,
        start: null,
        end: null,
        frame: 'none' as const,
        frameColor: '#ffffff',
      },
    ],
    audio: [
      { id: 'm1', name: 'bgm', src: 'blob:m', duration: 30, start: 1, offset: 2, length: 8, volume: 0.5, muted: false },
    ],
    slots,
  };
}

test('트림(클립): 끝을 당기면 길이가 줄고, 시작은 소스 안에서만 움직인다', () => {
  const base = trimProject();
  const shortened = trimBlock(base, 'clip', 'a', 'end', -1.2);
  const slot = layoutSlots(shortened.clips)[0];
  assert.ok(Math.abs(slot.duration - 3.8) < 1e-6, `duration ${slot.duration}`);
  assert.equal(shortened.clips[0].trimStart, 0);

  const head = trimBlock(base, 'clip', 'a', 'start', 0.5);
  assert.ok(Math.abs(head.clips[0].trimStart - 0.5) < 1e-6);
  assert.ok(Math.abs(layoutSlots(head.clips)[0].duration - 4.5) < 1e-6);

  // 너무 당겨도 최소 길이 밑으로는 안 내려간다
  const tiny = trimBlock(base, 'clip', 'a', 'end', -99);
  assert.ok(layoutSlots(tiny.clips)[0].duration > 0.1);
  // 시작은 0 아래로 못 간다
  assert.equal(trimBlock(base, 'clip', 'a', 'start', -5).clips[0].trimStart, 0);
});

test('트림(자막): 양끝이 영상 길이 안에서 움직이고 최소 0.3초를 지킨다', () => {
  const base = trimProject();
  const longer = trimBlock(base, 'text', 't1', 'end', 1);
  assert.ok(Math.abs(longer.texts[0].end - 4) < 1e-6);
  // 영상 끝(5초)을 넘어설 수는 없다
  assert.ok(Math.abs(trimBlock(base, 'text', 't1', 'end', 99).texts[0].end - 5) < 1e-6);
  assert.ok(Math.abs(trimBlock(base, 'text', 't1', 'start', 99).texts[0].start - 2.7) < 1e-6);
  const range = blockRange(base, 'text', 't1')!;
  assert.equal(range.start, 1);
  assert.equal(range.end, 3);
});

test('트림(스티커·오디오): 시작을 옮겨도 오디오 내용이 밀리지 않는다', () => {
  const base = trimProject();
  const sticker = trimBlock(base, 'sticker', 's1', 'end', -1);
  assert.equal(sticker.stickers[0].start, 0);
  assert.ok(Math.abs(sticker.stickers[0].end! - 4) < 1e-6);

  const moved = trimBlock(base, 'audio', 'm1', 'start', 2);
  const layer = moved.audio[0];
  assert.equal(layer.start, 3);
  assert.equal(layer.offset, 4); // 같은 지점부터 들린다
  assert.equal(layer.length, 6);

  const shorter = trimBlock(base, 'audio', 'm1', 'end', -3);
  assert.equal(shorter.audio[0].length, 5);
  assert.equal(shorter.audio[0].start, 1);
});

test('트림은 드래그 시작 상태 + 총 이동량이라 되돌리면 원래 구간으로 돌아온다', () => {
  const base = trimProject();
  const there = trimBlock(base, 'text', 't1', 'end', -0.8);
  const back = trimBlock(base, 'text', 't1', 'end', 0); // 이동량 0 = 변화 없음
  assert.equal(back, base);
  const again = trimBlock(base, 'text', 't1', 'end', 4); // 반대로 4초 → 영상 끝에 붙는다
  assert.ok(again.texts[0].end >= there.texts[0].end);
});


// ---------------------------------------------------------------- 모두비 컷: 레퍼런스 분석
function grayFrame(t: number, value: number, bandRow = -1): GrayFrame {
  const w = 32;
  const h = 18;
  const data = new Float32Array(w * h).fill(value);
  if (bandRow >= 0) {
    for (let y = bandRow; y < bandRow + 2; y += 1) {
      for (let x = 4; x < w - 4; x += 1) data[y * w + x] = x % 2 === 0 ? 1 : 0;
    }
  }
  return { t, w, h, data };
}

test('레퍼런스 분석: 하드 컷 3곳을 찾아 샷 4개 · 템포 1초로 요약한다', () => {
  const frames: GrayFrame[] = [];
  const colors = [0.15, 0.85, 0.35, 0.65];
  for (let i = 0; i < 12; i += 1) {
    frames.push(grayFrame(i * 0.25 + 0.125, colors[Math.min(3, Math.floor(i / 3))]));
  }
  const result = analyzeGrayFrames(frames, 3);
  assert.equal(result.shots.length, 4, `shots ${result.shots.length}`);
  assert.ok(Math.abs(result.avgShot - 0.75) < 0.01, `avgShot ${result.avgShot}`);
  assert.ok(result.confidence > 0.5, `confidence ${result.confidence}`);
  assert.equal(result.sampleCount, 12);
});

test('레퍼런스 분석: 하단 자막 띠 위치를 찾고, 없으면 82% 로 둔다', () => {
  const frames: GrayFrame[] = [];
  for (let i = 0; i < 6; i += 1) frames.push(grayFrame(i, 0.2, 14));
  const found = estimateSubtitleY(frames);
  assert.ok(found.yPercent > 70 && found.yPercent < 92, `y=${found.yPercent}`);
  assert.ok(found.confidence > 0, 'subtitle confidence');

  const plain: GrayFrame[] = [];
  for (let i = 0; i < 6; i += 1) plain.push(grayFrame(i, 0.5));
  assert.equal(estimateSubtitleY(plain).yPercent, 82);
});

test('스타일 프리셋: 레퍼런스 보고서 → 역할·템포·자막 위치·목표 길이', () => {
  const preset = presetFromReference(
    {
      fileName: 'food-ref.mp4',
      duration: 12,
      avgShot: 1.4,
      shots: [{ start: 0, end: 1.4 }, { start: 1.4, end: 2.8 }, { start: 2.8, end: 4.2 }, { start: 4.2, end: 6 }],
      motion: 0.02,
      brightness: 0.5,
      subtitleY: 76,
      confidence: 0.8,
    },
    [
      { id: 'opening', label: '오프닝', weight: 0.85 },
      { id: 'detail', label: '음식 완성', weight: 1 },
      { id: 'closing', label: '엔딩', weight: 1.2 },
    ],
    '내 맛집 스타일',
  );
  assert.equal(preset.name, '내 맛집 스타일');
  assert.equal(preset.targetLength, 12);
  assert.ok(Math.abs(preset.cutTempo - 1.4) < 1e-9);
  assert.equal(preset.subtitle.yPercent, 76);
  assert.equal(preset.roles.length, 3);
  assert.equal(preset.metrics?.shotCount, 4);
});

// ---------------------------------------------------------------- 모두비 컷: 구간 점수 · 초안
function fakeSource(id: string, duration = 6): SourceDoc {
  return {
    id,
    name: `${id}.mp4`,
    url: `blob:${id}`,
    duration,
    width: 1080,
    height: 1920,
    hasAudio: true,
    sizeBytes: 1000,
    addedAt: 0,
  };
}

function fakeMetrics(duration: number) {
  const metrics = [];
  for (let t = 0.25; t < duration; t += 0.5) {
    metrics.push({ t, brightness: 0.55, edge: 0.12, motion: t > 2 && t < 2.5 ? 0.3 : 0.02 });
  }
  return metrics;
}

test('구간 점수: 컷이 끼는 구간은 감점되고 후보는 겹치지 않는다', () => {
  const metrics = fakeMetrics(6);
  const segments = segmentCandidates(metrics, 6, 2, 6);
  assert.ok(segments.length > 1);
  for (let i = 0; i < segments.length; i += 1) {
    for (let j = i + 1; j < segments.length; j += 1) {
      const a = segments[i];
      const b = segments[j];
      assert.ok(a.start >= b.end - 0.05 || b.start >= a.end - 0.05, '후보 구간이 겹치면 안 된다');
    }
  }
  assert.ok(segments.every((segment) => segment.end <= 6.001));
});

test('구간 점수: 원본이 창보다 짧아도 0초에서 시작하는 후보를 만든다', () => {
  const segments = segmentCandidates(fakeMetrics(2.8), 2.8, 6, 4);
  assert.ok(segments.length > 0);
  assert.ok(segments.some((segment) => segment.start === 0));
  assert.ok(segments.every((segment) => segment.end <= 2.801));
});

test('초안: 원본 3개 + 메모 → 역할별 컷 3개 · 제목 · 메모 자막', () => {
  const sources = [fakeSource('a'), fakeSource('b'), fakeSource('c')];
  const analyses = new Map(
    sources.map((source) => [source.id, analyzeSourceMetrics(source.id, source.duration, fakeMetrics(source.duration))]),
  );
  const plan = buildDraftPlan({
    sources,
    analyses,
    preset: BUILTIN_PRESETS[0],
    memo: '우니크림파스타는 그릇을 긁어 먹었어요. 아귀 가라아게는 바삭했어요.',
    titleName: '오롯실비',
  });
  assert.equal(plan.clips.length, 3);
  assert.equal(plan.summary.title, '오롯실비');
  assert.ok(plan.texts.some((text) => text.hook && text.text === '오롯실비'), '제목');
  assert.ok(plan.texts.some((text) => !text.hook && text.text.includes('우니크림파스타')), '메모 자막');
  assert.ok(plan.clips.every((clip) => clip.trimEnd > clip.trimStart));
  assert.ok(plan.clips.every((clip) => clip.sourceId), '원본 식별자');
  assert.ok(plan.summary.totalLength > 0);
});

test('초안 재적용: 잠긴 컷·자막은 보존하고 나머지만 바꾼다', () => {
  const sources = [fakeSource('a'), fakeSource('b')];
  const analyses = new Map(
    sources.map((source) => [source.id, analyzeSourceMetrics(source.id, source.duration, fakeMetrics(source.duration))]),
  );
  const plan = buildDraftPlan({ sources, analyses, preset: BUILTIN_PRESETS[0], memo: '한 줄', titleName: '가게' });
  const base = applyDraftToProject(emptyProject(1080, 1920), plan, { presetId: 'food-30', memo: '한 줄' });
  const lockedClip = { ...base.clips[0], id: 'locked-clip', locked: true, trimStart: 1.1, trimEnd: 1.9 };
  const lockedText = { ...base.texts[0], id: 'locked-text', locked: true, text: '내가 쓴 자막' };
  const first = {
    ...base,
    clips: [lockedClip, ...base.clips.slice(1)],
    texts: [lockedText, ...base.texts.slice(1)],
  };
  const second = buildDraftPlan({ sources, analyses, preset: BUILTIN_PRESETS[1], memo: '다른 메모', titleName: '가게' });
  const applied = applyDraftToProject(first, second, { presetId: 'travel-20', memo: '다른 메모' });
  assert.ok(applied.clips.some((clip) => clip.id === 'locked-clip'), '잠긴 컷 보존');
  assert.ok(applied.texts.some((text) => text.id === 'locked-text' && text.text === '내가 쓴 자막'), '잠긴 자막 보존');
  assert.ok((applied.log ?? []).some((entry) => entry.kind === 'draft'));
});

test('역할별 목표 길이의 합은 목표 길이와 같다', () => {
  const roles = BUILTIN_PRESETS[0].roles;
  const lengths = roleDurations(roles, 30, true);
  const sum = lengths.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 30) < 0.05, `sum ${sum}`);
  const off = roleDurations(roles, 30, false);
  assert.ok(off.every((value) => value > 2 && value < 3.1));
});

test('대체 후보: 서로 다른 원본에서 최대 3개를 고른다', () => {
  const sources = [fakeSource('a'), fakeSource('b'), fakeSource('c'), fakeSource('d')];
  const analyses = new Map(
    sources.map((source) => [source.id, analyzeSourceMetrics(source.id, source.duration, fakeMetrics(source.duration))]),
  );
  const clips = analyses.get('a')!.segments.length
    ? [{ ...makeClip({ id: 'c1', srcUrl: 'blob:a', name: 'a.mp4', duration: 6, width: 1080, height: 1920, hasAudio: true }), sourceId: 'a', trimStart: 0.5, trimEnd: 2.5 }]
    : [];
  const candidates = rankCandidates(clips[0], sources, analyses, 3);
  assert.ok(candidates.length <= 3);
  assert.ok(candidates.length > 0);
  const unique = new Set(candidates.map((candidate) => candidate.sourceId));
  assert.equal(unique.size, candidates.length, '후보는 원본이 겹치지 않는다');
  assert.ok(candidates.every((candidate) => candidate.end <= 6.001));
});

// ---------------------------------------------------------------- 모두비 컷: 프로젝트 저장
test('프로젝트 스냅샷: blob URL 을 지우고, JSON 으로 왕복해도 편집 정보가 남는다', async () => {
  const source = fakeSource('a');
  const base = emptyProject(1080, 1920);
  const project = {
    ...base,
    name: '오롯실비 30초',
    memo: '우니크림파스타는 그릇을 긁어 먹었어요',
    sources: [source],
    clips: [
      {
        ...makeClip({ id: 'c1', srcUrl: source.url, name: source.name, duration: 6, width: 1080, height: 1920, hasAudio: true }),
        sourceId: 'a',
        locked: true,
        role: '오프닝',
      },
    ],
    texts: [
      {
        id: 't1',
        text: '긁어 먹은 파스타',
        start: 0.2,
        end: 3,
        x: 0.5,
        y: 0.8,
        fontSize: 7,
        font: 'pretendard',
        weight: 'bold',
        color: '#FFFFFF',
        accent: '#FFE14D',
        strokeColor: '#000000',
        strokeWidth: 0.1,
        boxOpacity: 0,
        boxColor: '#000000',
        preset: 'highlight' as const,
        anim: { ...DEFAULT_ANIM },
        hook: false,
        locked: true,
      },
    ],
    masks: [
      {
        id: 'm1',
        shape: 'rectangle' as const,
        mode: 'pixelate' as const,
        strength: 60,
        start: 1,
        end: 3,
        x: 0.3,
        y: 0.3,
        w: 0.3,
        h: 0.2,
        feather: 0.1,
        rotation: 0,
        roundness: 0.2,
        invert: false,
        keys: [{ t: 0, x: 0.3, y: 0.3, w: 0.3, h: 0.2 }],
        locked: true,
      },
    ],
  };
  const snapshot = makeSnapshot(project, BUILTIN_PRESETS[0]);
  assert.equal(snapshot.doc.clips[0].srcUrl, '');
  assert.equal(snapshot.doc.sources?.[0].url, '');
  assert.equal(snapshot.sourceRefs.length, 1);
  assert.equal(snapshot.doc.masks[0].keys.length, 1);

  const file = new File([snapshotToJson(snapshot)], 'p.modoovi.json', { type: 'application/json' });
  const parsed = await parseSnapshotFile(file);
  assert.equal(parsed.format, 'modoovi-cut');
  assert.equal(parsed.doc.texts[0].locked, true);
  assert.equal(parsed.doc.clips[0].locked, true);
  assert.equal(parsed.memo, project.memo);
});

test('프로젝트 재열기: 현재 열려 있는 같은 원본으로 참조를 되살린다', async () => {
  const source = fakeSource('a');
  const base = emptyProject(1080, 1920);
  const project = {
    ...base,
    sources: [source],
    clips: [
      {
        ...makeClip({ id: 'c1', srcUrl: source.url, name: source.name, duration: 6, width: 1080, height: 1920, hasAudio: true }),
        sourceId: 'a',
        trimStart: 1,
        trimEnd: 3,
      },
    ],
  };
  const snapshot = makeSnapshot(project, null);
  const result = await relinkSnapshot(snapshot, [], [source]);
  assert.equal(result.missing.length, 0);
  assert.equal(result.doc.clips[0].srcUrl, source.url);
  assert.equal(result.doc.clips[0].trimStart, 1);
  assert.equal(result.doc.sources?.length, 1);

  const empty = await relinkSnapshot(snapshot, [], []);
  assert.equal(empty.missing.length, 1);
  assert.equal(empty.missing[0].name, 'a.mp4');
  assert.equal(empty.doc.clips[0].srcUrl, '');
});

// ---------------------------------------------------------------- 말풍선 스티커
function sampleText(patch: Partial<TextDoc> = {}): TextDoc {
  return {
    id: 't-demo',
    text: '말풍선 자막',
    start: 0,
    end: 3,
    x: 0.5,
    y: 0.78,
    fontSize: 7,
    font: 'pretendard',
    weight: 'bold',
    color: '#FFFFFF',
    accent: '#FFE14D',
    strokeColor: '#000000',
    strokeWidth: 0.1,
    boxOpacity: 0,
    boxColor: '#000000',
    preset: 'highlight',
    anim: { ...DEFAULT_ANIM },
    hook: false,
    ...patch,
  };
}

test('말풍선: 모양 6 · 색 18 · 꼬리 9 조합이 모두 값을 갖고 기본값이 imessage/bottom 이다', () => {
  assert.equal(BUBBLE_SHAPES.length, 6);
  // 2026-12-15 크로플(VLLO) 유광 그라데이션 7색 + 얇은 테두리 2색을 더해 18색
  assert.equal(BUBBLE_COLORS.length, 18);
  assert.equal(BUBBLE_TAILS.length, 9);
  for (const id of BUBBLE_COLORS) {
    const pal = BUBBLE_PALETTE[id];
    assert.ok(pal && pal.fill && pal.text, `색 ${id} 팔레트가 있어야 한다`);
    if (pal.grad) assert.equal(pal.grad.length, 2, `색 ${id} 그라데이션은 두 색`);
  }
  const bubble = newBubble('b1');
  assert.equal(bubble.shape, 'imessage');
  assert.equal(bubble.tail, 'bottom');
  assert.ok(bubble.size > 0 && bubble.size <= 14);
  assert.ok(bubble.x > 0 && bubble.x < 1 && bubble.y > 0 && bubble.y < 1);
  assert.equal(bubble.start, null, '기본은 영상 전체');
});

test('말풍선: 여백·꼬리 크기가 글자 크기에 비례하고 모양마다 다르다', () => {
  for (const kind of BUBBLE_SHAPES) {
    const small = bubbleMetrics(kind, 20);
    const big = bubbleMetrics(kind, 60);
    assert.ok(small.padX > 0 && small.padY > 0);
    assert.ok(small.tailBase > 0 && small.tailLen > 0);
    assert.ok(big.padX > small.padX, `${kind}: 글자가 커지면 여백도 커진다`);
    assert.ok(big.tailLen > small.tailLen);
  }
  const radii = new Set(BUBBLE_SHAPES.map((kind) => bubbleMetrics(kind, 40).radius));
  assert.ok(radii.size >= 4, '모양마다 둥글기가 달라야 한다');
});

test('말풍선: 예상 크기가 캔버스 밖으로 나가지 않는다', () => {
  for (const shape of BUBBLE_SHAPES) {
    const bubble = { ...newBubble('b2'), shape, text: '조금 긴 말풍선 문구입니다' };
    const { w, h } = estimateBubbleSize(bubble, 1080, 1920);
    assert.ok(w <= 1080 && h <= 1920, `${shape}: ${w}x${h}`);
  }
});

test('말풍선: 바탕 밝기 판정이 검정·카톡옐로우에서 뒤집히지 않는다', () => {
  assert.equal(isLightColor('#FFFFFF'), true);
  assert.equal(isLightColor('#141414'), false);
  assert.equal(isLightColor('#FEE500'), true);
  assert.equal(isLightColor('#0A84FF'), false);
});

test('자막 프리셋: 빈속 3D·네온 글로우·말풍선이 TextDoc 필드로 내려온다', () => {
  const base = sampleText();
  const hollowDef = PRESETS.find((p) => p.id === 'hollow-3d')!;
  const glowDef = PRESETS.find((p) => p.id === 'glow-soft')!;
  const bubbleDef = PRESETS.find((p) => p.id === 'cut-bubble')!;
  assert.ok(hollowDef && glowDef && bubbleDef, '세 프리셋이 목록에 있어야 한다');

  const hollow = subtitleTextPatch(hollowDef, base);
  assert.equal(hollow.hollow, true);
  assert.ok((hollow.strokeWidth ?? 0) > 0.02, '빈속은 외곽선이 있어야 보인다');
  assert.ok((hollow.shadow ?? 0) > 0.1, '깊은 그림자');

  const glow = subtitleTextPatch(glowDef, base);
  assert.ok((glow.glow ?? 0) > 0.5);
  assert.equal(glow.hollow, false);
  assert.ok((glow.strokeWidth ?? 0) === 0, '글로우는 외곽선 없이');

  const bubble = subtitleTextPatch(bubbleDef, base);
  assert.equal(bubble.boxTail, 'bottom');
  assert.ok((bubble.boxOpacity ?? 0) > 0.9);
  assert.equal(bubble.hollow, false);
  assert.equal(bubble.preset, 'cut-bubble');

  // 폰트·크기는 사용자가 고른 값을 지킨다(빈속/글로우는 폰트를 바꿔도 유지)
  const keep = subtitleTextPatch(hollowDef, sampleText({ fontSize: 12, font: 'gmarket' }));
  assert.ok(!('fontSize' in keep));
});

test('후킹 프리셋: 말풍선 카드·빈속·글로우 장식이 hookStyle 로 저장된다', () => {
  const base = sampleText({ hook: true });
  const bubbleDef = HOOK_PRESETS.find((p) => p.id === 'cut-bubble')!;
  const hollowDef = HOOK_PRESETS.find((p) => p.id === 'cut-hollow')!;
  const glowDef = HOOK_PRESETS.find((p) => p.id === 'cut-glow')!;
  assert.ok(bubbleDef && hollowDef && glowDef, '세 타이틀 프리셋이 있어야 한다');

  const bubble = hookTextPatch(bubbleDef, base, { keepText: true });
  assert.ok(bubble.hookStyle?.decor?.bubbleTitle, '말풍선 카드 장식');
  assert.equal(bubble.hookStyle?.decor?.bubbleTitle?.tail, 'bottom');
  assert.equal(bubble.hookStyle?.decor?.tag?.tail, 'bottom-left');

  const hollow = hookTextPatch(hollowDef, base, { keepText: true });
  assert.equal(hollow.hookStyle?.hollow, true);
  assert.ok((hollow.hookStyle?.strokeWidth ?? 0) > 0.02);

  const glow = hookTextPatch(glowDef, base, { keepText: true });
  assert.ok((glow.hookStyle?.glow ?? 0) > 0.5);
  assert.equal(glow.hookStyle?.hollow, false);
});

test('프리셋 목록: 기존 ID 는 그대로 두고 새 프리셋만 더한다', () => {
  const subtitleIds = PRESETS.map((p) => p.id);
  for (const id of ['highlight', 'bounce', 'box', 'outline', 'jiggle', 'plain', 'cut-fill-outline', 'cut-lime', 'cut-clean', 'cut-white-label', 'cut-square-box']) {
    assert.ok(subtitleIds.includes(id as never), `자막 프리셋 ${id}`);
  }
  assert.ok(subtitleIds.includes('cut-bubble'));
  assert.ok(subtitleIds.includes('hollow-3d'));
  assert.ok(subtitleIds.includes('glow-soft'));

  const hookIds = HOOK_PRESETS.map((p) => p.id);
  for (const id of ['reviewming', 'vlog', 'blackbox', 'badge', 'pastel-bars', 'color-outline-badge', 'torn-paper', 'travel-bracket', 'cut-01', 'cut-01b', 'cut-02', 'cut-03', 'cut-04', 'cut-05']) {
    assert.ok(hookIds.includes(id as never), `타이틀 프리셋 ${id}`);
  }
  for (const id of ['cut-bubble', 'cut-hollow', 'cut-glow']) assert.ok(hookIds.includes(id as never), id);
  // 빠른 툴바는 cut- 접두어만 모아 보여 준다
  assert.ok(HOOK_PRESETS.filter((p) => p.id.startsWith('cut-')).length >= 9);
});

test('자막 프리셋: 각진 박스 클린이 반지름 0·좁은 자간으로 TextDoc 에 내려온다', () => {
  const def = PRESETS.find((p) => p.id === 'cut-square-box')!;
  assert.ok(def, '각진 박스 프리셋이 목록에 있어야 한다');
  const patch = subtitleTextPatch(def, sampleText({ boxRadius: 0.5, letterSpacing: 0.05 }));
  assert.equal(patch.preset, 'cut-square-box');
  assert.equal(patch.boxRadius, 0, '모서리 반지름 0 = 각진 네모');
  assert.equal(patch.letterSpacing, -0.02);
  assert.equal(patch.shadow, 0);
  assert.equal(patch.strokeWidth, 0);
  assert.ok((patch.boxOpacity ?? 0) > 0.9);
  // 다른 프리셋으로 바꾸면 반지름·자간이 비워져 기본값으로 돌아간다
  const plain = subtitleTextPatch(PRESETS.find((p) => p.id === 'plain')!, sampleText({ preset: 'cut-square-box', boxRadius: 0, letterSpacing: -0.02 }));
  assert.equal(plain.boxRadius, undefined);
  assert.equal(plain.letterSpacing, undefined);
});

test('자간: 음수면 줄 너비·박스 너비가 줄고, 0이면 기존 너비와 같다', () => {
  const cue = { id: 'ls', start: 0, end: 3, text: '안녕하세요 자막입니다', words: [] };
  const measure = (text: string) => [...text].length * 10;
  const base = { ...DEFAULT_STYLE, boxOpacity: 0.97, fontSize: 10, maxWidthPct: 100 };
  const zero = computeLayout(cue, { ...base, letterSpacing: 0 }, 2000, 1000, measure);
  const tight = computeLayout(cue, { ...base, letterSpacing: -0.02 }, 2000, 1000, measure);
  const wide = computeLayout(cue, { ...base, letterSpacing: 0.1 }, 2000, 1000, measure);
  assert.ok(tight.lines[0].width < zero.lines[0].width, '음수 자간이면 줄이 좁아진다');
  assert.ok(wide.lines[0].width > zero.lines[0].width, '양수 자간이면 줄이 넓어진다');
  assert.ok((tight.box?.w ?? 0) < (zero.box?.w ?? 0), '박스 너비도 함께 줄어든다');
  // 단어 안 간격 4+4곳 + 단어 사이 1곳 = 자간 9곳 × (-0.02 × fontPx 100) = -18px
  assert.equal(zero.lines[0].width - tight.lines[0].width, 18);
  // 토큰 x 간격에도 자간이 반영된다
  const [t0, t1] = tight.lines[0].tokens;
  assert.ok(t1.x - (t0.x + t0.w) < 100 * 0.3, '단어 사이 간격도 자간만큼 좁아진다');
});

// ---------------------------------------------------------------- 오뜨 캡컷 자막 세트
test('오뜨: 타이틀 6종이 고유 id · 샘플 문구 · 장식을 갖는다', () => {
  const ids = [
    'ohtteu-y2k-walk',
    'ohtteu-cafe-dot',
    'ohtteu-tokyo-emoji',
    'ohtteu-kitsch-burgundy',
    'ohtteu-neon-pink',
    'ohtteu-ballet-pastel',
  ];
  for (const id of ids) {
    const def = HOOK_PRESETS.find((p) => p.id === id);
    assert.ok(def, `타이틀 ${id} 가 있어야 한다`);
    assert.ok(def.sampleTitle.trim().length > 0, `${id} 샘플 문구`);
    assert.ok(def.name.includes('오뜨'), `${id} 이름에 출처`);
  }
  // 로컬 산책 Y2K — 기울인 라임 라벨(-8°) + 라벤더·흰 줄별 외곽선
  const y2k = HOOK_PRESETS.find((p) => p.id === 'ohtteu-y2k-walk')!;
  assert.equal(y2k.style.decor?.tag?.background, '#BBFF9C');
  assert.equal(y2k.style.decor?.tag?.rotate, -8);
  assert.deepEqual(y2k.style.decor?.lineStrokeColors, ['#E2BEFF', '#FFFFFF']);
  assert.equal(y2k.style.font, 'hankyoreh');
  // 느좋 카페 — 시간 배지는 갈무리(Galmuri) 도트 글꼴
  const dot = HOOK_PRESETS.find((p) => p.id === 'ohtteu-cafe-dot')!;
  assert.equal(dot.style.decor?.tag?.font, 'galmuri');
  assert.equal(dot.style.decor?.tag?.background, '#CBFAFB');
  // 도쿄 · 잘산템 — 회전한 흰 원 이모지 데코
  const tokyo = HOOK_PRESETS.find((p) => p.id === 'ohtteu-tokyo-emoji')!;
  assert.equal(tokyo.style.decor?.emoji?.text, '✈️');
  assert.ok(Math.abs(tokyo.style.decor?.emoji?.rotate ?? 0) > 10, '이모지를 돌려 붙인다');
  const pink = HOOK_PRESETS.find((p) => p.id === 'ohtteu-neon-pink')!;
  assert.equal(pink.style.decor?.emoji?.text, '🛍️');
  assert.notEqual(pink.style.decor?.emoji?.border, 'none', '잘산템 이모지는 핑크 테두리');
  // 키치 명조 — 마지막 줄은 버건디 네모 박스, 그림자는 버건디
  const kitsch = HOOK_PRESETS.find((p) => p.id === 'ohtteu-kitsch-burgundy')!;
  assert.equal(kitsch.style.decor?.labelBox, true);
  assert.equal(kitsch.style.decor?.labelBoxColor, '#D2386C');
  assert.equal(kitsch.style.decor?.textShadowColor, '#D2386C');
  // 발레코어 — 더스티핑크·라임 바
  const ballet = HOOK_PRESETS.find((p) => p.id === 'ohtteu-ballet-pastel')!;
  assert.equal(ballet.style.decor?.bars, true);
  assert.deepEqual(ballet.style.decor?.barColors, ['#E6CAD5', '#C2FFA6']);
});

test('오뜨: 자막 6종이 색·외곽선·박스를 정하고 TextDoc 으로 내려간다', () => {
  const ids = [
    'ohtteu-lime-neon',
    'ohtteu-cream-label',
    'ohtteu-sky-dot',
    'ohtteu-burgundy-box',
    'ohtteu-magenta-outline',
    'ohtteu-ballet-pastel',
  ];
  for (const id of ids) {
    const def = PRESETS.find((p) => p.id === id);
    assert.ok(def, `자막 ${id} 가 있어야 한다`);
    assert.ok(def.style.color || def.style.boxColor, `${id} 는 글자색이나 박스를 정한다`);
  }

  // 외곽선 자막 — 형광연두 / 마젠타
  const lime = subtitleTextPatch(PRESETS.find((p) => p.id === 'ohtteu-lime-neon')!, sampleText());
  assert.equal(lime.color, '#C2FFA6');
  assert.equal(lime.strokeColor, '#000000');
  assert.ok((lime.strokeWidth ?? 0) > 0.1);
  const magenta = subtitleTextPatch(PRESETS.find((p) => p.id === 'ohtteu-magenta-outline')!, sampleText());
  assert.equal(magenta.color, '#FF01B4');

  // 박스 자막 — 파스텔하늘 도트 배지 / 버건디 박스
  const sky = subtitleTextPatch(PRESETS.find((p) => p.id === 'ohtteu-sky-dot')!, sampleText());
  assert.equal(sky.boxColor, '#CBFAFB');
  assert.equal(sky.boxOpacity, 1);
  assert.equal(sky.font, 'galmuri');
  const burgundy = subtitleTextPatch(PRESETS.find((p) => p.id === 'ohtteu-burgundy-box')!, sampleText());
  assert.equal(burgundy.boxColor, '#D2386C');
  assert.equal(burgundy.color, '#D0F1FF');

  // 줄별 파스텔 박스 — 발레코어
  const ballet = subtitleTextPatch(PRESETS.find((p) => p.id === 'ohtteu-ballet-pastel')!, sampleText());
  assert.equal(ballet.lineBox, 'per-line');
  assert.deepEqual(ballet.lineBoxColors, ['#E6CAD5', '#C2FFA6']);
});

test('오뜨: 타이틀 패치가 줄별 색·외곽선·이모지·버건디 그림자를 실어 보낸다', () => {
  const base = sampleText({ hook: true });
  const y2k = hookTextPatch(HOOK_PRESETS.find((p) => p.id === 'ohtteu-y2k-walk')!, base);
  assert.equal(y2k.text, '망원동\n비밀산책코스');
  assert.equal(y2k.font, 'hankyoreh');
  assert.deepEqual(y2k.hookStyle?.decor?.lineStrokeColors, ['#E2BEFF', '#FFFFFF']);
  assert.equal(y2k.hookStyle?.decor?.tag?.rotate, -8);

  const tokyo = hookTextPatch(HOOK_PRESETS.find((p) => p.id === 'ohtteu-tokyo-emoji')!, base, { keepText: true });
  assert.equal(tokyo.hookStyle?.decor?.emoji?.text, '✈️');
  assert.ok(tokyo.hookStyle?.decor?.footTag, '도쿄 타이틀은 아래 흰 알약 배지를 단다');

  const kitsch = hookTextPatch(HOOK_PRESETS.find((p) => p.id === 'ohtteu-kitsch-burgundy')!, base, { keepText: true });
  assert.equal(kitsch.hookStyle?.decor?.textShadowColor, '#D2386C');
  assert.equal(kitsch.hookStyle?.decor?.labelBoxColor, '#D2386C');
});

test('오뜨 카드뉴스: 테마 13 · 자막 스타일 15 · 라벨 팔레트 14 · 서브 태그 10', () => {
  assert.equal(THEMES.length, 13);
  for (const id of ['ohtteu-y2k', 'ohtteu-cafe', 'ohtteu-tokyo', 'ohtteu-kitsch', 'ohtteu-neon-pink', 'ohtteu-ballet', 'salguunni']) {
    const t = getTheme(id);
    assert.equal(t.id, id, `테마 ${id}`);
    // 보라님이 싫어하는 동글동글 파스텔 blob 배경은 쓰지 않는다
    assert.notEqual(t.deco, 'blob', `${id} 는 blob 배경 금지`);
    assert.ok(t.swatch.length === 3);
  }
  // 살구언니(@salguunni) 다크 피드백 — 딥 차콜 배경 · 핑크 헤드라인 · 핫핑크 라벨
  const salguunni = getTheme('salguunni');
  assert.equal(salguunni.style.bgType, 'solid');
  assert.equal(salguunni.style.bgSolid, '#161616');
  assert.equal(salguunni.style.accent, '#FF6EA8');
  assert.ok(CARD_LAYOUTS.includes('feedback'), '다크 피드백 캡처형 레이아웃이 있다');
  assert.equal(CAPTION_PRESETS.length, 15);
  for (const id of ['ohtteu-y2k', 'ohtteu-dot', 'ohtteu-tokyo', 'ohtteu-burgundy', 'ohtteu-neon-pink', 'ohtteu-ballet'] as const) {
    assert.equal(captionPreset(id).id, id);
    // 밝은 카드에서도 글자가 사라지지 않게 textColor 를 정한다
    const patch = captionPatch({ ...DEFAULT_STYLE, bgType: 'solid', bgSolid: '#FFFFFF' } as never, id);
    assert.ok(patch.textColor, `${id} 자막 스타일은 글자색을 정한다`);
    assert.ok(patch.subTagStyle, `${id} 자막 스타일은 서브 태그를 정한다`);
  }
  assert.equal(LABEL_PALETTES.length, 14);
  for (const id of ['ohtteu-lime', 'ohtteu-cream', 'ohtteu-sky', 'ohtteu-burgundy', 'ohtteu-magenta', 'ohtteu-dustypink']) {
    assert.ok(labelPalette(id).fill.startsWith('#'), `라벨 ${id}`);
  }
  assert.equal(SUB_TAG_STYLES.length, 10);
  for (const s of ['lime-tag', 'dot-badge', 'burgundy-box'] as const) {
    assert.ok(SUB_TAG_STYLES.includes(s), `서브 태그 ${s}`);
  }
});

test('카드뉴스 도형 레이어: 테마 장식이 개별 선·도형으로 펼쳐지고 카드에 저장된다', () => {
  const pixel = themeShapes('pixel', getTheme('retro').style, 1350);
  assert.equal(pixel.length, 8, '레트로 픽셀 = 4면 테두리 + 모서리 4개');
  for (const name of ['윗 테두리', '아래 테두리', '왼쪽 테두리', '오른쪽 테두리']) {
    assert.ok(pixel.some((s) => s.name === name), `개별 선 ${name}`);
  }
  for (const s of pixel) {
    assert.ok(s.w > 0 && s.h > 0, `${s.name} 크기`);
    assert.ok(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100, `${s.name} 위치 %`);
  }
  const browser = themeShapes('browser', getTheme('taptap').style, 1350);
  assert.ok(browser.length >= 8, '브라우저 창은 테두리·바·점·주소창으로 쪼개진다');
  assert.ok(browser.some((s) => s.name === '브라우저 창 테두리'));
  // 4면 외곽선 추가 템플릿은 선 4개가 따로 — 옆면 하나만 뺄 수 있다
  const tpl = templateShapes('outline4', getTheme('taptap').style, 1350);
  assert.equal(tpl.length, 4);
  assert.deepEqual(tpl.map((s) => s.name), ['윗 테두리', '아래 테두리', '왼쪽 테두리', '오른쪽 테두리']);
  // % 좌표가 실제 캔버스 픽셀 사각형으로 바뀐다
  const draw = shapesToDrawables(pixel, 1080, 1350);
  assert.equal(draw.rects.length, 8);
  const top = draw.rects.find((r) => r.h > 0 && Math.abs(r.h - 12) < 0.5);
  assert.ok(top, '픽셀 윗 테두리 두께 12px 이 캔버스 픽셀로 환산된다');
});

test('카드뉴스 테마 적용: 글자 서식(touched)과 내가 만진 도형 레이어를 지킨다', () => {
  const baseStyle = styleFromTheme('taptap');
  const doc: Doc = {
    themeId: 'taptap',
    ratio: '4:5',
    cards: [
      { id: 'c1', role: 'cover', title: 'A', body: 'B', style: { ...baseStyle, titleSize: 132 }, touched: ['titleSize'] },
      {
        id: 'c2',
        role: 'body',
        title: 'C',
        body: 'D',
        style: styleFromTheme('taptap'),
        shapes: [{ id: 'sh_my', name: '내 사각형', kind: 'rect', x: 10, y: 10, w: 20, h: 20, fill: '#FF0000', from: 'user' }],
        shapesTouched: true,
      },
    ],
    watermark: { on: false, text: '', position: 'bottom-left', size: 26, opacity: 1, color: null },
    pageNumber: { on: false, position: 'bottom-right', style: 'plain', size: 26 },
    showGuides: false,
    useBrackets: true,
    autoLayout: false,
  };
  const { doc: next } = applyThemeDetailed(doc, 'retro', false);
  assert.equal(next.themeId, 'retro');
  // 1번 장: 내가 맞춘 제목 크기는 유지, 도형은 새 테마(레트로 픽셀 8개)로 펼쳐진다
  assert.equal(next.cards[0].style.titleSize, 132, '직접 바꾼 글자 크기는 유지');
  assert.equal(next.cards[0].style.titleFont, 'Galmuri11', '안 만진 글자 서체는 새 테마 것으로');
  assert.equal(next.cards[0].shapes?.length, 8);
  // 2번 장: 내가 만진 도형 레이어는 테마를 다시 골라도 그대로
  assert.equal(next.cards[1].shapes?.length, 1);
  assert.equal(next.cards[1].shapes?.[0].name, '내 사각형');
  // 강제 초기화(force) 때만 테마 장식으로 되돌아간다
  const forced = applyThemeDetailed(doc, 'retro', true).doc;
  assert.equal(forced.cards[1].shapes?.length, 8);
  assert.equal(forced.cards[1].shapesTouched, undefined);
  assert.equal(forced.cards[0].style.titleSize, 76);
});

test('프레임 장식: 브라우저·픽셀 프레임 기본값이 꺼진 상태로 있고 비율 값을 품는다', () => {
  assert.equal(DEFAULT_OVERLAYS.browserFrame?.enabled, false);
  assert.equal(DEFAULT_OVERLAYS.pixelFrame?.enabled, false);
  assert.ok((DEFAULT_OVERLAYS.browserFrame?.radius ?? 0) > 0);
  assert.ok((DEFAULT_OVERLAYS.pixelFrame?.thickness ?? 0) > 0);
  assert.equal(DEFAULT_STYLE.boxTail, undefined, '기존 자막 기본값은 꼬리 없음');
});

test('프로젝트 스냅샷: 말풍선 스티커가 JSON 왕복에 살아남는다', async () => {
  const base = emptyProject(1080, 1920);
  const bubble = { ...newBubble('bb1'), text: '안녕', shape: 'comic' as const, style: 'coral' as const, tail: 'top-left' as const, rotate: -8 };
  const project = { ...base, bubbles: [bubble] };
  const snapshot = makeSnapshot(project, null);
  assert.equal(snapshot.doc.bubbles?.length, 1);
  const parsed = await parseSnapshotFile(
    new File([snapshotToJson(snapshot)], 'bubble.modoovi.json', { type: 'application/json' }),
  );
  assert.equal(parsed.doc.bubbles?.[0].text, '안녕');
  assert.equal(parsed.doc.bubbles?.[0].shape, 'comic');
  assert.equal(parsed.doc.bubbles?.[0].style, 'coral');
  assert.equal(parsed.doc.bubbles?.[0].tail, 'top-left');
  assert.equal(parsed.doc.bubbles?.[0].rotate, -8);
});

void Promise.all(pending).then(() => {
  console.log(`\n엔진 테스트 ${passed}개 통과`);
});