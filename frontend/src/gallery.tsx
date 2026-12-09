/**
 * 프리셋 연락 시트 — 배포 화면이 아니라 **확인용** 페이지.
 *
 * `gallery.html` 이 부르며, 앱과 똑같은 캔버스 렌더러(`drawHook`·`drawSubtitles`)로
 * 모든 자막·타이틀 프리셋을 한 장에 늘어놓는다. 미리보기와 내보내기가 같은
 * 함수를 지나므로, 여기서 보이는 모습이 곧 영상에 찍히는 모습이다.
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { drawSubtitles } from './lib/preview';
import { drawHook } from './lib/hook-draw';
import { ensureFont, ensureFontsLoaded } from './design-kit/fonts';
import { COLOR_CHIPS, DEFAULT_DECOR, DEFAULT_HOOK, DEFAULT_OVERLAYS, DEFAULT_STYLE, HOOK_PRESETS, PRESETS } from './design-kit/presets';
import {
  BUBBLE_COLORS,
  BUBBLE_COLOR_LABEL,
  BUBBLE_SHAPES,
  BUBBLE_SHAPE_LABEL,
  BUBBLE_TAILS,
  BUBBLE_TAIL_LABEL,
  drawBubbleStickers,
  newBubble,
} from './design-kit/bubbles';
import { drawFrames } from './design-kit/widgets';
import type { BubbleColorId, BubbleShapeKind, Cue, HookTitle, OverlayState, SubtitleStyle } from './types';

const HOOK_W = 270;
const HOOK_H = 480;

/** 카드 배경 — 사진 대신 쓰는 그라데이션(개인 사진 없이 어두운 영상 위 느낌) */
function paintBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, seed: number): void {
  const hue = 205 + (seed % 5) * 12;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, `hsl(${hue}, 34%, 62%)`);
  grad.addColorStop(0.55, `hsl(${hue + 12}, 22%, 38%)`);
  grad.addColorStop(1, `hsl(${hue - 8}, 18%, 20%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 5; i += 1) {
    const r = W * (0.12 + ((seed + i * 37) % 40) / 100);
    ctx.beginPath();
    ctx.arc(W * (0.2 + ((seed + i * 53) % 60) / 100), H * (0.15 + ((seed + i * 29) % 60) / 100), r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function buildHook(index: number): HookTitle {
  const def = HOOK_PRESETS[index];
  const decor = { ...DEFAULT_DECOR, ...(def.style.decor ?? {}) };
  return {
    ...DEFAULT_HOOK,
    ...def.style,
    enabled: true,
    preset: def.id,
    title: def.sampleTitle,
    subtext: def.sampleSub,
    speedLines: { ...DEFAULT_HOOK.speedLines, ...(def.style.speedLines ?? {}) },
    decor,
  };
}

function buildSubtitle(index: number): SubtitleStyle {
  const def = PRESETS[index];
  return { ...DEFAULT_STYLE, ...def.style, preset: def.id };
}

function Card({ draw, name, id, wide }: { draw: (canvas: HTMLCanvasElement) => void; name: string; id: string; wide?: boolean }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (canvas) draw(canvas);
  }, [canvas, draw]);
  return (
    <div className="card">
      <canvas ref={setCanvas} width={wide ? 480 : HOOK_W * 2} height={wide ? 270 : HOOK_H * 2}
        style={{ width: wide ? 240 : 180, height: wide ? 135 : 320 }} />
      <div className="name">{name}</div>
      <div className="id">{id}</div>
    </div>
  );
}

function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      await ensureFontsLoaded();
      const ids = new Set<string>();
      HOOK_PRESETS.forEach((def) => {
        if (def.style.font) ids.add(def.style.font);
        def.style.decor?.lineFonts?.forEach((id) => ids.add(id));
        if (def.style.decor?.tag?.font) ids.add(def.style.decor.tag.font);
      });
      PRESETS.forEach((def) => {
        if (def.style.font) ids.add(def.style.font);
      });
      COLOR_CHIPS.forEach((chip) => ids.add(chip.font));
      await Promise.all([...ids].map((id) => ensureFont(id)));
      await document.fonts.ready;
      setReady(true);
    })();
  }, []);

  if (!ready) return <p style={{ padding: '0 26px', color: '#98a2b3' }}>폰트 불러오는 중…</p>;

  return (
    <>
      <section>
        <h2>후킹 타이틀 프리셋 {HOOK_PRESETS.length}종</h2>
        <div className="grid">
          {HOOK_PRESETS.map((def, i) => (
            <Card
              key={def.id}
              name={def.name}
              id={def.id}
              draw={(canvas) => {
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                const scale = canvas.width / HOOK_W;
                ctx.setTransform(scale, 0, 0, scale, 0, 0);
                paintBackdrop(ctx, HOOK_W, HOOK_H, i);
                const hook = buildHook(i);
                drawHook(ctx, hook, HOOK_W, HOOK_H, 12);
              }}
            />
          ))}
        </div>
      </section>

      <section>
        <h2>본문 자막 스타일 {PRESETS.length}종</h2>
        <div className="grid">
          {PRESETS.map((def, i) => (
            <Card
              key={def.id}
              name={def.name}
              id={def.id}
              draw={(canvas) => {
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                const scale = canvas.width / HOOK_W;
                ctx.setTransform(scale, 0, 0, scale, 0, 0);
                paintBackdrop(ctx, HOOK_W, HOOK_H, i + 3);
                const style = buildSubtitle(i);
                const cue: Cue = {
                  id: `g-${def.id}`,
                  start: 0,
                  end: 4,
                  text: '오늘은 릴스 자막 스타일',
                  words: [],
                };
                drawSubtitles(ctx, [cue], { ...style, fontSize: Math.max(5, Math.min(7, style.fontSize)) }, 1, HOOK_W, HOOK_H);
              }}
            />
          ))}
        </div>
      </section>

      <section className="wide">
        <h2>컬러 조합 {COLOR_CHIPS.length}종 @taptap_mkt</h2>
        <div className="grid">
          {COLOR_CHIPS.map((chip, i) => (
            <Card
              key={chip.id}
              wide
              name={chip.name}
              id={chip.substitutedFrom ? `${chip.id} · 대체 ${chip.substitutedFrom}` : chip.id}
              draw={(canvas) => {
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                const W = 270;
                const H = 152;
                const scale = canvas.width / W;
                ctx.setTransform(scale, 0, 0, scale, 0, 0);
                paintBackdrop(ctx, W, H, i + 6);
                const style: SubtitleStyle = {
                  ...DEFAULT_STYLE,
                  font: chip.font,
                  weight: chip.weight,
                  color: chip.color,
                  boxColor: chip.background,
                  boxOpacity: 1,
                  strokeWidth: 0,
                  fontSize: 9,
                  yPercent: 50,
                  preset: 'plain',
                };
                drawSubtitles(ctx, [{ id: chip.id, start: 0, end: 4, text: chip.name.split(' · ')[0], words: [] }], style, 1, W, H);
              }}
            />
          ))}
        </div>
      </section>

      <section id="bubble-shapes">
        <h2>말풍선 스티커 — 모양 {BUBBLE_SHAPES.length}종</h2>
        <div className="grid">
          {BUBBLE_SHAPES.map((kind, i) => (
            <Card
              key={kind}
              name={BUBBLE_SHAPE_LABEL[kind]}
              id={`shape: ${kind}`}
              draw={(canvas) => drawBubbleCard(canvas, { shape: kind, text: '이거 진짜\n대박이야', seed: i })}
            />
          ))}
        </div>
      </section>

      <section id="bubble-colors">
        <h2>말풍선 스티커 — 색 {BUBBLE_COLORS.length}종</h2>
        <div className="grid">
          {BUBBLE_COLORS.map((color, i) => (
            <Card
              key={color}
              name={BUBBLE_COLOR_LABEL[color]}
              id={`color: ${color}`}
              draw={(canvas) => drawBubbleCard(canvas, { color, text: '말풍선 색', seed: i + 20 })}
            />
          ))}
        </div>
      </section>

      <section id="bubble-tails">
        <h2>말풍선 스티커 — 꼬리 {BUBBLE_TAILS.length}방향</h2>
        <div className="grid">
          {BUBBLE_TAILS.map((tail, i) => (
            <Card
              key={tail}
              name={BUBBLE_TAIL_LABEL[tail]}
              id={`tail: ${tail}`}
              draw={(canvas) => drawBubbleCard(canvas, { tail, text: '꼬리 방향', seed: i + 40 })}
            />
          ))}
        </div>
      </section>

      <section id="frame-decor" className="wide">
        <h2>프레임 장식 — 브라우저 창 · 레트로 픽셀</h2>
        <div className="grid">
          {FRAME_CARDS.map((card) => (
            <Card key={card.id} wide name={card.name} id={card.id} draw={(canvas) => drawFrameCard(canvas, card)} />
          ))}
        </div>
      </section>
      <div style={{ height: 26 }} />
    </>
  );
}

/** 말풍선 하나를 9:16 배경 위에 — 앱과 같은 `drawBubbleStickers` 를 지난다. */
function drawBubbleCard(
  canvas: HTMLCanvasElement,
  cfg: { shape?: BubbleShapeKind; color?: BubbleColorId; tail?: (typeof BUBBLE_TAILS)[number]; text: string; seed: number },
): void {
  const W = HOOK_W;
  const H = HOOK_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintBackdrop(ctx, W, H, cfg.seed);
  const bubble = {
    ...newBubble(`g-${cfg.seed}`),
    ...(cfg.shape ? { shape: cfg.shape } : {}),
    ...(cfg.color ? { style: cfg.color } : {}),
    ...(cfg.tail ? { tail: cfg.tail } : {}),
    text: cfg.text,
    x: 0.5,
    y: 0.45,
    size: 7.4,
    rotate: 0,
    start: null,
    end: null,
  };
  drawBubbleStickers(ctx, [bubble], W, H, { t: 1 });
}

const FRAME_CARDS: { id: string; name: string; overlay: (base: OverlayState) => OverlayState; wide?: boolean }[] = [
  {
    id: 'browser-light',
    name: '브라우저 창 · 밝은',
    overlay: (base) => ({ ...base, browserFrame: { ...base.browserFrame!, enabled: true, tone: 'light', url: 'modoovi.cut' } }),
  },
  {
    id: 'browser-dark',
    name: '브라우저 창 · 어두운',
    overlay: (base) => ({ ...base, browserFrame: { ...base.browserFrame!, enabled: true, tone: 'dark', url: 'youtu.be/modoovi' } }),
  },
  {
    id: 'pixel',
    name: '레트로 픽셀 테두리',
    overlay: (base) => ({ ...base, pixelFrame: { ...base.pixelFrame!, enabled: true, color: '#1A1A1A', dots: true } }),
  },
  {
    id: 'pixel-lime',
    name: '픽셀 테두리 · 라임',
    overlay: (base) => ({ ...base, pixelFrame: { ...base.pixelFrame!, enabled: true, color: '#DBFE59', dots: true } }),
  },
];

function drawFrameCard(canvas: HTMLCanvasElement, card: (typeof FRAME_CARDS)[number]): void {
  const W = 270;
  const H = 152;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintBackdrop(ctx, W, H, 11);
  drawFrames(ctx, card.overlay(DEFAULT_OVERLAYS), W, H);
}

createRoot(document.getElementById('root')!).render(<App />);
