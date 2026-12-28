# Tempo, bars, keys, chords and sections

What is about a place in the song rather than a track. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Tempo

- A song's tempo is a map (`Song.bpm` and `Song.tempos`).
- Never multiply beats by `bpm`: ask `core/songTime.ts` (`secondsBetween`, `beatsIn`, `beatsBack`, `tempoAt`), or use the time and speed of the `Span` at hand.
- `core/tempo.ts` holds the edits, `ui/tracks/tempoMarks.tsx` the marks.

## Bars

- A song's bars can change their length along the way (`Song.beatsPerBar` at the start, then `Song.meters`).
- Never count bars by `beatsPerBar`: ask `core/bars.ts` (`barAt`, `barOf`, `beatOfBar`, `nearestBar`, `barsBetween`), which takes the song itself.
- `core/meterEdits.ts` holds the edits, `ui/tracks/meterMarks.tsx` the marks, `ui/tracks/barLines.ts` draws the lines.
- A grid to snap to is a `Grid` (`gridOf` in `core/timeline.ts`), a number only where the bars never change: use `snapTo`, `snapDown`, `stepEnd` and `stepAt`, and no arithmetic with it. See decision 107.

## Swing

A song's `swing` (`core/swing.ts`) changes only when things play: `playTimeOf` for notes and lanes, `timeOf` for the playhead and for counting. See decision 34.

## Key

- A song's `key` (`core/scales.ts`, `core/songKey.ts`) is the one it starts in, and `Song.keys` change it along the way: never read `song.key` for what counts somewhere, ask `keyAt(song, beat)` (or `keysWithin`).
- It marks notes in the piano roll and changes nothing that plays, except in clips that follow the chords.
- Name a pitch with `pitchName(pitch, key)` where the key is at hand, and ask `playsDrums` before treating notes as pitches.
- The marks are `ui/tracks/keyMarks.tsx`, the menu `keyMenu.tsx`. See decisions 57 and 110.

## Chords

A song's `chords` (`core/chords.ts` what they are, `core/chordTrack.ts` where they are) show in `ui/tracks/chordRow.tsx`, a strip of the ruler; they are heard only when written as notes, or through clips that follow them. Marks on the ruler that can be dragged are `RulerMarks` (`ui/tracks/rulerMarks.tsx`). See decision 58.

## Sections and moving bars

- A song's `sections` (`core/sections.ts`) lie end to end from its first beat, each a name, a length and perhaps a `color` (else `colorOfName` picks one from the palette in Settings), and show in `ui/tracks/sectionRow.tsx`.
- Naming them and moving their edges changes no music; `moveSection`, `copySection` and `deleteSection` take along what is in them, on all tracks.
- In the UI, whatever moves bars goes through `rearrangeSong` (`ui/tracks/barEdits.tsx`), which refuses a song too long to keep.
- To put bars in or take them out use `insertTime` and `deleteTime` there, not those of `core/rearrange.ts`, which leave the sections as they are.
- A strip of the ruler that can be pressed anywhere is a `Strip` (`ui/tracks/rulerMarks.tsx`), and the button that shows a row a `RowToggle`. See decisions 64, 65 and 68.

## Clips that follow the chords

- A clip with `follow` (`core/chordFollow.ts`) is *heard* moved to the chords there now, while its `notes` stay as written.
- Never read `clip.notes` to play, show, export or edit: ask `trackNotes` or `notesStarting` with `harmonyOf` for what plays, and `heardClip` (`core/songPlayback.ts`) for the clip to show or edit, which settles it.
- What moves notes in time within a clip moves `follow.over` too (`shiftFollow`).
- `core/followClips.ts` switches it on and off. See decision 59.
- A recording follows with `AudioTake.follow` (`core/takeFollow.ts`): its notes and the chords they were sung over.
- Never read `take.bends` for how it sounds at a place: ask `heardTake`; and ask `followWay` whether a clip of either kind follows. See decision 141.

## Modules that make their own notes

A module that makes its own notes asks `SongNotes` (`audio/songNotes.ts`, rules in `core/songNotes.ts`) for the notes of the song's chord or key now and the next change with its exact time, as QUANT does. See decision 61. A built-in instrument whose QUANT makes up its notes has `song: 1`, and an example song has its `key`, and its `chords` where they are plain (decision 62).

## Lanes

A clip's `lanes` (`core/lanes.ts`) hold pitch bend, modulation, volume and pan as steps. The transport sends the first two to the modules that play the notes (`NoteReceiver.control`, `audio/expression.ts`), the others to the track's strip (`TrackBus.move`), and `ui/roll/laneStrip.tsx` paints them.

## The plan for keys and chords

The plan for a song key and a chord track that clips can follow is in [docs/harmony-plan.md](../harmony-plan.md): all its phases are built: the key, the chord row, clips that follow, the assistant's operations for them, and QUANT, which follows the song too (decisions 57 to 61).

## The plan for sections

The plan for the sections of a song (verse, chorus), moved and copied with all that is in them, is in [docs/sections-plan.md](../sections-plan.md): all its phases are built: `rearranged` in `core/rearrange.ts`, which makes a song of stretches of itself and does whatever moves, copies, puts in or takes out bars (decision 63), and the sections with their row, from which they are moved, copied and deleted (decisions 64 and 65), and markers in MIDI files (`core/midiSections.ts`), the assistant's operations (`core/ai/sectionOps.ts`) and the example songs' own (decision 67).
