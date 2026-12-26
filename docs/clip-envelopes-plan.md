# Plan: painting the volume and pitch of recordings

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 26, 76, 126, 128, 135 and 136.
Status: **both phases are built**: the volume (decision 138), and the pitch (decision 139), after the user had listened to a trial (`tools/bendTrial/`) and found it good enough. The user asked for it: volume and pitch inside a piece, adjusted as the levels are in the piano roll.

## What it should do

- A strip under the pieces in the recording editor shows the **volume** or the **pitch** along the song, as the strip under the piano roll shows pitch bend or volume. Drag to paint, or click for one step of the grid.
- The volume can dip, swell or be silent anywhere within a piece. The pitch can slide, wobble or be put right for a single note, and the piece lasts as long as before.
- What is painted belongs to the sound: it goes along when a piece is moved, split, trimmed, stretched or turned round.
- *Volume* and *Transpose* of a piece stay as they are, and what is painted is added to them.
- The stored sample never changes, Undo covers all of it, and songs made before sound as they do now.

## What is there now

| There is | Where | What it means for this |
|---|---|---|
| One volume for a piece, with fades | `AudioTake.gain`, `fadeIn`, `fadeOut` | They stay |
| How loud a piece is at each moment, as points joined by straight lines | `gainPoints` in `core/clipFades.ts`, played by `audio/clipPlayer.ts` | The painted volume becomes more points there. Nothing has to be made ahead |
| One transposition for a piece, made ahead in a worker | `core/madeTake.ts`: stretched, then read faster or slower | The pitch is made in the same place, read at a speed that changes along the way |
| A strip for painting, with its frame | `ui/roll/laneStrip.tsx`, `laneFrame.tsx` | The frame and the gestures are shared, not copied |
| Lanes of a clip: bend, modulation, volume and pan | `core/lanes.ts`, `Clip.lanes` | Not used for this, see decision 1 |

## Decisions

### 1. It is kept with the recording, in seconds of the recording

`AudioTake` gets two optional fields, `levels` and `bends`: points of `[seconds, value]` joined by straight lines, where two points at one moment make a jump. The seconds are those of the sample as it was recorded.

A dip painted on a breath then stays on the breath. Moving, splitting, trimming, stretching, a new tempo and playing backwards need not change the points at all, and a trimmed edge pulled out again has what was painted there. Each take of a clip has its own.

**Instead of:** the lanes that clips have. They are in beats from the start of the clip, so each of those edits would have to move them, and they would slip off the sound when the tempo changes. The volume lane also turns down the whole track, so two pieces that fade into each other could not differ.

### 2. Painting is as in the piano roll, over all pieces

- A choice beside the grid setting, *Volume*, *Pitch* or *Off*, is kept as a setting (`recLane`) and listed in *Settings → Toolbars*.
- A drag paints from place to place, and a click sets one step of the grid. Near the resting value the line is pulled to it. *Clear* clears the selected pieces.
- A stroke goes on from one piece into the next, and changes nothing where there is no recording. Where two overlap, it paints the selected one, or else the later one.
- It paints in steps of 1/16 beat, and finer when zoomed in far, so that a single click or breath can be taken out.
- What was painted is thinned to the points that matter, so that songs and links stay small.

### 3. Volume is in dB, from silence to +12 dB

0 dB is the line in the middle part of the strip: what the piece plays without it. The scale is that of the volume line across a piece (`lineOfGain`). The two are added, and kept to the loudest a clip plays now.

The wave is drawn as loud as it is heard, in the editor and on the timeline, as it is with the volume of a piece. A jump takes 4 ms, as cuts do, so that it does not click.

### 4. Pitch is in semitones, up to 12 up or down

The strip reaches ±2 at first, with the button of the piano roll for ±12, and whole semitones are easy to hit. It is added to *Transpose*.

(Measured in the trial: a minute in stereo takes about a second to make, and voice and bass come within a tenth of a semitone of the same bars played with pitch bend.) The sound is stretched along a map that bends with the pitch, and then read at that changing speed, so its length and its hits stay where they are. While it is made the piece says *Working…*, as when transposing. Painting shows the line at once, and the sound follows when the stroke ends.

### 5. What it leaves alone

- **Joining:** pieces that were only split, and hold the same painting, become whole again without a new sample. Others are rendered, with what was painted in them.
- **Clips of the grid** have the strip too, as they have one piece.
- **Repeating clips** play the same painting in every round.
- **Lines of the track** (*Automate* on its volume) work on top of all this, as now.

## Using it

| To | With a mouse and keys | By touch |
|---|---|---|
| Show it | The choice in the bar over the pieces | The same, perhaps under ⋯ |
| Paint | Drag along the strip | The same |
| Set one step | Click; the grid is that of *Snap* | Tap |
| Go back | *Clear*, or *Volume → Clear the painted volume* and *Pitch → Clear the painted pitch* in the menu of a piece | Hold a piece, the same entries |

## The code

- `core/takeLines.ts` (new): the points, reading them back, the value at a moment, painting a stroke, thinning, and going from the beats of a clip to seconds of its recording and back (by `firstSound` and `paceOf`, with `back`).
- `core/clipFades.ts`: `gainPoints` takes the volume along. `goesOn` in `core/audioClips.ts` still joins split pieces without an edge.
- `core/madeTake.ts` and `core/audioTime.ts`: `Fitted` and its key get the bends, and `readFaster` a speed that changes. `partFor` makes only the part that is needed, as for transposing.
- `core/takeChoices.ts` (`soundOf`, `withTakes`), `takePicking.ts` (`sameTake`), `joinClips.ts`, `sampleParts.ts` (a part of a sample begins later, so its points move): each names the fields of a take one by one, and would lose these.
- `ui/roll/laneStrip.tsx`: the painting and drawing go to a part that both strips use. `ui/recording/pieceStrip.tsx` (new) is the strip for all pieces.
- `ui/recording/pieceWaves.tsx` and `ui/tracks/clipWave.tsx`: the wave as loud as it is heard.

`sanitizeTake` checks the fields, and files, links and Undo then carry them. Versions before this drop them and play the recording without.

## The assistant

Each phase adds an operation, told of in the tool's description, and a case in [ai-eval.md](ai-eval.md): `setClipVolumeLine` and `setClipPitchLine`, with points in beats of the song. `songReader.ts` tells what is painted. It cannot hear, so `analyze_sound` tells it where a note is off.

## Phases

Each can be used by itself, and ends with tests, the README, a record in decisions.md, the check in Firefox and both builds.

1. **Volume.** The points, the strip, painting, playing, the wave, the menu, the assistant.
2. **Pitch.** First a trial to listen to, as for stretching (`tools/stretchTrial/`): a slide, a vibrato and one note put right, on a voice, a bass and a chord. Then the rest.

## Risks

| Risk | What to do |
|---|---|
| Many points are heavy to schedule, above all in Firefox | Thin them, limit them, and measure with a take of 30 minutes painted all along |
| Fast slides sound rough | The trial in phase 2 comes first. If needed, smooth the line a little, or offer fewer semitones |
| Each stroke of pitch makes the sound anew | Wait a moment after the last stroke, as for the tempo, and measure how long a take of a minute needs |
| The strip takes height on a small screen | *Off* is the choice at first, and the strip is as high as in the piano roll |
| Code that lists the fields of a take forgets the new ones | A test puts a painted clip through every edit, a file and a link |

## Left out

- **Points to drag**, as knobs that follow a line have them. Painting is what was asked for; the points kept would allow it later.
- **Pan, filters and correcting pitch by itself.** Pan within a piece could be a third choice of the strip. The app finds the pitch of a melody already (`core/analysis/melody.ts`), so pulling a voice to the key could be built on phase 2: it was, see decision 140.
