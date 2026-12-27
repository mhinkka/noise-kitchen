// Every note as a light in the colour of its track, low ones at the left and high ones at the right, which rises and fades. Drums glow along the ground.
import { GLOW, type Frame, type Visualizer, type NewNote } from './visualizer';

/** The most lights at once, for how long one lasts in seconds, and the pitches at the two sides. */
const MOST = 160, LIFE = 3.2, LOW = 28, HIGH = 96;

interface Light { note: NewNote; x: number; y: number; age: number; sway: number }

/** The visualizer. */
export class Lights implements Visualizer {
  private lights: Light[] = [];

  draw({ g, w, h, dt, bands, tints, notes }: Frame) {
    for (const note of notes) {
      const x = note.drum ? Math.random() : 0.04 + (0.92 * (Math.min(HIGH, Math.max(LOW, note.pitch)) - LOW)) / (HIGH - LOW);
      this.lights.push({ note, x: x + (Math.random() - 0.5) * 0.03, y: note.drum ? 1 : 0.75 + Math.random() * 0.2, age: 0, sway: Math.random() * 6 });
    }
    // A faint ground of light that swells with the bass
    g.globalAlpha = 0.12 + 0.3 * bands[4];
    g.drawImage(GLOW.of(tints[0]), -0.2 * w, h * 0.7, w * 1.4, h * 0.6);
    this.lights = this.lights.filter(l => (l.age += dt) < (l.note.drum ? LIFE / 3 : LIFE)).slice(-MOST);
    for (const { note, x, y, age, sway } of this.lights) {
      const gone = age / (note.drum ? LIFE / 3 : LIFE), size = Math.min(w, h) * (note.drum ? 0.5 : 0.1 + 0.16 * note.vel) * (0.7 + 0.5 * gone);
      // Quick to light up, slow to go out
      g.globalAlpha = Math.min(1, age / 0.06) * (1 - gone) ** 1.6 * (note.drum ? 0.35 : 0.9);
      const across = (x + 0.012 * Math.sin(sway + age * 1.7)) * w, up = (note.drum ? y : y - 0.62 * (1 - (1 - gone) ** 2)) * h;
      g.drawImage(GLOW.of(note.color), across - size / 2, up - size / 2, size, size);
    }
  }
}
