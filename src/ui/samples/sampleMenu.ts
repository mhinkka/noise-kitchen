// The sub-menu of samples to put on a track: those of the song, then each category with its samples, those in none and the app's own, as Choices
// makes the lists of instruments and songs. Every sample has the colour of its category, and a tooltip with what is known of it.
import { listSamples, measureSamples, onSamplesChanged } from '../../audio/samples';
import { sampleShelves } from '../../core/categories';
import type { SampleRow } from '../../core/sampleList';
import { sampleUses, usedText } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { Choices, type Choice } from '../choices';
import type { MenuContent, TipSource } from '../menuLists';
import type { MenuChild } from '../moduleMenu';
import { knownFacts, shortLength } from './sampleFacts';

/** A text with nothing in it read as Markdown. */
const plain = (s: string) => s.replace(/[\\`*_{}[\]()#+\-.!|<>~&]/g, '\\$&');

/** A sample's tooltip: its name, its category and what is known of it without decoding it. more: rows to add. */
function sampleTip(s: SampleRow, more: [string, string][]): TipSource {
  return { tipTitle: s.name, subtitle: sampleShelves.nameOf(s), title: [...knownFacts(s.id), ...more].map(([k, v]) => `**${k}:** ${plain(v)}`).join('\n'), holdTip: true, markdown: true };
}

/** What choosing in the menu does. */
export interface SampleMenuActions { onPick(id: string): void; onFile(): void; onManage(): void }

/** The menu, read when it opens. song: the open one, whose samples come first. */
export function sampleMenu(song: Song, { onPick, onFile, onManage }: SampleMenuActions): MenuChild {
  const read = (): MenuContent => {
    const uses = (id: string) => sampleUses(song, id).map(usedText).join(', ');
    const list = listSamples().map((s): Choice<{ used: string }> => {
      const used = uses(s.id), category = sampleShelves.categoryOf(s);
      return {
        name: s.name, category, mine: !category, value: { used },
        entry: () => ({ key: s.id, label: s.name, hint: shortLength(s.secs), ...sampleTip(s, used ? [['Used in this song', used]] : []), onSelect: () => onPick(s.id) }),
      };
    });
    const all = new Choices(list, sampleShelves.rules, {
      saved: 'No category', none: '', placeholder: 'Find a sample', noMatch: 'No sample has that name.', emptyCategory: 'No sample in this category.',
    });
    const isBuiltin = (c: Choice<unknown>) => c.category === sampleShelves.builtin, own = all.where(c => !isBuiltin(c));
    const here = all.where(c => !!c.value.used).entries('here');
    return {
      entries: [
        ...(here.length ? [{ kind: 'sub' as const, key: 'here', label: 'In this song', sep: true, items: here }] : []),
        ...own.categories(), ...(own.saved().items.length ? [{ ...own.saved(), sep: false, color: sampleShelves.color({ builtin: false }) }] : []),
        ...all.where(isBuiltin).categories().map(e => ({ ...e, sep: true })),
        { key: 'file', label: 'Load a sound file…', onSelect: onFile },
        { key: 'manage', label: 'Manage samples…', onSelect: onManage },
      ],
      search: all.search(),
    };
  };
  return { read, onChange: cb => { void measureSamples(); return onSamplesChanged(cb); } };
}
