// The wave of one of MULTI's samples, with the marks of its loop, which can be dragged, and a line where it plays.
import { useEffect, useRef } from 'react';
import type { MultiAudio } from '../../audio/multiAudio';
import { clamp } from '../../core/params';
import type { Zone } from '../../core/multi';
import { useAudio, usePanel } from '../context';
import { prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import type { Loop } from '../../core/wavFile';

type Mark = 'from' | 'to';
/** The lowest and highest value in each column of the picture, of the sample as it is. */
interface Peaks { of: unknown; w: number; lo: Float32Array; hi: Float32Array }

function peaksOf(data: Float32Array, of: unknown, w: number): Peaks {
  const lo = new Float32Array(w), hi = new Float32Array(w), per = data.length / w;
  for (let x = 0; x < w; x++) {
    const a = Math.floor(x * per), b = Math.min(data.length, Math.max(a + 1, Math.floor((x + 1) * per))), step = Math.max(1, Math.floor((b - a) / 300));
    let mn = 1, mx = -1;
    for (let i = a; i < b; i += step) { mn = Math.min(mn, data[i]); mx = Math.max(mx, data[i]); }
    lo[x] = mn; hi[x] = mx;
  }
  return { of, w, lo, hi };
}

/** A sample as it is, without a loop: its first channel, and how many samples its file has. */
export interface PlainWave { data: Float32Array; frames: number; secs: number }

/** The picture. wave: null while it loads or when it is missing. onLoop: the loop is being dragged; onBegin comes first. */
export function ZoneWave({ zone, wave, note, tip, onBegin, onLoop }: { zone: Zone; wave: PlainWave | null; note: string; tip: string; onBegin(): void; onLoop(l: Loop): void }) {
  const { spec } = usePanel(), audio = useAudio<MultiAudio>();
  const cv = useRef<HTMLCanvasElement>(null), cache = useRef<Peaks | null>(null), grab = useRef<Mark | null>(null), hot = useRef<Mark | null>(null);
  useEffect(() => { cache.current = null; }, [wave]);

  useRaf(() => {
    const c = prepareCanvas(cv.current);
    if (!c) return;
    const { g, W, H } = c;
    g.fillStyle = '#11151a';
    g.fillRect(0, 0, W, H);
    g.font = '600 12px "Barlow Condensed", sans-serif';
    if (!wave) {
      g.fillStyle = '#8b96a3';
      g.textAlign = 'center';
      g.fillText(note, W / 2, H / 2 + 4);
      return;
    }
    if (cache.current?.of !== wave || cache.current.w !== W) cache.current = peaksOf(wave.data, wave, W);
    const { lo, hi } = cache.current, half = H / 2 - 3;
    g.fillStyle = spec.def.color;
    for (let x = 0; x < W; x++) g.fillRect(x, H / 2 - hi[x] * half, 1, Math.max(1, (hi[x] - lo[x]) * half));
    const { loop } = zone;
    if (loop) {
      const from = (loop.from / wave.frames) * W, to = (Math.min(loop.to, wave.frames) / wave.frames) * W, lit = grab.current ?? hot.current;
      g.fillStyle = 'rgba(125,200,255,.16)';
      g.fillRect(from, 0, to - from, H);
      // What comes after the loop is never heard
      g.fillStyle = 'rgba(8,10,12,.68)';
      g.fillRect(to, 0, W - to, H);
      for (const [id, x] of [['from', from], ['to', to]] as const) {
        const on = lit === id;
        g.fillStyle = on ? '#ffd54a' : '#fff';
        g.fillRect(Math.round(x) - 0.75, 0, on ? 2 : 1.5, H);
        g.beginPath();
        g.moveTo(x, 0); g.lineTo(x + (id === 'from' ? 7 : -7), 0); g.lineTo(x, 8);
        g.fill();
      }
    }
    const now = audio()?.playing();
    if (now && now.zone.sample === zone.sample && now.zone.root === zone.root) { g.fillStyle = '#7dff7a'; g.fillRect(Math.round(now.at * W) - 0.75, 0, 1.5, H); }
    g.textAlign = 'left';
    g.fillStyle = '#c9d2dc';
    g.fillText(`${wave.secs.toFixed(2)} s`, 4, H - 5);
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
    <canvas ref={cv} className={'wave mlt-wave' + (zone.loop ? '' : ' still')} data-tip={tip} data-tip-title="Wave"
      onPointerDown={e => {
        if (e.button !== 0 || !wave || !zone.loop) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const f = frame(e);
        grab.current = nearest(f, zone.loop);
        onBegin();
        move(grab.current, f);
      }}
      onPointerMove={e => { if (grab.current) move(grab.current, frame(e)); else hot.current = wave && zone.loop ? nearest(frame(e), zone.loop) : null; }}
      onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { hot.current = null; }} />
  );
}
