# Plan: themes

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 13, 46, 80 and 113.
Status: **all phases are built** (decisions 120 to 124): every colour has a name, and *Dark*, *Mixed*, *Light*, *Synthwave*, *Summer afternoon*, *Winter day*, *Christmas*, *Halloween*, *High contrast*, *Seventies* and *Phosphor* can be chosen (and *Misty Autumn*, which the user asked for later) in *Settings → Colors*, with decorations and their switch. The button *Colours of the theme* takes the colours that suit one for cables, tracks and sections, and the assistant can change the theme. The user agreed to the seven decisions below on 2026-12-25.

## What it should do

- *Settings → Colors* starts with **Theme**: a small picture of each theme to click. The app changes at once, and the choice survives a reload.
- A theme changes the whole app: toolbars, tracks, piano roll, mixer, dialogs, menus, the rack and the panels of the modules.
- The app as it is today is the theme **Mixed**, and looks exactly the same after this work.
- Text stays easy to read in every theme, and what a colour means stays the same: green is on, red records, amber warns.
- A theme changes only how this browser shows things. Songs, instruments, files and links know nothing of it.

## The themes

Text on its background has a contrast of at least 4.5 to 1 in all of these (worked out for the text, the quieter text, the accent and the panels). The rest of the colours are found in phase 2 onwards.

| Theme | The look | Background | Bars | Text | Quieter text | Accent | Panels (top, bottom, text) |
|---|---|---|---|---|---|---|---|
| **Mixed** | As today: dark, with pale module panels | `#121214` | `#1b1c1f` | `#ecebe6` | `#a3a3aa` | `#f2b134` | `#ecebe6` `#d6d3ca` `#1b1b1d` |
| **Dark** | Mixed with dark panels | `#121214` | `#1b1c1f` | `#ecebe6` | `#a3a3aa` | `#f2b134` | `#34363c` `#282a2f` `#ecebe6` |
| **Light** | White and near white, with a dark amber accent | `#f1f1ee` | `#ffffff` | `#1d1e22` | `#5c5e66` | `#9a5b00` | `#ffffff` `#ecebe6` `#1b1b1d` |
| **Synthwave** | Deep violet, neon pink and cyan that glow, a grid and a low sun behind the rack | `#140a2a` | `#1f1040` | `#f6eaff` | `#b79fd8` | `#ff5cc8` | `#2f1763` `#1e0e45` `#f6eaff` |
| **Summer afternoon** | Light and warm: cream, honey, burnt orange, rounder corners, sunlight from one corner | `#fdeccb` | `#fff8ea` | `#3a2414` | `#75502f` | `#a84300` | `#fffaf0` `#fbe3b4` `#3a2414` |
| **Misty Autumn** | The grays of fog with a little muted rust, hills one behind the other, bare trees and the last leaves | `#d3d6d4` | `#dfe1df` | `#292a2a` | `#4b4d4c` | `#84400f` | `#e6e7e4` `#cfd1ce` `#292a2a` |
| **Winter day** | Light and cold: snow, ice blue, dark blue text, faint frost at the edges | `#dfeaf4` | `#f6faff` | `#14263a` | `#4b6078` | `#155f9e` | `#fbfdff` `#dbe7f2` `#14263a` |
| **Christmas** | Dark fir green, gold accent, cream panels, and decorations in bright red and green: a string of lights along the rack's rails, baubles, candy stripes | `#0e2118` | `#16331f` | `#f7f1e1` | `#a9bda9` | `#e9bf55` | `#f8f1e2` `#e8dcc3` `#3a1210` |
| **Halloween** | Near black violet, pumpkin orange accent, a touch of slime green, and carved pumpkins that glow from inside, with a moon and bats behind the rack | `#120c17` | `#1f1529` | `#f4e9dc` | `#b3a2c0` | `#ff8f2a` | `#30263a` `#1f1728` `#f4e9dc` |

Three more are proposed (decision 7):

| Theme | The look | Background | Bars | Text | Quieter text | Accent | Panels (top, bottom, text) |
|---|---|---|---|---|---|---|---|
| **High contrast** | Black, white and yellow, clear borders, no decoration: for weak eyes, bright sun and projectors | `#000000` | `#0a0a0a` | `#ffffff` | `#dcdcdc` | `#ffd400` | `#141414` `#000000` `#ffffff` |
| **Seventies** | Walnut and cream, as an old synthesizer with wooden sides | `#241811` | `#35231a` | `#f5e7cf` | `#c9b091` | `#ee9a3a` | `#eadcbd` `#d9c79f` `#2a1b10` |
| **Phosphor** | Green on black, as an old computer screen | `#050a06` | `#0a140c` | `#b9ffc4` | `#74c486` | `#5dff7f` | `#0f1f13` `#09130b` `#b9ffc4` |

## How others do it

| Program | What it has | What we take from it |
|---|---|---|
| VCV Rack | A theme for the rack, and apart from it a wish for [dark panels](https://community.vcvrack.com/t/prefer-dark-panels-proposal/20071), which each module's maker may or may not support | *Dark* beside *Mixed*. All our panels share their styles, so every module can follow |
| Ableton Live | [Themes](https://www.ableton.com/en/live-manual/12/first-steps/) that can follow the system's light or dark mode, a warm, cool or neutral tone, and high contrast | High contrast as a theme of its own. Following the system is in *Later* |
| FL Studio | [Hue, saturation, brightness and contrast](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_themes.htm) knobs, themes to save, and themes made by users | Themes of one's own are in *Later* |
| REAPER | [Theme files](https://www.cockos.com/wiki/index.php/Preferences_Color_Themes) that can be edited as text and shared | The same |
| Bitwig Studio | Sliders for brightness and contrast, and [no themes](https://cdm.link/2024/07/bitwig-themes/) but those users make by patching the program | That people want them badly enough to do so |

## What there was before phase 1

- The styles use a colour written out about **1190 times** (some 330 different ones) in 30 files, and the components about 130 more. Only seven colours have a name (`:root` in `01-base-toolbar.css`). This is most of the work.
- Two kinds of surface are mixed in the styles: the app around, light text on dark, and the panels, dark text on light. A colour such as `#1b1b1d` is text in one place and a background in another, so they cannot be replaced by search alone.
- `.mod` already sets `--acc` to the module's own colour. A theme's accent must not end up inside panels by mistake.
- Knobs and jacks are drawings with their colours in `ui/controls.tsx`. Displays (SCOPE, SAMPLER, SPECTRUM and others) are painted on canvases, which cannot read CSS variables by themselves. So are the grid lines of the timeline and the piano roll, made as text in the components. The code editor has a theme object of its own.
- claude.ai sets `data-theme` on the page around the artifact (see `21-scrollbars.css`), so that name cannot be ours.

## Decisions

### 1. Displays stay dark in every theme

SCOPE, SPECTRUM, waveforms, the spectrogram and the envelopes keep a dark screen, also in Light, as a real device has. Traces glow only on dark, and the colours of a spectrogram say something. A theme may tint
the screen and its trace, as pink in Synthwave.

**The price:** in Light and the other pale themes there are dark spots on the panels.

### 2. Mixed stays what everybody has at first

Nobody's app changes by itself, and pictures in guides stay right.

### 3. A theme does not touch colours that belong to a song, or that the user chose

Tracks, cables and sections keep their colours. Each theme has a palette that suits it, and the palette editors get one more button, **Colours of the theme**, to take it into use for new cables, tracks or sections.

**The price:** a song made in Mixed has the colours of Mixed in Christmas too.

### 4. Christmas and Halloween are never switched on by the calendar

They are chosen like the others. An app that changes its look unasked is a surprise in the middle of work.

### 5. Decorations stand still and stay behind

Pictures lie behind the rack, the tracks' empty space and the welcome dialog, never under text or on a panel. They are drawn for the app as small SVGs or gradients inside the page, so that there is nothing to load, nothing for the security
policy to allow, and nobody's rights to ask about. A switch, **Decorations**, turns them off.

Asked for by the user, 2026-12-25:

- **Halloween has pumpkins in pumpkin colours:** orange `#ff7a18` with darker ribs `#c9540a`, a green stem `#5f8f2f`, and a face lit from inside in `#ffd24a`. They stand at the bottom of the rack's empty space, and a small one is in the welcome dialog.
- **Christmas has bright red `#e3262e` and bright green `#1fae4b`:** the lights and baubles in turn with gold `#ffcf4a`, and red and white candy stripes on the rack's rails. The green is much brighter than the fir green
  behind it, so that it is seen.

Falling snow or blinking lights would have the browser draw all the time, and the sound comes first. They are in *Later*, off at first.

### 6. A theme may change more than colours, but no sizes

Besides colours: how round corners are, how strongly lights and traces glow, shadows, the surface of the panels (flat, brushed, wood), and the rails of the rack. Fonts, text sizes and the sizes of panels stay, as
labels just fit in their places, and another font would be one more thing to load and to keep for use without a network.

### 7. Three more themes: High contrast, Seventies and Phosphor

High contrast is the useful one. The two others are for fun, and cost little once the rest is there.

## How it works

**A theme is data.** `core/themes.ts` holds the list, one file each in `core/themes/`:

```ts
/** A look of the app. dark: whether light text is on dark, for the browser's own controls and scrollbars. */
export interface Theme { id: ThemeId; name: string; about: string; dark: boolean; colors: ThemeColors; style: ThemeStyle; palettes: { cables: string[]; tracks: string[]; sections: string[] } }
```

`ThemeColors` has about 190 names by **what a colour is for** (45 were planned, see decision 120), in families: the app (`bg`, `bar`, `raised`, `hover`, `line`, `ink`, `mute`, `acc`, `onAcc`, `selected`), the panels (`panelTop`, `panelBottom`, `panelInk`, `panelMute`, `panelLine`, `outs`,
`knob`…), the displays (`screen`, `screenGrid`, `trace`), and the meanings (`on`, `rec`, `warn`, `bad`, `solo`, `link`). `ThemeStyle` has the numbers of decision 6, and the name of its decoration.

**CSS reads variables.** `ui/themes.ts` writes them on the root element as `--ink`, `--panel-ink` and so on (`cssColors`), sets `color-scheme`, and puts the id in `data-look`. The styles name no colours any more, except black and white for shadows and shine.
`:root` in `styles/00-theme.css` holds those of Mixed, so that the page is right before any script has run.

**Canvases read the object.** `colors()` gives those in use, and `useTheme()` draws again when it changes (Observer, as `ui/settings.ts` is). No canvas asks for computed styles while it draws.

**Colours of modules, cables and tracks** are made for dark surroundings. Where one is used as *text* or a thin line on the app's own background, `readable(color, background)` in `core/themes.ts` darkens or lightens it until it can be read. As a
stripe, a cable or a clip it stays as it is.

**No flash at the start.** In a pale theme the page would be dark until the app's script, over 3 MB, has been read. A short script at the start of the page sets the background and text colour from the setting. The security policy allows it by its hash, as it does the app's own
(`tools/csp.ts`); check that in the build. The background of the installed app (`tools/offline.ts`) is in its manifest and stays that of Mixed. The colour of the phone's status bar, `theme-color`, is set to that of the bar.

## Phases

Each phase leaves the app working, with nothing half themed to see.

1. **Names for colours.** Every colour in the styles and components gets a name from `ThemeColors`, file by file. Colours that differ by a shade nobody sees become one. Nothing to choose yet.
   *Done when* the app looks as before: the same views are photographed before and after and compared by a script, and `tests/themes.test.ts` fails for a new colour written out in the styles, outside a short list.
2. **Dark, Mixed and Light**, with the choice in Settings, `readable`, the knobs and jacks, the code editor, scrollbars and the start without a flash.
   *Done when* every view, dialog and module panel has been looked at in all three, and the tests find no text under 4.5 to 1, or marks and borders of controls under 3 to 1.
3. **Synthwave, Summer afternoon and Winter day**, with `ThemeStyle`, the decorations and their switch, and tinted displays.
   *Done when* they look like their names, and the UI figure of the CPU meter with a decoration is as without one.
4. **Christmas and Halloween**, and the palettes of all themes with the button *Colours of the theme*.
   *Done when* the pumpkins are orange and the bright red and green are seen at first sight, on a phone too, and on and off, and recording, can be told apart in Christmas also without seeing red and green.
5. **High contrast, Seventies and Phosphor**, and the assistant: `theme` among the settings it may change (`SETTABLE` in `appControl.ts`) and in what it is told of the app, so that "make it easier on my eyes" works. A case in the eval.

Phase 1 is the largest, and changes nothing one can see. Phases 2 to 5 are then each much smaller.

Update the README, AGENTS.md (which variables to use, and that no colour is written out) and decisions.md along the way, and `docs/recipes.md` with how to add a theme.

## What needs care

- **A thing forgotten** is the usual fault: white text on white in a dialog that is rarely opened. The contrast tests only know pairs of names, so each phase needs a tour of all dialogs, menus, tooltips, warnings and empty states, on a wide and a narrow screen.
- **Red and green in Christmas** already mean something in the app. There the theme's bright red and green are only in decorations, never on a button, a meter or a light that tells something, and no decoration
  looks like the round light of a button or stands beside one.
- **Selected, hovered, pressed and off** are often a slightly lighter shade today. In a pale theme they have to be darker. So they get names of their own, not white with some transparency.
- **Glow costs drawing time.** Synthwave's glow is on lights and the accent only, not on every border.
- **Shadows** that are fine on black are dirty on white: their strength is in `ThemeStyle`.
- **The orange marks** of changed knobs (decision 113), blue marks of learning a controller and the yellow of a jack that can be plugged have to stand out on every panel.
- **Sub-patches and scripted modules** use the same panels, and must follow without anything written for them.

## Later

- *As my device*: Light or Dark by the system's setting.
- Themes of one's own: copy one, change its colours, save it, share it as a file. The model allows it, as a theme is data.
- Moving decorations: snow, blinking lights, a slow sun. Off at first, never for those who ask their system for less motion, and standing still while the sound needs the computer.
- A theme kept with a song, for those who share theirs.
