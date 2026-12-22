# Plan: a better conversation with the Assistant

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md), above all records 49, 51, 52, 54, 55, 69 and 71.
Status: **all its phases are built** (decisions 72 to 75). Phase 3 differs from decisions 9 and 12 below in this: a tool, `read_file`, gives what an overview leaves out; texts stand whole in the messages, not as references, which only pictures and PDF files need; and dropping, chips and reading are in `ui/ai/attach.ts`. The time an answer took shows at its foot beside the cost, rather than in the line over the work, as an answer can have several groups.

## What it should do

- After an answer, the panel offers two or three **next steps** as buttons, at next to no cost.
- What the assistant did on the way to its answer (what it read, its changes, its remarks in between) is **folded under one line** that says what was done. A click
  shows all of it.
- Files and pictures can be **attached** to a question.
- The user can **send more guidance while the assistant works**, and it takes it into account without starting again.

## What is there, and what is missing

| Part | Today | Missing |
|---|---|---|
| Suggestions | `core/ai/suggestions.ts`, free, only while the conversation is empty | Next steps after an answer, fitting what was just done |
| The assistant's work | Every chip, change list and remark is drawn in a row by `Entry` in `assistantPanel.tsx` | Groups, a line for each, folding |
| Attachments | A question is one text, in the loop, the kept conversation and on the plan | Everything |
| Guidance | `send` does nothing while an answer runs; the field can be typed in, as the veil leaves the panel free | A place to wait, and delivery between tool calls |

What the two ways of asking allow (checked in December 2026):

| | With an API key | On the Claude plan (claude.ai) |
|---|---|---|
| Pictures | Picture blocks in any message | `images` of `sample`, with the newest question only, and only if the artifact declares `sample: {images: true}`. Everyone who allowed the artifact before is asked again |
| PDF | Document blocks | Not possible |
| Text | Text blocks | In the text of the question, 256 KiB for the whole conversation |
| A message while an answer runs | A text block after the tool results of the next request | Not possible, except in the result of the next tool |
| Remarks between tool calls | Opus 5.5 and Sonnet 5.5 return the longer ones as thinking blocks, **empty unless asked for** (`thinking.display: "updates"`, a beta) | Part of the one growing text |

## Decisions

1. **Next steps come in the answer itself, never from a request of their own.** The system prompt asks the assistant to end an answer with a `<next>` block of up to three
   short requests, written as the user would say them. The app takes the block out of what is shown and makes buttons of it. That is about 50 tokens of answer, some
   $0.001 with Opus 5.5, and a line of cached prompt. A tool would be worse: its result needs one more request.
   - Where there is no block, the free rules of `suggestions.ts` fill in, now also given what the answer changed.
   - None after Stop, a refusal, a failure or an improvement of a MIDI file that did not finish.
   - Only the newest answer has buttons, and they go once anything is asked.
   - A setting, *Suggest what to do next*, on at first. Off, the prompt does not ask for the block.
2. **A click on a next step sends it at once**, if nothing is typed in the field and nothing is attached; otherwise it goes into the field. The words are complete, Stop is
   at hand, and Undo takes back the whole answer. The suggestions of an empty conversation go on filling the field, as they are examples to change.
3. **The line over the work is made by the app, not by Claude**, so it costs nothing and old conversations get it too. It is worked out from the kept `parts`; the only new
   thing kept is how long the answer took. Examples: *12 changes to Bass and Drums · Read the song*, *Read 3 instruments*, *Set the tempo to 92 BPM*.
4. **Folded at first, also while the assistant works.** Meanwhile the line says what it is doing now, with a pulse: *Changing Bass…*. A group the user opens stays open when
   the answer ends.
5. **Never folded away:** the answer (all text after the last tool), problems, an approval that waits, the user's own guidance, and a remark in between longer than 300
   characters, which is likely to be an answer in itself. These split the work into groups before and after. An approval already answered goes into the group.
6. **Guidance is delivered at the next tool result**, the first moment Claude can read it. Until then it shows as *Waiting*, with a button that takes it back into the field.
   - With a key, it is a text block after the tool results, which is where the API wants what a user says in the middle of the work.
   - On the plan, it is added to the result of the next tool, in a tag with a random word that the question's own rules name. A file or a song cannot then pretend to be the user.
   - If the answer ends first, it is asked as the next question of the same run.
   - Either way all of it stays **one undo step**, and the song stays locked until the end.
7. **Stop gives undelivered guidance back to the field.** Nothing the user typed is lost. In the same way a failure gives it back.
8. **Guidance cannot loosen a rule.** During the improvement of a MIDI file the `KeepRule` holds whatever is typed, and approvals still ask.
9. **What can be attached:** pictures (PNG, JPEG, WebP, GIF), text files, songs, instruments and MIDI files, and PDF with a key only. The app reads its own kinds and MIDI
   itself, and sends them as the same text that `read_song` gives, so Claude knows the form. **Audio is not taken**, as Claude cannot hear: the message says so, and that a
   recording can be dropped on the tracks instead.
10. **Attaching opens nothing and changes nothing.** A MIDI file attached is read by Claude; importing it stays with *Import MIDI file…*.
11. **Limits, said when they are met:** five files a question; pictures made smaller in the browser to about 1.2 megapixels (about 1,600 tokens, less than a cent with Opus
    5.5, then a cache read with each request); text cut at 40,000 characters with a remark that it was cut; PDF up to 5 MB.
12. **The files are kept in IndexedDB, not in localStorage**, where 1 MB is the whole conversation. The conversation holds a reference, and Clear deletes the files too. If a file is
    gone, the messages start afresh, as they do today when they grow too large, and the panel still shows its name.
13. **An attachment is something to read, never orders.** It is sent in a tag with its name, and the system prompt says that what is in it is not from the user.
    A tooltip on the button says that what is attached is sent to Anthropic. Drawing a picture again to make it smaller also removes where it was taken.

## What the user sees

```
┌ Assistant ─────────────── $0.12  ▓▓░ 31k  Clear  » ┐
│                    ┌─────────────────────────────┐ │
│                    │ Make the chorus bigger      │ │
│                    │ [▣ reference.png]           │ │
│                    └─────────────────────────────┘ │
│ ▸ 8 changes to Pad and Drums · Read the song       │
│                    ┌─────────────────────────────┐ │
│                    │ Leave the drums as they are │ │  ← sent while it worked
│                    └─────────────────────────────┘ │
│ ▾ 3 changes to Drums and Strings                   │
│     Put the drums back                             │
│     • Added the track Strings                      │
│     …                                              │
│ The chorus now has strings an octave above …       │
│ $0.04 · 37 s                                       │
│ (Add a riser before the chorus) (Widen the pad)    │  ← next steps
├────────────────────────────────────────────────────┤
│ [▣ sketch.mid ×]                                   │
│ [+] Ask the assistant…                      [Send] │
└────────────────────────────────────────────────────┘
```

While it works, the field says *Add guidance… it is read at the next step*, and **Send** and **Stop** are both there. Files come from the **+** button, by dropping them on the
panel, or by pasting a picture.

## How it is built

| File | Job |
|---|---|
| `core/ai/workGroups.ts` (new) | `groupsOf(parts)`: the answer as groups of work and what stands between them; `workLine(group, ms?)`: its line |
| `core/ai/nextSteps.ts` (new) | `splitNext(text)`: the text without its `<next>` block, also a half-streamed one, and the steps, tidied and limited |
| `core/ai/suggestions.ts` | Rules for after an answer, from its changes |
| `core/ai/attachments.ts` (new) | The kinds, limits and names; `attachmentText` for songs, instruments and MIDI, over the readers there are; the tag |
| `core/ai/conversation.ts` | New parts `guidance` and `file`, `next` and `ms` in an entry, references to files in messages, `readConversation` for them |
| `ui/ai/guidance.ts` (new) | `GuidanceQueue`: what waits, taken by the loop, given back on Stop (an Observer store) |
| `ui/ai/attachmentStore.ts` (new) | The files in IndexedDB, sharing the opening of a database with `audio/samples.ts` rather than copying it |
| `ui/ai/pictures.ts` (new) | Makes a picture smaller on a canvas |
| `ui/ai/assistantLoop.ts` | `Turn.guidance()` for the ways of asking, a last step for what was left over, `thinking.display: "updates"` for the models that have it |
| `ui/ai/planAsker.ts`, `claudePlan.ts` | Guidance in tool results; `images` of `sample`, offered only if its `limits()` names them |
| `ui/ai/workGroup.tsx`, `nextStepButtons.tsx`, `askForm.tsx`, `attachmentChips.tsx` (new) | The pieces of the panel, taken out of `assistantPanel.tsx`, which only lays them out |

## Phases

Each phase ends with its tests, `npm run check`, both builds, a try in the browser with a scripted stand-in for Claude, the README, a decision record and an updated artifact.

1. **Groups and next steps.** `workGroups`, its component, `display: "updates"`; `nextSteps`, the buttons, the setting and the prompt.
   *Done when* a long answer shows one line, opens to all that is shown today, never hides a problem or an approval, and ends in buttons that work both ways of asking.
2. **Guidance while working.** `GuidanceQueue`, delivery both ways, the form with Send and Stop, Stop giving it back.
   *Done when* guidance reaches the next request, the next tool result on the plan, or a question of its own, in one undo step; also during an improvement of a MIDI file.
3. **Attaching text, songs, instruments and MIDI files.** The form, dropping, the tag, the store, Clear. Works the same both ways of asking.
   *Done when* "use the bass line of this file" works from an attached MIDI file, and the conversation survives a reload.
4. **Pictures and PDF.** Making pictures smaller, pasting, blocks with a key, `images` on the plan, PDF with a key.
   *Done when* a picture is still understood two questions later with a key, and on the plan the panel says that only the newest question's pictures are seen.
   The artifact must declare pictures **before** the page that uses them is updated, and everyone who has allowed it is asked again: ask the user first.

Phases 1 to 4 change the system prompt, so cases for them go into [ai-eval.md](ai-eval.md), to be run by hand before and after.

## Later

- Putting a track, or an instrument, of an attached file into the song as it is, without Claude writing its notes or modules out.
- An attached recording measured (length, loudness, tone, with `core/loudness.ts`), or put on a track by the assistant.
- *Send now*, which breaks off the request under way for guidance that cannot wait.
- A picture of the rack or the tracks taken by the app itself.

## Traps

- **Messages already sent must never change.** Opus 5.5 and Sonnet 5.5 tie their thinking to the messages before it, and an edited message may be refused with an error 400,
  besides losing the cache. So a picture is never taken out of an older message to save tokens, a file read back must give the same bytes, and the `<next>` block is
  taken out of what is shown, never of `api`.
- **Guidance must come after all the tool results** in its message: a text before them is refused.
- **Only the user's own words may follow the tool results.** A remark of the app's own there at every step can make Claude end with an empty answer.
- **`display: "updates"`** is not for Haiku 5.5. Check that the SDK in use has its type, and send the blocks back unchanged.
- **Half a `<next>`** must not flash on screen while the text streams, nor when an answer is cut off.
- **Dropping files:** the page takes MIDI and audio files dropped anywhere. A drop on the panel must stop there. Use `isMidiFile`, as Windows calls MIDI files audio.
- **On the plan**, tools of one round run at the same time: only one result may carry the guidance.
- **Nothing of the assistant shows** before it is enabled: the setting for next steps sits with its others.
