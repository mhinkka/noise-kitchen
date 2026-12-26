# Plan: a wavetable oscillator with an editor

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 22, 82, 83, 95 and 96.
Status: **all phases are built** (decisions 142 to 145). The user has yet to listen to the warps. The user asked for the plan after a comparison with other instruments, most of which have one.

A **wavetable** is a row of single waves, called frames here. The oscillator repeats one of them at the pitch of the note, and *Position* goes from the first to the last, blending those between. Moving Position while a note sounds is what makes these oscillators sound alive.

## What it should do

- A new module, **WAVE**, plays a wavetable, with Position moved by its knob, a cable, or a line along the song.
- It comes with a dozen tables. You can draw your own, build them from overtones, make one from a recording, or load a file made for another synth.
- The panel shows the wave as it sounds now, and *Edit…* opens the editor. Whatever is changed there is heard at once.
- It is as polyphonic as VCO, clean on high notes, and light enough for a song with several.
- Drawn tables travel in songs, instruments and links. Undo covers all of it, and songs made before are unchanged.

## What is there now

| There is | Where | What it means for this |
|---|---|---|
| A model *Table* in MACRO: eight fixed waves of 512 points | `audio/macroDsp.ts` | Stays as it is. It has no tables of your own and nothing against aliasing |
| Oscillators computed sample by sample, one processor for each voice | `audio/DspModule.ts`, `PolyModule.ts`, `vcoDsp.ts` | WAVE is one more. Settings go to a processor as messages, which can hold arrays too |
| Samples with names, categories, a window, Undo and backups | `audio/samples.ts`, `ui/samples/` | A loaded table is kept as a sample, so all of that is there |
| Reading and writing WAV files | `core/wavFile.ts` | Gets one more chunk to read |
| Finding pitch, and which frequencies are in a sound | `core/analysis/pitch.ts`, `fft.ts` | Cuts a recording into waves. `Spectrum` tells strengths only: a transform with phases, and back, is new |
| Lines of points with jumps, thinned to those that matter | `core/takeLines.ts` | The same idea for a drawn wave. Share the thinning rather than copy it |
| Work in a worker | `audio/workerRunner.ts` | Prepares tables without holding up the page |

## Decisions

### 1. A module of its own, called WAVE

Not more knobs on VCO, whose four waves are made another way, nor another model of MACRO, whose three knobs mean something else in each model.

| | First version | Later (phase 4) |
|---|---|---|
| Knobs | Freq, Fine, Position, Pos CV, FM amt | Warp, Warp CV, Unison, Detune |
| Buttons | the table, *Edit…*, *Smooth* or *Steps* between frames | the kind of warp |
| Inputs | V/Oct, FM, Pos | Warp, Sync |
| Outputs | Out | Out 2, for a wide sound |

Leave room on the panel for the later ones, so that patches keep their look. It is `poly` and `rests`, as VCO is.

### 2. A table is either drawn, or a sample

`ModuleState.wave` (`core/wavetable.ts`, new) holds one of:

- **`built`**: the id of a table that comes with the app. These are made by code, so there is no licence to mind and nothing to download.
- **`frames`**: up to 16 drawn frames, each either **points** joined by straight lines (two at one place make a jump, so a perfect square takes four), or **overtones**: the strengths of up to 64, with their phases where they matter.
- **`sample`**: the id of a loaded table, with the length of its frames.

Drawn frames are small enough for links and Undo. A loaded table is up to 256 frames of 2048 numbers, which is a megabyte as a file: too much for `localStorage` or an undo step, and exactly what the sample store is for.

`samplesOf` tells of the sample, so files, backups, freezing and the question before deleting need nothing special. A link cannot carry a loaded table, as it cannot carry other samples; the share dialog must say so as it does for those.

**Instead of:** keeping every table as numbers. A song with five tables would no longer fit in the browser's storage.

### 3. Clean at every pitch

- Every frame is prepared once for each octave, with only the overtones that fit. That is the usual way, and the higher octaves need fewer points, so all of them take less than four times the room of the first.
- The processor reads the right one with interpolation, and goes over gradually where a glide crosses from one octave to the next, so that the brightness does not jump.
- `core/wavetableBands.ts` (new) does this with a transform and back. It runs in a worker for loaded tables; drawn ones are quick enough to do at once.
- Position is smoothed over a few milliseconds, so that a knob or a line makes no steps.

### 4. The voices share one table

With up to 256 frames a prepared table takes about 8 MB (built: 30 kB a frame). Eight voices each holding a copy would take 60 MB for one module. All processors of one audio context run in the same place, so the table goes there once, under a key made of its contents, and each voice reads it. It is let go when the last voice that uses it is gone.

This was tried first, and works in Chromium and Firefox; Safari is still to be tried. If it fails somewhere, loaded tables are kept to 64 frames there.

### 5. The editor is a dialog

*Edit…*, or a double-click on the wave, opens it. It can be moved and resized as others can, so that the rack stays in sight.

- **On top**, all frames one behind the other, with the one that sounds now lit.
- **In the middle**, the chosen frame, large, in two tabs:
  - *Draw*: drag to draw freely, or choose *Lines* to place points. *Snap* holds to a grid.
  - *Overtones*: a bar for each, to drag up and down or paint across.
- **Below**, the row of frames: add, duplicate, remove, drag to another place. *Fill between* makes the frames between two chosen ones.
- **Start from**: sine, triangle, saw, square, pulse, or any table of the app.
- **Tidy**: *Even volume*, *Smooth*, *Turn round*, *Move sideways*.
- The keys at the bottom and the computer keyboard play the module itself, through the song's output (decision 95).

Changing a table of the app makes a drawn copy; the original stays. One stroke is one undo step, labelled in the user's words.

Two frames whose overtones start at different moments cancel each other half-way between them. So *Overtones* and *From a recording* line them up; what is drawn is left as drawn, with *Line up* under *Tidy*.

### 6. From a recording, and from files

- **From a recording:** choose a sample. The app finds its pitch, cuts out single waves along it, lines them up and makes them equally long. You choose the stretch, and how many frames. Speech, a guitar string or a hummed vowel works; noise and chords do not, and the dialog says so when no pitch is found.
- **WAV files made for other synths** are commonly frames of 2048 numbers, one after another. A chunk named `clm ` often tells the length. I found no official description of it, only what users worked out, so it is a hint: the dialog shows the length it guessed, and it can be changed to 256, 512, 1024 or 2048.
- **Export** writes such a file, with the chunk.
- A loaded table can be played as it is. To change it, *Make it drawable* keeps up to 16 frames spread along it, as overtones. It says that fine detail is lost.
- No files of others come with the app. Whether a table you load may be shared is up to its maker, as for samples.

### 7. Warps and unison come last

- **Warps** bend the wave as it is read: *Bend* (towards one side), *Squeeze* (as pulse width), *Mirror*, *Sync* (the tearing sound, without a second oscillator) and *Quantize* (fewer steps).
- They bring back overtones that were left out, so the sound can become harsh on high notes. The processor reads a duller octave as the warp grows, and works at twice the rate where that is not enough: listen and measure.
- **Unison** plays up to five copies, slightly out of tune, spread over Out and Out 2. A cable of voices has no left and right, so both outputs are needed for stereo. It costs nearly as many times more.

## Using it

| To | With a mouse and keys | By touch |
|---|---|---|
| Choose a table | The button with its name: a menu with search | The same |
| Move along it | Turn *Position*, or drag up and down on the wave | The same |
| Edit | *Edit…*, or double-click the wave | *Edit…* |
| Draw | Drag across the wave | The same |
| Set an overtone | Drag its bar; double-click clears it | Drag its bar |
| Move a frame | Drag it in the row, or Alt + ← → | Hold and drag |
| Load a file | Drop it on the module, or *From a file…* | *From a file…* |

## The code

- `core/wavetable.ts`: the model, `sanitizeWave`, and changing frames. `core/wavetableBands.ts`: preparing. `core/wavetableFrom.ts`: from a recording. `core/wavetables/`: the tables of the app. All pure, with tests.
- `core/analysis/fft.ts`: the transform inside `Spectrum` becomes a function that both use, with its way back.
- `audio/waveDsp.ts`: the processor. It must be self-contained, as every `Dsp`. `audio/tableBank.ts`: prepares, shares and lets go. A render waits for a table through `host.track`.
- `modules/wave.ts`, `ui/panels/wave.tsx`, and `ui/wavetable/` for the editor, one file for each part. Class names start with `wt-`, as `.wave` is taken.
- `core/patch.ts` keeps the field through `sanitizeWave`; `compactPatch`, module presets, libraries and the clipboard are checked with one test that puts a drawn table through all of them.
- Position follows lines and MIDI knobs without more work. Add it to `BEST` in `core/controllerKnobs.ts`.

## The assistant

It cannot draw by ear, but it knows overtones. `setWave` in `edit_instrument` chooses a table, or gives frames as overtones or as one of the simple shapes. The tool that describes an instrument tells what the table holds, in words. `analyze_sound` measures the result. Each phase updates the tool's description and adds a case to [ai-eval.md](ai-eval.md).

## Phases

Each can be used by itself, and ends with tests, the README, a record in decisions.md, the check in Firefox, both builds and the artifact.

1. **The module** (built). The shared table, the clean sound, a dozen tables, Position, the wave on the panel, and four or five example instruments: a moving pad, a bass, a vowel lead, bells. The user listens before phase 2.
2. **The editor.** Drawing, overtones, the row of frames, tidying, and the assistant's operation.
3. **From recordings and files.** Loading, cutting, exporting, dropping a file.
4. **Warps, sync and unison.** With a trial to listen to first.

After phase 2 it is a complete instrument. Phases 3 and 4 can come in either order.

## How we know it works

- **Clean:** a saw played from C1 to C8 has nothing above −70 dB that is not an overtone of it. Tested for the processor by itself.
- **In tune:** within 1 cent over the same range.
- **Smooth:** Position moved from end to end, and a glide over four octaves, make no jump louder than the wave's own.
- **Light:** a voice costs at most twice one of VCO, measured in the browser. Phase 4 is allowed more, and the README says how much.
- **Whole:** a drawn table survives a file, a link, a backup, Undo, a sub-patch and a frozen track.

## Risks

| Risk | What to do |
|---|---|
| Sharing one table between voices works differently in a browser | Try it before anything else; the way back is in decision 4 |
| Preparing a loaded table takes long on a tablet | In a worker, and the old table plays until the new one is there |
| Changing a table while it sounds clicks | Go over from the old to the new in about 10 ms |
| Drawing sends a new table many times a second | Prepare only the frame that changed, once for each redraw |
| The editor is too much for a small screen | One tab at a time, and the row of frames scrolls sideways |
| An older version opens such a song | It shows a placeholder in its place, as for any module it does not know, and the rest plays |

## Left out

- **Reading files of one synth only**, such as Surge's `.wt` or presets of Serum. Their WAV files cover most tables.
- **A picture or a formula as a table.** SCRIPT covers formulas, and pictures could be added to phase 3 if wanted.
- **MPE.** It concerns all oscillators and needs a plan of its own. Position would be the natural place for its third direction.
- **Changing MACRO's *Table* model.** Songs use it as it sounds now.
