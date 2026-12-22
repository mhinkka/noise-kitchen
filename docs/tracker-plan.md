# Plan: managing samples, and opening tracker modules (MOD, XM and S3M)

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md) for what must not be "simplified".
Status: **all phases are built** (decisions 82 to 84 and 87 to 89 in decisions.md): samples can be managed, MULTI plays them, MOD, XM and S3M files open as songs, and the assistant can read and modify them. Not done: the user has yet to listen to files they know, OpenMPT's test modules have not been tried, and the assistant's part has not been tried with the real model (docs/ai-eval.md).

## What the user asked for

> Plan adding support for fast tracker (XM) and pro tracker etc. (MOD) files.

Asked earlier: "Could we add support for fasttracker and Amiga modules (protracker etc.)?" and "How about commodore 64 sid modules?" SID files are a
different thing altogether: see *Later*.

Added by the user after reading the first version, as **phase 0**:

> - Ability to categorize samples
> - Importing a module will create a new category for all the imported samples
> - Ability to delete samples and sample categories.
> - Ability change category of a sample
> - Samples should have unique identifiers assigned for them that can't be changed (GUID?) and they are referred by these unique identifiers (thus their names and categories can be changed freely, as well as it is relatively easy to see where the samples are being used).
> - Some kind of sample management window should be added where the user sees all the samples and can read (view sample properties)/modify/delete them.

"Tracker module" below means a music file; "module" alone means a module in the rack.

## The short version

- **First, samples can be managed**: a window that shows all of them, with categories, new names, where each is used, and deleting. It is useful by itself, and
  needed before files that bring dozens of samples each.
- A MOD or XM file opens as a **new song that can be edited**, as a MIDI file does: a track for each of its instruments, with its own samples, and its patterns
  as clips and sections.
- **One new rack module, MULTI**, plays an instrument made of samples: several samples across the keyboard, loops that start after the attack, envelopes. SAMPLER
  cannot do these, and MULTI is useful without trackers too.
- **The effects are worked out tick by tick**, as a tracker plays them, and written as what the song already has: notes, bend, volume and pan lanes, and tempo
  changes. Most then sound right with nothing new in the engine.
- It will sound **close to the original, not identical**. What could not be kept is said when the file is opened.
- We write the reading ourselves: no library, and little added to the app's 3.2 MB.

## What was found

Checked in the code on 2026-12-22, unless said otherwise.

| Finding | What it means |
|---|---|
| Lanes hold steps, up to 20,000 a clip, and bend reaches ±24 semitones (`core/lanes.ts`) | A tracker changes pitch and volume in steps too, once a tick (20 ms at the usual tempo): slides, vibrato and arpeggio fit as they are |
| Lanes belong to a track, not to a note | Two channels that play one instrument, bent differently at the same time, need two tracks |
| Bends reach the pitch with a time constant of 4 ms (`audio/expression.ts`) | An arpeggio is slightly rounded. A new note right after a large bend starts with a short chirp: to be listened to |
| SAMPLER loops the whole of what plays, between Start and End | Most tracker instruments have an attack before the loop, which SAMPLER would repeat |
| SAMPLER has no velocity, one sample, and a pitch knob of ±24 semitones | XM instruments have up to 16 samples, each with its own tuning and volume, and envelopes of up to 12 points |
| Samples are decoded with `decodeAudioData`, which converts them to the rate of the sound card | A loop of 32 samples, usual in chip music, no longer has a whole length, and clicks or goes out of tune |
| A note ends where its clip ends (`notesStarting`) | A note held over into the next pattern would be cut, if every pattern were a clip of its own |
| Song tempo is 30 to 300 bpm (`core/song.ts`), with up to 5,000 changes | At four rows a beat, speed 2 is 375 bpm: such songs need more rows to a beat |
| Swing moves every second eighth or sixteenth, up to a share of 0.7 | Tracker grooves (speeds that alternate row by row) can become the song's swing |
| Sections start on bar lines, at most 200 | Patterns cut short can fall off the bars |
| Stored samples can never be deleted or renamed: `audio/samples.ts` has no way to | A MOD file would leave up to 31 more in the list for good, and an XM file can bring hundreds |
| Clips and SAMPLER already name a sample by an id that never changes, `smp-` and eight random characters | The wish for fixed ids is half met: names can change without breaking anything. Only new ids need to become real GUIDs |
| *Sample properties* looks for uses in the open song only (`core/sampleUse.ts`) | Before deleting, saved songs, instruments, sub-patches, libraries and module presets must be searched too |
| Categories of instruments and songs have their rules and store (`CategoryRules`, `CategoryStore`), with at most 40 of one's own, and no renaming | Samples can use the same code, with a higher limit and renaming added |
| Deletions of saved things are steps of the undo history (`ui/deletions.ts`) | Deleting samples can be undone in the same way |
| 24,576 lane points take 440 kB as JSON (measured), and `localStorage` holds about 5 MB in all | A long song with vibrato on every channel may not fit |
| Opening a MIDI file is worked out first, then becomes a song (decision 23); the dialog, the choice of parts and *Add to this song* are there | The same shape and much of the same code |

From outside:

- The byte layout of XM is in [Kameñar's specification](https://milkytracker.org/docs/XM_file_format.pdf), placed in the public domain, with corrections on
  [OpenMPT's wiki](https://wiki.openmpt.org/Development:_Formats/XM). MOD is on [MultimediaWiki](https://wiki.multimedia.cx/index.php/Protracker_Module).
- OpenMPT's wiki has test modules for the oddities of [XM](https://wiki.openmpt.org/Development:_Test_Cases/XM) and
  [MOD](https://wiki.openmpt.org/Development:_Test_Cases/MOD). No licence was found for them: they may be used to test by hand, but not put in the repository.
- [libopenmpt](https://github.com/OpenMPT/openmpt/blob/master/LICENSE) plays these files very faithfully, is BSD-3-Clause, which goes with our Apache 2.0, and can be
  built for the browser. Its size was not found.
- Most tracker modules on the web belong to their authors, and may not be passed on without permission. Some are
  [marked as public domain or Creative Commons](https://en.wikipedia.org/wiki/Mod_Archive) by whoever uploaded them.

## Decisions

### 1. A song to edit, not a player

**The file becomes tracks, clips and instruments.** That is what the app is for: change a note, mute the bass, put a real synthesizer in place of a sample.

The alternative is libopenmpt as a player module: near-perfect sound for all formats at once, but nothing in it could be edited, and the whole library would go
into the app's single file. The two do not exclude each other: see *Later*.

*Price:* some files will sound different, mostly those that lean on oddities of one tracker.

### 2. A track for each instrument, split only where it must be

**One track an instrument, wherever in the channels it plays.** So there is a Bass and a Snare, not "Channel 3" with a bit of everything. Where one instrument
plays on two channels at once with different bends, volume slides or panning, the second goes to a track of its own ("Bass 2"), as lanes belong to a track.

The alternative, a track for each channel, is closer to the file and needs no splitting. But a channel often jumps between drums, bass and lead, and no instrument in
such a track could be changed by itself.

*Price:* more tracks than channels. Those that are never played are left out.

### 3. A new module, MULTI, to play the samples

A track's instrument is KEYS into MULTI into AUDIO. MULTI has:

- **Zones:** up to 16 samples, each for a range of notes, with its own tuning, volume and pan.
- **Loops with a start of their own:** none, forward, or to and fro. What comes before the loop plays once.
- **Envelopes for volume and pan** with up to 12 points, a point where a held note waits, a loop, and a fade after the note is let go.
- **Velocity, V/Oct, Gate and Start inputs**, all polyphonic. Start moves where the sample begins (decision 5).
- A panel with the wave of the zone chosen, its loop marks, and a list of the zones to add to and change.

Growing SAMPLER instead was considered. It would change a simple module that people know into a complicated one, and its Start and End mean something else.

It plays with the browser's own sample sources, as SAMPLER does, so it takes little of the processor. To-and-fro loops, which these lack, are written out
once as forward ones.

### 4. Samples are kept as they are in the file

**Each is stored as a WAV file** in the same store as other samples, so clips, SAMPLER, song files and backups can use it. **MULTI reads the WAV itself** and
does not use `decodeAudioData`, so loops keep their exact length. Very short loops are repeated until they last at least 50 ms.

Samples of a file get ids of their own (decision 11) and a category named after the song (decision 12).

*Price:* a share link cannot carry the samples, as with SAMPLER. A song file does.

### 5. Effects are played through, tick by tick

A player without sound walks through the file as a tracker does, and notes for each channel at each tick: which note, how loud, what pitch, where in the
stereo. What it heard is then written as a song. No effect has to be translated by itself, and combinations of them come out right.

| In the file | In the song |
|---|---|
| Slides, vibrato, arpeggio, fine tuning | Bend lane. The note stays one note, at the pitch it began with |
| Slide to a note | Bend lane over a longer note. Over 24 semitones away, a new note |
| Volume, volume slides, tremolo, tremor | Velocity for the start of a note, the volume lane for what moves after it |
| Panning and its slides | Pan lane, or the track's Pan if it never moves |
| Repeating, cutting and delaying a note | Notes at the exact tick |
| Speed and tempo | Tempo changes, or swing (decision 6) |
| Jumps, breaks, pattern loops and delays | Played out as they are heard |
| Global volume | The line of the master volume |
| Starting in the middle of a sample (9xx) | The modulation lane, from KEYS **Mod** to MULTI **Start**, patched only where it is used |
| Filter of the Amiga, position in an envelope, odd waveforms | Left out, and said |

For 9xx, MULTI must know the value of Mod before the note sounds, so it asks for it as ARP asks for pitches (decision 35): KEYS answers for Mod too.

A song that jumps back to go on for ever is played once. Its loop is set from there to its end, switched off.

### 6. Time

- **Four rows are a beat at speed 6**, which is what nearly all files mean: a pattern of 64 rows is four bars, and "125 bpm" is 125. Where the tempo would leave
  30 to 300, the song gets eight rows to a beat, or two.
- **Speeds that alternate** (such as 4 and 2) through the whole song become swing. Otherwise each change is a tempo change.
- A single row still outside the limits keeps its true length in time, and falls between the grid lines.

### 7. Patterns become clips and sections

- **A clip for each pattern played**, on every track that has notes in it. Two are joined where a note is held across the edge, so that none is cut.
- **A section for each**, "Pattern 3": the same pattern has the same name and so the same colour, and the shape of the song can be seen at once. Where patterns
  are cut short off the bar lines, a section covers several.

*Price:* a pattern that comes back is a copy, so changing one does not change the others.

### 8. Stereo of the Amiga, softened

The Amiga played two channels hard left and two hard right, which is tiring on headphones. **MOD files open with half of that width**, and the dialog has
*Original stereo* for the rest. XM files keep their own panning.

### 9. Storage

Before the song is made, its size is worked out. If it would take more than 2 MB, vibrato and arpeggio are written with fewer points and that is said; if it is
still too large, the user is told that this browser may not keep the song, and to save it to a file.

### 10. No tracker modules come with the app

Files for tests are written by the tests (`tests/trackerBytes.ts`), as with MIDI. An example song could be added later, only from a file whose author clearly
allows it, recorded in the NOTICE file as for the MIDI songs.

### 11. A sample is known by an id that never changes

**New samples get a GUID**, `smp-` and `crypto.randomUUID()`. All that plays a sample goes on naming it by its id, so its name and category can be changed freely. Samples that are
there already keep their short ids, as saved songs and files name them: both kinds are valid from then on.

The id says nothing of what is in the sample. When a tracker file is opened again, its samples are compared with those stored, all of whose bytes are in memory, and the samples and the
category from the first time are used rather than stored twice (phase 2). A song file goes by the ids in it, as today.

The id is shown in the sample's properties, with a button that copies it.

### 12. Categories, as instruments and songs have

- A sample is in one category or none. Categories are the user's own; the app's four samples are under *Built in* and cannot be changed.
- **Opening a tracker file makes a category** with the name of its song, or "Name 2" if that is taken by another. All its samples go there.
- Categories can be made, **renamed** and deleted. **Deleting one asks what to do with its samples:** keep them without a category, or delete them too.
- Up to 500 categories, as every tracker file makes one. Their colours come from their names, as elsewhere.
- Song and instrument files carry the category of each sample, so it is there in another browser too. A sample that is there already keeps its own.
- Lists to choose a sample from, in SAMPLER and on a lane, are grouped by category.

*Price:* a category is known by its name, not by an id, as for instruments and songs. Renaming one therefore writes all its samples again.

### 13. Deleting tells first where a sample is used

- **Used** means: in the open song, in saved songs, instruments and sub-patches, in installed libraries, in presets of modules, or in what was copied. Each place is named, such as
  "Song *Night drive*: Bass, its instrument".
- One that is used **can still be deleted**, after a question that lists the places. SAMPLER then says *Sample missing*, and clips are silent.
- **Undo brings it back**, with the same id, so all that used it plays again. After the page is closed it cannot be undone, and the question says so.
- *Select unused* in the window picks all that nothing uses, to look through and delete. *Delete unused…* deletes them at once, after asking. The undo history does not count: its steps go back in order, so a deleted sample is back before what used it.

*Price:* files saved outside the browser cannot be searched. They carry their samples themselves, so nothing is lost.

## The samples window

*Samples…* is opened from the list of SAMPLER, the list of samples of a lane, a sample's properties, and Settings beside the backup. It is a dialog that can be moved and made
larger, as the others.

- **At the left, the categories** with the number of samples in each, and *All*, *No category* and *Built in*. A sample can be dragged to a category.
- **In the middle, the samples:** name, length, size, when it was added and how many places use it, sorted by any of these, with a field to find one. Several can be
  selected, with Shift and Ctrl or by their boxes, to change their category or delete them at once.
- **At the right, the one selected:** its wave with a play button, its name and category to change, the facts that *Sample properties* shows today, all places that use it, *Save as WAV file*
  and *Delete*. A place in the open song can be clicked to go there.
- *Load sound files…*, or dropping them, adds samples to the category shown.
- At the bottom, how much room the samples take, and how much the browser has left where it says.

On a narrow screen the three stand after one another, one at a time. *Sample properties* from a clip stays the small dialog it is, with a button that opens the window.

## What the user sees when opening a tracker file

- *Import MIDI file…* becomes *Import MIDI or tracker file…* in the Song menu, Song properties and Welcome, and a dropped file is recognized by what is in it. Amiga files are often
  named `mod.title`.
- The dialog lists the instruments with their number of notes, each with a box and a button that plays its sample. *As a new song* or *Add to this song*, as now.
- Below them, what will be different, in a line each: "3 notes use the Amiga's filter, which is left out."
- The names of samples often hold a message from the author. They go into the song's description, with the title and the kind of file.
- *Modify it with the assistant* is offered since phase 4, for the sounds and the mix only (decision 88).

## The model

```ts
// core/tracker/module.ts: what a file holds, the same for all formats
interface TrackerModule {
  format: 'mod' | 'xm'; title: string; channels: number;
  orders: number[]; restart: number; patterns: Cell[][][];      // pattern, row, channel
  instruments: TrackerInstrument[]; speed: number; tempo: number;
  pitch: 'amiga' | 'linear';                                    // how slides are counted
}
interface Cell { note?: number | 'off'; instrument?: number; volume?: number; effects: Effect[] }
interface TrackerSample { name: string; data: Int16Array; loop?: Loop; volume: number; pan?: number; semis: number; bits: 8 | 16 }

// core/multi.ts: what MULTI plays, kept in ModuleState.multi
interface Zone { sample: string; low: number; high: number; root: number; cents: number; gain: number; pan: number; loop?: Loop }
interface Loop { from: number; to: number; kind: 'forward' | 'both' }          // in samples of the stored file
interface Envelope { points: [secs: number, value: number][]; hold?: number; loop?: [from: number, to: number] }
interface Multi { zones: Zone[]; vol?: Envelope; pan?: Envelope }

// audio/samples.ts: a stored sample. The fields after bytes are new, and may be missing in those stored before
interface Stored { name: string; bytes: ArrayBuffer; category?: string; added?: number; secs?: number }
```

| File | Job |
|---|---|
| `core/sampleList.ts` | Phase 0: finding, sorting and grouping samples; `sampleChoice.ts` uses it |
| `core/sampleUse.ts` | Phase 0: grows from the open song to all places |
| `ui/samples/samplesDialog.tsx`, `sampleTable.tsx`, `sampleDetails.tsx` | Phase 0: the window; the facts are shared with `sampleDialog.tsx` |
| `ui/samples/sampleEdits.ts` | Phase 0: deleting, renaming and moving samples, as steps of the undo history |
| `core/tracker/readMod.ts`, `readXm.ts` | Bytes to `TrackerModule`. Damaged files are reported, never thrown |
| `core/tracker/play.ts` | Walks through it tick by tick (decision 5) |
| `core/tracker/trackerSong.ts` | What was played to tracks, clips, lanes, tempo and sections |
| `core/multi.ts`, `modules/multi.tsx` | MULTI: its rules, sound and panel |
| `core/wavFile.ts` | Writes and reads plain WAV |
| `ui/trackerImport/` | The dialog. What it shares with `ui/midiImport/` moves to where both can use it |

`ModuleState.multi` must be kept by `sanitize`, `compact`, the presets of modules and `sampleIds`; the last makes files, backups and *where it is used* work.

## Phases

Each can be used by itself, and ends with `npm run check`, the README, a decision record, and a look in the browser.

### Phase 0: managing samples (built)

Decisions 11 to 13 and the samples window. Nothing in it is about trackers.

`audio/samples.ts` learns to rename, move and delete, and forgets the decoded sound of what is deleted. New fields go into the records that are there, not into a new store in the database,
which an older tab still open would hold up (decision 74). Backups then carry them without a change. `CategoryRules` gets its limit as a setting, and `CategoryStore` renaming.

Tests: old records without the new fields; new and old ids through song files, links and backups; every place that can use a sample is found, also inside sub-patches; deleting and undoing gives back
the same id, name, category and bytes; renaming a category onto one that exists; deleting a category both ways; a file whose samples are here already under other names.

In the browser: 500 samples in the list, a phone-sized window, and a sample deleted while it plays.

### Phase 1: MULTI (built)

Different from what is planned above (decision 83): there is no `fade` field, as the **Release** knob is the fade. Its top means no fade, for an envelope that ends in silence.

Decisions 3 and 4. A sample can be dropped on a zone.

Tests: which zone a note plays; loops written out; the envelope at any time, held and let go; WAV written and read back to the same numbers; the field kept through
files, links and presets; the samples of all its zones are found as used.

By measurement: the pitch of a 32-sample loop, and the processor's load with eight voices.

### Phase 2: MOD files (built)

Decisions 1, 2, 5 to 10, and 12 for the new category, for files of 1 to 32 channels, with all their effects.

Tests: each effect against pitches and volumes worked out by hand; jumps that never end; damaged files; one instrument on two channels with and without different
bends; a note held across patterns; speeds that need other rows to a beat; alternating speeds.

The samples go into a category of the song's name; opening the same file again adds none.

By ear: the user opens five files they know, beside a tracker or OpenMPT.

### Phase 3: XM files (built)

Zones, envelopes, the volume column, both ways of counting pitch, up to 32 channels and 128 instruments. The vibrato of an instrument is written into the bends.

Tests: both pitch tables; packed patterns; envelopes with a hold and a loop; key off with and without an envelope; several samples in one instrument.

### Phase 4: finish (built, but for listening)

What listening showed; the assistant reading attached tracker files, and *Modify it with the assistant* if it proves useful for them.

### Phase 5: S3M files (built, but for listening)

Asked by the user after phase 3: "Could s3m format be made supported too?" Up to 32 channels, instruments of one sample in 8 or 16 bits, Scream Tracker 3's lettered effects
with the memory most of them share, and its global volume and panning. Instruments for the AdLib chip have no sample: they are left out, and the dialog says so.

Tests: packed patterns; signed and unsigned samples; every way of sliding the volume; the three widths of a slide of pitch; the shared memory; cuts; loops common to all channels.

## Risks

- **Deleting for good:** a use that the search misses would lead to a sample deleted that a saved song needs. So there is one function that lists all places, with a test for each,
  and a new place that can hold a sample must be added to it.
- **Two tabs:** one deletes a sample while the other plays it. The other keeps it in memory until it is closed, and must not write it back.
- **Sameness by ear** cannot be judged by the agent. The tests cover pitch, time and loudness; the user must listen after phases 2 and 3.
- **Bends at the start of a note** jump rather than follow since phase 2 (decision 84), so that no chirp is heard.
- **Many tracks:** an XM file with 30 instruments is 30 tracks. Resting voices cost little, but the page has more to draw.
- **MOD files have no version in them**, and trackers disagree on details: ProTracker's 9xx is one. We follow the common behaviour and do not guess.

## Later

- **IT**, the format of Impulse Tracker. It adds filters and notes that ring on under new ones, which is much more work than S3M.
- **AdLib instruments of S3M files**, played by FM synthesis: a module with the chip's two operators would be needed.
- **SoundFont files** (`.sf2`): MULTI has most of what they need.
- **SID files.** They hold a program for the Commodore 64, not notes. Playing them takes an emulator of its processor and its sound chip, as a module that plays the
  file; notes to edit could only be guessed from what the program does. A plan of its own, starting with the licences of the emulators there are.
- **Saving as XM**, and a player module on libopenmpt for those who want the exact sound.
