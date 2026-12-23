// The entries of a clip's menu, in groups of what belongs together with a line between them: how loud it is, what of it plays and when,
// cutting and looping at its place, its sample, copies, and removing it last. trackList.tsx shows them and carries them out.
import { GAIN_STEP_DB, MAX_CLIP_GAIN, type AudioTake } from '../../core/audioClips';
import type { ModMenuItem } from '../moduleMenu';

/** What the menu needs to know of the clips it is for. */
export interface ClipMenuFacts {
  /** The recording of the clip pressed; undefined for notes. */
  take?: AudioTake;
  /** Whether the clips selected repeat, and whether some overlap so that they can crossfade. */
  repeats: boolean; crossfades: boolean;
  /** Where the clip would be split, as bar and beat; undefined where it cannot be. */
  splitAt?: string;
  /** The ways of following the chords, for notes (followMenu.ts). */
  follow: ModMenuItem[];
  /** Whether the clips have notes to humanize. */
  notes: boolean;
}

/** Entries in groups as one list, with a line above each group but the first. Empty groups are left out. */
export const inGroups = (groups: readonly (readonly ModMenuItem[])[]): ModMenuItem[] =>
  groups.filter(g => g.length).flatMap((g, i) => g.map((it, k) => ({ ...it, sep: i > 0 && k === 0 })));

/** The entries for a clip of notes or a recording. */
export function clipItems({ take, repeats, crossfades, splitAt, follow, notes }: ClipMenuFacts): ModMenuItem[] {
  const own = take ? [
    [
      { act: 'louder', label: `Louder (+${GAIN_STEP_DB} dB)`, disabled: (take.gain ?? 1) >= MAX_CLIP_GAIN },
      { act: 'quieter', label: `Quieter (−${GAIN_STEP_DB} dB)` },
      { act: 'level', label: 'Set the volume…' },
      ...(crossfades ? [{ act: 'crossfade', label: 'Crossfade where it overlaps' }] : []),
      ...(take.fadeIn || take.fadeOut ? [{ act: 'nofades', label: 'Remove the fades' }] : []),
    ],
    [
      { act: 'fit', label: take.bpm ? 'Fitted to the tempo: change…' : 'Fit to the song’s tempo…' },
      { act: 'repeat', label: repeats ? 'Play the recording only once' : 'Repeat the recording when made longer' },
      ...(take.rounds ? [{ act: 'round', label: `Choose the round… (${take.rounds.now + 1} of ${take.rounds.count})` }] : []),
      { act: 'whole', label: `Show the whole ${take.rounds ? 'round' : 'recording'}` },
    ],
  ] : [
    [
      { act: 'edit', label: 'Edit the notes', keys: 'Double-click' },
      { act: 'repeat', label: repeats ? 'Play the notes only once' : 'Repeat the notes when made longer' },
      { act: 'humanize', label: 'Humanize the notes…', disabled: !notes, tip: 'Varies when and how hard the notes are played a little, so that they sound less mechanical.' },
    ],
    follow,
  ];
  return inGroups([
    ...own,
    [
      { act: 'split', label: splitAt ? `Split at ${splitAt}` : 'Split here', disabled: !splitAt },
      { act: 'loop', label: 'Loop the song here' },
    ],
    take ? [{ act: 'melody', label: 'Make notes from its melody' }, { act: 'sampleinfo', label: 'Sample properties…' }, { act: 'analyse', label: 'Analyse the recording…' }, { act: 'save', label: 'Save the recording as a file…' }] : [],
    [
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C' },
      { act: 'cut', label: 'Cut', keys: 'Ctrl+X' },
      { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D' },
    ],
    [{ act: 'remove', label: 'Remove', keys: 'Del' }],
  ]);
}
