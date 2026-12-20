# Handoff: tracks and a timeline (DAW support)

This is a plan for a coding agent picking up the next large feature of Noise Kitchen: tracks, a timeline,
and a view of the tracks beside the existing instrument rack. Read [AGENTS.md](../AGENTS.md) first for the
layout, the data model and the conventions; [decisions.md](decisions.md) for what must not be
"simplified"; and [recipes.md](recipes.md) for how modules, settings, dialogs and stores are added.

Status: **not started**. Nothing below exists in the code yet unless a phase says it is done.

## What the user asked for

> I'm planning to bring DAW functionalities. I want to be able to:
> - Have any number of tracks.
> - Each track represents a timeline of sounds created by one instrument (instruments we already have).
> - User interface should have two separate views: tracks and instruments.
>   - Instruments is what we have already.
>   - Tracks we need to implement next.
>   - The user interface should allow also selecting an instrument to a track and see the instrument view
>     for the instrument assigned for the track at the same time. The UI should allow seamlessly control
>     the sizes of track and instrument views.

An "instrument" here is what the app already has: one rack, that is one `Patch` (`src/core/types.ts`),
with its name, description and category inside it.

## Decisions still open

These were proposed to the user but not answered yet. **Ask the user before starting phase 1**, offering the
recommended option first. The plan below assumes the recommendations.

| # | Question | Recommended | Alternative |
|---|---|---|---|
| 1 | How do a track's notes reach its instrument? | A new module, **TRACK IN**, with V/Oct, Gate, Velocity and poly outputs like KEYS and MIDI-CV. The instrument stays a normal patch, and the user sees where its notes come from. | Drive KEYS / MIDI-CV behind the scenes. |
| 2 | Does a track own its instrument, or link to a shared one? | **Owns a copy.** Start it from a preset or a saved instrument; save it back as one. Undo, files and links stay simple. | Link to a saved instrument by name. |
| 3 | What do clips hold at first? | **Notes only** (MIDI-like). Audio clips later. | Notes and audio from the start. |
| 4 | Do the instruments' own sequencers follow the song tempo? | **Yes, by default**, through Clock and Run outputs on the transport and the TRACK IN module. | Each instrument keeps its own tempo. |

## How the code works today (what the plan builds on)

- **One rack, one Patch.** `App.tsx` holds the rack's Patch in an undo history (`ui/useHistory.ts`,
  snapshots; `change`, `begin` + `set`). Every new Patch goes to `engine.sync(enginePatch(root))`.
- **The engine** (`audio/Engine.ts`) compares each Patch with the last one by module id. It creates
  `AudioModule`s, passing **itself** as their `AudioHost` (`new Voice(this, id, params)`). It connects
  cables and pushes knob changes to `onParam`.
- **The AUDIO module** writes to `host.speakers` (`modules/audio.tsx`). The engine's `speakers` is its
  limiter, in front of the real output.
- **Sub-patches** are opened up for the engine by `flatten` (`core/subpatch.ts`). It names every inner
  module `"subId/innerId"`, so inner ids never clash with the rack's own. `enginePatch` in
  `core/bypass.ts` also takes out bypassed modules and placeholders.
- **The sub-patch view** (`ui/useSubView.ts`, `core/subPath.ts` `SubPath`, `mapLevels`) shows and edits a
  patch nested inside the root, through the root's undo history. This is the model for editing a track's
  instrument inside a song.
- **Notes in:** KEYS (`modules/keys.tsx`) listens to the computer keyboard with window `keydown` and
  `keyup` listeners, and has `noteOn` / `noteOff`. MIDI-CV (`modules/midicv.tsx`) reads Web MIDI.
- **Gates are events, not audio** (decision 6): `sendGate` with an exact time, `gateInput` handlers, and a
  25 ms module clock (`tick`, `scanGates`) for scheduling ahead.
- **Offline rendering** (`audio/offline.ts`, `renderPatch(patch, seconds, options)`) plays a patch into an
  OfflineAudioContext; Export audio uses it.
- **Storage** is `localStorage` under `modsynth.<name>.v1` (the rack is `modsynth.patch.v1`). Everything
  read back goes through `sanitize` (`core/patch.ts`, decision 8).
- **Layout:** `App.tsx` (about 960 lines) is wiring only. The toolbar, the rack and its cables
  (`ui/cables.tsx`), the patching guide (`ui/patchingGuide.tsx`) and the dialogs are rendered there.

## The plan

Build phases 1, 2 and 4 together first, usable with a **single track**: they are the riskiest part and
the foundation. Ship nothing to the user that loses their current rack.

### Phase 1: the Song model (`src/core/song.ts`)

```ts
interface Song  { tracks: Track[]; bpm: number; beatsPerBar: number; loop?: { start: number; end: number }; name?: string }
interface Track { id: string; name: string; color: string; instrument: Patch; clips: Clip[]; vol: number; pan: number; mute?: boolean; solo?: boolean }
interface Clip  { id: string; start: number; length: number; notes: Note[] }   // positions in beats
interface Note  { pitch: number; start: number; length: number; vel: number }  // pitch as MIDI note number
```

- Pure rules only (no React, no Web Audio): make a song from a Patch, add, remove, reorder and rename
  tracks, add and move clips, and `sanitizeSong` (sanitizing each track's instrument with `sanitize`,
  dropping bad clips and notes, clamping numbers).
- **Migration:** today's rack becomes track 1 of a new song. Read `modsynth.patch.v1` once if
  `modsynth.song.v1` is missing. Never delete the old key in the same release.
- **Engine patch:** `songEnginePatch(song)` puts every track's `enginePatch(instrument)` into one Patch,
  naming modules `"trackId:moduleId"`. Use a separator that `flatten`'s `/` cannot produce, so ids stay
  unique and stable: the engine keeps a module's sound state only while its id stays the same.
- Tests in `tests/core/song.test.ts`: migration, sanitizing, unique ids, and that a song with one track
  plays the same modules as today's rack.

### Phase 2: many instruments at once, each into its own track

- One engine and one AudioContext for all tracks. Sync it with `songEnginePatch`.
- **A channel strip per track** (`audio/trackBus.ts`): volume, pan, mute and solo, into a master bus,
  into the limiter. An instrument's AUDIO module must reach its track's strip, not the limiter:
  give the modules of track T a host whose `speakers` is T's strip input. Since the engine passes
  itself as host today, add a small `AudioHost` wrapper per track that forwards everything else to the
  engine. AUDIO needs no change.
- **TRACK IN module** (`modules/trackIn.tsx`, if decision 1 is accepted): outputs V/Oct, Gate, Velocity,
  and poly pitch and gate like KEYS. Follow the "Add a module" recipe. The transport (phase 3) calls it
  with notes at exact times.
- **Keyboard and MIDI** go only to the selected track's instrument (or the record-armed one). Today every
  KEYS module listens to the window, so with several tracks they would all play: gate KEYS's listeners on
  "this module's track is selected".
- **CPU:** every track runs all the time. Show load per track (the load meter can already list modules),
  and let a track be switched off (its modules left out of the engine patch).

### Phase 3: transport and scheduling (`audio/transport.ts`)

- A class that keeps play, stop, loop, tempo and the playhead in beats. Schedule notes from the clips
  ahead of time on the 25 ms module clock, at exact AudioContext times. Do not use `setTimeout` for
  timing (decision 6).
- Clock and Run outputs, through TRACK IN or a TRANSPORT module, so SEQ, CLOCK and the drum modules can
  follow the song tempo (decision 4).
- Stopping sends note-off to every voice that is on.
- Tests: scheduling math (which notes fall in a window, loop wrap-around, tempo changes) as pure code
  in `core/`, without Web Audio.

### Phase 4: the split view (`ui/splitView.tsx`)

- Tracks above, the selected track's Instrument below, with a draggable divider between them
  (pointer and touch, keyboard arrows on the divider, `role="separator"` with `aria-valuenow`).
- Three modes: Tracks only, Instrument only, Split. Double-clicking the divider switches between Split
  and the last single view.
- Keep the mode and the divider position in `ui/settings.ts` (a field, its default and its tidy-up).
- The Instrument pane is the existing rack, menus, sub-patch navigation and dialogs, bound to the selected
  track's instrument through the lens from phase 1. The Instrument menu then loads into the selected track.
- The toolbar's instrument name and its tooltip (`instrumentTip`) follow the selected track.

### Phase 5: the Tracks view (`ui/tracks/…`)

- A row per track: a header (name, colour, instrument chip with its tooltip, mute, solo, volume,
  record-arm) and its lane on the timeline.
- A bar ruler, a playhead, snapping to the grid, horizontal zoom.
- Clips that can be drawn, moved, resized, copied and looped. Each gesture is one undo step (`begin` +
  `set`).
- A transport bar: play, stop, loop, tempo, position.
- Add track (from a preset, a saved instrument or empty), duplicate, delete, reorder by dragging.

### Phase 6: editing notes and recording

- A piano roll for a clip's notes, shown in the lower pane in place of the instrument while a clip is
  open.
- Recording from the computer keyboard and MIDI into a clip on the armed track, with optional quantize.

### Phase 7: saving, sharing, exporting

- Songs saved in the browser (a store like `ui/library.ts`, key `modsynth.songs.v1`), files (JSON, with
  each track's samples), and share links (extend `core/shareLink.ts`'s `compact` for songs; a long song
  may not fit in a link, so say so).
- Export audio renders the whole song offline (extend `renderPatch` or add `renderSong`).

### Later

Automation of knobs over time, audio clips, a mixer view, sends to shared effects.

## Rules that matter for this work

- **Conventions** (AGENTS.md):
  - object-oriented and modular code, one feature per file with a header comment;
  - JSDoc on every export;
  - shared code instead of copies;
  - proven patterns: the `Song` store as an observer, a strategy for each kind of clip, a memento for undo.
- **Keep `App.tsx` as wiring.** The tracks view, transport and split view go in their own files.
- **Decision records that apply:**
  - 2: name and description live in the Patch, which now means in each track's instrument;
  - 3 and 4: audio restarts on iOS rebuild the whole engine, so the transport must survive
    `Engine.renew`;
  - 6: gates are events;
  - 8: `sanitize` everything read back;
  - 10: fresh ids when loading.

  Add a record for each choice you make that a later reader might undo.
- **Global CSS traps** (AGENTS.md, Known traps): give every new component a class prefix of its own
  (for example `trk-`, `split-`).
- **README:** the feature list, and the keyboard and touch table, for every user-visible change.

## Checking each phase

- `npm run check` (type check, lint, tests) must pass.
- `npm run build`, then the `noise-kitchen` preview (port 4174, `.claude/launch.json`). Check in the
  browser that:
  - today's rack loads unchanged as track 1;
  - sound plays (audio starts after a click);
  - two tracks sound at once, each through its own volume;
  - the split view resizes with the mouse and on a phone-sized viewport (touch).
- Watch the CPU meter with several tracks of the bigger presets (Switchyard, Sub-patch song).
