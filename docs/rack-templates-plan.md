# Plan: templates for racks

Phases 1 and 2 are built, as described in decision 209 of [decisions.md](decisions.md). Phase 3 is only if wanted.

## The trouble

A new instrument begins as an empty rack. Whoever builds many begins each with the same modules, cables and rows: KEYS or TRACK IN, an envelope with its VCA, a mixer, AUDIO, some NEW ROW and INDENT. Today they load an instrument and change it, which leaves its name and description behind, or copy modules from another track.

## The idea

A **template** is a rack to begin from: its modules, knobs, cables and layout. A new instrument is a copy of it, without a name, and has no tie to it afterwards. One template is the **default**: *New instrument* begins with it.

| | An instrument | A template |
|---|---|---|
| Is for | Playing | Building one |
| Is chosen in | The Instrument menu, *Add track*, ‹ › | *New from template* only |
| Gives the new rack its name, description, category and GM program | Yes | No |

So templates never show among the instruments, nor in stepping with ‹ › or in search.

## What the user sees

- **New instrument** (Instrument menu and *Add track*) begins with the default template. Its tooltip names it.
- **New from template** beside it opens a list: the user's own, then the built-in ones, with the default marked. Choosing one begins with it this once.
- **Save as template…** in the Instrument menu asks for a name, with a box *Use for new instruments*. A name already in use asks before it replaces.
- **Rack templates…** at the end of the list opens the same dialog, which also has: make default, rename, delete (undoable, as with everything saved). To change a template, begin with it and save it under the same name.

### Built-in templates

| Name | Holds |
|---|---|
| Empty | Nothing. **The default until the user chooses another,** so nothing changes for anyone by itself |
| Voice | KEYS, VCO, VCF, ADSR, VCA, AUDIO, patched so that it sounds |
| Voice from the track | The same with TRACK IN |
| Sequence | SEQ-8, which has a clock of its own, before such a voice |
| Drums | TRIGS, KIT, AUDIO |
| Effect | RETURN and AUDIO, for the effects to go between |

They can be made the default, but not renamed or deleted.

## Where the default counts

| Where a rack begins | Begins with |
|---|---|
| *New instrument* in the Instrument menu, *Add track* and the menu of a track | The default |
| Double-click below the tracks | The default |
| *New song* | The default, for its one track |
| A track made by recording, pasting clips, importing or rebuilding | Empty, as now: the app fills it, or it needs no instrument |
| The first visit | The tutorial's rack, as now |

If the default was deleted, or came with a backup that does not hold it, *Empty* is used.

A rack from a template with sound differs from an empty one in *New song*: the message that asks to choose an instrument is then left out.

## How it is built

- **`core/rackTemplates.ts`:** the rules. `asTemplate(patch)` takes away the name, description, category, GM program, `builtin` and the lines of knobs; `fromTemplate(patch)` gives the copy. It lists fields to drop and spreads the rest, so that a new field of a Patch is kept.
- **`presets/templates.ts`:** the built-in ones, written with `presetKit.ts`, but not in `PRESETS`.
- **`ui/templateStore.ts`:** a `SavedStore` under `modsynth.templates.v1`, which must be added to `LIST_KEYS` (`ui/savedLists.ts`) and so comes into backups. Which is the default is a setting, `rackTemplate`, by name and whether it is built in, as the two may share a name (decision 186).
- **`newRack()`** there gives the rack a new instrument begins with. The four places above that write `{ modules: [], cables: [] }` for the user (`onNew` and `NO_MODULES` in `App.tsx`, `instrumentPalette.tsx`, `trackList.tsx`) ask it. The others stay as they are.
- **Samples:** a template can hold a SAMPLER, so `sampleHolders.ts` must name templates, or a sample they need could be deleted unasked.
- **Ids:** module ids must be fresh for each new rack loaded over another (`freshIds`), as with instruments.
- **Modules from libraries** that are not installed show as placeholders, as in an instrument.

## Phases

1. **Templates and the default:** the rules, the store, the built-in ones, *New from template*, *Save as template…*, the default in the places above, samples and backups. Tests: what a template keeps and drops, a deleted default, that every built-in template with a sound source sounds, and that none shows among the instruments.
2. **The dialog** to rename, delete and choose the default. README and `docs/code/storage-and-files.md`.
3. **Only if wanted:** exporting a template as a file and pasting it from another browser; the assistant beginning with a template. The last changes a tool's description, so docs/ai-eval.md is to be run by hand.

## Left out

- **Changing the instruments made from a template when it changes.** Each is a copy, as everything on a track is.
- **Templates for whole songs.** A saved song opened and saved under another name does that. It can get a plan of its own.
- **Putting a template into a rack that has modules.** Sub-patches, and copying modules, do that already.

## Decided

1. **Should *New song* begin with the default as well?** Yes, as it also makes a new, empty rack.
2. **Should *Empty* stay the default at first?** Yes. *Voice* would be kinder to beginners, as the first note sounds at once, but it changes what *New instrument* does for those used to it.
