// Shared data types for modules, patches and module documentation.
// Voltages follow VCV Rack conventions: audio ±5 V, envelopes 0–10 V, gates 0/10 V, pitch 1 V/oct (0 V = C4).
import type { Origin } from './origin';
import type { AudioModule, AudioHost } from '../audio/AudioModule';
import type { GmProgram } from './generalMidi';
import type { LanePoint } from './lanes';
import type { Multi } from './multi';
import type { Wave } from './wavetable';
import type { MissingModule } from './placeholder';
import type { Scene } from './sceneData';
import type { SubPatch } from './subpatch';

/** What a port carries. Gate inputs only accept gate outputs. */
export type PortKind = 'audio' | 'cv' | 'gate';

/** Every module type built into the app. Each one has a file in src/modules. */
export type BuiltinType = 'keys' | 'seq' | 'vco' | 'lfo' | 'vcf' | 'adsr' | 'vca' | 'mix' | 'delay' | 'scope' | 'spectrum' | 'audio' | 'noise' | 'sampler' | 'plate' | 'macro' | 'wave' | 'multi' | 'seq3' | 'quant' | 'atten' | 'coin' | 'mix8' | 'ddl'
  | 'func' | 'follow' | 'logic' | 'euclid' | 'fold' | 'chorus' | 'comp' | 'eq' | 'vocoder' | 'room' | 'arp' | 'midicv' | 'looper' | 'input' | 'turing' | 'kick' | 'snare' | 'hat' | 'kit'
  | 'sh' | 'clock' | 'slew' | 'mult' | 'div' | 'svf' | 'ring' | 'grain' | 'trigs' | 'scenes' | 'script' | 'switch' | 'seqsw' | 'trackin' | 'return' | 'newrow' | 'indent' | 'note' | 'split' | 'merge' | 'xfade' | 'gate' | 'pitch' | 'sub' | 'missing';
/** A module type added while the app runs, from a module library: "lib:" then the library and module names. */
export type CustomType = `lib:${string}`;
/** Every module type: built in, or registered at run time (see modules/index.ts registerModule). */
export type ModType = BuiltinType | CustomType;

/** A patch jack on a module panel. poly: an output that always carries this many channels (voices), such as KEYS P.V/Oct, or an input that
 * takes so many one by one in a module with one voice, as SPLIT does, where any other would get their sum. */
export interface PortDef { id: string; label: string; kind: PortKind; poly?: number }

/** A knob or switch. exp: logarithmic travel; step: snap size; fmt: value shown on the panel; norand: Randomize leaves it alone;
 * noauto: it cannot follow a line along the song (see core/automation.ts), as it builds the module again, starts and stops it, or follows the song itself.
 * timed: a line moves it in straight slopes, with the time each value is due, rather than a step at every tick of the module clock: for knobs where
 * those steps are heard, as DELAY Time. Its module must then glide it with AudioModule.follow. */
export interface ParamDef {
  id: string; label: string; min: number; max: number; def: number;
  exp?: boolean; step?: number; fmt?: (v: number) => string; norand?: boolean; noauto?: boolean; timed?: boolean;
}

/**
 * Static description of a module: its look, controls and jacks. poly: the module can run several voices,
 * one per channel of a polyphonic cable patched into it (see core/poly.ts). polyWhen: the button that must be on for
 * that, for a module that otherwise adds the voices up. polyWidth: how many channels its
 * polyphonic outputs carry at the given settings, for a module where that can be changed; otherwise the port says.
 */
export interface ModuleDef {
  type: ModType; name: string; full: string; hp: number; color: string;
  params: ParamDef[]; inputs: PortDef[]; outputs: PortDef[]; poly?: boolean; polyWhen?: string;
  /** May stop computing while nobody hears it, and go on from there: nothing it does in the meantime matters later. */
  rests?: boolean;
  /** The input whose voltage lets the others through: while that is patched and at 0 V, nothing comes out. A function where that differs from input to input. */
  openedBy?: string | ((input: string) => string | undefined);
  /** Keeps to the song's tempo by itself while the song plays (see SongFollower), except while something is patched into the input unless. */
  inTime?: { readonly unless?: string };
  polyWidth?(params: Readonly<Record<string, number>>, port: string): number;
  /** For a module with one voice that treats each note of a thick cable by itself inside: the inputs of which a thick cable makes this one take every note apart. */
  apartBy?(input: string): readonly string[];
  /** For a module added at run time: the id of the family it belongs with in menus (see core/moduleGroups.ts); others go under Custom. */
  family?: string;
  /** A bare strip, without a name, buttons or jacks, after which the rack starts a new row. */
  rowBreak?: boolean;
  /** The id of the parameter that says how wide it is, in HP, for a module whose right edge can be dragged. */
  widthOf?: string;
  /** Empty space, without a name, buttons or jacks. */
  space?: boolean;
}

/** User documentation for a module, shown in its help window and in tooltips. */
export interface ModuleDoc {
  /** One short line on what the module is for, shown as its tooltip in menus. */
  purpose: string;
  about: string;
  params: Record<string, string>;
  inputs: Record<string, string>;
  outputs: Record<string, string>;
  usage: string[];
  tips?: string[];
  /** Panel controls that are not knobs, such as buttons and pickers. */
  extra?: Record<string, { label: string; text: string }>;
}

/** Constructor of a module's audio implementation. */
export type AudioModuleClass = new (host: AudioHost, id: string, params: Record<string, number>) => AudioModule;

/** Everything one module type provides: the common interface every module file exports. */
export interface ModuleSpec {
  def: ModuleDef;
  doc: ModuleDoc;
  /** Audio implementation, created once for every instance in the rack. */
  audio: AudioModuleClass;
}

/** One end of a cable: module id and port id. */
export interface End { m: string; p: string }

/** One module in a patch. sample: id of the audio sample a SAMPLER plays (see audio/samples.ts). */
export interface ModuleState {
  id: string; type: ModType; params: Record<string, number>; sample?: string;
  /** Knobs played from a hardware MIDI controller: parameter id → controller number and channel (1–16). */
  midi?: Record<string, MidiMap>;
  /** Knobs the user gave to a knob of a controller the app knows: parameter id → its number, from 1 (see core/controllerKnobs.ts). */
  ctl?: Record<string, number>;
  /** Lines that knobs follow while the song plays: parameter id → points in beats of the song (see core/automation.ts). Only instruments in a song have them. */
  auto?: Record<string, readonly LanePoint[]>;
  /** Taken out of the sound: an effect passes its input straight through, anything else is silent (see core/bypass.ts). */
  bypass?: boolean;
  /** For a sub-patch (type 'sub'): the modules inside it and the knobs and jacks it shows (see core/subpatch.ts). */
  sub?: SubPatch;
  /** For a SCENES module: its stored scenes, slot 1 first; an empty slot is null (see core/scenes.ts). */
  scenes?: (Scene | null)[];
  /** For a MULTI module: its samples, each with the notes it plays for, and its envelopes (see core/multi.ts). */
  multi?: Multi;
  /** For a KIT module: the drums that sound otherwise than usual, by their notes (see core/kitSounds.ts). */
  kit?: KitSounds;
  /** For a WAVE module: its wavetable, where that is not the first of the app's (see core/wavetable.ts). */
  wave?: Wave;
  /** For a SCRIPT module: its code, a JavaScript class run in the audio worklet (see core/scriptCode.ts). */
  code?: string;
  /** For a NOTE module: what is written on it, as Markdown (see core/noteText.ts). */
  text?: string;
  /** A name given to the module (SCRIPT), shown on its panel and in menus instead of its type's name. */
  name?: string;
  /** For a placeholder (type 'missing'): the module of an unknown type it stands for (see core/placeholder.ts). */
  missing?: MissingModule;
}

/** A MIDI control change (CC) that moves a knob. */
export interface MidiMap { cc: number; ch: number }

/** A cable from an output (from) to an input (to). */
export interface Cable { id: string; from: End; to: End; color: string }

/**
 * What a drum of a KIT plays, where that is not as usual. drum: the drum whose sound it has, by its note; or sample: the id of a sample it plays. Then its tuning in semitones, how long it rings and
 * how loud it is as factors, and its place: 0 for its own, −1 for all to the left and 1 to the right.
 * made: the instrument and the note that the sample was made from, by its name, and whether it is one of the user's own, for making it again.
 */
export interface DrumSound { drum?: number; sample?: string; made?: { name: string; pitch: number; own?: true }; tune?: number; decay?: number; gain?: number; pan?: number }
/** The sounds chosen for the drums of a KIT, by their notes; those missing are as usual. */
export type KitSounds = Readonly<Record<number, DrumSound>>;

/** How a drum kit is laid out for the hand (see core/drumLayout.ts). shown: the drums with a row in the drum editor, by their notes from the lowest up; missing for the usual ones. pads: the drum each pad of a MIDI controller plays, by its place from 0, or null for none; those missing play what they send (core/padMap.ts). */
export interface DrumLayout { shown?: number[]; pads?: Record<number, number | null> }

/**
 * A complete rack: modules in panel order, and the cables between them. The whole rack also carries
 * the instrument's name, description, category and General MIDI program (see core/instrumentInfo.ts), so Undo covers them; inside a
 * sub-patch they are unused. builtin: the built-in instrument it is, or false for the user's own (see core/origin.ts).
 */
export interface Patch { modules: ModuleState[]; cables: Cable[]; name?: string; desc?: string; category?: string; gm?: GmProgram; drums?: DrumLayout; builtin?: Origin }
