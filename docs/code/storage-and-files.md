# Storage, files and links

What is kept in the browser, and what leaves or enters it. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Where things are saved

- The lists of saved songs, instruments, sub-patches, module presets and rack templates are in IndexedDB, through `savedLists` (`ui/savedLists.ts`): it holds them in memory, so they are read and written at once with `getItem` and `setItem`, as in `localStorage`, and writes behind.
- `main.tsx` awaits `savedLists.open()` before anything else, which also moves there what an older version left in `localStorage`.
- Read nothing of them while a file is being loaded.
- A new list that can grow large goes in `LIST_KEYS`.
- What is small or needed before the first drawing stays in `localStorage`. See decision 147.

## Backups

`core/backup.ts` is the form of a backup file, `ui/backup.ts` collects and puts back all `modsynth.*` keys of `localStorage`, the saved lists (as if they were still there) and the IndexedDB databases, and `ui/backupRow.tsx` is its place in Settings. A new key with that prefix is in backups by itself; a new `KeptValues` database must be added to `backups`. See decision 79.

## Offline and installed

- The built app has a service worker (`src/worker/`) and a manifest (`tools/offline.ts`), but not in the artifact, and the dev server has neither.
- `ui/offlineApp.ts` registers the worker and holds the browser's offer to install, shown by `ui/installRow.tsx` in Settings.
- The page comes from the network whenever there is one.
- Plain `localhost` keeps no copy: try it at `http://app.localhost:4174`.
- Something new that the page loads from a site must be added to `OfflineCopy.answer`, or it is missing without a network. See decision 105.

## Over a reload

- `ui/viewMemory.ts` keeps where views are scrolled (`useKeptScroll`) and what they show (`useLeft`, `keptText`) in `sessionStorage`, for that tab.
- A new view that scrolls should use it.
- The playhead's place is kept the same way (`ui/keptPlace.ts`), for the same song only.
- Where another song takes the place of the one open (`isOtherSong`), also by Undo, the playhead and the views go to the start: `ui/otherSong.ts`; a new view along the song uses `useScrolledToStart`.

## Undo over a reload

- `undoLog` (`ui/undoLog.ts`) keeps the nearest steps of `UndoStack` in IndexedDB, a log for each tab, which `ui/tabClaim.ts` holds with a lock of the browser so that no other tab writes to it.
- Songs are stored in parts, each once (`core/undoParts.ts`): what is large and often unchanged within a song belongs in `PLACES` there.
- A step with a `Deed` cannot be stored, nor any before it.
- `SongStore` keeps each tab's own song in `sessionStorage` too. See decision 185.

## Rack templates

A template is a rack that a new instrument begins with ([plan](../rack-templates-plan.md), decision 209). `core/rackTemplates.ts` has the rules, `presets/templates.ts` the built-in ones and `ui/templates/` the store, the menu entries and the dialog. **Where the user asks for a new, empty rack, give `defaultTemplate().patch`,** not `{ modules: [], cables: [] }`; a rack the app is to fill itself, as an import does, stays empty. The description of a template is stored as `desc` of its Patch, and `ownTemplate` takes it out on reading, so that a new instrument does not get it.

## Deleting what is saved

Call `deleteSaved(store, name)` (`ui/deletions.ts`), never the store's own `takeOut`: the app records the deletion as a step of the song's undo history, whose steps are snapshots of the song or a `Deed` done outside it (`History.record` in `ui/useHistory.ts`).

## Saving, sharing and exporting

- `ui/savedStore.ts` is the list of named things in the browser behind both `ui/library.ts` (instruments) and `ui/songLibrary.ts` (songs), which also read and write the files.
- The rules for a song that leaves or enters are in `core/songShare.ts`, its link in `core/shareLink.ts`.
- The Instrument and Song properties dialogs share `fileTab.tsx`, `savedItems.tsx` and `liveField.ts`; the two audio exports share `renderDialog.tsx`.
- `renderSong` (`audio/offline.ts`) plays a song on an engine of its own, in step with the module clock by `audio/renderClock.ts` (decision 28).
- The limiter runs over the finished mix (`audio/limiter.ts`), and a parameter that follows a control moves with `glide` (`audio/glide.ts`): see decision 86.
- How loud an export is, and bringing it to a usual loudness, is `core/mastering.ts`, run in a worker by `audio/masteringDesk.ts` and shown by `ui/loudnessReport.tsx`: see decision 146.
- A new field of `Song`, `Track` or `Clip` must be kept by `sanitizeSong`; files and links then carry it. See decision 17.

## Stems

`stemsOf` in `core/songShare.ts` makes a song of each track heard; `ui/renderDialog.tsx` renders its `takes` one by one into a ZIP file (`core/zip.ts`). A render gives a `Sound` (`core/sound.ts`), encoded by `encodeSound`; `limited` changes a quiet mix in its place, without a context of its own, so never use a mix after giving it there. See decision 188.

## The address

What stands after its `?` (`song`, `present`, `play`: `core/startLink.ts`) and the share link after its `#` are opened by `ui/openedAddress.ts`, and `ui/startDialog.tsx` asks for the press that sound and full screen need. Full screen is switched by the store `fullScreen` (`ui/present/useFullScreen.ts`), from within a click or key. See decision 183.

## Names the same as an example

The plan for a user’s song (or instrument) with the same name as an example is in [docs/same-names-plan.md](../same-names-plan.md): all its phases are built (decision 186, and *Built-in example instruments* in AGENTS.md).

## The plan for copying as text

The plan for copying songs, instruments, modules, tracks and clips as text and pasting them anywhere, also in another browser, is in [docs/universal-paste-plan.md](../universal-paste-plan.md): all its phases are built (decisions 154 to 156).

## The plan for MIDI files

The plan for opening MIDI files, with General MIDI instruments and a drum kit, is in [docs/midi-plan.md](../midi-plan.md); all its phases are built: `Patch.gm`, the General MIDI program an instrument stands for (`core/generalMidi.ts`), chords and velocity in the instruments that have one, opening files (see below), the drum kit KIT (decision 24), an instrument for every program (`presets/gm/`, decision 25), tempo changes and lanes (decisions 26 and 27).

## Opening MIDI files

`core/midiFile.ts` reads the bytes, `core/midiAbout.ts` makes the song's description of its texts, `core/midiImport.ts` makes parts and then tracks of them, and `ui/midiImport/` holds the dialog, the choice of instruments (`MidiInstruments`) and dropping a file. Tests write their own files with `tests/midiBytes.ts`. See decision 23.

## Saving MIDI files

- `core/midiExport.ts` makes events of the tracks chosen, `core/midiWrite.ts` bytes of those, and `ui/midiExport/` is the dialog.
- The numbers MIDI gives to controllers are in `core/midiNumbers.ts`, and `ui/midiParts.tsx` is the list both dialogs show.
- A new kind of lane needs a place in both directions. See decision 32.
