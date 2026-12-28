// Where the recordings on a track go: through its instrument if that has an INPUT with something patched to it, as a microphone would, or else
// beside it, straight into the track's place in the mix. Pure rules; audio/trackBus.ts wires it. See decision 197.
import { trackOf } from './song';
import type { ModuleState, Patch } from './types';

/** The module that brings sound from outside into an instrument. */
const INPUT = 'input';

/** Whether a module takes the recordings of its track. p: the instrument as the engine plays it, without bypassed modules (see enginePatch). */
export const takesRecordings = (p: Patch, m: ModuleState) => m.type === INPUT && p.cables.some(c => c.from.m === m.id);

/** The tracks whose recordings go through their instruments. p: a song as the engine plays it. */
export const recordedThrough = (p: Patch): ReadonlySet<string | undefined> => new Set(p.modules.filter(m => takesRecordings(p, m)).map(m => trackOf(m.id)));
