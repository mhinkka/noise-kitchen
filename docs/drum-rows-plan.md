# Plan: choosing the drums of the drum view, and the pads that play them

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 24, 29, 98, 100 and 112.
Status: **phases 1 to 3 are built** (decisions 169 to 171); phase 4 is not begun. The user has seen the lights right on a real MiniLab 3. Built beyond the plan, as the user asked: *On pads*, which shows only the drums that pads play, and marks on those drums in KIT. The five questions at the end have proposed answers, which count unless the user says otherwise.

## What it should do

- The user picks which drums have a row in the drum view. A beat of kick, snare, hi-hat and cowbell then takes four rows, not the seventeen or more of today.
- Each drum can be given a pad of the MIDI controller. The usual way is one press: *Put these on the pads* gives the chosen drums the pads 1, 2, 3 and so on.
- The rows show which pad plays them, and the pads light up in the colours of their drums, where the app can light them.
- A drum kit where nothing was chosen looks and plays exactly as today.

## How it is now

- **Rows:** `useDrumRows` gives a row to 17 common drums (`COMMON` in `core/rollRows.ts`) and to every drum used in the track or played. *All drums* shows all 47. Nothing is remembered.
- **Pads:** `PadInput` (`ui/padInput.tsx`) passes the note a pad sends straight on to the track with a KIT (`padTrack`). On a MiniLab 3 the 16 pads send 36 to 51, so which drum a pad plays is fixed, and a cowbell (56) is on none of them.
- **Lights:** `padLights` colours each pad by the note it sends.
- **A track of sounds cut out of a recording is played by no pads:** its instrument is a MULTI, and `padTrack` only knows KIT, while `playsDrums` knows both.

## Decisions

### 1. The choice belongs to the instrument

A new field `Patch.drums`, beside `Patch.gm`:

```ts
/** How a drum kit is laid out for the hand. shown: the drums with a row, or missing for the usual ones. pads: the drum each pad plays, by the pad's place from 0; null for none. */
interface DrumLayout { shown?: number[]; pads?: Record<number, number | null> }
```

- Undo, saving, sharing and copying then carry it like the rest of the instrument, and a kit saved by name brings its layout to every song.
- The other places considered: a setting would give a rock kit and a set of Latin percussion the same rows, and a field of the track would not be saved with the kit.
- When a track gets another drum kit, the layout goes along unless the new one has its own (in `swapInstrument`).
- It changes no sound, so it must not make a frozen track render again. `frozenPart` counts only modules and cables, which is right already; a test keeps it so.

### 2. A pad is known by its place, not by its note

The song says "pad 5 plays the cowbell"; the device says which message is pad 5. So a layout still works with another controller.

- A known controller has its places already: `MidiDevice.pads`, in order (on the MiniLab, bank A is 1 to 8 and bank B 9 to 16).
- For any other, the notes 36 to 51 are taken as pads 1 to 16, as most send these. Where that is wrong, *Teach the pads* asks the user to strike them in order. That is kept per device in `localStorage` (`modsynth.padPlaces.v1`), as it is about the hardware and not the song.

### 3. A pad plays the drum; what is written is the drum

The pad's note is changed into the drum's before it reaches `TrackPlayer`. The notes recorded are therefore ordinary General MIDI drums. Changing the pads later changes no music, and MIDI files stay right.

- A pad without an entry plays what it sends, as today. `null` keeps a pad silent.
- Two pads may play the same drum.
- When a pad is let go, the note it *started* is ended, even if the layout has changed meanwhile.

### 4. A hidden drum is never silent about it

A chosen set of rows can leave out drums that the clip has hits of, or that is being played. This is where the feature could do harm, so:

- **A line under the rows tells of them:** *2 more drums have hits here: Cowbell, Ride. Show them*. It shows only when there are any, and also names a hidden drum while it is played.
- **Hidden hits are not drawn.** `RollRows.rowOf` gives a pitch without a row the next one below, so a cowbell would be drawn as a hit of another drum. The notes drawn must be filtered.
- **What works on "all" means all that is seen:** select all, the frame, quantize without a selection, Tab and the velocity strip. Otherwise Ctrl+A and Delete would remove hits nobody saw. The commands on whole clips over the tracks still take every hit.

### 5. Rows stay in the order of their notes

`RollRows` relies on it for scrolling, moving and frames. The order of the pads need not be that of the rows, since each row shows its pad.

### 6. Launching keeps the pads while it uses them

While *Pads launch* has the pads, or an instrument listens to the pads' channel by its own MIDI-CV, the layout does not count, as today with the drums.

## How it looks

The corner of the drum view, now *All drums*, becomes a button *Drums…* that opens a panel over the rows:

```
Drums shown            [Usual] [Those used] [All]
  ▶ ☑ Kick                 Pad 1   ▾
  ▶ ☑ Snare                Pad 2   ▾
  ▶ ☑ Closed hi-hat        Pad 3   ▾
  ▶ ☐ Pedal hi-hat         –
  ▶ ☑ Cowbell              Pad 4   ▾
  …
[Put these on the pads]  [As the pads send]  [Teach the pads…]
```

- ▶ plays the drum. *Usual* is today's behaviour, and *Those used* ticks the drums that the track's clips have.
- **Pad by striking it:** click a drum's pad field, then strike a pad. The field also has a list, for choosing without a controller at hand.
- *Put these on the pads* goes from the lowest drum up, so the kick comes first, and silences the pads left over. With more drums than pads, the panel says which got none.
- The pad column shows only when a controller has been seen in this browser, or the kit has pads chosen.
- In the rows, a small cap beside the name says the pad, as `KeyCap` does for computer keys: *A3* for bank A, pad 3 on a MiniLab, else the number. The tooltip says it in words.
- A right-click on a drum's name offers *Hide this drum* and *Pad…*, which is the quick way.
- Each change is one undo step with a label, such as *Showed 4 drums* or *Put Cowbell on pad 4*.

## Phases

Each can be used by itself, and ends with the checks, the README and a record in decisions.md.

### Phase 1: choosing the rows (built)

- `core/drumLayout.ts`: the type, `tidyDrumLayout`, `shownDrums`, `withDrumShown`, `usedDrums`. Kept by `sanitize`, the share link's `compact` and `swapInstrument`.
- `RollRows.drums` takes the chosen drums; `useDrumRows` reads them and gives the hidden ones that have hits.
- `ui/roll/drumPicker.tsx` (the panel) and `ui/roll/hiddenDrums.tsx` (the line under the rows).
- `useNotes`, `pianoRoll.tsx` and `velocityStrip.tsx` work on the hits seen.
- **Tests:** the field survives storage, a link and a file, and bad values do not; select all, quantize, the frame and moving never touch a hidden hit; a hidden hit has no row; the key of a frozen track stays the same.
- **Done when** a clip with six drums can show three, says that the others are there, and *Select all* then *Delete* leaves those alone.

### Phase 2: pads that play the chosen drums (built)

- `core/padMap.ts`: `padPlaceOf(device, note)`, `drumOfPad(layout, place, note)`, `layOnPads(drums, count)`, `padsOf(layout, drum)`.
- `PadInput` changes the note, remembering what each pad started. `padTrack` also takes tracks for which `playsDrums` is true, so that sounds cut from a recording can be played too.
- The pad column of the panel, striking a pad to choose it (through `midiPorts.claim`, before the pads play), and the caps in the rows.
- `MidiDevice.padName(place)`, which `MiniLab3` answers with its banks.
- **Tests:** a remapped pad plays and records its drum; letting go after a change of layout leaves no note hanging; an unmapped pad plays as before; `null` is silent; launching goes first.
- **Done when** four chosen drums are on pads 1 to 4 after one press, and a beat struck there is recorded on the right rows.

### Phase 3: lights and other controllers (built)

- `padLights` is given the drum of each pad: its colour, flashing as that drum is struck, and dark where it plays nothing.
- *Teach the pads*, with the places kept per device. Its key starts with `modsynth.`, so backups have it.
- The text on the pads in `MiniLab3.parts` and in the quick start.
- **Done when** the lights of the user's MiniLab 3 agree with the rows. Only the user can check this one.

### Phase 4: if wanted

- A layout to start every new drum kit with, kept in Settings.
- The assistant choosing rows and pads. This changes the description of its tools, so docs/ai-eval.md has to be run before and after.

## Left out

- **Folding rows** in groups such as toms and cymbals: hiding does the same with less.
- **Names of one's own for drums,** though useful for sounds cut from a recording.
- **Pads that play notes of other instruments.** The keys do that, and the place-to-note rules here would allow it later.
- **Changing what the controller itself sends.** That writes to the device for good (record 112).

## Questions, with proposed answers

1. **Kept with the instrument, or with the track?** With the instrument, so that a saved kit brings its layout.
2. **Does a drum that is played but not shown get a row by itself, as today?** No: once drums are chosen, only the line under the rows tells of it. Until then, everything stays as it is.
3. **What do pads do that were given no drum?** What they send, as today, unless *Put these on the pads* was used, which silences the rest.
4. **One layout for all pads, or one for each bank?** One, numbered through: bank B goes on from 9.
5. **Should the rows follow the order of the pads?** No, that of the notes.
