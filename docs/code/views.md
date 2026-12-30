# Views, themes, toolbars and tooltips

What the user sees that is not the timeline or an editor. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Themes

- The plan for themes, chosen in *Settings → Colors*, is in [docs/themes-plan.md](../themes-plan.md): all its phases are built: every colour has a name by what it is for, and the themes (`THEMES` in `core/themes.ts`, their colours one file each in `core/themes/`, their pictures in `core/decorations/`, the cable, track and section colours they suggest in `core/themePalettes.ts`) are chosen in `ui/themePicker.tsx` and put on the page by `ui/themes.ts`.
- Something that stands still on a canvas asks `useTheme` so as to be drawn again, and a colour that a module or category brings goes through `readable` where it is text (decision 121).
- Write a round corner as `calc(6px*var(--corner))` and the glow of a light as `0 0 calc(8px*var(--glow)) …`, so that themes can change them, and never move anything in a decoration (decision 122).
- Never write a colour out in the styles or components: use `var(--…)`, or `colors()` (`ui/themes.ts`) on a canvas, with the names in `core/themes/mixed.ts` (decision 120, and *Use or add a colour* in [the recipes](../recipes.md)).

## Colours of modules

Never keep `def.color`, nor copy a definition without `liveColor` (`core/moduleGroups.ts`): it is worked out from the colour the user gave to its category, and what shows it draws again by `useModuleColors` (`ui/moduleColors.ts`). See decision 168. Jacks that carry several channels look different (`wideJacks`, `JackFace`, decision 167).

## Size of controls

- `settings.controlSize` is CSS zoom on what `styles/35-control-size.css` lists, through `ui/controlSize.ts`.
- A new control outside the rack, the lanes and the editors that is in none of those must be added there: in the first list, or in the second if the app places its box in pixels of the window.
- Pixels counted against such controls are multiplied by `controlSize()`. See decision 164.

## Phones

Every view and dialog has to fit an iPhone: 393 pixels wide, and about 660 high with Safari's bars.

- **Heights are `dvh`,** never `vh`: on iPhones `vh` counts the part under the bars of the browser, so a dialog of 90vh is cut off.
- **Rows wrap** (`.about-bar`, `.swatches`): a dialog leaves about 320 pixels for its buttons. A menu is never wider than the window, and up to 700 pixels its entries wrap too.
- **Fields do not zoom the page in** on iPhones and iPads: `ui/focusZoom.ts` (decision 238). Text in a field may thus be smaller than 16 pixels.

## Headings of lists

The small capitals over the lists of the palettes, menus, tooltips and the CPU meter are one font, `--heading` (`01-base-toolbar.css`): use it for a new heading, and change its size there. In a palette, an entry that does something else than add one of the things listed, as *New instrument* and *Libraries…*, has `action` and is written in it too.

## Toolbars

Each is a `Toolbar` (`ui/toolbar.tsx`), which keeps to one line by the rule in `core/toolbarFit.ts` and moves the rest into its ⋯ menu (`ui/toolsMenu.tsx`).
  What is in them, in order, is listed in `core/toolbars.ts`, from which Settings makes its Toolbars tab (`ui/toolbarSettings.tsx`): a new tool goes there and in the `nodes` of its toolbar.
  A tool may be in the page twice, or out of sight: keep keys and other work that must happen once out of it (as `useSpacePlays`), and draw its menus over the page. See decision 80.
  What serves both views goes in the header in `App.tsx`, what only concerns the tracks in
  `ui/tracks/trackList.tsx`, and what only concerns the instrument in `ui/rackBar.tsx`. Menus need a `.tools` around them.
  The lists of a menu, with sub-menus and search, are `MenuLists` (`ui/menuLists.tsx`), which `DropMenu` and an entry of a context menu with a `child` (`ui/moduleMenu.tsx`) both draw.
  In every context menu (`ModuleMenu`) copying, cutting, pasting, duplicating, removing and selecting all come first, as one group: name such an entry as in `ui/menuOrder.ts`, and it goes there by itself.
  A `DropMenu` in a dialog needs `overPage`, or the dialog's edges cut it.
  What is added to a view is in the palette at its left: `ui/modulePalette.tsx` and `ui/instrumentPalette.tsx`, both
  on `ui/palette.tsx`, whose entries are menu entries; `ui/paletteRoom.ts` says when one lies over its view. A palette stays on screen, so a store it shows must call
  `savedChanged()` (`ui/savedChanges.ts`) after writing.

## Guides of the views

- The texts are `core/viewGuides/`, one file for each view, and `ui/viewHelp.tsx` shows them in the window that modules have too (`ui/helpWindow.tsx`). Every `Toolbar` has a `guide`, which its ? opens. See decision 229.
- The window floats and blocks nothing (decision 230): it is an `aside.help`, not a dialog, so that keys pressed in it still reach the app, and has no `.overlay`. What it shows is `openHelp` (`ui/openHelp.ts`), one thing at a time, drawn by `ui/helpShown.tsx`; its place and size are `ui/helpPlace.ts`. All of it, and how far it is scrolled, is left for the next page in `viewMemory`.
- A new tool in `core/toolbars.ts` needs its text there (`toolGroup`), or the type check fails. **Nothing checks the rest: when you add or change a shortcut, a gesture or a control outside the toolbars, change its guide too,** and the table in the README.
- Shortcuts are written as on a PC, and drawn by `keyCaps` (`core/shortcuts.ts`). In the texts, name a key only in brackets, as in a tooltip.

## Tooltips

Any element with `data-tip` (and optionally `data-tip-title`) gets the page's tooltip.
  Do not use `title` for this. A module list in a tooltip goes in `data-tip-mods` (see `tipModules`).
  - **Shortcuts** are written as on a PC (`Ctrl+S`), and shown to suit the keyboard: `core/shortcuts.ts` has the rules, and `ui/shortcuts.ts` knows the device. Menu entries give theirs in `keys`, not in `hint` or the label. Tooltips (`data-tip`, not Markdown) and messages (`flash`) are done for you; a `title` goes through `keysIn`. In a text, put a shortcut in brackets after what it does, as in “Undo (Ctrl+Z)”: brackets with one are left out where there is no keyboard. See decision 216.
  - `ui/tipPlace.ts` says where a tooltip goes: never over the pointer, and cut only where all of it fits nowhere.
  - `data-tip-md` draws the text as Markdown, in a box that scrolls and that the pointer can use.
  - `data-tip-cat` and `data-tip-cat-color` (`category` in `tipAttrs`) name a category in its colour under the heading.
  - `data-tip-live` is a line kept current while the tooltip is open: the component goes on writing the attribute (`ui/songPlace.tsx`).
  - `data-tip-hold` opens the tooltip on a long press on a touch screen (`ui/holdTip.ts`).
  - The tooltip cannot show a tooltip over itself, so a control inside it uses `title`.
  - `data-tip-opens` says whose properties a click on the tooltip opens (`ui/properties/tipOpens.ts`): give it (`opens`) to every tooltip of an instrument, a song or a module. A control that itself opens properties has `TIP_PRESS`; for both the tooltip says so at its foot (`ui/properties/opensHint.tsx`). `openedBy` finds what it names, and `StoredDialogs` shows what is not open in the usual dialogs. Module properties are `ui/properties/moduleDialog.tsx` over `core/moduleFacts.ts`. See decision 153.
  - `tipAttrs` in `ui/menuLists.tsx` builds these attributes; `instrumentTip` in `ui/presetMenu.tsx`
    gives any instrument's tooltip, used by the menu entries and the toolbar's instrument name.
    `songTip` in `ui/songMenu.tsx` gives a song's, with its instruments in `data-tip-insts`
    (`ui/instrumentChips.tsx`).
  - In a tooltip the pointer can use (Markdown or instruments), a chip with `data-tip` opens a second,
    smaller tooltip beside it (`tipinner`), on hover or a tap.

## Lyrics and the Present view

- The plan for lyrics that show while the song plays is in [docs/lyrics-plan.md](../lyrics-plan.md): all its phases are built: the words with their places (`Song.lyrics`, rules in `core/lyrics.ts`; `LyricLine.words` has the times of single words) and the Present view, `ui/present/presentView.tsx`, which lies over the tracks and the instrument while `settings.present` (decision 175), with the pieces for lyrics in `ui/lyrics/`.
- Its visualizers are classes in `ui/present/visualizers/`, listed there and in `core/visualizers.ts`, and drawn by `backdrop.tsx`, which gives them the sound (`engine.bandsNow`, `transport.notesBegun`; decision 180).
- What is counted down while nobody sings is `restAt`.
- The row over the tracks is `ui/tracks/lyricRow.tsx`, LRC files are `core/lrc.ts` and `ui/lyrics/lyricFiles.ts`, those in MIDI files `core/midiLyrics.ts`, finding lines in a recording `core/lyricFinder.ts`, and the assistant's `setLyrics` `core/ai/lyricOps.ts` (decisions 176 to 178).
- A song may have several lyrics, such as in two languages (`Song.lyricSets`, `core/lyricSets.ts`, decision 179): `Song.lyrics` are always the ones that show, so most code reads only those, and what keeps, moves or compares all lyrics of a song uses `otherLyrics` too.
- An example song's words are written with `sungLine`.
- Whatever changes a line's text must drop its `words`.
- Its lines are `lineList.tsx`, tapping is `useLyricTaps.ts`.
- While the view shows, the screen of the device stays on for a song that plays, and ten minutes after it (`ui/present/screenAwake.ts`, decision 193). In full screen its toolbar hides meanwhile, while the user is idle (`ui/present/idleWatch.ts`, decision 194).
- What must bring the tracks or the rack in sight goes through `showView` or `leavePresent` (`ui/splitView.tsx`).
- Ask `engine.heardBeat()` for the beat heard now, and `heardTime()` for its time.

## Welcome

`ui/welcomeDialog.tsx` shows at the first visit, which `WelcomeState` (`ui/welcomeState.ts`) decides in `main.tsx`: when nothing is saved yet, and not where the address asks for something. A song opened from it is presented in full screen, which must be asked for first of all, while the press still counts (`fullScreen.set`). To play a song just opened, use `usePlayWhenReady`: the engine has it only after the next render.

**Keys in menus** are the same everywhere (`ui/menuKeys.ts`, with the rules in `core/menuSteps.ts`): `MenuLists` and `ModuleMenu` call `moveByKey`, so what is put inside a `ModuleMenu` needs no arrow keys of its own. The mouse opens sub-menus by `onPointerMove`, not `onPointerEnter`, as a list that scrolls for the keyboard under a mouse at rest would fire that too.
