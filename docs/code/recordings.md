# Recordings and recording

Audio clips, how they are edited and stretched, and recording notes and sound. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Audio clips

- A `Clip` of kind `audio` plays a recording kept as a sample (`AudioTake`, `core/audioClips.ts`); `audioStarting` says what starts in a span, the transport hands it to `ClipPlayer` (`audio/clipPlayer.ts`), which plays it into the track's strip, or through its instrument if that has INPUT patched (`core/recordingRoute.ts`, decision 197).
- `audio/takeRecorder.ts` records the microphone for a track with `mic`, and `ui/tracks/audioTakes.ts` keeps takes and dropped files; `clipWave.tsx` draws them from `takePeaks.ts`.
- Song files embed them (`songWithSamples` in `ui/fileSamples.ts`), cut to the parts that clips play if the user wants it (`core/sampleParts.ts`, decision 136), but not the built-in samples, which clips may play too. See decision 42.
- The menu of a clip is made in groups by `ui/tracks/clipMenu.ts`, with what is about the same thing in a sub-menu (`subMenu` in `ui/moduleMenu.tsx`, decision 137); `ui/samples/sampleMenu.ts` is the sub-menu of stored samples for a lane, and `ui/samples/sampleDialog.tsx` tells about one (`core/soundFile.ts` reads its file, `core/sampleUse.ts` finds its uses).

## Splitting, fades, takes and following the tempo

- The plan for editing recordings (splitting, fades, choosing rounds, loops that follow the tempo) is in [docs/audio-editing-plan.md](../audio-editing-plan.md): all its phases are built.
- Phase 1 (decision 76): splitting any clip (`splitClips` in `core/clipCut.ts`, which rearranging cuts with too), the fades of recordings and the gain of a piece while it plays (`core/clipFades.ts`), crossfades (`core/clipOverlap.ts`), their handles (`ui/tracks/clipFades.tsx`, `useFades.ts`) and the assistant's operations (`core/ai/clipOps.ts`).
- So is phase 2 (decision 77): the rounds of a take recorded over a loop (`core/takeRounds.ts`), the clips a take becomes (`core/recordedTake.ts`), and the menu that chooses a round or take (`ui/tracks/roundsMenu.tsx`).
- Never take `clip.start + audio.at` for the first sound of a recording: ask `firstSound`.
- A clip may also keep other recordings of its place (`AudioTake.spares`), and with the rounds these are its takes: ask `choicesOf`, `choiceNow` and `withChoice` (`core/takeChoices.ts`), and `clipSamples` for the samples it needs. For a clip of either kind ask `takeCount` and `takeNow`; those of notes are in [the timeline and the editors](timeline-and-editors.md).
- `core/takePicking.ts` lays recordings over each other and picks parts of them, and `ui/tracks/takeRows.tsx` shows them (decision 104).
- What the user deletes goes by `removePlaying` there, not `removeClips`: only the recording that plays goes, and the one under it comes back (decision 223).
- The rows of the takes, under a track and in the recording editor, are by `takeRowsOf` (`core/takeRows.ts`), not by the number of a take in its clip. A part of one take is picked, copied, pasted and deleted by `core/takeParts.ts` and `ui/tracks/useTakePart.tsx` (decision 224). `ui/tracks/partBorders.tsx` moves its borders, and those of *Select part*. Which part is selected (`Song.part`, `core/selectedPart.ts`) and whether the takes show (`takesShown` in `core/takeRows.ts`) are in the song, so change them through `edits` with a label, and never keep them in the view (decision 226).
- So is phase 3 (decision 78): a recording with `bpm` follows the song's tempo.
- Measure into a recording by `paceOf` (`core/audioTime.ts`), never by the song's tempo itself; `fittedAt` says how its sound is stretched, `audio/fittedTakes.ts` makes that ahead in a worker (`core/stretch.ts`, attacks found by `core/onsets.ts`), `ClipPlayer.fit` keeps what the song needs, and `ui/tracks/fitMenu.tsx` asks how many beats a loop has (`core/loopTempo.ts`).
- To hear a change of the stretcher, build `tools/stretchTrial/` into `dist/stretch-trial.html` with `npx vite build --config tools/stretchTrial/vite.config.ts`, after each build of the app.

## The recording editor

The plan for an editor of recordings, which opens as the piano roll does, is in [docs/recording-editor-plan.md](../recording-editor-plan.md): all its phases are built: the view, transposing and playing backwards, hits, and joining and slicing to keys (decisions 126, 128, 129 and 130).

## Painting volume and pitch, joining, slicing, hits and silence

- The plan for painting the volume and pitch within a recording there is in [docs/clip-envelopes-plan.md](../clip-envelopes-plan.md): all its phases are built (decisions 138 and 139): `AudioTake.levels` and `AudioTake.bends`, whose points are in seconds of the sample (`core/takeLines.ts`), painted on the timeline by `core/clipPainting.ts` in the strip `ui/recording/pieceStrip.tsx`.
- Ask `lineValue` for how loud a moment is, beside `gain`.
- What differs between the two is in `LINES` there.
- The pitch is made ahead with transposing (`core/pitchPath.ts` in `core/madeTake.ts`): so whatever asks whether a recording has `semis` must ask for `bends` too.
- To hear a change of it, `tools/bendTrial/` is built after the app into `dist/bend-trial.html` with `npx vite build --config tools/bendTrial/vite.config.ts` (it shares `tools/trialPage.ts` with the stretcher's).
- *Put in tune* paints such a line from the melody (`core/takeTuning.ts`, `ui/tracks/tuneMenu.tsx`, decision 140); other lines worked out for a recording go in with `withLineOver` (`core/clipPainting.ts`) too.
- Joining is `core/joinClips.ts`, slicing `core/slices.ts`, and both render through `core/bounce.ts`.
- Where a recording can be cut at its hits, cutting at them and putting pieces on the beat is `core/hits.ts`, with the hits and their strength from `findHits` (`core/onsets.ts`), found once per sample by `soundAnalysis.hits`; `ui/recording/useHits.ts` and `pieceHits.tsx` show them.
- Taking the silence out is `core/silence.ts` (decision 148), by the level of the sample along the way (`soundAnalysis.levels`), asked for in `ui/tracks/silenceMenu.tsx`.
- Stretching between the hits is `core/hitStretch.ts` (decision 135): it gives a recording `paces`, the tempo of each part of it, so always ask `paceOf(t, take, first)` with the beat of its first sound.
- A clip's `semis` and `back` are set by `core/audioTurn.ts`; `fittedFor` (`core/audioTime.ts`) says what sound is to be made of it, with the fitting to the tempo, and `core/madeTake.ts` makes it.
- `ui/recording/recordingEditor.tsx` shows the recordings of a track along the song in the place of the piano roll; its pieces are ordinary clips, dragged, trimmed and split by `useClips` as on the timeline, with cutting, the volume line and what a clip of the grid cannot do in `usePieces.ts`.
- A part of the recordings chosen by dragging (*Select part*, the setting `recPart`) is `ui/recording/usePart.tsx`, with cutting it out and pasting into a recording in `core/recordingPart.ts` (decision 222). What is copied is ordinary clips (`Copied`). While pieces are selected there is no part, so that a key means one of them.
- `pieceWaves.tsx` draws all waves on one canvas from `core/waveColumns.ts`, its other rules are in `core/recordingPieces.ts`.
- The line under the mouse on the timeline is `ui/tracks/timelineCursor.tsx`, an Observer store that the timeline, the piano roll and the recording editor all tell and show: a new view along the song uses `useTellCursor`, `CursorLine` and `useCursorFollowed`.
- The menu of a clip is carried out by `ui/tracks/useClipActs.tsx` for both views: a new entry goes there.

## Turning notes into recordings

- `core/bounce.ts` says what is rendered for a clip, a clip of the grid or a track, for recordings to join, or for pieces to put on keys (`bounceJobs`), cuts the sound into clips (`bounceCuts`) and puts them into the song (`withBounced`).
- `audio/bouncer.ts` does it with a `BounceWork` that renders (`renderAlone`) and keeps the samples; `ui/tracks/bounceDialog.tsx` shows it, and the assistant's tool is `record_sound` (`core/ai/bounceTool.ts`, `ai/songBouncer.ts`). See decisions 125 and 130.
- A sound that must play exactly as recorded starts on a whole frame (as in `ClipPlayer` and `MultiNote`).

## Recording

- Every module that plays notes (`NoteModule` and KIT, through `LiveNotes`) tells its host of the notes played live (`AudioHost.notePlayed`).
- `engine.recorder` (`audio/noteRecorder.ts`) turns those of the armed track into notes with their place in the song, and `ui/useRecording.ts` writes them in by the rules of `core/recording.ts`.
- To play a track's instrument from outside its modules use `TrackPlayer`, with the source `live` (recorded) or `preview` (not). See decision 16.

## Punch-in recording

- With `settings.punchIn`, only the stretch marked for the loop is recorded, on or off (`core/punch.ts`).
- With `settings.recordTakes`, notes recorded become new takes, one for each round of the loop: `NoteRounds` (`core/noteRounds.ts`) says what to write and `ui/useRecording.ts` writes it. The recorder tells the round of each note. `withoutNotes` keeps the notes there silent meanwhile. Clips of the grid still get what is played added (decision 225).
- The recorders get it as their `bounds`, and `NoteRecorder` ends by itself after it.
- `Recording.heard` is the song as it plays meanwhile, without what the track had there: give the engine that, never `song` itself. See decision 109.

## Metronome and capture

- `audio/metronome.ts` clicks with the song, and with `settings.metronomeAlways` also alone while it stands still, in bars of its own (`placeAt`).
- With `settings.recordAuto` (*Start automatically*, decision 228), `engine.played` (`audio/playedBuffer.ts`) keeps what is played live, and `core/capture.ts` says which of it is the take and writes it in; `ui/useCapture.ts` carries that out.
- With the same setting, an armed track is recorded as soon as someone begins (decision 221): `NoteRecorder.awaitNote` tells of the first note, `engine.listener` (`audio/soundListener.ts`, rules in `core/soundStart.ts`) of the first sound, and `beginBySelf` in `ui/useRecording.ts` starts it. A take goes on with what was heard (`HeardBefore`), and a song that stood still joins the metronome with `transport.playAlong`, or starts with that note on a bar line if none clicks. Never take it for granted that the metronome runs: `placeAt` is undefined without it.
- `transport.lastJump` tells that the song was moved while it played: `TakeRecorder` then goes on in another take, and notes go into another clip.
- What is being recorded is drawn by `ui/tracks/liveLane.tsx` from `liveClips.ts`, as clips that are not in the song: never look for them there.
- Whether the microphone can be used, and why not, is `micAccess` (`audio/micAccess.ts`, `useMicTrouble` in the UI), and for MIDI devices `useMidiTrouble` (`ui/midi.ts`): give a new control that needs one its reason as tooltip, and disable it. See decision 220.
- How many beats are counted in is `countIn` in `ui/useRecording.ts`, for every kind of recording. See decision 157.
