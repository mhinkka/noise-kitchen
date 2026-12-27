# Plan: lyrics that follow the song

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 17, 23, 34, 58, 63 to 65, 80 and 115.
Status: **all phases are built** (decisions 175 to 178), and since then several lyrics in one song, of which one shows (decision 179), and the view became *Present*, with a visualizer behind the words (decision 180). What is under *Later* is open. The questions at the end have proposed answers, which count unless the user says otherwise.

## What it should do

- A song can have lyrics: lines of text, each with the place in the song where it is sung.
- While the song plays, the lyrics show large, with the line sung now lit and the next ones in sight, so that one can sing along or record a voice.
- Giving the lines their places is quick: paste the words, play the song, and press a key as each line begins.
- Lyrics with times come in from files (LRC, and karaoke MIDI files) and go out to them.
- Songs without lyrics look exactly as today.

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| [Fender Studio Pro](https://fenderstudiopromanual.fender.com/en/Content/Arranging_Topics/Lyrics%20Track.htm) (the manual was read) | A lyrics track along the song and a *Lyrics Display*. Pasted text is split at its lines. A key puts the lyric selected at the playhead and goes on to the next. While playing, the current lyric is bold and white, those past are gray, and the view keeps the current one in the middle | The row, the display, and tapping |
| Mixcraft | A lyric lane that turns into a scrolling karaoke display. From a search result: the page of its manual was not found | – |
| [LRC files](https://en.wikipedia.org/wiki/LRC_(file_format)) | Text with `[mm:ss.xx]` before each line, and in the enhanced form `<mm:ss.xx>` before each word | The format for files |

## How it is now

- `Song` has rows of things along the timeline already: sections, chords, keys, tempos and meters. `RulerMarks` and `Strip` (`ui/tracks/rulerMarks.tsx`) draw and drag them.
- MIDI files: the reader drops lyric events (type 5) on purpose, trims every text (so the spaces between syllables are lost) and keeps at most 1000 texts a track. `midiAbout.ts` knows the marks of karaoke files, only to leave their lyrics out.
- `audio/outputDelay.ts` knows how much later than the song's clock the sound is heard.
- Nothing in the app fills the whole screen, and the right edge of the window has one dock, the assistant's.

## Decisions

### 1. A line has a beat, not a time

The timestamp is stored in beats and shown as minutes and seconds beside the bar. Changing the tempo then moves the words along with the notes, and moving a section can take its words along, as for all else in a song.

**The price:** a recording that does not follow the tempo stays at its speed while the words move. Its clip also starts at a beat, so this is no worse than what happens to the clip today.

### 2. Lyrics belong to the song, not to a track

One text for the whole song, beside its chords. Second voices, translations and words tied to the notes of a track are left for later.

### 3. Lines first, words where they are known

What the user types and taps is lines. A line *may* also know when each word or syllable of it is sung, which karaoke MIDI files and enhanced LRC files say. The display then lights the words one by one. Without them it lights the line, and never pretends to know more.

### 4. A line may be without a place

Pasted words are kept at once, before anything is tapped. Lines without a place show dimmed and marked *not placed yet*, and do not light. The alternative, spreading them evenly, would look finished and be wrong everywhere.

### 5. A line lasts until the next, and an empty line ends it

As with chords, a line has no length. An empty line with a place means that nobody sings from there on: the display rests, and shows how long until the next line when that is over 4 seconds.

### 6. The display is a view of its own over the panes

*Lyrics* opens in the place of the tracks and the instrument, under the toolbar, so that playing, recording and the tempo stay at hand. A button in it fills the screen. It is not a dock at the right, as that is narrow and the assistant's, and the words must be read from a microphone two metres away.

The timeline's row is for seeing and correcting places. Text is edited in the same view as it is shown, in its *Edit* mode.

### 7. Lyrics follow the timeline

While clips are launched from the grid, the song is at no place of its timeline. The display then says *Lyrics follow the timeline* and lights nothing.

## The model

```ts
/** A line of the lyrics. beat: where it is sung from, or missing until it is placed; words: where parts of it are sung, each as the index of its first character and beats after the line's own. */
interface LyricLine { text: string; beat?: number; words?: [at: number, beats: number][] }
interface Song { ...; lyrics?: LyricLine[] }
```

- The list is in the order of the text. The beats of the lines placed always rise along it; `sanitizeSong` takes the place away from a line that breaks this, but keeps its text.
- Limits: 1000 lines, 300 characters a line, 100 words timed in a line.
- `linkable` and what shortens beats for links in `core/songShare.ts` must know the field. Text makes a link longer: measure with a song of 60 lines, and say in the share dialog if the lyrics are what makes it too long.
- Show and light lines at `swung(beat, song.swing)`, as chords are written to MIDI files (decision 34).

## Where it touches the code

New files:

| File | What it holds |
|---|---|
| `core/lyrics.ts` | The model, its check, and pure edits: text to lines and back, placing, moving and clearing a line, shifting all by some time, `lyricAt(song, beat)` with the line, word and time to the next |
| `core/lrc.ts` | Reading and writing LRC, plain and enhanced |
| `core/midiLyrics.ts` | Lyrics from the texts of a MIDI file, and back |
| `ui/lyrics/lyricsView.tsx` | The view, with its three modes |
| `ui/lyrics/lyricsShown.tsx` | The lines while playing. Written into the page from `useRaf`, with no render for each frame |
| `ui/lyrics/useLyricTaps.ts` | Tapping: which line is next, and the one undo step |
| `ui/tracks/lyricRow.tsx` | The row over the tracks, with `RulerMarks` |

Changes:

- **Rearranging:** `rearranged` (`core/rearrange.ts`) must take the lines along with their beats, so that a copied chorus brings its words. A line without a place goes with the placed line before it, and only once. This also covers inserting and deleting bars. Where a stretch begins in the middle of a line, the line does not start again.
- **Time:** `secondsBetween` and `beatsIn` (`core/songTime.ts`) turn times into beats and back. Never multiply by `bpm`.
- **Toolbars:** *Lyrics* in the main toolbar's list in `core/toolbars.ts`, and a `RowToggle` for the row. Settings get `lyricRow: 'auto'` and the size of the text.
- **Colours** from the themes' names only, and the current line must be told by its weight and size too, not by colour alone.
- **The assistant:** `read_song` gives the lyrics, and `edit_song` gets `setLyrics`. `keepRule` must notice them.

## What the user sees

**Playing.** The line sung now is large and bright in the middle, those before it dim, and the next ones readable. The view glides so that the line stays in the middle, or jumps where the system asks for less motion. A click on a line moves the playhead there. Scrolling by hand stops the following until *Back to the line* is pressed. A slider sets the size of the text.

**Edit.** One text field with the whole text, one line to a line, for typing and pasting. Lines that did not change keep their places: compare the old lines with the new ones by their longest common sequence, so that correcting a word loses that line's word times only.

**Set the times.** Press play and then *Space* (or the large button on a touch screen) as each line begins. The line just placed shows its time, and the next one waits. Backspace takes the last one back and goes 4 seconds back in the song. *Start from this line* goes on from any line. Afterwards *Earlier* and *Later* move all lines by 0.1 s.

- *Space* plays and stops the song elsewhere, so this mode must take the key first (`useSpacePlays`), and a button starts the song.
- The place is that of what was *heard*: take the delay of the output away (`outputDelayOf`, which gives null where the browser cannot tell: then take nothing away). People also press a little late or early, which *Earlier* and *Later* correct.
- One session of tapping is one undo step: *Set the times of 24 lines*.

**The row** over the tracks shows each line at its beat, cut to its room. Drag to move, click to change the text, Delete to remove its place. Without Snap a line lands exactly where it is dropped.

**Files.** A dropped `.lrc` or `.txt` file on the lyrics view, or *Open lyrics…* in its menu. *Save as LRC* and *Copy the words* there too. LRC times count from the start of the song as exported.

## Phases

Each ends with `npm run check`, both builds, a look in the browser with a mouse and at a phone's size, the Firefox checks, and the README, AGENTS.md and a decision record brought up to date.

1. **Words that play along.** `core/lyrics.ts`, `Song.lyrics` with files and links, rearranging, and the view with all three modes. **Useful by itself**, and the largest.
2. **The row and LRC files.** `lyricRow.tsx`, `core/lrc.ts`, opening, saving and dropping, and words lit one by one where a file gave their times.
3. **MIDI files.** Lyrics from karaoke files and from lyric events, and into saved ones. The words of *Greensleeves*, which are traditional, in the example song, placed on its melody.
4. **Around it.** The assistant's operation, filling the screen, and *Find the lines in a recording*: the phrases of a sung recording (`soundsIn` in `core/silence.ts`) offered as places for the lines, when there are as many of them as lines.

## Later

Two lyrics shown at once, for a translation or another voice, words tied to notes and moved with them, the times of words by tapping, a text on a second screen, pictures or video with the words, and finding words by listening, which would need a model and is against keeping the app small.

## Traps

- **LRC:** a line may have several times (`[00:21.10][00:45.10]…`), which makes several lines that must be sorted. `[offset:+500]` means that the words come half a second *sooner*. Minutes may pass 59, and hundredths may be thousandths. Tags such as `[ti:…]` are not lines; offer the title only for a song without a name.
- **Rounding:** LRC has hundredths of a second. Writing and reading again must give the same line order, also when two lines round to one time.
- **MIDI syllables:** keep their spaces and line breaks, which `textOf` trims, for lyrics only, as names and markers must stay trimmed. In karaoke files `/` starts a line and `\` a paragraph; in lyric events a carriage return or line feed ends a line. The text of the standard (RP-017 of the MIDI Association) could not be read without signing in, so the reader takes either line break as the end of a line, wherever it stands. Take the lyric events or the karaoke texts, never both, as files often have the two. The limit of 1000 texts is too low for syllables.
- **Old text codings:** files that are not UTF-8 are read as Latin-1. Words in Cyrillic or Japanese then come out as nonsense: the dialog should show the first lines with a box to leave them out.
- **The loop:** at the end of the loop the playhead jumps back, and the display with it, without gliding over the whole text.
- **The count-in** before a recording: show the first line already.
- **Placed lines out of order:** tapping a line earlier than one after it takes away the places of those that would now be wrong, and says how many.
- **Undo** while tapping must not take the song's other edits along: one step, put in when the mode ends or the song stops.
- **Offline exports** hold no words. Do not promise that they do.
- **Rights:** put nobody's lyrics in the repository or in tests, other than those old enough to be free. The assistant writes its own words or uses those the user gives; its tool must say so.
- **Links** carry the words to whoever opens them, as they do the rest of the song. The share dialog should say that lyrics are included.

## Tests

- Rearranging: move, copy and delete sections of a song with lyrics, compare `lyricAt` in every stretch with the same beats of the old song, then move back and compare the whole.
- LRC and MIDI: what is written and read again is the same, over songs with tempo changes.
- `sanitizeSong` with broken lyrics: too many, out of order, no text, words past the end of the line.
- The text field: change, add and remove lines, and check which keep their places.
- In the browser: tap along to a song with a known melody and compare the places with its notes, with the delay of the output taken into account.

## Questions for the user

1. **Where do the lyrics show?** Proposed: in the place of the tracks and the instrument, with a button to fill the screen (decision 6). The other way is a panel at the side, where the tracks stay in sight but the text is small.
2. **Is one text for the song enough at first,** without a second voice or a translation? Proposed: yes.
3. **Is it enough to tap lines,** with single words lit only when a file gives their times? Proposed: yes.
4. **Should *Greensleeves* get its words?** Proposed: yes, as an example to open and sing.
