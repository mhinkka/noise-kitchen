// The entries of a clip's menu, in groups of what belongs together with a line between them: how loud it is, what of it plays and when,
// cutting and looping at its place, and its sample. Copying and removing come first, as in every menu (../menuOrder.ts). trackList.tsx shows them and carries them out.
import { GAIN_STEP_DB, type AudioTake } from '../../core/audioClips';
import { MAX_CLIP_GAIN } from '../../core/levels';
import { semisText } from '../../core/audioTurn';
import { LINES, type LineKind } from '../../core/takeLines';
import type { ChangedKnob } from '../../core/clipLines';
import { knobKey, type KnobPlace } from '../../core/trackLines';
import type { ClipLook } from '../../core/clipLook';
import { choiceCount, choiceNow } from '../../core/takeChoices';
import { PASTE_INTO, pasteItems } from '../copyEntries';
import { subMenu, type GroupedItem, type MenuChild, type ModMenuItem } from '../moduleMenu';

/** The entry that leaves only the take that plays, here and in the menu of the number on the clip. */
export const otherTakes = (audio: boolean): GroupedItem => ({ act: 'onetake', label: 'Delete the other takes', tip: `The clip keeps only the take that plays.${audio ? ' The recordings stay in the samples window.' : ''}` });
/** The entries that add a take to a clip of notes. */
export const NEW_TAKES: readonly GroupedItem[] = [
  { act: 'newtake', label: 'New take from this one', tip: 'A copy of the notes that play becomes another take, to try a variation. Those there are now are kept under it.' },
  { act: 'emptytake', label: 'New empty take', tip: 'Another take without notes, to write or record something else. The notes there are now are kept under it.' },
];

/** What notes can be made from. */
export type NotesOf = 'melody' | 'drums' | 'bass';
/** The entries of a recording's menu for it. */
export const NOTES_ITEMS: readonly { act: NotesOf; label: string; tip: string }[] = [
  { act: 'melody', label: 'Make notes from its melody', tip: 'Writes what one voice or instrument sings or plays, on a new track. For a recording of one voice at a time.' },
  { act: 'drums', label: 'Make notes from its drums', tip: 'Writes the kick, snare and hi-hat of a piece of music on a new track with a drum kit. A drum that it is not sure of is left out, and it says so.' },
  { act: 'bass', label: 'Make notes from its bass', tip: 'Writes the bass line of a piece of music on a new track, in sixteenths. A draft: listen to it with the recording.' },
];
export const isNotesOf = (act: string): act is NotesOf => NOTES_ITEMS.some(i => i.act === act);

/** What the menu needs to know of the clips it is for. */
export interface ClipMenuFacts {
  /** Where the menu is, if not on the timeline: in the recording editor, or there for a clip of the grid to launch, which holds one clip in a place. */
  where?: 'editor' | 'slot';
  /** The recording of the clip pressed; undefined for notes. */
  take?: AudioTake;
  /** For a clip of notes, where takes can be made of it: how many it has, and which plays. */
  takes?: { now: number; count: number };
  /** Whether the clips selected repeat, whether some overlap so that they can crossfade, and whether some lie over others that can become takes with them. */
  repeats: boolean; crossfades: boolean; stacks: boolean;
  /** Whether several clips of a track are selected of the kind pressed, recordings or notes, which can become one. */
  joins: boolean;
  /** Why they cannot become one, if they cannot. */
  unjoined?: string | null;
  /** Whether there are gaps between the clips selected, which can be closed. */
  gaps: boolean;
  /** Where the clip would be split, as bar and beat; undefined where it cannot be. */
  splitAt?: string;
  /** The ways of following the chords, for notes (followMenu.ts). */
  follow: ModMenuItem[];
  /** In the recording editor, for what is done with the hits of recordings: how many are marked in the selected pieces, if they show, whether there is a grid to put them on, and which of the entries would change nothing. */
  hits?: { marked?: number; grid: boolean; done: readonly string[] };
  /** Why the song cannot be made to fit the recording, if it cannot. */
  unheard?: string;
  /** Whether every clip there is is selected. */
  allSelected: boolean;
  /** Whether the clips have notes to humanize. */
  notes: boolean;
  /** How the clips of notes look, if they can look both ways. */
  look?: ClipLook;
  /** The menu of scenes to put copies of the clips into, in the grid of clips to launch. */
  grid(linked: boolean): MenuChild;
  /** The knobs that change under the clips, by their lines. */
  knobs?: readonly ChangedKnob[];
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

/** What puts a recording in tune. */
export const TUNE_ITEM: GroupedItem = { act: 'tune', label: 'Put in tune…', tip: 'Bends each note to the nearest of the song’s key or chords. For one voice or instrument at a time: singing, humming, a single line. It is painted under Lane → Pitch, where you can change it.' };

/** What changes the pitch of a recording and which way it plays, on the timeline, in the editor and in the grid. */
export const semisItem = (take: AudioTake, disabled = false): GroupedItem => ({ act: 'semis', label: take.semis ? `Transposed by ${semisText(take.semis)}: change…` : 'Transpose…', disabled, tip: `Plays it higher or lower, as long as before. ${SEMIS_TIP}` });
export const backItem = (take: AudioTake, disabled = false): GroupedItem => ({ act: 'back', label: take.back ? 'Play forwards again' : 'Play backwards', disabled });
/** What fits a recording to the tempo of the song. */
export const fitItem = (take: AudioTake, disabled = false): GroupedItem => ({ act: 'fit', label: take.bpm ? 'Fitted to the tempo: change…' : 'Fit to the song’s tempo…', disabled });
/** What makes the song fit a recording. */
const heardItem = (why?: string): GroupedItem => ({ act: 'heard', label: 'Find tempo and chords…', disabled: !!why, tip: `${why ? `${why} ` : ''}Listens to the music in the recording, and gives the song its tempo, bars, key and chords. For a whole song, or a part of one that has a beat.` });
/** What makes tracks of a recording. */
const rebuildItem = (why?: string): GroupedItem => ({ act: 'rebuild', label: 'Rebuild as tracks…', disabled: !!why, tip: `${why ? `${why} ` : ''}Listens to a recording of music, and makes a draft of it with the tempo, chords, drums and bass on tracks of their own, in a group under it.` });
/** What makes a recording louder or quieter by a step. */
export const gainItems = (take: AudioTake): GroupedItem[] => [
  { act: 'louder', label: `Louder (+${GAIN_STEP_DB} dB)`, disabled: (take.gain ?? 1) >= MAX_CLIP_GAIN },
  { act: 'quieter', label: `Quieter (−${GAIN_STEP_DB} dB)` },
];

/** Takes away the volume or pitch painted in the recording editor, where there is some: the entry is named after the field, as `nolevels`. */
export const clearItems = (take: AudioTake, kind: LineKind): GroupedItem[] => (take[kind]
  ? [{ act: `no${kind}`, label: `Clear the painted ${LINES[kind].name}`, tip: `What was painted along it in its editor, under Lane. ${kind === 'levels' ? 'Its volume as a whole' : 'How far it is transposed'} stays.` }] : []);
/** What such an entry clears, if it is one. */
export const lineOfAct = (act: string): LineKind | undefined => (act === 'nolevels' ? 'levels' : act === 'nobends' ? 'bends' : undefined);

/** What such an entry begins with, and what parts the track from the knob in it, which are in neither. */
const UNKNOB = 'unknob', PART = '\n';
/** Takes away what knobs do under clips, one by one or all. */
const knobItems = (knobs: readonly ChangedKnob[]): GroupedItem[] => {
  const tip = 'The knob stays there as it was just before the clip. The rest of its line stays. To change the line instead, open the clip and choose the knob in Lane.';
  return [
    ...knobs.map(k => ({ act: [UNKNOB, k.trackId, knobKey(k.line)].join(PART), label: `Remove changes of ${k.line.name}`, tip })),
    ...(knobs.length > 1 ? [{ act: UNKNOB, label: 'Remove them all', sep: true, tip: 'The knobs stay there as they were just before the clip. The rest of their lines stays.' }] : []),
  ];
};
/** The knob whose changes such an entry takes away, or 'all'; undefined for another entry. */
export function knobOfAct(act: string): { trackId: string; place: KnobPlace } | 'all' | undefined {
  const [what, trackId, knob] = act.split(PART), colon = knob?.lastIndexOf(':') ?? -1;
  return what !== UNKNOB ? undefined : !knob ? 'all' : { trackId, place: { module: knob.slice(0, colon), param: knob.slice(colon + 1) } };
}

/** Entries in groups as one list, with a line above each group but the first. Empty groups are left out. */
export const inGroups = (groups: readonly (readonly ModMenuItem[])[]): ModMenuItem[] =>
  groups.filter(g => g.length).flatMap((g, i) => g.map((it, k) => ({ ...it, sep: i > 0 && k === 0 })));

/** What is done with the hits of recordings, in their editor. A clip of the grid to launch can only be stretched, as it has its place to itself. */
const hitItems = ({ marked, grid, done }: NonNullable<ClipMenuFacts['hits']>, alone: boolean): GroupedItem[] => {
  const off = grid ? '' : 'Choose a grid in Snap first. ';
  return [
    ...(alone ? [] : [
      { act: 'cuthits', label: !marked ? 'Split at hits' : `Split at ${marked === 1 ? 'the hit' : `the ${marked} hits`} marked`, disabled: done.includes('cuthits'), tip: 'Splits where drums, notes or words are struck. Switch on Hits to see where that is, and choose how many.' },
      { act: 'onbeat', label: 'Put on the beat', keys: 'Q', disabled: !grid || done.includes('onbeat'), tip: `${off}Moves the start of each selected piece to the grid chosen in Snap. Split at the hits first. Nothing is stretched, so a piece that comes later leaves a short gap: that suits drums.` },
    ]),
    { act: 'stretchbeat', label: 'Stretch to the beat', keys: 'Shift+Q', disabled: !grid || done.includes('stretchbeat'), tip: `${off}Moves the hits inside each selected piece to the grid chosen in Snap, and stretches the sound between them. Nothing is cut and no gaps come, which suits guitars, basses and voices. With Hits on, only those marked are moved. Own speed in Tempo takes it back.` },
  ];
};

/** The entries for a clip of notes or a recording. What is about the same thing is in a sub-menu, so that the menu itself stays short (decision 137). */
export function clipItems({ where, take, takes, repeats, crossfades, stacks, joins, unjoined, gaps, splitAt, hits, allSelected, follow, notes, linked, grid, look, unheard, knobs = [] }: ClipMenuFacts): ModMenuItem[] {
  const slot = where === 'slot', repeat = (what: string): GroupedItem => ({ act: 'repeat', label: repeats ? `Play the ${what} only once` : `Repeat the ${what} when made longer` });
  const loop: GroupedItem[] = slot ? [] : [{ act: 'loop', label: 'Loop the song here' }];
  const { now, count } = take ? { now: choiceNow(take), count: choiceCount(take) } : takes ?? { now: 0, count: 1 };
  const ofTakes = subMenu('takes', 'Takes', [
    ...(count > 1 ? [{ act: 'round', label: `Choose the take… (${now + 1} of ${count})` }] : []),
    ...(stacks ? [{ act: 'stack', label: 'Play only this one where they overlap', tip: 'The others are kept under it as takes: the number on the clip switches between them, and you can pick the best parts of each.' }] : []),
    ...(takes && !take ? NEW_TAKES : []),
    ...(count > 1 ? [otherTakes(!!take)] : []),
  ]);
  const ofKnobs = subMenu('knobs', 'Knob changes', knobItems(knobs));
  const own = take ? [
    where ? [] : [{ act: 'edit', label: 'Edit the recording', keys: 'Double-click', tip: 'Shows it large, to split it, move and trim the pieces, and set their fades, volume, pitch and tempo.' }],
    [
      ...subMenu('beat', 'Beat', [...(hits ? hitItems(hits, slot) : []), fitItem(take), ...(slot ? [] : [heardItem(unheard)])]),
      ...subMenu('volume', 'Volume', [
        ...gainItems(take),
        { act: 'level', label: 'Set the volume…' },
        ...clearItems(take, 'levels'),
        ...(crossfades ? [{ act: 'crossfade', label: 'Crossfade where it overlaps' }] : []),
        ...(take.fadeIn || take.fadeOut ? [{ act: 'nofades', label: 'Remove the fades' }] : []),
      ]),
      ...subMenu('pitch', 'Pitch', [semisItem(take), TUNE_ITEM, ...clearItems(take, 'bends')]),
      // They go on a track of their own, over the recording on the timeline, which a place in the grid has none of
      ...(slot ? [] : subMenu('notes', 'Notes', [...NOTES_ITEMS, rebuildItem(unheard)])),
      ...subMenu('chords', 'Chords', follow),
      ...subMenu('playback', 'Playback', [backItem(take), repeat('recording'), ...loop]),
      ...ofTakes,
      ...ofKnobs,
      ...subMenu('sample', 'Sample', [
        ...(slot ? [] : [{ act: 'slice', label: 'Slice to keys, on a new track', tip: 'Puts each piece on a key of its own, with notes that play them where they were: a single recording is cut at its hits, several selected ones stay as they are cut. Each piece is kept as a sample.' }]),
        { act: 'sampleinfo', label: 'Sample properties…' }, { act: 'analyse', label: 'Analyse the recording…' }, { act: 'save', label: 'Save the recording as a file…' },
      ]),
    ],
  ] : [
    [
      { act: 'edit', label: 'Edit the notes', keys: 'Double-click' },
      { act: 'humanize', label: 'Humanize the notes…', disabled: !notes, tip: 'Varies when and how hard the notes are played a little, so that they sound less mechanical.' },
      BOUNCE_ITEM,
      ...lookItems(look),
    ],
    [...subMenu('chords', 'Chords', follow), ...subMenu('playback', 'Playback', [repeat('notes'), ...loop]), ...ofTakes, ...ofKnobs],
  ];
  return inGroups([
    ...own,
    [
      ...(slot ? [] : [{ act: 'split', label: splitAt ? `Split at ${splitAt}` : 'Split here', disabled: !splitAt }]),
      ...(take && !slot ? [{ act: 'silence', label: 'Remove silence…', tip: 'Takes out the quiet stretches and leaves the parts that sound as pieces, each where it was. The recording stays whole behind them, so you can pull an edge out again.' }] : []),
      ...(gaps && !slot ? [{ act: 'gaps', label: 'Close the gaps between them', tip: 'Moves the later clips left, so that no gaps are left between the selected ones. The first stays where it is, and clips between them move along.' }] : []),
      ...(joins && !slot ? [take
        ? { act: 'join', label: 'Join into one recording', disabled: !!unjoined, tip: unjoined ?? 'Pieces that were only split become whole again. Others are played, with their gaps, fades and volume, into a new sample.' }
        : { act: 'join', label: 'Join into one clip', disabled: !!unjoined, tip: unjoined ?? 'Makes one clip of notes of those selected. Every note stays where it is, repeats are written out, and a gap becomes a rest.' }] : []),
      ...(take ? [{ act: 'whole', label: `Show the whole ${take.rounds ? 'round' : 'recording'}` }] : []),
    ],
    slot ? [] : [
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C' },
      { act: 'cut', label: 'Cut', keys: 'Ctrl+X' },
      ...(where === 'editor' ? pasteItems('Paste here', PASTE_INTO) : []),
      { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D' },
      ...(take ? [] : [{ act: 'duplinked', label: 'Duplicate linked', keys: 'Ctrl+Shift+D', tip: LINKED_TIP }]),
    ],
    slot ? [] : [
      { act: 'grid', label: 'Put into the grid, to launch', child: grid(false) },
      ...(take ? [] : [{ act: 'gridlinked', label: 'Put into the grid, linked', tip: LINKED_TIP, child: grid(true) }]),
    ],
    linked ? subMenu('links', 'Linked clips', [{ act: 'selectlinked', label: 'Select all linked to it' }, { act: 'unlink', label: 'Unlink', tip: 'From now on it changes by itself. Its notes stay as they are.' }]) : [],
    [
      ...(take?.spares || (!take && count > 1) ? [
        { act: 'remove', label: 'Remove', keys: 'Del', tip: 'Removes the take that plays. The one under it comes back in its place.' },
        { act: 'removeall', label: 'Remove with all its takes' },
      ] : [{ act: 'remove', label: 'Remove', keys: 'Del' }]),
      ...(slot ? [] : [{ act: 'all', label: 'Select all', keys: 'Ctrl+A', disabled: allSelected, tip: where ? 'Selects all recordings of this track.' : 'Selects all clips of the song.' }])],
  ]);
}
