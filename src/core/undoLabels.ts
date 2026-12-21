// The labels of undo steps that many places make: what a change did, in the names the user sees, so that the same
// change is always told the same way (decision 47). One-off labels are written where the change is made.
import type { Song } from './song';
import type { ModuleState } from './types';
import { defOf } from './subpatch';

/** The name a module shows on its panel. */
const moduleName = (m: ModuleState) => defOf(m).name;

/** The label a knob or button of a module shows, or its id when the module has no such knob. */
export function knobName(m: ModuleState, paramId: string): string {
  return defOf(m).params.find(p => p.id === paramId)?.label ?? paramId;
}

/** A knob and its module, as labels name it: "Cutoff on VCF". */
export const knobOn = (m: ModuleState, paramId: string) => `${knobName(m, paramId)} on ${moduleName(m)}`;

/** A knob, slider or button of a module set by hand: "Changed Cutoff on VCF". */
export const changedKnob = (m: ModuleState, paramId: string) => `Changed ${knobOn(m, paramId)}`;

/** Several knobs of a module set at once, as by a menu: "Changed VCF". */
export const changedModule = (m: ModuleState) => `Changed ${moduleName(m)}`;

/** Things named in a label: the one name, or how many there are. */
export function named(names: readonly string[], one: string, many: string): string {
  if (names.length === 1) return `${one} ${names[0]}`;
  return `${many.replace('#', String(names.length))}`;
}

/** Modules added: "Added VCF", "Added 3 modules". */
export const addedModules = (ms: readonly ModuleState[]) => named(ms.map(moduleName), 'Added', 'Added # modules');

/** Modules removed: "Removed VCF", "Removed 3 modules". */
export const removedModules = (ms: readonly ModuleState[]) => named(ms.map(moduleName), 'Removed', 'Removed # modules');

/** Clips changed by a verb: "Moved a clip", "Moved 3 clips". */
export const clipsLabel = (verb: string, count: number) => `${verb} ${count === 1 ? 'a clip' : `${count} clips`}`;

/** Notes changed by a verb: "Moved a note", "Moved 5 notes". */
export const notesLabel = (verb: string, count: number) => `${verb} ${count === 1 ? 'a note' : `${count} notes`}`;

/** What toggleLoop does to a song: switches its loop on, or off. */
export const loopToggled = (s: Song) => (s.loop && !s.loop.off ? 'Turned the loop off' : 'Turned the loop on');

/** A track's name in a label: “Bass”. */
export const quoted = (name: string) => `“${name}”`;
