# Analysing sound and rebuilding songs

What is measured and heard in recordings. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Seeing and measuring sound

- The plan for seeing and measuring sound (a spectrogram, pitch, and a tool with which the assistant analyses samples) is in [docs/analysis-plan.md](../analysis-plan.md): its phases 1 to 5 are built; the 6th, a picture for Claude, only if needed.
- `core/analysis/` holds the rules (the FFT, `spectrogram`, `pitchOf`, `soundFacts`), `audio/soundAnalysis.ts` runs them in a worker, `ui/analysis/` is the Analyse window, opened with the action `analyse(subject)`, and SPECTRUM shows the same live (decisions 91 and 93).
- The assistant's tool is `analyze_sound` (`core/ai/analysisTool.ts`, run by `ai/soundAnalyst.ts`, decision 92), which can also play one test note on a track's instrument, or on two to compare them (decision 151); how the song plays a sample is told by `core/ai/playedAt.ts` (decision 152), and its operations on samples are in `core/ai/sampleOps.ts` (decision 94).
- Anything new to measure goes in `soundFacts`.
- The melody of a recording is found by `melodyOf` (`core/analysis/melody.ts`), put on the beats by `core/melodyBeats.ts`, and written by the menu of a recording (`ui/tracks/melodyFromTake.ts`) and by the assistant's `addMelody` (`core/ai/melodyOps.ts`, decision 99).

## Rebuilding a recorded song as tracks

- The plan for rebuilding a recorded song as tracks (its tempo, chords, drums and bass, with our own code only: no models or new libraries) is in [docs/rebuild-plan.md](../rebuild-plan.md): all its phases are built: how alike two sounds are (`core/analysis/likeness.ts`, decision 158), and the tempo, bars, key and chords of a recording (`core/analysis/musicHeard.ts` over `course.ts`, `beats.ts` and `chordsHeard.ts`, kept by `soundAnalysis.musicOf`; `core/heardSong.ts` makes the song fit it, asked for in `ui/tracks/tempoDialog.tsx` and by the assistant's `useHeard`, `core/ai/heardOps.ts`; decision 159), and its drums and bass as notes (`drumsHeard.ts` finds the hits in a worker, `bassHeard.ts` the bass line in the course, `partsHeard.ts` says what of them counts; written by `notesFromTake.ts` in `ui/tracks/` with `core/heardTrack.ts`, as the melody is, and by the assistant's `addPart`; decision 160).
- *Rebuild as tracks…* (`ui/tracks/rebuildDialog.tsx`, sharing `heardForm.tsx` with the tempo dialog) makes a group of tracks of all that was heard by `core/rebuilt.ts`, with the rhythm of the chords (`rhythmHeard.ts`), the lead where one stands out (`leadHeard.ts`) and the sections (`formHeard.ts`), all read on the sixteenths of `beatSlots.ts`; the assistant has `rebuild` for it, and goes on with its passes for `ImprovedFile` `recording` (decision 161).
- Open the dialog with `onRebuild`, which App carries out.
- Its parts can be played by sounds cut out of the recording where they stand alone (`core/analysis/aloneHeard.ts`, loops by `steadyLoop.ts`, made into a MULTI by `core/recordedSounds.ts`, listed by `ui/tracks/recordedSounds.tsx`, decision 166); its bench is `tools/aloneTrial/`.
- Before and after changing how music is heard, run the bench: `npx vite build --config tools/heardTrial/vite.config.ts` after the app, then open `dist/heard-trial.html` (with `?part=1/4` and so on in four pages it takes a minute).
