# Plan: knobs that move along the song (automation)

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md) for what must not be
"simplified", above all records 14, 15, 16, 27 and 28. Status: **all five phases are built** (decisions 36 to 40). The user has agreed to
all five decisions below.

## What it should do

- Any knob of an instrument can follow a line drawn along the song: a filter that opens through a build-up, a delay that swells at the end of a verse.
- The line is drawn in the tracks view, or recorded by turning the knob, on screen or on a MIDI controller, while the song plays.
- The knob on the panel moves along, so the user sees what happens. An exported file sounds the same.

What exists already: clips have lanes for bend, modulation, volume and pan (decision 27). They hold steps, belong to a clip, and never touch a knob.

## Decisions made

### 1. Lines belong to the track, not to a clip

A line runs along the whole song, in beats from its start. A sweep usually crosses several clips, and an instrument with its own sequencer may
have one long clip or none.

**The price:** moving a clip does not move the line under it. *Later*: a switch "Lines follow clips", which moves the points under a clip along with it.

### 2. A knob has its own value, and the line only borrows it while the song plays

The patch is never changed by playing. So playing makes no undo steps, saves nothing, and cannot spoil an instrument. When the song stops, the knob goes
back to its own value. Before the first point the line has the value of that point, and after the last one that of the last.

Many other programs leave the knob where the line is at the playhead, also while stopped. Then a knob with a line could not be tried out
without changing the line first.

### 3. Turning a knob that has a line

- **While the song is stopped:** it changes the knob's own value, as today. The line stays.
- **While it plays:** the user's hand wins. The knob leaves its line until the song stops or the user presses *Back to the line*, a button that
  appears in the toolbar while any knob is off its line. What was turned to is kept as the knob's own value, as an undo step like any other.
- **While knobs are recorded (phase 3):** the turning is written into the line, from the touch until the release. After that the old line goes on.

### 4. What records knobs

A button **Knobs** beside Record, off to begin with, and remembered in Settings. With it on, a recording of the song writes notes and knobs. Off, everything works
as it does today: many turn a knob while recording notes just to find a sound.

### 5. Straight lines between points

Points are joined by straight lines *in knob travel* (`toNorm`), so a cutoff sweeps evenly, as SCENES does (`between` in `core/scenes.ts`). Knobs with steps and
switches jump at each point. Two points on one beat make a jump. Curved lines can come later.

## The model

The line is kept **with the module**, as `midi` and `ctl` are, not in a list on the track:

```ts
interface ModuleState { ...; auto?: Record<string, readonly LanePoint[]> }   // parameter id → [beat, value] pairs, values as in params
```

**Why there.** A list on the track would have to name each knob by the path to its module. Every operation that renames or moves modules would then have to put it right:
`freshIds`, Ctrl+G, ungrouping, sub-patches, copied tracks. With the module, all that works by itself, deleting a module takes its lines, and Undo brings them back.

**The price.** An instrument then holds something that only means anything in its song. So the lines must be taken out where an instrument leaves its song:
- `sanitize` drops `auto`, unless `sanitizeSong` asks it to keep it. That covers instruments from the library, files and links, old ones too.
- `ui/library.ts` and the instrument's file and link leave it out when writing, so that nobody shares a song's lines unknowingly.
- `core/clipboard.ts` and `core/subLibraryFile.ts` drop it, as they drop `midi` and `ctl`. Copying a whole **track** keeps it.
- Loading another instrument on a track loses the lines. Say so in the message when there were any; Undo brings them back.

**Knobs shown on a sub-patch** set a knob inside (`withKnobs`). Their lines are kept on the inner module whose knob it is in the end, however deep. The sub-patch's panel looks them up there.

**Which knobs can have a line:** all but
- those that change how many voices a cable carries, or anything else that makes the engine build a module again (`polyWidth`: *Poly* and *Voices* on KEYS and TRACK IN);
- *Run* switches: the song starts and stops sequencers (decision 14);
- the tempo knobs of sequencers, which follow the song.

Put this in one function, `canAutomate(pd, def)`, in `core/automation.ts`. A module says what it excludes with a new flag on `ParamDef`, not with a list of names. The AUDIO volume may have a line, unlike
in scenes: whoever draws it means it.

**A track's volume and pan** get lines too, in phase 4: `Track.auto?: { vol?, pan? }`. The clip's volume and pan lanes go on working on top of them.

## The sound

- **Rules** in `core/automation.ts`: `lineAt(points, pd, beat)`, by binary search, `linesOf(patch)`, and the edits of points. The engine gets the lines with the modules of `songEnginePatch`, whose ids
  are the engine's own already.
- **`AudioModule.drive(param, value | undefined)`**: sets a knob over its own value, or gives it back. `update()` must keep the own value of a driven knob up to date but not
  call `onParam` for it: otherwise every edit of the song while it plays makes the knob jump. `PolyModule` passes it on to its voices.
- **`audio/automation.ts`**, a class `Automation`, holds which knobs are driven and which the user has taken over. `Transport.advance` runs it at every tick (25 ms), also for `Engine.tick` in
  an export. It asks for the value in the middle of the coming tick, and calls `drive` only when it changed.
- **`contextLost`, `seek`, `stop` and a changed song** are the same four cases as for the lanes in `transport.ts`: look at `refreshLanes` and `restLanes`.

**Accuracy.** `onParam` takes effect at once, and most modules glide to the new value in 12 ms. Steps of 25 ms with such a glide should sound smooth for sweeps. A **jump** can be up to a tick
early or late against the notes, which have exact times. This is accepted at first, as it makes every knob of every module work, scripted ones included. Phase 5 improves the knobs where it can be heard.

**To check by measuring,** not by assuming:
- what a sweep costs on knobs whose `onParam` does more than set a parameter, and on worklet modules, which get a message per change;
- Firefox, where a parameter with anything scheduled on it costs more (`setNow` in `AudioModule.ts`);
- zipper noise on VCF cutoff, VCA level, DELAY time and MACRO timbre: render a slow sweep and look at the spectrum.

**Measured in phase 1** (Chrome; Firefox has not been measured). A sine of 1 kHz through a knob swept in 4 seconds has ripples from the 25 ms steps at:

| Knob | Ripple, against the tone |
|---|---|
| VCA Level | −66 dB |
| EQ Freq 1 | −53 dB |
| MACRO Timbre | −53 dB |
| VCF Cutoff | −51 dB |
| DELAY Time | −19 dB: heard as a roughness while it sweeps, so this is one for phase 5 |

A jump came up to 14 ms early, and one down to silence 37 ms late, most of it the glide of the knob. Lines on 30 knobs of *Atmosphere* made a render of 40 seconds take 5.7 s in place
of 4.6 s: about 3% of one processor core when played live.

## What the user sees

- **Starting:** right-click a knob (or hold it on a touch screen): its box, where MIDI learn is, gets **Automate**. It makes a line with one point at the playhead, at the knob's value, and shows it.
- **On the panel:** a knob with a line has a small mark. While the song plays it turns with the line. Do that through a ref in a `useRaf` loop, at the redraw rate of Settings, never through React state, which
  would draw the rack again many times a second.
- **In the tracks view:** a track with lines has an arrow that opens a row for each below its clips, on the same beats and zoom. At the left are the knob's name (`VCF Cutoff`), its value at
  the playhead, and a menu: clear, remove, copy.
- **Editing:** click to add a point, drag to move it (it snaps to the grid like a clip), double-click or Delete to remove it, drag a box to select several. Dragging the piece between two points moves both. A drag is a draft (decision 15).
- **Touch:** everything the mouse finds by hovering is always visible there.
- **Rows make tracks different heights.** Moving a track (`useLift`), dropping instruments and boxes over clips measure rows today: check each of them.

## Phases

Each ends with `npm run check`, a look in the browser, and the README, AGENTS.md and a decision record brought up to date.

1. **Lines that play.** *Built.* The model, its rules, `sanitize` and the ways out, `drive`, `Automation`, and export. Tests: lines through every exit and entry, grouping, copied tracks, loops, seeking, a song edited
   while it plays. Measure as above. Nothing to click yet, so try it with a song written in code.
2. **Drawing lines.** *Built.* Switches can have lines too, from their own right-click menu. *Automate* in the knob's box, the rows in the tracks view, points, and knobs that turn. Decision 3 with *Back to the line*. **After this phase the feature is useful.**
3. **Recording knobs.** *Built* (decision 38). The *Knobs* button. Panels, MIDI learn (`MidiMapper`) and a known controller (`ControllerInput`) change knobs in three places: bring them to one that the recorder hears. MIDI has no release, so
   a movement ends half a second after its last message. Thin the points out when it ends, so that a sweep leaves a handful. One recording is one undo step, notes and knobs together. Soft takeover must meet the value *heard*.
4. **The mix and scenes.** *Built* (decision 39). Lines for a track's volume and pan, the master volume, and SCENES' Morph, A and B. Morph moves other knobs through `morphScenes`, which works on a patch: a knob with a line of its own goes before Morph.
5. **Finer timing.** *Built* (decision 40), for DELAY Time, the one knob where phase 1 found it audible; no worklet knob was, so worklets get no times yet. The plan was, only for knobs where phase 1 found it audible: `onParam` with an exact time for those that end in an audio parameter, and a time in the message to worklets.

An example song should use it from phase 2 on, such as a filter that opens before the drop of *House arrangement*.

## Later

Lines that follow clips, curved lines, lines inside a clip that repeat with it, drawing shapes such as a sine, and thinner rows for many lines.

Saving a song as MIDI leaves the lines out and says so: a controller number means nothing without the instrument.

## Traps

- **Undo while playing** changes own values and lines at once. The next tick must put it right, without a jump to the own value in between.
- **A module built again** while the song plays (a new voice count, SCRIPT code, a new audio context) starts from its own values: drive it again at once.
- **Panels that draw a curve** from `mod.params`, such as an envelope, show the own value, not the moving one. Leave it so in phase 2.
- **`setKnob`** is for the user's hand. Playing must never go through it, or it would change the song.
- **Voices that rest** (decision 22) depend on envelopes and cables, not on knobs, so a line cannot wake or silence one wrongly. Keep a test for it.
- **Tracks that are off** have no modules in the engine: skip their lines, and drive them when they are switched on.
- **Limits:** a line keeps at most `MAX_LANE_POINTS`, and `sanitize` puts points in order, clamps values to the knob's range and drops knobs that are gone.

Built since: lines go along with clips that are moved or copied (decision 132).
