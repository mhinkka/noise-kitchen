// Registry of every module type. To add a module, write a file exporting a ModuleSpec and list it here.
import type { ModType, ModuleDef, ModuleSpec } from '../core/types';
import adsr from './adsr';
import atten from './atten';
import audio from './audio';
import chorus from './chorus';
import clock from './clock';
import coin from './coin';
import comp from './comp';
import ddl from './ddl';
import delay from './delay';
import { hat, kick, snare } from './drums';
import euclid from './euclid';
import fold from './fold';
import input from './input';
import follow from './follow';
import func from './func';
import keys from './keys';
import lfo from './lfo';
import logic from './logic';
import grain from './grain';
import looper from './looper';
import macro from './macro';
import midicv from './midicv';
import mix from './mix';
import mix8 from './mix8';
import noise from './noise';
import plate from './plate';
import quant from './quant';
import ring from './ring';
import sampler from './sampler';
import scope from './scope';
import seq from './seq';
import seq3 from './seq3';
import sh from './sh';
import slew from './slew';
import svf from './svf';
import trigs from './trigs';
import turing from './turing';
import vca from './vca';
import vcf from './vcf';
import vco from './vco';
import scenes from './scenes';
import sub from './sub';

/** Every module type, keyed by type. */
export const MODULES: Record<ModType, ModuleSpec> = {
  keys, midicv, input, scenes, clock, euclid, seq, seq3, turing, trigs, vco, macro, sampler, kick, snare, hat, lfo, func, noise, sh, quant, slew, atten, logic, coin,
  vcf, svf, fold, adsr, follow, vca, ring, mix, mix8, comp, chorus, delay, ddl, looper, grain, plate, scope, audio, sub,
};

/** Every module type that can be added on its own: all but sub-patches, which are made from other modules. */
export const MODULE_ORDER = (Object.keys(MODULES) as ModType[]).filter(t => t !== 'sub');

/** The complete spec of a module type. */
export const getSpec = (type: ModType): ModuleSpec => MODULES[type];

/** The definition (name, look, controls and jacks) of a module type. */
export const getDef = (type: ModType): ModuleDef => MODULES[type].def;
