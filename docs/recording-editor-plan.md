# Plan: an editor for recordings

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 76, 77, 78, 80, 98, 104, 117 and 125.
Status: **all phases are built**: 1, the view, 2, transposing and playing backwards, 3, hits, and 4, joining and slicing to keys (decisions 126, 128, 129 and 130). The user has agreed to an editor that opens as the piano roll does, but for recordings, and to phase 1 as planned here.

## What it should do

- Double-click a recording, and it opens large under the tracks, where a clip of notes opens the piano roll. Esc or the cross closes it.
- There it can be split, and its pieces moved, trimmed, faded, removed and made louder or softer, with the eye on the waveform.
- A piece can be transposed, played backwards, and fitted to the tempo or played at half or double speed.
- The app marks the hits, so that a loop is cut at them with one click, and its pieces put on the beat.
- Pieces become one recording again, or the keys of a MULTI.
- The stored sample never changes. Every edit is in the clips, so Undo covers it, and one sample serves many clips.
- Songs made before this sound as they do now.

## What is there now

| There is | Where | What it means for this |
|---|---|---|
| Splitting, fades, gain, joints without a click, fitting to the tempo, takes | `core/clipCut.ts`, `clipFades.ts`, `audioTime.ts`, `takeChoices.ts` | The editor calls these; it has no rules of its own for them |
| The view under the tracks, its passage with play and loop, its zoom and scrolling | `ui/roll/` (`usePassage.ts`, `passageBar.tsx`, `rollRuler.tsx`), `useDraft` | Shared, not copied |
| Dragging, trimming and fading clips on the timeline | `ui/tracks/useClips.ts`, `useFades.ts` | The rules are shared. `useFades` takes a view already, so it may do as it is |
| Finding hits | `core/onsets.ts` (`findOnsets`), used by the stretcher | The marks. How sure it is of each hit is worked out inside, but not given out yet |
| Stretching ahead of playing, in a worker | `core/stretch.ts`, `audio/fittedTakes.ts` | Transposing and reversing go through the same place |
| Turning notes into recordings | `core/bounce.ts`, `audio/bouncer.ts` | Joining is the same for clips of recordings, which it refuses now |

Four things are missing:

- **The waveform is too coarse for a large view.** `takePeaks` keeps 200 bins a second, 5 ms each. That is right for a lane, but not for placing a cut at the start of a hit.
- **Nothing changes the pitch or the direction** of an audio clip.
- **A zone of MULTI plays a whole sample**, not a part of one, and there can be 16 (`MAX_ZONES`).
- **A place in the grid to launch holds one clip**, so a loop chopped into pieces does not fit there.

## Decisions

### 1. It is a view of the track's recordings, opened at one of them

The editor shows the recordings of one track along the song, with the opened one in sight and filling most of the width. A piece dragged past its neighbour, or away from it, is then still there. Clips of notes on the same track show as grey blocks, to keep the place.

**Instead of:** a view of one clip only, as the piano roll is. After the first split it would show half of what was there.

A clip of the grid is shown alone, from beat 0, through `slotSong` as the piano roll does it.

### 2. A piece is an ordinary clip

Splitting in the editor makes the same clips as splitting on the timeline. So both views always agree, and the player, exports, takes and the assistant need to know nothing new.

**The price:** a loop chopped into sixteen pieces is sixteen clips on the timeline. Joining (decision 6) makes one of them again. In the grid, splitting is switched off, and says why: chop on the timeline, join, and put the result into the grid.

**Instead of:** a list of pieces inside one clip. It would work in the grid, but every rule about recordings would need a second form.

### 3. Transposing and reversing are settings of the clip, made ahead of playing

Two new fields of `AudioTake`, both optional:

- `semis`: semitones up or down, −12 to 12, whole or in hundredths for tuning. The length stays.
- `back`: true for a recording played backwards.

`Fitted` (`core/audioTime.ts`) gets both, and its key too. `fittedTakes` then makes the sound in this order: turned round, stretched, and read faster or slower for the pitch. The player plays the result as any buffer, at no cost while playing. While it is made the piece says *Working…*.

- **To transpose by a ratio r**, the sound is stretched to r times its length by our own stretcher and then resampled back. Voices sound smaller or larger when moved far, as in simple samplers. The box says that a few semitones sound best.
- **A reversed recording is measured from its other end.** Turning a piece round changes `at`, so that the piece plays the same stretch of sound, backwards, in the same place. After that splitting, trimming and joints work by the rules they have, as long as both sides have the same `back` and `semis`.
- **Rounds:** a reversed clip keeps only the round that plays, as rounds are told by time from the front. Undo brings the others back.

### 4. Hits are marks to cut at, not cuts

A *Hits* button with a light shows thin marks at the hits found, and a slider says how many: only the strongest, or all. Clicking a mark splits there. *Split at all hits* does it for the pieces selected, or the whole recording.

*Put on the beat* then moves each piece so that it starts on the grid. Nothing is stretched. The plan was to close a gap left behind a piece by letting it play on into the sound that followed it, but that sound is the hit of the next piece, which would then be heard twice; so the gap stays (decision 129).

**Built since (decision 135):** *Stretch to the beat*, which stretches between the hits instead of moving pieces, so that sustained sounds have no seams.

### 5. The controls are in one bar over the waveform, for the pieces selected

From the left: play and loop the passage, *Others*, *Split*, *Hits*, then **Volume**, **Transpose**, *Backwards*, and **Tempo** (*Own speed*, *Follow the song*, *Half speed*, *Double speed*). It is a `Toolbar`, so it keeps to one line and moves the rest into ⋯, and it is listed in *Settings → Toolbars*. Switches have the light that others have.

- Values show for the first piece selected; changing one changes all selected, by the same amount.
- The menu of a piece is that of the clip on the timeline (`clipItems`), so that both have the same entries.
- The clip's menu on the timeline gets *Edit the recording* first, as clips of notes have *Edit the notes*, and *Transpose…* and *Play backwards* in the group of the sound.

### 6. Joining renders the pieces, and keeps a new sample

*Join into one recording* makes pieces that were only split whole again, without a new sample. Otherwise it renders the pieces selected, with their gains, fades and gaps, through `core/bounce.ts`, and puts one clip in their place. It is the only thing here that stores a sample, so it says so, and uses the window with progress and Cancel that is there.

### 7. Slices go to a MULTI as samples of their own

*Slice to keys* makes a new track below with a MULTI: each piece on a key of its own from C2 up, and a clip of notes that plays them where they were. The old track is switched off, as when a track is turned into recordings, unless it has more to play: then the pieces are taken away from it.

- Each slice is stored as a sample, as zones have no start and end. Each is rendered by itself, so that its volume, fades, pitch and tempo are in it, which takes a moment. (The plan was to cut them out of the sample, which would have lost those.)
- With more than 16 pieces it cuts only at the strongest hits, so that 16 are left, and says so. Pieces that sound the same, as the rounds of a loop, share a key.

**Instead of:** zones with a start and end. It would store nothing twice, but touches MULTI's sound, its loops, its panel and the tracker import. If 16 or the copies turn out to be a nuisance, that is the way to go on.

## Using it

| To | With a mouse and keys | By touch |
|---|---|---|
| Open it | Double-click a recording, or *Edit the recording* in its menu | Hold it, *Edit the recording* |
| Zoom and scroll | Ctrl+wheel and the wheel, or the zoom buttons | Pinch, drag the ruler |
| Split | Click where to split with *Split* on, or Ctrl+E at the playhead | The same with *Split* on |
| Select pieces | Click, Shift or Ctrl+click for more, Ctrl+A for all | Tap |
| Move and trim | Drag a piece, or its edges; Alt without the grid; arrow keys | Tap, then drag |
| Fade | Drag the round handles at the top corners, always in sight here | The same |
| Volume | Drag the line across the piece up or down, or type it in the bar | The same |
| Remove, copy, duplicate | Del, Ctrl+C, X, V and D, as on the timeline | The bar's ⋯ |

The ruler, the grid setting, the playhead and Auto-scroll work as in the piano roll.

## The code

- `core/recordingPieces.ts`: which clips the editor shows, the stretch it opens at, splitting at several places at once, putting pieces on the beat.
- `core/audioTurn.ts`: turning a take round and transposing it, with the places in it worked out anew.
- `core/onsets.ts`: gives how strong each hit is, too. The stretcher goes on using all.
- `ui/recording/`: `recordingEditor.tsx` lays it out, `usePieces.ts` holds what pressing, dragging and keys do, `pieceWave.tsx` draws, `pieceBar.tsx` is the bar.
- `ui/recording/wavePeaks.ts`: finer peaks, made from the decoded sound only for what is in sight, on a canvas. Close up it draws the wave itself. Colours come from `colors()`, and the canvas asks `useTheme`.
- What `ui/roll/` has that both need (passage, ruler, frame) moves to where both can import it.
- `App.tsx`: `openClip` opens either view, by the kind of the clip. It is kept over a reload as now.

`sanitizeTake` checks the new fields. Song files, links and Undo then carry them. Versions before this drop them and play the recording as it was.

## The assistant

Each phase tells it of what is new, in the tool's description, and gets a case in [ai-eval.md](ai-eval.md):

1. `set_ui` opens the editor for a clip, and `describeUi` says when it is open. An operation for the gain of a clip, which is missing now.
2. `transposeRecording` and `reverseRecording`.
3. `splitAtHits` and `putOnBeat`. It cannot hear, so `analyze_sound` tells it of the hits.
4. Clips of recordings in `record_sound`, to join them, and `sliceToKeys`.

## Phases

Each can be used by itself, and ends with tests, the README, a record in decisions.md, and both builds.

1. **The view** (done). Opening, the waveform at all zooms, selecting, splitting, moving, trimming, fades, volume, tempo, playing a passage, the grid's clips. Nothing new in the sound.
2. **Transpose and backwards** (done), in the editor, in the clip's menu and by the assistant. Before the rest is built on it, the user listens to a trial of transposing, as was done for stretching.
3. **Hits** (done). Marks, splitting at them, putting pieces on the beat.
4. **Join and slice** (done).

## Risks

| Risk | What to do |
|---|---|
| Transposed chords and whole mixes sound rough | The trial in phase 2 comes first. If it is not good enough, offer fewer semitones, or resampling that changes the length too |
| Long recordings make drawing slow | Peaks only for what is in sight, in steps of halved detail; measure with a take of 30 minutes |
| Memory: each transposed piece is a whole buffer | Make only the stretch of the recording that is used, for a piece much shorter than its sample |
| Moving code out of `ui/roll/` breaks the piano roll | Move first, without changing it, with its tests passing, before the editor uses it |
| Two views of the same clips behave differently | One set of rules in `core/`; a test runs the same edits through both |

## Left out

Drawing in the waveform, removing noise, and effects written into a sample: they change the sound itself, and modules do the last better. Changing the volume within a piece by a line: splitting and fades, or a line for the track's volume, do it for now; painting it, and the pitch, came later: see [clip-envelopes-plan.md](clip-envelopes-plan.md).
