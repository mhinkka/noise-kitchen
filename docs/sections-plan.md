# Plan: the sections of a song

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 14, 15, 31, 34, 36, 42, 51, 58 and 59.
Status: **all its phases are built** (decisions 63 to 65 and 67); the assistant's eval was not run (see phase 4). The user has agreed to all five decisions below.

## What it should do

- The song has named parts, such as *Verse* and *Chorus*, in a row over the tracks.
- Moving, copying or deleting a part does it to everything in it at once: the clips of all tracks, the chords, the tempo changes and the lines of the knobs. What
  comes after moves along, so there is never a hole or an overlap to clean up.
- Bars can be put in or taken out anywhere, for all tracks together.
- Songs without sections look and sound exactly as today.

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| Logic Pro | [Arrangement markers](https://support.apple.com/guide/logicpro/edit-arrangement-markers-lgcpf7c0a3d7/10.7/mac): moving or copying one takes along all that is in it, automation too, and pushes the rest aside | This is the model (decision 1) |
| Fender Studio Pro | [Arranger Track](https://fenderstudiopromanual.fender.com/en/Content/Arranging_Topics/ArrangerTrack.htm): the same, with a key held to move only the section and not what is in it. Its *Scratch Pad* holds ideas beside the song | The same model. A scratch pad is left for later |
| Cubase | [Arranger track](https://www.musicradar.com/how-to/how-cubases-arranger-track-can-help-you-to-build-songs): sections are strung together into a play order, while the timeline stays as it is | Not this (decision 1) |

These rows come from search results; the pages themselves were not read in full. By their titles, two threads in the Cakewalk forum are about
[automation left behind](https://discuss.cakewalk.com/topic/58071-moving-an-arranger-section-doesnt-move-envelopes) and
[unexpected copies](https://discuss.cakewalk.com/topic/83701-copying-arranger-sections-is-yielding-unexpected-results), so test lines and cuts hardest.

## Decisions

### 1. The timeline is the song: rearranging changes it

Moving a section moves its clips. There is no separate play order. What the user sees from left to right is what plays, and the playhead, exporting, MIDI files,
recording and the loop need no change.

**The price:** a chorus that comes three times is three copies. Changing one does not change the others. Linked copies can come later (see *Later*).

### 2. Sections lie end to end from the start of the song

A section is a name and a length. Each starts where the one before it ends, so they cannot overlap or leave holes, and changing the order of the song is changing the order of
the list. What comes after the last one has no section, and stays last.

**The price:** a song's start cannot be left unnamed while a later part has a name. The app gives it one, *Intro*, which can be changed.

### 3. A clip across the edge of a section is cut there, only if it must be

Clips are cut where two stretches meet that did not meet before, and nowhere else. Swapping two sections cuts at their edges; the rest of the song keeps its clips whole. Nothing is asked.

- A note that sounds across a cut stops there. In the part after it, it starts again if at least one beat of it is left, but not on tracks that play drums. A held pad then goes on in a copied chorus.
- A repeating clip stays a repeating clip, and its rounds go on where they were. If a note sounds across a cut within a round, the rest of that round becomes a clip of its own.
- Pieces are not joined again when a section is moved back. Undo does that.

### 4. The edges of sections are on bar lines

Dragging and naming go by whole bars, also when Snap is off. Rearranging in parts of a bar would shift the beat, the swing and the sequencers of everything after it.

### 5. Colours come from the name

*Verse 1* and *Verse 2* get one colour, and *Chorus* another. There is nothing to choose, and the shape of the song shows at a glance.

## The model

```ts
/** A named part of the song. length: in beats. Each starts where the one before it ends, the first at the start of the song. */
interface SongSection { name: string; length: number }
interface Song { ...; sections?: SongSection[] }
```

`sanitizeSong` checks names, lengths and their number (`MAX_SECTIONS`, 200). Files and links then carry them (decision 17); a link rounds the lengths, as it does chords.

### One rule does it all

Every edit is the old song cut into stretches and laid end to end again:

```ts
/** A stretch of the song, in beats, or that many empty beats. */
type Stretch = { from: number; to: number } | { empty: number };
/** The song made of stretches of itself, one after another. */
function rearranged(s: Song, stretches: readonly Stretch[]): Song
```

| Edit | Stretches, for a song of A B C |
|---|---|
| Move C before B | A, C, B |
| Copy B after itself | A, B, B, C |
| Delete B with its bars | A, C |
| Put 4 empty bars in after A | A, empty, B, C |

Stretches that already follow each other are joined first, so only the real seams are cut. There is one thing to get right and to test, not five.

What `rearranged` does with each part of the song:

| Part | How |
|---|---|
| Clips | `resizeClip` (`core/timeline.ts`) cuts both edges, which already looks after lanes, repeats, recordings and `follow`. The first piece keeps the clip's id, and the others get new ones. |
| Chords | Moved along. Each stretch starts with the chord that held there, or with *no chord*, so that clips that follow sound the same. Repeats of the chord before are dropped. |
| Tempo changes | The same: each stretch starts at the tempo it had, and `Song.bpm` is that of the first. |
| Lines of knobs, volume, pan and the master | The points move along. At a seam the line gets its value on both sides (`lineAt`), so that it jumps there and nowhere else. A line that is level across a seam gets no new points. |
| Loop | Goes along, and grows or shrinks with bars put in or taken out inside it. If what it held is torn apart, it is taken away. |
| Sections | The caller gives the new list, as only it knows what was moved. |
| Key, swing, bar length, mix, instruments | Untouched. |

**Tried before writing this:** a temporary test cut every clip of the 14 example songs at every bar line inside it, about 4800 cuts, with `resizeClip`. Not one changed which notes start, or when. Notes
that go on for a beat or more past a cut are in five of the songs (84 of the 1713 cuts in the *Allegretto*), which is why decision 3 needs its rule. Lanes, lines, tempos and recordings were not tried.

## Where it touches the code

New files:

| File | What it holds |
|---|---|
| `core/rearrange.ts` | `Stretch` and `rearranged`. Knows nothing of sections. |
| `core/sections.ts` | Where sections are; naming, splitting, joining, moving an edge; and moving, copying, removing and putting in, each of which makes the list and the stretches |
| `ui/tracks/sectionRow.tsx` | The row, its menu and the naming |

Changes:

- **Lines:** `mapPoints` (`core/automation.ts`) changes one point at a time and does not know the knob. A function that changes whole lines and gets the `ParamDef` is needed, also inside sub-patches; make `mapPoints` a use of it.
- **The ruler** (`ui/tracks/ruler.tsx`): the row is its top strip, over the loop. Edges are dragged as `RulerMarks` are. Dragging a section by its body is new, with the draft (`useDraft`) as for clips.
- **MIDI:** a section is written as a marker (`midiExport.ts`). `MidiText` already reads markers; opening a file makes sections of those on bar lines (`midiImport.ts`). `aboutMidi` then leaves them out of the description.
- **The assistant:** `read_song` lists the sections; `edit_song` gets `setSections`, `moveSection`, `copySection`, `deleteSection`, `insertBars` and `deleteBars`. Run the eval before and after.
- **Undo:** each edit is one labelled step, such as *Moved Chorus before Verse 2*.

## What the user sees

- **Sections**, a button beside *Chords*, shows the row. It shows by itself in a song that has sections.
- **An empty row** says *Click a bar to start a section there*. A click opens a box with *Intro, Verse, Pre-chorus, Chorus, Bridge, Break, Solo, Outro* and a field for another name. Names that repeat are numbered.
- **Drag a section** to move it. The section dragged has a white frame, and the tracks show the new order before the drop. Ctrl while dragging copies it.
- **Drag an edge** to make a section longer or shorter. Only the names move, not the music. The tooltip says so.
- **Right-click, or hold a finger:** *Rename*, *Play from here*, *Loop this section*, *Duplicate*, *Move earlier*, *Move later*, *Insert empty bars before…*, then *Remove the name only* and *Delete the section and its bars*.
- **Without sections**, the ruler's menu gets *Insert empty bars here…*, and *Delete the bars of the loop* when there is one.
- **Keys** on a section: Enter renames, Ctrl+D duplicates, Alt with an arrow moves it, Delete removes the name only. Deleting music by one key would surprise.

## Phases

Each ends with `npm run check`, a look in the browser on a mouse and a phone size, and the README, AGENTS.md and a decision record brought up to date.

1. **Rearranging.** *Built.* `core/rearrange.ts` with its tests, and the two entries of the ruler's menu for inserting and deleting bars. The hardest phase, and **useful by itself**.
2. **The section row.** *Built.* `core/sections.ts`, `Song.sections`, the row, names, edges, colours, playing and looping a section, and files and links.
3. **Moving and copying.** *Built.* Dragging, the rest of the menu, the keys.
4. **Around it.** *Built.* MIDI markers in and out, the assistant's operations, sections for the example songs. The parts of the songs from scores were found from their notes: where bars come again, and where
   the music gets fuller or thinner. Still to do by hand, as it needs a key or a plan: the eval ([ai-eval.md](ai-eval.md), cases 30 to 32 are new).

## Later

Linked copies of a section, a scratch pad for ideas, *Turn into a play order*, replacing one section by another, fades at a seam, and *Lines follow clips* (automation plan), which can use the same functions.

## Traps

- **The main test:** rearrange an example song, and compare what plays in every stretch (`trackNotes`, `laneEvents`, `lineAt`, `tempoAt`, `chordAt`) with the same beats of the old song. Then move back, and compare the whole. Use all example songs and made-up ones with lanes, lines and recordings.
- **Recordings** keep their own speed, and `AudioTake.at` is in beats before the clip. If the tempo before a piece differs in its new place, that is no longer the same place in the recording: work `at` out again from the seconds.
- **Notes from before a cut** are kept in a clip at negative beats, and must stay unheard. A note started again at a seam is new, and the old one stays where it was. In a repeating clip it may only be started again for the first round.
- **An upbeat** that starts just before the chorus belongs to the section before. The user sees it on the timeline, and can drag the clip. Do not guess.
- **Bars that are no whole number of beats** (7/8 is 3.5): `swung` goes by the beat's place in the song, so moving by an odd number of such bars swings other notes. Compare written places in the tests, and say it in the decision record.
- **Sequencers in racks** go by the song's beat (decision 14), and random ones such as TURING do not repeat. A moved section may have them at another step. That is not a fault of the move.
- **Sound that rings on**, such as a reverb, comes from what now plays before. Nothing to do.
- **A song too long:** nothing may pass `MAX_BEAT`, and lines and chords have limits too. Refuse the edit and say why, rather than cut the end off quietly.
- **While the song plays**, the playhead stays at its beat and other music may be under it. No note may hang: test it with a held note.
- **Open views:** the piano roll shows a clip by its id. The first piece keeps the id, but a deleted section can take the clip away; the roll must close as it does when a clip is removed.
- **Speed:** a draft makes the whole song again at each move of the pointer. Do so only when the landing place changes.
