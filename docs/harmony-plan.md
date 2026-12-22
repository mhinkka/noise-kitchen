# Plan: a song key and a chord track

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 14, 15, 17, 23, 32, 34 and 51.
Status: **all phases are built** (decisions 57 to 61). The user has agreed to all five decisions below.

## What it should do

- The song has a **key**, such as A minor. The piano roll shows which notes belong to it, and can keep new and moved notes in it.
- A row above the tracks holds the song's **chords**. Chords that fit the key are one click away, so no theory is needed.
- A clip can **follow the chords**. Change one chord, and the bass, the pad and the melody change together. One bar of bass, repeated, plays through a whole progression.
- Songs without a key or chords look and sound exactly as today.

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| Cubase | Chord track; *Follow Chord Track* per track | Its users have [asked for years](https://forums.steinberg.net/t/suggestion-make-follow-chord-track-non-destructive/645273) that following should not rewrite their notes for good. Ours must not (decision 2). |
| Fender Studio Pro | [Chord Track](https://fenderstudiopromanual.fender.com/en/Content/Arranging_Topics/Chord%20Track.htm) with a way of following per track: *Parallel* moves the chord as a whole, *Narrow* moves each note to the nearest of the new chord, *Bass* goes by the bass note | Two ways of following, named for what they are good for (decision 4) |
| Logic Pro | [Chord track](https://support.apple.com/guide/logicpro/lgcp87927044/mac) that its Session Players follow | Where there is no chord, the key decides |
| Ableton Live 12 | [Keys and scales](https://help.ableton.com/hc/en-us/articles/11425083250972): the piano roll shows the scale | The key alone is already useful, so it comes first |

The Cubase thread began in 2014 and says nothing certain about today's version. The Logic and Ableton rows come from search results, as their pages could not be read in full.

## Decisions

### 1. The song has one key; chords do not depend on it

`Song.key` is a root and a scale for the whole song. A chord is kept as its own root and kind (A minor), not as a step of the key (the sixth). So changing the
key only changes what is marked and suggested, never the sound. Moving the music to another key is a separate deed, *Transpose the song…*, which moves
the key, the chords and all notes but those of drums.

A key that changes along the song can come later, as tempo changes did: `key` stays the one it starts in.

### 2. Following changes what is played, not what is written

A clip that follows remembers the chords its notes were written over. When it plays, each note is moved from the chord it was written over to the chord there now, as swing
moves time without moving notes (decision 34).

- Switching Follow on changes nothing at that moment, except in the later rounds of a clip that repeats, which is the point of it.
- Changing a chord and changing it back gives exactly the same notes. Rewriting them could not: a seventh put onto a chord without one is lost.
- A repeated clip can sound different in each round, which rewriting cannot do without unrolling it.

**The price:** what is written and what sounds can differ. Decision 3 hides that from the user.

### 3. The piano roll always shows what is heard

The roll and the clips in the lanes draw the notes as they sound (in a repeating clip, those of the first round). The first edit of a following clip **settles** it: its notes become the
ones heard, and the chords there now become those it was written over. That is part of the same undo step. Nobody has to know that two versions exist.

### 4. Follow is chosen per clip, in two ways

In the clip's menu, for all selected clips: *Follow the chords* → **Off**, **Keep the shape** (basses, riffs, melodies) or **Move as little as possible** (pads, held chords).
Off to begin with, for every clip, old and new. Clips on a track with a drum kit cannot follow. Per track would be fewer clicks, but a track often has one written-out solo that must stay as it is.

### 5. Racks do not follow, at first

Sequencers and ARP make their own notes and ignore the chords; put QUANT after them, with its *Song* knob on, to have them follow (phase 5). ARP already follows if the notes it is played do.

## The model

```ts
/** root: 0 (C) to 11; scale: an id of SCALES. */
interface SongKey { root: number; scale: ScaleId }
/** A chord from a beat on, until the next. bass: another lowest note, as in C/E. kind 'none': no chord here. */
interface ChordChange { beat: number; root: number; kind: ChordKind; bass?: number }

interface Song { ...; key?: SongKey; chords?: ChordChange[] }
/** over: the chords the notes were written over, in beats from the clip's start, over its first round. */
interface Clip { ...; follow?: { way: 'shape' | 'near'; over: ChordChange[] } }
```

- `sanitizeSong` checks all three: order, one chord per beat, known kinds, a limit on their number. Files and links then carry them (decision 17).
- Copied clips keep `follow`, so a clip pasted into another song fits its chords.

New files, all pure:

| File | What it holds |
|---|---|
| `core/scales.ts` | `SCALES` (major, minor, harmonic minor, dorian, mixolydian, both pentatonics, blues), `inKey`, `nearestInKey`, names with the right sharps or flats (B♭ in F major). QUANT's list of scales moves here. |
| `core/chords.ts` | `CHORDS` (major, minor, diminished, augmented, sus2, sus4, 6ths, 7ths, 9ths), names, notes, the chords that fit a key, progressions to start from |
| `core/chordTrack.ts` | Putting, moving, removing and finding chords, as `core/tempo.ts` does for tempos |
| `core/chordFollow.ts` | `followed(note, from, to, way, key)` and `settle(song, clip)` |

### How a note moves

**Keep the shape:** the root goes to the new root by the shorter way (at most six semitones up or down). A chord note goes to the same member: third to third, so minor
becomes major by itself; a member the new chord lacks goes to its nearest note. Other notes keep their distance in steps of the key, or in semitones without a key.

**Move as little as possible:** a chord note goes to the nearest note of the new chord, and other notes to the nearest of the key. Two notes of one chord that would
land on the same pitch are spread over different members where there are enough.

For both: the same chord gives the same note; no chord on either side leaves it; pitches stay in 0–127; two notes that still meet on one pitch at one moment play once.
A note takes the chord where it *starts*. A held note does not change under the listener.

## Where it touches the code

- **Playing:** `notesStarting` (`core/songPlayback.ts`) is the only place that places notes for the transport, and it knows which round it is in. It gets the chords and the key.
  The transport remembers the pitch it started, so a chord changed while a note sounds still releases the right one. Test that.
- **Exporting:** audio uses the transport. MIDI (`core/midiExport.ts`) must write the notes as heard, with the key signature and the chord names as text events.
- **Opening MIDI:** `readMidiFile` already finds the file's key (`MidiFile.key`), today only for the description.
- **Editing a following clip** settles it first: the roll (`useNotes`), recording into it (`core/recording.ts`), merging (`core/clipOverlap.ts`), and the assistant. One function, called by all.
- **The ruler:** the chord row goes under the tempo marks. Dragging a mark there (`ui/tracks/tempoMarks.tsx`) is what chords need too: share it, do not copy it.
- **The assistant:** `read_song` tells the key, the chords and what each clip follows; `edit_song` gets `set_key`, `set_chords` and `follow_chords`. Run the eval before and after.

## What the user sees

- **Key**, a menu in the tracks' toolbar beside *Swing*: *No key*, or a root and a scale. *Suggest from the notes* offers the likeliest three.
- **Piano roll:** rows of the key are lighter, its root has a line, and a **Scale** switch keeps drawn and moved notes in the key. Alt places them freely, as with Snap.
- **Chord row:** folded away until used, by a **Chords** button. Click an empty place for a small box: the key's seven chords, each heard on the track shown when
  chosen, then *Other chords*. Drag a chord's edge to move the change. Right-click for removing, copying and *Start from a progression*.
- **Clips that follow** carry a small ♪ sign, and their tooltip says how. A clip whose notes are moved now says so in the roll's bar, with *Write these notes down*, which switches Follow off and keeps what is heard.
- **Make a part from the chords:** on a track, one click writes the chords as notes into a clip that follows them. The fastest way to hear a progression.

## Phases

Each ends with `npm run check`, a look in the browser on a mouse and a phone size, and the README, AGENTS.md and a decision record brought up to date.

1. **The key.** *Built* (decision 57). `core/scales.ts`, `Song.key`, the menu, the roll's rows and the Scale switch, *Suggest from the notes*, the key of MIDI files in and out, *Transpose the song…*. **Useful by itself.**
2. **The chord row.** *Built* (decision 58). `core/chords.ts`, `core/chordTrack.ts`, `Song.chords`, the row and its box, hearing chords, progressions, *Make a part from the chords* (plain notes at first), chord names in MIDI files.
3. **Clips that follow.** *Built* (decision 59). `core/chordFollow.ts`, `Clip.follow`, playing, export, settling, the menu, the signs. The largest phase, and the one the others are for.
4. **The assistant and the examples.** *Built* (decision 60; the operations are named `setKey`, `setChords` and `followChords`, as the others are). The operations above, and an example song with a repeated bass and a pad that follow its chords.
5. **Racks that listen.** *Built* (decision 61; the switch became a knob with *Off*, *Chords* and *Key*, and an example song uses it). A *Song* switch on QUANT, which then uses the notes of the chord there now, so TURING and sequencers play along. TURING through QUANT is why it is worth it.

## Later

Key changes along the song, recordings that follow (they would need pitch shifting), finding the chords of notes already written, held notes that change with the chord, and
rhythms for the chord part. Sections of a song (verse, chorus) are a plan of their own, but should carry their chords when copied.

## Traps

- **Settling a repeating clip** keeps the first round exactly, but a later round may then differ by a note from before, as it is now moved in one step rather than from the old chords. Test with
  sevenths, and accept only differences of notes outside the chord.
- **Trimming a clip's start** shifts its notes; `over` must shift with them. So must cutting, duplicating and *Push later*.
- **Bars of other lengths** (`beatsPerBar`) leave chords at their beats, as they do tempos.
- **What a preset or a song without `key` does** must not change by a single note: run the example songs through `notesStarting` before and after phase 3 and compare.
- **Drums:** a KIT's notes are not pitches. Neither transposing nor following may touch them, also when a KIT is inside a sub-patch.
- **`noteName` is used everywhere** with sharps. Give flats only where the song's key is at hand, and leave the modules as they are.
- **Speed:** `notesStarting` runs every 25 ms for every track. Find the chord by halving, and do nothing at all for a clip without `follow`.
