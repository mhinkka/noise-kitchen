// What a visualizer is given to draw with, and the soft shapes they share.

/** How many bands of pitch the visualizers get. */
export const BANDS = 48;

/** A note that has just begun to sound. pitch: as in MIDI; vel: 0–1; drum: whether it is a drum, whose pitch says nothing. */
export interface NewNote { pitch: number; vel: number; color: string; drum: boolean }

/** One frame. w, h: the size of the canvas; dt: the seconds since the last; t: all of them; bands: how loud each band of pitch is, 0–1, from the lowest up; level: how loud all is;
 * notes: those begun since the last frame; tints: the colours of the song's tracks; ink: the theme's colour for text. */
export interface Frame {
  g: CanvasRenderingContext2D; w: number; h: number; dt: number; t: number;
  bands: Float32Array; level: number; notes: readonly NewNote[]; tints: readonly string[]; ink: string;
}

/** A picture that moves with the music (Strategy). It draws on a canvas already wiped, and may remember things between frames. */
export interface Visualizer { draw(f: Frame): void }

/** Shapes drawn once for each colour and then only copied, as gradients are slow to make. */
class Stamps {
  private readonly made = new Map<string, HTMLCanvasElement>();
  constructor(private readonly w: number, private readonly h: number, private readonly gradient: (g: CanvasRenderingContext2D) => CanvasGradient, private readonly stops: readonly (readonly [at: number, alpha: string])[]) {}

  /** The shape in a colour, written as #rrggbb. */
  of(color: string): HTMLCanvasElement {
    const old = this.made.get(color);
    if (old) return old;
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d')!, fill = this.gradient(g);
    for (const [at, alpha] of this.stops) fill.addColorStop(at, color + alpha);
    g.fillStyle = fill;
    g.fillRect(0, 0, this.w, this.h);
    this.made.set(color, c);
    return c;
  }
}

/** A round glow, bright in the middle. */
export const GLOW = new Stamps(64, 64, g => g.createRadialGradient(32, 32, 0, 32, 32, 32), [[0, 'ff'], [0.15, 'b0'], [0.45, '38'], [1, '00']]);
/** A ray of light, brightest near its foot and fading upwards. */
export const RAY = new Stamps(1, 128, g => g.createLinearGradient(0, 0, 0, 128), [[0, '00'], [0.55, '50'], [0.85, 'd0'], [1, '00']]);
