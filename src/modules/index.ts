// Registry of every module type. Built-in modules: write a file exporting a ModuleSpec and list it in
// BUILTIN below, and its panel in ui/panels/index.ts. Modules can also be added while the app runs (registerModule), from module libraries;
// a module of a type that is neither (a library not installed) loads as a MISSING placeholder.
import { liveColor, moduleColor, setCustomFamilies } from '../core/moduleGroups';
import type { BuiltinType, CustomType, ModType, ModuleDef, ModuleSpec } from '../core/types';
import adsr from './adsr';
import arp from './arp';
import atten from './atten';
import audio from './audio';
import chorus from './chorus';
import clock from './clock';
import coin from './coin';
import comp from './comp';
import ddl from './ddl';
import delay from './delay';
import div from './div';
import { hat, kick, snare } from './drums';
import eq from './eq';
import euclid from './euclid';
import fold from './fold';
import input from './input';
import follow from './follow';
import func from './func';
import keys from './keys';
import kit from './kit';
import lfo from './lfo';
import logic from './logic';
import grain from './grain';
import looper from './looper';
import macro from './macro';
import midicv from './midicv';
import mix from './mix';
import mix8 from './mix8';
import mult from './mult';
import multi from './multi';
import wave from './wave';
import seqsw from './seqsw';
import sw from './switch';
import newrow from './newrow';
import indent from './indent';
import noise from './noise';
import plate from './plate';
import quant from './quant';
import ring from './ring';
import sampler from './sampler';
import scope from './scope';
import spectrum from './spectrum';
import seq from './seq';
import seq3 from './seq3';
import sh from './sh';
import slew from './slew';
import svf from './svf';
import trigs from './trigs';
import trackin from './trackIn';
import ret from './return';
import turing from './turing';
import split from './split';
import merge from './merge';
import xfade from './xfade';
import gate from './gate';
import pitch from './pitch';
import note from './note';
import vca from './vca';
import vcf from './vcf';
import vco from './vco';
import vocoder from './vocoder';
import room from './room';
import scenes from './scenes';
import script from './script';
import missing from './missing';
import sub from './sub';

/** Every built-in module type, keyed by type. */
const BUILTIN: Record<BuiltinType, ModuleSpec> = {
  keys, midicv, trackin, input, return: ret, scenes, clock, div, euclid, seq, seq3, turing, trigs, arp, vco, macro, wave, sampler, multi, kick, snare, hat, kit, lfo, func, noise, sh, quant, slew, atten, mult, switch: sw, seqsw, logic, coin, script,
  vcf, svf, fold, adsr, follow, vca, ring, mix, mix8, comp, eq, chorus, delay, ddl, looper, grain, vocoder, room, plate, scope, spectrum, audio, newrow, indent, split, merge, xfade, gate, pitch, note, sub, missing,
};

// Each colour is worked out as it is asked for, as the user may change those of the families
for (const [type, { def }] of Object.entries(BUILTIN)) liveColor(def, () => moduleColor(type as BuiltinType));

/** Built-in types that are never added from the Add module panel: sub-patches are made from modules, placeholders appear on loading. */
const NOT_ADDABLE: readonly ModType[] = ['sub', 'missing'];

/** Modules registered while the app runs, in the order they were registered. */
const custom = new Map<CustomType, ModuleSpec>();
setCustomFamilies(t => custom.get(t as CustomType)?.def.family);
const listeners = new Set<() => void>();
let version = 0;

/** Whether a type is built in. */
export const isBuiltinType = (t: string): t is BuiltinType => Object.prototype.hasOwnProperty.call(BUILTIN, t);

/** Whether a type is one this app can play now: built in, or registered. */
export const isKnownType = (t: unknown): t is ModType => typeof t === 'string' && (isBuiltinType(t) || custom.has(t as CustomType));

/**
 * Adds a module type while the app runs, or replaces one registered before under the same type. Its
 * type must start with "lib:", so it can never clash with a built-in module. Patches already loaded
 * keep any placeholders for it until they are loaded again.
 */
export function registerModule(spec: ModuleSpec) {
  const t = spec.def.type;
  if (!t.startsWith('lib:')) throw new Error(`A registered module type must start with "lib:", not "${t}"`);
  custom.set(t as CustomType, spec);
  changed();
}

/** Takes away a registered module type. Built-in types cannot be removed. */
export function unregisterModule(type: CustomType) {
  if (custom.delete(type)) changed();
}

function changed() {
  version++;
  listeners.forEach(l => l());
}

/** Calls cb whenever modules are registered or removed. Returns a function that stops listening. */
export function subscribeModules(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** A number that changes whenever the registered modules change, for caches built from them. */
export const modulesVersion = () => version;

/** Every module type that can be added from the Add module panel: built-in ones in their order, then registered ones. */
export function moduleOrder(): ModType[] {
  return [...(Object.keys(BUILTIN) as BuiltinType[]).filter(t => !NOT_ADDABLE.includes(t)), ...custom.keys()];
}

/** The complete spec of a module type. An unknown type (a module just taken away) gets the MISSING placeholder's. */
export const getSpec = (type: ModType): ModuleSpec =>
  (isBuiltinType(type) ? BUILTIN[type] : custom.get(type as CustomType)) ?? BUILTIN.missing;

/** The definition (name, look, controls and jacks) of a module type. */
export const getDef = (type: ModType): ModuleDef => getSpec(type).def;
