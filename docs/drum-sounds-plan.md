# Plan: choosing the sound of each drum in KIT

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, then [samples and instruments](code/samples-and-instruments.md) and [performing](code/performing.md), and decisions 82, 142, 169 and 186.
Status: **not started**. The questions at the end have proposed answers, which count unless the user says otherwise.

## What it should do

- Each of KIT's 47 drums can have another sound: that of another drum, a sample, or a built-in or saved instrument.
- Each drum has its own tuning, decay, volume and place between left and right.
- The notes stay as they are. Changing a sound changes no clip, and a song's drum notes and MIDI files stay standard General MIDI.
- A kit where nothing was chosen sounds and looks exactly as today, and costs no more to play.

## How it is now

- **The sounds are recipes** in `KitDsp` (`audio/kitDsp.ts`), a table by note number. Its knobs act on all drums. `strike(note, vel)` makes a voice from a recipe.
- **Hits are found in the audio thread.** Notes come as voltages on eight lanes, and the jacks Kick, Snare, Closed, Open and Gate are read there, so each hit begins on its very sample.
- **Each recipe has a bus and a choke group:** the bus says which output jack has the drum, and drums of one choke group cut each other off.
- **MULTI is no replacement.** It has up to 16 samples, plays one note at a time per voice, and has none of KIT's drum sounds, separate outputs or cutting off.

## Decisions

### 1. The choice is kept with the module

A new field of `ModuleState`, beside `multi`, with its rules in `core/kitSounds.ts`:

```ts
/** What a drum of KIT plays instead of its own sound, and how. Whatever is missing is as usual. */
interface DrumSound {
  /** Plays the sound of another drum, by its note. */ drum?: number;
  /** Plays a sample, by its id. It goes before drum. */ sample?: string;
  /** The instrument the sample was made from, to make it again (phase 3). */ made?: { name: string; pitch: number };
  /** Semitones. */ tune?: number; /** A factor. */ decay?: number; /** A factor. */ gain?: number; /** −1 to 1. */ pan?: number;
}
type KitSounds = Record<number, DrumSound>; // ModuleState.kit, by note number, 35 to 81
```

- It changes the sound, so it belongs with the module and not in `Patch.drums`, which only lays the kit out for the hand. Undo, saving, copying and module presets then treat it like MULTI's samples.
- An entry that says nothing is dropped, so an untouched kit has no field.
- The knobs of the whole kit work on top: Tune and tune add up, Decay and decay multiply.

### 2. The pad keeps its role, whatever it plays

The output jack and the choke group stay those of the pad, not of the sound. A clap on the Kick 1 pad comes out of the Kick jack, and a sample on Closed hi-hat still cuts off the open one. The place left or right also starts as the pad's own.

### 3. Samples are played inside `KitDsp`

Playing them with `AudioBufferSourceNode`s beside the processor would be less code, but the page does not know in time when a trigger comes at a jack. In the processor all three kinds of hit work alike, as do choking, the outputs and the limit of 16 voices.

- A voice gets a third source beside the sine and the noise: a place in a sample, moved on by a step (tuning, and the sample's own rate) with linear interpolation.
- **Decay** can only shorten a sample: below 1 it fades it out sooner, above 1 it changes nothing. The knob's tooltip says so.
- **Tone** is a gentle low-pass below 0 and a high shelf above it, as a sample has no filter of its own to move.
- **Velocity** makes a sample louder by the same curve as the recipes.
- **A stereo sample** keeps its width in the mix, and is mono at a jack of its own, as those have one channel.

### 4. Each sample is sent to the audio thread once

A copy lies in a map of the audio thread, by its id, as the wavetables do (`audio/tableBank.ts`, decision 142). Two kits, or a kit of several tracks, share it.

- Only the first 10 seconds of a sample are used, which is long for a drum and keeps the memory of an iPad in bounds. The panel says so when a sample is cut.
- A copy goes when no kit uses it.
- Rendering to a file must wait until the samples have arrived (`host.track`), or the first hits would be silent. **Check this first in phase 2,** in Chrome and in Firefox, as messages and rendering run side by side.

### 5. A missing sample gives the drum's own sound

An instrument shared by link brings no samples. A silent kick would be a poor surprise, so the pad plays its own drum, is marked, and its tooltip says why.

### 6. An instrument is recorded once, not run

Running an instrument for each pad would cost as much as so many tracks. Instead one note of it is rendered and kept as a sample, which then follows decisions 3 to 5.

- `noteSound` (`audio/soundMatcher.ts`) already renders one note of an instrument. Move what is common into a file of its own, and have it render until the sound has died away, up to 10 seconds.
- The silence at the end is cut off. The level is kept, not evened out, so that it is as loud as the instrument was.
- The sample is named after the instrument and its note, such as *Deep kick C2*, and gets the category *Drum sounds*. The same instrument at the same note is not rendered twice.
- **What is lost, and must be said where it is chosen:** the sound is the same at each hit, only louder or softer, and it does not change when the instrument is changed later. *Make again* renders it anew.

### 7. A drum is called by what it plays

In the drum editor a row says *Cowbell* today. With a clap on it, the row and the pad say the new sound's name, and the tooltip says *In place of Cowbell, MIDI note 56*. So `drumName` and `drumTip` get the kit's sounds, in one function for the pads, the rows and the assistant.

## How it looks

A right-click or long press on a pad of KIT opens its sound, as does *Sound…* in the menu on a drum's name in the drum editor. For fingers and the keyboard there is also a button *Sounds…* on the panel; while its window is open, striking a pad shows that pad's sound.

```
Cowbell                                    ×
Sound   [Clap                          ▾]  ▶
        Its own sound
        Another drum      ▸
        A sample…
        An instrument…
Tune ◯   Decay ◯   Volume ◯   Pan ◯
[Back to its own sound]   [Reset all drums…]
```

- Every change is heard at once: the drum plays when a sound is chosen and when a knob is let go.
- An audio file can be dropped on a pad.
- A pad with a changed sound has a small mark.
- Choosing a sample uses the picker there is (`ui/samples/samplePicker.tsx`), and choosing an instrument the instrument menu.
- Each change is one undo step with a label, such as *Set Cowbell to Clap* or *Tuned Cowbell*.
- *Sound…* in the drum editor shows only where the track has exactly one KIT, as otherwise it is not clear which is meant.

## Phases

Each can be used by itself, and ends with the checks, the README, the guides and a record in decisions.md.

### Phase 1: other drums, and settings for each drum

- `core/kitSounds.ts`: the rules, `sanitizeKit`, the change functions, the names. `sanitize`, `core/compactPatch.ts` (share links) and the three functions of `core/modulePresets.ts`, which list their fields, keep the new one.
- `KitDsp`: `strike` takes the recipe from the entry, and the pad's own bus, choke group and usual place.
- The window, the menu entries, the marks and the names.
- *Reload instrument*, and an instrument loaded from anywhere, need no work, but get a test.

**Done when:** a kit with a clap on Cowbell sounds so live, in an exported file and after a reload; an untouched kit gives the very same samples as before; and an old song opens unchanged.

### Phase 2: samples

- The check of rendering in decision 4, before anything else.
- The third source in the voice, the map of samples, `samplesChanged`, and the fallback for a missing one.
- `samplesOf` (`core/multi.ts`) names the kit's samples. The lists of who uses a sample, frozen tracks and exported projects go by it.
- *A sample…*, and dropping a file on a pad.

**Done when:** a sample on a pad plays from a clip, a jack, the keys and a MIDI pad; the hi-hats cut each other off; the first hit of an exported file is there; and *Delete unused* leaves the sample alone.

### Phase 3: instruments

- Rendering one note, the search for one already made, *Make again*, and a message while it works.
- *An instrument…*, with the note to play, which starts at C2 for instruments in the category *Drums & percussion* and C4 for others.

**Done when:** each built-in drum instrument can be put on a pad and sounds as on its own track, within what decision 6 says is lost.

### Phase 4: the assistant

- Reading a kit's sounds, and an operation that sets one: another drum, a sample or the settings. Instruments only if phase 3 proves quick enough within a turn.
- Its texts change, so `docs/ai-eval.md` has to be run by hand afterwards.

### Later, if missed

- Several samples for one drum, chosen by velocity or in turn, so that rolls sound less alike.
- Ready-made sets of sounds, such as those of an old drum machine. With phase 1 they are only example instruments, and need no code.
- Sounds for notes outside 35 to 81.

## What could go wrong

- **Load on an iPad.** Reading a sample costs less than most recipes, but measure 16 voices at once with `tools/`, before and after.
- **`KitDsp` must stay self-contained,** as its source is loaded alone into the audio thread. The settings go to it as plain data.
- **Turning a knob of one drum sends the settings again.** Send only that drum's entry, and never the samples.
- **Clicks.** A sample that is cut off or fades early must go through the same fades as the other voices.

## Questions for the user

1. **Should a row in the drum editor show the new sound's name or the standard drum's?** Proposed: the new sound's, with the standard name in its tooltip.
2. **Should the right-click on a pad open the window at once, or a menu?** Proposed: the window at once, as there is little else to do with a pad.
3. **Is it fine that an instrument on a pad becomes a sample, and does not follow later changes?** Proposed: yes, with *Make again*.
4. **Should an instrument shared by link say that its samples are missing?** Proposed: yes, by the marks on the pads.
