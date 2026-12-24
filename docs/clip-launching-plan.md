# Plan: launching clips

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 14, 15, 28, 36, 59, 63, 76, 100, 111 and 112.
Status: **all six phases are built**, with the six decisions below as proposed. How it came out is in records 115 to 119 of decisions.md. Not tried yet: the pads on a real MiniLab 3, and the microphone.

## What it should do

- Beside the timeline, a song has a **grid of clips to launch**: a row for each track, a column for each **scene**, such as verse, chorus and break.
- Pressing a clip starts it at the next bar and repeats it, in time with all else, until another clip of its track is started or it is stopped. Pressing a scene starts its whole column.
- What was launched can be **put into the song**, as ordinary clips on the timeline. So a song can be found by playing, and finished by editing.
- The pads of a MIDI controller launch scenes and clips, and light up with what plays.
- Songs without scenes look and sound exactly as today.

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| Ableton Live | [Session View](https://www.ableton.com/en/live-manual/12/launching-clips): a grid beside the Arrangement. A track plays a clip of one or the other, never both, and [Session clips take precedence](https://www.ableton.com/en/manual/live-concepts/). Follow Actions say what comes after a clip | One clip at a time for each track; the launched one wins |
| Bitwig Studio | [Clip Launcher](https://www.bitwig.com/userguide/latest/triggering_launcher_clips_0) beside the timeline, with a button for each track, and one for all, that gives them back to the timeline | The way back must be easy to see (decision 3) |
| Logic Pro | [Live Loops](https://support.apple.com/en-us/102113): tracks as rows, scenes as columns, *Quantize Start* for the grid, a scene or a cell. A performance can be recorded into the timeline | The same rows and columns (decision 2), and one setting of when clips start |
| Studio One 7 | [Launcher](https://soundonsound.com/techniques/studio-one-clip-launcher) beside the arrangement, mixed with it track by track, and a list that plays scenes in order | Scenes in an order (phase 6) |
| FL Studio | [Performance Mode](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist_performance.htm): no grid; clips before a *Start* marker on the timeline are the ones to launch, and what is played is written after it | Its simplicity, but not the marker (decision 1) |

## Decisions

### 1. Clips to launch have a place of their own, not on the timeline

They are kept in scenes, apart from `Track.clips`. The other way, launching the clips of the timeline where they lie as FL Studio does, needs no new view, but the timeline would have to
hold a store of loops that is not part of the song, and stems, exports and the end of the song would all have to know which part is which.

So that no one starts with an empty grid, **Make scenes from the sections** fills it from any song with sections: each section becomes a scene, and what each track plays there its clip.

### 2. The grid takes the place of the timeline

A *Launch* button in the toolbar of the tracks shows the grid where the lanes are, as the mixer takes their place today. The heads of the tracks stay where they are, with volume, mute and sends.
Scenes are columns, with their names where the ruler was. It works in the split view, and on a phone the columns scroll sideways.

The timeline and the grid side by side, as Live and Bitwig have it, would need a wide screen. It can come later without changing the model.

### 3. What was sounding goes on sounding

- Launching a clip **while the song plays** changes its track only. The others go on with the timeline.
- Launching a clip **while nothing plays** starts the song's clock with that clip alone: no other track starts by surprise.
- Launching a **scene** is for all tracks: those without a clip in it fall silent.
- **Back to the timeline**, one button for the song and one on each track that has left it, gives them back at the next bar. Stop ends everything, and Play then plays the timeline.

An instrument that makes its own notes, by a sequencer following the song, plays whenever the song's clock runs, as now. Mute silences it.

### 4. The performance is always remembered

Nothing has to be armed. When launching ends, the grid offers **Put into the song**: what was heard is added after the last bar, each scene as a section with its name, in one undo step.
*In its place* writes it over the bars it was played in instead. If the user does neither, it is forgotten at the next launch from a standstill.

The usual way, a record button to press first, loses the good take that nobody was recording.

### 5. Clips start at the next bar

One setting for the grid: **Next bar** (to begin with), 2 bars, 4 bars, next beat, or at once. No setting for single clips or scenes at first.
A press that comes a little late, up to a tenth of a second after the bar, still counts for that bar.

### 6. Bank A of the pads launches scenes, bank B the clips of the track on show

The MiniLab 3 has one row of eight pads in two banks, so a grid does not fit on it, but a scene or a track does. While the grid shows, *Pads launch* (on to begin with) gives them this job in place of the drums:

| Control | What it does |
|---|---|
| Pads 1–8, bank A | Launch scenes 1 to 8. The one that plays, pressed again, stops all clips at the next bar |
| Pads 1–8, bank B | Launch the clips of the track on show in scenes 1 to 8, or stop the one that plays |
| Main knob | Goes through the tracks, as now, and bank B with it |
| Keys, knobs, faders, transport | As now: one can play the lead over what is launched |

Lights, where the device has them: dark for an empty place, dim in the colour of the scene or track for a clip, bright while it plays, blinking while it waits for its bar.

**The price:** the drums cannot be played on the pads meanwhile, but by one press of *Pads launch* they can.

## The model

```ts
/** A column of the grid. It has a color as a section has. */
interface Scene { id: string; name?: string; color?: string }
interface Song { ...; scenes?: Scene[] }
/** The clips of a track to launch, by the id of their scene. Each starts at beat 0 and repeats as a whole. */
interface Track { ...; slots?: Record<string, Clip> }
```

- A slot holds a real `Clip`, so notes, lanes, recordings, `follow` and `link` come with it, and it can be linked to a clip on the timeline (decision 111).
- `sanitizeSong` keeps both, drops slots of scenes that are gone, and limits their number (32 scenes).
- **What plays now is not in the song**, nor in its undo history, as with playing itself.

**The trap:** about 130 places in 39 files read `t.clips`. Each has to be looked at: does it mean what is on the timeline, or all clips there are? For all of them there is one function, `allClips(t)`. At least these need it:
samples used, embedded, or shown as used (`sampleUse.ts`, `clipSamples`, `embedSongSamples`, `ClipPlayer.load` and `fit`), linked clips (`clipLinks.ts`), fresh ids, copied tracks (`trackCopy.ts`), the key and *Transpose the song…*, and drums in sight in the drum view.
The end of the song, stems, freezing, MIDI files and rearranging bars mean the timeline only.

## How it plays

`core/launch.ts` holds the rules: which clip each track plays, which waits and until when, and what a press does to that. `audio/launcher.ts` is the `Launcher`, which keeps that state and tells its subscribers. The transport asks it.

**A launched clip is an ordinary clip.** The transport plays `{ ...slot, start: launchedAt, length: until it is stopped, loop: slot.length }` in place of the track's own clips. `notesStarting`, `laneEvents` and `audioStarting`
already play a repeating clip from any beat, so there is no second player. Repeats, lanes, swing and clips following the chords work by themselves.

- **A span is cut at a launch.** `playSpan` plays each track by the clips it has at that beat. On the cut, notes and recordings of that track alone end (`endNotes` takes a filter; `ClipPlayer.stopAll` needs one for a track).
- **Pressed just before or after the bar.** The transport hands out notes 0.12 s ahead, so by then the old clip's notes for that bar are on their way and cannot be called back. The new clip starts on the bar all the same, or at once with
  its place in the bar if that has passed, and the notes of the old one end there. **Try this first, by ear:** one struck note of the old clip may be heard. If that disturbs, look ahead less (0.05 s) while launching.
- **Loop and end.** While anything is launched the song does not go back at its loop, and does not stop at its last bar. After the last bar the tempo, key, chord and bar length stay as they were at the end.
- **Automation.** The lines of a launched track belong to the bars of the timeline, so its knobs stand at their own values. The master's go on.
- **Frozen tracks** are recordings of the timeline, so a track plays with its instrument while the grid shows or anything of it is launched. Its instrument must be in the engine *before* the press: building one takes longer than a bar may.
- **Recordings as clips** follow the tempo if they have `bpm` (decision 78). Others start anew each round, as in a repeating clip now.
- **The piano roll's own play button** launches the slot, for a clip in the grid. A passage of the timeline ends the launching first.

### Editing a clip of the grid

The piano roll finds its clip in a song. It gets one in which the track's clips are that single slot, and writes the change back into it (`core/slotSong.ts`, two pure functions), so the roll itself hardly changes.

### Putting it into the song

`performed(song, log)` in `core/performed.ts`: the log lists what each track began and ended at which beat. The stretch that was played is copied by `rearranged` (decision 63), so tracks that stayed on the timeline are there too, and the clips of
the others are replaced by the launched ones, cut at the bars. Scenes become sections. `overLimit` refuses a song too long to keep.

The test that matters: **rendering what was put in sounds the same as what was launched.** The notes both hand out can be compared exactly.

## Phases

Each phase is useful by itself, and ends with README, AGENTS, a decision record and a check in the browser.

1. **Launching.** The model, `allClips` and all places that need it, the launcher in the transport, and a plain grid: launch clips and scenes, stop, back to the timeline, *Make scenes from the sections*. The question of a press just before the bar is answered here, first.
2. **Making clips in the grid.** Drawing one, opening it in the piano roll, dragging between the grid and the timeline (a copy, or linked with the key that links now), moving, copying, renaming, colours, stored samples and dropped files, Undo for all of it.
3. **Put into the song.** The log, both ways of writing it in, and the comparison above.
4. **Pads.** Bank A and B as in decision 6. A device says which pad of which row was pressed by a new `ControlAction`, `{ kind: 'pad', bank, index }`; the rest never asks for the model. `padLights` gets the states of the grid. Other controllers with a known row of pads work the same; unknown ones can assign pads by MIDI learn.
5. **Recording into the grid.** With the track armed, pressing an empty place records into it from the next bar; pressing it again ends the recording at the bar and plays it at once, repeating. Notes first, then the microphone.
6. **What comes next, and the assistant.** A scene can play some rounds and go on to the next one, so that a grid plays through by itself. The assistant reads the scenes and makes and fills them; its description and an eval case come with it.

Left out on purpose: settings of when each clip starts, chance and random order, clips that play once, and showing both views side by side. All can be added without changing the model.

## Checking

- **Pure rules:** a press now, twice, on another clip of the track, on a scene with empty places, while waiting; a bar length that changes along the song.
- **Transport** with the fake audio: notes of the old clip end at the bar and those of the new start there; a press 50 ms before and after the bar; a loop and the song's end are passed; stop leaves nothing sounding.
- **Songs:** every example song with sections turned into scenes and launched in their order plays the same notes as its timeline.
- **By hand, on the user's MiniLab 3:** the lights, both banks, and how a late press feels.
