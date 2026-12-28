# Plan: opening MIDI files, with General MIDI instruments

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md) for what must
not be "simplified". Status: **phases 1 to 4 are built**; the rest is not. The user has agreed to all the decisions.

## What the user asked for

> Plan midi-file input feature.
> - Implement instruments required to fulfill General MIDI (GM) Standard as built-in instruments.
>   - If implementing some instrument is not possible with the current modules, plan what kind of module are we missing.
>   - For these instruments, implement a built-in mapping from midi-patch number, which should also be shown in
>     instrument's property dialog as well as in instrument's tooltip.
>   - Note that some instruments have already been created for built-in song presets. For these, just update the midi
>     patch number.

## The short version

- A MIDI file opens as a new song: a track for each part, each with the built-in instrument for its GM program number.
- General MIDI level 1 has 128 melodic programs and one drum kit of 47 sounds. **23 programs are covered by instruments
  we have; 105 are new**, listed below with how to make each.
- **One module is missing: a drum kit** (KIT). Nothing today can play a different sound for each note.
- **Two existing modules must learn to play chords**, MACRO and SAMPLER, and **KEYS needs a velocity output for each voice**.
  They are small changes, and nearly every new instrument depends on them.
- What a song cannot hold yet (tempo changes, pitch bend, moving volume) is reported when a file is opened, and added in
  the last phase.

## What was found

Checked in the code on 2026-12-20, with 111 built-in instruments.

| Finding | What it means |
|---|---|
| Of the 55 built-in instruments that can be played by notes alone, 5 play chords | Chords in a MIDI file would lose all but one note |
| None of them uses velocity | Every note would be equally loud, so a file would sound flat |
| KEYS, MIDI-CV and TRACK IN have 4 voices; poly cables carry up to 8 | Piano parts with the pedal down need more than 4 |
| MACRO, SAMPLER and the drum modules are mono | MACRO's String and Modal models, which suit guitars, harps and mallets best, cannot play chords |
| A poly MACRO and SAMPLER need only `poly: true` in their definitions | Tried on a copy: both ran 4 voices through `PolyModule`, and all tests passed. **Not yet listened to**, nor measured on a real processor |
| Building 110 more instruments took about 20 ms, and today's take about 1.3 kB of source each | They can be made at start-up like the others; the app's file of 1.7 MB grows by roughly a tenth |
| A song has one tempo and one bar length, in quarter notes; notes have a velocity but no bends | See *What a file can hold that a song cannot* |
| `SongStore` ignores it when the browser's storage is full | A very large file could be lost on reload without a word: this must be said |

## Decisions

### 1. Where the sounds come from

**They are all synthesized with our modules**, as today's instruments are. The app stays one small file that works
offline, there are no samples to license, and every instrument can be opened and changed, which is the point of the app.
The price is honesty about realism: organs, bells, basses, leads, pads and plucked strings come out well, while piano,
saxophone, trumpet and solo violin will be recognizable rather than lifelike.

The alternative was a SoundFont, which is a file of recorded instruments. A usable one is several to hundreds of MB, against
1.7 MB for the whole app. If realism matters later, let the user load their own `.sf2` file (see *Later*).

### 2. The drum kit

**One new module, KIT**, holds the whole GM drum map. The alternative was a module that turns notes into
gates, patched into 47 drum modules. That is more in the spirit of a modular, but the rack would be huge, it would cost the
processor far more, and most of the sounds have no module of their own.

### 3. Which instrument a program gets

Exactly **one built-in instrument for each program number**, held by a test. Other instruments have no number. Users can set
the number on instruments of their own, and the import dialog offers those too, but the built-in one is the default.

### 4. Numbers are shown from 1

Files count programs from 0; GM's own lists and most keyboards count from 1. The app stores and shows **1–128**, and only the
file reader knows about 0. Drums have no program number in GM: they are whatever is on channel 10, so KIT's instrument is
marked `'drums'`.

### 5. Reading the file ourselves

A MIDI file is a simple format, and the reader is about 200 lines that can be tested without sound. No library is needed.

## The program number

- `Patch.gm?: number | 'drums'`, next to `category`. `sanitize` must keep it (whole numbers 1–128, or `'drums'`),
  `compactPatch` already does, and so must everything that copies an instrument's details: `InstrumentInfo` and `withInfo`,
  `Preset`, `LoadInstrument`'s `info`, and `example()` in `songKit.ts`.
- `core/generalMidi.ts` (pure): the 128 names, the 16 families, the 47 drum names, and `gmLabel(41)` →
  "General MIDI 41 · Violin".
- **Instrument properties**: a *MIDI program* field under Category: a list grouped by family, with *None* first. It is locked
  for built-in instruments, as their category is.
- **Tooltips**: the same label as a line under the name, wherever an instrument's tooltip is shown: menu, palette, the
  toolbar's name, tracks, and the chips in a song's tooltip. All of them come from `instrumentTip` and `instrumentChips.tsx`.
- **Finding them**: search matches the GM name and number too, so "oboe" or "69" finds it. The Instrument menu gets a
  *General MIDI* sub-menu by family. Without it, about 110 more names would swamp the categories.

## Changes to modules

### Must have

| Module | Change | Why |
|---|---|---|
| **KIT** (new) | See below | Drums cannot be done today |
| **MACRO**, **SAMPLER** | `poly: true` | Chords of plucked, struck and sampled sounds |
| **KEYS** | A *P Vel* jack, as TRACK IN and MIDI-CV have | Velocity for each voice. Without it one loud note changes a whole chord |
| **KEYS**, **TRACK IN** | A *Voices* setting, 4 or 8, with 4 as now | Pedalled piano and long releases. `polyLayout` must then take a jack's width from the module's settings, not only from its definition |

Velocity itself needs no new module: a second poly VCA with P Vel into its CV scales each voice, and P Vel can open the VCF
a little too. The VCA is `touch(level)` in
`presets/parts.ts`. Phase 5 can add a helper for the rest of a voice, once the new instruments show what they share.

**MIX, ATTEN, LFO and NOISE stay mono on purpose** (MIX has since been given a Poly button, off by default: decision 192). Making MIX poly would change how existing racks sound. A poly VCA with
nothing in its CV does the job of a level knob for each voice, and several cables into one input add up.

### KIT, the missing module

- Takes notes like KEYS does: it is a `NoteReceiver`, and `noteTargets` counts it among the keyboards. It also plays from the
  computer keyboard and MIDI, so it can be recorded.
- Plays notes 35–81 each with its own sound, loudness from velocity. Up to 16 sound at once, the oldest giving way.
- One self-contained DSP class (`audio/kitDsp.ts`, decision 7) with about ten recipes and a table giving each drum its recipe
  and numbers. MACRO's kick, snare and hat models are a start.
- Closed and pedal hi-hat cut off the open one; likewise the two whistles, guiros, cuicas and triangles.
- Knobs: Tune, Decay, Tone, Level. Jacks: L and R, and separate outputs for kick, snare, hats and the rest, so that they can
  be treated differently. The panel shows a pad for each drum, which plays it and lights up.

| Recipe | Drums (note numbers) |
|---|---|
| Sine with falling pitch | Bass drums 35, 36 · toms 41, 43, 45, 47, 48, 50 |
| Two tones and noise | Snares 38, 40 · timbales 65, 66 |
| Filtered noise, short | Side stick 37 · hand clap 39 · maracas 70 · cabasa 69 · tambourine 54 |
| Square cluster and noise | Hi-hats 42, 44, 46 · crash 49, 57 · ride 51, 59 · china 52 · splash 55 |
| Struck metal | Ride bell 53 · cowbell 56 · agogos 67, 68 · triangles 80, 81 |
| Struck skin | Bongos 60, 61 · congas 62, 63, 64 |
| Struck wood | Claves 75 · wood blocks 76, 77 |
| Scrape (a row of clicks) | Vibraslap 58 · guiros 73, 74 |
| Gliding tone | Whistles 71, 72 · cuicas 78, 79 |

### Would be better with (*later, not needed*)

- **BLOW**, a physical model of a blown or bowed tube or string. Saxes, trumpets, reeds and solo strings can be made from
  oscillators, filters and noise, as Flute and Synth violin are now, but that is where they will sound least real.
- **NOTE MAP**, which gives chosen notes a gate each, for building a kit from modules.

## The 128 programs

*Have* means an instrument we have, which gets the number. "chords" after it means that it plays one note at a time today and
must be rewired for P V/O and P Gate, as it is a chord instrument in GM. Saved songs keep their own copies, so none of them
changes. All others are new, under their GM name. All get velocity.

How to make them, in short: **string** and **modal** are MACRO's models; **FM** is one VCO into another's FM with an envelope on
the amount; **sub** is VCO, VCF, VCA and ADSR; **add** is sines at chosen harmonics.

| # | Program | Instrument or recipe |
|---|---|---|
| | **Piano** | |
| 1 | Acoustic Grand Piano | Have: Sampled piano (chords) |
| 2 | Bright Acoustic Piano | Piano sample, highs raised with SVF |
| 3 | Electric Grand Piano | Piano sample under a soft FM tone |
| 4 | Honky-tonk Piano | Two piano samples, slightly out of tune |
| 5 | Electric Piano 1 | Have: Tremolo keys (chords) |
| 6 | Electric Piano 2 | Have: Phaser keys (chords) |
| 7 | Harpsichord | Have: Lute keys |
| 8 | Clavinet | Sub: narrow pulse, quick filter, no sustain |
| | **Chromatic percussion** | |
| 9 | Celesta | FM at 4:1, soft, medium decay |
| 10 | Glockenspiel | Modal, high, long ring |
| 11 | Music Box | Modal, high, thin, with a click |
| 12 | Vibraphone | FM at 4:1, long, with slow tremolo from RING and LFO |
| 13 | Marimba | Modal, dark, short |
| 14 | Xylophone | Modal, bright, very short |
| 15 | Tubular Bells | Have: Ring bell (chords) |
| 16 | Dulcimer | Two strings, slightly out of tune |
| | **Organ** | |
| 17 | Drawbar Organ | Have: Drawbar organ (chords) |
| 18 | Percussive Organ | Add, with a short third harmonic at each start |
| 19 | Rock Organ | Add, through FOLD drive and a fast CHORUS |
| 20 | Church Organ | Add over three octaves, big PLATE |
| 21 | Reed Organ | Sub: narrow pulse, gentle filter |
| 22 | Accordion | Two pulses out of tune, slow swell |
| 23 | Harmonica | Narrow pulse, band-pass, vibrato |
| 24 | Tango Accordion | Accordion, brighter, an octave added |
| | **Guitar** | |
| 25 | Acoustic Guitar (nylon) | String, dark |
| 26 | Acoustic Guitar (steel) | Have: Macro pluck (chords) |
| 27 | Electric Guitar (jazz) | String, low-passed, a little CHORUS |
| 28 | Electric Guitar (clean) | String, bright, CHORUS |
| 29 | Electric Guitar (muted) | String, very short |
| 30 | Overdriven Guitar | String, held, into FOLD drive |
| 31 | Distortion Guitar | As above, more drive, then VCF as a cabinet |
| 32 | Guitar Harmonics | String an octave up, thin, long |
| | **Bass** | |
| 33 | Acoustic Bass | String, low, dark, with a thump |
| 34 | Electric Bass (finger) | String, low, round |
| 35 | Electric Bass (pick) | String, low, bright click |
| 36 | Fretless Bass | Sub: triangle, slow attack, vibrato |
| 37 | Slap Bass 1 | String, hard, with a filter snap |
| 38 | Slap Bass 2 | As above, popped: brighter and shorter |
| 39 | Synth Bass 1 | Have: Fat bass |
| 40 | Synth Bass 2 | Have: Fuzz bass |
| | **Strings** | |
| 41 | Violin | Have: Synth violin |
| 42 | Viola | Synth violin, darker |
| 43 | Cello | Have: Synth cello |
| 44 | Contrabass | Synth cello, darker, slower |
| 45 | Tremolo Strings | Chorus strings with fast tremolo |
| 46 | Pizzicato Strings | String, short, with PLATE |
| 47 | Orchestral Harp | Have: Plucked string (chords) |
| 48 | Timpani | Modal, low, with a soft noise at the start |
| | **Ensemble** | |
| 49 | String Ensemble 1 | Have: Chorus strings (chords) |
| 50 | String Ensemble 2 | Have: String pad (chords) |
| 51 | Synth Strings 1 | Have: Poly PWM strings |
| 52 | Synth Strings 2 | Sub: saws through a phaser |
| 53 | Choir Aahs | Have: Choir pad (chords) |
| 54 | Voice Oohs | Choir sample through a dark filter |
| 55 | Synth Voice | MACRO vowels, steady |
| 56 | Orchestra Hit | Saws over three octaves and noise, very short |
| | **Brass** | |
| 57 | Trumpet | Sub: saw, filter opens after the start, vibrato |
| 58 | Trombone | Trumpet, lower, rounder, slight slide |
| 59 | Tuba | Trombone, lower, dark |
| 60 | Muted Trumpet | Trumpet through a narrow band-pass |
| 61 | French Horn | Sub: soft saw, dark, slow |
| 62 | Brass Section | Have: Brass section (chords) |
| 63 | Synth Brass 1 | Sub: two saws, quick filter swell |
| 64 | Synth Brass 2 | As above, softer |
| | **Reed** | |
| 65 | Soprano Sax | Pulse and saw, formant from SVF, breath noise |
| 66 | Alto Sax | As above, formant lower |
| 67 | Tenor Sax | As above, lower, more breath |
| 68 | Baritone Sax | As above, lowest, rasp from FOLD |
| 69 | Oboe | Narrow pulse, nasal band-pass |
| 70 | English Horn | Oboe, lower, darker |
| 71 | Bassoon | Narrow pulse, low formant |
| 72 | Clarinet | Square wave, low-passed, soft start |
| | **Pipe** | |
| 73 | Piccolo | Flute an octave up, brighter |
| 74 | Flute | Have: Flute |
| 75 | Recorder | Triangle, little breath, no vibrato |
| 76 | Pan Flute | Triangle with a puff of noise at the start |
| 77 | Blown Bottle | Sine with much breath |
| 78 | Shakuhachi | Breath, then tone, pitch rising into the note |
| 79 | Whistle | Sine with vibrato |
| 80 | Ocarina | Sine, round, soft start |
| | **Synth lead** | |
| 81 | Lead 1 (square) | Sub: square |
| 82 | Lead 2 (sawtooth) | Have: Unison trio |
| 83 | Lead 3 (calliope) | Triangle and breath |
| 84 | Lead 4 (chiff) | Square with a noise puff |
| 85 | Lead 5 (charang) | Saw through FOLD, plucked start |
| 86 | Lead 6 (voice) | Have: Vowel lead |
| 87 | Lead 7 (fifths) | Two saws a fifth apart |
| 88 | Lead 8 (bass + lead) | Saws two octaves apart |
| | **Synth pad** | |
| 89 | Pad 1 (new age) | FM bell over a soft pad |
| 90 | Pad 2 (warm) | Sub: saws, dark, slow |
| 91 | Pad 3 (polysynth) | Have: Poly cable pad |
| 92 | Pad 4 (choir) | Choir sample and soft saws |
| 93 | Pad 5 (bowed) | Modal, swelling in |
| 94 | Pad 6 (metallic) | RING tones, slow |
| 95 | Pad 7 (halo) | Vowels through a phaser |
| 96 | Pad 8 (sweep) | Saws, filter moved slowly by LFO |
| | **Synth effects** | |
| 97 | FX 1 (rain) | Plucked sines with echoes |
| 98 | FX 2 (soundtrack) | Fifths, slow swell |
| 99 | FX 3 (crystal) | Have: Electric bell (chords) |
| 100 | FX 4 (atmosphere) | Nylon guitar over a pad |
| 101 | FX 5 (brightness) | FM pad, bright |
| 102 | FX 6 (goblins) | Slow sweep with pitch wobble |
| 103 | FX 7 (echoes) | Soft tone through DDL-2 |
| 104 | FX 8 (sci-fi) | RING and LFO, wide |
| | **Ethnic** | |
| 105 | Sitar | String, buzzing from FOLD, a drone string |
| 106 | Banjo | String, bright, short |
| 107 | Shamisen | String, hard, noisy start |
| 108 | Koto | String, bright, long |
| 109 | Kalimba | The built-in kalimba sample |
| 110 | Bagpipe | Two narrow pulses, no change in loudness |
| 111 | Fiddle | Synth violin, brighter, quicker |
| 112 | Shanai | Oboe, sharper, pitch slides |
| | **Percussive** | |
| 113 | Tinkle Bell | Modal, very high |
| 114 | Agogo | Modal, two partials, short |
| 115 | Steel Drums | FM, quick fall in brightness |
| 116 | Woodblock | Modal, very short |
| 117 | Taiko Drum | KICK, low, with noise |
| 118 | Melodic Tom | Built: *Melodic tom* (*Kick drum* has no number any more) |
| 119 | Synth Drum | Sine with a long fall in pitch |
| 120 | Reverse Cymbal | Noise and squares with a rising FUNC |
| | **Sound effects** | |
| 121 | Guitar Fret Noise | Band-passed noise, sliding |
| 122 | Breath Noise | Pink noise, soft swell |
| 123 | Seashore | Noise, volume and filter moved by slow LFOs |
| 124 | Bird Tweet | Sine, pitch moved by two LFOs |
| 125 | Telephone Ring | Two tones switched by a fast LFO |
| 126 | Helicopter | Noise chopped by an LFO |
| 127 | Applause | MACRO particles, many, with noise |
| 128 | Gunshot | Noise burst through FOLD, PLATE tail |

No melodic program needs a module we do not have. Of the instruments made for the example songs, *House stabs* and the three
gated ones (*Gated tops*, *Gated acid*, *Gated bells*) fit no GM program and get no number.

**Levels.** GM files expect their instruments to be about equally loud. Render one note and one chord of each, offline, and
set their levels to match; keep the check as a script or a hidden page, as the tests have no real sound.

**Processor.** Measured at the end of phase 2 by rendering offline, as a share of the time the sound lasts; above 100% cannot
play live. The user's computer, 48 kHz, four notes at a time:

| What | Cost |
|---|---|
| One-note instruments (Flute, Fat bass, Vowel lead) | 2–3% each, the solo strings 5% |
| Sampled piano, 8 voices | 3% |
| MACRO and the choir sample, 4 voices | 5–6% |
| One or two VCOs with a filter, 4 voices | 9–11% |
| The harp and the bells, 8 voices | 12–15% |
| The example songs | 11–40% |
| **16 tracks of these instruments** | **about 175%**, and about 265% when all of them play chords |

**Voices that rest** (*built* after phase 2, see decision 22) brought that down. Sixteen tracks of the chord instruments, as a
share of real time, before and after:

| The song | Before | After |
|---|---|---|
| Silent | 167% | 30% |
| Each track plays a third of the time | 171%* | 112% |
| Every track plays eight notes a second, so that nearly every voice sounds | 219% | 169% |
| The example songs | 11-40% | 8-23% |

\* Measured with the faster oscillator already in, so the real figure before was higher.

So **sixteen busy tracks of these instruments still cannot play live**. About eight should, by these figures. What is left is mostly voices
that do sound, with their long releases.

- A MACRO voice sleeps by itself between notes, but the browser still calls its processor: 64 sleeping voices cost about 20%.
- New instruments use samples, MACRO or one VCO where they can, 8 voices only where notes ring on, and PLATE only where it
  *is* the sound.
- The import dialog says when a song is likely to be too heavy.

## Opening a file

*Import MIDI file…* in the Song menu, in Song properties → Export / Import, and by dropping a `.mid` file on the Tracks view.
It **replaces the song** as opening any song does, with Undo, or adds its tracks to the song there. A dialog first shows:

- the name, length, tempo and bar length;
- a row for each part: a tick to include it, its name, the number of notes, and its instrument, which can be changed;
- what will be left out or simplified, in plain words.

| In the file | In the song |
|---|---|
| Format 0, 1 (2 is refused, with a reason) | One track for each track, channel and program that has notes |
| Channel 10 | A track with the GM drum kit |
| Program changes | The program in force at the part's first note. A part that changes program becomes two tracks |
| No program at all | Program 1, as GM says |
| Ticks | Beats, exactly |
| Note on and off, also note on with velocity 0 | Notes. The same pitch twice at once: first on, first off |
| Sustain pedal | Longer notes, up to where the pedal lifts |
| Volume and expression at the start | The track's volume. GM's curve: gain = (v / 127)², with 100 as the app's 100% |
| Pan at the start | The track's pan |
| Track names, text | The track's name; the song's name is the file's. Try UTF-8, then Latin-1 |
| Rests of two whole bars or more | A new clip, so the timeline shows the form of the song |

**Limits**: 5 MB for the file and 50,000 notes, each with a message. If the browser's storage is full, say that the song is
not kept, and offer to export it. That check belongs in `SongStore`, for every song.

### What a file can hold that a song cannot

| | First version | Phase 6 |
|---|---|---|
| Tempo changes | The tempo that lasts for most of the notes (built so, as many files set a first tempo for one beat only), and a warning. The notes stay right against the bars | A tempo map |
| Bar length changes | The first one | Keep |
| 6/8, 7/8 | 6/8 is 3 beats to a bar; 7/8 does not fit whole beats, so the next whole one is used and it is said | Bars of any length |
| Pitch bend, modulation | Left out, and counted in the warning | Lanes in a clip, through new Bend and Mod jacks |
| Volume and pan that move | The value at the start | The same lanes |
| Reverb and chorus sends, SysEx, other controllers | Left out | Left out |

**The tempo map** (phase 6): `Song.tempos?: { beat, bpm }[]`. `nextSpans` already cuts time into stretches at the loop, and each
`Span` carries its own speed, so it can cut at tempo changes too. Everything that multiplies by `bpm` must then ask the map:
`NoteRecorder`, the count-in, the metronome and `secondsOf` for exports.

## Phases

Each ends with `npm run check`, a look and a listen in the browser, the README, and something usable.

1. **The program number** (*built*)**.** `core/generalMidi.ts`, `Patch.gm`, the dialog, tooltips, search and menu. Numbers on the 23
   instruments we have. Test: every number once; the field survives `sanitize`, files, links and Undo.
2. **Chords and velocity** (*built*)**.** Poly MACRO and SAMPLER, KEYS *P Vel*, 8 voices, the `gmVoice` helper; the 12 instruments marked
   "chords" rewired, and all 23 given velocity. Measure the processor with 16 tracks.
   *Voices that rest* (see *Processor*) was added after that measurement, and is *built* too.
3. **Opening files** (*built*, see decision 23)**.** The reader (`core/midiFile.ts`) and the mapping (`core/midiImport.ts`), both pure; the dialog
   (`ui/midiImport/`). Until phase 5 a program without an instrument gets the nearest one in its family, and it says so.
   Test with files built in the tests, plus broken ones: cut short, with wrong lengths, and empty.
4. **KIT** (*built*, see decision 24), and two instruments with it: *GM drum kit*, which is played from a track, and a showcase (*Drum kit tour*),
   which plays by itself: a groove whose sections bring out the kick and snare, the hi-hats with their choke, the toms and
   cymbals, and the hand percussion, with the kit's separate outputs treated differently. It explains the kit in its
   description. Only *GM drum kit* is marked `'drums'`.
5. **The 105 instruments** (*built*, see decision 25)**,** in four batches that can each be listened to: keys, mallets and organs (2–24) · guitars,
   basses, strings and voices (25–56) · winds and leads (57–88) · pads, effects and the rest (89–128). One file for each
   batch in `src/presets/gm/`. Match their levels at the end.
6. **Tempo map, then bend and modulation** (*built*, see decisions 26 and 27)**.** Each is a piece of its own. Bends and wheel moves
   played live are heard but not recorded yet.

Writing MIDI files was added later (*built*, see decision 32).

Phase 3 comes before the instruments so that real files can be played early and show which instruments matter most.

### Later

Recording the wheels into the lanes; loading a SoundFont; BLOW and NOTE MAP; drum names beside the piano roll's keys; GM level 2.

## Traps

- KEYS with *P Vel* patched must keep *Vel* as it is: existing racks use it.
- `noteTargets` sends notes to **every** KEYS and MIDI-CV. KIT in a rack with KEYS gets them too, so a kit layered with a synth
  plays both. Say so in KIT's help.
- A note held by the sustain pedal takes a voice. Long pedals with 4 voices will cut notes, so prefer 8 for pianos and harps.
- Built-in names are reserved (`isPresetName`, until decision 186). About 106 new ones may clash with instruments that users have saved: keep
  those working, and let the saved one be loaded and renamed as any other.
- Do not put song files found on the web into the repository without checking their licence; the tests build their own.
