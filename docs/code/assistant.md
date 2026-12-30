# The assistant

How the assistant (Claude in the code, never in what the user sees) reads and changes songs, and the passes it makes over files. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## The assistant itself

- The plan for a Claude assistant that helps with the app and can change it, hidden unless the user gives an API key, is in [docs/ai-plan.md](../ai-plan.md): its phases 0 to 5 are built (the page's Content Security Policy, labelled undo steps, the key in Settings, a chat that reads the app, its control of the UI and the transport, its changes to songs and instruments, and the library with approvals, decisions 46 to 52).
- The app calls it the Assistant, never Claude, in what the user sees.
- The rules of the chat are in `core/ai/` (the UI described, the read tools, the conversation kept, its cost), the loop in `ui/ai/assistantLoop.ts` with the streamer given to it, so tests answer from a script; `ui/ai/useAssistant.ts` joins it to the app.
- Claude changes the UI only through `ui/ai/appControl.ts` (a Facade over App's own setters, `AppActions`), from steps that `core/ai/uiTools.ts` plans and checks first: a new view or dialog goes in both.
- It changes the song with `edit_song` and `edit_instrument` (`core/ai/editTools.ts`), whose operations are pure functions in `core/ai/operations.ts` (`changeNotes`, in `noteOps.ts`, changes the notes of long clips in place, decision 85; groups are in `groupOps.ts`, takes in `takeOps.ts`, and an operation counts only once the tool's description tells of it, decision 103); `ai/songEditor.ts` runs them inside one undo transaction per answer, and `ui/ai/assistantVeil.tsx` keeps the user's hand off the song meanwhile (decision 51).
- `setDrum` (`core/ai/kitOps.ts`) changes what the drums of a KIT sound like. A note of an instrument is recorded for it by `ai/drumPreparer.ts` before the edit runs, as edits wait for nothing (decision 236).
- The `library` tool (`core/ai/libraryTools.ts`, `ai/libraryWork.ts`) saves with the undoable `Saving` deed (`core/savings.ts`).
- Anything that cannot be undone asks first with the `approve` the loop gives each tool (decision 52).
- Web search is a server tool added by `requestFor` when `aiWebSearch` is on, and `ui/ai/webSearchAccess.ts` remembers that a key's organization refused it (decision 53).
- The panel's suggestions are `core/ai/suggestions.ts`.
- Before changing the system prompt, a tool's description or the default model, run the eval in [docs/ai-eval.md](../ai-eval.md) by hand, before and after.
- The models to choose from come from the account (`modelFrom` in `core/ai/models.ts`); what a request may hold goes by `ClaudeModel.can`, never by a model's id, and a new model's price is added to `PRICES` there (decision 174).
- The key is held only in memory by `ui/ai/aiKey.ts`: never write it anywhere, and show nothing of the assistant, nor call the API, unless `aiKey.on`.
- Where the app runs as an artifact on claude.ai it may instead ask on the user's own Claude plan, through the runtime's `sample` (decision 55): `ui/ai/claudePlan.ts` is the only file that reads `window.claude`, `ui/ai/planAsker.ts` is that way of asking (an `Asker`, as the loop's own asking with the key is), its rules are `core/ai/planRules.ts`, and `ui/ai/assistantAccess.ts` says which way is used: a key given wins.
- The assistant shows while either is there (`useAssistantWay`).
- Its place is `ui/ai/assistantDock.tsx`, at the right edge: the panel, or the strip it folds into (`ui/foldStrip.tsx`, shared with the palettes).
- Nothing of it may show in the main view before it is enabled.
- Only `ui/ai/claudeClient.ts` imports the SDK.

## Improving and modifying songs, and measuring

- The plan for having the assistant improve a MIDI file as it is opened is in [docs/midi-improve-plan.md](../midi-improve-plan.md): all its phases are built, with all three levels of change: the box in the MIDI dialog (`ui/midiImport/improveChoice.tsx`), the passes (`core/ai/improve.ts`, `core/ai/songDigest.ts`), run by `ui/ai/improver.ts` as one errand of the loop (`AssistantLoop.run`), under the rule of what must stay (`core/ai/keepRule.ts`), which every edit goes through while `SongEditor` has one (decision 69).
- The Song menu's *Modify with the assistant…* (`ui/ai/modifyDialog.tsx`) runs the same passes on the song at hand (`ImprovedFile` `song`, decision 150): `keepRule` must notice whatever a clip or track newly holds.
- The operation `setLine` (`core/ai/lineOps.ts`) draws the lines that knobs follow, for the last pass and in the panel alike, and `knobsToMove` (`core/ai/songDigest.ts`) lists for that pass the knobs worth moving (decision 70).
- `measure_song` (`core/ai/measureTool.ts`, run by `ai/songMeasurer.ts`, loudness in `core/loudness.ts`) renders a few bars and tells levels and load (decision 71), in as few audio contexts as it can: never render once for each track (decision 187).
- A tool that takes long must watch the `signal` the loop gives it.

## The panel, and files attached

- The plan for next steps, folded work, attachments and guidance in the assistant's panel is in [docs/assistant-view-plan.md](../assistant-view-plan.md): all its phases are built: the work folded under a line (`core/ai/workGroups.ts`, `ui/ai/workGroup.tsx`) and the next steps an answer ends with (`core/ai/nextSteps.ts`, decision 72).
- What a setting tells Claude goes into the app's state (`describeUi`), never the system prompt, which must stay the same through a conversation.
- The pieces of the panel are `conversationEntry.tsx`, `answerParts.tsx`, `suggestionButtons.tsx`, `askForm.tsx` and `waitingGuidance.tsx`.
- What the user sends while an answer runs waits in `GuidanceQueue` (`ui/ai/guidance.ts`), which a way of asking empties with `Turn.guidance()`; what is typed is in `ui/ai/draft.ts` (decision 73).
- A question already sent is changed in `ui/ai/questionEntry.tsx` and asked again by `AssistantLoop.resend`, by the rules in `core/ai/editQuestion.ts` (decision 81).
- Files attached are read by `ui/ai/attach.ts`, told to Claude by `core/ai/attachments.ts` and its tool `read_file`, and kept by `ui/ai/attachmentStore.ts` in IndexedDB through `audio/keptValues.ts`, as samples are (decision 74).
- Pictures (made smaller by `ui/ai/pictures.ts`) and PDF files stand in the messages kept by name only: `core/ai/fileBlocks.ts` puts their bytes in as a request is made, and `takesNow` (`ui/ai/assistantAccess.ts`) says which can be sent.
- On the plan they need `sample: {images: true}` declared by the artifact (decision 75).
