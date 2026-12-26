# Plan: editing recordings

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 14, 15, 17, 28, 31, 42, 46, 51, 63 and 71.
Status: **all phases are built** (decisions 76, 77 and 78). The user agreed to the decisions below, and found the stretching good enough after listening to the trial (`tools/stretchTrial/`).

## What it should do

- A recording can be split, and its pieces moved, trimmed and removed, without a click or a dip where it was cut.
- A recording can fade in and out, and two that overlap can fade into each other.
- Of the rounds recorded over a loop, the user picks the best one, or the best parts of several.
- A drum loop dropped on a track can follow the song's tempo and keep its pitch, also when the tempo changes.
- The recording itself is never changed. Every edit is in the clip, so all of it can be undone, and one recording can serve many clips.
- Songs made before this look and sound as they do now, except that a joint between two pieces that belong together no longer dips.

## What is there now

An audio clip names a stored sample and says at which beat its first sound plays (`AudioTake`, decision 42). It can be moved, trimmed, repeated, copied, made louder or quieter in
steps of 3 dB, shown whole again, and saved as a file. Two things in the code matter for this plan:

- **Rounds are already recorded.** `MicTake` goes on through every round of a loop, and `until` only trims the clip to the end of the first. The later rounds are in the stored file,
  out of sight. Moving `at` back by a round plays the next one: tried with `audioStarting`, which gave the right place in the file for three rounds.
- **A cut dips.** `ClipPlayer` fades every cut edge to silence over 4 ms (`EDGE`). Two pieces that follow each other exactly both go to nothing at the joint. Moving sections cuts recordings already
  (`fromBeat` in `core/rearrange.ts`), so this can be heard today, not only once clips can be split.

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| Ableton Live | [Take lanes](https://www.ableton.com/en/manual/comping): each pass over a loop becomes a lane under the track, silent until parts of it are chosen | The rounds are kept, and parts of them chosen. Not the lanes, at first (decision 3) |
| Ableton Live | [Warp modes](https://www.ableton.com/en/manual/audio-clips-tempo-and-warping): one that keeps the attacks of beats, others for single notes and for whole mixes | One way of stretching, made for beats first (decision 5) |
| Logic Pro | [Quick Swipe Comping](https://support.apple.com/guide/logicpro-ipad/lpipf8218b82/ipados): drag over a part of a take to use it, and shift the seams | Seams that can be dragged, in *Later* |

These rows come from search results; the pages themselves were not read in full.

## Decisions

### 1. Everything is in the clip, nothing in the sound

New fields of `AudioTake`, all optional, so that old songs need no change. No new sample is stored by any edit, and a split recording takes no more room than a whole one.

**The price:** parts cut away stay in the browser's storage and in song files. *Later* has a way to make files smaller.

### 2. Pieces that belong together play as one

When a piece ends exactly where another on the same track goes on with the same sound (same sample, fit, and place in the file, no fade; the gain may change), the edge is not faded: the first plays 4 ms on, and the
second fades in over it. As both hold the same sound, their sum is the sound itself. The rule is in `core/`, which marks the edges of an `AudioPiece`; the player only follows it.

**The price:** the rule must know a piece's neighbours, not only the piece. They are looked up as a piece starts, which costs little, as only clips that meet it are compared.

### 3. Rounds are chosen from the clip's menu, without lanes

A recording made over a loop knows its rounds. The clip shows the number of its round, which opens a menu with the others, and a click changes which one plays. To use parts of several, split the clip and choose a round for each piece. That needs
nothing but splitting and one menu, and works by touch.

- The **last** full round plays at first, as it does in most programs: people stop once it went well. This changes today's behaviour, which plays the first.
- A last round that was broken off can be chosen too, and is marked so, but does not play at first unless it is the only one.

**The price:** the rounds cannot be seen side by side. If comparing by ear in the menu turns out slow, lanes come later on the same data. (They came, for separate recordings too: decision 104.)

### 4. Fades are in seconds, and belong to the clip's edges

`fadeIn` and `fadeOut` are lengths in seconds, as a recording runs by the clock. In a repeating clip they are at the start of the first round and the end of the last, not in every round. They are dragged with a handle at each
top corner of the clip, shown on the selected clip (always on touch screens), and drawn as a slope over the waveform.

- **Overlaps:** where two recordings overlap, the question that is asked already (decision 31) gets a third answer, *Crossfade them*, which sets both fades to the length of the overlap. Crossfades have equal power.
- When a clip becomes shorter than its two fades together, they are played shortened in proportion, but kept as they were.

### 5. Fitting to the tempo is worked out ahead, by our own code

The stretched sound is made once, outside the audio thread, and then plays as any other buffer. The player, exports, stems and measuring need no stretching while they run, and a loop costs no more processor than a recording does now.

The code is a WSOLA stretcher written here (`core/stretch.ts`): it copies short overlapping pieces of the sound to new places, chosen so that the waves line up, and leaves attacks whole. That suits drums, bass and single voices. Chords and whole
mixes get rougher the further they are stretched.

| Way | For | Against |
|---|---|---|
| **Our own (recommended)** | No library, runs under the page's policy as it is, tested as other rules are, follows a changing tempo | Must be written and judged by ear. Weaker on whole mixes |
| [Signalsmith Stretch](https://npmjs.com/package/signalsmith-stretch) 1.3.2, MIT, about 230 kB | Made for good quality on all kinds of sound | WebAssembly needs [`'wasm-unsafe-eval'`](https://developer.mozilla.org/docs/Web/HTTP/Headers/Content-Security-Policy/script-src) in our policy (decision 46), and whether claude.ai allows it for an artifact is not known |
| SoundTouchJS | Known and small | LGPL, which is awkward in an app that is one file |

The stretcher is behind an interface, so that the library can take its place if ours does not sound good enough.

### 6. The user says how many beats a loop has; the app guesses

*Fit to the song's tempo* in the clip's menu opens a small box: *This is [8] beats*, with the tempo that makes. The guess is the number of whole bars that puts the recording nearest the song's tempo, between 60 and 200 bpm. A number followed by *bpm* in the file's name wins over it.

- Dropping a file still changes nothing by itself: a message says that it can be fitted.
- The speed can go from half to double (to eight times since, see decision 78). Beyond that the box says so and does nothing.
- A fitted recording lasts the same number of beats at any tempo, so its place in the song is counted in beats, not seconds. It does not swing.

### 7. Splitting works on every clip

*Split here* cuts notes too, by the rules that sections use (decision 63): a note that sounds across the cut starts again if at least a beat of it is left, except on drums. One command for all clips is easier to learn, and the function exists.

Ctrl+E splits the selected clips at the playhead, and the clip's menu splits where it was opened, snapped to the grid. In the rack Ctrl+E bypasses modules, so the key must go by where the keyboard is, as Ctrl+D does.

## The model

```ts
interface AudioTake {
  sample: string; at: number; secs: number; gain?: number;   // as now
  /** Fades at the start and end of the clip, in seconds. */
  fadeIn?: number; fadeOut?: number;
  /** For a take over a loop: how long its first round and each later one are, in seconds, and which one plays, from 0. `at` is then where that round starts. */
  rounds?: { first: number; each: number; count: number; now: number };
  /** The tempo it was played at, when it follows the song's; without it, it keeps its own speed. */
  bpm?: number;
}
```

`sanitizeTake` checks all of them. Files, links and the undo history then carry them (decision 17). A take whose first round began in the middle of the loop has a shorter `first`.

### Rules, all in `core/`

- `core/splitClip.ts`: `splitClips(song, ids, beat)`, from what `within` and `fromBeat` in `core/rearrange.ts` do now, which move to where both can use them.
- `core/audioClips.ts`: `audioStarting` gives each piece its fades and its joints. `withRound`, `withFades`, `crossfaded`.
- `core/audioTime.ts`: where in a recording a beat lies, for one with its own speed and for a fitted one. **Everything that asks `secondsBetween` about a recording goes through it**: `audioStarting`, `takeBeats`, `wholeTake`,
  `moved` in `core/rearrange.ts`, the transport's `playAudio`, and the waveform.
- `core/stretch.ts`: the stretcher and the map from old time to new. `core/loopTempo.ts`: the guess.

### Sound

- `ClipPlayer` plays fades from the middle when the song starts inside one, and joints as in decision 2.
- `audio/fittedTakes.ts` keeps the stretched buffers by sample and tempo map, and makes them in a worker started from a `blob:`, which the policy allows. A change of tempo waits until it has settled, as a dragged number would start one after another. While one is made, the clip is silent and says *Fitting…*:
  the old speed would be out of time. An export waits for it with `engine.track` (decision 28).
- A buffer takes about 11 MB a minute for one channel at 48 kHz. Only those of the song at hand are kept.

## Phases

Each can be used by itself, and ends with `npm run check`, the README, a decision record, and a look in the browser.

### Phase 1: split, joints and fades

Decisions 1, 2, 4 and 7. Also a gain in dB that can be typed, beside *Louder* and *Quieter*. The assistant gets `splitClip` and `setFades`, and reads the fades with the clip.

Tests: a split clip gives the same pieces and places as the whole one, across tempo changes and in repeating clips; a joint is found only where the sound goes on; the gain at a joint adds up to one; starting in the middle of a fade; files and links keep the fields.

By ear: a held note split in the middle, and a section moved away and back.

### Phase 2: rounds

Decision 3. `MicTake` tells the loop's length and the rounds. Recording with the loop on says how many were kept.

Tests: a take that began in the middle of the loop, one stopped in the middle of a round, a loop with a tempo change in it, one that filled the longest recording, a loop changed while recording (then no rounds are told), a split clip with a round for each piece.

A recording holds about four minutes, which is 30 rounds of four bars at 120 bpm. If that proves too short, storing takes compressed is a plan of its own.

### Phase 3: fitting loops to the tempo

Decisions 5 and 6. **Start with a trial:** the stretcher alone and a page in `tools/` that plays a drum loop, a bass line, a voice and a full mix at 80, 90, 110 and 125 %, for the user to listen to. The rest is built only if it sounds good enough; if not, try the library in both builds first.

Tests: the length to the frame, a sine that keeps its pitch, clicks that land where the map says and stay single, a tempo that changes in the middle, an unchanged tempo giving back the same samples.

By measurement: how long a four-minute recording takes, and the memory it needs, also on a tablet.

## Risks

- **Quality of stretching** can only be judged by ear, which the agent cannot do. That is why phase 3 starts with a trial.
- **Places in beats and in seconds** mixed up would shift recordings by a little, only in songs with tempo changes. Every test of place therefore runs with a changing tempo too.
- **Safari on a tablet** may close a page that uses too much memory. Fitted recordings double what a recording takes.

## Later

Recordings that follow the chords or are transposed (the stretcher makes that possible); making song files smaller by leaving out what no clip plays (built, decision 136); a recording played backwards;
finding silence and splitting there (built, decision 148); the assistant choosing rounds by their level.
