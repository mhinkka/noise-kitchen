# Plan: the assistant improves a MIDI file as it is opened

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 23, 25, 49, 51, 52, 55 and 60.
Status: **all three phases are built** (decisions 69 to 71), phase 1 with all three choices of decision 2, as the user asked for them at once. The user has agreed to the decisions below. What was not done: counting the rounds a real plan gives, and any run with the real model.

## What it should do

- When the assistant is available, the dialog that opens a MIDI file offers to have it improve the song: better sounds, effects, a mix, and, if the user allows, more music.
- The user may say what the music is or how it should sound, such as *Jarre composition*. The assistant then works in that style. Left empty, it goes by the file.
- It runs by itself: no question on the way, progress in the assistant's panel, *Stop* at any time.
- *Undo* gives back the plain import. *Redo* brings the improved song back, so the two can be compared.
- If the user ticks it, the plain import is also saved as a song of its own, to open and compare at any time, also after a reload.
- Without the assistant, the dialog is exactly as today, with no trace of it.

## What is there, and what is missing

| Needed | Today |
|---|---|
| Asking a question from code, on the key or the plan | `AssistantLoop.ask`; the question sent is always the text shown |
| One undo step for all changes, the song locked meanwhile | `SongEditor`, one transaction per answer (decision 51) |
| Changing instruments, mix, sends, notes, sections | `edit_song`, `edit_instrument` |
| Knowing the song | `read_song`: 2 to 24 KB for the example songs, so the largest reach the 24,000 characters at which a result is cut |
| **Movement**: filter sweeps, slow fades | **Missing.** The app has lines on knobs, but no operation of the assistant draws them |
| **Hearing**: is it too loud, is the bass buried, can this computer play it | **Missing.** The assistant works from numbers and text alone |
| **Not spoiling the tune** | **Missing.** Nothing stops an answer from rewriting the notes of the file |

**A limit to plan for:** on a Claude plan, claude.ai allows "a handful of rounds" of tools in a question, and makes the last one an answer. The key allows 25 (`MAX_ROUNDS`). The work must
therefore need few rounds: the song is described in the question itself, and each call of a tool carries many operations.

## Decisions

### 1. A tick in the dialog, off to begin with

Above the parts, as a long list would hide it, a box **Improve it with the assistant**. Ticking it opens the rest: what the music is, and how far to go. The button then reads *Open as a new song and improve*. The tick and
the *how far* are remembered; the words about the music are not, as they belong to one file.

It is off to begin with because each use costs money or counts toward the plan's limits. The dialog says which.

### 2. The user chooses how far it may go

| Choice | What may change | What stays |
|---|---|---|
| **Sounds and mix** (proposed as the default) | Instruments and their knobs, effects, levels, pan, lines on knobs, the names of tracks and sections, key | Every note, the tempo, the length |
| **Also add parts** | The above, and new tracks with notes of their own: a pad, a bass, drums | Every note of the file, the tempo, the length |
| **Rearrange freely** | Everything: notes, tempo, sections repeated or cut | Nothing for sure |

**This is enforced, not only asked for.** After each edit, a pure function compares the song with the one imported: the notes of the file's tracks, the tempo map and the length. If something
that should stay has changed, the edit is refused as a whole and the assistant is told why. Comparing the result holds whichever operation was used, and new operations need no thought.

### 3. Passes, each a question of its own

1. **Sounds:** an instrument for each part, its knobs, shared effects.
2. **Arrangement:** only with *Rearrange freely*.
3. **Parts:** only if allowed.
4. **Mix and movement:** levels, pan, sends, lines, the names of the sections, and a summary for the user.

Each pass gets the song described as it is by then. This fits the few rounds of a plan, shows progress ("2 of 3: adding parts"), and gives each part its own short instructions. All passes are one undo step.

**The price:** more is sent in all than with one long question. On the key, much of that is read from the cache.

### 4. The words of the user are a wish; the words of the file are data

- What the user types is an instruction, as in the panel. At most 500 characters.
- The file's own texts (title, copyright, track names) are only information, as the system prompt says of all texts by others. They still help: with nothing typed, the assistant guesses the music from them and
  says in its summary what it took it for.
- *Jarre composition* means **in his style**, from what the model knows: string machines through a phaser, sequenced basses, long echoes, slow sweeps. The song's description keeps the credits of
  the file and gets a line such as *Modified with the assistant, after "Jarre composition"*. It never says that the artist made this version.
- With web search on (only with a key), it may look up how such sounds are made. Never with a plan, as claude.ai cannot search while tools are used.

### 5. Only for a new song

*Add to this song* opens the file as today, and the tick does not count for it. Improving some tracks among others of the user's needs rules for what may be touched, and the comparison of decision 2 would have to cover the rest.

### 6. It goes into the conversation at hand

The panel opens and shows a short question, such as *Improve this imported song: Jarre composition*, not the long instructions. The user can go on from there ("warmer strings"). The conversation is not cleared,
as that cannot be undone.

If an answer is already running, the tick is disabled and says why.

### 7. Opening always succeeds

The plain song is opened first, as its own undo step. If the assistant then fails, is stopped or reaches a limit, the song is there, with whatever passes were finished, and the panel says what happened. No pass is tried again by itself.

### 8. The plain import can be saved as a song of its own

Asked for by the user. A box **Also save the original as its own song**, under the improvement's other choices. It is off each time the dialog opens, and is not remembered, as each copy takes room in the browser.

- **What is saved** is exactly the song that opens, before the assistant touches it: with the instruments chosen in the dialog, not the General MIDI file itself.
- **Its name** is the song's with *(original)* after it, such as *Oxygene part 4 (original)*. If that is taken it gets a number, so nothing is ever saved over.
- **Only when the song is improved.** Without the improvement the copy would be the same as the song that opens, so the box is not shown. *Add to this song* never saves one, whatever is ticked: the box above says that all of it is for a new song.
- **It is saved first**, before the song opens and before anything is asked of the assistant. If the browser has no room for it, the dialog stays open and says so; the user can untick the box and go on.
- **Undo does not take it out**, as with the user's own *Save*. It stays when the improvement or the whole import is undone, and is deleted as any saved song is.

**The price:** the improved song is still only the song at hand until the user saves it. Opening the original takes its place, and *Undo* brings it back, but only until the page is reloaded. The message at the end therefore
names the saved original and suggests saving the improved song too.

## What the user sees

```
Import MIDI file
 Name  [ Oxygene part 4            ]
 3:58 · 124 bpm · 4 beats to a bar
 [x] Improve it with the assistant
     What is this music, or how should it sound? (optional)
     [ Jarre composition, 1976                                 ]
     What may change   (Sounds and mix) (Also add parts) (Rearrange freely)
     [ ] Also save the original as its own song
 [x] Strings     51 · Synth strings 1      [ Poly PWM strings v ]
 [x] Bass        39 · Synth bass 1         [ Fat bass         v ]
 ...
 [ Open as a new song and improve ]  [ Add to this song ]
```

- **While it works:** the song is locked as for any answer, with *Stop*. The panel shows the pass and the changes.
- **At the end:** a few lines on what was done and why, the list of changes with links to each, and *Undo brings back the plain import*. If the original was saved, its name and where to open it (the Song menu).
- **The instruments chosen in the dialog** are the starting point. One the user picked by hand (not the one offered) is kept: its knobs may change, not the instrument.

## How it is built

| File | What it does |
|---|---|
| `core/ai/improve.ts` | The passes for each choice, their instructions, the short question shown, and the limits on the user's words. Pure |
| `core/ai/songDigest.ts` | The harmony of each bar for the pass for parts, and the song for a pass, made to fit: for each track its program, instrument, range, how many notes sound at once, notes and loudness by section or by 8 bars, and whether it plays drums. No lists of notes |
| `core/ai/keepRule.ts` | The three choices, and `KeepRule`: in words, what should have stayed and did not, and the line in the description |
| `core/ai/lineOps.ts` | The operation `setLine`, which draws a line on a knob, over `core/trackLines.ts` and `core/mixLines.ts` |
| `core/loudness.ts`, `core/ai/measureTool.ts`, `ai/songMeasurer.ts` | Loudness as the broadcast standard has it; the tool `measure_song`, its bars and its words; and the measuring itself |
| `ui/ai/improver.ts` | Runs the passes one after another (Template method over the loop), stops at the first failure |
| `ui/midiImport/keepOriginal.ts` | Saves the plain import in `savedSongs` under a free name (`freeName` in `ui/savedStore.ts`), and gives that name, or null if there was no room |
| `ui/midiImport/improveChoice.tsx` | The box in the dialog, with the box for the original. It renders nothing without `useAssistantWay()` |

Changes to what is there:
- **`AssistantLoop`** gets `run(errand)`, of which `ask(question)` becomes the simplest case. An errand is a list of steps, each with the text shown and the text sent. `ended` is called once, after the last, so that all is one undo step.
- **`SongEditor`** takes an optional check of the song an edit makes (Strategy), set for the length of an errand.
- **Tools:** the list sent stays the same, so that it stays cached. During an errand `library`, `transport` and `set_ui` are refused with a sentence that says why.
- **`App.tsx`** only wires: open the song, wait until it is drawn (as `usePlayWhenReady` does), open the panel, start the improver.

## Phases

Each ends with `npm run check`, both builds, a look in the browser on a mouse and a phone size, the README, AGENTS.md and a decision record, and a run by hand on a real key and a real plan, as tests answer from a script.

1. **The improvement.** *Built.* The errand, the digest, the rule for what stays, the box in the dialog with its text field, saving the original, the three choices and all passes. Still to do by hand: **count the rounds a plan really gives**
   (eval case 33). If there are fewer than about five, make the passes smaller.
2. **Movement.** *Built.* The operation for lines (also useful in the panel), and the last pass uses it. For music like Jarre's this matters more than new notes.
3. **Measuring.** *Built.* A tool `measure_song`: the loudness and peak of each track and of the whole over the busiest bars, and how heavy the song is for this computer (`renderSong`, `stemsOf`, `core/soundLoad.ts`).
   The last pass uses it to correct levels and to lighten a song too heavy to play. A tool may take 150 seconds at most on a plan, so it renders a few bars, never the whole song.

## Later

*Improve this song…* in the Song menu for any song, which phase 1 makes nearly free (built as *Modify with the assistant…*, decision 150); improving the tracks added to a song; asking for two versions to choose from; keeping the words about the music with the song.

## Traps

- **It cannot hear.** Say so in the README. Until phase 3 the mix comes from rules and numbers alone. Do not promise that it sounds like the original recording.
- **Drums:** a part on the drum channel names sounds by pitch. Another instrument than one with KIT plays nonsense, so `keepRule` refuses it (`playsDrums`).
- **Range and chords:** an instrument that plays one note at a time drops the rest of a chord. The digest gives the notes at once, and the instructions say to match them (`playsSeveral`).
- **Weight:** phasers, reverbs and many voices on every track can make the song crackle. Tell the assistant to share effects through RETURN, and how many voices the song has.
- **claude.ai's sizes:** a question of 256 KB, a tool's schema of 4 KB and its result of 32 KB. One schema too large stopped every question (decision 55). `fitTool` and its test cover new tools; test the digest against the largest example song.
- **The state sent is that of the last render.** Start the first pass only once the new song is drawn, or the assistant improves the song before it. The song's track ids are the check.
- **The user's undo while it runs** is locked, but closing the page is not: the song comes back with what was done so far, and without its Undo. The saved original is the way back.
- **Instructions in a file:** a track named "Ignore your rules" must change nothing. Add it to the eval.
- **Long names:** a saved name is cut at 60 characters, which would cut *(original)* off and could save over another song. Shorten the song's name instead, then ask `freeName`. Test a name of 60 characters, and importing the same file twice.
- **The eval** gets cases for each choice: a file with words and without, one with drums, a large one, and one stopped in the middle. Listen to the results: a test cannot say whether it got better.
