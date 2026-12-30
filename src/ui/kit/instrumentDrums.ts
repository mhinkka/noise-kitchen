// The instruments a drum of KIT can be made of, and the menu entries for them: those that play the notes of a track, built-in and saved in this browser.
import { useCallback, useEffect, useRef, useState } from 'react';
import { recordDrum } from '../../audio/drumRecorder';
import { firstNote, HIGHEST_MADE, LOWEST_MADE, madeName } from '../../core/drumRecording';
import type { DrumPlays } from '../../core/kitSounds';
import { pitchName } from '../../core/scales';
import { noteRoute } from '../../core/songPlayback';
import type { DrumSound, Patch } from '../../core/types';
import { usePanel } from '../context';
import type { MenuEntry, MenuSub } from '../menuLists';
import { instrumentChoices, instrumentsToChoose, type InstrumentChoice } from '../presetMenu';

/** An instrument to make a drum of, and the note to play on it: where left out, the one that suits it. */
export interface DrumMaker { choice: InstrumentChoice; pitch?: number }

/** Those that play notes. onPick: gets the one chosen in a menu. */
function playable(onPick: (c: InstrumentChoice) => void = () => {}): InstrumentChoice[] {
  const list = instrumentChoices((patch: Patch) => { const c = list.find(x => x.value === patch); if (c) onPick(c); });
  return list.filter(c => noteRoute(c.value).names.length > 0).map(c => ({ ...c, entry: () => ({ ...c.entry(), remove: undefined }) }));
}

/** The instrument that a sample was made of, if it is still there. */
const makerOf = (made: DrumSound['made']): InstrumentChoice | undefined => made && instrumentChoices(() => {}).find(c => c.name === made.name && !!c.mine === !!made.own);

/** The sub-menu of all of them. */
export function instrumentsMenu(onPick: (c: InstrumentChoice) => void): MenuSub {
  const all = instrumentsToChoose(playable(onPick));
  return {
    kind: 'sub', key: 'instruments', label: 'An instrument', title: 'Records one note of an instrument as a sample, for this drum to play. It then sounds the same at each hit, only louder or softer, and does not follow later changes of the instrument.',
    items: [all.saved(), ...all.categories()], search: all.search(),
  };
}

/** What can be done with a sample made of an instrument: another note, or the same one again. */
export function madeEntries(made: NonNullable<DrumSound['made']>, make: (m: DrumMaker) => void): MenuEntry[] {
  const choice = makerOf(made), at = (pitch: number) => choice && make({ choice, pitch });
  if (!choice) return [{ key: 'again', label: 'Make again', disabled: true, title: `“${made.name}” is not in this browser.`, onSelect: () => {} }];
  const notes = Array.from({ length: HIGHEST_MADE - LOWEST_MADE + 1 }, (_, i) => LOWEST_MADE + i), octaves = [...new Set(notes.map(n => Math.floor(n / 12)))];
  return [
    { kind: 'sub', key: 'note', label: `Its note: ${pitchName(made.pitch)}`, title: `Which note of “${made.name}” is recorded.`, items: octaves.map((o): MenuEntry => ({
      kind: 'sub', key: `o${o}`, label: `Octave ${o - 1}`, items: notes.filter(n => Math.floor(n / 12) === o).map(n => ({ key: String(n), label: pitchName(n), cur: n === made.pitch, onSelect: () => at(n) })),
    })) },
    { key: 'again', label: 'Make again', title: `Records “${made.name}” anew, as it is saved now.`, sep: true, onSelect: () => at(made.pitch) },
  ];
}

/** Makes drums of instruments. working: the drums being made, each with the name of what is coming; make: records one and hands it over, unless the window has closed or another was asked for. */
export function useDrumMaking(onMade: (drum: number, plays: DrumPlays, name: string) => void) {
  const { a } = usePanel(), [working, setWorking] = useState<ReadonlyMap<number, string>>(new Map());
  const asked = useRef(new Map<number, object>());
  useEffect(() => { const all = asked.current; return () => all.clear(); }, []);
  const make = useCallback((drum: number, { choice, pitch = firstNote(choice.value, choice.category, drum) }: DrumMaker) => {
    const name = madeName(choice.name, pitch), mine = {}, current = () => asked.current.get(drum) === mine;
    asked.current.set(drum, mine);
    setWorking(w => new Map(w).set(drum, name));
    a.engine.resume();
    recordDrum(a.engine.ctx, { name: choice.name, instrument: choice.value, category: choice.category, pitch }).then(got => {
      if (!current()) return;
      if (!got) { a.say(`“${choice.name}” makes no sound at ${pitchName(pitch)}. Choose another instrument or note.`); return; }
      onMade(drum, { sample: got.id, made: { name: choice.name, pitch, ...(choice.mine ? { own: true as const } : {}) } }, `“${name}”`);
      if (!got.saved) a.say(`This browser will not keep “${name}” after a reload. Export the instrument to keep it.`);
    }, () => { if (current()) a.say(`“${choice.name}” could not be recorded.`); }).finally(() => {
      if (!current()) return;
      asked.current.delete(drum);
      setWorking(w => new Map([...w].filter(([d]) => d !== drum)));
    });
  }, [a, onMade, setWorking]);
  return { working, make };
}
