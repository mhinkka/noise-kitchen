// A flight through stars, faster as the music gets louder. Notes light up stars in the colours of their tracks.
import { GLOW, type Frame, type Visualizer } from './visualizer';

/** How many stars there are, and how near one may come. */
const STARS = 260, NEAR = 0.06;

/** A star: across and up from the middle, −1 to 1, how far away, and the colour a note gave it with what is left of that. */
interface Star { x: number; y: number; z: number; color?: string; lit: number }
const star = (z: number): Star => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z, lit: 0 });

/** The visualizer. */
export class Stars implements Visualizer {
  private readonly stars = Array.from({ length: STARS }, () => star(NEAR + Math.random()));
  private next = 0;

  draw({ g, w, h, dt, level, notes, tints, ink }: Frame) {
    // Two clouds far away
    [0, 1].forEach(i => {
      g.globalAlpha = 0.16 + 0.22 * level;
      g.drawImage(GLOW.of(tints[i % tints.length]), (i ? 0.45 : -0.25) * w, (i ? -0.2 : 0.3) * h, w * 0.85, h * 0.9);
    });
    for (const n of notes) {
      for (let k = 0; k < 4; k++) {
        const s = this.stars[this.next = (this.next + 1) % STARS];
        s.color = n.color;
        s.lit = 0.5 + n.vel / 2;
      }
    }
    const speed = 0.05 + 0.4 * level * level, middle = Math.max(w, h) / 2;
    this.stars.forEach((s, i) => {
      s.z -= speed * dt;
      const at = (z: number) => [w / 2 + (s.x / z) * middle * 0.5, h / 2 + (s.y / z) * middle * 0.5], [x, y] = at(Math.max(NEAR, s.z));
      if (s.z <= NEAR || x < -20 || y < -20 || x > w + 20 || y > h + 20) { this.stars[i] = star(1 + NEAR); return; }
      s.lit = Math.max(0, s.lit - dt / 1.5);
      const [fromX, fromY] = at(s.z + speed * 0.05), near = 1 - s.z;
      g.globalAlpha = Math.min(1, Math.max(0, 1.05 - s.z) * 1.2) * 0.8;
      g.strokeStyle = ink;
      g.lineWidth = (0.6 + 2.2 * near) * (h / 800 + 0.4);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(fromX, fromY);
      g.lineTo(x + 0.1, y);
      g.stroke();
      if (s.lit && s.color) {
        const size = (12 + 46 * near) * (h / 800 + 0.4);
        g.globalAlpha = s.lit * Math.min(1, near * 2);
        g.drawImage(GLOW.of(s.color), x - size / 2, y - size / 2, size, size);
      }
    });
  }
}
