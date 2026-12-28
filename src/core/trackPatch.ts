// Patching an input from the track in one step: what a track puts out, which are the outputs of TRACK IN, and the cable from one of them,
// with the module added where there is none. For the menu of an empty input (ui/trackPatchMenu.tsx). See decision 201.
import { getDef } from '../modules';
import { makeModule } from './patch';
import { isNoteJack } from './songPlayback';
import type { Cable, End, Patch, PortKind } from './types';

/** One thing a track puts out: the jack of TRACK IN it is on, and what to call it. */
export interface TrackSource { jack: string; label: string }

/** All that a track puts out, in the order they are offered. */
export const TRACK_SOURCES: readonly TrackSource[] = [
  { jack: 'voct', label: 'Pitch of the notes' }, { jack: 'gate', label: 'Gate of the notes' }, { jack: 'vel', label: 'Velocity' },
  { jack: 'pv', label: 'Pitches of several notes' }, { jack: 'pg', label: 'Gates of several notes' }, { jack: 'pvel', label: 'Velocities of several notes' },
  { jack: 'clk', label: 'Clock of the song' }, { jack: 'reset', label: 'Reset, as the song starts or jumps' }, { jack: 'run', label: 'Run, while the song plays' },
  { jack: 'root', label: 'Root of the chord' }, { jack: 'chord', label: 'Notes of the chord' },
  { jack: 'bend', label: 'Pitch bend' }, { jack: 'mod', label: 'Modulation' },
];

const kindOf = (jack: string) => getDef('trackin').outputs.find(o => o.id === jack)?.kind;

/** What a track puts out, parted by whether it is of the kind that an input takes. Sound inputs have none of their kind. */
export function sourcesFor(kind: PortKind): { fitting: readonly TrackSource[]; others: readonly TrackSource[] } {
  return { fitting: TRACK_SOURCES.filter(s => kindOf(s.jack) === kind), others: TRACK_SOURCES.filter(s => kindOf(s.jack) !== kind) };
}

/** A patch with a cable from the track, whether TRACK IN was added for it, at the start of the rack, and whether the notes of the track come only through it from now on. */
export interface TrackPatched { patch: Patch; added?: string; tookNotes: boolean }

/** Patches a jack of the track's into an input. cable: its id and colour. */
export function patchFromTrack(p: Patch, jack: string, to: End, cable: Pick<Cable, 'id' | 'color'>): TrackPatched {
  const inputs = p.modules.filter(m => m.type === 'trackin' && !m.bypass), ids = new Set(inputs.map(m => m.id));
  const from = inputs[0] ?? makeModule('trackin');
  return {
    patch: { ...p, modules: inputs.length ? p.modules : [from, ...p.modules], cables: [...p.cables, { ...cable, from: { m: from.id, p: jack }, to }] },
    ...(inputs.length ? {} : { added: from.id }),
    tookNotes: isNoteJack(jack) && !p.cables.some(c => ids.has(c.from.m) && isNoteJack(c.from.p)),
  };
}
