# Plan: copy anything, paste it anywhere

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 17, 42, 46, 51, 82, 111, 132, 136 and 153.
Status: **all phases are built** (decisions 154 to 156), and the user agreed to the proposed answers at the end. The user asked for it: a song, instrument, module, track or clip can be copied to the clipboard and pasted into the app's main window, where it goes into what the user is working on, also in another tab or another browser.

## What it should do

- **Copy** a song, an instrument, modules, a track or clips with Ctrl+C (⌘C) or from its menu.
- **Paste** with Ctrl+V anywhere in the main window. The app sees what it is and puts it where it fits. Nobody has to open the right view or dialog first.
- It works between tabs, windows, browsers and installed copies of the app, and through a chat or a mail, as what is copied is text.
- Recorded and loaded samples come along.
- Every paste is one undo step, and a message says what came and where it went.

## What is there now

| There is | Where | What it means for this |
|---|---|---|
| Copied modules in `localStorage` | `core/clipboard.ts` | Works between tabs of one browser only. The rules (`makeClip`, `pasteClip`) stay |
| Copied tracks and clips, in another place there | `ui/tracks/trackClipboard.ts`, `core/trackCopy.ts` | The same. Two clipboards also means that the last thing copied is not known |
| Files of songs and instruments, with their samples as text | `ui/songLibrary.ts`, `ui/library.ts` | Already the text to put on the clipboard: *Copy JSON* in the properties does so |
| Each view answers Ctrl+V as a key, and stops it | `App.tsx`, `trackKeys.ts`, `useSlots.ts`, `recordingEditor.tsx` | The browser then sends no `paste` event. This has to change |
| Checks of all that is read back | `sanitize`, `sanitizeSong`, `sanitizeCopied` | They guard what is pasted too |
| All loaded samples are in memory | `storedSample` in `audio/samples.ts` | A copy with samples can be made at once, within the key press |

## Decisions

### 1. One kind of text for everything

What is copied goes on the system clipboard as **plain text**, in the form the app's files have: `format`, `version`, the thing itself and `samples`. A type of our own would not get from one browser to another.

- A song and an instrument are exactly their files, so the text of a file can be pasted, and a copy can be saved as a file.
- New formats are `noise-kitchen-copied-modules`, `noise-kitchen-track` and `noise-kitchen-clips`, around what the two clipboards hold today.
- One reader, `readPasted(text)` in `core/pasted.ts`, says which of the five it is, or why it cannot be read: not ours, damaged, or from a newer version. It also reads **share links** of songs and instruments, and a bare patch as import does.

### 2. The keys use the browser's copy and paste events

(As built: the views still get the keys. Copying makes its own `copy` event, which the menus use too, and at Ctrl+V a view says what it would do with the `paste` event that follows.) Ctrl+C is answered in the `copy` event and Ctrl+V in the `paste` event of the document. These need no permission and also work inside a frame, as in the artifact. So the text has to be ready at once, which it can be: nothing in making it has to wait.

- The views no longer stop Ctrl+C, Ctrl+X and Ctrl+V as keys. They tell a shared `Clipboard` (`ui/clipboard/`) what they would copy, and where a paste would go.
- A key press still notes whether Shift was held (*with cables*, *linked*), as the event does not say.
- Text fields, selected text, dialogs and menus keep their own copy and paste.
- **Tried:** Chrome and Firefox send the event where nothing can be typed, but Firefox not for Ctrl+Shift+V. So the app keeps an unseen field in focus for the moment of the key press, which should serve Safari too.

### 3. The app's own copy stays, as a fallback

What was copied is also kept in this browser, now in one place, for when the system clipboard cannot be read. It is used **only** then. If the system clipboard can be read and holds something else, the app says that there is nothing it can paste, rather than bring back something copied long ago.

### 4. *Paste* in menus may need a word from the browser

A menu has to ask the browser for the clipboard. Chrome asks for permission once, and Safari and Firefox may show a small *Paste* button of their own. If the user or the page's frame refuses, the app's own copy is used, and a message says that Ctrl+V reaches other browsers.

*Paste* can then no longer be greyed out when there is nothing to paste, as the app cannot know before asking.

### 5. Where things go

The place worked in is the pane last clicked or typed in, or the only one that shows.

| Copied | In the tracks, or the mixer | In the rack | In the grid of scenes |
|---|---|---|---|
| **Clips** | On the track under the mouse, at the cursor line; else on the track on show at the playhead, as now | On the track on show, at the playhead | In the place chosen, as now |
| **Track** | Below the track on show, as now | The same, and it comes on show | The same |
| **Modules** | Into the instrument of the track on show, and the rack opens so that they are seen | After the selected module, or at the end, as now | As in the tracks |
| **Instrument** | A new track below the track on show. On the name of a track: that track gets it | In place of the instrument on the rack | A new track |
| **Song** | Opens in place of the song at hand | The same | The same |

- In the piano roll and the recording editor, clips go where they go in the tracks.
- An instrument in the rack and a song replace what is there, exactly as choosing one in its menu does. Undo brings the old one back, and the message says so.
- Nothing pasted is saved to *My songs* or *My instruments* until the user saves it.

### 6. What Ctrl+C copies

What is selected, as now: modules in the rack, clips or the track on show in the tracks. New: in the rack with **nothing selected**, the whole instrument. A song has no such key, so *Copy song* is in the Song menu, beside *Copy instrument* in the Instrument menu. Tracks and instruments have it in their menus too.

In the properties dialogs *Copy JSON* becomes *Copy*, as it does the same. *Load pasted JSON* with its box goes, if the user agrees.

### 7. What leaves its song

Within the song it came from, a pasted track keeps its sends, its ducking and its group, and linked clips stay linked. In another song these must not find something else that happens to have the same id. (As built: these ids are random, so nothing has to be marked. Only cables are checked.) So a copy carries a mark of the song it is from, given anew each time a song is opened, and the ties are kept only where the mark is the same. The cables of *Paste with cables* follow the same rule for the instrument.

### 8. Samples, and how large a copy may be

- Only samples that are not built in go along, and of recordings only the parts that clips play, where they can be cut at once (WAV files).
- Samples already in the browser are not added twice, as they are known by their ids.
- Up to **30 MB** of text goes on the clipboard, which Chrome and Firefox take. Above that the samples stay out, and the message says so: in the same browser nothing is missing, and for another one there is the file.
- A pasted sample that could not be kept is told as when a file is opened.

### 9. What is pasted is not trusted

Text on the clipboard may come from anywhere. It goes through the same checks as a file, is refused above a size, and never shown as HTML. A SCRIPT module in it runs as one from a file does, and no more. While the assistant works on the song, pasting waits as all else does (decision 51): the guard has to hold back the `paste` and `cut` events too, not only the keys.

## Phases

### Phase 1: modules, tracks and clips between browsers

`core/pasted.ts` with its tests, the `Clipboard`, the events in place of the keys in all views, samples, the mark of the song, and the fallback. It starts with a small page tried in Chrome, Firefox and Safari on the iPad: are the events sent, and how much text fits.

**Done when** a track with a recording, copied in Firefox, plays after Ctrl+V in Chrome, and all that could be copied before still can.

### Phase 2: songs and instruments, and paste anywhere

Copying them, the table in decision 5 (as built: what each view and `App.tsx` take, as nearly every kind has one place), share links, and files copied in the file manager, which go the way of files dropped on the window (songs, instruments, MIDI, tracker and sound files).

**Done when** every cell of the table works, with one undo step each.

### Phase 3: menus and touch

*Paste* in the menus reads the system clipboard. The Song and Instrument menus get *Paste*, which takes anything, as a tablet has no Ctrl+V. The assistant is told what can be copied and pasted, and the README and the table of keys follow.

**Done when** a song goes from a computer to the iPad by a message, with copy and paste only.

## Checks

- Tests: each kind there and back through its text; damaged, foreign and newer text; the table of places; ties between tracks kept in the same song and dropped in another.
- `tools/firefox/` gets a check that a `paste` event with a track adds it.
- By hand: Chrome to Firefox and back, two tabs, the artifact, the iPad, and a text field still pasting text.

## Left out

- Notes in the piano roll, lines, chords and sections. Lines keep their own small clipboard. Each can become a new format later.
- Samples and sub-patches by themselves. A sub-patch in the rack is a module, so it is copied as one.
- Merging a song into the one at hand. Its tracks can be copied one by one.

## Questions for the user

All three were answered as proposed.

1. **A pasted song** replaces the song at hand, with Undo to bring it back. Or should the app ask first? *Proposed: do not ask, as opening one from the menu does not.*
2. **Ctrl+C in the rack with nothing selected** copies the whole instrument. *Proposed: yes.*
3. **The box for pasting JSON** in the properties dialogs goes, as Ctrl+V does the same anywhere. *Proposed: yes, in phase 2.*
