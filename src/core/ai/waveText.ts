// What a wavetable holds, in few words, for the assistant's read tools.
import { barOf, SHAPES } from '../waveEdits';
import { asTones, type Frame } from '../waveFrame';
import { isDrawn, isLoaded, waveName, type Wave } from '../wavetable';

/** How many frames of a drawn table are told, and how many overtones of each. */
const FRAMES = 16, TONES = 12;

const frameText = (f: Frame) => {
  const shape = SHAPES.find(s => JSON.stringify(s.frame) === JSON.stringify(f));
  if (shape) return { shape: shape.id };
  const { tones } = asTones(f), most = Math.max(...tones, 1e-6);
  // As the operation takes them, but no more than say how it sounds
  return { overtones: tones.slice(0, TONES).map(a => Math.round((a / most) * 100) / 100), ...(tones.slice(TONES).some(a => barOf(a / most) > 0) ? { higherOnes: true } : {}) };
};

/** The name of a table of the app, or what the user's own holds. */
export const waveText = (w: Wave | undefined, nameOf?: (id: string) => string | undefined) => (isLoaded(w) ? { fromFile: waveName(w, nameOf), sample: w.sample } : isDrawn(w) ? { drawnByTheUser: true, frames: w.frames.slice(0, FRAMES).map(frameText), ...(w.raw ? { evenVolume: false } : {}) } : waveName(w));
