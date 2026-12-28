# Plan: two songs with the same name

All phases are built. What was decided on the way is in decision 186 of [decisions.md](decisions.md). The eval's cases for it, 120 and 121, passed on 2026-12-28.

## The trouble

The app knows a song by its name alone. That was enough while nobody could save a song under the name of an example (decision 11). It is not once a **new example** gets a name that a user has already used, as happened with *Eisenherz*. For that user:

| What they do | What happens now |
|---|---|
| Save their own song (Ctrl+S or *Save*) | Refused: "is an example song. Give it a name of your own" |
| Change its description or category | Locked, for the same reason |
| Open the example, then *Reload song* | Their own song opens instead, as `unchangedSong` looks among the saved ones first |
| Look at the orange marks on the knobs of the example | They compare with their own song (`Originals`) |
| Ask the assistant to open the example | It opens theirs; the example cannot be reached (`openSong` in `core/ai/libraryTools.ts`) |
| Ask the assistant to save their own | Refused |
| Open the app with `?song=` and the name | The example opens, as a link should do the same for everybody (`songNamed`); their own cannot be opened so |
| Look in the Song menu | Two entries with one name, and both marked as the one that is open |

Nothing is lost: the saved song is still there, and can be saved under another name. The same can happen with a new built-in **instrument**.

## The idea: a song remembers that it is an example

`Song.example` holds the name of the example it was opened from. Whether a song is an example is asked of that, never of its name.

- **Set** where an example is made (`exampleSong` in `songs/index.ts`), and kept by `sanitizeSong`, so also over a reload, in files, in links and in what is copied.
- **Taken away** when the song is renamed or saved under a name of its own. From then on it is the user's.
- **One question to ask:** `isExample(song)` in place of `isExampleSong(song.name)`.

So a user's own *Eisenherz* is simply theirs: it can be saved, described and reloaded.

### Rejected

- **Renaming the user's song by itself,** to *Eisenherz (2)*. It is their song, and they may look for it by its name, or have it in files.
- **Names for new examples that nobody can have.** We cannot know what users have saved.
- **Ids for all songs.** They would serve this too, but songs live in files and in older versions of the app without them, and only the examples need telling apart.

## The rules

1. **Saving.** An example is not saved under its own name, as now. A song that is not an example may be saved under any name, also that of an example.
2. **Naming a song like an example.** Allowed, as the two can be told apart. This eases decision 11, whose reason was that they could not.
3. **Reload and the orange marks.** An example goes back to the example, any other song to what is saved under its name. Never from one to the other.
4. **In the menus.** Where both exist, the entries say which is which: *Eisenherz* with *yours* or *example* after it, small. Without a namesake nothing changes. Only the one that is open is marked.
5. **The assistant.** `openSong` takes the user's own first, as now, and gets `example: true` to choose the example. It says which it opened. As a tool's description changes, docs/ai-eval.md is to be run by hand.
6. **An example that is renamed or removed** in a later version: a song whose `example` names none that exists is the user's own.

## The song that is open when the update comes

Songs from before have no `example`. Those saved are the user's, as an example could not be saved under its name. The song that is open may be either:

- its name is that of an example, and nothing is saved under it: it is taken for the example, as now
- something is saved under it: it cannot be told. *Save* then asks: **Replace yours**, or **Save under another name**. It must not replace the user's song without asking, as the open one may be the example

A file or link from before with the name of an example is taken for the example, unless it differs in its notes: then it is the user's.

## Phases

1. **Songs:** `Song.example`, `isExample`, saving, reloading, marks, the menu, the question above. Tests for each row of the table.
2. **Instruments:** the same for a saved instrument with the name of a built-in one. `Patch.builtin` in place of `isPresetName`; instruments are copied into every song, so older songs have many without it. There, a name that is both built in and saved is taken for the saved one if the modules match that better.
3. **The assistant:** the change to `openSong`, and the eval.

Phase 1 is the one that matters, and can go out alone.
