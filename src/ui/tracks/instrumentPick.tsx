// The dropdown in a track's head that gives the track another instrument, in place, so that sounds can be compared while the song plays.
import { instrumentCategories, sameCategory } from '../../core/categories';
import { instrumentColor, instrumentName } from '../../core/instrumentInfo';
import { isEffectTrack, takesSends } from '../../core/sends';
import type { Track } from '../../core/song';
import { DropMenu } from '../dropMenu';
import type { MenuContent, MenuEntry, TipSource } from '../menuLists';
import { instrumentChoices, instrumentLists, instrumentsToChoose, propertiesEntry, RELOAD_TIP, type LoadInstrument } from '../presetMenu';

/** What the dropdown can do with its track. */
export interface PickActions {
  onLoad: LoadInstrument;
  /** Opens Instrument properties for it. */
  onProperties(): void;
  /** Puts an empty instrument in place and shows its rack. */
  onNew(): void;
  /** Puts the instrument back to its original; undefined if it has none. */
  onReload?(): void;
}

/** What it lists: those of the same category first. An effect track is offered only instruments that take what others send to it. */
function listsFor(t: Track, { onLoad, onProperties, onNew, onReload }: PickActions): MenuContent {
  const { category } = t.instrument, effect = isEffectTrack(t);
  const list = instrumentChoices(onLoad, instrumentName(t.instrument)).filter(c => !effect || takesSends(c.value));
  const all = instrumentsToChoose(list), { saved, byCategory, byGm } = instrumentLists(list, effect ? [] : undefined);
  const alike: MenuEntry[] = category ? all.where(c => !!c.category && sameCategory(c.category, category)).entries('alike') : [];
  // A line stands under an entry with `sep`
  const subs = [saved, { ...byCategory, sep: !byGm.items.length }, ...(byGm.items.length ? [{ ...byGm, sep: true }] : [])];
  return {
    entries: [
      ...(alike.length ? [{ kind: 'sub' as const, key: 'alike', label: `Same kind: ${category}`, color: instrumentCategories.color(category), title: 'Instruments of the same category as this one.', items: alike }] : []),
      ...subs, propertiesEntry(onProperties),
      ...(effect ? [] : [{ key: 'new', label: 'New instrument', title: 'Empties this track’s rack, to build an instrument in. The clips and the mix stay.', onSelect: onNew }]),
      ...(onReload ? [{ key: 'reload', label: 'Reload instrument', title: RELOAD_TIP, onSelect: onReload }] : []),
    ],
    search: all.search(),
  };
}

/** The dropdown. alone: only its arrow, for a track that goes by its instrument's name, which stands before it. */
export function InstrumentPick({ track: t, name, tip, alone, actions }: { track: Track; name: string; tip: TipSource; alone: boolean; actions(): PickActions }) {
  const played = instrumentName(t.instrument);
  return (<>
    {!alone && <span className="trk-spare" />}
    <div className={alone ? 'trk-inst alone' : 'trk-inst'}>
      <DropMenu overPage label={`Instruments for ${name}`} buttonLabel={`Instrument of ${name}: ${played}`}
        buttonTip={alone ? { tipTitle: 'Change the instrument', title: 'Gives this track another instrument. Its clips and its mix stay.' } : tip}
        button={alone ? null : <><i className="pm-bar" style={{ background: instrumentColor(t.instrument) }} /><span>{played}</span></>} entries={() => listsFor(t, actions())} />
    </div>
  </>);
}
