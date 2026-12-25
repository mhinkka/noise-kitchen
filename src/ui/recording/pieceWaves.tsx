// The waves of all recordings in sight of the editor, on one canvas between the pieces and their handles, with the lines of bars and beats. The canvas
// lies in the page that scrolls, a view wide at either side of what is in sight, and moves on only when the view nears its edge.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { AudioClip } from '../../core/audioClips';
import { paceOf } from '../../core/audioTime';
import { barsBetween } from '../../core/bars';
import type { Song } from '../../core/song';
import { secondsBetween } from '../../core/songTime';
import { firstSound } from '../../core/takeRounds';
import { beatLine, gridStep, type Snap } from '../../core/timeline';
import { needsSound, waveColumns } from '../../core/waveColumns';
import { useTheme } from '../themes';
import { BINS_PER_SECOND, takePeaks } from '../tracks/takePeaks';
import { waveSounds } from './waveSounds';

/** How many views wide the canvas is, and how much of a view lies before the one in sight as it moves on. */
const VIEWS = 3, BEFORE = 0.5;
/** Lines nearer than this are left out, in pixels. */
const NEAREST_LINES = 7;
/** What is left free over and under the loudest wave, in pixels. */
const EDGE = 6;
/** Sharper than this a screen needs no more points. */
const MAX_DENSITY = 2;

/** What is drawn: the pieces, as they are while dragged; lifted: which of them hide the others under them; song: whose tempo and bars count; snap: whose lines show. */
interface Picture { clips: readonly AudioClip[]; lifted: readonly string[]; song: Song; zoom: number; snap: Snap }

/** How many seconds into its recording a beat lies, when its first sound is at beat `anchor`; below 0 before that. */
const secsInto = (pace: Parameters<typeof secondsBetween>[0], anchor: number, beat: number) => (beat < anchor ? -secondsBetween(pace, beat, anchor) : secondsBetween(pace, anchor, beat));

/** Draws the lines, darker at the bars. x0: where the canvas begins, in pixels from the start of the song. */
function drawLines(g: CanvasRenderingContext2D, { song, zoom, snap }: Picture, x0: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  for (const { start, end, length } of barsBetween(song, Math.max(0, x0 / zoom), (x0 + w) / zoom)) {
    const at = (beat: number) => Math.round(beat * zoom - x0);
    if (length * zoom >= NEAREST_LINES) { g.globalAlpha = 0.75; g.fillRect(at(start), 0, 1, h); }
    const step = [gridStep(snap, length), beatLine(length)].find(s => s && s < length && s * zoom >= NEAREST_LINES);
    if (!step) continue;
    g.globalAlpha = 0.3;
    for (let i = Math.max(1, Math.floor((x0 / zoom - start) / step)); start + i * step < end - 1e-6 && at(start + i * step) < w; i++) g.fillRect(at(start + i * step), 0, 1, h);
  }
  g.globalAlpha = 1;
}

/** Columns in the other order: those of a recording that plays backwards. */
const backwards = (columns: Float32Array) => columns.map((_, i) => columns[columns.length - 2 - (i & ~1) + (i & 1)]);

/** Draws the wave of one piece, in every round that shows. */
function drawPiece(g: CanvasRenderingContext2D, c: AudioClip, { song, zoom }: Picture, x0: number, w: number, h: number, density: number) {
  const peaks = takePeaks.get(c.audio.sample);
  if (typeof peaks === 'string') return;
  const pace = paceOf(song, c.audio), size = c.loop ?? c.length, end = c.start + c.length, gain = c.audio.gain ?? 1, tall = h / 2 - EDGE;
  const bins = { values: peaks.values, bins: peaks.bins, each: 1 / BINS_PER_SECOND };
  const near = needsSound(secondsBetween(pace, c.start, c.start + 1) / (zoom * density), bins.each), sound = near ? waveSounds.get(c.audio.sample) : undefined;
  const first = Math.max(0, Math.floor((x0 / zoom - c.start) / size));
  for (let from = c.start + first * size; from < end - 1e-9 && from * zoom < x0 + w; from += size) {
    const left = Math.max(0, Math.floor((from * zoom - x0) * density)), right = Math.min(w * density, Math.ceil((Math.min(from + size, end) * zoom - x0) * density));
    if (right <= left) continue;
    const anchor = firstSound(song, from, c.audio), beat = (x: number) => (x / density + x0) / zoom;
    const times = Float64Array.from({ length: right - left + 1 }, (_, i) => secsInto(pace, anchor, beat(left + i)));
    const columns = c.audio.back ? backwards(waveColumns(times.map(t => c.audio.secs - t).reverse(), bins, sound)) : waveColumns(times, bins, sound);
    for (let i = 0; i < right - left; i++) {
      if (times[i + 1] <= 0 || times[i] >= peaks.secs) continue;
      const top = Math.min(1, columns[2 * i + 1] * gain) * tall, bottom = Math.max(-1, columns[2 * i] * gain) * tall;
      g.fillRect((left + i) / density, h / 2 - top - 0.5, 1 / density, top - bottom + 1);
    }
  }
}

/** The canvas. width, height: of what is in sight, in pixels; scroller: what scrolls the page it lies in. */
export function PieceWaves({ width, height, scroller, ...picture }: Picture & { width: number; height: number; scroller: RefObject<HTMLElement> }) {
  const canvas = useRef<HTMLCanvasElement>(null), theme = useTheme(), { clips, lifted, song, zoom, snap } = picture;
  // Drawn again once a recording is decoded, either for its peaks or for itself
  const [peaked, setPeaked] = useState(0), sounds = useSyncExternalStore(waveSounds.subscribe, waveSounds.version);
  useEffect(() => takePeaks.subscribe(() => setPeaked(n => n + 1)), []);
  // They are kept while the editor is open only
  useEffect(() => () => waveSounds.forget(), []);
  const [view, setView] = useState(0);
  useEffect(() => {
    const s = scroller.current!;
    const moved = () => setView(Math.floor(s.scrollLeft / Math.max(1, s.clientWidth)));
    moved();
    s.addEventListener('scroll', moved, { passive: true });
    return () => s.removeEventListener('scroll', moved);
  }, [scroller, width, zoom]);
  const x0 = Math.max(0, Math.round((view - BEFORE) * width)), wide = width * VIEWS;
  useLayoutEffect(() => {
    const el = canvas.current!, g = el.getContext('2d'), density = Math.min(MAX_DENSITY, devicePixelRatio || 1);
    el.width = Math.round(wide * density);
    el.height = Math.round(height * density);
    if (!g || !wide || !height) return;
    g.scale(density, density);
    drawLines(g, { clips, lifted, song, zoom, snap }, x0, wide, height, theme.colors.ghost);
    g.fillStyle = theme.colors.clipInk;
    g.globalAlpha = 0.85;
    const up = (c: AudioClip) => lifted.includes(c.id);
    for (const c of [...clips.filter(c => !up(c)), ...clips.filter(up)]) {
      if (c.start * zoom >= x0 + wide || (c.start + c.length) * zoom <= x0) continue;
      if (up(c)) g.clearRect(c.start * zoom - x0, 0, c.length * zoom, height);
      drawPiece(g, c, { clips, lifted, song, zoom, snap }, x0, wide, height, density);
    }
    g.globalAlpha = 1;
  }, [clips, lifted, song, zoom, snap, x0, wide, height, theme, peaked, sounds]);
  return <canvas ref={canvas} className="rec-waves" style={{ left: x0, width: wide, height }} aria-hidden="true" />;
}
