# Noise Kitchen: guide for coding agents

A modular synthesizer and music studio in the browser, in the spirit of VCV Rack: each track of a song plays modules on a rack, patched with cables.
It is a single-page app in React 18 and strict TypeScript, built with Vite into one HTML file
(`vite-plugin-singlefile`) and published on GitHub Pages. There is no server, and everything the user
keeps lives in the browser: `localStorage`, and IndexedDB for what is large (see [storage and files](docs/code/storage-and-files.md)). The README is the user guide; this file covers how the code works.
Step-by-step instructions for common changes are in [docs/recipes.md](docs/recipes.md).
Why some things are the way they are is in [docs/decisions.md](docs/decisions.md): read the record
before "simplifying" audio restarts, gates, the Patch fields or `sanitize`.
How each part of the app works is in the files of `docs/code/`: **read the ones for the part you change, before changing it** (see *Where to read about what* below).
What a user can do is in the README, which is also what the assistant in the app reads.

## Where to read about what

| Before you change | Read |
|---|---|
| The assistant: its tools, prompt, panel, passes over files | [docs/code/assistant.md](docs/code/assistant.md) |
| The timeline, clips, the piano roll, copying and pasting, knob lines (automation) | [docs/code/timeline-and-editors.md](docs/code/timeline-and-editors.md) |
| Tempo, bars, swing, keys, chords, sections, lanes, or anything that counts beats | [docs/code/song-structure.md](docs/code/song-structure.md) |
| Audio clips and their editor, stretching, recording, the metronome | [docs/code/recordings.md](docs/code/recordings.md) |
| Samples, MULTI, wavetables, tracker files, original instruments | [docs/code/samples-and-instruments.md](docs/code/samples-and-instruments.md) |
| Analysing sound, melody and hits in recordings, rebuilding a song | [docs/code/analysis-and-rebuilding.md](docs/code/analysis-and-rebuilding.md) |
| Effect tracks, ducking, groups, the mixer, levels, frozen tracks | [docs/code/mixing.md](docs/code/mixing.md) |
| Launching clips, MIDI devices, pads and drum rows | [docs/code/performing.md](docs/code/performing.md) |
| What is saved, backups, undo over a reload, offline, sharing, exports, MIDI files, links | [docs/code/storage-and-files.md](docs/code/storage-and-files.md) |
| Themes, sizes, toolbars, tooltips, lyrics and Present, Welcome | [docs/code/views.md](docs/code/views.md) |
| Memory, audio contexts, the CPU meter, resting voices | [docs/code/memory-and-load.md](docs/code/memory-and-load.md) |

The plans the features were built from are `docs/*-plan.md`, each linked from the file above that covers it. All are built, except for a few phases marked there as open or only if needed.

**Keep this file short,** as it is read at the start of every session. How a feature works goes in its file in `docs/code/`, why it is so in a decision record, and here only a rule that people break who did not know of it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type check, then build `dist/index.html` (the whole app in one file) |
| `npm run build:artifact` | The same into `dist-artifact/index.html` for the claude.ai artifact, without the page's own security policy (decision 55): update the artifact from this file |
| `npm test` | Vitest, all of about 2500 tests, in some twelve seconds |
| `npm run test:changed` | Only the tests that what is not committed can break (`tools/tests/`), often in a few seconds: use it while working. `-- main~3` also counts what was committed since then |
| `npm run check:changed` | Type check, and those tests |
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

**Tests:** they run in two groups (`vitest.config.ts`, decision 97). Files that only call pure functions share the code each worker has loaded, so they must leave nothing behind in it;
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

Gates and triggers are not audio signals in this app. A gate output calls `sendGate`, the engine hands
it to the connected `gateInput` handlers with an exact time, and a 25 ms module clock (`tick`,
`scanGates`) schedules what comes next. A module that must know a pitch before it sounds, as ARP does, asks `host.sourceVolts`,
which modules that schedule notes or pass pitches on answer in `plannedVolts` (decisions 35 and 83). Audio and CV travel through Web Audio nodes.

## Rules that hold everywhere

Code far from a feature can break it. These are the rules most easily broken; the files linked say more.

- **Time.** Never multiply beats by `bpm`, nor count bars by `beatsPerBar`: ask `core/songTime.ts` and `core/bars.ts`. For the key somewhere ask `keyAt`, not `song.key` ([song structure](docs/code/song-structure.md)).
- **Notes.** Never read `clip.notes` to play, show, export or edit: ask `trackNotes`, `notesStarting` or `heardClip`, as a clip may follow the chords. Measure into a recording by `paceOf`, and ask `firstSound` where it starts ([recordings](docs/code/recordings.md)).
- **All clips.** For what is about every clip a song holds use `allClips` and `mapClips`, as some are in the grid to launch ([performing](docs/code/performing.md)). What moves or copies clips calls `linesCarried`, and gives copies `freshLinks()` ([timeline](docs/code/timeline-and-editors.md)).
- **Tracks.** Ask `isOn(s, t)`, not `t.off`, and `isFrozen`, not `t.frozen`. Never take `s.tracks[i + 1]` for a track just added: ask `addedTrack` ([mixing](docs/code/mixing.md)).
- **Lines.** Whatever takes an instrument or a module out of a song calls `withoutLines` or `moduleWithoutLines`, and whatever changes a knob for the user's hand calls `turning` first ([timeline](docs/code/timeline-and-editors.md)).
- **New fields** of a song, track or clip must be kept by `sanitizeSong`, those of a Patch by `sanitize` and `compact`. What changes how an instrument plays must be in `frozenPart`, and a new place for a sample in `sampleHolders.ts`.
- **Storage.** A list that can grow large goes in `savedLists`, and a new `KeptValues` database in `backups`. Delete what is saved with `deleteSaved` ([storage](docs/code/storage-and-files.md)).
- **Audio contexts** are dear, above all on an iPad: never render once for each track, never open another `AudioContext` to let the user hear something, and let a processor end by returning false from `process` ([memory](docs/code/memory-and-load.md), decisions 184, 187 and 188).
- **Colours.** Never write one out: use `var(--…)`, or `colors()` on a canvas ([views](docs/code/views.md)).
- **The assistant** is never called Claude in what the user sees, shows nothing in the main view before it is enabled, and its key is never written anywhere ([assistant](docs/code/assistant.md)). After changing an operation or a view, see whether it has to know.
- **Guides.** Changing a control or a shortcut of a view changes its guide in `core/viewGuides/` too ([views](docs/code/views.md)).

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
  - The help window is none: it floats and blocks nothing (decision 230).
- **Touch.** What Shift, Ctrl or ⌘ does to a selection needs a way for fingers: ask `addsToSelection(e)` (`ui/selectMore.tsx`), which also counts the *Select* button in the main toolbar. Two fingers are `watchPinch` (`ui/pinch.ts`); a scroller that uses it has `touch-action:pan-x pan-y`. Small controls get a larger size, or a larger area around them, under `@media (any-pointer:coarse)`. See decision 134.
- **Toolbars and tooltips.** Tools are listed in `core/toolbars.ts`, and tooltips are `data-tip`, never `title`. Both have traps of their own: read [views](docs/code/views.md) first.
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
