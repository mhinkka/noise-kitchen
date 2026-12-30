// What a module panel can reach: its own state and spec, and the app actions.
import { createContext, useContext } from 'react';
import type { Engine } from '../audio/Engine';
import type { AudioModule } from '../audio/AudioModule';
import type { Multi } from '../core/multi';
import type { Wave } from '../core/wavetable';
import type { Song } from '../core/song';
import type { Feed } from '../core/songFeeds';
import type { AnalyseSubject } from './analysis/subject';
import type { KitSounds, ModType, ModuleSpec, ModuleState } from '../core/types';

/** Actions the app offers to module panels. */
/** What starting a cable drag needs from a pointer event (a React one, or a native one for touch). */
export type PointerStart = Pick<PointerEvent, 'button' | 'clientX' | 'clientY' | 'ctrlKey' | 'metaKey' | 'pointerType' | 'preventDefault' | 'stopPropagation'>;

export interface Actions {
  engine: Engine;
  /** Sets a parameter without an undo step; call begin() first for one. For knobs, see turnKnob. */
  setParam(mid: string, k: string, v: number): void;
  /** Records an undo step for the changes that follow. */
  begin(label: string): void;
  /** The hand starts a new movement on a knob: its first change will be an undo step. */
  touchKnob(): void;
  /** The hand turns a knob, or switches one that can follow a line. While knobs are recorded, this writes its line instead of its value. */
  turnKnob(mid: string, param: string, v: number): void;
  /** The hand takes hold of a knob, or lets it go. */
  grabKnob(mid: string, param: string, held: boolean): void;
  /** Starts dragging a cable from or to a jack. */
  jackDown(e: PointerStart, mid: string, port: string, out: boolean): void;
  /** The right button on a jack, at a screen point: removes every cable from it, or on an empty input opens the menu that patches it from the track. */
  jackMenu(x: number, y: number, mid: string, port: string, out: boolean): void;
  /** Registers a jack's element so cables can be drawn to it (null when it unmounts). */
  reg(key: string, el: HTMLElement | null): void;
  /** Colour of the newest cable plugged into a jack, or undefined if none is. Read it outside rendering, e.g. in a frame loop. */
  cableColor(mid: string, port: string, out: boolean): string | undefined;
  /** Removes a module and its cables. */
  remove(mid: string): void;
  /** A press on a module's name: a click selects it, a drag moves it, holding a finger still opens its menu. */
  modDown(e: React.PointerEvent, mid: string): void;
  /** Opens the module menu (copy, paste, duplicate, remove) at a screen point. */
  modMenu(x: number, y: number, mid: string): void;
  /** Opens the help window of a module type. */
  help(type: ModType): void;
  /** Chooses the sample a SAMPLER plays (empty for none). */
  setSample(mid: string, id: string): void;
  /** Loads an audio file into a SAMPLER. */
  loadSample(mid: string, file: File): void;
  /** Changes what a MULTI plays, as one undo step with a label; without one it belongs to the step begin() has made. */
  changeMulti(mid: string, fn: (m: Multi) => Multi, label?: string): void;
  /** Changes what the drums of a KIT sound like, as one undo step with a label; without one it belongs to the step begin() has made. */
  changeKit(mid: string, fn: (kit: KitSounds | undefined) => KitSounds | undefined, label?: string): void;
  /** Gives a WAVE another wavetable, as one undo step with a label; without one it belongs to the step begin() has made. */
  setWave(mid: string, wave: Wave, label?: string): void;
  /** Loads an audio file and has a drum of a KIT, by its note, play it. */
  loadDrum(mid: string, note: number, file: File): void;
  /** Shows a message for a moment at the bottom of the page. */
  say(text: string): void;
  /** Takes back the last undo step, or does it again: for dialogs, which the keys of the rack do not reach. */
  undo(): void;
  redo(): void;
  /** Loads audio files into a MULTI: as samples of their own, or the first of them in place of zone `at`'s. */
  loadZones(mid: string, files: readonly File[], at?: number): void;
  /** Sets Root and Fine of all samples of a MULTI to the notes they have. */
  findNotes(mid: string): void;
  /** The open song, as it is now. */
  song(): Song;
  /** Opens the samples window, at a sample if one is given. */
  manageSamples(id?: string): void;
  /** Opens the properties of a sample. */
  showSample(id: string): void;
  /** Opens the Analyse window for a sample. */
  analyse(subject: AnalyseSubject): void;
  /** Waits for the next MIDI control change and maps it to a knob. */
  midiLearn(mid: string, param: string): void;
  /** Gives a knob to knob n (from 1) of a MIDI controller the app knows; 0 leaves it to the app what those move. */
  controllerKnob(mid: string, param: string, n: number): void;
  /** Removes a knob's MIDI mapping. */
  midiUnmap(mid: string, param: string): void;
  /** Gives a knob a line to follow along the song, if it has none, and shows it in the tracks view. */
  automate(mid: string, param: string): void;
  /** Takes a knob's line away. */
  removeLine(mid: string, param: string): void;
  /** The id the audio engine knows a module by: inside a sub-patch, prefixed with the sub-patches around it. */
  engineId(mid: string): string;
  /** Shows the inside of a sub-patch in the rack. */
  openSub(mid: string): void;
  /** Stores the knobs of a SCENES module's level as its scene slot (1-based), as one undo step. */
  storeScene(mid: string, slot: number): void;
  /** Recalls scene slot of a SCENES module, as one undo step. */
  recallScene(mid: string, slot: number): void;
  /** Empties scene slot of a SCENES module, as one undo step. */
  clearScene(mid: string, slot: number): void;
  /** Sets the code of a SCRIPT module, as one undo step; the module restarts with it. */
  setCode(mid: string, code: string): void;
  /** Changes the text of a NOTE without an undo step; call begin() first for one. */
  setText(mid: string, text: string): void;
  /** Gives a module a name for its panel, as one undo step; '' puts back its type's name. */
  setName(mid: string, name: string): void;
  /**
   * Says the installed module libraries changed: the rack is checked again, so placeholders whose
   * module is now installed come back and modules no longer installed become placeholders. msg is shown.
   */
  libraryChanged(msg: string): void;
}

/** Context of one module panel. dragDir: the kind of jack a cable being dragged needs, if any; learn: the knob waiting for a MIDI control. */
export interface PanelCtx {
  mod: ModuleState; spec: ModuleSpec; a: Actions; dragDir: 'i' | 'o' | null; learn: string | null;
  /** Inside a sub-patch: this module's jacks that are the sub-patch's own, keyed "port:i" or "port:o", with their labels. */
  ports?: Record<string, string>;
  /** The module as it was in the instrument's original, if it has one (core/originalInstrument.ts). */
  was?: ModuleState;
  /** Its jacks that carry several channels now (wideJacks in core/poly.ts). */
  wide?: string;
  /** What the module gets from its track and the song without a cable. */
  feeds?: readonly Feed[];
}

/** Provides PanelCtx to the controls of one module panel. */
export const PanelContext = createContext<PanelCtx | null>(null);

/** The context of the module panel being rendered. */
export function usePanel(): PanelCtx {
  const c = useContext(PanelContext);
  if (!c) throw new Error('usePanel() must be used inside a module panel');
  return c;
}

/** A getter for all voices of the running audio module of the panel being rendered, for showing what each of them does. */
export function useVoices<T extends AudioModule>(): () => T[] {
  const { mod, a } = usePanel();
  return () => a.engine.voices<T>(a.engineId(mod.id)).filter(v => v !== undefined);
}

/** A getter for the running audio module of the panel being rendered, cast to its class: the first voice of a polyphonic one. */
export function useAudio<T extends AudioModule>(): () => T | undefined {
  const { mod, a } = usePanel();
  return () => a.engine.get<T>(a.engineId(mod.id));
}
