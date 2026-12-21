# Handoff: tracks and a timeline (DAW support)

This is a plan for a coding agent picking up the next large feature of Noise Kitchen: tracks, a timeline,
and a view of the tracks beside the existing instrument rack. Read [AGENTS.md](../AGENTS.md) first for the
layout, the data model and the conventions; [decisions.md](decisions.md) for what must not be
"simplified"; and [recipes.md](recipes.md) for how modules, settings, dialogs and stores are added.

Status: **all seven phases are done** (the song model, an engine that plays it, the transport, the split view, the
timeline, the piano roll with recording, and saving, sharing and exporting). What is left is under Later. Nothing else below exists in the
code unless a phase says it is done.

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

## Decisions made

### 1. How a track's notes reach its instrument

**Decided by the user:** through a **TRACK IN** module if the instrument uses one; otherwise the track drives
the instrument's KEYS and MIDI-CV modules by itself. Existing instruments then work on a track unchanged.

The rule, in order:
1. If a TRACK IN has at least one **note output patched** (V/Oct, Gate, Velocity or a poly jack), the track's
   notes go only to TRACK IN.
2. Otherwise they go to **every** KEYS and MIDI-CV in the instrument, also inside sub-patches, as all of them
   respond together to live playing today.
3. If there is none of these, the track header says that the instrument takes no notes, and offers to add
   TRACK IN.

Rule 1 asks for a patched note output, not just the module. Otherwise adding an unconnected TRACK IN would
silence the instrument. It also lets TRACK IN's Clock and Run sync a sequencer while KEYS plays the notes.

How to build it:
- **One interface.** KEYS, MIDI-CV and TRACK IN implement `NoteReceiver`: `noteOn(note, velocity, time)`,
  `noteOff(note, time)`, `allOff(time)`. The transport does not know which one it drives.
- **Choosing the target** is a pure function in `core/`, with tests for each rule.
- **Exact times.** KEYS, MIDI-CV and `VoiceAllocator` (`audio/voices.ts`) take the time of each note (done in
  phase 2). Playing "now" instead would put track notes up to one 25 ms clock tick off.
- **Live playing over a track** shares the module's voices, so on a mono KEYS the two cut each other off; this
  is accepted at first. Notes remember their source, so that releasing a live key does not end the same
  note held by the track.
- **MIDI-CV's channel setting** applies to hardware MIDI only: track notes ignore it.
- **Velocity.** KEYS has one velocity output for all its voices; MIDI-CV has one per voice, and TRACK IN should too.
- **Show the target** in the track header, such as "Notes → KEYS".

### 2. A track owns its instrument

**Decided by the user:** each track holds its **own copy** of its instrument (`Track.instrument`, a whole
`Patch`), not a link to a saved one.

- A track starts from a built-in example, a saved instrument or an empty rack. Loading one copies it in,
  with fresh ids (decision record 10).
- Changing a track's instrument changes neither the saved instrument nor any other track. The user can save it
  back to the library as an instrument.
- Undo, files and share links cover the whole song with no references to look up.
- The price: improving a saved instrument does not update the songs that use it. The user loads it into the
  track again.

### 3. Clips hold notes only, at first

**Decided by the user:** the first version has **note clips** only. Audio clips come later.

- **Why:** notes are tiny, while recorded audio would soon fill `localStorage` and cannot fit in a share link.
  Notes also follow a tempo change, where audio would need time-stretching.
- **Leave room for audio:** every clip has a `kind`, `'notes'` for now, so audio clips can be added without
  converting saved songs. `sanitizeSong` drops clips of a kind it does not know.
- Until then, SAMPLER and LOOPER inside an instrument cover recorded sound.

### 4. Sequencers follow the song by themselves

**Decided by the user:** an instrument's own sequencers follow the song's tempo automatically, with no patching.

The rule:
- **Modules with their own Tempo and Run** (SEQ-8, SEQ-3x8, CLOCK, EUCLID, TRIGS) take the song's tempo, and start
  and stop with it. Only those with **Run** on play.
- **A patched clock input wins:** a module clocked by a cable keeps following that cable.
- **"Follow song" per track** (`Track.follow`), on by default. Off gives the instrument its own tempo back.
- **Clock and Run outputs on TRACK IN** serve modules without a tempo of their own, such as TURING, DIV and
  LOOPER.

Why not patching only: SEQ-8 has no clock input, and every existing instrument with a sequencer would need
rewiring.

How to build it:
- The five modules get tempo, running state and position from one shared interface, rather than each reading
  the transport in its own way. Without a song position (Follow song off) they work as today.
- Starting from the middle of the song starts each sequencer at the step it would have reached.
- While a module follows, its panel shows the song's tempo in place of its Tempo knob's value. The knob's own
  value is kept for when Follow song is off.

## How the code works today (what the plan builds on)

- **One rack, one Patch.** `App.tsx` holds the rack's Patch in an undo history (`ui/useHistory.ts`,
  snapshots; `change`, `begin` + `set`). Every new Patch goes to `engine.sync(enginePatch(root))`.
- **The engine** (`audio/Engine.ts`) compares each Patch with the last one by module id. It creates
  `AudioModule`s, passing **itself**, or their track's `TrackBus`, as their `AudioHost`. It connects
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
  (`ui/cables.tsx`), and the dialogs are rendered there.

## The plan

Build phases 1, 2 and 4 together first, usable with a **single track**: they are the riskiest part and
the foundation. Ship nothing to the user that loses their current rack.

### Phase 1: the Song model (`src/core/song.ts`)

**Done**, as pure rules with tests. The app uses it since phase 4.

```ts
interface Song  { tracks: Track[]; bpm: number; beatsPerBar: number; loop?: { start: number; end: number }; name?: string }
interface Track { id: string; name: string; color: string; instrument: Patch; clips: Clip[]; vol: number; pan: number; mute?: boolean; solo?: boolean; off?: boolean; follow?: boolean }  // follow: sequencers keep to the song (decision 4); missing means on
interface Clip  { id: string; kind: 'notes'; start: number; length: number; notes: Note[] }   // positions in beats
interface Note  { pitch: number; start: number; length: number; vel: number }  // pitch as MIDI note number
```

- Pure rules only (no React, no Web Audio): make a song from a Patch, add, remove, reorder and rename
  tracks, add and move clips, and `sanitizeSong` (sanitizing each track's instrument with `sanitize`,
  dropping bad clips and notes, clamping numbers).
- **Migration:** today's rack becomes track 1 of a new song. Read `modsynth.patch.v1` once if
  `modsynth.song.v1` is missing. Never delete the old key in the same release.
- **Engine patch:** `songEnginePatch(song)` puts every track's `enginePatch(instrument)` into one Patch,
  naming modules `"trackId|moduleId"` (`engineId`). The separator is not `/`, which `flatten` uses, nor `:`,
  which the engine puts between a module and its port in its meter keys. Ids stay unique and stable: the engine keeps a module's sound state only while its id stays the same.
- Tests in `tests/core/song.test.ts`: migration, sanitizing, unique ids, and that a song with one track
  plays the same modules as today's rack.

### Phase 2: many instruments at once, each into its own track

**Done**, with tests. The app plays its song through `engine.syncSong(song)` since phase 4.

- **One engine and one AudioContext for all tracks.** `Engine.syncSong` syncs `songEnginePatch(song)` with
  `trackLevels(song)`, and rebuilds both after `renew`.
- **A channel strip per track** (`audio/trackBus.ts`): volume and pan, into the limiter. `TrackBus` is also the
  `AudioHost` of the track's modules, with the strip as their `speakers`, so AUDIO needed no change. Mute and
  solo are worked out in `trackLevels`; a muted track stays silent even when soloed.
- **Notes at exact times** (decision 1): KEYS and MIDI-CV implement `NoteReceiver` (`audio/noteReceiver.ts`).
  Every note has a source, `'live'` or `'track'`, and each source lets go only of its own notes.
- **Keyboard and MIDI** reach only the rack on show, because the panels listen, and only shown panels exist. So
  phase 4 must render only the selected track's rack, and then needs no other check. A panel that goes
  away lets go of the keys held on it (`ui/liveNotes.ts`).
- **Switching a track off** (`Track.off`) leaves its modules out of the engine patch.

Left for later phases:
- **TRACK IN**, and the function that chooses where a track's notes go: phase 3. Without a transport the module
  would do nothing, but users would already find it in the Add module menu.
- **Load per track:** shown with the Tracks view in phase 5. `measureLoad(track.instrument, …)` already measures it.

### Phase 3: transport and scheduling (`audio/transport.ts`)

**Done**, with tests. As built:

- `core/songTime.ts` holds the math of time (`nextSpans`, `stepsIn`), and `core/songPlayback.ts` the notes due
  (`notesStarting`) and the choice of who plays a
  track's notes (`noteTargets`). `Transport` runs it and survives `Engine.renew`.
- **Both notes and sequencers work from the same spans**, stretches of song newly due, so they cannot drift apart.
- **While the song is stopped, sequencers run freely as before** (decision record 14); playing takes them over, and
  stopping holds them until their Run is switched off and on.
- KEYS, MIDI-CV and TRACK IN share the base class `audio/NoteModule.ts`.
- `ui/transportBar.tsx` in the toolbar: to the start, play and stop (also Space), position and tempo. The
  track list has Follow.
- Notes already sounding at the place where playing starts are not started late.
- `Song.loop` is played, but nothing in the UI sets it: its range belongs on phase 5's ruler.
- Left for phase 5: showing where a track's notes go, and saying so when the instrument takes none.

The plan was:

- A class that keeps play, stop, loop, tempo and the playhead in beats. Schedule notes from the clips
  ahead of time on the 25 ms module clock, at exact AudioContext times. Do not use `setTimeout` for
  timing (decision 6).
- **TRACK IN module** (`modules/trackIn.tsx`): outputs V/Oct, Gate, Velocity, and poly pitch, gate and velocity
  like MIDI-CV. Follow the "Add a module" recipe. With it, the pure function in `core/` that chooses which
  modules a track's notes go to (decision 1).
- The instruments' sequencers follow the transport by themselves, and TRACK IN gets Clock and Run outputs
  (decision 4).
- Stopping sends note-off to every voice that is on.
- Tests: scheduling math (which notes fall in a window, loop wrap-around, tempo changes) as pure code
  in `core/`, without Web Audio.

### Phase 4: the split view (`ui/splitView.tsx`)

**Done.** As built:

- The app opens in Instrument only until another view is chosen, so nothing looks different at first.
- `ui/useSong.ts` holds the song's undo history and the track on show. An undo that changed another track's
  instrument shows that track. `ui/songStore.ts` saves and loads.
- `ui/tracks/trackList.tsx` is a first Tracks view: a row per track with mute, solo, off, volume, pan and
  remove, and *+ Add track*. Phase 5 adds the timeline, renaming, reordering and duplicating.
- `Track.name` is optional: without one a track goes by its instrument's name (`trackName`).
- Share links and export work on the instrument on show, not the whole song.

The plan was:

- Tracks above, the selected track's Instrument below, with a draggable divider between them
  (pointer and touch, keyboard arrows on the divider, `role="separator"` with `aria-valuenow`).
- Three modes: Tracks only, Instrument only, Split. Double-clicking the divider switches between Split
  and the last single view.
- Keep the mode and the divider position in `ui/settings.ts` (a field, its default and its tidy-up).
- The Instrument pane is the existing rack, menus, sub-patch navigation and dialogs, bound to the selected
  track's instrument through the lens from phase 1. The Instrument menu then loads into the selected track.
- The toolbar's instrument name and its tooltip (`instrumentTip`) follow the selected track.

### Phase 5: the Tracks view (`ui/tracks/…`)

**Done**, with tests for the rules. As built:

- The rules are in `core/timeline.ts` (zoom, grid, moving, resizing, duplicating) and `core/song.ts` (`putClip`, which all
  clip edits come down to, `duplicateTrack`, `toggleLoop`).
- **A drag is a draft** shown on screen, and one change when dropped, rather than `begin` + `set` (decision record 15).
- **A clip can repeat:** `Clip.loop` is the length of the round it plays over and over. "Repeat the notes when made longer"
  in its menu sets it.
- **Notes outside a clip are kept**, before its start too (at a negative beat), so resizing loses nothing. The piano roll
  must cope with them.
- **Overlapping clips** on a track are allowed, and both play. Whoever puts a clip on others is asked first (decision 31).
- `Song.loop.off` keeps the stretch while the loop is off.
- The head shows where notes go (`noteRoute`) and the track's load (`useTrackLoads`), and offers to add TRACK IN.
- **Each view has its own toolbar**, as the user asked; the header keeps what serves both.
- Left for phase 6: arming a track for recording. Nothing in the UI sets `beatsPerBar` yet.

The plan was:


- A row per track: a header (name, colour, instrument chip with its tooltip, where its notes go (decision 1),
  mute, solo, volume, record-arm, Follow song) and its lane on the timeline.
- A bar ruler, a playhead, snapping to the grid, horizontal zoom.
- Clips that can be drawn, moved, resized, copied and looped. Each gesture is one undo step (`begin` +
  `set`).
- A transport bar: play, stop, loop, tempo, position.
- Add track (from a preset, a saved instrument or empty), duplicate, delete, reorder by dragging.

### Phase 6: editing notes and recording

**Done**, with tests for the rules and the recorder. As built:

- **The piano roll** (`ui/roll/`) covers the instrument while a clip is open. The rack stays mounted under it, so that KEYS
  on it still plays. Choosing a track by its name, or the Instrument view, shows the instrument again.
- **Notes outside what the clip plays** are drawn dim on a dark ground. They can be moved there, but not drawn there.
- **One track can be armed, always the one on show,** as that is the one whose panels play. Showing another track moves the
  arm to it and ends a recording. The arm is not part of the song and is not saved.
- **Recorded notes** go into the clip that is there, in the round playing then if it repeats, or else into a new clip of
  whole bars, which grows with the take. A take is one undo step.
- **Added beyond the plan:** a metronome with a count-in, as nothing else keeps time in an empty song, and recording makes
  up for the delay of the speakers.
- Not done: recording knobs, pitch bend or the mod wheel (see Later), and notes in triplets on the grid.

The plan was:


- A piano roll for a clip's notes, shown in the lower pane in place of the instrument while a clip is
  open.
- Recording from the computer keyboard and MIDI into a clip on the armed track, with optional quantize.

### Phase 7: saving, sharing, exporting

**Done**, with tests for the links, files, stores and the part exported. As built:

- **The Song menu** is in the tracks' toolbar, as the Instrument menu is in the rack's. Ctrl+S saves the song with the
  tracks or the piano roll in use, and the instrument with the rack in use.
- **Opening a song** replaces the one worked on in one undo step, and gives its tracks new ids (decision 17). There is no
  question about unsaved changes, as with instruments: Undo brings the old song back until the page is reloaded.
- **Links** leave out ids, default knob values and samples. They have no limit, but over 8000 characters the dialog
  warns that some programs cut them.
- **Export audio** renders the whole song to the end of its last bar, the loop, or bars from the start, and then a
  ring-out. At most 10 minutes, as the sound is kept in memory while it is made.
- Instrument files now also hold the samples used inside sub-patches, which they left out before.
- Not done: a file for each track (stems), MIDI files, and changing the beats in a bar, which the song has room for.

The plan was:


- Songs saved in the browser (a store like `ui/library.ts`, key `modsynth.songs.v1`), files (JSON, with
  each track's samples), and share links (extend `core/shareLink.ts`'s `compact` for songs; a long song
  may not fit in a link, so say so).
- Export audio renders the whole song offline (extend `renderPatch` or add `renderSong`).

### Later

Automation of knobs over time, audio clips, a mixer view and sends to shared effects are all built now (decisions 36 to 42, and 45 for the mixer).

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
