// Draws what the Analyse window shows: the spectrogram or the average spectrum with its scales, and the wave under it, all on one canvas so that it can be
// saved as one picture. Pure drawing: analysisView.tsx says what and when.
import { dbOfByte, heat, hzOf, LOW_NOTE, noteOfRow, ROWS, SEMITONES } from '../../core/analysis/scale';
import type { Spectrogram } from '../../core/analysis/spectrogram';
import { clamp, noteName } from '../../core/params';
import { colors } from '../themes';
import { faded } from '../../core/themes';

/** A part of the canvas, in its own pixels. */
export interface Box { x: number; y: number; w: number; h: number }
/** Where things are. wave: null where only the average spectrum shows. */
export interface Places { picture: Box; wave: Box | null }
/** Which of the two pictures. */
export type Shown = 'spectrogram' | 'average';
/** A mark along the time, in seconds. */
export interface TimeMark { at: number; text: string }
/** The levels shown, in dB: from the quietest to the loudest. */
export interface Levels { low: number; high: number }

/** All there is to draw. over: another sound shown over it; marks: of the time, if not in seconds; attacks, loop: places in seconds. */
export interface Scene {
  shown: Shown; picture: Spectrogram; wave: { lo: Float32Array; hi: Float32Array }; range: number;
  over?: { name: string; picture: Spectrogram };
  marks?: readonly TimeMark[]; attacks: readonly number[]; loop?: { from: number; to: number };
}

const COVERED: readonly [number, number, number] = [60, 150, 255];
/** How far below this sound the other may be, in dB, and still count as covering it. */
const COVERS = 0;
/** The room an attack's mark needs on average, in pixels. */
const MARK_ROOM = 12;
const FONT = '12px "Barlow Condensed", sans-serif';

/** Where the parts are on a canvas of a size. */
export function placesOf(W: number, H: number, shown: Shown): Places {
  const left = 38, right = W < 480 ? 34 : 46, top = 8, foot = 18, wave = shown === 'spectrogram' ? Math.min(64, H * 0.17) : 0;
  const w = Math.max(10, W - left - right);
  return {
    picture: { x: left, y: top, w, h: Math.max(10, H - top - foot - (wave ? wave + 6 : 0)) },
    wave: wave ? { x: left, y: H - wave, w, h: wave } : null,
  };
}

/** The loudest level in some pictures, one byte. */
const topOf = (pictures: readonly Spectrogram[]) => {
  let top = 0;
  for (const p of pictures) for (const v of p.levels) if (v > top) top = v;
  return top;
};
/** The levels shown for a range below the loudest, which is rounded up to 5 dB. */
export function levelsOf(s: Pick<Scene, 'picture' | 'over' | 'range'>): Levels {
  const high = Math.min(0, Math.ceil(dbOfByte(topOf(s.over ? [s.picture, s.over.picture] : [s.picture])) / 5) * 5);
  return { low: high - s.range, high };
}

/** The spectrogram alone, one pixel to a column and a row. */
export function pictureCanvas({ picture, over }: Pick<Scene, 'picture' | 'over'>, { low, high }: Levels): HTMLCanvasElement {
  const c = document.createElement('canvas'), { columns, levels } = picture;
  c.width = columns; c.height = ROWS;
  const g = c.getContext('2d')!, img = g.createImageData(columns, ROWS), px = img.data;
  const colors = Array.from({ length: 256 }, (_, b) => heat((dbOfByte(b) - low) / (high - low)));
  for (let x = 0; x < columns; x++) {
    const other = over && Math.min(over.picture.columns - 1, Math.floor(((x + 0.5) / columns) * over.picture.columns)) * ROWS;
    for (let r = 0; r < ROWS; r++) {
      const at = ((ROWS - 1 - r) * columns + x) * 4, v = levels[x * ROWS + r], o = other === undefined ? 0 : over!.picture.levels[other + r];
      let rgb: readonly [number, number, number] = colors[v];
      if (o > 0 && dbOfByte(o) > low && dbOfByte(o) >= dbOfByte(v) - COVERS) {
        const by = clamp((dbOfByte(v) - low) / (high - low), 0, 1);
        // Blue where the other is as loud: strong where there is something to cover, faint where there is not
        const much = 0.18 + 0.82 * by;
        rgb = [0, 1, 2].map(i => rgb[i] * (1 - 0.75 * much) + COVERED[i] * much * 0.75) as [number, number, number];
      }
      px[at] = rgb[0]; px[at + 1] = rgb[1]; px[at + 2] = rgb[2]; px[at + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** The octaves whose C lies in the picture, as MIDI notes. */
const CS = Array.from({ length: 11 }, (_, i) => 12 * (i + 1)).filter(n => n >= LOW_NOTE && n <= LOW_NOTE + SEMITONES);
/** Where a pitch is up the picture, and along it in the average spectrum, from 0 to 1. */
export const shareOf = (note: number) => (note - LOW_NOTE) / SEMITONES;

/** A step between marks of time, in seconds, so that they have room. */
function stepFor(secs: number, room: number) {
  const least = secs / Math.max(1, room / 56);
  for (let p = 0.001; ; p *= 10) for (const k of [1, 2, 5]) if (k * p >= least) return k * p;
}
/** Marks at even seconds. */
export function secondMarks(secs: number, room: number): TimeMark[] {
  const step = stepFor(secs, room), digits = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)), out: TimeMark[] = [];
  for (let i = 0; i * step <= secs; i++) out.push({ at: i * step, text: (i * step).toFixed(digits) });
  return out;
}

function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

/** The marks of the time under a box. */
function timeScale(g: CanvasRenderingContext2D, s: Scene, b: Box, y: number) {
  const marks = s.marks ?? secondMarks(s.picture.secs, b.w);
  g.fillStyle = colors().screenInk;
  let free = -Infinity;
  for (const { at, text } of marks) {
    const x = b.x + (at / s.picture.secs) * b.w, half = g.measureText(text).width / 2;
    if (x > b.x + b.w + 0.5) break;
    g.strokeStyle = faded(colors().screenBright, .13);
    if (x > b.x + 0.5) line(g, x, b.y, x, b.y + b.h);
    if (x - half < free) continue;
    g.textAlign = 'center';
    g.fillText(text, Math.max(b.x + half, Math.min(b.x + b.w - half, x)), y);
    free = x + half + 6;
  }
}

/** Colours beside the picture, with their dB. */
function levelScale(g: CanvasRenderingContext2D, b: Box, { low, high }: Levels) {
  const x = b.x + b.w + 6, w = 8;
  for (let y = 0; y < b.h; y++) { const [r, gr, bl] = heat(1 - y / b.h); g.fillStyle = `rgb(${r},${gr},${bl})`; g.fillRect(x, b.y + y, w, 1.5); }
  g.fillStyle = colors().screenInk;
  g.textAlign = 'left';
  for (let db = high; db >= low; db -= 20) g.fillText(`${db}`.replace('-', '−'), x + w + 3, Math.max(b.y + 9, Math.min(b.y + b.h, b.y + ((high - db) / (high - low)) * b.h + 4)));
}

function spectrogramView(g: CanvasRenderingContext2D, s: Scene, b: Box, levels: Levels, pixels: HTMLCanvasElement) {
  g.imageSmoothingEnabled = true;
  g.drawImage(pixels, b.x, b.y, b.w, b.h);
  g.textAlign = 'right';
  for (const n of CS) {
    const y = b.y + b.h * (1 - shareOf(n));
    g.strokeStyle = faded(colors().screenBright, .13);
    line(g, b.x, y, b.x + b.w, y);
    g.fillStyle = colors().screenInk;
    g.fillText(noteName(n - 60), b.x - 6, y + 4);
  }
  timeScale(g, s, b, b.y + b.h + 13);
  levelScale(g, b, levels);
}

/** The line of an average spectrum, with what is under it filled. */
function curve(g: CanvasRenderingContext2D, p: Spectrogram, b: Box, { low, high }: Levels, color: string, fill: boolean) {
  g.beginPath();
  for (let r = 0; r < ROWS; r++) {
    const x = b.x + shareOf(noteOfRow(r)) * b.w, y = b.y + b.h * (1 - clamp((dbOfByte(p.average[r]) - low) / (high - low), 0, 1));
    if (r) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.stroke();
  g.lineWidth = 1;
  if (!fill) return;
  g.lineTo(b.x + b.w, b.y + b.h); g.lineTo(b.x, b.y + b.h);
  g.globalAlpha = 0.18;
  g.fillStyle = color;
  g.fill();
  g.globalAlpha = 1;
}

function averageView(g: CanvasRenderingContext2D, s: Scene, b: Box, levels: Levels) {
  g.textAlign = 'center';
  for (const n of CS) {
    const x = b.x + b.w * shareOf(n);
    g.strokeStyle = faded(colors().screenBright, .13);
    line(g, x, b.y, x, b.y + b.h);
    g.fillStyle = colors().screenInk;
    g.fillText(noteName(n - 60), Math.max(b.x + 8, x), b.y + b.h + 13);
  }
  g.textAlign = 'right';
  for (let db = levels.high; db >= levels.low; db -= 20) {
    const y = b.y + ((levels.high - db) / (levels.high - levels.low)) * b.h;
    g.strokeStyle = faded(colors().screenBright, .13);
    line(g, b.x, y, b.x + b.w, y);
    g.fillText(`${db}`.replace('-', '−'), b.x - 6, Math.min(b.y + b.h, y + 8));
  }
  if (s.over) curve(g, s.over.picture, b, levels, colors().screenBlue, false);
  curve(g, s.picture, b, levels, colors().screenWave, !s.over);
}

/** The wave, its loop, and lines where things start in it. */
function waveView(g: CanvasRenderingContext2D, s: Scene, b: Box) {
  const { lo, hi } = s.wave, mid = b.y + b.h / 2, top = Math.max(1e-6, hi.reduce((a, v) => Math.max(a, v), 0), -lo.reduce((a, v) => Math.min(a, v), 0)), x = (secs: number) => b.x + (secs / s.picture.secs) * b.w;
  g.fillStyle = colors().screenSoft;
  g.fillRect(b.x, b.y, b.w, b.h);
  if (s.loop) { g.fillStyle = faded(colors().info, .2); g.fillRect(x(s.loop.from), b.y, x(s.loop.to) - x(s.loop.from), b.h); }
  g.fillStyle = colors().screenWave;
  for (let i = 0; i < lo.length; i++) {
    const y = mid - (hi[i] / top) * (b.h / 2 - 3);
    g.fillRect(b.x + (i / lo.length) * b.w, y, Math.max(1, b.w / lo.length), Math.max(1, ((hi[i] - lo[i]) / top) * (b.h / 2 - 3)));
  }
  // Where there would be more marks than room, as in bars of a song, they tell nothing
  if (s.attacks.length * MARK_ROOM > b.w) return;
  g.fillStyle = colors().screenBright;
  for (const at of s.attacks) { const px = x(at); g.globalAlpha = 0.35; g.fillRect(px, b.y, 1, b.h); g.globalAlpha = 1; g.beginPath(); g.moveTo(px - 3.5, b.y); g.lineTo(px + 4.5, b.y); g.lineTo(px + 0.5, b.y + 5); g.fill(); }
}

/** Draws it all. pixels: the spectrogram's, from pictureCanvas. */
export function drawScene(g: CanvasRenderingContext2D, W: number, H: number, s: Scene, pixels: HTMLCanvasElement, levels: Levels) {
  const { picture, wave } = placesOf(W, H, s.shown);
  g.fillStyle = colors().screenDeep;
  g.fillRect(0, 0, W, H);
  g.font = FONT;
  g.lineWidth = 1;
  if (s.shown === 'spectrogram') spectrogramView(g, s, picture, levels, pixels); else averageView(g, s, picture, levels);
  if (wave) waveView(g, s, wave);
}

/** The lowest and highest value of a wave in so many columns. */
export function wavePeaks(x: Float32Array, columns: number) {
  const n = Math.max(1, Math.min(columns, x.length)), lo = new Float32Array(n), hi = new Float32Array(n);
  for (let i = 0; i < x.length; i++) { const c = Math.min(n - 1, Math.floor((i / x.length) * n)), v = x[i]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  return { lo, hi };
}

/** The pitch at a share of the way up, or along. */
export const noteAt = (share: number) => LOW_NOTE + clamp(share, 0, 1) * SEMITONES;
/** The frequency of it. */
export const hzAt = (share: number) => hzOf(noteAt(share));
