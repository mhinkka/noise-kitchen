# Samples, wavetables and instruments

What instruments play from, tracker files, and where an instrument came from. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Samples

- All that plays a sample names it by its id (`core/sampleId.ts`); its name and category are kept with it in `audio/samples.ts`.
- The samples window is `ui/samples/` (`samplesDialog.tsx` lays it out, rules in `core/sampleList.ts`).
- The fields for a sample's name and category are `sampleNaming.tsx`, shared by that window and *Sample properties* (`sampleDialog.tsx`). *Delete unused…* leaves samples in a category alone (`looseUnusedOf`).
- Change stored samples only through `SampleEdits` there, so that Undo covers it, ask `samplesOf` (`core/multi.ts`) which samples a module plays, and add any new place that can hold a sample to `sampleHolders.ts`.
- A module that plays samples overrides `samplesChanged`. See decision 82.
- To let the user hear one in a dialog use `ui/samples/samplePreview.ts`, which plays through the song's own output: never open another `AudioContext` for it (decision 95).
- Clips whose notes a MULTI plays can be drawn as the waves of its samples (`core/noteWave.ts`, `ui/tracks/clipNotes.tsx`, decision 131) where the user chose that (`Clip.waves`, `core/clipLook.ts`), and its panel shows the wave of what plays by `ui/multi/shownZone.ts`.
- MULTI keeps its zones and envelopes in `ModuleState.multi` (`core/multi.ts`, `core/envelope.ts`; sound in `audio/multiAudio.ts`, panel in `ui/multi/`).
- WAV files are read and written by `core/wavFile.ts`, loops the browser cannot play exactly are written out by `core/loopSound.ts`. See decision 83.

## The sounds of KIT

- `ModuleState.kit` (`core/kitSounds.ts`) says which drums sound otherwise than usual: with the sound of another drum or a sample, or their own tuning, decay, volume and place. `KitDsp.strike` follows it. See decision 233.
- Samples of a kit are copied for the audio thread by `audio/drumSamples.ts`, and all kits there share one copy of each. `KitAudio` makes its processor only once its samples are there, so that they go in with its making: keep it so, or the first hits of a song rendered to a file go missing. See decision 234.
- An instrument put on a drum is recorded: `audio/drumRecorder.ts` by the rules of `core/drumRecording.ts`. `DrumSound.made` says what of, and `KitDsp` plays such a sample louder, as it went through an AUDIO already. See decision 235.
- What a drum is called depends on the samples in this browser, so the UI asks `useShownKit` or `useKitOf` (`ui/kit/drumNames.ts`), not `drumName`.
- They are chosen in `ui/kit/drumSounds.tsx`, opened by the cog on the panel, in the order of the pads, by kind and then by name (`core/drumKinds.ts`). A drum name gets its MIDI number as a tooltip from `drumNameTip`. The note that a drum is heard at comes from `ui/kit/drumPitch.ts`; one typed in the box of its Tune knob may tune it by a part of a semitone, as the kit's own drums lie between notes.
- A drum is called by the sound it has: ask `soundName`, or `useDrumNames` below the drum editor, not `drumName`, where a kit is shown.
- The plan is [docs/drum-sounds-plan.md](../drum-sounds-plan.md): phase 1 is built. Samples, instruments and the assistant are not.

## Tracker modules, MULTI and matching a sound

- The plan for managing samples (its phase 0) and opening tracker modules (MOD, XM and S3M) is in [docs/tracker-plan.md](../tracker-plan.md): all its phases are built: managing samples (decision 82), MULTI, which plays an instrument of several samples (decision 83), opening MOD (decision 84), XM (decision 87) and S3M files (decision 89), and the assistant reading and modifying them (decision 88).
- The user has listened to such files, and they sound good.
- The knobs of an instrument are matched to a recorded note by trying them (its phase 5, decision 162): `matched` in `core/soundMatch.ts` over `core/knobSearch.ts`, played by `audio/soundMatcher.ts`, asked for in `ui/match/` and by the assistant's `match_sound` (`core/ai/matchTool.ts`, `ai/instrumentMatcher.ts`); its bench is `tools/matchTrial/`.
- *Where it stands* in that plan says what is open.

## Opening tracker files

- `core/tracker/` reads a file into a `TrackerModule` (`readTracker.ts`, `readMod.ts`, `readXm.ts`, `readS3m.ts`), plays it through tick by tick without a sound (`play.ts`, whose channels are `channel.ts` and, for FastTracker 2 and Scream Tracker 3, `xmChannel.ts` and `s3mChannel.ts`, which makes its letters into the effects of the others; `periods.ts` counts pitch), and makes a song of what was heard (`timing.ts`, `trackerSong.ts`, `instrument.ts`).
- No effect is translated by itself: add one to the channel.
- What MULTI does as it plays, envelopes and the fade after them, is not in the notes.
- `ui/trackerImport/` is the dialog and keeps the samples; `useMidiImport.ts` tells which kind a file is.
- Tests write their own files with `tests/trackerBytes.ts`; put nobody's modules in the repository. See decisions 84, 87 and 89.
- The choice to have the assistant modify a file is `useImprovement` and `ImproveChoice` (`ui/midiImport/improveChoice.tsx`) in both dialogs, and `ImproveBrief.file` says which passes it gets (decision 88).

## Wavetables

- The plan for a wavetable oscillator with an editor is in [docs/wavetable-plan.md](../wavetable-plan.md): all its phases are built (decisions 142 to 145).
- `ModuleState.wave` (`core/wavetable.ts`) says which table, `core/wavetableBands.ts` prepares it for every octave, those of the app are in `core/wavetables/`, `audio/waveDsp.ts` plays it, and `audio/tableBank.ts` sees that the voices share one copy.
- A table may also be drawn (`core/waveFrame.ts` a frame, `core/waveEdits.ts` what the editor does to it) or a file kept as a sample (`core/wavetableFrom.ts`, prepared by `audio/loadedTables.ts`): ask `tableNow`, or `useTable` in a view, never `preparedWave` for any table.
- Its panel and editor are `ui/wavetable/`.
- The warps are in the processor and, for the picture, in `core/waveWarp.ts`: change both.
- To hear a change of them, `tools/warpTrial/` is built after the app into `dist/warp-trial.html`.
- The keyboard drawn in KEYS and the editor is `ui/pianoKeys.tsx`, and a row of buttons for the modes of a module `ui/modeButtons.tsx`.

## Original instruments

`core/originalInstrument.ts` pairs the modules of a track's instrument with those of what it was made from, and `Originals` (`ui/originals.ts`) finds that: the copy in the saved or example song, the instrument saved in this browser, or the built-in one. *Reload instrument* goes back to it, and `PanelCtx.was` has the module as it was there, for the orange marks on knobs. See decision 113.

## From the song without a cable

- `core/songFeeds.ts` says what each module gets from its track and the song (notes, tempo, chords, the sound of other tracks), and `ui/songFeed.tsx` marks it on the panels and jacks.
- A module with a `SongFollower` needs `inTime` in its definition.
- What comes that way is told as voltages by `AudioModule.fed` (`audio/fedSignal.ts`), which light the inputs concerned; a module without such inputs shows them in `ui/virtualJacks.tsx`. See decision 163.
