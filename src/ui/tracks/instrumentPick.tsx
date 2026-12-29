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
import { asGroup, type MenuContent, type TipSource } from '../menuLists';
import { instrumentTip, instrumentLists, instrumentsToChoose, matchEntry, propertiesEntry, RELOAD_TIP, saveEntry, type LoadInstrument } from '../presetMenu';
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
  /** Saves a track's instrument in this browser. */
  onSave(t: Track): void;
  /** Shows a track's instrument in Instrument properties. */
  onProperties(id: string): void;
  /** Asks which sound of a recording a track's instrument is to be matched to. */
  onMatch(id: string): void;
  /** Copies a track's instrument. */
  onCopyInstrument(t: Track): void;
  /** What puts a track's instrument back to its original; undefined if it has none. */
  reloading(id: string): (() => void) | undefined;
}

/** The tooltip of a track's instrument: what it is, its category, and which of its modules play the notes of the track. */
export function playedTip(t: Track): TipSource {
  const own = instrumentTip(instrumentName(t.instrument), t.instrument, { instrument: 'track', id: t.id }), names = isEffectTrack(t) || t.isGroup ? [] : noteRoute(t.instrument).names;
  const by = names.length ? `This track’s notes are played by ${names.join(' and ')}.` : '';
  const { category } = t.instrument;
  return { ...own, category: category && !t.isGroup ? { name: category, color: instrumentCategories.color(category) } : undefined, title: [own.title, by].filter(Boolean).join('\n\n') || undefined };
}

/** What it lists: those of the same category first. */
function listsFor(t: Track, actions: InstrumentActions): MenuContent {
  const { category } = t.instrument, effect = isEffectTrack(t), onReload = actions.reloading(t.id);
  const list = choicesFor(t, (...given) => actions.onLoad(t, ...given)), alike = alikeEntries(t, list);
  const all = instrumentsToChoose(list), { saved, byCategory, byGm } = instrumentLists(list, effect ? [] : undefined);
  return {
    entries: [
      ...instrumentEntries(() => actions.onCopyInstrument(t), (...given) => actions.onLoad(t, ...given)),
      ...asGroup([
        saveEntry(() => actions.onSave(t)), propertiesEntry(() => actions.onProperties(t.id)),
        ...(onReload ? [{ key: 'reload', label: 'Reload instrument', title: RELOAD_TIP, onSelect: onReload }] : []),
        ...(effect ? [] : [matchEntry(() => actions.onMatch(t.id))]),
      ]),
      ...(effect ? [] : newEntries('Empties this track’s rack, to build an instrument in. The clips and the mix stay.', from => actions.onNew(t, from), actions.onTemplates)),
      ...(alike.length ? [{ kind: 'sub' as const, key: 'alike', label: `Same kind: ${category}`, color: instrumentCategories.color(category), title: 'Instruments of the same category as this one.', items: alike }] : []),
      saved, byCategory, ...(byGm.items.length ? [byGm] : []),
    ],
    search: all.search(),
  };
}

/**
 * The dropdown, in the head of a track and in its strip of the mixer. asName: it stands for the name of the track too, which goes by its instrument's,
 * so that a press on it chooses the track as well; shown: whether that is the one on show; arrows: whether it has those to the instruments beside it.
 */
export function InstrumentPick({ track: t, asName, arrows = false, actions }: { track: Track; asName?: { shown: boolean; onShow(): void }; arrows?: boolean; actions: InstrumentActions }) {
  const name = trackName(t), played = instrumentName(t.instrument), tip = useMemo(() => playedTip(t), [t]);
  return (
    // The menu is drawn over the page, but its clicks reach this too
    <div className={'trk-inst' + (asName ? ' as-name' : '')} onClick={e => { if (asName && !asName.shown && e.currentTarget.contains(e.target as Node)) asName.onShow(); }}>
      <DropMenu overPage label={`Instruments for ${name}`} buttonLabel={`Instrument of ${name}: ${played}`} buttonClass={asName && 'trk-name'} current={asName?.shown} buttonTip={tip}
        button={<><i className="pm-bar" style={{ background: instrumentColor(t.instrument) }} /><span>{played}</span></>} entries={() => listsFor(t, actions)} />
      {arrows && <InstrumentArrows name={name} category={t.instrument.category} onStep={by => actions.onStep(t.id, by)} />}
    </div>
  );
}
