// The instruments that can play a part of a MIDI file: every one that plays a track's notes, built-in or saved here.
import { nearestGm, type GmProgram } from '../../core/generalMidi';
import { instrumentCategories } from '../../core/categories';
import { noteRoute } from '../../core/songPlayback';
import { asChosen } from '../../core/instrumentInfo';
import { instrumentChoices, type InstrumentChoice } from '../presetMenu';
import type { MidiPart, PlayedPart } from '../../core/midiImport';


/** Instruments under a heading, by name. */
export interface InstrumentGroup { label: string; choices: InstrumentChoice[] }

/** The instruments to choose from as they are when this is made, and which suits a program. */
export class MidiInstruments {
  private readonly byKey: ReadonlyMap<string, InstrumentChoice>;
  /** The user's own, and then the built-in ones by category. */
  readonly groups: readonly InstrumentGroup[];

  constructor(list: readonly InstrumentChoice[] = instrumentChoices(() => {})) {
    const able = list.filter(c => noteRoute(c.value).names.length).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
    this.byKey = new Map(able.map(c => [c.key, c]));
    const builtin = able.filter(c => !c.mine), other = 'Other';
    const groups = [
      { label: 'My instruments', choices: able.filter(c => c.mine) },
      ...instrumentCategories.order(builtin.flatMap(c => c.category ?? [])).map(label => ({ label, choices: builtin.filter(c => c.category === label) })),
      { label: other, choices: builtin.filter(c => !c.category) },
    ];
    this.groups = groups.filter(g => g.choices.length);
  }

  /** The instrument with a key, if there is one. */
  get(key: string) { return this.byKey.get(key); }

  /** A part played by the instrument with a key, ready to become a track; undefined if there is no such instrument. */
  playing(part: MidiPart, key: string): PlayedPart | undefined {
    const c = this.get(key);
    return c && { part, instrument: asChosen(c.value, c.name, c.info) };
  }

  /** Every part played by the instrument that stands for its program, as the dialog first offers; parts no instrument suits are left out. */
  defaults(parts: readonly MidiPart[]): PlayedPart[] {
    return parts.flatMap(part => this.playing(part, this.nearest(part.gm)) ?? []);
  }

  /** The key of the instrument that stands for a program, the user's own first, or else of the nearest; '' when there is none at all. */
  nearest(gm: GmProgram): string {
    const able = [...this.byKey.values()].filter(c => c.gm), to = nearestGm(gm, able.map(c => c.gm!)), fits = able.filter(c => c.gm === to);
    return (fits.find(c => c.mine) ?? fits[0])?.key ?? '';
  }
}
