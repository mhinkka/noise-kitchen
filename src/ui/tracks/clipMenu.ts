// The entries of a clip's menu, in groups of what belongs together with a line between them: how loud it is, what of it plays and when,
// cutting and looping at its place, and its sample. Copying and removing come first, as in every menu (../menuOrder.ts). trackList.tsx shows them and carries them out.
import { GAIN_STEP_DB, MAX_CLIP_GAIN, type AudioTake } from '../../core/audioClips';
import { semisText } from '../../core/audioTurn';
import type { ClipLook } from '../../core/clipLook';
import { choiceCount, choiceNow } from '../../core/takeChoices';
import type { MenuChild, ModMenuItem } from '../moduleMenu';

/** What the menu needs to know of the clips it is for. */
export interface ClipMenuFacts {
  /** Where the menu is, if not on the timeline: in the recording editor, or there for a clip of the grid to launch, which holds one clip in a place. */
  where?: 'editor' | 'slot';
  /** The recording of the clip pressed; undefined for notes. */
  take?: AudioTake;
  /** Whether the clips selected repeat, whether some overlap so that they can crossfade, and whether some lie over others that can become takes with them. */
  repeats: boolean; crossfades: boolean; stacks: boolean;
  /** Whether several recordings of a track are selected, which can become one. */
  joins: boolean;
  /** Whether there are gaps between the clips selected, which can be closed. */
  gaps: boolean;
  /** Where the clip would be split, as bar and beat; undefined where it cannot be. */
  splitAt?: string;
  /** The ways of following the chords, for notes (followMenu.ts). */
  follow: ModMenuItem[];
  /** Whether the clips have notes to humanize. */
  notes: boolean;
  /** How the clips of notes look, if they can look both ways. */
  look?: ClipLook;
  /** The menu of scenes to put copies of the clips into, in the grid of clips to launch. */
  grid(linked: boolean): MenuChild;
  /** Whether some are linked to other clips. */
  linked: boolean;
}

/** What linking means, for the entries that do it. */
export const LINKED_TIP = 'Linked clips stay the same: change the notes of one, and the others change too. Each has its own place and length.';

/** What turns clips of notes into recordings of themselves. */
export const BOUNCE_ITEM: ModMenuItem = { act: 'bounce', label: 'Turn into a recording', tip: 'The sound of the notes takes their place, so that you can split, fade and stretch it. Other programs call this bouncing.' };

/** What switches how clips of notes look, for those that can look both ways. */
export const lookItems = (look?: ClipLook): ModMenuItem[] => (!look ? [] : [look === 'waves'
  ? { act: 'asnotes', label: 'Show as notes', tip: 'Shows which keys are played and when, in place of the waves of their samples.' }
  : { act: 'aswaves', label: 'Show as waves', tip: 'Shows the waves of the samples that MULTI plays for the notes. It sounds the same.' }]);

/** Whether an entry is one of these, and which look it asks for. */
export const lookOfAct = (act: string): ClipLook | undefined => (act === 'aswaves' ? 'waves' : act === 'asnotes' ? 'notes' : undefined);
/** What switching the look is called in the undo history. */
export const lookLabel = (look: ClipLook, n: number) => `Showed ${n === 1 ? 'a clip' : `${n} clips`} as ${look}`;

/** How transposing sounds, for wherever it is offered. */
export const SEMIS_TIP = 'A few semitones sound best: further, voices seem smaller or larger.';

/** What changes the pitch and the way of a recording, on the timeline, in the editor and in the grid. */
export const turnItems = (take: AudioTake, disabled = false): ModMenuItem[] => [
  { act: 'semis', label: take.semis ? `Transposed by ${semisText(take.semis)}: change…` : 'Transpose…', disabled, tip: `Plays it higher or lower, as long as before. ${SEMIS_TIP}` },
  { act: 'back', label: take.back ? 'Play forwards again' : 'Play backwards', disabled },
];

/** Entries in groups as one list, with a line above each group but the first. Empty groups are left out. */
export const inGroups = (groups: readonly (readonly ModMenuItem[])[]): ModMenuItem[] =>
  groups.filter(g => g.length).flatMap((g, i) => g.map((it, k) => ({ ...it, sep: i > 0 && k === 0 })));

/** The entries for a clip of notes or a recording. */
export function clipItems({ where, take, repeats, crossfades, stacks, joins, gaps, splitAt, follow, notes, linked, grid, look }: ClipMenuFacts): ModMenuItem[] {
  const own = take ? [
    where ? [] : [{ act: 'edit', label: 'Edit the recording', keys: 'Double-click', tip: 'Shows it large, to split it, move and trim the pieces, and set their fades, volume, pitch and tempo.' }],
    [
      { act: 'louder', label: `Louder (+${GAIN_STEP_DB} dB)`, disabled: (take.gain ?? 1) >= MAX_CLIP_GAIN },
      { act: 'quieter', label: `Quieter (−${GAIN_STEP_DB} dB)` },
      { act: 'level', label: 'Set the volume…' },
      ...(crossfades ? [{ act: 'crossfade', label: 'Crossfade where it overlaps' }] : []),
      ...(take.fadeIn || take.fadeOut ? [{ act: 'nofades', label: 'Remove the fades' }] : []),
    ],
    [
      { act: 'fit', label: take.bpm ? 'Fitted to the tempo: change…' : 'Fit to the song’s tempo…' },
      ...turnItems(take),
      { act: 'repeat', label: repeats ? 'Play the recording only once' : 'Repeat the recording when made longer' },
      ...(choiceCount(take) > 1 ? [{ act: 'round', label: `Choose the take… (${choiceNow(take) + 1} of ${choiceCount(take)})` }] : []),
      ...(stacks ? [{ act: 'stack', label: 'Stack as takes, to pick the best parts' }] : []),
      ...(take.spares ? [{ act: 'onetake', label: 'Forget the other takes', tip: 'The clip keeps only the recording that plays. The others stay in the samples window.' }] : []),
      { act: 'whole', label: `Show the whole ${take.rounds ? 'round' : 'recording'}` },
    ],
  ] : [
    [
      { act: 'edit', label: 'Edit the notes', keys: 'Double-click' },
      { act: 'repeat', label: repeats ? 'Play the notes only once' : 'Repeat the notes when made longer' },
      { act: 'humanize', label: 'Humanize the notes…', disabled: !notes, tip: 'Varies when and how hard the notes are played a little, so that they sound less mechanical.' },
      BOUNCE_ITEM,
      ...lookItems(look),
    ],
    follow,
  ];
  return inGroups([
    ...own,
    where === 'slot' ? [] : [
      { act: 'split', label: splitAt ? `Split at ${splitAt}` : 'Split here', disabled: !splitAt },
      ...(gaps ? [{ act: 'gaps', label: 'Close the gaps between them', tip: 'Moves the later clips left, so that no gaps are left between the selected ones. The first stays where it is, and clips between them move along.' }] : []),
      ...(joins ? [{ act: 'join', label: 'Join into one recording', tip: 'Pieces that were only split become whole again. Others are played, with their gaps, fades and volume, into a new sample.' }] : []),
      { act: 'loop', label: 'Loop the song here' },
    ],
    take ? [{ act: 'melody', label: 'Make notes from its melody' },
      ...(where === 'slot' ? [] : [{ act: 'slice', label: 'Slice to keys, on a new track', tip: 'Puts each piece on a key of its own, with notes that play them where they were: a single recording is cut at its hits, several selected ones stay as they are cut. Each piece is kept as a sample.' }]),
      { act: 'sampleinfo', label: 'Sample properties…' }, { act: 'analyse', label: 'Analyse the recording…' }, { act: 'save', label: 'Save the recording as a file…' }] : [],
    where === 'slot' ? [] : [
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C' },
      { act: 'cut', label: 'Cut', keys: 'Ctrl+X' },
      { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D' },
      ...(take ? [] : [{ act: 'duplinked', label: 'Duplicate linked', keys: 'Ctrl+Shift+D', tip: LINKED_TIP }]),
    ],
    where === 'slot' ? [] : [
      { act: 'grid', label: 'Put into the grid, to launch', child: grid(false) },
      ...(take ? [] : [{ act: 'gridlinked', label: 'Put into the grid, linked', tip: LINKED_TIP, child: grid(true) }]),
    ],
    linked ? [{ act: 'selectlinked', label: 'Select all linked to it' }, { act: 'unlink', label: 'Unlink', tip: 'From now on it changes by itself. Its notes stay as they are.' }] : [],
    [{ act: 'remove', label: 'Remove', keys: 'Del' }],
  ]);
}
