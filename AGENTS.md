# Noise Kitchen: guide for coding agents

A modular synthesizer and music studio in the browser, in the spirit of VCV Rack: each track of a song plays modules on a rack, patched with cables.
It is a single-page app in React 18 and strict TypeScript, built with Vite into one HTML file
(`vite-plugin-singlefile`) and published on GitHub Pages. There is no server, and everything the user
keeps lives in the browser: `localStorage`, and IndexedDB for what is large (see **Where things are saved** below). The README is the user guide; this file covers how the code works.
Step-by-step instructions for common changes are in [docs/recipes.md](docs/recipes.md).
Why some things are the way they are is in [docs/decisions.md](docs/decisions.md): read the record
before "simplifying" audio restarts, gates, the Patch fields or `sanitize`.
The plan for the next large feature, tracks and a timeline (DAW support), is in
[docs/daw-plan.md](docs/daw-plan.md). The plan for knobs that move along the song is in [docs/automation-plan.md](docs/automation-plan.md):
all its phases are built: lines are drawn, recorded, follow the mix and SCENES, and DELAY Time moves in slopes (decisions 36 to 40). The plan for a Claude assistant that helps with the app and can change it, hidden unless the user gives an API key, is in [docs/ai-plan.md](docs/ai-plan.md): its phases 0 to 5 are built (the page's Content Security Policy, labelled undo steps, the key in Settings, a chat that reads the app, its control of the UI and the transport, its changes to songs and instruments, and the library with approvals, decisions 46 to 52). The app calls it the Assistant, never Claude, in what the user sees. The rules of the chat are in `core/ai/` (the UI described, the read tools, the conversation kept, its cost), the loop in `ui/ai/assistantLoop.ts` with the streamer given to it, so tests answer from a script; `ui/ai/useAssistant.ts` joins it to the app. Claude changes the UI only through `ui/ai/appControl.ts` (a Facade over App's own setters, `AppActions`), from steps that `core/ai/uiTools.ts` plans and checks first: a new view or dialog goes in both. It changes the song with `edit_song` and `edit_instrument` (`core/ai/editTools.ts`), whose operations are pure functions in `core/ai/operations.ts` (`changeNotes`, in `noteOps.ts`, changes the notes of long clips in place, decision 85; groups are in `groupOps.ts`, takes in `takeOps.ts`, and an operation counts only once the tool's description tells of it, decision 103); `ai/songEditor.ts` runs them inside one undo transaction per answer, and `ui/ai/assistantVeil.tsx` keeps the user's hand off the song meanwhile (decision 51). The `library` tool (`core/ai/libraryTools.ts`, `ai/libraryWork.ts`) saves with the undoable `Saving` deed (`core/savings.ts`). Anything that cannot be undone asks first with the `approve` the loop gives each tool (decision 52). Web search is a server tool added by `requestFor` when `aiWebSearch` is on, and `ui/ai/webSearchAccess.ts` remembers that a key's organization refused it (decision 53). The panel's suggestions are `core/ai/suggestions.ts`. Before changing the system prompt, a tool's description or the default model, run the eval in [docs/ai-eval.md](docs/ai-eval.md) by hand, before and after. The models to choose from come from the account (`modelFrom` in `core/ai/models.ts`); what a request may hold goes by `ClaudeModel.can`, never by a model's id, and a new model's price is added to `PRICES` there (decision 174). The key is held only in memory by `ui/ai/aiKey.ts`: never write it anywhere, and show nothing of the assistant, nor call the API, unless `aiKey.on`. Where the app runs as an artifact on claude.ai it may instead ask on the user's own Claude plan, through the runtime's `sample` (decision 55): `ui/ai/claudePlan.ts` is the only file that reads `window.claude`, `ui/ai/planAsker.ts` is that way of asking (an `Asker`, as the loop's own asking with the key is), its rules are `core/ai/planRules.ts`, and `ui/ai/assistantAccess.ts` says which way is used: a key given wins. The assistant shows while either is there (`useAssistantWay`). Its place is `ui/ai/assistantDock.tsx`, at the right edge: the panel, or the strip it folds into (`ui/foldStrip.tsx`, shared with the palettes). Nothing of it may show in the main view before it is enabled. Only `ui/ai/claudeClient.ts` imports the SDK. The plan for a song key and a chord track that clips can follow is in [docs/harmony-plan.md](docs/harmony-plan.md): all its phases are built: the key, the chord row, clips that follow, the assistant's operations for them, and QUANT, which follows the song too (decisions 57 to 61). The plan for the sections of a song (verse, chorus), moved and copied with all that is in them, is in [docs/sections-plan.md](docs/sections-plan.md): all its phases are built: `rearranged` in `core/rearrange.ts`, which makes a song of stretches of itself and does whatever moves, copies, puts in or takes out bars (decision 63), and the sections with their row, from which they are moved, copied and deleted (decisions 64 and 65), and markers in MIDI files (`core/midiSections.ts`), the assistant's operations (`core/ai/sectionOps.ts`) and the example songs' own (decision 67). The plan for having the assistant improve a MIDI file as it is opened is in [docs/midi-improve-plan.md](docs/midi-improve-plan.md): all its phases are built, with all three levels of change: the box in the MIDI dialog (`ui/midiImport/improveChoice.tsx`), the passes (`core/ai/improve.ts`, `core/ai/songDigest.ts`), run by `ui/ai/improver.ts` as one errand of the loop (`AssistantLoop.run`), under the rule of what must stay (`core/ai/keepRule.ts`), which every edit goes through while `SongEditor` has one (decision 69). The Song menu's *Modify with the assistant…* (`ui/ai/modifyDialog.tsx`) runs the same passes on the song at hand (`ImprovedFile` `song`, decision 150): `keepRule` must notice whatever a clip or track newly holds. The operation `setLine` (`core/ai/lineOps.ts`) draws the lines that knobs follow, for the last pass and in the panel alike, and `knobsToMove` (`core/ai/songDigest.ts`) lists for that pass the knobs worth moving (decision 70). `measure_song` (`core/ai/measureTool.ts`, run by `ai/songMeasurer.ts`, loudness in `core/loudness.ts`) renders a few bars and tells levels and load (decision 71), in as few audio contexts as it can: never render once for each track (decision 187). A tool that takes long must watch the `signal` the loop gives it. The plan for next steps, folded work, attachments and guidance in the assistant's panel is in [docs/assistant-view-plan.md](docs/assistant-view-plan.md): all its phases are built: the work folded under a line (`core/ai/workGroups.ts`, `ui/ai/workGroup.tsx`) and the next steps an answer ends with (`core/ai/nextSteps.ts`, decision 72). What a setting tells Claude goes into the app's state (`describeUi`), never the system prompt, which must stay the same through a conversation. The pieces of the panel are `conversationEntry.tsx`, `answerParts.tsx`, `suggestionButtons.tsx`, `askForm.tsx` and `waitingGuidance.tsx`. What the user sends while an answer runs waits in `GuidanceQueue` (`ui/ai/guidance.ts`), which a way of asking empties with `Turn.guidance()`; what is typed is in `ui/ai/draft.ts` (decision 73). A question already sent is changed in `ui/ai/questionEntry.tsx` and asked again by `AssistantLoop.resend`, by the rules in `core/ai/editQuestion.ts` (decision 81). Files attached are read by `ui/ai/attach.ts`, told to Claude by `core/ai/attachments.ts` and its tool `read_file`, and kept by `ui/ai/attachmentStore.ts` in IndexedDB through `audio/keptValues.ts`, as samples are (decision 74). Pictures (made smaller by `ui/ai/pictures.ts`) and PDF files stand in the messages kept by name only: `core/ai/fileBlocks.ts` puts their bytes in as a request is made, and `takesNow` (`ui/ai/assistantAccess.ts`) says which can be sent. On the plan they need `sample: {images: true}` declared by the artifact (decision 75). The plan for editing recordings (splitting, fades, choosing rounds, loops that follow the tempo) is in [docs/audio-editing-plan.md](docs/audio-editing-plan.md): all its phases are built. Phase 1 (decision 76): splitting any clip (`splitClips` in `core/clipCut.ts`, which rearranging cuts with too), the fades of recordings and the gain of a piece while it plays (`core/clipFades.ts`), crossfades (`core/clipOverlap.ts`), their handles (`ui/tracks/clipFades.tsx`, `useFades.ts`) and the assistant's operations (`core/ai/clipOps.ts`). So is phase 2 (decision 77): the rounds of a take recorded over a loop (`core/takeRounds.ts`), the clips a take becomes (`core/recordedTake.ts`), and the menu that chooses a round or take (`ui/tracks/roundsMenu.tsx`). Never take `clip.start + audio.at` for the first sound of a recording: ask `firstSound`. A clip may also keep other recordings of its place (`AudioTake.spares`), and with the rounds these are its takes: ask `choicesOf`, `choiceNow` and `withChoice` (`core/takeChoices.ts`), and `clipSamples` for the samples it needs. `core/takePicking.ts` lays recordings over each other and picks parts of them, and `ui/tracks/takeRows.tsx` shows them (decision 104). So is phase 3 (decision 78): a recording with `bpm` follows the song's tempo. Measure into a recording by `paceOf` (`core/audioTime.ts`), never by the song's tempo itself; `fittedAt` says how its sound is stretched, `audio/fittedTakes.ts` makes that ahead in a worker (`core/stretch.ts`, attacks found by `core/onsets.ts`), `ClipPlayer.fit` keeps what the song needs, and `ui/tracks/fitMenu.tsx` asks how many beats a loop has (`core/loopTempo.ts`). To hear a change of the stretcher, build `tools/stretchTrial/` into `dist/stretch-trial.html` with `npx vite build --config tools/stretchTrial/vite.config.ts`, after each build of the app. The plan for an editor of recordings, which opens as the piano roll does, is in [docs/recording-editor-plan.md](docs/recording-editor-plan.md): all its phases are built: the view, transposing and playing backwards, hits, and joining and slicing to keys (decisions 126, 128, 129 and 130). The plan for painting the volume and pitch within a recording there is in [docs/clip-envelopes-plan.md](docs/clip-envelopes-plan.md): all its phases are built (decisions 138 and 139): `AudioTake.levels` and `AudioTake.bends`, whose points are in seconds of the sample (`core/takeLines.ts`), painted on the timeline by `core/clipPainting.ts` in the strip `ui/recording/pieceStrip.tsx`. Ask `lineValue` for how loud a moment is, beside `gain`. What differs between the two is in `LINES` there. The pitch is made ahead with transposing (`core/pitchPath.ts` in `core/madeTake.ts`): so whatever asks whether a recording has `semis` must ask for `bends` too. To hear a change of it, `tools/bendTrial/` is built after the app into `dist/bend-trial.html` with `npx vite build --config tools/bendTrial/vite.config.ts` (it shares `tools/trialPage.ts` with the stretcher's). *Put in tune* paints such a line from the melody (`core/takeTuning.ts`, `ui/tracks/tuneMenu.tsx`, decision 140); other lines worked out for a recording go in with `withLineOver` (`core/clipPainting.ts`) too. Joining is `core/joinClips.ts`, slicing `core/slices.ts`, and both render through `core/bounce.ts`. Where a recording can be cut at its hits, cutting at them and putting pieces on the beat is `core/hits.ts`, with the hits and their strength from `findHits` (`core/onsets.ts`), found once per sample by `soundAnalysis.hits`; `ui/recording/useHits.ts` and `pieceHits.tsx` show them. Taking the silence out is `core/silence.ts` (decision 148), by the level of the sample along the way (`soundAnalysis.levels`), asked for in `ui/tracks/silenceMenu.tsx`. Stretching between the hits is `core/hitStretch.ts` (decision 135): it gives a recording `paces`, the tempo of each part of it, so always ask `paceOf(t, take, first)` with the beat of its first sound. A clip's `semis` and `back` are set by `core/audioTurn.ts`; `fittedFor` (`core/audioTime.ts`) says what sound is to be made of it, with the fitting to the tempo, and `core/madeTake.ts` makes it. `ui/recording/recordingEditor.tsx` shows the recordings of a track along the song in the place of the piano roll; its pieces are ordinary clips, dragged, trimmed and split by `useClips` as on the timeline, with cutting, the volume line and what a clip of the grid cannot do in `usePieces.ts`. `pieceWaves.tsx` draws all waves on one canvas from `core/waveColumns.ts`, its other rules are in `core/recordingPieces.ts`. The line under the mouse on the timeline is `ui/tracks/timelineCursor.tsx`, an Observer store that the timeline, the piano roll and the recording editor all tell and show: a new view along the song uses `useTellCursor`, `CursorLine` and `useCursorFollowed`. The menu of a clip is carried out by `ui/tracks/useClipActs.tsx` for both views: a new entry goes there. The plan for managing samples (its phase 0) and opening tracker modules (MOD, XM and S3M) is in [docs/tracker-plan.md](docs/tracker-plan.md): all its phases are built: managing samples (decision 82), MULTI, which plays an instrument of several samples (decision 83), opening MOD (decision 84), XM (decision 87) and S3M files (decision 89), and the assistant reading and modifying them (decision 88). The user has listened to such files, and they sound good. The knobs of an instrument are matched to a recorded note by trying them (its phase 5, decision 162): `matched` in `core/soundMatch.ts` over `core/knobSearch.ts`, played by `audio/soundMatcher.ts`, asked for in `ui/match/` and by the assistant's `match_sound` (`core/ai/matchTool.ts`, `ai/instrumentMatcher.ts`); its bench is `tools/matchTrial/`. *Where it stands* in that plan says what is open. The plan for seeing and measuring sound (a spectrogram, pitch, and a tool with which the assistant analyses samples) is in [docs/analysis-plan.md](docs/analysis-plan.md): its phases 1 to 5 are built; the 6th, a picture for Claude, only if needed. `core/analysis/` holds the rules (the FFT, `spectrogram`, `pitchOf`, `soundFacts`), `audio/soundAnalysis.ts` runs them in a worker, `ui/analysis/` is the Analyse window, opened with the action `analyse(subject)`, and SPECTRUM shows the same live (decisions 91 and 93). The assistant's tool is `analyze_sound` (`core/ai/analysisTool.ts`, run by `ai/soundAnalyst.ts`, decision 92), which can also play one test note on a track's instrument, or on two to compare them (decision 151); how the song plays a sample is told by `core/ai/playedAt.ts` (decision 152), and its operations on samples are in `core/ai/sampleOps.ts` (decision 94). Anything new to measure goes in `soundFacts`. The melody of a recording is found by `melodyOf` (`core/analysis/melody.ts`), put on the beats by `core/melodyBeats.ts`, and written by the menu of a recording (`ui/tracks/melodyFromTake.ts`) and by the assistant's `addMelody` (`core/ai/melodyOps.ts`, decision 99). The plan for a wavetable oscillator with an editor is in [docs/wavetable-plan.md](docs/wavetable-plan.md): all its phases are built (decisions 142 to 145). `ModuleState.wave` (`core/wavetable.ts`) says which table, `core/wavetableBands.ts` prepares it for every octave, those of the app are in `core/wavetables/`, `audio/waveDsp.ts` plays it, and `audio/tableBank.ts` sees that the voices share one copy. A table may also be drawn (`core/waveFrame.ts` a frame, `core/waveEdits.ts` what the editor does to it) or a file kept as a sample (`core/wavetableFrom.ts`, prepared by `audio/loadedTables.ts`): ask `tableNow`, or `useTable` in a view, never `preparedWave` for any table. Its panel and editor are `ui/wavetable/`. The warps are in the processor and, for the picture, in `core/waveWarp.ts`: change both. To hear a change of them, `tools/warpTrial/` is built after the app into `dist/warp-trial.html`. The keyboard drawn in KEYS and the editor is `ui/pianoKeys.tsx`, and a row of buttons for the modes of a module `ui/modeButtons.tsx`. The plan for rebuilding a recorded song as tracks (its tempo, chords, drums and bass, with our own code only: no models or new libraries) is in [docs/rebuild-plan.md](docs/rebuild-plan.md): all its phases are built: how alike two sounds are (`core/analysis/likeness.ts`, decision 158), and the tempo, bars, key and chords of a recording (`core/analysis/musicHeard.ts` over `course.ts`, `beats.ts` and `chordsHeard.ts`, kept by `soundAnalysis.musicOf`; `core/heardSong.ts` makes the song fit it, asked for in `ui/tracks/tempoDialog.tsx` and by the assistant's `useHeard`, `core/ai/heardOps.ts`; decision 159), and its drums and bass as notes (`drumsHeard.ts` finds the hits in a worker, `bassHeard.ts` the bass line in the course, `partsHeard.ts` says what of them counts; written by `notesFromTake.ts` in `ui/tracks/` with `core/heardTrack.ts`, as the melody is, and by the assistant's `addPart`; decision 160). *Rebuild as tracks…* (`ui/tracks/rebuildDialog.tsx`, sharing `heardForm.tsx` with the tempo dialog) makes a group of tracks of all that was heard by `core/rebuilt.ts`, with the rhythm of the chords (`rhythmHeard.ts`), the lead where one stands out (`leadHeard.ts`) and the sections (`formHeard.ts`), all read on the sixteenths of `beatSlots.ts`; the assistant has `rebuild` for it, and goes on with its passes for `ImprovedFile` `recording` (decision 161). Open the dialog with `onRebuild`, which App carries out. Its parts can be played by sounds cut out of the recording where they stand alone (`core/analysis/aloneHeard.ts`, loops by `steadyLoop.ts`, made into a MULTI by `core/recordedSounds.ts`, listed by `ui/tracks/recordedSounds.tsx`, decision 166); its bench is `tools/aloneTrial/`. Before and after changing how music is heard, run the bench: `npx vite build --config tools/heardTrial/vite.config.ts` after the app, then open `dist/heard-trial.html` (with `?part=1/4` and so on in four pages it takes a minute). The plan for copying songs, instruments, modules, tracks and clips as text and pasting them anywhere, also in another browser, is in [docs/universal-paste-plan.md](docs/universal-paste-plan.md): all its phases are built (decisions 154 to 156). The plan for launching clips from a grid of scenes, also by the pads of a controller, is in [docs/clip-launching-plan.md](docs/clip-launching-plan.md): all its phases are built (see **Launching clips** below). The plan for choosing which drums the drum view shows, and which pads play them, is in [docs/drum-rows-plan.md](docs/drum-rows-plan.md): all its phases are built (decisions 169 to 173): choosing the rows (`Patch.drums`, `core/drumLayout.ts`, `ui/roll/drumPicker.tsx`, decision 169), and the drums that the pads play (`core/padMap.ts`, `audio/padPlayer.ts`, `ui/roll/drumPads.tsx`, `ui/usePads.ts`, decision 170). Know a pad by its place (`MidiDevice.padPlace`), and ask `drumOfPad` what it plays, never its note. The pads of a device the app does not know can be taught (`core/midiDevices/taughtPads.ts`, `ui/padPlaces.ts`, `ui/roll/teachPads.tsx`, decision 171). The list to choose from is `ui/roll/drumChoices.tsx`, for a kit and for new ones in Settings (`ui/newKitSettings.tsx`), and changes a layout by the `ChangeLayout` given to it. A new kit starts with `settings.newDrums`: whatever adds an instrument the user chose calls `withStartLayout` or gives it to `swapInstrument`. The assistant's operation is `core/ai/drumOps.ts` (decision 173). The plan for lyrics that show while the song plays is in [docs/lyrics-plan.md](docs/lyrics-plan.md): all its phases are built: the words with their places (`Song.lyrics`, rules in `core/lyrics.ts`; `LyricLine.words` has the times of single words) and the Present view, `ui/present/presentView.tsx`, which lies over the tracks and the instrument while `settings.present` (decision 175), with the pieces for lyrics in `ui/lyrics/`. Its visualizers are classes in `ui/present/visualizers/`, listed there and in `core/visualizers.ts`, and drawn by `backdrop.tsx`, which gives them the sound (`engine.bandsNow`, `transport.notesBegun`; decision 180). What is counted down while nobody sings is `restAt`. The row over the tracks is `ui/tracks/lyricRow.tsx`, LRC files are `core/lrc.ts` and `ui/lyrics/lyricFiles.ts`, those in MIDI files `core/midiLyrics.ts`, finding lines in a recording `core/lyricFinder.ts`, and the assistant's `setLyrics` `core/ai/lyricOps.ts` (decisions 176 to 178). A song may have several lyrics, such as in two languages (`Song.lyricSets`, `core/lyricSets.ts`, decision 179): `Song.lyrics` are always the ones that show, so most code reads only those, and what keeps, moves or compares all lyrics of a song uses `otherLyrics` too. An example song's words are written with `sungLine`. Whatever changes a line's text must drop its `words`. Its lines are `lineList.tsx`, tapping is `useLyricTaps.ts`. What must bring the tracks or the rack in sight goes through `showView` or `leavePresent` (`ui/splitView.tsx`). Ask `engine.heardBeat()` for the beat heard now, and `heardTime()` for its time. The plan for a user’s song (or instrument) with the same name as an example is in [docs/same-names-plan.md](docs/same-names-plan.md): all its phases are built (decision 186, and *Built-in example instruments* below). The plan for themes, chosen in *Settings → Colors*, is in [docs/themes-plan.md](docs/themes-plan.md): all its phases are built: every colour has a name by what it is for, and the themes (`THEMES` in `core/themes.ts`, their colours one file each in `core/themes/`, their pictures in `core/decorations/`, the cable, track and section colours they suggest in `core/themePalettes.ts`) are chosen in `ui/themePicker.tsx` and put on the page by `ui/themes.ts`. Something that stands still on a canvas asks `useTheme` so as to be drawn again, and a colour that a module or category brings goes through `readable` where it is text (decision 121). Write a round corner as `calc(6px*var(--corner))` and the glow of a light as `0 0 calc(8px*var(--glow)) …`, so that themes can change them, and never move anything in a decoration (decision 122). Never write a colour out in the styles or components: use `var(--…)`, or `colors()` (`ui/themes.ts`) on a canvas, with the names in `core/themes/mixed.ts` (decision 120, and *Use or add a colour* in the recipes). The plan for opening MIDI files, with General MIDI instruments and a drum kit, is in
[docs/midi-plan.md](docs/midi-plan.md); all its phases are built: `Patch.gm`, the General MIDI program an
instrument stands for (`core/generalMidi.ts`), chords and velocity in the instruments that have one, opening files (see below), the drum kit KIT (decision 24), an instrument for every program (`presets/gm/`, decision 25), tempo changes and lanes (decisions 26 and 27).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type check, then build `dist/index.html` (the whole app in one file) |
| `npm run build:artifact` | The same into `dist-artifact/index.html` for the claude.ai artifact, without the page's own security policy (decision 55): update the artifact from this file |
| `npm test` | Vitest, about 2400 tests, under twenty seconds |
| `npm run check:firefox` | Builds, then tries the app in the Firefox of this computer (`tools/firefox/`, decision 133): run it after changes to drawing, sound or storage, and add a check to `page.ts` for a fault that only a browser shows |
| `npm run lint` | ESLint: React's rules of hooks |
| `npm run check` | Type check, lint and tests: run this before calling a change done |

The type check is strict and includes `noUnusedLocals`, so an unused import is an error. A file that
fails to parse makes Vitest report the whole file as failed; read the first error.

## Layout

| Folder | What lives there | May import |
|---|---|---|
| `src/core/` | Pure rules: the Patch model, cables, sub-patches, presets of modules, share links, file formats, search, categories. No React, no Web Audio, no `localStorage`. | `core/` only (and module definitions through `modules/index.ts` where a rule needs a module's ports) |
| `src/audio/` | The audio engine (`Engine.ts`), the base classes for a module's sound (`AudioModule`, `DspModule`, `PolyModule`), and DSP code (`*Dsp.ts`). | `core/`, `audio/`, `modules/index.ts` |
| `src/modules/` | One file per module type: its definition, documentation and audio class. `index.ts` is the registry. | `core/`, `audio/` |
| `src/ai/` | The assistant's tools that need no page: the song editor, the measurer, the sound analyst, the library's work, what is saved (`savedReader.ts`) and the guide with the system prompt. Where things are kept, and how sound is rendered, is given to them. | everything but `ui/` |
| `src/ui/panels/` | The panel of each module type, one file each, with `index.ts` as their list (`panelOf`). | everything |
| `src/ui/` | React components, dialogs, menus, stores that read and write `localStorage`. | everything |
| `src/App.tsx` | Wiring only: the rack, the toolbar, which dialog is open, undo. New features go in their own file. | everything |
| `src/styles/` | The global styles, one file per area, imported in order by `index.css`. | |
| `src/presets/` | The example instruments, written with `presetKit.ts`: one file per category, `gm/` for the General MIDI programs, plus `subPresets.ts`, `scenePresets.ts` and `scriptPresets.ts`. `index.ts` lists them all. | |
| `src/worker/` | The service worker, which keeps a copy of the app for opening it without a network: its rules (`offlineCopy.ts`) and the file that joins them to the browser. `tools/offline.ts` builds it into `sw.js`. | itself only |
| `src/songs/` | The example songs, one file each, written with `songKit.ts`. `index.ts` lists them. | |
| `tools/` | Development only: `gmLevels.ts` measures the loudness and tuning of the General MIDI instruments in the browser, `midiToScore.ts` turns a MIDI file into the note text of an example song. `thirdPartyLicenses.ts` gives the build the licenses of its libraries, shown from About (decision 33); the app itself is under the AGPL, with an exception for what users make (`NOTICE`, decision 181). | everything |
| `tests/` | Mirrors `src/`: `tests/core`, `tests/audio`, `tests/ui`, plus `tests/presets.test.ts`. | |

**The engine never imports the UI:** nothing outside `ui/`, `App.tsx` and `main.tsx` may import React or anything of `ui/`, not even a type, so that songs can be read, changed and played by a program without a page. `tests/layers.test.ts` fails if something does. See decision 96.

**Tests:** they run in two groups (`vitest.workspace.ts`, decision 97). Files that only call pure functions share the code each worker has loaded, so they must leave nothing behind in it;
files that touch globals, storage, settings or the registry are found by their words and run alone. A rule that every preset, song or module must keep is one test that goes over them all and
names the one at fault, not a test for each. Sounds are only as long as the check needs, and restarting the audio in a test is `renewed(engine)` (`tests/audio/fakeAudio.ts`), which does not wait for real.

Keep the split: put a pure rule in `core/` with a test, and the code that stores or shows it in `ui/`.
For example, `core/moduleFavourites.ts` holds the rules for favourites and `ui/moduleFavouriteStore.ts`
stores them.

## The data model

Everything about an instrument is one `Patch` (`src/core/types.ts`):

```ts
interface Patch { modules: ModuleState[]; cables: Cable[]; name?: string; desc?: string; category?: string }
interface ModuleState { id: string; type: ModType; params: Record<string, number>; sample?: string; sub?: SubPatch; ... }
interface Cable { id: string; from: End; to: End; color?: string }   // End = { m: moduleId, p: portId }
```

- **Knob values** are plain numbers in `params`, keyed by the parameter ids in the module's definition.
  Buttons are 0/1 parameters.
- **A sub-patch** is a module of type `sub`. Its `sub` field holds an inner Patch, the jacks it shows
  (`ins`, `outs`, each tied to an inner module's port) and the knobs it shows. Sub-patches nest.
  `core/subpatch.ts` holds the rules: `makeSub` (Ctrl+G), `editSub`, `flatten`, `defOf`.
- **The name, description and category** live in the Patch, so Undo covers them. See
  `core/instrumentInfo.ts`.
- **`sanitize(x)`** in `core/patch.ts` is the gate for everything read back from storage, files and
  links. It drops unknown modules, invalid cables and bad values. Any new Patch field must be kept by
  `sanitize`, by the share link's `compact` (`core/shareLink.ts`), and by code that rebuilds a Patch:
  spread `...p` rather than listing fields.

**A song** (`Song` in `core/song.ts`) is what the app works on: its tracks, each owning a copy of one
instrument (a Patch) with a place in the mix, and a tempo. There is always at least one track. `sanitizeSong`
is the gate for a song read back, as `sanitize` is for a Patch. A track without a name of its own goes by
its instrument's (`trackName`).

## How a change reaches the sound

1. UI code changes the song through the undo history (`ui/useHistory.ts`, with the rules in `core/undoStack.ts`). Every step needs a
   label saying what it did, in the user's words (`core/undoLabels.ts` builds the common ones); Undo and Redo show it (decision 47). Holding either button (`ui/useHold.ts`) opens the list of all steps (`ui/undoList.tsx`), which goes to one with `History.jump`. The rack shows one track's
   instrument: `ui/useSong.ts` gives it as `root`, with `setRoot` and `changeRoot` that write into the song.
   The history has:
   - `change(fn)` records one undo step and applies one change.
   - `begin()` and then `set(...)` record one step for a gesture made of many changes, such as a knob
     drag or typing in a field.
2. `App.tsx` passes every new song to `engine.syncSong(song)` (`audio/Engine.ts`), which plays all its tracks
   as one patch whose module ids start with the track's (`engineId`, as `track1|vco1`). The engine compares it
   with the last one: it creates and destroys `AudioModule`s, connects and disconnects cables, and pushes
   changed parameters to `onParam`.
3. `SongStore` (`ui/songStore.ts`) saves the song to `localStorage` (`modsynth.song.v1`) shortly after each
   change, and restores it at start-up. `modsynth.patch.v1` is the rack of versions before songs: it is read
   when there is no song, and never written.

Module ids must stay the same for a module to keep its sound state. Loading a whole new rack uses
`freshIds` so that the engine never reuses an old module by mistake.

Whether the song plays, and where, is not part of the song or its undo history: `engine.transport`
(`audio/transport.ts`) keeps it. At every tick, before the modules, it works out the stretches of the song newly
due (`core/songTime.ts`) and hands out each track's notes with exact times. Modules see it as `host.song`
(`audio/songClock.ts`); a sequencer uses a `SongFollower`, which says whether the song or its own tempo runs it
and gives the steps due. See decision 14 in docs/decisions.md.

The Tracks view is `ui/tracks/`: `trackList.tsx` lays it out, `useClips.ts` holds what pressing, dragging and keys do to
clips, `headLayout.ts` says how the heads fit beside the timeline, `headPress.ts` selects a track by the background of its head, `instrumentPick.tsx` is the dropdown of instruments in a head and in the mixer (its lists are `instrumentLists` in `ui/presetMenu.tsx`, and a track gets another instrument with `swapInstrument`, which keeps a name of its own), `pressDrag.ts` follows one press, `trackRow.tsx` is a row that can float under the pointer
(`useLift` in `ui/lift.ts`, shared with the modules), and the rules of places and grids are in `core/timeline.ts`. A drag there is a
**draft** (`useDraft` in `songEdits.ts`): the view draws the changed song, and the song itself changes once, on the
drop. See decision 15. Clips dropped on others are first asked about (`core/clipOverlap.ts`, decision 31); changing the order of clips that touch is `core/clipOrder.ts`, for the timeline, the recording editor and the assistant. What is copied of modules, tracks and clips is in the one
`appClipboard` (`ui/appClipboard.ts`), which also puts it on the system's clipboard as text (`core/pasted.ts`; the rules of each are in `core/trackCopy.ts` and `core/clipboard.ts`). A view that takes Ctrl+V calls `appClipboard.ask` with what it does with a paste, returning false for what it has no place for, and holds its key with `holdKey`, never `preventDefault`, or the browser sends no paste. `appClipboard.takes` says where a kind goes when no view takes it. A song and an instrument are copied (`ui/copyThing.ts`) as exactly their files, whose text is `core/fileText.ts`. Name a new format `noise-kitchen-…`. What can go into a library file is `ui/libraryContents.tsx`; `core/scriptModules.ts` makes modules of saved SCRIPTs. A menu pastes with `appClipboard.fetch(only(kind, …))`, which asks the browser and may be answered late, so what it runs must read the state of then; its entries come from `ui/copyEntries.ts`, and what is taken where no view does is `ui/usePasting.ts`. What is pasted into the assistant's message field is attached (`copiedFile` in `ui/ai/attach.ts`, `readable` in `core/pasted.ts`). A change of what is copied goes into *Formats of what is copied* in the README, which the assistant reads. See decisions 154 to 156.

Which panes show is `layoutOf` (`ui/splitView.tsx`), from `settings.view` and whether a clip is open: one opened while only the tracks show lies under them, and the setting stays. `CloseEditor` (`ui/passage/`) is the button that closes either editor.

The timeline tells which beats it shows in `timelineWindow` (`ui/tracks/timelineWindow.ts`), which the toolbar's progress bar (`ui/songPlace.tsx`) marks. A press on that bar moves the view, or the song where no timeline shows.

The piano roll is `ui/roll/`, built the same way: `pianoRoll.tsx` lays it out over the rack, `useNotes.ts` holds what is
done to notes, and the rules are in `core/notes.ts`. Notes have no ids; a note is known by being the same object. Its keys (`rollKeys.tsx`) are those of KEYS standing upright: both play through `usePointerKeys` (`ui/pointerKeys.ts`) and share their colours. They show (`pressedKeys.ts`) all notes played by hand, from `engine.held` (`audio/heldNotes.ts`), and those the song plays, from `transport.pitchesNow` (`audio/playedNotes.ts`). KEYS itself lights the notes it was given, by anyone (`NoteModule.pitchesNow`), and a panel that shows what each voice does reads them with `useVoices` (decision 90).
Its rows are `RollRows` (`core/rollRows.ts`): every pitch, or in the drum view a row for each drum; never work out a row from a pitch by hand, and ask `has` before drawing one, as a drum may be hidden: what edits "all" notes takes `useNotes().seen`, never `clip.notes`. Which drums have a row is `useDrumRows.ts`, and scrolling to what is played or recorded, in both views, `playedInSight.ts`. What the computer keys play now is told by `useKeyLabels` (`ui/computerKeys.ts`), and whether there is a keyboard to name keys of by `useKeyboardThere`; show such a key with `KeyCap` (`ui/keyCap.tsx`), as KEYS and both views of the roll do. Step input is `useStepInput.ts` over `core/stepInput.ts`, the velocity strip `velocityStrip.tsx` over `core/velocityLane.ts` (it and `laneStrip.tsx` share `laneFrame.tsx`), hits are in `core/drumHits.ts` and what a click writes in `core/chordStamp.ts`. All change the notes of the clip through `useNotes`. See decision 98.
Its own play and record buttons (`passageBar.tsx`, `usePassage.ts` in `ui/passage/`, shared with the recording editor) run a passage of the song on the same transport: see decision 19.

**Saving, sharing and exporting:** `ui/savedStore.ts` is the list of named things in the browser behind both
`ui/library.ts` (instruments) and `ui/songLibrary.ts` (songs), which also read and write the files. The rules for a
song that leaves or enters are in `core/songShare.ts`, its link in `core/shareLink.ts`. The Instrument and Song
properties dialogs share `fileTab.tsx`, `savedItems.tsx` and `liveField.ts`; the two audio exports share
`renderDialog.tsx`. `renderSong` (`audio/offline.ts`) plays a song on an engine of its own, in step with the module clock by `audio/renderClock.ts` (decision 28). The limiter runs over the finished mix (`audio/limiter.ts`), and a parameter that follows a control moves with `glide` (`audio/glide.ts`): see decision 86. How loud an export is, and bringing it to a usual loudness, is `core/mastering.ts`, run in a worker by `audio/masteringDesk.ts` and shown by `ui/loudnessReport.tsx`: see decision 146. A new field of `Song`,
`Track` or `Clip` must be kept by `sanitizeSong`; files and links then carry it. See decision 17.

**Tempo and lanes:** a song's tempo is a map (`Song.bpm` and `Song.tempos`). Never multiply beats by `bpm`: ask `core/songTime.ts` (`secondsBetween`,
`beatsIn`, `beatsBack`, `tempoAt`), or use the time and speed of the `Span` at hand. `core/tempo.ts` holds the edits, `ui/tracks/tempoMarks.tsx` the marks.
A song's bars can change their length along the way (`Song.beatsPerBar` at the start, then `Song.meters`). Never count bars by `beatsPerBar`: ask `core/bars.ts` (`barAt`, `barOf`, `beatOfBar`, `nearestBar`, `barsBetween`), which takes the song itself. `core/meterEdits.ts` holds the edits, `ui/tracks/meterMarks.tsx` the marks, `ui/tracks/barLines.ts` draws the lines. A grid to snap to is a `Grid` (`gridOf` in `core/timeline.ts`), a number only where the bars never change: use `snapTo`, `snapDown`, `stepEnd` and `stepAt`, and no arithmetic with it. See decision 107.
A song's `swing` (`core/swing.ts`) changes only when things play: `playTimeOf` for notes and lanes, `timeOf` for the playhead and for counting. See decision 34.
A song's `key` (`core/scales.ts`, `core/songKey.ts`) is the one it starts in, and `Song.keys` change it along the way: never read `song.key` for what counts somewhere, ask `keyAt(song, beat)` (or `keysWithin`). It marks notes in the piano roll and changes nothing that plays, except in clips that follow the chords. Name a pitch with `pitchName(pitch, key)` where the key is at hand, and ask `playsDrums` before treating notes as pitches. The marks are `ui/tracks/keyMarks.tsx`, the menu `keyMenu.tsx`. See decisions 57 and 110.
A song's `chords` (`core/chords.ts` what they are, `core/chordTrack.ts` where they are) show in `ui/tracks/chordRow.tsx`, a strip of the ruler; they are heard only when written as notes, or through clips that follow them. Marks on the ruler that can be dragged are `RulerMarks` (`ui/tracks/rulerMarks.tsx`). See decision 58.
A song's `sections` (`core/sections.ts`) lie end to end from its first beat, each a name, a length and perhaps a `color` (else `colorOfName` picks one from the palette in Settings), and show in `ui/tracks/sectionRow.tsx`. Naming them and moving their edges changes no music; `moveSection`, `copySection` and `deleteSection` take along what is in them, on all tracks. In the UI, whatever moves bars goes through `rearrangeSong` (`ui/tracks/barEdits.tsx`), which refuses a song too long to keep. To put bars in or take them out use `insertTime` and `deleteTime` there, not those of `core/rearrange.ts`, which leave the sections as they are. A strip of the ruler that can be pressed anywhere is a `Strip` (`ui/tracks/rulerMarks.tsx`), and the button that shows a row a `RowToggle`. See decisions 64, 65 and 68.
A clip with `follow` (`core/chordFollow.ts`) is *heard* moved to the chords there now, while its `notes` stay as written. Never read `clip.notes` to play, show, export or edit: ask `trackNotes` or `notesStarting`
with `harmonyOf` for what plays, and `heardClip` (`core/songPlayback.ts`) for the clip to show or edit, which settles it. What moves notes in time within a clip moves `follow.over` too (`shiftFollow`). `core/followClips.ts` switches it on and off. See decision 59.
A recording follows with `AudioTake.follow` (`core/takeFollow.ts`): its notes and the chords they were sung over. Never read `take.bends` for how it sounds at a place: ask `heardTake`; and ask `followWay` whether a clip of either kind follows. See decision 141.
A module that makes its own notes asks `SongNotes` (`audio/songNotes.ts`, rules in `core/songNotes.ts`) for the notes of the song's chord or key now and the next change with its exact time, as QUANT does. See decision 61. A built-in instrument whose QUANT makes up its notes has `song: 1`, and an example song has its `key`, and its `chords` where they are plain (decision 62).
A clip's `lanes` (`core/lanes.ts`) hold pitch bend, modulation, volume and pan as steps. The transport sends the first two to the
modules that play the notes (`NoteReceiver.control`, `audio/expression.ts`), the others to the track's strip (`TrackBus.move`), and
`ui/roll/laneStrip.tsx` paints them.

**Linked clips:** clips with the same `Clip.link` have the same contents (notes, lanes, `loop`, `follow`), each holding them itself. `keepLinks(before, after)` in `core/clipLinks.ts` brings the others in line after any change; `useSong`, `useDraft` and `editSong` call it, so an edit only
needs to change one clip. Whatever moves the notes within one clip in ways the others must not follow takes its link away (`unlinked`, `changedApart`), and whatever copies clips gives them `freshLinks()`. See decision 111.

**Launching clips:** the grid of clips to launch is `Song.scenes` and `Track.slots` (`core/launchGrid.ts`), apart from the timeline: use `allClips` and `mapClips` (`core/slots.ts`) for whatever is about all clips a song holds, and `t.clips` for what plays along the song. What is launched is kept by
`engine.transport.launcher` (`audio/launcher.ts`, rules in `core/launch.ts`), never in the song. What edits a clip of the grid works on `slotSong` and writes back with `changeInSlot` (`core/slotSong.ts`; in the UI `useClipHome` and `slotEdits`), so it needs not know of the grid: find a clip by its id with `slotPlace` where `placedClips` does not.
`core/performed.ts` makes a performance, or an order of scenes, into clips on the timeline. `ui/launch/` is the grid, shown in the place of the timeline in `trackList.tsx` (`settings.launch`); a press on a place goes through `Recording.launch`, which records in an empty place of the armed track (`core/slotRecording.ts`), and the pads are `launchPads.tsx`
over `core/launchPads.ts`. The assistant's operations are in `core/ai/sceneOps.ts`. See decisions 115 to 119.

**Automation:** a knob can follow a line along the song (`core/automation.ts`), kept with its module in `ModuleState.auto`. `audio/automation.ts` moves the knobs with
`AudioModule.drive`, over their own values, which stay in `params`; playing never changes the song. A line belongs to its song: `sanitize` drops lines unless told to keep them, and whatever takes an
instrument or a module out of a song calls `withoutLines` or `moduleWithoutLines`. Mark a knob `noauto` if it builds the module again, or starts and stops it. See decision 36.
The rows with lines are `ui/tracks/lineRow.tsx`, what is done to points `useLinePoints.ts` over `core/linePoints.ts`, and `core/trackLines.ts` lists the lines of a track. `ui/useLines.ts` joins the panels, the rows and the
engine: whatever changes a knob for the user's hand must call its `turning` first, so that the knob leaves its line. See decision 37.
Every change by the hand goes through `ui/useKnobTurns.ts`, which asks `engine.knobs` (`audio/knobRecorder.ts`) whether it is recorded; `core/recordedLine.ts` writes a movement into its line (decision 38).
A track's volume and pan and the master volume are knobs of made-up modules (`MIX`, `MASTER` in `core/mixLines.ts`) with lines in `Track.auto` and `Song.auto`; the engine moves anything with `drive`
(`Drivable`). SCENES lines move the knobs the scenes store (`core/sceneLines.ts`). See decision 39. A knob marked `timed` glides in slopes with `AudioModule.follow` (decision 40).
The stretch of a line under a clip goes along when the clip is moved or copied: `linesCarried(before, after, brought)` (`core/lineMoves.ts`) works it out from the song before and after. Whatever moves or copies clips calls it, as `putThem` in `useClips.ts` and `withLinesAlong` in `core/ai/clipOps.ts` do; what copies clips gives them what they bring with `bringing`. See decision 132.

**Saving MIDI files:** `core/midiExport.ts` makes events of the tracks chosen, `core/midiWrite.ts` bytes of those, and `ui/midiExport/` is the dialog. The numbers
MIDI gives to controllers are in `core/midiNumbers.ts`, and `ui/midiParts.tsx` is the list both dialogs show. A new kind of lane needs a place in both directions. See decision 32.

**Shared effects:** an effect track is one whose instrument holds RETURN (`modules/return.ts`, `isEffectTrack` in `core/sends.ts`); other tracks send to it by `Track.sends`, after their
volume and pan. `TrackBus.setSends` wires the sends, which the engine does in `syncBuses` once every strip exists, and RETURN listens to `AudioHost.sendReturn`. See decision 41.

**Ducking:** `Track.duck` (`core/ducking.ts`) makes a track softer while another sounds; `Ducker` (`audio/ducker.ts`, `duckDsp.ts`) is that gain in its strip, which listens to `TrackBus.played` of the other, before its volume. Whatever plays only some tracks must take the ones listened to along, silent, as `heardAlone` does (`asDuckSource`), views ask `ducksOf` who ducks under whom, and what changes the ids of tracks goes through `withRenamedTracks`. See decision 114.

**Track groups:** a group is a track with `isGroup`, whose instrument starts from RETURN; those in it name it by `Track.group` and stand right after it (`gathered` in `core/groups.ts`). Change places only with `placeTrack`, `stepTrack`,
`joinGroup` and `moveTrack`, which keep to that, (`groupOnto` in `core/groupTrack.ts` is a drop of one track on another), and never take `s.tracks[i + 1]` for a track just added: ask `addedTrack`. Whether a track is computed is `isOn(s, t)`, not `t.off`, and what goes with it when it is heard by itself is `heardAlone`. `TrackBus.setOutput`
wires a track into its group. The rows shown (`tracksInSight` in `ui/tracks/groupView.tsx`) are fewer than `song.tracks` while a group is folded. See decision 102.

**Humanize:** `core/humanize.ts` changes the notes themselves, from how they were as its menu (`ui/humanizeMenu.tsx`) opened. Repeats are written out first (`core/writtenOut.ts`), so that each differs. See decision 101.

**Audio clips:** a `Clip` of kind `audio` plays a recording kept as a sample (`AudioTake`, `core/audioClips.ts`); `audioStarting` says what starts in a span, the transport hands it to
`ClipPlayer` (`audio/clipPlayer.ts`), which plays it into the track's strip. `audio/takeRecorder.ts` records the microphone for a track with `mic`, and `ui/tracks/audioTakes.ts` keeps takes
and dropped files; `clipWave.tsx` draws them from `takePeaks.ts`. Song files embed them (`songWithSamples` in `ui/fileSamples.ts`), cut to the parts that clips play if the user wants it (`core/sampleParts.ts`, decision 136), but not the built-in samples, which clips may play too. See decision 42.
The menu of a clip is made in groups by `ui/tracks/clipMenu.ts`, with what is about the same thing in a sub-menu (`subMenu` in `ui/moduleMenu.tsx`, decision 137); `ui/samples/sampleMenu.ts` is the sub-menu of stored samples for a lane, and `ui/samples/sampleDialog.tsx` tells about one (`core/soundFile.ts` reads its file, `core/sampleUse.ts` finds its uses).

**Samples:** all that plays a sample names it by its id (`core/sampleId.ts`); its name and category are kept with it in `audio/samples.ts`. The samples window is `ui/samples/` (`samplesDialog.tsx` lays it out, rules in `core/sampleList.ts`). Change stored samples only through
`SampleEdits` there, so that Undo covers it, ask `samplesOf` (`core/multi.ts`) which samples a module plays, and add any new place that can hold a sample to `sampleHolders.ts`. A module that plays samples overrides `samplesChanged`. See decision 82. To let the user hear one in a dialog use `ui/samples/samplePreview.ts`, which plays through the song's own output: never open another `AudioContext` for it (decision 95).
Clips whose notes a MULTI plays can be drawn as the waves of its samples (`core/noteWave.ts`, `ui/tracks/clipNotes.tsx`, decision 131) where the user chose that (`Clip.waves`, `core/clipLook.ts`), and its panel shows the wave of what plays by `ui/multi/shownZone.ts`. MULTI keeps its zones and envelopes in `ModuleState.multi` (`core/multi.ts`, `core/envelope.ts`; sound in `audio/multiAudio.ts`, panel in `ui/multi/`). WAV files are read and written by `core/wavFile.ts`, loops the browser cannot play exactly are written out by `core/loopSound.ts`. See decision 83.

**Mixer:** `ui/tracks/mixer.tsx` shows the master and the tracks as strips in place of the timeline (`settings.mixer`), switched by the button in the header that is also the meter of the whole output (`ui/mixerButton.tsx`); its controls are those of the heads, shared in `ui/tracks/trackMix.tsx` (decision 45). `ui/fader.tsx` is the fader of a track and of the master, with its dB scale, volume and peak; write a level in dB with `dbText` (`core/levels.ts`).
Recording also writes the wheels of a MIDI keyboard into the lanes of a clip: `AudioHost.wheelMoved`, `NoteRecorder.wheel`, `recordLane` in `core/recording.ts` (decision 44).

**Where things are saved:** the lists of saved songs, instruments, sub-patches and module presets are in IndexedDB, through `savedLists` (`ui/savedLists.ts`): it holds them in memory, so they are read and written at once with `getItem` and `setItem`, as in `localStorage`, and
writes behind. `main.tsx` awaits `savedLists.open()` before anything else, which also moves there what an older version left in `localStorage`. Read nothing of them while a file is being loaded. A new list that can grow large goes in `LIST_KEYS`. What is small or needed before the first drawing stays in `localStorage`. See decision 147.

**Backups:** `core/backup.ts` is the form of a backup file, `ui/backup.ts` collects and puts back all `modsynth.*` keys of `localStorage`, the saved lists (as if they were still there) and the IndexedDB databases, and `ui/backupRow.tsx` is its place in Settings. A new key with that prefix is in backups by itself; a new `KeptValues` database must be added to `backups`. See decision 79.

**Offline and installed:** the built app has a service worker (`src/worker/`) and a manifest (`tools/offline.ts`), but not in the artifact, and the dev server has neither. `ui/offlineApp.ts` registers the worker and holds the browser's offer to install, shown by `ui/installRow.tsx` in Settings. The page comes
from the network whenever there is one. Plain `localhost` keeps no copy: try it at `http://app.localhost:4174`. Something new that the page loads from a site must be added to `OfflineCopy.answer`, or it is missing without a network. See decision 105.

**Over a reload:** `ui/viewMemory.ts` keeps where views are scrolled (`useKeptScroll`) and what they show (`useLeft`, `keptText`) in `sessionStorage`, for that tab. A new view that scrolls should use it. The playhead's place is kept the same way (`ui/keptPlace.ts`), for the same song only. Where another song takes the place of the one open (`isOtherSong`), also by Undo, the playhead and the views go to the start: `ui/otherSong.ts`; a new view along the song uses `useScrolledToStart`.

**Stems:** `stemsOf` in `core/songShare.ts` makes a song of each track heard; `ui/renderDialog.tsx` renders its `takes` one by one into a ZIP file (`core/zip.ts`). A render gives a `Sound` (`core/sound.ts`), encoded by `encodeSound`; `limited` changes a quiet mix in its place, without a context of its own, so never use a mix after giving it there. See decision 188.

**Opening MIDI files:** `core/midiFile.ts` reads the bytes, `core/midiAbout.ts` makes the song's description of its texts, `core/midiImport.ts` makes parts and then tracks of them, and
`ui/midiImport/` holds the dialog, the choice of instruments (`MidiInstruments`) and dropping a file. Tests write their own files
with `tests/midiBytes.ts`. See decision 23.

**Opening tracker files:** `core/tracker/` reads a file into a `TrackerModule` (`readTracker.ts`, `readMod.ts`, `readXm.ts`, `readS3m.ts`), plays it through tick by tick without a sound (`play.ts`, whose channels are `channel.ts` and, for FastTracker 2 and Scream Tracker 3, `xmChannel.ts` and `s3mChannel.ts`, which makes its letters into the effects of the others; `periods.ts` counts pitch), and makes a song of what was heard
(`timing.ts`, `trackerSong.ts`, `instrument.ts`). No effect is translated by itself: add one to the channel. What MULTI does as it plays, envelopes and the fade after them, is not in the notes. `ui/trackerImport/` is the dialog and keeps the samples; `useMidiImport.ts` tells which kind a file is. Tests write
their own files with `tests/trackerBytes.ts`; put nobody's modules in the repository. See decisions 84, 87 and 89. The choice to have the assistant modify a file is `useImprovement` and `ImproveChoice` (`ui/midiImport/improveChoice.tsx`) in both dialogs, and `ImproveBrief.file` says which passes it gets (decision 88).

**Deleting what is saved:** call `deleteSaved(store, name)` (`ui/deletions.ts`), never the store's own `takeOut`: the app records the deletion as a
step of the song's undo history, whose steps are snapshots of the song or a `Deed` done outside it (`History.record` in `ui/useHistory.ts`).

**The address:** what stands after its `?` (`song`, `present`, `play`: `core/startLink.ts`) and the share link after its `#` are opened by `ui/openedAddress.ts`, and `ui/startDialog.tsx` asks for the press that sound and full screen need. Full screen is switched by the store `fullScreen` (`ui/present/useFullScreen.ts`), from within a click or key. See decision 183.

**Welcome:** `ui/welcomeDialog.tsx` shows at the first visit, which `WelcomeState` (`ui/welcomeState.ts`) decides in `main.tsx`: when nothing is
saved yet, and not where the address asks for something. To play a song just opened, use `usePlayWhenReady`: the engine has it only after the next render.

**Undo over a reload:** `undoLog` (`ui/undoLog.ts`) keeps the nearest steps of `UndoStack` in IndexedDB, a log for each tab, which `ui/tabClaim.ts` holds with a lock of the browser so that no other tab writes to it. Songs are stored in parts, each once (`core/undoParts.ts`): what is large and often unchanged within a song belongs in `PLACES` there. A step with a `Deed` cannot be stored, nor any before it. `SongStore` keeps each tab's own song in `sessionStorage` too. See decision 185.

**Memory:** iPads close a page that takes too much. A processor ends only when told so (`processorCode` in `audio/DspModule.ts`): any new AudioWorklet processor must return false from `process` once its module is gone, and code loaded by a blob address has the address revoked. What makes a song anew goes through `shared(before, after)` (`core/shared.ts`), so that the undo steps share what did not change. Rendering offline costs a context with a thread of its own: time the load only after `loadTiming.ready()` (`ui/loadTiming.ts`). See decision 184.

**CPU meter:** its Sound figure is worked out, as browsers do not tell it: `ui/useSoundLoad.ts` times the song with all voices sounding and with all resting (`measureLoadRange`), and the voices awake
(`engine.awake()`) say where between the two it is now (`core/soundLoad.ts`). See decision 66.

**Levels:** `engine.loudness(trackId?)` gives the peaks that `ui/levelMeter.tsx` draws, for a track or the whole output.
Lists of instruments and songs to choose from are made by `Choices` (`ui/choices.ts`), their categories by `CategoryRules`
and `CategoryStore`, and the stars of both palettes by `ShortlistStore`. See decision 18 for where a song ends.

**Punch-in recording:** with `settings.punchIn`, only the stretch marked for the loop is recorded, on or off (`core/punch.ts`). The recorders get it as their `bounds`, and `NoteRecorder` ends by itself after it. `Recording.heard` is the song as it plays meanwhile, without what the track had there: give the engine that, never `song` itself. See decision 109.

**Recording:** every module that plays notes (`NoteModule` and KIT, through `LiveNotes`) tells its host of the notes played live
(`AudioHost.notePlayed`). `engine.recorder` (`audio/noteRecorder.ts`) turns those of the armed track into notes with
their place in the song, and `ui/useRecording.ts` writes them in by the rules of `core/recording.ts`. To play a track's
instrument from outside its modules use `TrackPlayer`, with the source `live` (recorded) or `preview` (not). See
decision 16.

**MIDI devices:** `ui/midiPorts.ts` is the only code that talks to Web MIDI (`useMidiInput` in `ui/midi.ts` listens). It gives each message with a `MidiDevice`
(`core/midiDevices/`). Whatever is specific to a model goes in its subclass there, such as `miniLab3.ts`, and nowhere else. The pads play the track with a KIT
(`ui/padInput.tsx`), and the keys the track on show where no panel hears them, as for TRACK IN (`ui/midiKeysInput.tsx`). The other controls of a known controller are carried out in `ui/controller/`, and `core/controllerKnobs.ts` says which knobs of an instrument
it moves. `audio/midiClock.ts` sends the tempo. What a panel tells the user about a device's controls is in its class too (`MidiDevice.parts`), and the quick start is
`ui/controller/quickStart.ts` with `midiStart.tsx` (Welcome) and `deviceOffer.tsx`. What a controller shows on its display and pads
is written by its class (`display`, `padLight`) and decided by `ui/controller/useControllerScreen.ts`; it goes out through `MidiPorts.show`, only with full access (SysEx), which only `openFull` asks for. See decisions 29, 30 and 112, and
[docs/midi-controller-plan.md](docs/midi-controller-plan.md).

**Knobs lit by a controller:** `ui/turnedKnobs.ts` knows which knobs of the rack a MIDI controller is turning. Whatever moves a knob for a controller goes through `KnobTurns.midi`, or `waits` while the control has yet to meet the knob, and these light it; `K`, `T` and the panel of a sub-patch show it as `data-turned`. The marks that stay on the knobs a known controller moves are `ui/controller/knobMarks.ts`, from the same `controllerKnobs` that the input uses.

**Frozen tracks:** a track with `frozen` plays as a recording of its instrument while one is ready that matches it. `core/freeze.ts` says which tracks can be frozen, what is recorded and the key of what it depends on: whatever
new changes what an instrument plays must be in `frozenPart`. `audio/frozenTracks.ts` makes them, `frozenStore.ts` keeps them, `frozenPlayer.ts` plays them, and `ui/useFrozenTracks.ts` joins them to the app, which gives those
that play to `engine.syncSong`. Ask `isFrozen`, not `t.frozen`, except to show or switch it. See decision 100.

**Turning notes into recordings:** `core/bounce.ts` says what is rendered for a clip, a clip of the grid or a track, for recordings to join, or for pieces to put on keys (`bounceJobs`), cuts the sound into clips (`bounceCuts`) and puts them into the song (`withBounced`). `audio/bouncer.ts` does it with a `BounceWork`
that renders (`renderAlone`) and keeps the samples; `ui/tracks/bounceDialog.tsx` shows it, and the assistant's tool is `record_sound` (`core/ai/bounceTool.ts`, `ai/songBouncer.ts`). See decisions 125 and 130. A sound that must play exactly as recorded starts on a whole frame (as in `ClipPlayer` and `MultiNote`).

**Original instruments:** `core/originalInstrument.ts` pairs the modules of a track's instrument with those of what it was made from, and `Originals` (`ui/originals.ts`) finds that: the copy in the saved or example song, the instrument saved in this browser, or the built-in one.
*Reload instrument* goes back to it, and `PanelCtx.was` has the module as it was there, for the orange marks on knobs. See decision 113.

**From the song without a cable:** `core/songFeeds.ts` says what each module gets from its track and the song (notes, tempo, chords, the sound of other tracks), and `ui/songFeed.tsx` marks it on the panels and jacks. A module with a `SongFollower` needs `inTime` in its definition. What comes that way is told as voltages by `AudioModule.fed` (`audio/fedSignal.ts`), which light the inputs concerned; a module without such inputs shows them in `ui/virtualJacks.tsx`. See decision 163.

**Size of controls:** `settings.controlSize` is CSS zoom on what `styles/35-control-size.css` lists, through `ui/controlSize.ts`. A new control outside the rack, the lanes and the editors that is in none of those must be added there: in the first list, or in the second if the app places its box in pixels of the window. Pixels counted against such controls are multiplied by `controlSize()`. See decision 164.

**Colours of modules:** never keep `def.color`, nor copy a definition without `liveColor` (`core/moduleGroups.ts`): it is worked out from the colour the user gave to its category, and what shows it draws again by `useModuleColors` (`ui/moduleColors.ts`). See decision 168. Jacks that carry several channels look different (`wideJacks`, `JackFace`, decision 167).

**Metronome and capture:** `audio/metronome.ts` clicks with the song, and with `settings.metronomeAlways` also alone while it stands still, in bars of its own (`placeAt`). `engine.played` (`audio/playedBuffer.ts`) then keeps what is played live, and `core/capture.ts` says which of it
is the take and writes it in; `ui/useCapture.ts` carries that out. How many beats are counted in is `countIn` in `ui/useRecording.ts`, for every kind of recording. See decision 157.

**Playing what is silent:** `core/whySilent.ts` says why a track played by hand is not heard (mute, its group, a solo elsewhere, a volume at 0), and `ui/silentWarning.ts` tells the user. What newly silences a track in `trackLevels` needs its words there.

**Resting voices:** voices of polyphonic modules that nobody can hear are not computed (`core/voiceRest.ts`,
`audio/voiceRest.ts`). See decision 22 before marking a module `rests`.

Gates and triggers are not audio signals in this app. A gate output calls `sendGate`, the engine hands
it to the connected `gateInput` handlers with an exact time, and a 25 ms module clock (`tick`,
`scanGates`) schedules what comes next. A module that must know a pitch before it sounds, as ARP does, asks `host.sourceVolts`,
which modules that schedule notes or pass pitches on answer in `plannedVolts` (decisions 35 and 83). Audio and CV travel through Web Audio nodes.

## Conventions

The user has asked for these; follow them in every change.

- **Object-oriented, modular code.** Follow object-oriented programming principles and modular
  programming practices in all new code:
  - A class for anything with state and behaviour, such as an audio module, a store or a watcher. Keep
    its fields private, and give it a small public interface.
  - Extend the existing base classes (`AudioModule`, `DspModule`, `NoteModule`, `PolyModule`) rather than writing a
    module's plumbing again.
  - Each module (file) has one job and a clear interface of exports. Depend on interfaces and pure
    functions, not on another file's internals.
  - Keep the rules apart from what stores or shows them: pure logic in `core/`, sound in `audio/`,
    React in `ui/`.
  - Prefer proven design patterns over ad-hoc structure, and use the ones the code already has:
    - **Template method**: `AudioModule` runs the life cycle; a module overrides `onParam`, `tick`
      and `onPatched`.
    - **Registry**: `modules/index.ts` maps a type to its `ModuleSpec`. Add a type there (and its panel in `ui/panels/index.ts`) rather
      than switching on it elsewhere.
    - **Observer**: stores such as `ui/settings.ts` keep subscribers, read through
      `useSyncExternalStore`.
    - **Memento**: the undo history keeps snapshots of the Patch (`ui/useHistory.ts`).
    - **Strategy**: pass the varying part in as a function or object, as `JACK_TAPS` does for the
      tooltip.
    - **Facade**: `Engine.sync` hides the Web Audio graph behind one call.

    Name the pattern in a comment where it helps a reader. Don't add one where a plain function will
    do.
- **One feature per file, with a header comment.** Each file starts with a comment saying what it is
  for. `App.tsx` only wires features together.
- **JSDoc on every exported function, type and constant.** Comment logic that is not obvious, saying
  why, not what.
- **Share code instead of copying it.** Before writing a second copy of something, move it into a
  function both places call. For examples, see `ui/moduleTip.ts`, `ui/moduleChips.tsx`, and
  `ui/gestures.ts`, which holds the gesture timings shared by the rack and the cables.
- **Plain, user-facing English** in labels, tooltips and module docs: short sentences, no jargon
  without an explanation.
- **Settings** live in `ui/settings.ts`. Add a field there with its default and its tidy-up, and it
  survives a reload.
- **Storage keys** are `modsynth.<name>.v1`. Read them defensively, as old or broken data must not
  crash the app.
- **Built-in example instruments cannot be changed for good.** Saving one, or changing its description
  or category, waits until it is renamed. The same goes for the example songs. Whether something is an example is never told by its name, as a user may have one of the
  same name: ask `isBuiltin(patch)` (`presets/index.ts`) and `isExample(song)` (`songs/index.ts`), which go by `Patch.builtin` and `Song.example` (`core/origin.ts`).
  Rename with `withInfo` and `renameSong`, which make it the user's own, and give a track a built-in instrument with `asChosen` and its details. What is read from
  a file, a link or storage passes `toldInstrument` or `upToDate`, which mark what older versions did not. See decision 186.
- **README.** Update it for anything a user would notice: the feature list, and the keyboard and touch
  table.

## Known traps

- **Module ids repeat between tracks.** Ask the engine about a module with `inEngine(id)` in `App.tsx` or
  `actions.engineId(id)` in a panel, never with the module's own id.
- **Global CSS that is too general.** The styles in `src/styles/` are global (`index.css` imports them in order), and some rules match far more
  than they look:
  - `.tip span{display:block}` turns any span inside a tooltip into a block.
  - `.saveform div{display:flex}` turns any div inside a form into a flex row.
  - `.sub{margin:4px 0}` hits any element with the class `sub`.
  - `.lib button:not(.card):not(.close)` and `.tools :is(.pm-list,.pm-sub) button` restyle every button
    in dialogs and menus.

  Give new components a distinctive class prefix, and check the computed style in the browser when
  something looks off.
- **Circular imports between core modules.** A cycle makes a value `undefined` at load time: for
  example, `CABLE_COLORS is not iterable` broke nine test files. Keep shared constants in leaf files
  such as `core/cableColors.ts` and `core/categories.ts`.
- **Never keep what `getChannelData` gives.** Firefox empties those arrays (their length becomes 0) as soon as the buffer is played, while Chrome does not. Keep the `AudioBuffer` and ask it
  again each time, or work out what you need at once, as peaks.
- **Names that start with `use`.** The hooks lint rule treats any function named `useX` as a React
  hook. Do not use that prefix for plain helpers.
- **Keyboard shortcuts.** The rack's global key handler ignores events from inputs, textareas, selects,
  `[role=dialog]` and `.modmenu`. A dialog that needs Esc handles it itself.
- **Dialogs** are `.overlay > .lib[role=dialog][aria-modal=true] > header`.
  - Dragging the header moves any such dialog (`ui/dialogDrag.ts`).
  - `<ResizeGrip />` as the dialog's last child makes it resizable (`ui/dialogResize.tsx`).
  - `ui/tabs.tsx` gives a dialog tabs.
- **Touch.** What Shift, Ctrl or ⌘ does to a selection needs a way for fingers: ask `addsToSelection(e)` (`ui/selectMore.tsx`), which also counts the *Select* button in the main toolbar. Two fingers are `watchPinch` (`ui/pinch.ts`); a scroller that uses it has `touch-action:pan-x pan-y`. Small controls get a larger size, or a larger area around them, under `@media (any-pointer:coarse)`. See decision 134.
- **Toolbars.** Each is a `Toolbar` (`ui/toolbar.tsx`), which keeps to one line by the rule in `core/toolbarFit.ts` and moves the rest into its ⋯ menu (`ui/toolsMenu.tsx`).
  What is in them, in order, is listed in `core/toolbars.ts`, from which Settings makes its Toolbars tab (`ui/toolbarSettings.tsx`): a new tool goes there and in the `nodes` of its toolbar.
  A tool may be in the page twice, or out of sight: keep keys and other work that must happen once out of it (as `useSpacePlays`), and draw its menus over the page. See decision 80.
  What serves both views goes in the header in `App.tsx`, what only concerns the tracks in
  `ui/tracks/trackList.tsx`, and what only concerns the instrument in `ui/rackBar.tsx`. Menus need a `.tools` around them.
  The lists of a menu, with sub-menus and search, are `MenuLists` (`ui/menuLists.tsx`), which `DropMenu` and an entry of a context menu with a `child` (`ui/moduleMenu.tsx`) both draw.
  In every context menu (`ModuleMenu`) copying, cutting, pasting, duplicating, removing and selecting all come first, as one group: name such an entry as in `ui/menuOrder.ts`, and it goes there by itself.
  A `DropMenu` in a dialog needs `overPage`, or the dialog's edges cut it.
  What is added to a view is in the palette at its left: `ui/modulePalette.tsx` and `ui/instrumentPalette.tsx`, both
  on `ui/palette.tsx`, whose entries are menu entries; `ui/paletteRoom.ts` says when one lies over its view. A palette stays on screen, so a store it shows must call
  `savedChanged()` (`ui/savedChanges.ts`) after writing.
- **Tooltips.** Any element with `data-tip` (and optionally `data-tip-title`) gets the page's tooltip.
  Do not use `title` for this. A module list in a tooltip goes in `data-tip-mods` (see `tipModules`).
  - `ui/tipPlace.ts` says where a tooltip goes: never over the pointer, and cut only where all of it fits nowhere.
  - `data-tip-md` draws the text as Markdown, in a box that scrolls and that the pointer can use.
  - `data-tip-live` is a line kept current while the tooltip is open: the component goes on writing the attribute (`ui/songPlace.tsx`).
  - `data-tip-hold` opens the tooltip on a long press on a touch screen (`ui/holdTip.ts`).
  - The tooltip cannot show a tooltip over itself, so a control inside it uses `title`.
  - `data-tip-opens` says whose properties a click on the tooltip opens (`ui/properties/tipOpens.ts`): give it (`opens`) to every tooltip of an instrument, a song or a module. A control that itself opens properties has `TIP_PRESS`; for both the tooltip says so at its foot (`ui/properties/opensHint.tsx`). `openedBy` finds what it names, and `StoredDialogs` shows what is not open in the usual dialogs. Module properties are `ui/properties/moduleDialog.tsx` over `core/moduleFacts.ts`. See decision 153.
  - `tipAttrs` in `ui/menuLists.tsx` builds these attributes; `instrumentTip` in `ui/presetMenu.tsx`
    gives any instrument's tooltip, used by the menu entries and the toolbar's instrument name.
    `songTip` in `ui/songMenu.tsx` gives a song's, with its instruments in `data-tip-insts`
    (`ui/instrumentChips.tsx`).
  - In a tooltip the pointer can use (Markdown or instruments), a chip with `data-tip` opens a second,
    smaller tooltip beside it (`tipinner`), on hover or a tap.
- **Markdown.** Show user text with `Markdown`, or with `MarkdownBox` (a height limit, a scrollbar and
  a button to open it in `MarkdownDialog`), from `ui/markdown.tsx`. Never put user text into the page as
  HTML. See decision 13 in docs/decisions.md.

- **The Content Security Policy** of the built page (`tools/csp.ts`, decision 46) refuses anything it does not name. Something new the page
  loads (a worker from a file, a picture or font from a site) must be added to `CSP_DIRECTIVES`, or the built app refuses it; the dev server has
  no policy, so check the build.

## Checking a change in the browser

`.claude/launch.json` has two servers:
- `noise-kitchen` serves the built app on port 4174, so run `npm run build` first.
- `noise-kitchen-dev` runs the dev server on port 5173.

Without them, `npm run build` and then `npx vite preview` does the same.
- Wait for the rack to load before clicking.
- Audio starts only after a click or a key.
- The rack is restored from `localStorage`, so clear the `modsynth.*` keys to start fresh (and the database `modsynth-lists`, for what is saved by name), or load a
  preset from the Instrument menu.
