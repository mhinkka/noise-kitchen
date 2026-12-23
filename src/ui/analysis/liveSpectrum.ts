// Draws the spectrum of a sound as it is heard, for SPECTRUM: as a line, or as a spectrogram that runs from right to left. The scale and colours are
// those of the Analyse window.
import { heat, LOW_NOTE, noteOf, noteOfRow, Rows, ROWS, SEMITONES } from '../../core/analysis/scale';
import { clamp, noteName } from '../../core/params';

/** The levels of the frequencies now, in dB, from an analysis of so many samples at a time. */
export interface LiveLevels { size: number; db: Float32Array }

/** Where the long look, which tells low notes apart, gives way to the short one, which is quicker: over an octave around this frequency, in Hz. */
const JOIN = 500;
/** Columns of the running picture, and how many go by in a second. */
const COLUMNS = 320, PER_SECOND = 45;

/** One display. It keeps the picture that runs. */
export class LiveSpectrum {
  private readonly long: Rows;
  private readonly short: Rows;
  private readonly share = Float32Array.from({ length: ROWS }, (_, r) => clamp((noteOfRow(r) - noteOf(JOIN)) / 12 + 0.5, 0, 1));
  /** The level of each row now, in dB. */
  private readonly rows = new Float32Array(ROWS);
  private readonly picture = document.createElement('canvas');
  private readonly column: ImageData;
  /** The time of the newest column, in seconds. */
  private last = -1;

  constructor(longSize: number, shortSize: number, rate: number) {
    this.long = new Rows(longSize, rate);
    this.short = new Rows(shortSize, rate);
    this.picture.width = COLUMNS;
    this.picture.height = ROWS;
    this.column = new ImageData(1, ROWS);
    this.clear();
  }

  /** Forgets the picture. */
  clear() { const g = this.picture.getContext('2d')!; g.fillStyle = `rgb(${heat(0).join()})`; g.fillRect(0, 0, COLUMNS, ROWS); }

  /** Takes in the levels now. time: of the sound, in seconds; while it stands still nothing runs. range: in dB below 0. */
  take(long: LiveLevels, short: LiveLevels, time: number, range: number) {
    for (let r = 0; r < ROWS; r++) {
      const s = this.share[r], a = s < 1 && r < this.long.count ? this.long.read(long.db, r) : -200, b = s > 0 && r < this.short.count ? this.short.read(short.db, r) : -200;
      this.rows[r] = s <= 0 ? a : s >= 1 ? b : a * (1 - s) + b * s;
    }
    const steps = this.last < 0 || time < this.last ? 1 : Math.min(COLUMNS, Math.floor((time - this.last) * PER_SECOND));
    if (!steps) return;
    this.last = this.last < 0 || time < this.last || steps === COLUMNS ? time : this.last + steps / PER_SECOND;
    const px = this.column.data, g = this.picture.getContext('2d')!;
    for (let r = 0; r < ROWS; r++) { const [x, y, z] = heat(1 + this.rows[r] / range), at = (ROWS - 1 - r) * 4; px[at] = x; px[at + 1] = y; px[at + 2] = z; px[at + 3] = 255; }
    g.drawImage(this.picture, -steps, 0);
    for (let i = 1; i <= steps; i++) g.putImageData(this.column, COLUMNS - i, 0);
  }

  /** Draws the running picture, with the C's at its side. */
  drawPicture(g: CanvasRenderingContext2D, W: number, H: number) {
    g.imageSmoothingEnabled = true;
    g.drawImage(this.picture, 0, 0, W, H);
    this.labels(g, n => ({ x: 4, y: H * (1 - (n - LOW_NOTE) / SEMITONES) + 4 }), H);
  }

  /** Draws the line. color: of the cable it listens to. */
  drawLine(g: CanvasRenderingContext2D, W: number, H: number, range: number, color: string) {
    const y = (db: number) => clamp(-db / range, 0, 1) * H;
    g.beginPath();
    for (let r = 0; r < ROWS; r++) { const x = (r / (ROWS - 1)) * W; if (r) g.lineTo(x, y(this.rows[r])); else g.moveTo(x, y(this.rows[r])); }
    g.strokeStyle = g.shadowColor = color;
    g.lineWidth = 1.6;
    g.shadowBlur = 6;
    g.stroke();
    g.shadowBlur = 0;
    g.lineTo(W, H); g.lineTo(0, H);
    g.globalAlpha = 0.15;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 1;
    this.labels(g, n => ({ x: ((n - LOW_NOTE) / SEMITONES) * W, y: H - 4 }), H);
  }

  private labels(g: CanvasRenderingContext2D, place: (note: number) => { x: number; y: number }, H: number) {
    g.font = '600 10px "Barlow Condensed", sans-serif';
    g.textAlign = 'left';
    for (let n = 24; n <= 120; n += 24) {
      const { x, y } = place(n);
      if (y < 10 || y > H) continue;
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(x - 2, y - 9, 16, 11);
      g.fillStyle = '#d6d9e0';
      g.fillText(noteName(n - 60), x, y);
    }
  }
}
