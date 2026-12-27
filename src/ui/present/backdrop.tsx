// The visualizer on the page, behind the lyrics or by itself. Behind words it is fainter, and dimmed where they are (styles/37-lyrics.css), so that they stay easy to read. See decision 180.
import { useEffect, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import type { VisualizerId } from '../../core/visualizers';
import type { Song } from '../../core/song';
import { playsDrums } from '../../core/songPlayback';
import { calm } from '../calm';
import { useRaf } from '../hooks';
import { colors } from '../themes';
import { VISUALIZER_MAKERS } from './visualizers';
import { BANDS, type NewNote, type Visualizer } from './visualizers/visualizer';

/** The most pixels drawn, as the shapes are soft and the work grows with them, and the longest step between frames, in seconds. */
const PIXELS = 900_000, LONGEST = 0.1;
/** How quickly the picture follows the sound as it gets louder and softer, a second: slow enough that nothing flickers. */
const RISE = 14, SINK = 3.5;
/** How fast all moves for whoever asked their system for less motion. */
const CALM = 0.3;

/** Joins a visualizer to the sound: reads it, evens it out, and has it draw. */
class Stage {
  private readonly now = new Float32Array(BANDS);
  private readonly bands = new Float32Array(BANDS);
  private last = performance.now();
  private heard: number;
  private t = 0;

  constructor(private readonly engine: Engine, private readonly picture: Visualizer) { this.heard = engine.heardTime(); }

  /** Draws the next frame. */
  draw(canvas: HTMLCanvasElement, song: Song) {
    const { clientWidth, clientHeight } = canvas, g = canvas.getContext('2d');
    if (!g || !clientWidth || !clientHeight) return;
    const scale = Math.min(devicePixelRatio, Math.sqrt(PIXELS / (clientWidth * clientHeight))), w = Math.round(clientWidth * scale), h = Math.round(clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const at = performance.now(), dt = Math.min(LONGEST, (at - this.last) / 1000) * (calm() ? CALM : 1), { ink, accent, info } = colors();
    this.last = at;
    this.t += dt;
    this.engine.bandsNow(this.now);
    this.now.forEach((x, i) => { this.bands[i] += (x - this.bands[i]) * Math.min(1, dt * (x > this.bands[i] ? RISE : SINK)); });
    const tints = [...new Set(song.tracks.map(t => t.color)), accent, info];
    g.clearRect(0, 0, w, h);
    this.picture.draw({ g, w, h, dt, t: this.t, bands: this.bands, level: this.bands.reduce((a, b) => a + b, 0) / BANDS, notes: this.begun(song), tints, ink });
    g.globalAlpha = 1;
  }

  /** The notes heard since the last frame. */
  private begun(song: Song): NewNote[] {
    const to = this.engine.heardTime(), from = to < this.heard ? to : this.heard; // the clock starts again when the sound does
    this.heard = to;
    return this.engine.transport.notesBegun(from, to).flatMap(n => {
      const t = song.tracks.find(x => x.id === n.track);
      return t ? [{ pitch: n.pitch, vel: n.vel, color: t.color, drum: playsDrums(t.instrument) }] : [];
    });
  }
}

/** The picture, filling what it lies in. Give it a key by which it is, as each starts afresh. */
export function Backdrop({ engine, song, id }: { engine: Engine; song: Song; id: VisualizerId }) {
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null);
  useEffect(() => { stage.current = new Stage(engine, VISUALIZER_MAKERS[id]()); }, [engine, id]);
  useRaf(() => { if (canvas.current) stage.current?.draw(canvas.current, song); });
  return <canvas ref={canvas} className="ly-backdrop" aria-hidden="true" />;
}
