// The choice of what a drum of KIT plays: a button with its name, which opens a menu of its own sound, those of the other drums, the instruments and the samples.
import { sampleShelves } from '../../core/categories';
import { DRUMS_BY_KIND } from '../../core/drumKinds';
import { drumName } from '../../core/rollRows';
import type { DrumPlays as Plays } from '../../core/kitSounds';
import type { DrumSound } from '../../core/types';
import { MOST_DRUM_SECS } from '../../audio/drumSamples';
import { listSamples } from '../../audio/samples';
import { usePanel } from '../context';
import { drumNameTip } from '../drumTip';
import { DropMenu } from '../dropMenu';
import { instrumentsMenu, madeEntries, type DrumMaker } from './instrumentDrums';
import type { MenuEntry } from '../menuLists';
import { padColor } from '../padLine';
import { sampleMenu } from '../samples/sampleMenu';

/** The button. label: what it plays now, in words; onChoose: gets the other sound, with what to call it; onMake: records an instrument for it; onFile: asks for a file to load. */
export function DrumPlays({ note, sound, label, onChoose, onMake, onFile }: { note: number; sound?: DrumSound; label: string; onChoose(plays: Plays, name: string): void; onMake(m: DrumMaker): void; onFile(): void }) {
  const { a, spec } = usePanel(), tip = spec.doc.extra!.sample, own = sound?.drum === undefined && !sound?.sample;
  const drum = (d: number): MenuEntry => ({ key: String(d), label: drumName(d), title: drumNameTip(d)['data-tip'], tipTitle: drumName(d), color: padColor(d), cur: d === sound?.drum, onSelect: () => onChoose({ drum: d }, drumName(d)) });
  const samples = () => sampleMenu(a.song(), { onPick: id => onChoose({ sample: id }, `“${listSamples().find(s => s.id === id)?.name}”`), onFile }, sound?.sample);
  const entries = (): MenuEntry[] => {
    const { entries: items, search } = samples().read();
    return [
      { key: 'own', label: 'Its own sound', cur: own, sep: true, onSelect: () => onChoose({}, 'its own sound') },
      { kind: 'sub', key: 'drums', label: 'Another drum in KIT', items: DRUMS_BY_KIND.filter(d => d !== note).map(drum) },
      instrumentsMenu(choice => onMake({ choice })),
      { kind: 'sub', key: 'samples', label: 'A sample', items, search, sep: !!sound?.made },
      ...(sound?.made ? madeEntries(sound.made, onMake) : []),
    ];
  };
  const chosen = sound?.sample ? listSamples().find(s => s.id === sound.sample) : undefined, color = chosen ? sampleShelves.color(chosen) : sound?.drum !== undefined ? padColor(sound.drum) : undefined;
  const long = (chosen?.secs ?? 0) > MOST_DRUM_SECS ? `This sample is long: only its first ${MOST_DRUM_SECS} seconds are played. ` : '';
  return (
    <DropMenu overPage label={`What ${drumName(note)} plays`} buttonLabel={`What ${drumName(note)} plays: ${label}`} buttonClass="dks-plays" buttonTip={{ tipTitle: tip.label, title: long + tip.text }}
      button={<>{color && <i className="pm-bar" style={{ background: color }} />}<span>{label}</span></>} entries={entries} onChange={cb => samples().onChange(cb)} />
  );
}
