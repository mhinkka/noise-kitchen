// Pure patch edits on modules' knobs and MIDI mappings. Each returns a new patch and leaves the old
// one untouched, so the app can hand them straight to its undo history.
import { defOf } from './subpatch';
import { fromNorm, isToggle } from './params';
import type { MidiMap, ModuleState, Patch } from './types';

/** A copy of a module with its MIDI mappings replaced; mappings that end up empty are removed. */
function withMidi(m: ModuleState, midi: Record<string, MidiMap>): ModuleState {
  return { ...m, midi: Object.keys(midi).length ? midi : undefined };
}

/**
 * Sets every knob and switch of the given modules to its default (random = false), or every knob to a
 * random position (random = true). Randomize leaves on/off switches and knobs marked norand, such as
 * output volume, as they are, so it never switches a module off or blasts the speakers.
 */
export function setKnobs(p: Patch, ids: readonly string[], random: boolean, rnd: () => number = Math.random): Patch {
  const set = new Set(ids);
  return {
    ...p,
    modules: p.modules.map(m => {
      if (!set.has(m.id)) return m;
      const params = { ...m.params };
      for (const pd of defOf(m).params) {
        if (!random) params[pd.id] = pd.def;
        else if (!isToggle(pd) && !pd.norand) params[pd.id] = fromNorm(pd, rnd());
      }
      return { ...m, params };
    }),
  };
}

/**
 * Maps a MIDI control change to knob `param` of module `mid`. A controller moves one knob only, so the
 * same CC and channel is taken away from any other knob, as is any controller the knob had before.
 */
export function assignMidi(p: Patch, mid: string, param: string, map: MidiMap): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      const kept = Object.entries(m.midi ?? {}).filter(([k, x]) => !(x.cc === map.cc && x.ch === map.ch) && !(m.id === mid && k === param));
      const midi = Object.fromEntries(kept);
      if (m.id === mid) midi[param] = map;
      return m.id === mid || kept.length !== Object.keys(m.midi ?? {}).length ? withMidi(m, midi) : m;
    }),
  };
}

/** Takes MIDI controller `map` away from every knob it plays. */
export function clearMidiCc(p: Patch, map: MidiMap): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      const kept = Object.entries(m.midi ?? {}).filter(([, x]) => !(x.cc === map.cc && x.ch === map.ch));
      return kept.length === Object.keys(m.midi ?? {}).length ? m : withMidi(m, Object.fromEntries(kept));
    }),
  };
}

/** Removes the MIDI mapping of knob `param` of module `mid`. */
export function removeMidi(p: Patch, mid: string, param: string): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      if (m.id !== mid || !m.midi?.[param]) return m;
      const midi = { ...m.midi };
      delete midi[param];
      return withMidi(m, midi);
    }),
  };
}
