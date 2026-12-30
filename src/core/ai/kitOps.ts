// The assistant's operation on what the drums of a KIT play (part of edit_instrument): their own sound, that of another drum, a sample or a note of an instrument,
// and how. The rules are in core/kitSounds.ts and core/drumRecording.ts. An instrument is recorded before the operation runs (ai/drumPreparer.ts). See decision 236.
import { firstNote, heldFor, madeId } from '../drumRecording';
import { instrumentName } from '../instrumentInfo';
import { DRUM_KNOBS, withDrumPlaying, withDrumSound, withKit, withOwnSound, type DrumPlays, type DrumSetting } from '../kitSounds';
import { ALL_DRUMS, drumName, isDrum } from '../rollRows';
import { noteRoute } from '../songPlayback';
import type { KitSounds, Patch } from '../types';
import { drumOf } from './drumOps';
import { Fields } from './opFields';
import type { EditWorld } from './operations';
import { moduleIn } from './patchParts';
import { pitchOf } from '../pitchOf';
import { moduleLabel, pct, pitchText } from './songReader';
import { sampleIn } from './sampleOps';
import { ToolInputError } from './toolInput';

/** The names of these operations. */
export const KIT_OPS = ['setDrum'] as const;
/** Whether an operation is one of them. */
export const isKitOp = (op: string): op is typeof KIT_OPS[number] => (KIT_OPS as readonly string[]).includes(op);

/** The most notes of instruments that one call records, as each takes up to a few seconds. */
export const MOST_RECORDED = 16;

/** A note of an instrument, to be recorded for a drum. id: that of the sample it becomes. */
export interface WantedDrum { id: string; name: string; instrument: Patch; category?: string; pitch: number }

/** The note of an instrument named for a drum. */
function wantedDrum(f: Fields, drum: number, w: Pick<EditWorld, 'instrument'>): WantedDrum {
  const name = f.str('instrument'), instrument = w.instrument(name, f.optBool('example')), pitch = f.has('note') ? pitchOf(f.raw('note')) : undefined;
  if (!instrument) throw new ToolInputError(`There is no instrument “${name}”. list_saved lists those there are.`);
  if (!noteRoute(instrument).names.length) throw new ToolInputError(`Nothing in the instrument “${name}” plays notes, so it cannot be put on a drum.`);
  if (f.has('note') && pitch === undefined) throw new ToolInputError('“note” must be a note such as C2, or a number from 0 to 127 (C4 is 60).');
  const { category } = instrument, at = pitch ?? firstNote(instrument, category, drum);
  return { id: madeId(instrument, at, heldFor(category)), name: instrumentName(instrument), instrument, category, pitch: at };
}

/** The drums an operation is for. */
function drumsOf(f: Fields): number[] {
  const given = f.raw('drum'), list = given === 'all' ? ALL_DRUMS : Array.isArray(given) ? given : [given];
  const drums = [...new Set(list.map(x => drumOf(x, pitchOf)))], none = drums.find(d => !isDrum(d));
  if (!drums.length) throw new ToolInputError('“drum” must name at least one drum.');
  if (none !== undefined) throw new ToolInputError(`KIT has no drum at ${pitchText(none)}: its drums are the pitches ${ALL_DRUMS[0]} to ${ALL_DRUMS[ALL_DRUMS.length - 1]}.`);
  return drums;
}

/** Reads what the drums of “plays” are to sound like. */
const playsOf = (f: Fields) => (f.has('plays') && typeof f.raw('plays') === 'object' ? new Fields(f.object('plays')!, 'setDrum, “plays”') : undefined);

/** The notes of instruments that the operations given need recorded, each once. What is wrong with an operation is left for running it to say. */
export function wantedDrums(operations: unknown, w: Pick<EditWorld, 'instrument'>): WantedDrum[] {
  const all = new Map<string, WantedDrum>();
  for (const o of Array.isArray(operations) ? operations : []) {
    if (!o || typeof o !== 'object' || (o as { op?: unknown }).op !== 'setDrum') continue;
    try {
      const f = new Fields(o as Record<string, unknown>, 'setDrum'), plays = playsOf(f);
      if (plays?.has('instrument')) for (const d of drumsOf(f)) { const x = wantedDrum(plays, d, w); all.set(x.id, x); }
    } catch (e) { if (!(e instanceof ToolInputError)) throw e; }
  }
  return [...all.values()];
}

/** What is given for each knob, as it is kept: volume and pan come in percent. */
function settingsOf(f: Fields): Partial<Record<DrumSetting, number>> {
  const out: Partial<Record<DrumSetting, number>> = {};
  for (const { id, min, max } of DRUM_KNOBS) {
    const percent = id === 'gain' || id === 'pan' ? 100 : 1, v = f.optNum(id === 'gain' ? 'volume' : id, min * percent, max * percent);
    if (v !== undefined) out[id] = v / percent;
  }
  return out;
}

/** Applies setDrum, and says what it did. */
export function applyKitOp(p: Patch, f: Fields, w: EditWorld): { patch: Patch; text: string; module: string } {
  const m = moduleIn(p, f.str('module')), name = moduleLabel(m);
  if (m.type !== 'kit') throw new ToolInputError(`setDrum is for a KIT; ${name} (${m.id}) is not one.`);
  const drums = drumsOf(f), reset = f.optBool('reset'), settings = settingsOf(f), of = playsOf(f), said: string[] = [];
  let plays: ((drum: number) => DrumPlays) | undefined;
  if (of) {
    if (of.has('sample') === of.has('instrument')) throw new ToolInputError('“plays” must hold either “sample” or “instrument”.');
    if (of.has('sample')) {
      const s = sampleIn(w.sample, of.str('sample'));
      plays = () => ({ sample: s.id });
      said.push(`now “${s.name}”`);
    } else {
      const made = new Map(drums.map(d => [d, wantedDrum(of, d, w)])), lost = [...made.values()].find(x => !w.sample(x.id)), first = made.get(drums[0])!;
      if (lost) throw new ToolInputError(`“${lost.name}” makes no sound at ${pitchText(lost.pitch)}, or it could not be recorded here. Try another note or instrument.`);
      plays = d => { const { id, name: from, pitch, instrument } = made.get(d)!; return { sample: id, made: { name: from, pitch, ...(instrument.builtin ? {} : { own: true as const }) } }; };
      said.push(`now “${first.name}”`);
    }
    of.done();
  } else if (f.has('plays')) {
    const drum = f.raw('plays') === 'own' ? undefined : drumOf(f.raw('plays'), pitchOf);
    if (drum !== undefined && !isDrum(drum)) throw new ToolInputError(`KIT has no drum at ${pitchText(drum)}.`);
    plays = () => ({ drum });
    said.push(drum === undefined ? 'its own sound again' : `now the sound of ${drumName(drum)}`);
  }
  if (!plays && !reset && !Object.keys(settings).length) throw new ToolInputError('setDrum needs something to change: “plays”, “tune”, “decay”, “volume”, “pan” or “reset”.');
  if (reset) said.unshift('as it came');
  said.push(...DRUM_KNOBS.filter(k => settings[k.id] !== undefined).map(k => `${k.label.toLowerCase()} ${k.fmt?.(settings[k.id]!) ?? pct(settings[k.id]!)}`));
  const change = (kit: KitSounds | undefined) => drums.reduce((k, d) => withDrumSound(plays ? withDrumPlaying(reset ? withOwnSound(k, d) : k, d, plays(d)) : reset ? withOwnSound(k, d) : k, d, settings), kit);
  return { patch: withKit(p, m.id, change), text: `Changed ${drums.length === 1 ? drumName(drums[0]) : `${drums.length} drums`} of ${name}: ${said.join(', ')}`, module: m.id };
}
