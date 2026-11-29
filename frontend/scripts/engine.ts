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
import { Ease, Track, key, animStateAt, transformAt, emptyAnimation } from '../src/engine/ease';
import { coverage, defaultShapeMask, shapeDistance } from '../src/engine/mask';
import { DEFAULT_GRADE, LOOKS, adjustIsDefault, resolveGrade } from '../src/engine/looks';
import { TimelineEditor, emptyProject, layoutSlots, makeClip, totalDuration, type ClipDoc } from '../src/engine/timeline';
import { blockRange, trimBlock } from '../src/engine/trim';
import { maskAt } from '../src/engine/renderer';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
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

console.log(`\n엔진 테스트 ${passed}개 통과`);
