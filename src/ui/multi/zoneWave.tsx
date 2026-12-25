// The wave of one of MULTI's samples, with the marks of its loop, which can be dragged, and where its notes are.
import { useRef } from 'react';
import { clamp } from '../../core/params';
import type { Zone } from '../../core/multi';
import type { PlayingNote } from '../../core/playPlace';
import { usePanel } from '../context';
import { prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import { drawPlaying } from '../playLines';
import type { Loop } from '../../core/wavFile';
import { colors } from '../themes';
import { faded } from '../../core/themes';

type Mark = 'from' | 'to';
/** The lowest and highest value in each column of the picture, of the sample as it is. */
interface Peaks { w: number; lo: Float32Array; hi: Float32Array }

function peaksOf(of: PlainWave, w: number): Peaks {
  const data = of.buffer.getChannelData(0);
  const lo = new Float32Array(w), hi = new Float32Array(w), per = data.length / w;
  for (let x = 0; x < w; x++) {
    const a = Math.floor(x * per), b = Math.min(data.length, Math.max(a + 1, Math.floor((x + 1) * per))), step = Math.max(1, Math.floor((b - a) / 300));
    let mn = 1, mx = -1;
    for (let i = a; i < b; i += step) { mn = Math.min(mn, data[i]); mx = Math.max(mx, data[i]); }
    lo[x] = mn; hi[x] = mx;
  }
  return { w, lo, hi };
}

/** A sample as it is, without a loop, and how many samples its file has. Its buffer is asked for the sound only as it is drawn: Firefox empties the arrays it gave once the buffer plays. */
export interface PlainWave { buffer: AudioBuffer; frames: number; secs: number }

/** The picture. playing: the notes of this zone heard now. wave: null while it loads or when it is missing. onLoop: the loop is being dragged; onBegin comes first. name: written over it, for one that shows only because it plays; still: its loop cannot be dragged now. */
export function ZoneWave({ zone, playing, wave, name, still, note, tip, onBegin, onLoop }: { zone: Zone; playing(): PlayingNote[]; wave: PlainWave | null; name?: string; still?: boolean; note: string; tip: string; onBegin(): void; onLoop(l: Loop): void }) {
  const { spec } = usePanel();
  const cv = useRef<HTMLCanvasElement>(null), cache = useRef(new WeakMap<PlainWave, Peaks>()), grab = useRef<Mark | null>(null), hot = useRef<Mark | null>(null);

  useRaf(() => {
    const c = prepareCanvas(cv.current);
    if (!c) return;
    const { g, W, H } = c;
    g.fillStyle = colors().screenSoft;
    g.fillRect(0, 0, W, H);
    g.font = '600 12px "Barlow Condensed", sans-serif';
    if (!wave) {
      g.fillStyle = colors().screenDim;
      g.textAlign = 'center';
      g.fillText(note, W / 2, H / 2 + 4);
      return;
    }
    // Those of all samples are kept, as they take turns while it plays
    let peaks = cache.current.get(wave);
    if (peaks?.w !== W) cache.current.set(wave, (peaks = peaksOf(wave, W)));
    const { lo, hi } = peaks, half = H / 2 - 3;
    g.fillStyle = spec.def.color;
    for (let x = 0; x < W; x++) g.fillRect(x, H / 2 - hi[x] * half, 1, Math.max(1, (hi[x] - lo[x]) * half));
    const { loop } = zone, span = loop && ([loop.from, Math.min(loop.to, wave.frames)].map(f => (f / wave.frames) * W) as [number, number]);
    if (span) {
      const [from, to] = span, lit = grab.current ?? hot.current;
      g.fillStyle = faded(colors().info, .16);
      g.fillRect(from, 0, to - from, H);
      // What comes after the loop is never heard
      g.fillStyle = faded(colors().screenShade, .68);
      g.fillRect(to, 0, W - to, H);
      for (const [id, x] of [['from', from], ['to', to]] as const) {
        const on = lit === id;
        g.fillStyle = on ? colors().trace : colors().screenBright;
        g.fillRect(Math.round(x) - 0.75, 0, on ? 2 : 1.5, H);
        g.beginPath();
        g.moveTo(x, 0); g.lineTo(x + (id === 'from' ? 7 : -7), 0); g.lineTo(x, 8);
        g.fill();
      }
    }
    drawPlaying(g, playing(), W, H, span);
    g.textAlign = 'left';
    g.fillStyle = colors().screenInk;
    g.fillText(`${wave.secs.toFixed(2)} s`, 4, H - 5);
    if (name) g.fillText(name, 4, 13, W - 8);
  });

  const frame = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect(), z = c.offsetWidth ? r.width / c.offsetWidth : 1;
    return Math.round(clamp(((e.clientX - r.left) / z - c.clientLeft) / c.clientWidth, 0, 1) * (wave?.frames ?? 0));
  };
  const nearest = (f: number, l: Loop): Mark => (Math.abs(f - l.from) < Math.abs(f - l.to) || (l.from === l.to && f < l.from) ? 'from' : 'to');
  const move = (m: Mark, f: number) => {
    const l = zone.loop;
    if (l) onLoop(m === 'from' ? { ...l, from: Math.min(f, l.to - 1) } : { ...l, to: Math.max(f, l.from + 1) });
  };
  const drop = () => { grab.current = null; };
  return (
    <canvas ref={cv} className={'wave mlt-wave' + (zone.loop && !still ? '' : ' still')} data-tip={tip} data-tip-title="Wave"
      onPointerDown={e => {
        if (e.button !== 0 || !wave || !zone.loop || still) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const f = frame(e);
        grab.current = nearest(f, zone.loop);
        onBegin();
        move(grab.current, f);
      }}
      onPointerMove={e => { if (grab.current) move(grab.current, frame(e)); else hot.current = wave && zone.loop && !still ? nearest(frame(e), zone.loop) : null; }}
      onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { hot.current = null; }} />
  );
}
