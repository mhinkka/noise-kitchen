# Plan: seeing and measuring sound (spectrogram, spectrum, pitch), for the user and the assistant

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 52, 55, 66, 71, 75, 78, 82 and 83.
Status: **phases 1 to 5 are built**, by the proposals below (decisions 91 to 94 in [decisions.md](decisions.md)). Phase 6, a picture for Claude, is left until the eval shows a need for it. The eval cases 57 to 63 of [ai-eval.md](ai-eval.md) have not been run yet: they need the user's key.

## What the user asked for

> Plan implementing audio analysis tools such as audio spectrogram analyzer, which the assistant can also use to analyze samples.

## The short version

- **An Analyse window for a sample**: its spectrogram (time across, pitch upwards, loudness as brightness), its wave, its average spectrum, and what was measured: the note it plays, its loudness, where its attacks are.
- **The assistant gets the same facts** through one new tool, `analyze_sound`, as numbers and words. It cannot hear, so this is how it can tell a kick from a hi-hat, or say that a sample is an E and 14 cents flat.
- **A module, SPECTRUM**, shows the same live, for any cable, as SCOPE shows waves.
- **Later, whole tracks and songs** in the same window and the same tool.
- **One set of rules** in `core/analysis/` works all of it out. No library is needed.

## What was found

Checked in the code on 2026-12-23. Times were measured on the user's computer, in Node, with a plain FFT written for the test.

| Finding | What it means |
|---|---|
| Nothing in the app works out frequencies; the analyser nodes in use are only read as waves | An FFT must be written: about 40 lines, no license to think of |
| A minute of sound takes 0.1 s with a window of 2,048 samples and 1 s with 16,384 (2,000 columns each) | Fast enough, but too long for the page itself: it belongs in a worker, as stretching is (`audio/stretchWorker.ts`) |
| A window of 2,048 samples at 48 kHz tells frequencies 23 Hz apart; at A1 (55 Hz) two notes are 3 Hz apart | One window cannot serve bass and drums both: see decision 2 |
| `core/loudness.ts` has loudness (LUFS), peak and the share of lows, middle and highs; `core/onsets.ts` finds attacks; `core/loopTempo.ts` guesses the beats of a loop | Half of what the assistant needs is there |
| Nothing finds the pitch of a sound | To be written, and useful by itself: MULTI's *Root* and *Fine* are set by ear today |
| **The assistant knows nothing of samples**: no tool lists them, and `read_instrument` does not say which ones SAMPLER and MULTI play | Before it can analyse a sample it must be able to name one |
| The result of a tool is text only (`ToolOutcome`) | A picture for Claude would be new plumbing: see decision 5 |
| `measure_song` renders bars silently, by track, and stops when the user does (`ui/ai/songMeasurer.ts`) | Analysing a track of the song can use the same rendering |
| Samples are decoded at the rate of the sound card (decision 83) | Harmless here. The file's own rate says how high its sound can reach, so the highs of an 8 kHz sample are told to be missing, not quiet |

## Decisions

### 1. An Analyse window, opened from the sample

*Analyse…* in *Sample properties*, in the samples window, and in the menu of a recording on the timeline. It is a dialog of its own that can be made larger, as a picture of sound needs room. The samples window stays a list.

*Instead:* the picture inside *Sample properties*. It would be too small to read, and worked out each time that dialog opens.

### 2. Pitch goes up in octaves, with a long window for the lows and a short one for the highs

- **The scale is that of notes**, about 20 Hz to 20 kHz, with the names of the C's at the side, so that an octave is as high everywhere. A straight scale would give the whole bass the lowest finger's width.
- **Three windows** (about 340, 85 and 21 ms), each for its part of the range and blended where they meet: bass notes come out apart, and drum hits stay sharp in time.
- The user chooses nothing of this. *Range* (how quiet a sound still shows, 60 to 100 dB) is the one setting.

### 3. The colours go from dark to bright in one direction

Black through violet and orange to pale yellow: brighter is louder, also in grey and for those who see red and green alike. The scale stands beside the picture with its dB. No rainbow, whose bands look like edges that are not there.

### 4. The assistant's tool gives numbers, and says how sure they are

`analyze_sound {sample}`, or later `{track, bar, bars}`. For a sample:

| Told | Example |
|---|---|
| What it is | name, seconds, mono or stereo, the file's rate and what that leaves out |
| Level | loudness, peak, whether it is clipped, silence at either end in ms |
| Pitch | `E2 −14 cents, sure`, or `no clear pitch`, and whether it glides |
| Timbre | how much each of ten octaves holds, the centre of the spectrum, the strongest partials, harmonic or noisy |
| Time | attack and decay in ms, the attacks if there are several, a guess at the tempo of a loop |
| Course | the ten octaves at up to 12 moments, in whole dB: a spectrogram small enough to read as text |
| The loop, if it has one | how large a jump it makes where it goes round |

- **About 1,500 characters a sample.** Up to 8 samples in one call, so that a tracker song of 20 is told in three.
- **It says what it cannot know.** "Sounds like a snare" is for the assistant to conclude, and to say as a guess.
- `list_saved` lists the samples with their categories, and `read_instrument` says which ones a module plays, with MULTI's keys, root and loop.

### 5. No picture for Claude, to begin with

Claude can look at pictures, and a spectrogram could go into a tool's result. But reading levels off a picture is less exact than the numbers, it costs more for each look, it is not known whether claude.ai takes a picture in a tool's result on the plan, and pictures
do not stay in the conversation. If the numbers prove too little, it is phase 6, and only after trying both on the same samples.

The user can already do it by hand: *Save picture* in the window, then attach it.

### 6. Pitch is found by comparing the sound with itself, not from the highest peak

The strongest partial is often not the note: in bass sounds the octave above is louder. The way known as McLeod's (MPM), over the steady part after the attack, gives the note and how clear it is. Under a set clarity it says that there is none, as for drums and chords.

### 7. SPECTRUM is a module, not a second mode of SCOPE

Decision by use: SCOPE stands small beside voices, while a spectrum needs width. It has an input and an output that passes the sound on, a button for *Spectrum* (a line, now) or *Spectrogram* (running from right to left), and *Range*. It reads an `AnalyserNode`, so the browser does the counting, and it draws only at the rate set for live displays.
It says nothing about notes: that is a tuner, see *Later*.

### 8. Nothing measured is kept

Results are held in memory while the page is open, by the sample's id, and dropped when its sound changes (`onSampleSounds`). They take a moment to make again, and nothing new goes into backups or files.

## What the user sees

```
Analyse: Fretless E                                              ×
 [> Hear]   E2, 14 cents flat   [Use in MULTI]   −15.2 LUFS  peak −1.1 dB
 C9 |                                                      |  0 dB
 C8 |  :                                                   |  ▓
 C7 |  :.                                                  |  ▒
 C6 |  ::..                                                |  ░
 C5 |  |::::....                                           | −80 dB
 C4 |  ||:::::::::.....                                    |
 C3 |  =======-------------.....                           |
 C2 |  ====================------------.......             |
      0.0        0.5        1.0        1.5        2.0  s
 [wave, with the attacks marked, and a line where it plays]
 At the pointer: 0.62 s · 165 Hz · E3 +2 cents · −31 dB
 [Spectrogram] [Average spectrum]    Range [80 dB v]    [Save picture]
```

- Hearing it moves a line across, and pressing in the picture plays from there.
- With the arrow keys the reading at the pointer moves too, and it is told to screen readers.
- *Use in MULTI*, only when it was opened from one, sets *Root* and *Fine* of that sample to the note found, as one undo step.
- On a phone the picture keeps the full width, and the facts go under it.

## Phases

Each can be used by itself.

### Phase 1: the Analyse window

1. `core/analysis/fft.ts`: the FFT. Tests: a sine lands where it should, at the right level, at several sizes.
2. `core/analysis/spectrogram.ts`: columns by rows in dB, from the three windows, at most 1,200 by 320. Tests: sines and sweeps, and that a steady tone has no step where windows meet.
3. `core/analysis/pitch.ts`: the note and its clearness. Tests: sines, saws, a bass without its lowest partial, noise, and the built-in samples.
4. `core/analysis/soundFacts.ts`: silence at the ends, clipping, attack and decay, partials, octaves.
5. `audio/analysisWorker.ts` and `audio/soundAnalysis.ts`: the worker, or the page where none can run. `WorkerStretcher` (`audio/fittedTakes.ts`) already does this for stretching: take out what both need and share it.
6. `ui/analysis/`: the window, its picture, the reading at the pointer.

**Done when** the built-in piano shows its note and its partials, a drum loop shows its hits, and five minutes of recording opens without the page standing still.

### Phase 2: the assistant analyses samples

1. The samples in `list_saved` and in `read_instrument`.
2. `core/ai/analysisTool.ts` (the tool, the check of its input, the words) and `ui/ai/soundAnalyst.ts`, which runs it and watches the `signal`.
3. A line in the system prompt, and *What is this sample?* among the suggestions where a SAMPLER or MULTI is selected.
4. New cases in [ai-eval.md](ai-eval.md): name the note of a sample, tell which of six is the kick, say that a sample is too quiet or cut off.
5. For tracker files: the pass for the sounds (`core/ai/improve.ts`) gets the facts of the file's samples in its question. Today it judges them by where they play, as their names often say nothing (decision 88).

**The eval must run before and after**, as the tools and the prompt change. It needs the user's key.

### Phase 3: SPECTRUM

The module by [recipes.md](recipes.md), the picture's colours and scale shared with phase 1 (`ui/analysis/scale.ts`), and an example instrument that shows it. Its cost while drawing is to be read from the CPU meter.

### Phase 4: tracks and the whole song

- *Analyse…* in a track's menu and in the mixer's master strip: the loop, or the bars on screen, rendered as `measure_song` does.
- **Two at a time**: a track over the rest of the mix, to see where they cover each other.
- `analyze_sound` takes `track` and `bars`. What it says beyond `measure_song` is in which octaves two tracks are both loud.

### Phase 5: acting on what was found

- Operations for the assistant on SAMPLER and MULTI: which sample, its keys, root, fine tuning, volume, loop. Today it can turn only their knobs.
- *Find the notes* in MULTI: sets root and tuning of all its samples at once, but leaves those without a clear pitch, and says which.

### Phase 6, only if needed: a picture for Claude

See decision 5.

## Risks

| Risk | What to do |
|---|---|
| Pitch found an octave off | Clearness is told, the user can always change it, and nothing is retuned without being asked |
| The assistant says too much from numbers | The tool's text says "numbers, not hearing", as `measure_song` does; the eval has a case with a sound that cannot be told |
| Long recordings take much memory | The sound is read in pieces and only the picture is kept: 1,200 by 320 bytes |
| The Content Security Policy refuses the worker | Built in as the stretcher's is (`?worker&inline`), and tried in the built app, not only on the dev server |
| One tool more for the claude.ai plan | Check it against the number the runtime allows (`maxTools`) |

## Later

- A tuner for what is played, and the notes of a recording written as a clip.
- Splitting a drum loop into MULTI at its attacks.
- Phase and stereo width of the mix.

## Questions for the user (answered: as proposed)

1. **Decision 5:** are numbers enough for the assistant to begin with, or should it get the picture too from the start?
2. **Decision 7:** SPECTRUM as a module of its own, as proposed, or a mode of SCOPE?
3. **The order:** the assistant's part comes second, before SPECTRUM. Is that right?
