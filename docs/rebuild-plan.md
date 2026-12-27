# Plan: rebuilding a recorded song as tracks

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 69, 71, 78, 91 to 94, 99, 130, 146, 151 and 152.
Status: **all phases are built** (decisions 158 to 162, 165 and 166), with the proposed answers to the questions at the end. What is still to be tried, and what is known to be weak, is under [Where it stands](#where-it-stands), which is for whoever goes on with this.

## Where it stands

Written on 2026-12-27, for handing the work over.

**In the code but perhaps not committed:** phase 6, and the shared audio contexts of phase 5. See `git status`; the user commits themself.

**Phase 5, file by file:**

| File | What it does |
|---|---|
| `core/knobSearch.ts` | Two ways to search among numbers from 0 to 1: one knob at a time (`KnobWalk`), and a cloud of tries (`KnobSearch`, CMA-ES) |
| `core/soundMatch.ts` | Which knobs shape a sound (`shapingKnobs`), and the search itself (`matched`), given a way to play a note |
| `core/soundParts.ts` | The notes of a recording to choose from, from its hits |
| `audio/soundMatcher.ts` | Plays the notes (`renderAtOnce`) and compares them in the worker (`soundAnalysis.printOf`) |
| `presets/playable.ts` | The instruments of a category that play notes |
| `ui/match/` | The dialog; App opens it (`matching`) from the Instrument menu and a track's dropdown |
| `core/ai/matchTool.ts`, `ai/instrumentMatcher.ts` | The assistant's `match_sound`, joined in `ui/ai/useAssistant.ts` |
| `tools/matchTrial/` | The bench: `npx vite build --config tools/matchTrial/vite.config.ts` after the app, then `dist/match-trial.html?part=1/5&seed=3` in five tabs. It has buttons to listen |

**Open, in the order to take it:**

1. **Memory in Firefox while a search runs.** Each note is an offline audio context of its own, and Firefox gives them back late: with about 400 notes the page grew to between 1 and 4 GB, and fell to about 0.4 GB once it could rest. A page that played 2000 notes on end reached 14 GB and crashed. That was before processors closed their ports when destroyed (`DspModule.destroy`) and renders took their engine apart (`Engine.dispose`), and since then nothing is kept for good. But the height during a search is only held down by the number of notes (`TRIES` in `matchDialog.tsx` and `instrumentMatcher.ts`). Pausing 1.5 s after each 50 notes did not help. Since then six tries share a context, as tracks with output channels of their own, and three such contexts run side by side (decision 165). Playing 240 notes on end that way took as long as before and a third of the memory (1.0 GB instead of 3.3). A real search gains less, as the walk of one knob at a time still plays single notes: one search of an instrument, cut off after 75 seconds, reached 2.2 GB instead of 2.7. Not tried: a search in a frame that is thrown away. Not measured at all on an iPad, where a page gets far less memory.
2. **By ear.** The user has yet to judge the found sounds, in the bench or the dialog, and whether they beat the assistant's own shaping.
3. **The assistant's part** was tested only with made-up searches, as it needs the user's key: cases 114 to 116 of [ai-eval.md](ai-eval.md).
4. **Phase 4's goal:** whether the user recognises three of five songs from the tracks alone.
5. **Phase 6's goal,** by ear: the drums and bass of two real songs played by their own sounds. The bench is `npx vite build --config tools/aloneTrial/vite.config.ts` after the app, then `dist/alone-trial.html?part=1/4` in four tabs, with buttons to listen.
6. **Whether a hi-hat stands alone** is told less surely than for a bass note, as the bench shows (see phase 6).

## What the user asked for

> Given a sample that contains a song played by multiple instruments. How well can the current assistant replicate the original instruments used to create that song and create multiple tracks with those instruments that sound the same as the original? Could something be done to improve this capability?

> We want to keep the application small and use minimal amount of external components.

## The short version

- **From a recording the app finds** the tempo, the bars, the key, the chords, the drums, the bass and, less surely, the lead.
- **It writes them as tracks** beside the recording, with instruments that the assistant, or a search in the app, brings nearer to what is heard.
- **All of it is our own code,** in `core/analysis/`, on the FFT there is. No model, no library, no download. Expect some tens of kilobytes on 4.8 MB.
- **It is a draft to work on, not a copy.** Without a trained model there are no clean stems, no voice by itself, and no sure notes of the inner parts. The app says so where it is offered.
- Each phase is useful by itself, so the work can stop after any of them.

## What was tried

Rough versions, written on 2026-12-27, were run on 16 seconds from the busiest part of ten example songs, whose notes are known. Drums are counted right within 70 ms.

| Song | Tempo, found | Key, found | Chords right | Kick | Snare | Hi-hat | Bass right (any octave) |
|---|---|---|---|---|---|---|---|
| House arrangement | 124, 124 | C minor, C minor | 100% | 96% | – | – | 81% (98%) |
| Neon harbour | 132, 132 | E minor, E minor | 100% | 96% | 39% | 79% | 64% (93%) |
| Stage lights | 118, 118 | D minor, F major | 100% | 96% | 42% | 89% | 88% (99%) |
| One bar, many chords | 104, 104 | A minor, C major | 71% | 97% | 41% | 91% | 61% (89%) |
| Rubber ball | 140, 140 | G major, G major | 100% | 100% | 48% | 65% | 80% (100%) |
| Waltz in the middle | 116, 116 | D major, **E major** | 94% | 100% | 40% | 98% | 74% (79%) |
| Chance of rain | 84, 84 | D major, D major | 50% | 86% | 17% | 99% | 62% (71%) |
| Greensleeves | 96, **128** | A dorian, A minor | 96% | – | – | 54% | 70% (72%) |
| Canon in D | 60, **120** | D major, D major | 38% | – | – | – | 100% (100%) |
| Bending light | 108, 108 | B minor, D major | 100% | 100% | 39% | 79% | 75% (97%) |

What it means:

- **These figures flatter.** The songs are clean synths of our own. The chords and the bass were read on the *true* beat, not on the one found. Chords count as right by their root and major or minor only. Real recordings, with voices, reverb and mastering, will do worse, and none has been tried.
- **Tempo is ready to build on.** The two misses are of the usual kind, double, and 4 beats for 3. So the user gets to choose between the likeliest.
- **The key is often mistaken for its relative,** which has the same notes (three of ten). The chords, where they begin and end, should settle that.
- **Chords work where they last,** and fail where they are more than triads (*Chance of rain*) or where the parts run (*Canon*).
- **Kick and hi-hat are good, snare is not:** a rise in the middle also comes from every plucked note. It needs its own rule.
- **The melody finder is no way to the bass or the lead.** Run on the lows it got 12 to 54% of the bass. Read on the beat grid instead, by how the harmonics of each pitch stand out, the bass got 61 to 100%.
- **All notes at once are not good enough to write:** about half of what was found was right (26 to 65%), and in most songs more was missed than found. So chords are written from the chord track, not note by note.
- **Time:** about 4 s for 16 s of sound, unhurried code in Node. A song of four minutes would take a minute, so it goes in a worker, with its progress shown and a way to stop.

## What is there now

| There is | Where | For this |
|---|---|---|
| FFT, spectra, pitch, facts of a sound | `core/analysis/` | The base of everything here |
| Hits and their strength | `core/onsets.ts` | Finds *when*, not *what*; the drums need bands of their own |
| The worker and what it keeps for each sample | `audio/soundAnalysis.ts`, `workerRunner.ts` | One more kind of job |
| Recordings that follow the tempo | `AudioTake.bpm`, `paces`, `core/hitStretch.ts` | The recording can lie on the bars found |
| Key, chords, sections, tempo changes in a song | `core/songKey.ts`, `chordTrack.ts`, `tempo.ts` | What is found has a place to go |
| Rendering one test note or some bars | `ai/songMeasurer.ts`, `ai/soundAnalyst.ts` | The other side of a comparison |
| Passes of the assistant over a new song | `core/ai/improve.ts`, `ui/ai/improver.ts` | The same way of working, with another aim |
| MULTI, and cutting a recording at its hits | `core/multi.ts`, `core/slices.ts` | Sounds taken from the recording |

## Decisions

### 1. The app does the listening, the assistant does the choosing

What can be worked out, is worked out by rules in `core/analysis/`, and needs no key. The assistant gets the result as text, chooses and shapes instruments, and mends what does not fit together. Without the assistant the user still gets tracks, with plain instruments.

*Instead:* let the assistant work it all out from numbers. It cannot hear, has 25 rounds for an answer, and would invent notes.

### 2. Everything found says how sure it is

Each result has a sureness, and close seconds where there are any: 96 or 128 beats a minute, A minor or C major. What is unsure is shown as a question in the dialog, or left out. No part is written that is mostly guessed: a missing track is better than wrong notes that somebody has to find.

### 3. Parts are made easier to hear, not separated

Drums and pitched sounds are told apart in the spectrum (a drum hit stands upright in it, a tone lies along it), the bass by its range, and what is in the middle by comparing left and right. This is only used to find notes. It is not offered as splitting into stems, as each part still has traces of the others.

Someone who has stems, from another program, can use them: each step also takes a recording of one part, and does much better there.

### 4. Pitched parts are read on the beat grid

First the beat, then what sounds on each sixteenth. It is far surer than following the pitch freely, and gives notes that are in time. So nothing pitched is written before the beat is settled, by the app or by the user. Live playing that drifts gets the beat followed, as `core/melodyBeats.ts` does for a singer, and tempo changes in the song.

### 5. The recording stays, as the first track

It lies on the bars found, so that one hears both, and *S* and *M* compare them. The new tracks come under it in a group. Everything is one undo step.

### 6. Alike means one number with its reasons

`likeness` (`core/analysis/likeness.ts`) compares two sounds after bringing them to the same loudness: the spectrum in bands as wide as the ear's, its course over time, the attack and the noise. It gives 0 to 100, and where they differ most: "too bright above 3 kHz, attack 30 ms slower". The search of phase 5 climbs by the same number.

Of a mix it can only compare what stands alone, so the app looks for such moments (decision 7), or compares whole mixes.

### 7. Sounds come from moments that stand alone

For each part the app finds where it is heard with the least of the others: the bass between chords, a kick alone, the last chord ringing on. These moments are what instruments are compared with, and what a MULTI is made of. If there is none, the app says so, and the instrument is chosen by the kind of part only.

### 8. What it is called

*Rebuild as tracks…* in the menu of a recording, in the sub-menu *Notes* of phase 3, and in the menu of a stored sample. The dialog says what to expect: "a draft with the tempo, chords, drums and bass; not a copy". It also reminds that a song made by others needs their permission before the result is shared.

## Phases

### Phase 1: how alike two sounds are

`core/analysis/likeness.ts` with its tests. `analyze_sound` gets `like`: a sample, or seconds of one, to compare a track or a test note with. The prompt's part on replacing instruments uses it.

**Done when** the assistant, given a sample of one synth note, makes an instrument whose likeness it raises round by round, and the user agrees by ear that a higher number is nearer.

### Phase 2: tempo, bars, key and chords

`core/analysis/beats.ts`, `chroma.ts` and `chordsHeard.ts`. *Find tempo and chords…* in the menu of a recording, under *Beat*: it shows what was found with the close seconds, and on *Use* puts the recording on the bars and writes the tempo, the key and the chord row. A metronome over the recording lets the user check the beat before. The assistant is told the same by `analyze_sound`.

Also a small bench, `tools/heardTrial/`, that renders the example songs and prints the table above, so that every later change is measured. It uses the *found* beat.

**Done when** the bench gets the tempo of nine of the ten songs, the key or its relative of nine, and chords as good as in the table on the beat it found itself; and five real recordings, chosen by the user, get the right tempo in four.

**Stop here and look** at how the real recordings did. If the chords are mostly wrong there, phases 3 and 4 are smaller: drums and bass only.

### Phase 3: drums and bass as notes

**Built** (decision 160). On half a minute of each example song that has the part, on average: kick 86%, snare or clap 79%, hi-hat 82% (short of its goal of 85%), the bass the right note in the right octave 76% of the time. The rules were tuned on these same songs, so others will do worse. What is weakest: whether a bass note is struck again or held (about 60%), whether a hi-hat is open, and orchestras.

`core/analysis/drumsHeard.ts` (kick, snare or clap, closed and open hi-hat, with how hard each is struck) and `bassHeard.ts`. The user gets *Make notes from its drums* and *Make notes from its bass* beside *Make notes from its melody*, which moves from *Pitch* to a sub-menu *Notes* with them, as the menu is long. The assistant gets operations like `addMelody`. The patterns that come back are used: a bar heard eight times is surer than one heard once.

The snare needs what the trial lacked: noise at once in the middle and the highs, which a plucked note does not have, and the pattern of the bars.

**Done when** the bench gets kick and hi-hat at 85% or more, snare at 70%, and bass at 75% in the right octave, on average.

### Phase 4: *Rebuild as tracks…*

**Built** (decision 161). A lead stands out clearly enough in few songs, so it is mostly left out.

The dialog, the group of tracks, and a lead where one voice stands out clearly. Chords become a track that plays the chord row, in the rhythm in which the pitched part gets louder. Where the assistant is enabled, a box has it choose and shape the instruments, in passes as for a MIDI file: sounds, then mix, then a check against the recording with `like`. Sections, where the music comes back.

**Done when** the user recognises three of five songs from the tracks alone.

### Phase 5: finding the sound by trying

`core/soundMatch.ts`: from a target and an instrument, change the knobs that shape its sound, a few at a time, render the note, keep what is more alike. *Match to a recording…* in the Instrument menu, and a tool for the assistant, which picks the instrument to start from and the knobs. A render of a note takes a small part of a second, so a few hundred tries fit in a minute or two. It runs only while asked, with its progress and *Stop*, and is one undo step.

It starts from several built-in instruments of the right kind, as a search from one gets stuck.

**Built** (decision 162). On the bench, with ten knobs turned at random and all 400 notes played, eight of ten instruments came back to 83 or more of 100 alike, the others to 72 and 77. With the limit of 60 seconds, and five searches and the tests sharing the computer, only 200 to 400 notes were played: seven came to 83 or more, the others to 67, 76 and 79. Whether 83 is “sounding like the original” is for the user’s ears, and it was not compared with the assistant’s own shaping.

**Done when** it brings an instrument with ten knobs turned at random back to sounding like the original in eight of ten tries, and beats the assistant's own shaping by likeness and by ear.

### Phase 6: instruments from the recording

The moments of decision 7 put on the keys of a MULTI, each at its note, with a loop where it is steady; drum hits likewise, as KIT makes its sounds itself and plays no samples. The dialog of phase 4 offers it for each part: *a built-in instrument*, or *sounds of the recording*. The traces of other instruments are in them, so the user hears each before.

**Built** (decision 166): `core/analysis/aloneHeard.ts` finds the moments, `steadyLoop.ts` the loops, `core/recordedSounds.ts` makes the MULTI and `ui/tracks/recordedSounds.tsx` is the list in the dialog. On the bench, 32 beats of the example songs were compared with the same moments of the track rendered alone. The bass notes that the app calls nearly alone were 87 of 100 alike (five notes, all of one song), the others 47 (32 notes). Most songs have no bass note that stands alone, and the app says so. For drums the call told nothing on the bench: 50 alike where it says nearly alone (four hi-hats), 48 where it does not (13 drums). These are the songs of two of the four parts. Kicks and snares were never called alone, as the bass or the hi-hat nearly always sounds with them. Loops are rare, as most notes die away.

**Done when** the drums and the bass of two real songs can be played from such MULTIs without disturbing traces, or the app rightly says that no moment stands alone.

## Tests and checks

- **Unit tests** with made sounds: a beat of clicks at known tempos, chords of sines with harmonics, drum hits of noise and tones. Short, as the test rules ask.
- **The bench** for quality. It is run by hand, as rendering takes about five seconds a song.
- **Real recordings:** only the user's own or ones free to use, and none in the repository.
- **Eval cases** for the assistant, by hand with the user's key, as before.
- **A phone and an iPad:** time and memory of a four-minute song, in the worker.

## Left out

- Trained models (Demucs, Basic Pitch and the like): large downloads and other people's components. If the user ever wants real stems, that is the way, and it would be a decision of its own.
- Taking the voice out or by itself, and lyrics.
- Writing every note of a chord part as played.
- Finding which product or patch made a sound.

## Questions for the user

1. **Does it have to work without the assistant?** Proposed: yes, all of it but the choosing and shaping of instruments.
2. **May it leave parts out when it is unsure?** Proposed: yes, and it says which.
3. **What is it called?** Proposed: *Rebuild as tracks…*.
4. **Which real recordings are used for trying it?** Proposed: about five of the user's own choice, of different kinds, kept on their computer only.
5. **Where to begin?** Proposed: phase 1 and then 2, with a look at the results before 3.
