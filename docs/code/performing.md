# Launching clips, controllers and pads

What is played live, and the devices it is played from. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## The plan for launching clips

The plan for launching clips from a grid of scenes, also by the pads of a controller, is in [docs/clip-launching-plan.md](../clip-launching-plan.md): all its phases are built (see *Launching clips* below).

## Launching clips

- The grid of clips to launch is `Song.scenes` and `Track.slots` (`core/launchGrid.ts`), apart from the timeline: use `allClips` and `mapClips` (`core/slots.ts`) for whatever is about all clips a song holds, and `t.clips` for what plays along the song.
- What is launched is kept by `engine.transport.launcher` (`audio/launcher.ts`, rules in `core/launch.ts`), never in the song.
- What edits a clip of the grid works on `slotSong` and writes back with `changeInSlot` (`core/slotSong.ts`; in the UI `useClipHome` and `slotEdits`), so it needs not know of the grid: find a clip by its id with `slotPlace` where `placedClips` does not.
- `core/performed.ts` makes a performance, or an order of scenes, into clips on the timeline.
- `ui/launch/` is the grid, shown in the place of the timeline in `trackList.tsx` (`settings.launch`); a press on a place goes through `Recording.launch`, which records in an empty place of the armed track (`core/slotRecording.ts`), and the pads are `launchPads.tsx` over `core/launchPads.ts`.
- The assistant's operations are in `core/ai/sceneOps.ts`. See decisions 115 to 119.

## MIDI devices

- `ui/midiPorts.ts` is the only code that talks to Web MIDI (`useMidiInput` in `ui/midi.ts` listens).
- It gives each message with a `MidiDevice` (`core/midiDevices/`).
- Whatever is specific to a model goes in its subclass there, such as `miniLab3.ts`, and nowhere else.
- The pads play the track with a KIT (`ui/padInput.tsx`), and the keys the track on show where no panel hears them, as for TRACK IN (`ui/midiKeysInput.tsx`).
- The other controls of a known controller are carried out in `ui/controller/`, and `core/controllerKnobs.ts` says which knobs of an instrument it moves.
- `audio/midiClock.ts` sends the tempo.
- What a panel tells the user about a device's controls is in its class too (`MidiDevice.parts`), and the quick start is `ui/controller/quickStart.ts` with `midiStart.tsx` (Welcome) and `deviceOffer.tsx`.
- What a controller shows on its display and pads is written by its class (`display`, `padLight`) and decided by `ui/controller/useControllerScreen.ts`; it goes out through `MidiPorts.show`, only with full access (SysEx), which only `openFull` asks for.
- See decisions 29, 30 and 112, and [docs/midi-controller-plan.md](../midi-controller-plan.md).

## Knobs lit by a controller

- `ui/turnedKnobs.ts` knows which knobs of the rack a MIDI controller is turning.
- Whatever moves a knob for a controller goes through `KnobTurns.midi`, or `waits` while the control has yet to meet the knob, and these light it; `K`, `T` and the panel of a sub-patch show it as `data-turned`.
- The marks that stay on the knobs a known controller moves are `ui/controller/knobMarks.ts`, from the same `controllerKnobs` that the input uses.

## Drum rows and pads

- The plan for choosing which drums the drum editor shows, and which pads play them, is in [docs/drum-rows-plan.md](../drum-rows-plan.md): all its phases are built (decisions 169 to 173): choosing the rows (`Patch.drums`, `core/drumLayout.ts`, `ui/roll/drumPicker.tsx`, decision 169), and the drums that the pads play (`core/padMap.ts`, `audio/padPlayer.ts`, `ui/roll/drumPads.tsx`, `ui/usePads.ts`, decision 170).
- Know a pad by its place (`MidiDevice.padPlace`), and ask `drumOfPad` what it plays, never its note.
- The pads of a device the app does not know can be taught (`core/midiDevices/taughtPads.ts`, `ui/padPlaces.ts`, `ui/roll/teachPads.tsx`, decision 171).
- The list to choose from is `ui/roll/drumChoices.tsx`, for a kit and for new ones in Settings (`ui/newKitSettings.tsx`), and changes a layout by the `ChangeLayout` given to it.
- A new kit starts with `settings.newDrums`: whatever adds an instrument the user chose calls `withStartLayout` or gives it to `swapInstrument`.
- The assistant's operation is `core/ai/drumOps.ts` (decision 173).
