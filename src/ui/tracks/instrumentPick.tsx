// The dropdown in a track's head, and in its strip of the mixer, that gives the track another instrument, in place, so that sounds can be compared while the song plays.
import { useMemo } from 'react';
import { instrumentCategories, sameCategory } from '../../core/categories';
import { instrumentColor, instrumentName } from '../../core/instrumentInfo';
import { isEffectTrack, takesSends } from '../../core/sends';
import { trackName, type Track } from '../../core/song';
import { noteRoute } from '../../core/songPlayback';
import { instrumentEntries } from '../copyEntries';
import { DropMenu } from '../dropMenu';
import type { MenuContent, MenuEntry, TipSource } from '../menuLists';
import { instrumentChoices, instrumentTip, instrumentLists, instrumentsToChoose, matchEntry, propertiesEntry, RELOAD_TIP, type LoadInstrument } from '../presetMenu';

/** What the dropdown can do with a track. */
export interface InstrumentActions {
  /** Another instrument was chosen for a track, or a new and empty one, whose rack is then shown. */
  onLoad(t: Track, ...given: Parameters<LoadInstrument>): void;
  onNew(t: Track): void;
  /** Shows a track's instrument in Instrument properties. */
  onProperties(id: string): void;
  /** Asks which sound of a recording a track's instrument is to be matched to. */
  onMatch(id: string): void;
  /** Copies a track's instrument. */
  onCopyInstrument(t: Track): void;
  /** What puts a track's instrument back to its original; undefined if it has none. */
  reloading(id: string): (() => void) | undefined;
}

/** The tooltip of a track's instrument: what it is, and which of its modules play the notes of the track. */
export function playedTip(t: Track): TipSource {
  const own = instrumentTip(instrumentName(t.instrument), t.instrument, { instrument: 'track', id: t.id }), names = isEffectTrack(t) || t.isGroup ? [] : noteRoute(t.instrument).names;
  const by = names.length ? `This track’s notes are played by ${names.join(' and ')}.` : '';
  return { ...own, title: [own.title, by].filter(Boolean).join('\n\n') || undefined };
}

/** What it lists: those of the same category first. An effect track is offered only instruments that take what others send to it. */
function listsFor(t: Track, actions: InstrumentActions): MenuContent {
  const { category } = t.instrument, effect = isEffectTrack(t), onReload = actions.reloading(t.id);
  const list = instrumentChoices((...given) => actions.onLoad(t, ...given), instrumentName(t.instrument)).filter(c => !effect || takesSends(c.value));
  const all = instrumentsToChoose(list), { saved, byCategory, byGm } = instrumentLists(list, effect ? [] : undefined);
  const alike: MenuEntry[] = category ? all.where(c => !!c.category && sameCategory(c.category, category)).entries('alike') : [];
  // A line stands under an entry with `sep`
  const subs = [saved, { ...byCategory, sep: !byGm.items.length }, ...(byGm.items.length ? [{ ...byGm, sep: true }] : [])];
  return {
    entries: [
      ...instrumentEntries(() => actions.onCopyInstrument(t), (...given) => actions.onLoad(t, ...given)),
      ...(alike.length ? [{ kind: 'sub' as const, key: 'alike', label: `Same kind: ${category}`, color: instrumentCategories.color(category), title: 'Instruments of the same category as this one.', items: alike }] : []),
      ...subs, propertiesEntry(() => actions.onProperties(t.id)),
      ...(effect ? [] : [matchEntry(() => actions.onMatch(t.id)), { key: 'new', label: 'New instrument', title: 'Empties this track’s rack, to build an instrument in. The clips and the mix stay.', onSelect: () => actions.onNew(t) }]),
      ...(onReload ? [{ key: 'reload', label: 'Reload instrument', title: RELOAD_TIP, onSelect: onReload }] : []),
    ],
    search: all.search(),
  };
}

/** The dropdown, in the head of a track and in its strip of the mixer. In the head, a track that goes by its instrument's name has only the arrow, as the name is there already; wide: it is always named. */
export function InstrumentPick({ track: t, wide = false, actions }: { track: Track; wide?: boolean; actions: InstrumentActions }) {
  const name = trackName(t), played = instrumentName(t.instrument), alone = !wide && name === played, tip = useMemo(() => playedTip(t), [t]);
  return (
    <div className={alone ? 'trk-inst alone' : 'trk-inst'}>
      <DropMenu overPage label={`Instruments for ${name}`} buttonLabel={`Instrument of ${name}: ${played}`}
        buttonTip={alone ? { tipTitle: 'Change the instrument', title: 'Gives this track another instrument. Its clips and its mix stay.' } : tip}
        button={alone ? null : <><i className="pm-bar" style={{ background: instrumentColor(t.instrument) }} /><span>{played}</span></>} entries={() => listsFor(t, actions)} />
    </div>
  );
}
