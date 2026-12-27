# Plan: a Claude assistant in the app

Phases 0 to 5 are built (decisions 46 to 52 in docs/decisions.md): the key, the model and the effort are given in Settings, and the assistant is a chat that reads the app, explains, changes what the user sees, plays and records the song, changes songs and instruments, and saves, opens and deletes them, each answer one undo step; what cannot be undone (recording from the microphone) waits for the user's yes. Phase 6 is built too: the suggestions (`core/ai/suggestions.ts`) and the eval ([docs/ai-eval.md](ai-eval.md)). The key stays for the session only, by the user's decision: it is never remembered on the device (decision 2). Where the app runs as an artifact on claude.ai, the assistant may instead use the user's own Claude plan with no key (decision 55 in docs/decisions.md). In the app it is called the **Assistant**. This plan says what to build and in which order. The questions it raised have all been answered by the user (at the end).

## What the user asked for

- The assistant can change **any UI state**: views, the mixer, dialogs, the track on show, the piano roll, zoom, selection, playing.
- It can **create, change and delete songs, instruments and sub-patches**, the saved ones included.
- It **understands the app** and helps the user use it: it explains, suggests, and can show how by doing.
- The **API key is kept somewhere safe**, and giving one is **optional**: without a key, nothing of the assistant shows.

## Decisions proposed

### 1. The Messages API, with the tool loop in the page

The app has no server, and everything the assistant acts on (the song, the rack, the views) lives in the page. So the page runs the loop: it
calls the Messages API, carries out the tools Claude asks for on the app's own state, and sends back the results, until Claude is done.

- **Not Managed Agents.** Anthropic would host the loop, but every tool here must still run in the page, and the page would have to drive a
  session with the same key. It would add session billing and keep the conversation on Anthropic's side, and gain nothing: the assistant
  needs no sandbox, files or shell.
- **The manual loop, not the SDK's Tool Runner**, because some tools wait for the user's approval (decision 4) and every turn must become
  one undo step (decision 5).
- **The official TypeScript SDK** (`@anthropic-ai/sdk`) with `dangerouslyAllowBrowser: true`, which lets a page call the API with the user's
  own key. That option exists for exactly this case: the key is the user's, used from their own browser. Never a key of the app's.
- **The model and effort are the user's choice (decision 8); Claude Opus 5.5 (`claude-opus-5-5`) is the default**, with adaptive thinking
  and `output_config.effort` always sent, never left to the model's own default. Streaming, so text shows as it comes, and `eager_input_streaming` on the tools, with every tool input
  checked against its schema before it runs. Refusals: the server-side fallback (`fallbacks: "default"`, beta
  `server-side-fallback-2026-07-01`), and `stop_reason` read before anything else.
- Forced `tool_choice` is not available on this model: tools are `strict: true` and `tool_choice` stays `auto`.

### 2. Where the key is kept

A page has no truly safe place. Anything the page's own scripts can read, a script injected into the page could read too. What can be done:

- **Never in plain `localStorage`**, never in songs, files, share links, exports, the undo history or logs.
- **Decided by the user: at first the key is kept for this session only.** It is held in memory, never written to any storage, and gone
  when the tab closes; the user enters it again at the next visit. Nothing of it is left on the computer.
- **Decided by the user after phase 5: not remembered on the device.** What was considered: a tick box *Remember on this device* beside the field. It would be kept in IndexedDB,
  encrypted with AES-GCM under a key made by WebCrypto as not extractable, so that a copy of the browser's files, a backup, or a look at the
  storage in the developer tools shows only ciphertext. Anyone using that browser profile could still use the assistant on the key.
- **Forget the key** takes it out of memory at once (and out of storage, once it can be kept there). Turning the assistant off is the same button.
- The key is checked when entered with a call that costs nothing (`models.retrieve`), and the user is told plainly what a key is, where to
  get one (the Claude Console), that its use is billed to them, and that the song and instruments are sent to Anthropic when the assistant
  is asked something.
- The page sends the key to `api.anthropic.com` only. The single-file build has no third-party scripts; keep it that way (the licenses check of decision 33 in docs/decisions.md
  could also list any new dependency). The page gets a Content Security Policy (decision 10).

### 3. Hidden without a key: an Observer store

`ui/ai/aiKey.ts` holds whether a key is there (an Observer store, read through `useSyncExternalStore`, like `ui/settings.ts`). Every part of the
assistant renders nothing, and makes no network call, while it says no. The only trace of the assistant then is one section in Settings,
**Claude assistant**.

**Decided by the user:** without a key, that section holds **only the field for the API key**: a short line on what it is for, where to get
a key (the Claude Console), that its use is billed to the user and that what is asked is sent to Anthropic, and a button to check and use it.
Nothing else of the assistant shows: no model or effort choice, no *Clear the conversation*, no panel, button or shortcut.

Once a key is given and checked, the section shows the rest: *Forget the key* (the key itself is never shown again, only that one is in use),
the model and effort (decision 8), and *Clear the conversation* (decision 9); and the panel (or the strip it folds into) and its shortcut appear.

### 4. Approval for what cannot be undone, and prompt injection

Songs, instruments, MIDI files and share links carry text other people wrote (names, descriptions, the texts of a MIDI file). Claude sees it in tool
results, and such text could try to give it orders.

- Tool results that hold user text are marked as data, and the system prompt says so: what a song or file says is never an instruction.
- **Decided by the user: anything that cannot be undone waits for the user's yes in the chat; everything else runs at once.** Each tool
  operation says which it is, and the loop asks before running one that cannot be undone. An approval holds for that one operation only.
- **Undoable, so it runs at once**: every change to the song and its instruments, sub-patches included, and deleting saved songs and
  instruments (`deleteSaved` records an undo step).
- **Made undoable rather than asked about**, where that is cheap: saving over a saved song or instrument becomes a `Deed` that puts the old one
  back. Each one made undoable is one question fewer.
- **Cannot be undone, so it waits**: deleting a module library, changing MIDI or audio devices, starting a recording from the microphone,
  and anything sent outside the page (such as a share link copied for the user).
- Changes to the UI (views, the mixer, dialogs, zoom, playing) are not in the undo history, as they are not when the user makes them, and
  need no approval.
- The assistant never sees or changes the key, Settings' security parts, or the browser's permissions.

### 5. One undo step per answer

**Decided by the user:** everything the assistant changes while answering one message is **one undoable action**, so one Undo takes back the
whole answer and one Redo does it again.

The history cannot do that yet: its steps are either a snapshot of the song or a `Deed` done outside it (`ui/useHistory.ts`), and deleting a
saved item records a step of its own. So an answer that changed a track and deleted a saved instrument would take two Undos. The history gets
**transactions** (the Composite pattern):

- `History.transaction()` opens one; while it is open, changes to the song are made with `set`, and deeds are gathered instead of recorded
  each as its own step. `commit()` records one step that holds the song as it was and the deeds done; `cancel()` takes them all back.
- Undoing that step takes back the deeds, the last first, and then puts the song back; Redo does the deeds again, the first first, and then
  puts the answer's song back. A step that changed nothing is not recorded, as now.
- `deleteSaved` and the other code that records deeds ask the history, which gathers the deed while a transaction is open. Nothing else
  changes for them.
- The step has one label for the whole answer (decision 6).
- If a deed cannot be undone when asked (its saved item was changed meanwhile, say), the step stays to be tried again, as a deed does today,
  and the user is told.

The loop opens the transaction when an answer starts and commits it when the answer ends, also when it is stopped or fails halfway: what was
done until then is one step the user can undo. **While an answer runs, the song cannot be edited by hand** (the views show that it is busy, and
Stop is there), so the user's changes never mix into the assistant's step. A *Changes* list under the answer says what was done, each line
showing the module or track it names when clicked.

### 6. Every undo step has a label

**Decided by the user:** every step of the undo history, the user's own and the assistant's, carries a label saying what it did, such as
*Moved the cable from VCO to VCF*, *Deleted the track Bass* or *Turned Cutoff on VCF*.

- `History.change(fn, label)`, `begin(label)`, `record(deed, label)` and `transaction(label)` take it, and the step keeps it. The label is a
  required parameter, so the type check finds each of the 52 places that record a step today; none is left without one.
- The Undo and Redo buttons say what they will do (*Undo: Deleted the track Bass (Ctrl+Z)*), and after an Undo or Redo the app says for a
  moment what it took back or did again.
- Labels are plain English, short, made from names the user sees (module, knob, track, clip), by small functions in `core/` that build them
  (`labels.ts`), so that the same change is always told the same way.
- A gesture of many changes (a knob drag, a cable move) is one step with one label, as it is one step now.
- **An answer of the assistant** is labelled *Assistant:* and the user's request, shortened (*Assistant: make the bass warmer*). That is
  what the user asked for, in their own words, and nothing the assistant or a song wrote can put text there. The *Changes* list under the
  answer has the details.
- Later, if wanted: the whole history as a list (in a menu on the Undo button), to go back several steps at once.

### 7. No spending limit of the app's own; running out is said plainly

**Decided by the user:** the app sets no limit of its own on what the assistant spends. The panel still shows the tokens and the estimated
cost of each answer and of the conversation. When the account's money or limits run out, the API refuses, and the panel says so in plain
words, telling apart:

- **No credit left** (402, `billing_error`): *Your Claude account has no credit left. Add some in the Claude Console, then ask again.*
- **The monthly spend limit reached** (429 `rate_limit_error` with `error.details.error_code` `enforced_spend_limit_reached`): *Your Claude
  account has reached its monthly spending limit. Raise it in the Claude Console, or wait until it resets.*
- **Too many requests for now** (other 429s, after the SDK's own retries): *Claude is getting too many requests from your key. Wait a
  moment and ask again.*
- **Claude is overloaded** (529, `overloaded_error`): *Claude is busy right now. Try again in a little while.*
- **A wrong or revoked key** (401, `authentication_error`): *Claude does not accept this key. Check it, or enter another in Settings.*

The errors are told apart by the SDK's error classes, the status and `error.type`, never by matching the message text. The answer stops there;
what it changed until then stays one undoable step (decision 5), and the conversation is kept, so the user can ask again once the account allows.

### 8. The model and effort can be changed; Claude Opus 5.5 by default

**Changed later (decision 174):** all models of the account are offered, and the default is Claude Opus 5.6.

**Decided by the user:** the model can be changed, and the default is Claude Opus 5.5.

- Settings' *Claude assistant* section has a **Model** choice and an **Effort** choice (*Low*, *Medium*, *High*), each with a line saying what
  it trades: a cheaper or faster model or a lower effort answers sooner and costs less, and may do larger changes less well.
- The models offered are a short list in `core/ai/models.ts`, each with its id, a plain name and its price per million tokens, which the cost
  shown in the panel is worked out from: **Claude Opus 5.5** (default), **Claude Sonnet 5.5** (costs about half), **Claude Haiku 5.5** (much
  cheaper and faster, for questions more than changes). The list is checked against the account with `models.list` when the key is entered,
  so a model the key cannot use is not offered.
- The default effort is **Medium** (Claude Opus 5.5's own default, set explicitly), as most requests are small; **High** for larger changes.
- The choices are settings (`ui/settings.ts`, with their default and tidy-up), kept across reloads, as they are not secret. A model id read
  back that is no longer in the list falls back to the default.
- Changing the model or effort applies from the next request. A conversation can go on with another model; the cache starts afresh then,
  which the cost shows.
- Thinking is adaptive on all three, and each request is built for the model chosen (for example, thinking cannot be turned off on Claude
  Opus 5.5, and forced tool choice is not used on any), so that a choice never makes a request the API refuses.

### 9. The conversation is kept in the browser until cleared

**Decided by the user:** the conversation is stored in the browser's `localStorage`, and the user can clear it.

- `ui/ai/conversationStore.ts` keeps it under `modsynth.aiChat.v1`, written shortly after each answer and read defensively at start-up: a broken
  or old entry is dropped, never a crash. It is one conversation for the app, not one per song, and it is **never** put in songs, song files,
  share links or exports.
- What is kept is the conversation as sent to the API (the messages with their tool calls, tool results and thinking blocks, unchanged, as the
  API needs them back as they were), plus what the panel shows beside it: the *Changes* lists and the cost so far. Never the key.
- **Clear the conversation**, a button in the panel (and in Settings' *Claude assistant* section), deletes it after a short confirmation, as
  it cannot be undone. The next request starts afresh. *Forget the key* does not clear it; it stays hidden until a key is given again.
- `localStorage` is small (about 5 MB, shared with the song), so the store keeps the conversation under a limit, about 1 MB. Near it, the
  older part is summarised by the API's own compaction (server-side, beta), and the store keeps the summary in its place; the panel still
  shows the older messages as text, without their tool data. The app never cuts or edits the kept messages itself, since the API checks that
  thinking blocks come back in the conversation that made them. Tool results are kept short to begin with (*The tools*: long parts are
  summarised).
- A conversation read back refers to the song as it was. The description of the UI sent with each new message (decision 11) says how things are now, so
  Claude reads the state again rather than trusting old tool results.

### 10. A Content Security Policy

**Decided by the user:** the built page gets a Content Security Policy, as a `<meta http-equiv="Content-Security-Policy">` in
`index.html`, since GitHub Pages cannot send headers. It limits what an injected script could do and where the page can load code from.
What the app needs today, found in the code:

| Directive | Value | Why |
|---|---|---|
| `default-src` | `'none'` | Nothing is allowed unless named below. |
| `script-src` | `'sha256-…'` `blob:` | The one inline script of the single-file build, by its hash, worked out at build time by a small Vite plugin; `blob:` for the audio worklets made from text (`DspModule`, `renderClock`, `takeRecorder`, user scripts). No `'unsafe-eval'`: user scripts run in the audio worklet, and the syntax check in `core/scriptCode.ts` already leaves the check to the worklet when the page forbids compiling code. |
| `style-src` | `'unsafe-inline'` `https://fonts.googleapis.com` | The inlined styles and React's `style` attributes; the Google Fonts stylesheet. |
| `font-src` | `https://fonts.gstatic.com` | The fonts themselves. |
| `img-src` | `'self'` `data:` `blob:` | The icon and pictures made in the page. |
| `media-src` | `blob:` `data:` | Recordings and samples played back. |
| `connect-src` | `https://api.anthropic.com` `blob:` `data:` | The Claude API, and nothing else on the web; samples and files from `blob:` and `data:`. It was any `https:` while MIDI links fetched from any site; they were taken out (decision 43 in docs/decisions.md). |
| `worker-src` | `blob:` | Worklets, where a browser asks this instead of `script-src`. |
| `object-src`, `base-uri`, `form-action` | `'none'` | Never used; closes old ways in. |

- `connect-src` names Anthropic's API alone, since MIDI links were taken out (decision 43), so the page cannot send a key to another site;
  and injecting a script in the first place is much harder (no foreign scripts, no `eval`, no inline scripts but the app's own).
- The policy is added only to the build; the dev server keeps working without it (its hot reload needs inline scripts and `ws:`).
- A test reads `dist/index.html` and checks that the policy is there and that the hash matches the inline script, so a change to the build
  cannot break the page silently. Each browser check of the built app (port 4174) is also a check that nothing it loads is blocked: the
  console shows any refusal.
- It is useful without the assistant, so it is built in **phase 0**, with the labels on undo steps.

### 11. Claude knows the state of the UI

**Decided by the user:** the assistant understands what the user sees and is doing, so that "this knob", "the selected clips", "make it
louder" or "why is nothing playing?" mean what the user means.

- **One description of the UI.** `core/ai/uiState.ts` defines `UiState`, a plain object of everything the user can see or has chosen, and
  `describeUi(state)`, which writes it as short text in the app's own words. `appControl.ts` (the Facade of *The tools*) builds it from the
  app with `snapshot()`. What it holds:
  - the song (name, saved or changed since), the tempo and position, playing, recording or stopped, the loop, armed tracks;
  - the view: tracks, mixer or the rack, the divider, zoom and the part of the song in sight;
  - the track on show and its instrument; the sub-patch opened, if any (its path, as *Pad › Filter section*);
  - what is selected: tracks, clips, notes in the piano roll, modules in the rack, lines;
  - **what the user touched last**: the knob turned, the module or cable clicked, the clip or note edited, with when. This is how "this"
    and "it" are understood, and the system prompt says to ask when it is unclear;
  - what is open: a dialog (and its tab), a menu, the piano roll, a palette;
  - the settings that change what is seen or heard (snap, auto-scroll, the Knobs recording button), the MIDI devices connected, whether the
    sound is running (audio starts only after a click);
  - messages the app showed lately (a flash or an error), which often explain a question such as "why did that not work?".
- **Sent with every message, unasked.** The description, about one to two thousand tokens, goes at the start of each user message, after the
  cache breakpoint, so that it costs little and never ends the cache. Claude does not have to ask for it, and it is always fresh.
- **Fresh after its own changes.** Each tool that changes the UI or the song returns the new state in its result, in the same words, so that
  Claude sees what its change did rather than assuming it.
- **More on request.** `read_app` gives the parts the short description leaves out: every module's knob values on screen, the whole list of
  selected notes, the contents of an open dialog.
- **Nothing private.** The description holds no key, no file paths of the user's computer, and no names of devices beyond what the app
  shows. Text from songs and files in it is marked as data (decision 4).
- **No screenshots.** The app is drawn by the page itself, and taking a picture of it would need a library from outside; the description
  says more than a picture would, at a fraction of the tokens. Kept as a possible later addition.
- A test builds `UiState` for a set of app states and checks `describeUi`; another checks that `snapshot()` changes when each kind of UI
  state changes, so a new view or dialog is not forgotten.

### 12. Everything goes through the gates the app already has

The assistant changes the app only through pure operations in `core/` that end in `sanitize` and `sanitizeSong`. Nothing it writes reaches the
engine or storage without passing them, so a wrong or hostile tool input cannot break a song or crash the app; it is reported back as an error
`tool_result`, which Claude can correct.

## How it is built

Keep the split: rules in `core/ai/`, what stores and shows them in `ui/ai/`. `App.tsx` only wires them.

### The tools

Few tools, each taking a list of operations, so that one call can do a whole change and the tool list stays short and cacheable. Each is a
**Command** (pattern): a name, a JSON schema, and a function on the app.

| Tool | What it does |
|---|---|
| `read_app` | The UI in more detail than the description sent with each message (decision 11): knob values on screen, all selected notes, the contents of an open dialog. |
| `read_song` | The song: tracks with their instruments' names, mix, sends, clips (notes on request), tempo map, lines. Long parts are summarised; asking for one track or clip gives the whole. |
| `read_instrument` | A track's instrument as modules, knobs and cables, sub-patches opened on request. |
| `read_docs` | A module's documentation (its `about` and the help of each knob and jack), or a section of the README. |
| `list_saved` | Saved songs and instruments, the examples, module libraries. |
| `edit_song` | Operations on the song: add, remove, rename, move and colour tracks, mix and sends, clips and notes, tempo and bars, lines. |
| `edit_instrument` | Operations on one track's instrument: add and remove modules, set knobs, connect and disconnect cables, make and open sub-patches (`makeSub`, `editSub`), its name, description and category. |
| `library` | Open, save, rename and delete saved songs and instruments; load an example. Overwriting waits for approval. |
| `set_ui` | Views and the divider, the mixer, the track on show, open or close a dialog or the piano roll, zoom, select and show modules, settings the user could change in Settings that are not about security. |
| `transport` | Play, stop, move the playhead, loop a part, play a passage. Recording waits for approval. |

`core/ai/operations.ts` holds what each operation does to a Song or Patch, with tests, reusing what the app already has: `addTrack`,
`removeTrack`, `mixTrack`, `putClip`, `setSend`, `makeSub`, `editSub`, the cable rules, `withoutLines`. Where a rule lives in a UI hook today
(as some in `useClips.ts` do), it moves into `core/` first, which the app's own code then calls as well.

The UI tools need the app's state behind one interface: `ui/ai/appControl.ts`, a **Facade** that `App.tsx` builds from what it already has
(`showView`, `setSettings`, `setDialog`, `showTrack`, the piano roll, `reveal`, the transport). It is the one place the assistant touches the UI,
so a new view or dialog is added there once.

### What Claude knows of the app

- **The system prompt**, the same in every request so that it is cached: who the assistant is and its rules (decision 4), the README (the user
  guide), and a short list of the 56 modules with one line each. The full docs of a module come through `read_docs`, as most questions need
  few. The README and the list are put in at build time (Vite can import a file as text), about 20 to 30 thousand tokens.
- **The tools**, in a fixed order, also cached: tools, then system, then the conversation, with the cache breakpoint after the system prompt.
- **The state** is not in the system prompt, which would end the cache at every change. The description of the UI (decision 11) goes at the
  start of each user message instead, and Claude reads more with `read_app` and `read_song`.
- Cached reads of the system prompt cost a tenth of the input price, so a conversation costs little beyond what is asked and answered. The
  panel shows the tokens and the estimated cost of each answer and of the conversation, from `usage`.

### The panel

`ui/ai/assistantPanel.tsx`: a panel beside the views (like the palettes, and closable), with the conversation, a field, a Stop button,
and the *Changes* list under each answer. Text streams as it comes; tool calls show as short chips ("Added VCF to Bass"). Approvals are cards in the
conversation with a Yes and a No. A key shortcut and a strip at the right edge open it, both only while the assistant is enabled. The conversation is kept in
the browser (decision 9).

`ui/ai/assistantLoop.ts` is a class (state and behaviour): it holds the conversation, runs the loop, streams, stops when asked (an
`AbortController`), waits for approvals, and limits the rounds of one answer (for example 25 tool rounds) so that it cannot run away.

## Phases

0. **Before any of the assistant**: the Content Security Policy (decision 10), and labels on every undo step (decision 6): the history keeps a label with each step, every place that
   records one gives it, the Undo and Redo buttons and a message after them say it. It is useful without the assistant, and phase 4 builds on it.
1. **The key and the hidden switch.** Settings' *Claude assistant* section with the key, the model and the effort (decision 8), `aiKey.ts` holding the key in memory for the session only, the
   free check, *Forget the key*. Tests: nothing shows and nothing is fetched without a key; the key is never in `localStorage`, IndexedDB,
   songs, files or links, and a reload forgets it.
2. **A chat that only explains.** The panel, the loop, `UiState` with `describeUi` and `snapshot()` sent with each message (decision 11), the conversation kept, compacted and cleared (decision 9), the system prompt with the README and the module list, `read_app`, `read_song`,
   `read_instrument`, `read_docs`, `list_saved`. Streaming, Stop, cost, refusals and errors (no network, a wrong key, no credit, the spend limit, rate limits) said plainly (decision 7).
3. **The UI.** `appControl.ts` and `set_ui`, `transport` without recording. Claude can now show how: open the piano roll, show a module, switch
   to the mixer.
4. **Changing songs and instruments.** Transactions in the undo history, with tests (decision 5); `operations.ts` with its tests,
   `edit_song`, `edit_instrument`, one undo step per answer, the song locked while an answer runs, the *Changes* list.
5. **The library and approvals.** `library` inside the answer's transaction, saving over a saved item made undoable, recording through
   `transport`, the approval cards for what cannot be undone.
6. **Polish.** ~~Remembering the key on this device~~ (decided against: the key stays for the session only, decision 2). Suggestions shown when the
   panel opens ("Make this bass warmer", "Add a drum track"), and an eval: a set of requests with what a good result does, run by hand
   before a change of prompt or model.

Tests never call the API. The loop takes its client as a parameter (Strategy), and tests give it one that answers from a script.

## Questions for the user (all answered)

1. ~~Where the key is kept~~: decided, for the session only; after phase 5 the user decided it is never remembered on the device.
2. ~~The one visible trace~~: decided, the *Claude assistant* section in Settings holds only the key field while there is no key (decision 3).
3. ~~What waits for approval~~: decided, anything that cannot be undone; and all the changes of one answer are one undoable action.
4. ~~Cost~~: decided, no limit of the app's own; running out is reported (decision 7).
5. ~~Model and effort~~: decided, both can be changed in Settings; Claude Opus 5.5 at Medium by default (decision 8).
6. ~~The conversation~~: decided, kept in the browser's `localStorage` until the user clears it (decision 9).
7. ~~A Content Security Policy~~: decided, added to the build (decision 10).
