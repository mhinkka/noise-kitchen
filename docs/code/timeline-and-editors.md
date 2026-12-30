# The timeline, the piano roll and automation

What shows and edits clips, notes and lines. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## The plan behind it

The plan for the next large feature, tracks and a timeline (DAW support), is in [docs/daw-plan.md](../daw-plan.md).

## The Tracks view, copying and pasting

- The Tracks view is `ui/tracks/`: `trackList.tsx` lays it out, `useClips.ts` holds what pressing, dragging and keys do to clips, `trackSwitches.tsx` has the buttons with a light, which the head shares with the toolbar over the instrument (`ui/rackBar.tsx`), as it does the sliders of `trackMix.tsx`; `headLayout.ts` says how the heads fit beside the timeline (on a phone they are `slim`: styles hide all but one line of the same head, and `unfold` shows the whole of one over its row, without moving the lanes; see decision 217), `headPress.ts` selects a track by the background of its head, `instrumentPick.tsx` is the dropdown of instruments in a head and in the mixer (its lists are `instrumentLists` in `ui/presetMenu.tsx`, for a track that goes by its instrument's name it is the name too, `asName`, with the class `trk-name` that the keys for tracks look for; and a track gets another instrument with `swapInstrument`, which keeps a name of its own), `pressDrag.ts` follows one press, `trackRow.tsx` is a row that can float under the pointer (`useLift` in `ui/lift.ts`, shared with the modules), and the rules of places and grids are in `core/timeline.ts`.
- A drag there is a **draft** (`useDraft` in `songEdits.ts`): the view draws the changed song, and the song itself changes once, on the drop. See decision 15.
- Clips dropped on others are first asked about (`core/clipOverlap.ts`, decision 31); changing the order of clips that touch is `core/clipOrder.ts`, for the timeline, the recording editor and the assistant.
- What is copied of modules, tracks and clips is in the one `appClipboard` (`ui/appClipboard.ts`), which also puts it on the system's clipboard as text (`core/pasted.ts`; the rules of each are in `core/trackCopy.ts` and `core/clipboard.ts`).
- A view that takes Ctrl+V calls `appClipboard.ask` with what it does with a paste, returning false for what it has no place for, and holds its key with `holdKey`, never `preventDefault`, or the browser sends no paste.
- `appClipboard.takes` says where a kind goes when no view takes it.
- A song and an instrument are copied (`ui/copyThing.ts`) as exactly their files, whose text is `core/fileText.ts`.
- Name a new format `noise-kitchen-…`.
- What can go into a library file is `ui/libraryContents.tsx`; `core/scriptModules.ts` makes modules of saved SCRIPTs.
- A menu pastes with `appClipboard.fetch(only(kind, …))`, which asks the browser and may be answered late, so what it runs must read the state of then; its entries come from `ui/copyEntries.ts`, and what is taken where no view does is `ui/usePasting.ts`.
- What is pasted into the assistant's message field is attached (`copiedFile` in `ui/ai/attach.ts`, `readable` in `core/pasted.ts`).
- A change of what is copied goes into *Formats of what is copied* in the README, which the assistant reads. See decisions 154 to 156.

## Which panes show

Which panes show is `layoutOf` (`ui/splitView.tsx`), from `settings.view` and whether a clip is open: one opened while only the tracks show lies under them, and the setting stays. `CloseEditor` (`ui/passage/`) is the button that closes either editor.

## What the timeline shows, and the progress bar

- With Auto-scroll on, every view goes to the playhead whenever it moves: `useFollowPlayhead` by the rules of `PlayheadView` (decision 239). What moves the playhead calls `transport.seek`, and needs to scroll nothing itself. How long a timeline is, ask `useTimelineBeats`, which grows with the playhead.

The timeline tells which beats it shows in `timelineWindow` (`ui/tracks/timelineWindow.ts`), which the toolbar's progress bar (`ui/songPlace.tsx`) marks. A press on that bar moves the view, or the song where no timeline shows.

The status bar at the bottom of the window (`ui/statusBar.tsx`, wired in `App.tsx`) writes places and lengths as `core/songStatus.ts` says. What is selected is told to it with `useTellSelected` (`ui/tracks/selectedStretch.ts`), in beats of the song, also while it is being drawn: the clips on the tracks to `clipsSelected`, and what an editor or the rows of the takes have to `partSelected`, where what changed last counts. A clip of the grid to launch tells nothing, as it is at no place of the song.

## The piano roll

- The piano roll is `ui/roll/`, built the same way: `pianoRoll.tsx` lays it out over the rack, `useNotes.ts` holds what is done to notes, and the rules are in `core/notes.ts`.
- Notes have no ids; a note is known by being the same object.
- Its keys (`rollKeys.tsx`) are those of KEYS standing upright: both play through `usePointerKeys` (`ui/pointerKeys.ts`) and share their colours.
- They show (`pressedKeys.ts`) all notes played by hand, from `engine.held` (`audio/heldNotes.ts`), and those the song plays, from `transport.pitchesNow` (`audio/playedNotes.ts`).
- KEYS itself lights the notes it was given, by anyone (`NoteModule.pitchesNow`), and a panel that shows what each voice does reads them with `useVoices` (decision 90).
- Its rows are `RollRows` (`core/rollRows.ts`): every pitch, or in the drum editor a row for each drum; never work out a row from a pitch by hand, and ask `has` before drawing one, as a drum may be hidden: what edits "all" notes takes `useNotes().seen`, never `clip.notes`.
- Which drums have a row is `useDrumRows.ts`, and scrolling to what is played or recorded, in both views, `playedInSight.ts`.
- What the computer keys play now is told by `useKeyLabels` (`ui/computerKeys.ts`), and whether there is a keyboard to name keys of by `useKeyboardThere`; show such a key with `KeyCap` (`ui/keyCap.tsx`), as KEYS and both views of the roll do.
- Step input is `useStepInput.ts` over `core/stepInput.ts`, the velocity strip `velocityStrip.tsx` over `core/velocityLane.ts` (it and `laneStrip.tsx` share `laneFrame.tsx`), hits are in `core/drumHits.ts` and what a click writes in `core/chordStamp.ts`.
- All change the notes of the clip through `useNotes`. See decision 98.
- Its own play and record buttons (`passageBar.tsx`, `usePassage.ts` in `ui/passage/`, shared with the recording editor) run a passage of the song on the same transport: see decision 19.
- A clip of notes may have other takes (`Clip.takes`, `core/noteTakes.ts`, decision 225, [plan](../note-takes-plan.md)). What plays is in the clip's own fields, so most code need not know. What changes the place, the length or the key of a clip's notes does so for all of them, by `everyTake`, and a copy gets `freshLinks()`, which also gives its takes new ids. Parts of the same takes know each other by those ids: `runOf` (`core/takeRows.ts`).
- Joining clips of notes is `core/joinNotes.ts` (decision 227), and merging those that overlap `mergedClip` in `core/clipOverlap.ts`, which it uses. Recordings are joined by `core/joinClips.ts`.
- `resizeClip` keeps the notes a clip no longer covers, which splitting needs. Where the user moves the end, `withoutNotesPast` (`core/clipShorten.ts`, decision 190) then takes them out.
- A paste starts exactly where the line of the mouse or the playhead shows: ask `beatOfLine`, wherever the mouse is while the line shows, and `placeOfPlayhead` (`ui/tracks/timelineCursor.tsx`), and do not snap it again, or clips pasted one after another overlap. The rows of the takes do the same: in an editor whose own line does not reach over them, `TakeRows` draws it by `lineAt`.
- The beats chosen on the ruler are the song's loop, the same in all editors and on the tracks (`rangeIn` and `withRange` in `core/passage.ts`, decision 191), shown as a preview while they are dragged. To move the loop without switching it on, use `placeLoop`.
- The chosen beats have a menu for their notes (`ui/roll/useRangeMenu.tsx`). It and the keys go through `useNoteClipboard`, which copies them as a clip (`core/noteCopy.ts`, decision 189).
- Space plays the song from the playhead, but over the notes of the piano roll or drum editor from the line at the mouse (`playsFromLine` in `ui/tracks/timelineCursor.tsx`, asked by `useSpacePlays`) (`playFrom` in `usePassage.ts`). There it also takes Space from a control of the roll that was only clicked, not reached by keyboard.

## Linked clips

- Clips with the same `Clip.link` have the same contents (notes, lanes, `loop`, `follow`), each holding them itself.
- `keepLinks(before, after)` in `core/clipLinks.ts` brings the others in line after any change; `useSong`, `useDraft` and `editSong` call it, so an edit only needs to change one clip.
- Whatever moves the notes within one clip in ways the others must not follow takes its link away (`unlinked`, `changedApart`), and whatever copies clips gives them `freshLinks()`. See decision 111.

## Humanize

`core/humanize.ts` changes the notes themselves, from how they were as its menu (`ui/humanizeMenu.tsx`) opened. Repeats are written out first (`core/writtenOut.ts`), so that each differs. See decision 101.

## The plan for automation

The plan for knobs that move along the song is in [docs/automation-plan.md](../automation-plan.md): all its phases are built: lines are drawn, recorded, follow the mix and SCENES, and DELAY Time moves in slopes (decisions 36 to 40).

## Automation

- A knob can follow a line along the song (`core/automation.ts`), kept with its module in `ModuleState.auto`.
- `audio/automation.ts` moves the knobs with `AudioModule.drive`, over their own values, which stay in `params`; playing never changes the song.
- A line belongs to its song: `sanitize` drops lines unless told to keep them, and whatever takes an instrument or a module out of a song calls `withoutLines` or `moduleWithoutLines`.
- Mark a knob `noauto` if it builds the module again, or starts and stops it. See decision 36.
- The rows with lines are `ui/tracks/lineRow.tsx`. The strip with the points is `ui/tracks/lineStrip.tsx`, which the editors of notes and recordings show too, for the knob chosen in Lane (`ui/roll/knobStrip.tsx`, setting `laneKnob`). What is done to points `useLinePoints.ts` over `core/linePoints.ts`, and `core/trackLines.ts` lists the lines of a track.
- What knobs do under a clip is `core/clipLines.ts`: which change there, and taking that away. See decision 231.
- `ui/useLines.ts` joins the panels, the rows and the engine: whatever changes a knob for the user's hand must call its `turning` first, so that the knob leaves its line. See decision 37.
- Every change by the hand goes through `ui/useKnobTurns.ts`, which asks `engine.knobs` (`audio/knobRecorder.ts`) whether it is recorded; `core/recordedLine.ts` writes a movement into its line (decision 38).
- A track's volume and pan and the master volume are knobs of made-up modules (`MIX`, `MASTER` in `core/mixLines.ts`) with lines in `Track.auto` and `Song.auto`; the engine moves anything with `drive` (`Drivable`).
- SCENES lines move the knobs the scenes store (`core/sceneLines.ts`). See decision 39.
- A knob marked `timed` glides in slopes with `AudioModule.follow` (decision 40).
- The stretch of a line under a clip goes along when the clip is moved or copied: `linesCarried(before, after, brought)` (`core/lineMoves.ts`) works it out from the song before and after.
- Whatever moves or copies clips calls it, as `putThem` in `useClips.ts` and `withLinesAlong` in `core/ai/clipOps.ts` do; what copies clips gives them what they bring with `bringing`. See decision 132.
