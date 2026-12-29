# Memory and load

Keeping the app light enough for a tablet. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Memory

- iPads close a page that takes too much.
- A processor ends only when told so (`processorCode` in `audio/DspModule.ts`): any new AudioWorklet processor must return false from `process` once its module is gone, and code loaded by a blob address has the address revoked.
- What makes a song anew goes through `shared(before, after)` (`core/shared.ts`), so that the undo steps share what did not change.
- Rendering offline costs a context with a thread of its own: time the load only after `loadTiming.ready()` (`ui/loadTiming.ts`). See decision 184.

## CPU meter

Its Sound figure is worked out, as browsers do not tell it: `ui/useSoundLoad.ts` times the song with all voices sounding and with all resting (`measureLoadRange`), and the voices awake (`engine.awake()`) say where between the two it is now (`core/soundLoad.ts`). See decision 66.

What each track takes is timed apart, once for each shape of its instrument (`ui/useTrackLoads.ts`): `App.tsx` asks for it once, and gives it to the meter's list and to the toolbar of the rack (`TrackLoad`).

## Resting voices

Voices of polyphonic modules that nobody can hear are not computed (`core/voiceRest.ts`, `audio/voiceRest.ts`). See decision 22 before marking a module `rests`.
