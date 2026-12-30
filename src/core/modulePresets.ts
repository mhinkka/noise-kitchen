// Module presets: a module's settings (knobs, plus its sample or samples, wavetable, script code, text or name where it has them)
// kept apart from any rack, to load into another module of the same type. These are the pure parts;
// ui/modulePresetStore.ts keeps them in the browser.
import { sanitizeKit } from './kitSounds';
import { sanitizeMulti } from './multi';
import { clamp } from './params';
import { defOf } from './subpatch';
import type { ModType, ModuleState, Patch } from './types';
import { sanitizeWave } from './wavetable';

/** What a preset holds: a module's settings without its place in a rack (id, cables, MIDI, bypass). */
export type PresetState = Pick<ModuleState, 'params' | 'sample' | 'multi' | 'kit' | 'wave' | 'code' | 'text' | 'name'>;

/** A saved preset: its name, the module type it is for, when it was saved, and the settings. */
export interface ModulePreset { name: string; type: ModType; saved: string; state: PresetState }

/** Longest preset name, in characters. */
export const MAX_PRESET_NAME = 40;

/** Types that have no presets: sub-patches are saved whole to My sub-patches, and placeholders have nothing to keep. */
const NO_PRESETS: readonly ModType[] = ['sub', 'missing'];

/** Whether a module can have presets. */
export const hasPresets = (m: Pick<ModuleState, 'type'>) => !NO_PRESETS.includes(m.type);

/** A preset name tidied: spaces trimmed and the length limited; empty if nothing is left. */
export const presetName = (raw: string) => raw.trim().replace(/\s+/g, ' ').slice(0, MAX_PRESET_NAME);

/** The settings of module m to keep in a preset. */
export function presetOf(m: ModuleState): PresetState {
  const s: PresetState = { params: { ...m.params } };
  if (m.sample) s.sample = m.sample;
  if (m.multi) s.multi = m.multi;
  if (m.kit) s.kit = m.kit;
  if (m.wave) s.wave = m.wave;
  if (m.code !== undefined) s.code = m.code;
  if (m.text) s.text = m.text;
  if (m.name) s.name = m.name;
  return s;
}

/**
 * Settings read back from storage, checked: knob values must be finite numbers, and the other fields
 * strings. Returns null when there is nothing usable.
 */
export function checkPresetState(x: unknown): PresetState | null {
  const r = x as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !r.params || typeof r.params !== 'object') return null;
  const params: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.params as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) params[k] = v;
  const s: PresetState = { params };
  if (typeof r.sample === 'string') s.sample = r.sample;
  const multi = sanitizeMulti(r.multi);
  if (multi) s.multi = multi;
  const kit = sanitizeKit(r.kit);
  if (kit) s.kit = kit;
  const wave = sanitizeWave(r.wave);
  if (wave) s.wave = wave;
  if (typeof r.code === 'string') s.code = r.code;
  if (typeof r.text === 'string') s.text = r.text;
  if (typeof r.name === 'string') s.name = r.name;
  return s;
}

/**
 * Loads preset settings into module mid. Every knob the module has takes the preset's value, kept
 * within the knob's range, or its default if the preset lacks it (a preset from an older version);
 * values for knobs the module does not have are dropped. The samples, drum sounds, wavetable, code, text and name are replaced too.
 * The module's id, cables, MIDI mappings and bypass stay as they were.
 */
export function applyPreset(p: Patch, mid: string, s: PresetState): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      if (m.id !== mid) return m;
      const next: ModuleState = { ...m, sample: s.sample, multi: s.multi, kit: s.kit, wave: s.wave, code: m.code === undefined ? undefined : s.code ?? m.code, text: s.text, name: s.name };
      // The knobs come from the module as the preset makes it: a SCRIPT's knobs depend on its code
      const params: Record<string, number> = {};
      for (const pd of defOf(next).params) {
        const v = s.params[pd.id];
        params[pd.id] = typeof v === 'number' && Number.isFinite(v) ? clamp(v, pd.min, pd.max) : pd.def;
      }
      return { ...next, params };
    }),
  };
}
