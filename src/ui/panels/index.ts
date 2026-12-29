// The panel of every module type: what is under a module's header on the rack. The modules themselves, with their sound,
// are in modules/ and know nothing of their panels, so that they also work where there is no page. See decision 96.
import type { ComponentType } from 'react';
import type { BuiltinType, ModType } from '../../core/types';
import { isBuiltinType } from '../../modules';
import { MultiPanel } from '../multi/multiPanel';
import { WavePanel } from '../wavetable/wavePanel';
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
import indent from './indent';
import drums from './drums';
import eq from './eq';
import euclid from './euclid';
import fold from './fold';
import follow from './follow';
import func from './func';
import grain from './grain';
import input from './input';
import keys from './keys';
import kit from './kit';
import lfo from './lfo';
import logic from './logic';
import looper from './looper';
import macro from './macro';
import midicv from './midicv';
import missing from './missing';
import mix from './mix';
import mix8 from './mix8';
import mult from './mult';
import noise from './noise';
import plate from './plate';
import quant from './quant';
import ret from './return';
import ring from './ring';
import sampler from './sampler';
import scenes from './scenes';
import scope from './scope';
import script from './script';
import seq from './seq';
import seq3 from './seq3';
import seqsw from './seqsw';
import sh from './sh';
import slew from './slew';
import spectrum from './spectrum';
import sub from './sub';
import svf from './svf';
import sw from './switch';
import trackin from './trackIn';
import trigs from './trigs';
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
import ScriptedPanel from './scripted';

/** NEW ROW has nothing under its header: the frame in ui/Panel.tsx draws all of it. */
const NoPanel = () => null;

/** Every built-in module's panel, keyed by type. Each reads its module through usePanel(). */
const PANELS: Record<BuiltinType, ComponentType> = {
  keys, midicv, trackin, input, return: ret, scenes, clock, div, euclid, seq, seq3, turing, trigs, arp, vco, macro, wave: WavePanel, sampler, multi: MultiPanel, kick: drums, snare: drums, hat: drums, kit, lfo, func, noise, sh, quant, slew, atten, mult, switch: sw, seqsw, logic, coin, script,
  vcf, svf, fold, adsr, follow, vca, ring, mix, mix8, comp, eq, chorus, delay, ddl, looper, grain, vocoder, room, plate, scope, spectrum, audio, newrow: NoPanel, indent, split, merge, xfade, gate, pitch, note, sub, missing,
};

/** The panel of a module type: a built-in one's own, or the one all modules from libraries share. */
export const panelOf = (type: ModType): ComponentType => (isBuiltinType(type) ? PANELS[type] : ScriptedPanel);
