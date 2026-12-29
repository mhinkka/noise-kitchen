# Plan: takes for clips of notes

Phases 1 to 4 are built (decision 225); phase 5 is open, only if wanted. This plan gives clips of notes, in the piano roll and the drum view, the takes that recordings have (decisions 104, 223 and 224 of [decisions.md](decisions.md)). It amends decision 104, which says that notes have no takes.

## The trouble

- **Playing a part again mixes it with the old one.** Notes recorded over a clip go into it. That is right for building a beat, hi-hats over a kick, but not for trying a melody once more: the first try can only be brought back with Undo.
- **Every round of a loop adds up** in the same way, so one cannot play eight rounds and keep the best.
- **Clips of notes that overlap all play.** The dialog can merge them, but not keep one under the other.
- **There is no way to try a variation** of a written part without copying the clip somewhere else.

## What the user sees

The same things as with recordings, by the same names:

| | Recordings today | Clips of notes |
|---|---|---|
| *Take 2/3 ▾* on the clip, and its menu with ✓, bins and *Delete the other takes* | Yes | The same, and also in the toolbar of the piano roll and the drum view |
| Rows under the track, to pick parts of each take | Waves | Notes, drawn as in the clip |
| *Play one … at a time* in the dialog of clips that overlap | Yes | The same, first in the list. *Merge* and *Leave them overlapping* stay, as notes may sound together |
| Combining: a part of one take is deleted, copied, cut and pasted in its row, and the other takes stay | Yes | The same |
| The rows also in the editor | Under the waves | Under the notes, in the piano roll and the drum view |
| Del takes away what plays, and the one under it comes back | Yes | The same |
| Recording over it | Always a new take | As chosen: see below |
| Making a take by hand | No | *New take*, a copy of the one that plays or an empty one |

### Recording notes: add, or a new take

A choice in the menu beside Record, *Playing over notes*:

- **Adds to them** (the default): as today. Nothing that is there goes away, and beats are built this way.
- **Makes a new take:** what was there falls silent on that track while recording, and lies under the new take afterwards. Over a loop each round is a take of its own. Rounds without notes make none. The last whole round with notes plays; one broken off is kept, but does not play first.

*Capture what I played* and punch-in go by the same choice. Punch-in replaces the notes of the stretch today; with a new take they are kept under it.

### Trying variations in the editor

*Take 2/3 ▾* in the toolbar of the editor opens the same menu, with *New take from this one* and *New empty take* besides. In a clip without takes the button says *Takes ▾*. Editing changes only the take that plays. The song can play on while takes are switched, to compare them.

### Combining takes

The rows are the same in the timeline, the recording editor, the piano roll and the drum view (`takeRows.tsx`, `useTakePart.tsx`):

- **A drag along a take** has it play there and selects that part; with Shift it only selects.
- **Delete** takes the part out of that take only. It stays on both sides, and in between there are the other takes.
- **Copy, cut and paste** work inside one take or from one to another. What is pasted takes the place of the notes that take had there, and nothing moves.
- **A note is in the part where it starts.** One that starts before it and sounds into it ends there, as at any cut. In the drum view a hit is in the part or not.
- **Notes selected in the editor** are copied, pasted and deleted as today, in the take that plays. The rows are for stretches of time, the notes for single notes.
- **Notes go into takes of notes, recordings into takes of recordings.** Pasting the other kind says so.

## How it works

### Where takes are kept

```ts
interface Clip { …; notes: Note[]; lanes?: Lanes; follow?: Follow; takes?: NoteTakes }
interface NoteTakes { id: string; now: number; others: readonly NoteTake[] }   // id: of the take that plays
type NoteTake = Pick<Clip, 'notes' | 'lanes' | 'follow'> & { id: string }
```

- **What plays stays in `clip.notes`**, as a recording that plays stays in `clip.audio`. So the player, the exports, the effects and the visualizers need no change.
- **Lanes and the chords followed go with a take**, as a bend belongs to the notes it was played with. The place, the length, the repeat and the link belong to the clip.
- **A take has an id**, which a recording's does not need, as its sample tells it. The id says that two pieces are of one take, also once their notes were edited.

### The rules, shared with recordings

`takeChoices.ts` and `takePicking.ts` take an `AudioTake` or test `isAudioClip` in many places. They become rules of clips: `choiceCount(clip)`, `choiceNow(clip)`, `withChoice`, `withoutChoice`, `withoutOthers`. What differs is given by a small interface (Strategy) with one version for recordings and one for notes: which choices there are, how to choose one, how to lay one under another, and whether two pieces go on into each other. The badge, the menu, the rows, the dialog, Del and `droppingTakes` then work for both without a second copy.

### Cutting, and putting pieces together again

Picking a part cuts the clip, as with recordings. This works for notes because `resizeClip` keeps the notes out of sight, so that each piece holds the whole take.

- **A function `everyTake(clip, fn)`** makes a change of place or length in all takes of a clip: splitting, trimming, rearranging bars.
- **A long note over a cut** starts again after it where a beat or more is left (`heldOver`), but not on drums. When the pieces become one again, the notes before the cut come from the first piece and those after it from the second, and a note that was only started again becomes one note.
- **Repeating clips** are written out round by round where they are laid over each other, up to 64 rounds. A take made by hand needs no cutting and keeps the repeat.

### What else has to know

| Part | What it needs |
|---|---|
| `sanitizeSong` | Keeps takes that make sense, with the same limit of 100 for a clip |
| Linked clips (`SHARED` in `clipLinks.ts`) | Takes are part of what they share, so choosing one changes all of them |
| Change of key (`songKey.ts`) | Moves the notes of every take, or an old take would come back in the old key |
| Frozen tracks (`playedClip` in `freeze.ts`) | Leaves the other takes out, so that only a change of what plays makes the track anew |
| Share links (`songShare.ts`) | Carry only what plays, to stay short; files and backups carry all |
| Merging, humanizing, writing out, copying notes, MIDI export | Only what plays. A merged clip has no takes |
| Clips to launch | Keep their takes when moved between the timeline and the grid. Recording into the grid still adds |

## Phases

1. **The rules.** The shared interface, takes of notes, cutting and joining, and all of the table above. Recordings must behave exactly as before, which the tests of today check. Nothing to see yet.
2. **Choosing and overlapping.** The number and its menu on clips of notes and in the editors, *New take*, the dialog, and Del. From here on takes are useful for writing.
3. **Recording.** The choice in the Record menu, rounds of a loop, Capture and punch-in.
4. **Picking and combining parts.** The rows with notes, under the track, in the piano roll and in the drum view, with everything that recordings have there.
5. **Only if wanted:** other takes shown faintly behind the notes in the editor; takes for clips recorded in the grid; and the assistant's `pickTake`, `stackTakes` and `keepTake` for notes. The last changes the descriptions of its tools, so [ai-eval.md](ai-eval.md) has to be run by hand.

Each phase leaves the app whole, and can be tried by itself. Phase 1 is the riskiest, as it touches the rules of recordings.

## Tests

- The tests of `takePicking` for recordings run unchanged but for the names of functions.
- What is heard at each beat after laying over, choosing, picking a part, deleting and undoing, for plain, repeating, linked and chord-following clips.
- The tests of `takeParts` for recordings, the same for notes: deleting between two sides, pasting in the same take and in another, and each take keeping its row.
- Cutting a take in pieces and choosing it everywhere again gives the clip as it was, with long notes over the cuts.
- A song with takes comes back the same from storage, and one read by an older version still plays what played.
- Eight rounds of a loop make eight takes, fewer where some are empty, in one undo step.

## Decided unless you say otherwise

- **Adding stays the default** for recording, as building a beat depends on it and nothing is lost by it.
- **One choice for all tracks**, not one for drums and one for the rest: what Record does should not depend on the instrument.
- **Songs that have overlapping clips of notes sound as they did.** *Play only this one where they overlap* in the menu of the clip changes that.
