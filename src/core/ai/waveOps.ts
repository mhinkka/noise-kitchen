// The operation of edit_instrument on what WAVE plays: a wavetable of the app, one made of overtones and simple shapes, or one
// from a sample. Pure, over
// core/wavetable.ts and core/waveEdits.ts. See decisions 142 to 144.
import type { Patch } from '../types';
import { filledTo, isSilent, SHAPES } from '../waveEdits';
import { MAX_FRAMES, toneFrame, type Frame } from '../waveFrame';
import { keptWave, tableNamed, type Wave } from '../wavetable';
import { BUILTIN_TABLES } from '../wavetables/builtin';
import { Fields } from './opFields';
import type { EditWorld } from './operations';
import { sampleIn } from './sampleOps';
import { moduleIn } from './patchParts';
import { moduleLabel } from './songReader';
import { ToolInputError } from './toolInput';

/** Its name. */
export const WAVE_OPS = ['setWavetable'] as const;
export const isWaveOp = (op: string): op is typeof WAVE_OPS[number] => (WAVE_OPS as readonly string[]).includes(op);

/** The tables there are, for the tool's description. */
export const TABLE_NAMES = BUILTIN_TABLES.map(t => `“${t.name}”`).join(', ');
/** The simple shapes a frame can be, for the tool's description. */
export const SHAPE_NAMES = SHAPES.map(s => `"${s.id}"`).join(', ');
/** The most overtones the assistant gives a frame: more would cost much to write and say little. */
export const MOST_TONES = 64;

function frameGiven(x: unknown, i: number): Frame {
  const where = `setWavetable: frame ${i + 1}`;
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new ToolInputError(`${where} must be {shape} or {overtones}.`);
  const f = new Fields(x as Record<string, unknown>, where);
  if (f.has('shape')) {
    const id = f.str('shape').toLowerCase(), shape = SHAPES.find(s => s.id === id);
    if (!shape) throw new ToolInputError(`${where}: there is no shape “${id}”. There are ${SHAPE_NAMES}.`);
    f.done();
    return shape.frame;
  }
  const tones = f.list('overtones');
  f.done();
  if (!tones.length || tones.length > MOST_TONES || !tones.every((a): a is number => typeof a === 'number' && a >= 0 && a <= 1)) throw new ToolInputError(`${where}: “overtones” must be 1 to ${MOST_TONES} strengths from 0 to 1, the note itself first.`);
  const frame = toneFrame(tones);
  if (isSilent(frame)) throw new ToolInputError(`${where} would be silent: give at least one overtone a strength above 0.`);
  return frame;
}

/** The wavetable asked for, and how to say it. */
function waveGiven(f: Fields, world?: Pick<EditWorld, 'sample' | 'waves'>): { wave: Wave; says: string } {
  if (['table', 'frames', 'sample'].filter(k => f.has(k)).length !== 1) throw new ToolInputError('setWavetable takes one of “table”, “frames” and “sample”.');
  if (f.has('sample') && world) {
    const s = sampleIn(world.sample, f.str('sample')), wave = world.waves?.(s.id);
    if (!wave) throw new ToolInputError(`No waves of the sample “${s.name}” are known. Call analyze_sound for it first: a recording becomes a wavetable only where it has one clear note at a time.`);
    return { wave, says: `${'sample' in wave ? 'Chose the wavetable' : 'Made a wavetable of'} “${s.name}” for` };
  }
  if (f.has('table')) {
    const key = f.str('table'), table = tableNamed(key);
    if (!table) throw new ToolInputError(`There is no wavetable “${key}”. There are ${TABLE_NAMES}.`);
    return { wave: { built: table.id }, says: `Chose the wavetable “${table.name}” for` };
  }
  const given = f.list('frames');
  if (!given.length || given.length > MAX_FRAMES) throw new ToolInputError(`setWavetable: “frames” must be 1 to ${MAX_FRAMES} frames.`);
  const fill = f.has('fill') ? f.whole('fill', 2, MAX_FRAMES) : 0, frames = filledTo(given.map(frameGiven), fill), even = f.optBool('evenVolume') ?? true;
  return { wave: { frames, ...(even ? {} : { raw: true as const }) }, says: `Made a wavetable of ${frames.length} ${frames.length === 1 ? 'frame' : 'frames'} for` };
}

/** Applies it, and says what it did. */
export function applyWaveOp(p: Patch, f: Fields, world?: Pick<EditWorld, 'sample' | 'waves'>): { patch: Patch; text: string; module: string } {
  const m = moduleIn(p, f.str('module')), name = moduleLabel(m);
  if (m.type !== 'wave') throw new ToolInputError(`setWavetable is for a WAVE; ${name} (${m.id}) is not one.`);
  const { wave, says } = waveGiven(f, world);
  return { patch: { ...p, modules: p.modules.map(x => (x === m ? { ...m, wave: keptWave(wave) } : x)) }, text: `${says} ${name}`, module: m.id };
}
