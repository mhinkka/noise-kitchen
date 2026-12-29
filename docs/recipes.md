# Recipes for common changes

Step-by-step instructions for the changes most often made to Noise Kitchen. Read [AGENTS.md](../AGENTS.md)
first for the layout, the data model and the conventions. Finish every change with `npm run check`.

## Add a module

Copy a small module that is close to what you need: SWITCH (gates, buttons, lights) and MULT (no knobs) are short and
complete. A module is two files, `src/modules/<type>.ts` and its panel, `src/ui/panels/<type>.tsx`: see decision 96.

1. **Write `src/modules/<type>.ts`.** It may not import React or anything of `ui/`. It contains:
   - **A header comment** saying what the module is.
   - **The audio class**, extending `AudioModule` (`src/audio/AudioModule.ts`):
     - In the constructor, create the jacks: `this.input('id')` and `this.output('id', node)` for audio
       and CV, `this.gateInput('id', (on, t) => …)` and `this.gateOutput('id')` for gates.
     - Create nodes with `this.gain()` and `this.constant()`, or call `this.own(node)`, so they are
       cleaned up with the module.
     - React to knobs in `onParam(key, value)`, and to the 25 ms module clock in `tick(now)`.
     - Mind that `onParam` can run before the constructor has finished: guard with `if (!this.x) return`.

     For sound computed sample by sample, extend `DspModule` and write a self-contained `Dsp` class in
     `src/audio/<name>Dsp.ts`. Its source is also loaded alone into an AudioWorklet, so it must not
     import anything.
   - **The spec**, a `ModuleSpec` with:
     - **`def`**: type, short name, full name, width in `hp`, `color: moduleColor('<type>')`, `params`
       (made with `param()` and `toggle()` from `core/params.ts`), `inputs` and `outputs` (made with
       `port(id, label, 'cv' | 'gate' | 'audio')`).
     - **`doc`**: `purpose` (one line, shown in menus), `about`, a line for every parameter, input and
       output, `usage` and `tips`. The documentation is checked by a test: every parameter and port
       needs its line.

     Export the spec as the file's default export, and what the panel needs of the audio class by name.
2. **Write the panel**, `src/ui/panels/<type>.tsx`, a component made of the controls in `src/ui/controls.tsx`, as the file's default export:
   - `K` for a knob, `T` for a button, `J` for a jack.
   - `Knobs`, `Ins`, `Outs` and `PortRow` lay them out; `Grow` pushes the jacks to the bottom.

   Read the module's audio with `useAudio<MyAudio>()` and redraw lights in `useRaf`.
3. **Register the type in four places:**
   - Add it to the `BuiltinType` union in `src/core/types.ts`.
   - Add it to a family's `types` in `MODULE_GROUPS` in `src/core/moduleGroups.ts`. This sets its colour
     and its place in the Add module panel.
   - Import it in `src/modules/index.ts` and add it to `BUILTIN`. The key must be the type, so a name
     that is a reserved word is written `switch: sw`.
   - Import its panel in `src/ui/panels/index.ts` and add it to `PANELS`, in the same way.

   The type check or `tests/core/moduleRegistry.test.ts` fails if a step is missing.
4. **Style the panel** in the matching file in `src/styles/` (or a new file imported last in `index.css`), with a class prefix of the module's own: for example
   `.swleds` and `.swbtns` for SWITCH. Use a darker label colour such as `#3a3b40` on light panels.
5. **Test** any logic that is not tied to Web Audio, in `tests/audio` or `tests/core`. Put that logic
   in a plain class, as `audio/switchRouting.ts` does.
6. **Add at least one example instrument** that uses the module (see below).
7. **Update the README:** the module list and the module count.

## Add an example instrument (preset)

Presets are in `src/presets/`, one file per category (`bass.ts`, `pads.ts`, …), plus `metal.ts` (made of others with `extended`), `subPresets.ts`
(built from sub-patches), `scenePresets.ts` and `scriptPresets.ts`; those made for General MIDI are in `gm/`. Each is `{ name, category, desc, patch }`, with `gm`
when it stands for a General MIDI program (1–128, as in GM's own list; one built-in instrument for each number).
Such an instrument ends in `touch()` from `presets/parts.ts`, a VCA that follows the velocity. It must sound at the pitch written: to have it an octave down on the computer keyboard, use
`KEYS_AT(-1)`, not the oscillator's Freq. Match its level to the others with `tools/gmLevels.ts` (decision 25).
Common parts such as `KEYS`, `OUT`, `SCOPE` and `MIX0` are in `presets/parts.ts`. A new file must be
added to `PRESETS` in `presets/index.ts`.

```ts
{
  name: 'Taking turns', category: 'Leads',
  desc: 'What it is, what to press first, and what to try.',
  patch: build(
    [KEYS, ['vco1', 'vco', { freq: 0 }], ['switch', 'switch', { tgl: 1 }], OUT],
    `keys.voct>vco1.voct keys.gate>switch.sel vco1.saw>switch.a switch.out>out.l`),
},
```

- **Modules** are `[id, type, params?, own?]`; for MULTI the fourth is its `Multi`, with its zones and envelopes, and for NOTE its text. Any knob you leave out takes its default.
- **Cables** are `from.port>to.port`, separated by spaces or newlines. The port ids are the ones in the
  module's `def`.
- **The category** is one of `CATEGORIES` in `src/core/categories.ts`.
- **The description** is Markdown, shown in the menus' tooltips and in Instrument properties. Write it
  in this shape, leaving out the parts it has nothing for:

  ```ts
  desc: 'One or two plain sentences: what it is and how it sounds.\n\n' +
    'How it works, in a short paragraph; or, when it has several parts, a list:\n- **BASS**: what the part does\n- **DRUMS**: …\n\n' +
    '**Play:** press **Run** on SEQ-8, then play a few keys.\n\n' +
    '**Try:**\n- one suggestion per item\n- turn **Decay** for longer notes',
  ```

  - Section labels are **Play:** and **Try:**. A single suggestion stays on the label's line;
    two or more become a list.
  - In Play and Try, put the controls to press or turn in bold (**Run**, **Cutoff**). Module names
    stay plain capitals (SEQ-8), except as list labels for the parts of a band.
  - No headings, links, code or pictures: the tooltip is narrow.
  - Write one block per line of source, joined with `+`. End every block but the last with `\n\n`,
    and separate list items with `\n`.
  - `tests/ui/markdown.test.ts` checks that every description reads as well-formed Markdown.
- **The tests** (`tests/presets.test.ts`) need unique names, a patch that survives `sanitize`
  unchanged, and every module both cabled and leading, through cables, to AUDIO. If `build` logs
  `Preset has invalid cables`, a port id is wrong.

Helpers in `src/presetKit.ts`:
- `voice(prefix, wave, vco, vcf, env, level)` gives a VCO, VCF, ADSR and VCA voice.
- `semi(n)` turns semitones into a SEQ-3x8 knob value.
- `C_MINOR_PENTA` and `A_MINOR` are QUANT scales.
- `extended(patch, mods, wires, before)` makes an instrument of another with more modules, and `withChanges(patch, changes)` with other knob settings.

### Built from sub-patches

Build the whole patch flat first, then wrap groups of modules with
`wrap(p, ids, subId, NAME, knobs, labels)`. Wrap the innermost groups first. See `switchyard()` in
`src/presets/subPresets.ts`.

- **Knobs:** `knobs` lists the knobs to show, as `[innerModule, param, label]`. For a sub-patch inside,
  use `[innerSub, 'k1', label]`.
- **Jack labels:** `labels` renames jacks, keyed by their default label (`'In 2'`, `Clk`) or by `'@i1'`
  and `'@o1'`. Those ids number the jacks in the order the cables cross the group. When labels repeat,
  print `p.modules.find(m => m.id === subId).sub.ins` in a test to see which is which.
- **Clocked switches:** a gate at clock start counts. For example, SWITCH in Toggle mode flips at the
  very first section gate, so start it on the other side.

## Add an example song

Example songs are in `src/songs/`, one file each, listed in `EXAMPLE_SONGS` in `index.ts` with a name, a
category (one of `SONG_CATEGORIES` in `core/categories.ts`) and a Markdown description. Write one with the helpers in `songKit.ts`:

- `melody('1/ C4 0.5/ - E4+G4')` writes notes: a number and a slash set the length in beats, `-` is a rest and `+`
  joins a chord. `bars(from, to, notes, every)` puts them in a clip, repeating every so many bars.
  `1:3/` is a third of a beat, `60%` a velocity, and `|` starts another voice from the beginning.
- **A long score** is made from a MIDI file with `tools/midiToScore.ts` (its header says how), into a file of its own such as
  `allegrettoNotes.ts`; `scoreClips` makes the clips. Check the pitch of transposing instruments, which files often get wrong.
- **A song with ten tracks or more** must be light enough to play live: use `player(name)` instead of `example(name)`, with
  `solo` for each part that has one line. Render the busiest bars, and keep their cost below about 70% of real time.
- `example(name)` is a built-in instrument. A song that needs a new sound gets a new preset (see above), so that it can be
  used in other songs too.
- **Give it its harmony:** `makeSong` takes the `key`, and the `chords` as text (`'Am F 2/ G E7'`, one to a bar unless a length says otherwise) or from
  `progression`. Add it to the test that compares the chords with the notes that play. `hall` gives all tracks one shared reverb, best with `player`.
  Keep it low, about 0.1 to 0.2: every track adds to the same hall, so with many of them it covers the quiet ones. Rendered apart (`renderTracksApart`), it should be about 12 dB below the tracks together.
- **Bars and keys that change:** `makeSong` takes `meters` and `keys`, each with the bar it starts at; `barStarts(meters)` gives the beat of a bar for the clips. `linked(clip, beats)`
  puts linked clips at several places, and one that also follows the chords (`following`, with its key) plays in every key. See `waltz.ts`.
- **A sequencer needs a gate.** With its Run on it also plays while the song is stopped, so let the track's note open
  it: TRACK IN's gate into LOGIC or a VCA, and a `hold` clip where it should be heard.
- **Balance it by measuring.** Render it with `renderSong`, the mix and each track alone, and keep peaks below the limiter. Then set the
  song's master volume (`vol` of `makeSong`) so that the whole is about as loud as the other example songs: between −14 and −16 LUFS where its peaks
  allow, and no peak over full scale in the file. *Check the loudness* in the export dialog tells both.
- **The music itself must be free**, not only the edition: this repository is public under the GNU AGPL 3, which lets everybody use and change what is in it. A
  tune is free when its composer died more than 70 years ago (Sibelius: from 2028) or it is traditional. A song still under copyright cannot be added, not even as an arrangement of our own.
- **Notes taken from a published edition** need a licence that allows it, and the credit it asks for: in the file, in
  the song's description and instruments, and in the README.
- **The description** is kept in the song, and follows the same style as an instrument's (see above).

`tests/songs.test.ts` checks that a song survives `sanitizeSong`, that each track has a module to play its notes, and that
it never needs more voices than the instrument has.

## Add a setting

1. Add the field to `Settings` in `src/ui/settings.ts`, with a JSDoc line, a default in `load()` and its
   tidy-up there (for example `s.paused = !!s.paused`). It is then kept across reloads.
2. Read it in components with `useSettings()`, outside React with `getSettings()`, and change it with
   `setSettings({ field })`.
3. Show it in `src/ui/settingsDialog.tsx`, beside related settings.
4. Mention it in the README's Settings line.

## Add a dialog

1. Write `src/ui/<name>Dialog.tsx`, using the dialog structure every dialog shares:

   ```tsx
   <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
     <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="x-title">
       <header><h2 id="x-title">Title</h2><button className="close" onClick={onClose} aria-label="Close">×</button></header>
       <section className="lib-one">…</section>
       <ResizeGrip />{/* optional: makes it resizable */}
     </div>
   </div>
   ```

   - Moving by the header comes free.
   - Handle Esc in the dialog: the rack's key handler ignores keys inside dialogs.
   - For tabs, use `Tabs` and `tabPanelProps` from `ui/tabs.tsx`. For buttons along the bottom, use a
     `<footer className="lib-foot">`.
2. Keep its open state in `App.tsx`, next to the other dialogs (`dialog`, `libOpen`, `settingsOpen`),
   and render it near the end of App's JSX. Keep the dialog's own logic in its file.

## Add an entry to the Instrument menu or the palettes

Menus are lists of `MenuEntry` (`src/ui/menuLists.tsx`), built in `src/ui/presetMenu.tsx`. The palettes
(`modulePalette.tsx`, `instrumentPalette.tsx`) show the same entries, with sub-menus as sections:
- **An item** is `{ key, label, onSelect, title?, tipTitle?, modules?, star?, badge?, color? }`. Its
  `title` becomes the tooltip.
- **A sub-menu** is `{ kind: 'sub', key, label, items, search?, empty? }`.
- **A heading** is `{ kind: 'head', key, label }`.

For an Instrument menu action, add a value to `MenuAction` and handle it in `menuAction` in `App.tsx`.
Module tooltips come from `moduleTip()` in `ui/moduleTip.ts`, and module lists from `moduleSummary()`
in `core/instrumentInfo.ts`.

## Keep something in the browser

1. Put the pure rules (tidying stored data, adding, removing, limits) in `src/core/<thing>.ts`, with
   tests.
2. Put reading and writing in `src/ui/<thing>Store.ts`, under a key `modsynth.<thing>.v1`, inside
   `try`/`catch`. Storage can be full or blocked, and old data can be malformed.

`ui/categoryStore.ts` with `core/categories.ts` is a small example.

## Use or add a colour

1. Look in `core/themes/mixed.ts` for a colour by what it is *for*, not by how it looks in Mixed. In the styles it is a CSS variable: `panelTop` is `var(--panel-top)`. Let it through with `color-mix(in srgb,var(--accent) 20%,transparent)`.
2. Mind where it is. On the app use the names for surfaces, lines and text; on a module's panel those that start with `panel` or `control`; on a display those that start with `screen`; on a clip `clipInk`. What is a light uses `on`, and text or a thin line `onText`.
3. On a canvas ask `colors()` (`ui/themes.ts`) each time you draw, with `faded` (`core/themes.ts`) to let a colour through. Never keep it in a constant.
4. Only if none fits, add a name to `core/themes/mixed.ts` and the same line to `styles/00-theme.css`. `tests/themes.test.ts` tells what is missing. See whether `light.ts` and `dark.ts` need a value of their own, and look at it in all themes.
5. If it is text or a mark, add it to the pairs in `tests/themes.test.ts` with what it lies on, so that no theme makes it hard to read.
6. A colour that a module or a category brings goes through `readable` (`core/themes.ts`) where it is text.

## Add a theme

1. Write its colours in a file of its own in `core/themes/`, starting from those of `mixed.ts` or `light.ts` and changing what differs, as `dark.ts` does.
2. Add its id to `ThemeId` and the theme to `THEMES` in `core/themes.ts`. The choice in Settings, its picture and the script at the start of the page follow by themselves.
3. What else it changes goes in its `style` (`ThemeStyle`): shadows, how round corners are, glow, and what lies over the panels.
4. For pictures, write a `Decoration` in a file of its own in `core/decorations/`, with the helpers in `drawing.ts`. Keep them still, let nothing look like the round light of a button, and let no glow reach the edge of the picture, where it would be cut.
5. Give it `palettes`: `PLAIN_PALETTES`, or seven colours for cables and tracks and ten for sections of its own, with their names, in `core/themePalettes.ts`.
6. Run `tests/themes.test.ts`: it names each text and mark that is too faint. Then look at every view in the built app, also while it plays.
