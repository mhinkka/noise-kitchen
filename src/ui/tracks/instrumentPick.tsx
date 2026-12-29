// The dropdown in a track's head, and in its strip of the mixer, that gives the track another instrument, in place, so that sounds can be compared while the song plays.
import { useMemo } from 'react';
import { instrumentCategories } from '../../core/categories';
import { instrumentColor, instrumentName } from '../../core/instrumentInfo';
import type { RackTemplate } from '../../core/rackTemplates';
import { isEffectTrack } from '../../core/sends';
import { trackName, type Track } from '../../core/song';
import { noteRoute } from '../../core/songPlayback';
import { instrumentEntries } from '../copyEntries';
import { DropMenu } from '../dropMenu';
import type { MenuContent, TipSource } from '../menuLists';
import { instrumentTip, instrumentLists, instrumentsToChoose, matchEntry, propertiesEntry, RELOAD_TIP, type LoadInstrument } from '../presetMenu';
import { newEntries } from '../templates/templateMenu';
import { InstrumentArrows } from './instrumentArrows';
import { alikeEntries, choicesFor } from './instrumentsAlike';

/** What the dropdown can do with a track. */
export interface InstrumentActions {
  /** Another instrument was chosen for a track, or a new one that begins with a template, whose rack is then shown. */
  onLoad(t: Track, ...given: Parameters<LoadInstrument>): void;
  onNew(t: Track, from: RackTemplate): void;
  /** Opens the dialog of rack templates. */
  onTemplates(): void;
  /** Gives a track the previous (−1) or the next instrument of the same kind. */
  onStep(id: string, by: 1 | -1): void;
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

/** What it lists: those of the same category first. */
function listsFor(t: Track, actions: InstrumentActions): MenuContent {
  const { category } = t.instrument, effect = isEffectTrack(t), onReload = actions.reloading(t.id);
  const list = choicesFor(t, (...given) => actions.onLoad(t, ...given)), alike = alikeEntries(t, list);
  const all = instrumentsToChoose(list), { saved, byCategory, byGm } = instrumentLists(list, effect ? [] : undefined);
  // A line stands under an entry with `sep`
  const subs = [saved, { ...byCategory, sep: !byGm.items.length }, ...(byGm.items.length ? [{ ...byGm, sep: true }] : [])];
  return {
    entries: [
      ...instrumentEntries(() => actions.onCopyInstrument(t), (...given) => actions.onLoad(t, ...given)),
      ...(effect ? [] : newEntries('Empties this track’s rack, to build an instrument in. The clips and the mix stay.', from => actions.onNew(t, from), actions.onTemplates)),
      ...(alike.length ? [{ kind: 'sub' as const, key: 'alike', label: `Same kind: ${category}`, color: instrumentCategories.color(category), title: 'Instruments of the same category as this one.', items: alike }] : []),
      ...subs, propertiesEntry(() => actions.onProperties(t.id)),
      ...(effect ? [] : [matchEntry(() => actions.onMatch(t.id))]),
      ...(onReload ? [{ key: 'reload', label: 'Reload instrument', title: RELOAD_TIP, onSelect: onReload }] : []),
    ],
    search: all.search(),
  };
}

/** The dropdown, in the head of a track and in its strip of the mixer. In the head, a track that goes by its instrument's name has only the arrow, as the name is there already; wide: it is always named; arrows: whether it has those to the instruments beside it. */
export function InstrumentPick({ track: t, wide = false, arrows = false, actions }: { track: Track; wide?: boolean; arrows?: boolean; actions: InstrumentActions }) {
  const name = trackName(t), played = instrumentName(t.instrument), alone = !wide && name === played, tip = useMemo(() => playedTip(t), [t]);
  return (
    <div className={'trk-inst' + (alone ? ' alone' : '') + (arrows ? ' with-arrows' : '')}>
      {arrows && <InstrumentArrows name={name} category={t.instrument.category} onStep={by => actions.onStep(t.id, by)} />}
      <DropMenu overPage label={`Instruments for ${name}`} buttonLabel={`Instrument of ${name}: ${played}`}
        buttonTip={alone ? { tipTitle: 'Change the instrument', title: 'Gives this track another instrument. Its clips and its mix stay.' } : tip}
        button={alone ? null : <><i className="pm-bar" style={{ background: instrumentColor(t.instrument) }} /><span>{played}</span></>} entries={() => listsFor(t, actions)} />
    </div>
  );
}
