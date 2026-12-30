# Design decisions

Choices in Noise Kitchen that look odd, or simpler to undo than they are. Each record says what was
decided, why, and what breaks if it is "simplified" away. Read the relevant record before changing that
area, and add a record when you make a choice like these.

## 1. The app is one HTML file with no server

**Decision.** Vite builds everything, including scripts, styles and worklet code, into a single
`dist/index.html` (`vite-plugin-singlefile`). Everything the user keeps lives in `localStorage`, files
they export, and share links.

**Why.** The app is hosted as static files (GitHub Pages) and also as a single-file page elsewhere. It
works offline once loaded and never sends a user's patches anywhere.

**Don't.** Add a backend, load code from a CDN at run time, or split the build into several files
without checking both kinds of hosting.

## 2. Name, description and category live inside the Patch

**Decision.** `Patch` has optional `name`, `desc` and `category` fields (`core/instrumentInfo.ts`),
instead of keeping them in separate React state or storage keys. The old separate key
(`modsynth.name.v1`) is only read once, to move an old name across.

**Why.**
- **Undo.** The undo history (`ui/useHistory.ts`) takes snapshots of the Patch, so keeping these
  fields in it is what makes Undo cover typing a name. It also brings back the old name when a
  loaded instrument is undone.
- **They travel with the instrument.** Saving, files and share links carry them with no extra code.

**Don't.** Move them back out of the Patch. Any code that rebuilds a Patch must spread `...p`, and
`sanitize` and the share link's `compact` must keep the fields. Tests check that a description
survives a share link.

## 3. Restarting audio on a new sample rate (iOS)

**Decision.** When the sound lags behind the hands, the engine closes the audio context and builds the
whole rack again on a new one (`Engine.renew`). The new context runs at the next sample rate in a long
rotation between 48 kHz and 44.1 kHz (`audio/rateRotation.ts`), remembered across visits.

**Why.**
- **iOS keeps the delay.** On an iPad or iPhone, the delay between the computed sound and the speakers
  can grow, for example after the device was locked. Suspending and resuming does not remove it.
- **Only a new rate escapes it.** Safari plays a page's audio through a shared output for each sample
  rate, and that output keeps its delay across new contexts and even page reloads. Only a rate not
  used lately gets a fresh output.

**Don't.**
- Replace the rotation with a fixed rate, or the restart with `suspend()`/`resume()`.
- Assume the sample rate is 44.1 or 48 kHz. Code that writes files must resample:
  `audio/resampler.ts` does this for MP3, which only stores some rates.

## 4. Automatic audio restarts happen at the end of a tap, click or key

**Decision.** When the delay watch (`audio/outputDelay.ts`) or a return to the app asks for a restart,
the restart waits for the next pointer-up or key (`Engine.gesture`), not the start of a touch.

**Why.** iOS lets a page start new sound only in response to such a gesture. A restart at any other
moment can stay silent, or come back late.

**Don't.** Restart audio from a timer or a `visibilitychange` handler directly.

## 5. The delay is measured two ways

**Decision.** `outputDelay.ts` uses `getOutputTimestamp()` where it works. Where it reports 0 (Safari),
it works the delay out from how far the audio clock drifts from the page's clock.

**Why.** Safari does not report its output delay, and iPads are where the delay grows most.

**Don't.** Remove the clock-drift method as redundant.

## 6. Gates are events, not audio

**Decision.** A gate or trigger is sent as an event with an exact time: `sendGate`, then the engine,
then the connected `gateInput` handlers. A 25 ms module clock (`tick`, `scanGates`) schedules ahead.
Audio and CV travel through Web Audio nodes.

**Why.** Reading gates out of an audio signal would need sample-by-sample code in every module and
would be late by a block or more. Events keep sequencers, drums and envelopes exactly in time.

**Don't.** Patch gates as audio nodes, or move timing to `setTimeout`. Schedule at the time `t` you are
given.

## 7. Sample-by-sample sound is a self-contained class

**Decision.** A `Dsp` class (`audio/*Dsp.ts`, used through `DspModule`) imports nothing. Its source
text (`toString()`) is loaded on its own into an AudioWorklet. Where a page may not load a worklet, the
same class runs on the page in a ScriptProcessor.

**Why.** An AudioWorklet cannot import the app's modules from a single-file build. It gets only the
class's own text.

**Don't.** Import helpers into a `*Dsp.ts` file. Copy the few lines needed inside the class instead.
This is the one place where copying is the rule.

## 8. `sanitize` is the only way in

**Decision.** Everything read back from storage, a file, a share link or a library goes through
`sanitize` (`core/patch.ts`). It drops unknown fields, invalid cables and out-of-range values.

**Why.** Old versions, hand-edited files and other people's links must never crash the app or leave a
half-broken rack.

**Don't.** Trust parsed JSON directly. Do keep new Patch fields in `sanitize`, as decision 2 explains.

## 9. Unknown modules become placeholders, not gaps

**Decision.** A module whose type this app does not know loads as a grey MISSING panel
(`core/placeholder.ts`). It keeps the module's settings and the jacks its cables use, and makes no sound.

**Why.** A patch using a module library that is not installed here, or made in a newer version of the
app, can then be saved and shared without losing anything. Installing the library brings the real
module back.

**Don't.** Drop unknown modules during `sanitize`.

## 10. Fresh ids when a whole rack is loaded

**Decision.** Loading an instrument gives every module and cable a new id (`freshIds`).

**Why.** The engine matches modules by id between one Patch and the next. A loaded instrument that
reused an id would inherit the old module's sound state: a running envelope, a loaded sample buffer,
a sequencer's position.

**Don't.** Load a Patch with its stored ids, except when restoring the rack at start-up.

## 11. Example instruments are locked until renamed

*Decision 186 changed how one is known, and allows the user's own under such a name.*

**Decision.** While the rack is a built-in instrument (`isBuiltin`), *Save*
is disabled, and its description and category cannot be edited. Ctrl+S opens Instrument properties to
rename it.

**Why.** It stops a user's changes from being saved under a built-in name, where they would hide or be
confused with the example. The rack itself can still be played and changed freely.

**Don't.** Save a built-in instrument under its own name without asking, even if the user asks for a "quick save".

## 12. A stalled script is bypassed before reload

**Decision.** When the audio clock stops moving while it should run (`audio/stallWatch.ts`), the app
saves the rack with its SCRIPT modules bypassed and asks for a reload.

**Why.** A script that loops forever blocks the audio thread. Reloading without the bypass would run the
same script and stall again straight away.

**Don't.** Save the rack with scripts running after a stall, or reload without warning.

## 13. Descriptions are Markdown, drawn as elements, never HTML

**Decision.** Descriptions of instruments and songs are Markdown, drawn by `react-markdown` (with `remark-breaks`, so a
single line break stays) through `ui/markdown.tsx`. Raw HTML in the text shows as text, links open only
safe addresses in a new tab, and images are left out.

**Why.** Descriptions arrive in share links and files written by other people. As HTML they could run
code in the page, and images could load from other sites whenever a shared instrument is opened. Plain
descriptions read exactly as before, which a test checks for every built-in instrument.

**Don't.**
- Use `dangerouslySetInnerHTML`, or add `rehype-raw`.
- Allow `img`.
- Write a Markdown parser of our own: the user asked for a maintained library.

## 14. Sequencers follow the song only while it plays

**Decision.** While the song plays, the sequencers on a track that follows it take their steps from the song.
Stopping the song stops them, and holds them although their Run is still on. While the song is stopped, any
sequencer that is not held runs at its own tempo, as it did before there were songs. Switching Run off lets
go of the hold (`SongFollower` in `audio/songClock.ts`).

**Why.** The user decided that sequencers start and stop with the song by themselves. Taken alone, that would
silence every existing instrument with a sequencer until Play is pressed, and "press Run" in the examples'
descriptions would do nothing.

**Don't.**
- Make Run depend on the song playing.
- Keep the hold inside the module: the modules are built again when the audio restarts (record 3), and a held
  sequencer would start by itself.
- Count steps one by one while the song plays. Work the step out from the beat, so that starting in the middle and
  looping land on the right one.

## 15. A drag on the timeline changes the song only when dropped

**Decision.** While clips, tracks or the loop are dragged, the Tracks view draws the song with the change (`useDraft`
in `ui/tracks/songEdits.ts`), but the song itself is changed once, on the drop.

**Why.** Every change of the song goes to `engine.syncSong`, which compares the whole engine patch. Doing that at every
move of the pointer is wasted work, and the song would play clips at places they only pass. A drag is also one undo
step this way, and Esc leaves nothing to undo.

**Don't.**
- Use `begin` + `set` for these drags, as knobs do: a knob must be heard while it turns, a clip need not.
- Make ids inside a draft's function: it runs again at every render. Make the copies when the drag starts.

## 16. Recording listens to the modules, and hands notes on late

**Decision.** The modules that play notes report what is played live on them (`AudioHost.notePlayed`), and the recorder
keeps what comes from the armed track. A finished note is written into the song only when the song has passed its
(quantized) start.

**Why.** Notes reach an instrument in many ways: the computer keyboard, the screen, MIDI through KEYS or through MIDI-CV
with its own channel, or the piano roll's keys. Listening at the module records exactly what was heard, however it was
played. And a note quantized to a later beat, or to the start of the loop, would otherwise be played by the track right
after the player played it.

**Don't.**
- Record in the panels: each would need the same code, and the sustain pedal is known only to the module.
- Report notes of the sources `track` and `preview`: the song would record itself.
- Take out the check for the same pitch within a few milliseconds: KEYS and MIDI-CV on one rack both hear one MIDI key.
- Measure a note's length in beats of the song: it is wrong when the loop goes round while the note is held.

## 17. A song that is opened gets new track ids, and an export plays it on an engine of its own

**Decision.** `freshSong` gives the tracks and clips of every song opened new ids. Export audio renders with a second
engine, whose transport is told where to stop (`play(0, until)`), and takes the start-up time and the limiter's delay off
the beginning of the file.

**Why.** The engine knows a module by its track and its id, and keeps the sound of one that stays. Opening an older copy
of the song being worked on would otherwise leave echoes, envelopes and sequencers as they were. In an export, the first
beat must be the first sample: a loop with 6 ms of silence before it does not repeat cleanly.

**Don't.**
- Open a song with `set` and the ids it was saved with.
- End an export by only cutting the file: a note or step on the last beat would begin, and its start would be heard.
- Let the song loop while it is rendered. `cutSong` takes the loop away, as the part was chosen already.

## 18. The song stops after its last bar, and the master volume belongs to the song

**Decision.** The transport stops at the end of the bar in which the last clip ends (`lastBarEnd`). It plays on while a
loop is ahead, while recording, and in a song without clips. Play at the end starts from the beginning. The master
volume is a field of the song (`vol`, left out at 100%), and a gain before the limiter (`Engine.setMaster`).

**Why.** Racks with their own sequencers make music without any clips, so "no clips" cannot mean "nothing to play". A
recording must be able to make the song longer. The volume is part of how the song is mixed: it is to be the same
after a reload, in a shared link and in an export. Up to 200% it can push the mix over full scale, which the limiter
then catches, so it has to come before it.

**Don't.**
- Keep the master volume in the settings: an export would then not sound like what was heard.
- Put a level meter's node in the path of the sound. `LevelTap` listens beside it, and is made only when a meter reads it.

## 19. The piano roll plays a passage on the song's own transport

**Decision.** The piano roll's play and record buttons run a `Passage` (`core/passage.ts`) on the one `Transport`
(`playPassage`): some beats, once, without the song's loop, and then the playhead goes back to where the song stood.
All tracks play along as they are mixed: to hear one alone, *S* in the editors is the solo of its track, which takes that of all others off (`soloOnly`), as an editor is about one track. (There was a setting
*Other tracks* for the passage alone, until the user asked for the one switch.) A recording gets the same beats as its bounds (`NoteRecorder.start(bounds)`).

**Why.** A second transport would play the same modules as the first, and each would end the other's notes.

**Don't.**
- Leave the beat to stop at behind when a passage ends: the toolbar's Play would take it for the end of the song.
- Start a passage sooner than the release of what played before it: that release would end its first notes.
- Move a note quantized to the end of the passage back inside: it was meant for the beat after it. Only while the passage
  loops does it go to the first beat, as in the song's own loop.

## 20. General MIDI programs are counted from 1, and belong to the instrument

**Decision.** `Patch.gm` is the General MIDI program an instrument stands for: 1–128, or `'drums'` for the drum kit. Each
number has one built-in instrument (a test holds this); users' own may have any. Songs saved before the field existed get
the numbers of their built-in instruments when they are read (`withBuiltinGm`).

**Why.** GM's own list and most keyboards count from 1, and the number is shown to users. Drums have no program number in
GM: they are what is on channel 10.

**Don't.**
- Use the 0–127 of MIDI files anywhere but in the code that reads the file.
- Let the number change the sound or the category: it only says what the instrument stands for.

## 21. Keyboards always make eight voices, and the cable says how many are used

**Decision.** KEYS and TRACK IN compute eight voices at all times. Their Voices button (`v8`, see `core/voiceCount.ts`) only
changes how many channels their polyphonic jacks carry (`ModuleDef.polyWidth`), and so how many voices run downstream. A
gate voltage is low for a millisecond before every new note (`NoteModule.setGate`).

**Why.** The voices of a keyboard are a few constant voltages, which cost next to nothing, while the modules they play cost a
lot. The keyboard itself then never has to be built again. The millisecond is for inputs that read a voltage, such as
MACRO's Trig: without it, a note struck while the last one sounds would not strike. Gate inputs get events and need no gap.

**Don't.**
- Make eight voices the default: it doubles the cost of every module along the cable.
- Use Vel in an instrument that plays chords: it is the newest note's, and would change the loudness of all the others.

## 22. Voices that nobody can hear are not computed

**Decision.** A voice of a polyphonic module stops while everything it makes ends in a VCA whose CV comes only from an ADSR
that has run out (`core/voiceRest.ts` has the rule, `audio/voiceRest.ts` applies it). Such modules are marked `rests` in their
definition, and a VCA's `openedBy` names the input that opens it. The ADSR says when it is idle (`idleAt`) and tells its host the
moment a gate changes that (`stirred`), so the voice wakes before its note. A resting voice is unplugged from its jack, and
its processor is stopped by the parameter `awake`. MACRO sleeps by itself until Trig rises, and effects with `ringsOut` (PLATE,
CHORUS) once they are fed silence and have rung out.

**Why.** Every voice used to cost the same whether it sounded or not, and a song with many tracks is mostly silent voices. The
rule follows the cables, not the sound: a quiet moment in a sound is never mistaken for its end. An oscillator goes on from where
it stopped, so two detuned ones meet a note at another point of their beating, as they do from note to note anyway.

**Don't.**
- Mark a module `rests` if what it does while unheard matters later: LFO, SLEW, sequencers, delays.
- Wake a voice with a message to its processor. Messages arrive some blocks late; a parameter comes with the next one.
- Send a processor's first settings as messages either: they go in with its making (`DspModule.start`).
- Patch SCOPE to an oscillator in a built-in instrument that plays chords: what is seen must be computed. Show the last VCA.

## 23. A MIDI file is worked out first, and becomes a song afterwards

**Decision.** Opening a file has three steps that know nothing of each other: `core/midiFile.ts` turns bytes into events,
`core/midiImport.ts` turns events into parts and remarks (`midiSong`), and `songOfParts` or `addParts` turns the chosen parts,
each with an instrument, into tracks. The dialog (`ui/midiImport/`) sits between the last two. What a song cannot hold is said
in `remarks`, in words for the user.
- A broken file gives what could be read before the damage, and says so. Only a file without any notes is refused.
- Tempo changes, bends and moving volume come along since decisions 26 and 27. A volume that moves is counted from the loudest it gets.
- Tracks are turned down together until their loudest moment fits (`headroom`). MIDI files set every channel near full volume.

**Why.** The rules can be tested without a browser, on files the tests write themselves (`tests/midiBytes.ts`). Files found on the
web are somebody's arrangement, so none is in the repository.

**Don't.**
- Trust a length in a file: every read is checked against the end of the data.
- Add a message to `remarks` for what nobody would hear missing, such as reverb sends.

## 24. The drum kit is one processor, and its notes reach it as voltages

**Decision.** KIT is a single `DspModule` with one self-contained class, `KitDsp`. A table (`drums`) says for each note from 35
to 81 which parts its sound is made of, and one voice knows how to play them all. A note travels on one of eight input
channels, as a voltage that jumps from 0 to the note number plus half its velocity, for a millisecond. The trigger jacks are
read from the same inputs. A note played by hand stays for 0.2 seconds: it is for now, a moment the sound thread is often past already, and one of a
millisecond was then missed altogether (14 of 80 clicks in Chrome with nothing else playing).

**Why.** 47 modules would cost the sound thread far more: sixteen drums at once take about 2% of it here. Messages to a processor arrive some
blocks late and at no exact time, and when a song is rendered to a file they may not arrive in time at all. A voltage is
scheduled like any other and lands on its sample.

**Consequences.**
- `level` in the table was set by measuring: each drum's peak at full velocity is the one meant for it. Measure again after
  changing a recipe. The tests only check that the peaks are within bounds.
- KIT cannot extend `NoteModule`, which has its voices in Web Audio. What both need for recording is in `LiveNotes`.
- Kick, snare, hats and the rest leave the mix while their own jack is patched, so that nothing is heard twice.

**Don't.**
- Send notes with `postMessage`. Only the lights of the pads come that way, from the processor.
- Make KIT end a drum when its key is let go. Drums ring out; the end of a note matters only to a recording.

## 25. One built-in instrument for every General MIDI program, levelled by measurement

**Decision.** Exactly one built-in instrument carries each program number, and a test holds that. They live in `src/presets/gm/`
where no older instrument fitted, and share their building blocks in `gm/voice.ts` (`played`, `struck`, `puff`, `vibrato`…).
Every one sounds at the pitch written, answers to velocity, and has been set to about −18 dB for a note.

**Why.** Files count on instruments of equal loudness and true octaves. Some older ones (*Fat bass*, *Flute*, *Poly PWM strings*…) had
their octave set on the oscillators; it moved to KEYS **Octave**, which shifts only the computer keyboard, and the notes of
the example songs that use them were moved to sound the same.

**Consequences.**
- `tools/gmLevels.ts` renders a note, a low one, a high one and a chord of each, and gives loudness, peak, tuning and tail. Run it in the browser
  on the dev server: `(await import('/tools/gmLevels.ts')).measure(1, 128)`, about a minute and a half. Do so after changing one.
- MACRO's String model was up to 16 cents flat, as its loop did not count the delay of its own filters. It does now.

**Don't.** Tune a low or high instrument with the oscillators' **Freq**. Use `KEYS_AT(octaves)`.

## 26. A song's tempo is a map, and a stretch of time has one speed

**Decision.** `Song.bpm` is the tempo at the start and `Song.tempos` the changes after it. `nextSpans` ends a stretch at each change, so every
`Span` still has a single speed and nothing that works from spans had to change. What needs time without a span asks
`secondsBetween` or `beatsIn`. The transport tells its subscribers when the tempo changes, and `transport.bpm` is the tempo at the playhead.

**Why.** One rule in one place: steps, notes, the metronome and exports agree by construction.

**Consequences.**
- `jump` is false where a stretch was cut only for its tempo. Steps and held notes go on across it.
- A gradual change is many small ones, which is how MIDI files write it.
- `beatsPerBar` is in quarter notes and may be 3.5. Count beats from the start of each bar (`barBeatsIn`), not with `%` on whole beats,
  and take grid lines from `beatLine`.

**Don't.** Write `beats * 60 / song.bpm`.

## 27. Lanes hold steps, and bends are added where the pitch is made

**Decision.** `Clip.lanes` holds points of `[beat, value]`; a value lasts until the next point. Pitch bend is in semitones, volume from 0 to 1 of the
track's own. KEYS, MIDI-CV and TRACK IN add bend and vibrato to their pitch voltages (`audio/expression.ts`), rather than leaving it to a cable.

**Why.** Steps are what MIDI files hold, and painting them needs no curves. Bending at the source makes all instruments bend, those of the
user too, with nothing to patch. The jacks **Bend** and **Mod** are there for moving something else.

**Consequences.**
- Bend and modulation go back to rest where a clip ends. Volume and pan hold until the next clip starts, and for a moment after the song
  stops, as what rings on after a fade would otherwise come back.
- The nodes that move the pitch are made at the first bend, so other instruments pay nothing.
- MIDI-CV has **Vibrato** at zero to begin with: racks from before may patch its Mod jack themselves.
- Painting changes only what was painted; after it the lane goes on as it did.

**Don't.** Bend with an audio-rate signal into VCO FM: that input is exponential, and the pitch drifts.

## 28. An offline render waits for the module clock in one of two ways

**Decision.** `renderWithClock` (`audio/renderClock.ts`) calls the module clock every 25 ms of an offline render. Where the
offline context can pause (`suspend`), it pauses for each tick. In Firefox it cannot, so a small worklet asks for each tick
and holds the renderer back until the answer has come.

**Why.** Modules schedule only a little ahead, so a renderer that runs on by itself would leave most notes out. Firefox has no
`OfflineAudioContext.suspend`, and every export failed there, with a message about blocked downloads.

**Don't:**
- Use the worklet everywhere: Chrome renders very slowly with it.
- Make the worklet wait in one go for its answer: messages reach it only between blocks, so it would wait for ever.
- Read the time from the context in such a render: the page sees it late. `paced` puts the time of the tick in its place.
- Hide what went wrong with an export: the dialog tells a failed render from a failed download.

## 29. MIDI devices are classes, and one place hears them all

**Decision.** `MidiPorts` (`ui/midiPorts.ts`) is the only code that talks to Web MIDI. It hands each message on together with a `MidiDevice`
(`core/midiDevices/`), which answers what the app needs to know about the device. A model the app knows is a subclass in a file of its own.
Pads are taken out of the stream before the panels hear them (`claim`), and play the track with a KIT (`core/padRoute.ts`).

**Why.** Controllers differ in their ports, channels and controls. With checks for a model spread over the app, each new one would touch
everything. The MiniLab 3 also has ports that talk to other programs, whose codes would sound as stray notes.

**Consequences.**
- A device that is unplugged, or a port that is switched off, sends no releases: `MidiPorts` sends them in its place.
- The browser is asked for access only when something needs MIDI. Pads alone do not ask, but use access that is allowed already. The same goes for the keys
  where no panel hears them, as for TRACK IN: `MidiKeysInput` plays the track on show, or the armed one, whenever no KEYS, KIT or MIDI-CV on the rack does.
- A MIDI note is no click, so the browser may still hold sound back, as after a reload: `MidiSound` (`ui/midiSound.ts`) tells the user to click.
- A mapped knob waits until its control has met it (`core/softTakeover.ts`). For 300 ms after a move it follows without looking, as the knob on
  screen is a few messages behind a control turned fast.

**Don't.** Ask for the name of a device outside `core/midiDevices/`. Add a method to `MidiDevice` instead.

## 30. A known controller works without setup, and MIDI learn goes before it

**Decision.** A device says what its controls ask for (`MidiDevice.action`), and `ui/controller/` does it. The eight knobs move what
`core/controllerKnobs.ts` suggests for the instrument, unless the user gave a knob another place (`ModuleState.ctl`, kept with the module as `midi` is).
A control mapped with MIDI learn in the instrument on show does only that.

**Why.** Learning eight knobs for each of 200 instruments is work nobody does. A choice kept with the module follows it through copies of the
instrument, sub-patches and share links, and goes when the module does.

**Consequences.**
- One control moves many targets, so `SoftTakeover` remembers which it moved: it has to meet each anew after another track is shown.
- MIDI clock ticks while the song is stopped too, as an arpeggiator stands still without it. The MiniLab's also waits for a Start, and stays silent after a
  Stop: `MidiPorts.send` gives a device that `waitsForStart` one with the first tick, and with the first after a gap, and never a Stop, which could arrive after a Start
  sent close behind it. Others get no Start of their own, as a drum machine would start to play. It then goes out only 40 ms ahead, so that no tick
  comes after the Start of a song just played.
- Track and instrument stay as they are while recording: a touch on the main knob would end it.

## 31. Clips put on top of others stay a draft until the user has answered

**Decision.** Clips that are dragged, copied, pasted or moved with the keys onto others are shown there as a draft (decision 15), while
`ui/tracks/overlapDialog.tsx` asks what to do. The rules for each answer are in `core/clipOverlap.ts`. Placing the clips and carrying out the
answer are one undo step.

**Consequences.**
- A merged clip holds what is heard: repeats are written out, and notes outside their clip are left out, as the new one may reach there.
- Clips moved with the arrow keys are asked about only when they reach a clip they were not over before, or they could never pass one.
- Drawing or stretching a clip over another does not ask.
- **The first answer changes their order**, where a clip was dragged over others of its row, which touch without gaps (`swappedOnto` in `core/clipOrder.ts`). It is what the recording editor does during the drag (decision 126), but for clips of any kind. The timeline asks, as there a clip is as often laid over others on purpose. A clip pushed only a little over its neighbour, with the pointer still over itself, goes past it too. Copies, and clips from another track, have no place to leave, so they are not offered it.

## 32. A MIDI file is written as what the reader reads

**Decision.** `core/midiExport.ts` turns tracks into the same `MidiFile` that `core/midiFile.ts` reads, and `core/midiWrite.ts` turns that into bytes. A test
saves every example song, opens the file again and compares the notes, tempos and sounds.
- Every track gets a channel of its own. When there are more than 15 besides the drums, the tracks most alike share one: the same sound first, then those that
  move nothing, then those nearest in the picture. All drum tracks share channel 10.
- On a shared channel the volume of each track goes into the velocity of its notes. Bends, modulation and moving pans are left out, as they would move the others too.
- A key can only be down once on a channel, so a note that starts while another of its pitch sounds ends that one and takes over the rest of it.
- Tracks louder than a channel can be are turned down together with all others, to keep the balance. The master volume is not written.

**Why not a second port** for more channels: this app would read it, but many programs ignore it, and then two tracks would fight over one channel unnoticed.

**Consequences.**
- Notes that only hold a gate, for a sequencer behind TRACK IN, say nothing in a MIDI file. Such tracks are left out to begin with (`onlyStarts`).
- What sequencers play is not written. It is made in the sound engine, and exists only as voltages.

## 33. The licenses of the libraries are inside the page

**Decision.** `tools/thirdPartyLicenses.ts` reads the lock file and collects the license text of every library the app needs when it runs. `vite.config.ts` puts
the result into the page, and the About dialog shows it.

**Why.** MIT and ISC ask that their notice goes with every copy. The build is one file that can be copied by itself, so a file beside it would get lost. lamejs is
under the LGPL 3, which also asks for a notice that it is used, the texts of the LGPL and the GPL (`tools/licenses/`), and a way to use another version of it: the
app's source code is public, so anybody can replace the package and build the app.

**Consequences.**
- The page is about 160 KB larger.
- A new library is picked up by itself. `tests/licenses.test.ts` fails when it has no license text, or a license other than MIT and ISC: read what that one asks for first.

## 34. Swing moves the moment things play, not the notes

**Decision.** A song's `swing` bends time inside each pair of eighths or sixteenths (`core/swing.ts`). It is applied where beats become time: `playTimeOf` for
notes, their ends, lanes and the steps of sequencers. The playhead, the metronome and the MIDI clock stay even (`timeOf`).

**Why.** Moving the notes would lose where they were written, and sequencers have none to move. Bending time keeps the order of everything, so that a note never
ends after the next one starts.

**Consequences.**
- Places of triplets are left alone: they are even already. The same goes for recording on a grid of triplets.
- What is recorded is written straight (`unswung`), so that it plays back as it was played.
- A MIDI file has no way to say swing, so a saved one has the notes where they play. Opened again, it is a straight song with late notes.
- Pulses finer than 1/32 notes, as CLOCK counts, swing too but all last equally long.

## 35. ARP asks for the pitches of a chord

**Decision.** Gates reach ARP as events, a little ahead of time. It asks for the pitch of each at that moment with `host.sourceVolts`, which the module at the
other end of the cable answers (`plannedVolts`).

**Why.** To put a chord in order, ARP must know its pitches before they sound, and a voltage can only be read once it is there. Reading late would lose the first
note of every chord.

**Consequences.**
- KEYS, MIDI-CV, TRACK IN and SEQ-8 answer. A module between them and ARP hides the notes; on a cable with one voice ARP then reads the voltage, a little late.
- Pitch bends are not in the answer. A new module that plays notes ahead of time should keep a `PlannedVolts`.

## 36. A line borrows its knob, and is kept with the module

**Decision.** The line that a knob follows along the song is in `ModuleState.auto`. While the song plays, `Automation` sets the knob in the sound engine at every tick
(`AudioModule.drive`). The knob's own value stays in `params`, and comes back after a stop. Outside a song, lines are dropped.

**Why.** Playing must not make undo steps, save anything or spoil an instrument, so it cannot go through `setKnob`. A list of lines on the track would have to name each knob
by the path to its module, and every grouping, copy and new id would have to put it right. With the module, all of that works by itself.

**Consequences.**
- `update()` keeps the own value of a driven knob up to date without calling `onParam`. Otherwise every edit of the song would make the knob jump.
- After a stop a knob keeps to its line for as long as things ring (`RING`), as volume lanes do. A change of the song gives it back at once, so that turning it is heard.
- `sanitize` drops lines unless it is asked to keep them, so an instrument loaded from anywhere has none. Loading another instrument on a track loses its lines, and the message says so.
- The line of a knob on a sub-patch is with the module inside whose knob it is (`lineOf`, `withLine`).
- Knobs move in steps of 25 ms, smoothed by the module's own glide. The measurements are in docs/automation-plan.md.
- Lines are read on the straight grid, so a jump under a swung note comes with the note.

## 37. The hand wins over a line, and a moving knob is not React's

**Decision.** A knob turned while the song plays leaves its line (`Automation.take`) until the song stops or the user presses *Back to the line*. What it was turned to is its own value,
an ordinary undo step. Panels show a moving knob by writing to the page in a frame loop (`Follow` in `ui/controls.tsx`), not through state. Points have no ids: the picked ones are known by their places in the line.

**Why.** A knob that fights the hand cannot be tried out. Drawing the rack from state at every frame would cost more than the sound. Points are plain pairs in the saved song, and an edit
rebuilds them, so neither an id nor the object itself would last.

**Consequences.**
- `take` comes before the change of the song. The knob waits where the line left it until the new value arrives, and turning goes on from the value heard, so nothing jumps.
- A stopped song shows and gives every knob its own value, though the sound keeps to the line while it rings.
- `movePoints` works from the line as it was when the drag began, and says where the moved points ended up, as they may pass others.
- A double click is told by the last click, not by the browser: its first click may have added the very point the second one is on.
- The line of a knob in a sub-patch is one row, under the path of names, however many panels show the knob.
- Rows with lines make tracks of different heights, so a dragged track lands by `landingPlace`, which leaves its own height out.

## 38. Knobs are recorded as the hand moves them, and written when it lets go

**Decision.** *Knobs* in the menu beside Record (`ui/recordButton.tsx`, remembered in Settings; first a button of its own) records the knobs of the armed track while a recording runs. Every change by the hand goes through one path,
`useKnobTurns` (`ui/useKnobTurns.ts`), whether it comes from a panel, MIDI learn or a known controller; it asks `engine.knobs` (`audio/knobRecorder.ts`) first. A recorded knob is heard at
once (`Automation.hold`) but the song keeps its own value. A movement ends when the hand lets go, or for MIDI, which has no release, half a second after its last message. Its points are
then thinned (`thinLine` in `core/recordedLine.ts`) and written into the line, over what the line had between the movement's ends, as a step of the recording's undo step.

**Why.** Three places that change knobs would have meant three recorders, each a little different. Writing the song at every message would draw the rack many times a second and give an
undo step for every one. Thinning keeps a sweep to a handful of points, which can still be dragged by hand.

**Consequences.**
- One recording is one undo step, notes and knobs together.
- Soft takeover on a controller meets the value heard, not the knob's own value.
- A knob held by the hand stays where the hand has it until the song has what was recorded (`Automation.letGo`), so it does not jump back to the old line in between.

## 39. The mix and SCENES follow lines as knobs of made-up modules

**Decision.** A track's volume and pan are the knobs `vol` and `pan` of a module `~mix` of the track (`core/mixLines.ts`), and the master volume the knob `vol` of `~master`. Their lines
are kept in `Track.auto` and `Song.auto`, not in a module. The engine drives them as it drives modules: `Automation` moves anything with `drive`, which `TrackBus` and the master have.
A SCENES module with a line on Morph, A or B moves the knobs it stores as turning Morph would (`playedScenes` in `core/sceneLines.ts`), after the lines, so that it uses their values.

**Why.** One path for every line keeps rows, points, recording, *Back to the line* and the rules of the hand the same for a slider as for a knob, with no second copy of any of them.

**Consequences.**
- The clip lanes for volume and pan still work, over the track's line: the lane moves the strip's fader, the line its volume.
- Mute and solo still silence a track whose volume follows a line.
- A knob with a line of its own goes before Morph: SCENES leaves it out. So does a knob that cannot have a line (`noauto`).
- Panels show what is heard while a scene line moves knobs that have none (`Automation.movesOthers`).
- The master volume can be recorded whatever track is armed; its line is drawn in a row below the tracks.

## 40. Knobs whose steps are heard move in straight slopes

**Decision.** A knob marked `timed` (only DELAY Time) gets from its line the value due at the next tick of the module clock, with that time. Its module glides there in a straight slope with
`AudioModule.follow`, each slope starting where the last one ends. Other knobs keep a step at every tick, to the value in the middle of it.

**Why.** Phase 1 measured the steps as heard only on DELAY Time, where a change of the delay is a change of pitch. In a render of a 1 kHz tone swept over 4 s, steps gave a ripple of −36 dB
and slopes −67 dB.

**Consequences.**
- `follow` never cancels a slope in progress: the last one ends about when the next is scheduled, and cancelling it makes the value jump back, worse than steps. It cancels only when a
  run of slopes starts or ends.
- Marking a knob `timed` is only right where its module uses `follow`; elsewhere the time is not used.
- No worklet knob was heard stepping, so messages to worklets carry no time.


## 41. An effect track is a track whose instrument has RETURN

**Decision.** Being an effect track is not stored: a track is one when its instrument holds a RETURN module (`isEffectTrack` in `core/sends.ts`), and it is
added from an instrument like any other (*Shared hall*, *Shared echo*). Other tracks send to it by `Track.sends`, a level by its id, taken after their
volume and pan. The engine wires a send as a gain from one strip's panner into what the effect track's strip gathers (`TrackBus.setSends`, `sendReturn`),
and RETURN brings that into its rack as ±5 V.

**Why.** An effect track then is an instrument: it is patched, saved, shared, automated and bypassed with what exists already, and RETURN can feed any
chain of effects. Sending after the fader keeps a track's echo or room in step with its level, mute and solo, which is what a mix needs.

**Consequences.**
- Sends go only to effect tracks and never from one, so sound cannot go round in a circle; `sendsOf` leaves out any other, and `sanitizeSong` keeps only
  those to tracks the song has, under the ids they keep. Copies (`freshSong`) and share links (`linkId`, by place) rename them with the tracks.
- Effect tracks stay heard while another track is soloed or heard alone, unless they are muted themselves.
- A stem takes the effect tracks its track sends to; effect tracks have no stem of their own.
- The orchestral example songs had most of their instruments' reverbs bypassed to spare the processor; they now share one hall (`makeSong`'s `hall`).

## 42. A recording is a clip that names a stored sample, placed by its first sound

**Decision.** An audio clip is a `Clip` of kind `audio` with no notes and an `AudioTake`: the id of a sample in the browser's store (`audio/samples.ts`),
its length in seconds, and `at`, the beat in the clip where its first sound plays. It keeps its own speed whatever the tempo, so how far into it a beat
lies is counted in seconds (`audioStarting` in `core/audioClips.ts`). The transport starts the pieces due with exact times, and `ClipPlayer` plays them
into the track's strip, not its instrument.

**Why.** The samples were already kept, decoded, embedded in files and imported, for SAMPLER; one store serves both, and a song stays small enough
for `localStorage`. Through the strip a recording has volume, pan, lanes and sends at once; it needs no module of its own.

**Consequences.**
- A take from the microphone (`audio/takeRecorder.ts`) comes from an AudioWorklet in chunks stamped with the audio clock. It is placed from its first chunk, as
  the transport remembers only the last second, after taking off the speakers' delay, the input's reported latency and the person's correction
  (*Microphone takes* in Settings). What comes in during the count-in is left out; the loop's end or a passage's end trims the clip.
- A take (`MicTake` in `audio/micTake.ts`) goes on after it is ended for as long as the sound comes in late, and then waits for the worklet's last chunk. It keeps
  all its state to itself, so the next take can begin meanwhile, and the microphone is let go of only when no take needs it.
- Trimming the start moves `at` back, so the recording stays where it is in the song. Recordings are never merged with other clips.
- A clip moved while the song plays is played again from where the song is (`restartAudio`).
- Recordings are stored as 16-bit mono WAV, at most 25 MB (about four minutes at 48 kHz). The browser is asked to keep its storage, and the person is told
  when a recording could not be stored or room runs short. Song files carry the recordings; share links cannot, and say so.
- An offline render waits for the recordings to be decoded (`engine.track`), so exports and stems have them.

## 43. A link may name a MIDI file, which is fetched with limits and only ever read as MIDI

*Withdrawn.* MIDI links were taken out again: most sites that keep MIDI files do not let other sites read them (CORS), so few links
worked, and without them the page's `connect-src` can name Anthropic's API alone (decision 46). What follows is kept as the record.

*Context.* `?midi=<address>` opens a MIDI file from elsewhere on the web as a new song and plays it, for quick links to play any file.
Anyone can make such a link, so the person who opens it must not be exposed to more than by opening the file themselves.

*Decision.* `core/midiLink.ts` decides which addresses are taken, `ui/midiLinkOpen.ts` fetches, and App opens the song as the Welcome dialog does.
- Only web addresses are taken, `http` and `https`, named as such: never `file:`, `data:`, `blob:` or `javascript:` (a check of the origin alone would let `blob:`
  through, as it shares the page's). An address with a user name or password is refused, and so is one longer than 2000 characters.
- Plain `http` is allowed because the worst a changed file can do is what any MIDI file can: it is only read as MIDI (below). A secure page may not read
  `http` at all (the browser blocks it as mixed content), so there the address is fetched in its `https` form; the page itself never loads anything
  insecure. Where the page is `http` (localhost), the address is fetched as it is.
- The fetch sends no cookies or other credentials (`credentials: 'omit'`) and no address of the page (`no-referrer`); the site must allow CORS, so it can
  only be a file its site offers to everyone. The app never navigates to the address, so it cannot be used to send someone elsewhere.
- At most 5 MB are read (streamed and stopped beyond that), within 20 seconds. The bytes only ever go to `readMidiFile`, which reports damage rather
  than throwing; `midiSong` caps the notes (`MAX_MIDI_NOTES`). Nothing of the file is run or put into the page as HTML: its texts become the song's
  description, shown as Markdown like any user text (decision 13), and the name taken from the address is plain text.
- The link is taken out of the address at once, so a reload does not open it again over later changes, and the song is opened as one undoable step.
  The Welcome dialog does not show over it.

*Consequences.* A site that does not allow CORS cannot be linked to; the message says so. The file's site learns that someone fetched it, as with any
page that loads a file. The browser may hold the sound until the first click or key, and the message says so then.

## 44. The wheels of a MIDI keyboard are recorded into the lanes of the clip the notes go into

*Context.* Clips have had Pitch bend and Modulation lanes since MIDI files were opened (decision 27), but a recording kept only the notes, so
what a player did with the wheels was lost.

*Decision.* A module that follows the wheels tells its host (`AudioHost.wheelMoved`), as it does of notes; the bend is told in semitones, as the
lane holds it, so a module's own range is taken into account. `NoteRecorder.wheel` places each move in the song like a note, keeps one point for
every 1/48 of a beat (a wheel sends far more than anyone hears), and hands them on at every tick of the module clock with the beat they write
over from. `recordLane` (`core/recording.ts`) puts each point where a note played then would go, by the same rule (`placeOf`), so a bend before
the first note of a take makes the clip that note joins. What the lane held between the first and the last move of a stretch is written over;
the rest is kept, so a second take changes only where the wheel was moved. It is part of the take's one undo step. Recordings (audio clips)
take neither notes nor lanes.

*Consequences.* The Knobs button is not needed for the wheels: they are part of playing. A wheel left away from rest when the recording ends
stays there until the clip ends, as a painted lane does.

## 45. The mixer is the tracks pane in another form, not a view of its own

*Context.* With effect tracks and sends, the heads of the rows grew crowded, and balancing a song meant scrolling through them.

*Decision.* **Mixer** in the toolbar (`settings.mixer`) shows `ui/tracks/mixer.tsx` in place of the timeline, in the same pane. It is not
a fourth view: the code that shows the split view when an instrument is asked for, and the divider, keep working, and the mixer can sit above the
instrument. The strips use the same controls as the heads (`ui/tracks/trackMix.tsx`): the buttons, volume, pan with their lines, and sends. The
fader is `MixSlider` with `upright`, a range input written vertically, and the master strip, the first one, is `MasterFader`. The timeline stays
mounted while hidden, so its scroll and zoom are where they were.

The button is in the header, for all views, and is the meter of the whole output too (`ui/mixerButton.tsx`). There is no master slider beside it, as
the mixer has one. Where only the instrument is on show, it changes to the split view. The bare meter was too dark to be found while nothing played,
so it has a name and a frame.

## 46. The built page has a Content Security Policy

*Context.* A Claude assistant (docs/ai-plan.md) would hold an API key in the page, where any script that got in could read it. The page had no
policy, so an injected script could load more code from anywhere or run text as code.

*Decision.* `tools/csp.ts` is a Vite plugin that, after the single-file plugin has inlined the scripts, puts a
`<meta http-equiv="Content-Security-Policy">` right after the charset of `dist/index.html` (GitHub Pages cannot send headers). Scripts run only
when they are the page's own inline script, allowed by its SHA-256 hash, or a `blob:` (the audio worklets made from text); there is no
`'unsafe-eval'`, as user scripts run in the audio worklet and `syntaxError` in `core/scriptCode.ts` leaves its check to the worklet when the page
forbids compiling. Styles may be inline (React's `style` attributes) and from Google Fonts, fonts only from Google Fonts. `connect-src` was any
`https:` while MIDI links fetched from any site (decision 43); since they were taken out it is only `https://api.anthropic.com`, with `blob:`
and `data:`, so the page cannot send anything, a key included, to another site. Only the build has it: the dev server's hot reload needs what it refuses. A link with
`?midi=http://…` on the plain-`http` local preview is now refused; on the secure page it is upgraded to `https`, as before.

*Consequences.* A new kind of thing the page loads (a worker from a file, a picture from a site, a font from elsewhere) must be added to
`CSP_DIRECTIVES` with its reason, or the browser refuses it and says so in the console. `tests/csp.test.ts` checks the policy, and that the hash
in a built `dist/index.html` matches its script.

## 47. Every undo step has a label

*Context.* Undo said nothing about what it would take back, and a Claude assistant will make many changes at once (docs/ai-plan.md, decision 5
there), which the user must be able to see and take back as one.

*Decision.* The rules of the history moved into `core/undoStack.ts` (`UndoStack`, tested), which `ui/useHistory.ts` keeps for React. Every step
has a label in the user's words, and the label is a required parameter of `History.change`, `begin` and `record`, of `SongEdits`, `changeRoot`,
the panels' `begin` and `Draft.commit`, so the type check finds any place that records a step without one. Labels move with their steps
between Undo and Redo, and a step that changed nothing is skipped with its label. Labels made in more than one place are built by
`core/undoLabels.ts` (`changedKnob`, `clipsLabel`, `notesLabel`, `loopToggled`…), so the same change is told the same way. `ui/undoButtons.tsx`
puts the label in the tooltips of Undo and Redo, and says for a moment what they did; a deed's own message (a deletion brought back) still
wins, as it is shown after.

*Consequences.* A new change to the song needs a label, which the compiler asks for. Transactions, which gather an assistant's changes and
deeds into one labelled step, are the next part of this (phase 4 of docs/ai-plan.md).

## 48. The Claude key is held in memory only, and hides everything of the assistant

*Context.* The assistant of docs/ai-plan.md calls the Claude API from the page with the user's own key. A page has no truly safe place for a
secret, and users who never give a key should not see or load anything of the assistant.

*Decision.* `ui/ai/aiKey.ts` holds the key in a private field of `AiKeyStore` (an Observer store, read by `useAiKey`), and nowhere else: not in
`localStorage`, IndexedDB, settings, songs, files, links or the undo history, so a reload forgets it. A key is checked before it is used, by
listing the account's models (free), which also says which models of `core/ai/models.ts` to offer; a text that does not start with `sk-ant-` is
refused without being sent. How a key is checked is a Strategy given to the store, so tests never call the API. `ui/ai/claudeClient.ts` is the
only file that imports `@anthropic-ai/sdk` (with `dangerouslyAllowBrowser`, as the key is the user's own), and it is loaded only when a key is
given. Failures are told apart by the SDK's status, `type` and `errorCode`, never by the message, and said in plain words by
`core/ai/apiProblems.ts`. Settings' *Claude assistant* section (`ui/ai/assistantSettings.tsx`) shows only the key field until a key is accepted;
then *Forget the key*, the model and the effort, which are ordinary settings (`aiModel`, `aiEffort`), as they are not secret.

*Consequences.* Anything of the assistant renders nothing and fetches nothing unless `aiKey.on`, and asks `aiKey.key()` for the key just before a
request, never keeping a copy. Remembering the key on the device, encrypted, may come later (decision 2 of the plan). The SDK's license is
listed in About by itself, from the lock file (decision 33).

## 49. The assistant's chat: what it reads, how it asks, and what is kept

*Context.* Phase 2 of docs/ai-plan.md: a chat that explains the app and reads the user's work, before Claude may change anything.

*Decision.* The loop is `AssistantLoop` (`ui/ai/assistantLoop.ts`), given how to ask Claude (`Streamer`), how to run a tool, the settings and the
description of the UI (Strategy), so tests answer from a script. Each question starts with the state of the UI in `<app_state>` (`core/ai/uiState.ts`,
built by `snapshot` in `ui/ai/useAssistant.ts`), and the system prompt (the rules, the module list and the README) never changes within a session,
so it stays cached; the request also caches the conversation so far. The five read tools (`core/ai/tools.ts`) are not `strict`: their input streams
early (`eager_input_streaming`), so `checkInput` checks it before a tool runs, and a wrong input goes back to Claude as an error to correct. A cut-off
answer with a tool call, or a refused one, runs no tool; a refused answer is not kept, so the conversation stays one the API accepts. An answer the
SDK cannot read is asked for again twice. Opus and Sonnet 5.5 ask for the server's fallback on a refusal; Haiku 5.5 has none. The API compacts the
conversation from 100,000 input tokens. The conversation is kept in `modsynth.aiChat.v1` as the messages sent to the API (unchanged, as thinking
must be passed back as it came) and what the panel shows: `forKeeping` drops what is older than the latest compaction, and at 1 MB the panel's
oldest entries, then the messages themselves, with a note. Costs are worked out from the usage reported, at the model's prices
(`core/ai/cost.ts`).

*Consequences.* Phase 3 adds tools that change the UI to `READ_TOOLS`' list, and phase 4 those that change the song; each new tool needs its check in
`checkInput` and a chip text in the loop. A change of the system prompt or the tools makes the next request write the cache afresh.

## 50. Claude changes the UI through one Facade, all of a call or none of it

*Context.* Phase 3 of docs/ai-plan.md: Claude shows the user where things are, and plays the song, while it explains.

*Decision.* Two tools, `set_ui` and `transport` (`core/ai/uiTools.ts`). Each input is checked against the app as it is and turned into a list
of steps before anything is done (`planUi`, `planTransport`), so a call with one wrong part changes nothing, and the error tells Claude what is
there (the tracks, the modules on the rack, the dialogs). `set_ui` takes the parts of the UI as named properties, done in a fixed order (the
track before the sub-patch before the modules, dialogs last), rather than a list of operations: Claude gives only what should change. The steps
are carried out by `AppControl` (`ui/ai/appControl.ts`), a Facade over the setters App gives (`AppActions`), the settings and the transport, so
the assistant does what the user's clicks do; where a step needs something in sight (a module on the rack, the piano roll, the mixer), it
switches the view as the app's own buttons do. Settings Claude may change are listed in `SETTABLE` with the values each can take; the key, the
model, the effort, MIDI devices and pausing the sound are left out. Each result holds the UI as drawn after the change: a tool waits for the
app's next render (at most 300 ms) before describing it. Setting the loop changes the song, so it is an ordinary undo step with the app's own
label. Playing shares `playSong` with the Play button. Recording is not offered: it waits for the approvals of phase 5.

*Consequences.* A new view, dialog or setting the user can change needs a place in `uiTools.ts` and `AppControl`. Sound still starts only after
the user's click or key, which the system prompt tells Claude to ask for when the state says the sound is waiting.


## 51. One answer's changes are one undo step, made in a transaction the user cannot edit into

*Context.* Phase 4 of docs/ai-plan.md: the assistant changes songs and instruments. The user asked for one undoable step per action of the
assistant, with a label (plan decision 5), and an answer may make many tool calls, each with several operations.

*Decision.* The undo history has transactions (`UndoStack.openTransaction`, `commit`, `cancel` in `core/undoStack.ts`, a Composite of what
happens while it is open): changes made while one is open fold into a single step, deeds done outside the song (deletions) are gathered into it,
and Undo and Redo are refused until it ends. The transaction opens **lazily**, at the answer's first edit (`SongEditor` in
`ai/songEditor.ts`), so a question that only reads never holds the song; it is committed when the answer ends in any way (done, Stop, an
error, the round limit), through the loop's `ended` hook, with the label `Assistant: <first change> and N more`. The two tools, `edit_song`
and `edit_instrument` (`core/ai/editTools.ts`), take a list of operations (`core/ai/operations.ts`), pure functions over the app's own rules
(`addTrack`, `mixTrack`, `putClip`, `makeSub`, `setBypass`…) that check every field, refuse fields they do not know, and end in
`sanitizeSong`; a call with one wrong operation changes nothing, and its error lists what is there (tracks, modules, knobs with their ranges,
jacks). Knobs take their raw values, which read_instrument now shows in brackets; notes are placed in beats from the clip's start. Every change
says what it names (track, module with its sub-patch path, clip), so the panel lists them under the answer as **Changes**, whose lines show it.
While the transaction is open, a veil (`ui/ai/assistantVeil.tsx`) covers the page but the panel, and holds back keys outside it: an edit by hand
would otherwise fold into the assistant's step, and Undo would take both back.

*Consequences.* A new kind of change the assistant should make is an operation in `operations.ts` with a line in the tool's description. What
cannot be undone (deleting what is saved, recording) is not an operation: it waits for the approvals of phase 5. Whatever opens a transaction
must be sure to commit it, or the song stays locked.

## 52. The assistant's library is undoable; only what cannot be undone asks, on a card in the answer

*Context.* Phase 5 of docs/ai-plan.md: the assistant saves, opens and deletes songs and instruments, and records; the user decided that
anything that cannot be undone waits for their yes, and everything else runs at once (plan decision 4).

*Decision.* The `library` tool (`core/ai/libraryTools.ts`) plans its operations against the names saved as each earlier operation leaves
them, refuses to save over or delete the examples, and is carried out by `ai/libraryWork.ts` through the same `SongEditor` as the edit
tools, so all of it falls into the answer's one undo step. Deleting already was a Deed (`deleteSaved`); saving is made one, `Saving`
(`core/savings.ts`, over `SavedStore.saveUndoably`), which puts back the one saved over in its place, or takes out the one saved new: so
nothing of the library needs a question. Opening a song is the Song menu's `loadSong`, a change of the song. The user's own Save buttons save
as before, as an Undo that unsaves would surprise them. `transport` records (`record`), as the Record button does, on the track given; notes
recorded are the recording's own undo step, as by hand. Recording from the microphone asks first: the loop gives every tool an `approve`
(`ui/ai/assistantLoop.ts`) that puts a card in the answer and waits for **Allow** or **Don't**; Stop answers no. A yes holds for that one
thing only, and the card keeps the answer in the conversation.

*Consequences.* A new tool step that cannot be undone calls `approve` before doing anything, and says a no back to Claude as an error. MIDI
and audio devices, the key and the assistant's own settings stay out of its reach.

## 53. Web search is the user's choice, and found out to be refused rather than asked about

*Context.* The user asked for web search as an option, off when the organization does not allow it, with a tooltip that says so. An
organization's admin turns web search on or off in the Claude Console (Settings → Capabilities); no free request tells the page which.

*Decision.* A setting, `aiWebSearch`, off at first, adds Anthropic's server tool (`web_search_20260318`, at most 5 searches a request) to the
request (`requestFor`). The searches run on Anthropic's servers, so the page's `connect-src` stays Anthropic's API alone. A request with it
that is refused as not valid or not allowed (400, 403) is asked once more without it; if that one is answered, web search was the cause:
`webSearchAccess` (`ui/ai/webSearchAccess.ts`) notes that it is refused for the key in use, the answer says so, and Settings greys out the
switch with a tooltip saying why and what an admin can do. This tells the cause apart by trying, not by reading the error's wording
(decision 49). Another key starts afresh. Each search is a chip in the answer, and its price, $10 per 1,000 searches, is added to the cost
shown (`WEB_SEARCH_PRICE` in `core/ai/cost.ts`).

*Consequences.* The tool list changes when the switch does, which starts the prompt cache again: a toggle, not something set per question.
An API key is billed to the Console account's credit, never to a Claude subscription (Pro, Max, Team), so the cost shown in dollars is the
only measure the page can give: the API reports no balance or quota to a key.

## 54. The panel shows how full the conversation is, not a quota

*Context.* The user asked for the context usage in the chat, as Claude's own apps show it, and for a remaining quota where the plan has one.

*Decision.* After each request the loop keeps the conversation's size, `contextOf` (`core/ai/context.ts`): all its last step read, cached
or not, and what it wrote. It is kept with the conversation (`Conversation.context`) and shown in the panel's header as a small gauge, with the
tokens against `COMPACT_AT`, 100,000, the size at which the API summarises the older part (decision 49): a tooltip says that a fuller
conversation costs more per question, and that Clear starts afresh. A quota is not shown: an API key is billed to the Console account's
credit and has no plan limits, and the API reports no balance to a key (decision 53). The 5-hour limits of a Claude subscription are an
account's, which only Anthropic's own apps signed in to it can read.

*Consequences.* A change of the compaction size moves the gauge's end with it, as both read `COMPACT_AT`.

## 55. On claude.ai, the assistant may use the user's own Claude plan

*Context.* The user asked whether a Pro plan could pay for the assistant. An API key is billed to the Console account's credit, apart
from any plan (decision 54), and a page outside Claude cannot use a plan's sign-in. But the app is also an artifact on claude.ai, whose
runtime offers a page `sample`: it asks Claude as the person viewing the page, on their own plan, and can call functions of the page as tools.

*Decision.* Where the runtime is there, the assistant can ask that way with no key. `ClaudePlan` (`ui/ai/claudePlan.ts`, the only file that
reads `window.claude`) looks for `sample` at start and finds it usable only if it can run page tools. The loop's asking became a Strategy,
`Asker`, given a `Turn`: the loop keeps what is shown and kept, and runs each tool with its approval, chip and changes, whichever way Claude
is asked. `PlanAsker` makes one `sample` call per question, which runs the rounds of tools itself, offering the app's tools as page functions.
They run one after another (the runtime may start several of a round at once) and a failed one throws, so that Claude reads it as an error.
The runtime keeps no conversation and takes no system prompt, so each question sends the instructions first, as a user turn, then the conversation as text, the oldest
left out first beyond 240 KB, then the question with the app's state (`core/ai/planRules.ts`). Tool descriptions over its 1 KB limit are cut to
whole sentences and given in full with the instructions. So are the longest texts within a schema over its 4 KB (`fitTool`): the runtime refuses the
whole question for one tool over a limit, which stopped the assistant on 2026-12-22, when `set_ui` had grown by three settings. A test fits all the app's tools. The answer is kept in `Conversation.api` as plain text, so a key given later goes on
from it. The model and effort chosen in Settings are passed, with the tier of the model to fall back on. Failures are read by their code:
declining, or a plan or runtime that does not allow it, gives the plan up until the page is loaded again (the assistant hides if there is no
key); a usage limit says so.

A key given wins over the plan (`assistantWay`), as the user chose it. On the plan, the panel's header says *On your plan* in place of the
cost and the context gauge, as the runtime reports no tokens; web search is off, as the runtime cannot search while it offers tools; and
Settings says how the plan is used. The artifact declares `sample` among its capabilities.

The artifact is built apart (`npm run build:artifact`, into `dist-artifact`) without the page's own Content Security Policy (decision 46):
at the top of the page, ours refused what claude.ai's runtime loads, so `sample` never came and the assistant stayed hidden. claude.ai runs
the page under its own policy, which lets it connect to no other site; so there a key cannot reach the API either, and Settings sends the
user to GitHub Pages for one. The GitHub Pages build keeps the policy.

*Consequences.* The plan path has no prompt caching or compaction: each question sends the whole conversation as text, which counts toward
the plan's limits, and tool calls of earlier answers are not sent, only what was said. The runtime aborts a tool after 150 s, so an approval
left waiting longer reaches Claude as no result. The eval (docs/ai-eval.md) is run with the key; the plan's models are the same.

## 56. The assistant folds into a strip at the right edge

*Context.* The assistant had a button in the toolbar. The user asked for a panel like Add track and Add module instead, opened from the right
side of the view, with no trace of the assistant in the main view until it is enabled.

*Decision.* `AssistantDock` (`ui/ai/assistantDock.tsx`) is the last column of the app: the panel, or a strip in its place, made by the same
`FoldStrip` and `FoldButton` (`ui/foldStrip.tsx`) as the palettes'. While neither a key nor the plan is there it renders nothing, takes no
column and listens for no key. The strip pulses while an answer comes, and what was typed stays while the panel is folded. In a window under
1000 px the open panel lies over the views, as the palettes do. It takes the keyboard only when opened by hand, not when the page opens with it.
Its left edge is dragged to size it, by the same `useDivider` (`ui/divider.ts`) as the divider between the views. The width and whether it is open are settings, so a reload
restores them: on claude.ai as soon as the plan is found, with a key once it is given again, as a key is never kept (decision 48).

## 57. The key of a song marks and suggests, and never changes what plays

*Context.* The first phase of [harmony-plan.md](harmony-plan.md): a key for the song, which chords and following clips will build on.

*Decision.* `Song.key` is a root and one of eight scales (`core/scales.ts`), for the whole song. Setting it changes the look of the piano roll and what *Scale* snaps to,
nothing else; `transposeSong` (`core/songKey.ts`) is what moves music. With Scale on, a drag moves notes by *steps of the key*, not semitones, so a chord moved up stays
a chord of the key; a note outside it keeps its distance from the note below. Octaves (Shift with the arrows) are always whole octaves.

*Consequences.*
- Names have flats only where a key is at hand (`pitchName`). Modules keep `noteName` with sharps, as a rack belongs to no key.
- Tracks that play only a KIT, or stand for the drums of General MIDI, have no key: the roll does not mark them, and transposing leaves them. An instrument that plays
  both a KIT and a pitched voice from one track counts as pitched, so its drums move too.
- Transposing cannot move sequencers inside racks or recordings; its dialog names them.
- Many programs write C major into every MIDI file, so that is only believed when it is among the likeliest keys of the notes.
- A MIDI file knows only major and minor. The other scales are written with the right sharps or flats, and come back as one of those two.
- The likeliest keys are found by comparing how long each note sounds with the profiles of Krumhansl and Kessler, for major and minor only.

## 58. Chords stand in a row of their own, and play only when written as notes

*Context.* The second phase of [harmony-plan.md](harmony-plan.md): the song's chords, which clips will follow in the third.

*Decision.* `Song.chords` is a list of changes, as tempos are: a chord holds from its beat until the next. Each is its own root and kind, not a step of the key, so changing the key
never changes a chord. They make no sound themselves; *Write the chords as notes* makes an ordinary clip of them. `chordPitches` plays the root (or the bass chosen) low, and
the rest within one fixed octave, so that neighbouring chords share or nearly share their notes without any search for the best voicing.

*Consequences.*
- A press on the row works by bars: on a chord's first bar it opens that chord, further along it means a new one at the start of that bar. Dragging follows Snap, so chords can
  still change within a bar.
- The row shows by itself for songs with chords (`chordRow: 'auto'`) until the user switches it on or off.
- Without a key the box offers the chords of the likeliest one, and says so.
- Tempo changes and chords share their marks (`RulerMarks`). The strips add to the height of the ruler through `--tempos` and `--chords`, which the playhead's line uses too.
- MIDI has no event for a chord. They are saved as texts with their names, as other programs do, and read back only when a track has several texts and all but those at its start are
  chords, as words and section names can look like them.
- The notes written follow the chords from then on (decision 59).

## 59. A clip that follows the chords is heard moved, and written as it was

*Context.* The third phase of [harmony-plan.md](harmony-plan.md): changing a chord should change what is played over it, and changing it back should give the same notes again.

*Decision.* `Clip.follow` holds a way (`shape` or `near`) and `over`, the chords the notes were written over. The notes are never rewritten by a change of chords: `heardPitches`
(`core/chordFollow.ts`) works out what each is heard as, from the chord in `over` to the one in the song, for each round of a repeating clip. `notesStarting` is the only place that
plays notes, so the transport, the audio export, MIDI files and the timeline all agree. Whatever *edits* notes first **settles** the clip (`settled`, `heardClip`): its notes become those heard
in the first round, and `over` the chords there now, in the same undo step.

*Consequences.*
- The result is remembered per clip (a `WeakMap`) while the chords and the key stay the same objects, as the transport asks every 25 ms. The same clip also gives the same settled notes, which
  the piano roll needs, as it knows a note by being the same object. A clip without `follow` costs nothing.
- A note takes the chord where it starts, and one up to a tenth of a beat early that of the chord it anticipates. A held note does not change under a new chord; the transport ends the pitch it started.
- With `near`, the notes of a chord that sound together are moved as a group, keep their order and never meet. With `shape` two notes can meet (a seventh over a chord without one), and then play once.
- Settling keeps the first round exactly. Later rounds can differ where a note was not of its chord, or the new chord lacks a member. Switching Follow off writes the rounds out if they differ.
- Where the song has no chord, a clip remembers the one before, so taking a chord away and putting it back moves nothing.
- The key matters to clips that follow: notes outside the chord keep their distance in its steps. This is the one way in which `Song.key` changes what is heard.
- Drums never follow, also when the instrument of a track is changed to a kit later.
- The chords written as notes follow with `shape`, so that the lowest note stays the root.

## 60. The assistant works with chords by name, and lets clips follow them rather than writing them again

*Context.* The fourth phase of [harmony-plan.md](harmony-plan.md): the assistant should use the key, the chords and following as the user does.

*Decision.* `edit_song` has `setKey`, `setChords` and `followChords`, in the names musicians use ("Bb major", "Am7", "C/E"), read by `parseKey` and `parseChord`, which also read back what `keyName`
and `chordName` write, so that what `read_song` shows can be given again. `addClip` takes `repeatEvery`, as one bar repeated over changing chords is what following is for.

*Consequences.*
- A chord is one bar long unless given as `{chord, bars}`. `putTimedChords` serves both this and the progressions of the chord row.
- Chords must be there before a clip can follow, as its notes are taken as written over them. The operation refuses with that reason, and the tool's text says the order for giving clips new chords.
- Setting the key moves no notes; the tool's text points to *Transpose the song…*.
- `set_ui` may show the chord row and switch Scale, as the user can.
- *One bar, many chords* is the example: its tests check that every bar of the bass starts on the root of its chord, and that the pad holds only notes of the chord.

## 61. QUANT takes its notes from the song, and has the next chord ready before it comes

*Context.* The last phase of [harmony-plan.md](harmony-plan.md): TURING, LFOs and sequencers should play along with the chords.

*Decision.* QUANT has a *Song* knob: *Off*, *Chords* or *Key*. *Chords* lets through the notes of the chord there now, and the key's where there is none; without either, the keys on the panel count, so an instrument
works in any song. `SongClock.harmony` gives the chords and the key, and `SongNotes` works out at every tick which notes count now and when they next change.

*Consequences.*
- QUANT rounds with the curve of a WaveShaper, which cannot be scheduled. Changed from the module clock, the first note of a bar would start on the old chord for up to 25 ms. So the next chord's curve is loaded into
  a second shaper, and two gains change places at the exact time, swing included. The second shaper is made only once it is needed.
- The plan is worked out afresh at every tick, so that a chord edited while the song plays, a loop or a moved playhead needs no case of its own.
- A note that sounds while the chord changes moves with it. While the song is stopped, the chord at the playhead counts.
- Curves are cached by their notes, as a song goes round a few chords and a polyphonic QUANT needs each four times.
- The keys on the panel show the song's notes and cannot be clicked while Song is on; the ones chosen before come back with *Off*.
- *Gated bells* and *In time with the song* have it on, which changes nothing in songs without chords and key.

## 62. The built-in instruments and songs use the harmony, and QUANT never stops between two notes

*Context.* Keys, chords, clips that follow, QUANT's *Song* knob, swing and the shared hall came after most of the built-in instruments and songs, which used none of them.

*Decision.* An instrument whose QUANT makes up its notes has *Song* on *Chords*. It plays as before in a song without chords or a key. Those that bring chords or a tune of their own stay on their own
notes (*Sub-patch song*, *Switchyard* and *Scene melody*), and a test names them. Every example song has its key, and those with plain harmony have their chords in the row; a test compares them with the notes that play.

- QUANT's keys are locked only while the song really chooses (`QuantAudio.bySong`), not whenever *Song* is on: else the scale of these instruments could not be changed in a song without harmony.
- Checking the acid line of *House arrangement* showed that QUANT gave a pitch out of tune for a note exactly halfway between two allowed ones, such as B♭ between A♭ and C: the step of the curve was right there, and a WaveShaper
  draws a line across it. `core/quantize.ts` moves each step a twentieth of a semitone up, so such a note goes to the lower of the two.
- The orchestral songs share one hall instead of a reverb on each track, which takes about 30% less of the processor. Their levels were measured before and after, and set to match.
- *House arrangement* swings lightly. The other songs are played as they are written.

## 63. Rearranging a song is one deed: stretches of it laid end to end

*Context.* Moving, copying and deleting a part of the song, and putting bars in, must take clips, chords, tempo changes and lines along, on all tracks. Written one by one, each would have its own way to forget something.

*Decision.* `rearranged` (`core/rearrange.ts`) makes a song of a list of stretches of the old one, or of empty beats. Every such edit is only a list. Stretches that follow each other already are joined first, so a clip is cut only at a real
seam, and a song put together as it was keeps the very same clips. The timeline is the song: there is no separate play order.

*Consequences.*
- A note held across a cut starts again after it if a beat of it is left, but not on tracks that play drums. In a clip that follows the chords the notes are then written down as heard first, as a note goes by the chord where it starts.
- A repeating clip cut within a round has its round turned, as when it is trimmed by hand. Where a note sounds across the cut, or in a recording, turning would change every round to come, so the rest of that round becomes a clip of its own.
- Each stretch starts with the tempo and the chord it had, and a line gets its value on both sides of a seam. What would change nothing is not added.
- `AudioTake.at` is in beats before the clip, so a cut recording works it out again where the tempo before it is another (`beatsBack`).
- The loop goes along, and grows or shrinks with bars put in or taken out inside it. It is taken away when what it held is torn apart.
- The tests compare every stretch of every example song with the same beats of the old one: notes with their lengths, chords, tempo and lines.
- Swing goes by a beat's place in the song (decision 34), so with bars that are no whole number of beats, as 7/8, a move can swing other notes. Sequencers may stand at another step, and random ones do not repeat.

## 64. Sections are names laid end to end

*Context.* A song needs named parts, such as Verse and Chorus, which can later be moved whole (docs/sections-plan.md). Marks that each hold a beat could leave holes, or cross each other when something moves.

*Decision.* `Song.sections` is a list of names and lengths, and each section starts where the one before it ends. So they cannot overlap, and the order of the list is the order of the song. What comes after the last has no section.
The colour is worked out from the name without its number, so there is nothing to choose or to store.

*Consequences.*
- The start of a song cannot go unnamed while a later part has a name. Naming bar 5 first makes the bars before it an *Intro*.
- A new section goes on to the end of the one it cuts in two, or to the end of the song. One started after the last makes that one go on to it.
- Taking a name away gives its bars to the section before, or, for the first, to the one after. The music never changes.
- Edges are on bar lines whatever Snap says. After a change of the length of a bar they may be off them, until they are dragged.
- `insertTime` and `deleteTime` (`core/sections.ts`) wrap `insertBeats` and `deleteBeats`, so that sections go along. Bars put in where two sections meet belong to the first of the two.
- The row stays out of sight until the song has sections or the user asks for it, as that of the chords.

## 65. A section dragged shows the new song, and lands by the old one

*Context.* Dragging a section moves many bars of all tracks. The user should see what the song becomes before letting go, but as the sections change places under the pointer, a landing place worked out from what is shown could flicker between two answers.

*Decision.* The draft (decision 15) shows the whole song in its new order. Where the section lands is worked out from the song as it was: before or after the section under the pointer there, whichever edge is nearer (`dropPlace`). The new song is made only when that place changes, or Ctrl does.

*Consequences.*
- There is no line for the landing place. The section dragged has a white frame, and stands where it will land.
- `moveSection` and `copySection` (`core/sections.ts`) are only an order of sections, handed to `rearranged` as stretches. What comes after the last section stays last.
- A copy gets the next free number, *Chorus 2*. Its clips are its own: changing one chorus does not change the other.
- A song that would be too long, or have too many sections, chords or points, is not made. The app says why (`rearrangeSong`).
- Del on a section takes only its name away. Deleting its music is in the menu alone, as one key would surprise.
- After Ctrl+D or Alt with an arrow the keyboard stays with the section, or its copy. Sections have no ids, so the row looks for it by its new place.

## 66. The Sound figure is worked out from the voices that are awake

*Context.* The CPU meter timed the rack once, when its modules changed, with every voice sounding. So it stayed high while nothing played, which looked stuck. Browsers do not tell how busy the audio thread is (`renderCapacity` is not in Chrome 156, and `playbackStats` tells of dropouts and delays, not of load).

*Decision.* The song is timed twice, with every voice sounding and with all that can rest resting (`measureLoadRange`). The figure lies between the two by the share of voices awake (`Engine.awake`, `core/soundLoad.ts`), averaged over a second. The most it can be is in the list that opens with a click.

*Consequences.*
- It falls when the notes have died away, but not to 0%: effects, LFOs and instruments without voices that rest go on. Paused, it is 0%.
- All voices count alike, though one of a heavy instrument takes more. It is a guide, not a reading.
- Only what comes after a second of warm-up is timed (`WARM_UP` in `audio/offline.ts`). The code of the modules is slow until the browser has made it fast, and counting that in showed 42% for a silent song that takes about 17%.
- Each timing of the song is made twice and the lower one kept, as other work can only make it longer.
- A page hidden when it should measure does so once it is seen (`whenVisible`). It used to leave that out for good.
- The figures of the tracks and the modules are still for all voices sounding, as they compare how heavy things are.

## 67. Sections are markers in MIDI files, and the assistant arranges with them

*Context.* Phase 4 of [sections-plan.md](sections-plan.md): sections had to leave and enter with MIDI files, and the assistant could only move clips one by one.

*Decision.*
- **MIDI:** a section is a marker at its bar line, unswung, as the bar lines of a file are. Opening a file makes sections of the markers on bar lines (`core/midiSections.ts`), if at least one comes after the start; the rest stay in the description as *Markers*. The loop marks of games are not sections.
- **The assistant:** `setSections` gives the whole list by starting bars, as the user sees them, and changes no music. `moveSection`, `copySection`, `deleteSection`, `insertBars` and `deleteBars` are the rules of `core/sections.ts`, refused by the same `overLimit` as in the UI. Sections are named by name, as names are unique.
- **Example songs:** each says its parts in its own file (`sections` of `makeSong`), as names with bars counted from 0.

*Consequences.*
- A file does not say where the last section ends, so it goes on to the last bar with notes.
- A file whose bar length changes has markers off the song's bar lines. Those stay words.
- The eval was not run for this change, as it needs a key or a plan.

## 68. A section has the colour of its name, or its own

*Context.* Sections took their colour from their names only, out of colours fixed in the code. Users want to choose.

*Decision.* The colours are a palette in Settings (`sectionPalette`), as those of cables and tracks are. A name still picks its colour out of it: the usual names in order, others by their letters. A section may also keep a `color` of its own, chosen in its menu.

*Consequences.*
- Changing the palette recolours at once all sections without a colour of their own, in every song. Cables and tracks keep theirs, as each stores its colour.
- A song opened by someone else shows their palette, except for the colours given by hand.
- Any colour can be chosen, so the text on it is white or dark, whichever can be read (`textOn`).
- MIDI files do not carry the colours.

## 69. The assistant improves a MIDI file in passes, under a rule that compares the song

*Context.* A MIDI file opens with plain sounds and a rough mix. The user wants the assistant to improve it by itself, in a style they name, without losing the music.

*Decision.*
- **The user chooses how far it goes:** sounds and mix, new parts too, or anything (`ImproveLevel`). It is offered only for a file opened as a new song, and is off at first, as it costs.
- **Passes:** each is a question of its own (`improvePasses`), as on a Claude plan one question gets only a few rounds of tools. Each sends the song in few words (`songDigest`), so that nothing need be read first. All are one errand of the loop and one undo step, apart from the opening.
- **What must stay is checked in code:** `KeepRule` compares the song every edit makes with the one that was opened: notes, lanes, tempo and length, and that each part can still be heard. An edit that breaks it changes nothing, and the assistant is told why. It holds whichever operation was used, also ones to come.
- **The song is locked from the first pass to the last,** also while the assistant only reads, as an edit by hand would break the rule for all edits after it.
- **The original** can be saved as a song of its own, before anything is opened or asked, under a name that is free. It is a save like the user's own: Undo does not take it out.

*Consequences.*
- The assistant cannot hear. It could not draw lines on knobs either, until decision 70.
- The description keeps what the file says and says that the song was *modified* with the assistant, after the user's words: whether it is better is for the listener. It never says that an artist made it.
- A pass that fails ends the improvement; what the passes before it did stays, and Undo takes it all back.
- The page saves the song after each change, so a page closed in the middle comes back with what was done so far, and without its Undo. The saved original is the way back.
- The real model has not been tried: tests answer from a script. The eval has cases 33 to 37 for it.

## 70. The assistant draws a whole line at once, and is given the knobs worth moving

*Context.* Music such as slow electronic pieces lives by movement: filters that open, echoes that swell, fades. The app has lines on knobs (decision 36), but the assistant could neither draw nor read them.

*Decision.*
- **One operation, `setLine`,** in `edit_song`, for a knob of an instrument, a track's volume and pan, and the master volume. It gives the whole line, in place of the one there, and an empty list removes it. Points are bars and values, as in the other operations; between them the line moves by itself, so a sweep takes two.
- **Not in `edit_instrument`,** as a line belongs to the song, not the instrument, and one call can then draw lines on several tracks.
- **Reading:** `read_song` with a track tells the points of its lines; the whole song only their names.
- **The last pass of an improvement is given the knobs to move:** those of filters and effects, with their values and ranges (`knobsToMove`). Without that list it would first have to read every instrument, and on a Claude plan it gets only a few rounds.
- **`KeepRule` looks at volume lines:** at the levels that keep every part, a line of a track or of the master may silence at most a quarter of a part's notes. Fades pass, and turning a part off by a line does not.

*Consequences.*
- A filter closed by a line can still make a part very quiet: the rule sees volumes only. Measuring (decision 71) shows it.
- `setInstrument` takes the lines of the old instrument away, so the sounds come before the movement.
- Lines are in no way marked as the assistant's: the user draws on them as on any other.

## 71. The assistant measures what it cannot hear

*Context.* The assistant mixed from volume numbers alone, which say nothing of how loud an instrument is, whether the limiter is pressed, or whether the computer can play the song.

*Decision.*
- **A tool of its own, `measure_song`,** which changes nothing. It renders a few bars, the whole and each track as its stem, and gives numbers: loudness in LUFS (`core/loudness.ts`, ITU-R BS.1770, as those are figures the model knows how to judge), peak, and the shares of lows, middle and highs. Audio itself cannot be sent.
- **A few bars, not the song:** about eight seconds where most tracks play. A track that rests there is measured where it plays, and the answer says so. The render starts a bar earlier, so that what rings on counts.
- **Before the limiter,** or a mix far too loud would look like one at full scale. (Since decision 187 rendered without it; before, at a tenth of the volume.)
- **Limits of time:** claude.ai ends a tool after 150 seconds. After one minute no further track is begun, and a render is given up after 110 seconds. What was left out is named. *Stop* ends it too, by the `signal` that every tool is now given.
- **Load:** the figure of the CPU meter with every voice sounding (decision 66). Only when that is high are the tracks timed one by one.
- **In an improvement** only the last pass measures, once after its changes, and then corrects.

*Consequences.*
- Numbers are not hearing: harshness, clashes and taste do not show. The assistant is told to speak of measured, not heard.
- A bar or two can mislead for a song that changes much; bars can be named to measure others.
- The load is an estimate, and higher while the song plays or the computer does something else.

## 72. The assistant's work folds under a line, and its answer ends in next steps

*Context.* A long answer was a column of chips, change lists and remarks with the answer itself at the bottom. And after it, the user had to think of what to ask next.

*Decision.*
- **The line over the work is made by the app** (`core/ai/workGroups.ts`) from the parts kept, never by Claude. It costs nothing, and conversations kept from before get it too. A change now keeps the name its track had (`Change.on`), as ids repeat between songs.
- **All after the last deed is the answer**, and is never folded. Nor are problems, an approval that waits, and remarks over 300 characters, which are likely to be answers in themselves: they split the work into groups.
- **Remarks between tools are asked for** with `thinking.display: "updates"`, as Opus 5.5 and Sonnet 5.5 give the longer ones as thinking, empty otherwise. It adds no cost.
- **Next steps come in the answer**, as a `<next>` block the app takes out (`core/ai/nextSteps.ts`). A tool would need one more request for its result. Where there is none, the free rules of `suggestions.ts` fill in.
- **A click asks at once**, unless something is typed: then the step is added to it, never put in its place.
- **The setting that turns them off is told in the app's state**, not in the system prompt. That must stay the same through a conversation, for the cache and because thinking is tied to it.

*Consequences.*
- The answer goes back to the API with its `<next>` block: messages sent are never edited.
- The list of changes takes a click to see. The line names the tracks, or says the change itself if it is the only one.
- If a request is declined and falls back to an older model, that model may not know `"updates"`. The API's documentation says a thinking setting a fallback lacks falls to its default without an error, but does not name this one, and it was not tried.

## 73. Guidance reaches the assistant at its next tool result

*Context.* A user who saw the assistant go the wrong way could only stop it and ask again, losing the work done and paying for it twice.

*Decision.*
- **What is sent while an answer runs waits in a queue** (`ui/ai/guidance.ts`) that the loop empties as soon as Claude can read it. The panel shows it as waiting, and it can be taken back until then.
- **With a key it is a text after the tool results** of the next request, in the user's own words and nothing more: the API wants results first, and only a user's words after them.
- **On the plan it stands at the end of one tool's result**, as nothing else can be sent while the runtime works. Its tag holds a word made up for the one question, told in the instructions, so that a text in a song cannot pass for the user.
- **What no tool result took is asked next**, along with the next pass of an improvement or as a question of its own, before the undo step is closed. The song stays locked meanwhile.
- **Stop and failures give it back** to the field (`ui/ai/draft.ts`), after what is typed there.
- **It loosens nothing:** the rule of an improvement and approvals hold as before.

*Consequences.*
- It is not instant: a long thought or a measuring under way ends first. *Stop* is for what cannot wait.
- On the plan, the conversation kept for the API holds guidance as a user message before the answer, as its place among the tools is not kept there.

## 74. Files attached are told in short, and read further with a tool

*Context.* A MIDI file or a song has far more notes than fit in a question, and on the plan a question sends the earlier conversation as short text, without what was attached to it.

*Decision.*
- **The app reads its own kinds** (`ui/ai/attach.ts`) by what is in them, not by their names, and tells of them as `read_song` tells of the open song. A MIDI file is made a song whose
  instruments have only the names of the sounds it asks for.
- **An overview goes with the question** (`core/ai/attachments.ts`), 40,000 characters for all its files together, **and `read_file` gives the rest**: a track, a clip, or the next piece of a text. The
  same tool reads a file again later, on the plan and after a reload.
- **Each file stands in a tag with a word made up for it**, so that its text cannot end the tag and pass for the user. On the plan it stands outside the tag of guidance.
- **Files are kept in IndexedDB** (`ui/ai/attachmentStore.ts`), in a database of its own: a new store in the samples' database would need a new version of it, which an older tab still open would hold up.
  They are kept as read, without the recordings in a song file, and checked again when read back. Those no longer named in the conversation are forgotten, and Clear forgets all.
- **Recordings are refused** with the reason.

*Consequences.*
- Names are how Claude asks for a file, so no two in a conversation are the same: the second gets a number.
- To use a part of a file, Claude writes its notes out, which costs tokens for long parts.
- A question needs words as well: files alone cannot be sent.

## 75. Pictures and PDF files go as they are, and are kept once

*Context.* Claude can look at a picture or a PDF file itself. With a key, each request holds the whole conversation, pictures and all, and its messages must not change. The conversation is kept in
localStorage, with room for about 1 MB. On the plan, the page's runtime takes pictures beside the newest question only, no PDF files, and nothing but text in the result of a tool.

*Decision.*
- **The messages kept refer to a file by its name**, and its bytes, kept once in IndexedDB, are put in as a request is made (`core/ai/fileBlocks.ts`). Every request then sends the same bytes, so the
  prompt cache holds and Claude still sees the picture later.
- **A picture is drawn again, smaller** (`ui/ai/pictures.ts`): at most 1.2 megapixels and 1568 pixels a side. It costs less, and what the file told beside the picture, such as where it was taken, is gone.
- **If a file is gone** from the browser, the messages start afresh, and a note says so.
- **If the API refuses a question with files**, they are taken out of that one message, which has no answer yet. Left in, they would have every later question refused too.
- **On the plan**, a line over the field says that a picture is seen only with its own question. Guidance with a picture waits, and is asked as the next question of the same run.
- **The artifact declares pictures**, so claude.ai asks everyone who had allowed it once more. Where the runtime does not offer them, attaching one is refused with the reason.

*Consequences.*
- The pictures and PDF files of a conversation are limited to about 18 MB together, as each request sends them all.
- With a key, a long PDF file is read again by each request, though mostly from the cache, until the conversation is summarised.

## 76. A recording is edited in its clip, and its parts play as one where they still meet

*Context.* Recordings could be trimmed but not split, and every cut edge faded to silence over 4 ms. Two parts of one recording that follow each other, as after moving a section, so left a short dip at the joint.

*Decision.*
- **Every edit is in the clip** (`fadeIn`, `fadeOut` and `gain` of `AudioTake`), never in the stored sound. No edit stores a sample, and all can be undone.
- **Where a clip ends and another goes on with the same sound, the two play as one** (`goesOn` in `core/audioClips.ts`): the first plays 4 ms longer and goes while the second comes. Both are the same sound, so the sum is what it was.
  The rule looks at the clips as they are, not at how they came about, so it holds after a split, after sections are moved, and when a part is put back. Their gains may differ, and then go over smoothly.
- **After a jump to the joint** the first part does not play, so the second comes in as at any cut.
- **Fades are in seconds**, at the ends of the clip, not of each round of a repeating one, and follow a quarter of a sine, so that a crossfade stays as loud. A clip too short for both fades plays them shortened, and keeps what was set.
- **How loud a piece is** is worked out as points by a pure function (`gainPoints` in `core/clipFades.ts`), which the player only schedules.
- **One way of cutting** (`core/clipCut.ts`) serves splitting and rearranging, for notes too: a note that sounds across the cut starts again if a beat of it is left, except on drums. A cut end has no fade; the ends the clip had keep theirs.
- **A crossfade is offered where clips are dropped on others**, and in the menu of a recording that overlaps another already. It only sets the two fades. A recording wholly inside another has no end to fade over, and is not offered it.

*Consequences.*
- A split inside a fade changes the fade: the first part is too short for it, and so plays it faster.
- A repeating clip split within a round becomes three clips, as the rest of that round cannot be a part of the repeats after it.
- A crossfade between two copies of the very same sound in step gets up to 3 dB louder in the middle, as equal power is meant for sounds that differ.

## 77. A take over a loop keeps its rounds, told by time, and a clip plays one of them

*Context.* A take from the microphone goes on through every round of a loop, but its clip showed only the first; the others were in the stored sound, out of reach.

*Decision.*
- **One sound, one clip, and which round of it plays** (`AudioTake.rounds`, `core/takeRounds.ts`): how long the first round is, how long each later one, how many there are, and the one chosen. Nothing is stored twice, and choosing changes a number.
- **Where a round begins is kept in seconds**, as the recording runs by the clock, and `at` says where in the clip the round chosen starts. So a round starts at its own first sound after the tempo is changed or the clip is split. `firstSound` works out the beat of the
  recording's own first sound, from which everything else goes on as for any recording.
- **The clip lies over the loop.** What was played before the loop is a clip of its own, without rounds. A first round begun in the middle is silent up to there.
- **The last whole round plays at first**, or the longest if none is whole. Less than a second of a further round is left out of the count, being only the way to the button.
- **Rounds are told only if the song went round one loop all the while.** `MicTake` compares, chunk by chunk, where the song is with where the loop would have it. If the song was moved, or the loop or the tempo changed, the take is as it was before: up to the end of the loop.
- **Parts with different rounds go on into each other** as parts of one round do (decision 76), at the same place of the loop: the change takes 4 ms, without silence between.
- **The menu stays open** while rounds are tried, and all that is tried is one undo step.

*Consequences.*
- *Show the whole recording* shows the whole round in such a clip. All of the sound can still be saved as a file.
- After a change of tempo, a round is longer or shorter than the loop, as any recording is.
- Rounds of notes are not kept: notes recorded over a loop go into one clip, as before.

## 78. A recording fitted to the tempo is stretched ahead of playing, by our own code, and measured by the tempo it was played at

*Context.* Recordings kept their own speed (decision 42), so a drum loop fell out of time as soon as the tempo was another than its own.

*Decision.*
- **`AudioTake.bpm` is the tempo it was played at**, and means that it follows the song's. Without it a recording is as before. All that asks how far into a recording a beat lies uses `paceOf` (`core/audioTime.ts`): the song's tempo, or a steady one of `bpm`. So
  splitting, trimming, rounds, joints and rearranging work on fitted recordings by the rules they had.
- **The sound is stretched whole and ahead** (`core/stretch.ts`), along a map that bends where the tempo changes, and then plays as any buffer: the same in exports, at no cost while playing. It is done in a worker, 0.2 seconds after the tempo was last changed. Until then the
  clip is silent and says *Working…*, as the old speed would be out of time.
- **Our own stretcher, no library.** It copies the sound as it is for as long as it can, and then goes on from a place nearby where the waves are alike. Attacks are found first (`core/onsets.ts`), in three bands, and lie exactly where the map puts them, each once.
  The user compared it with the same music played anew at 80 to 125 % and found it good enough. Signalsmith Stretch would need WebAssembly allowed in the page's policy (decision 46).
- **The user says how many beats the clip holds**, and the app guesses: a tempo in the name wins, or else the whole bars that need the least stretching. *It is in time now* takes the song's tempo there, for what was recorded along with the song.
- **From half to eight times the speed** is what the box, the grips and the assistant offer (`MIN_SPEED`, `MAX_SPEED`). It was double at first; the user would rather have rough sound than a limit when making a recording shorter. Pitch and loudness hold at that speed, but parts of the sound are left out. A later change of the song's tempo may go beyond: it then plays, but sounds worse.
- Nothing is fitted unasked: a dropped file only gets a hint.

*Consequences.*
- A stretched sound takes about 23 MB a minute in stereo. Each engine keeps those its song needs; `FittedTakes` keeps about a minute and a half more for whoever asks next, such as an export.
- In a song whose tempo changes at every bar, each round of a repeating loop is a sound of its own.
- Fitting changes how long a clip is, so it may reach over the next one, as showing the whole recording may.
- The built page starts the worker from a `blob:`, which `worker-src` allows. Where no worker can run, the page does the work itself.

## 79. A backup takes everything as it is stored, and restoring replaces it

*Context.* All that a user makes lives in one browser, which may delete it, and there was no way to take all of it along at once.

*Decision.* A backup (`core/backup.ts`) is a ZIP file with the texts of all `modsynth.*` keys, unread, and the values of the IndexedDB databases, their bytes as files of their own. So a new key needs no change here, and whatever reads a key at start-up, which must
be careful with old and damaged data anyway, is the gate. The file ends in `.nkbackup`, as some browsers unpack a `.zip` when they save it. Restoring replaces all the keys, after asking, and loads the page again, rather than mixing two sets of songs and settings.
Samples are added first, which is what may fail for want of room; none is deleted. If the texts do not fit, the old ones are put back. `SongStore.hold` keeps the song still open from being saved over the restored one as the page goes away.

*Consequences.* Restoring cannot be undone. The app open in another tab may save its own song over the restored one. The API key is stored nowhere (decision 48), so it is in no backup.

## 80. Toolbars stay on one line, and what does not fit is in their ⋯ menu

*Context.* In a small window the toolbars wrapped, on a small phone to six lines, which left little room for the music.

*Decision.*
- **All toolbars and their items are listed in one place** (`core/toolbars.ts`), each item with a rank. `fitItems` (`core/toolbarFit.ts`) shows the pinned ones, then the others by rank until one does not fit. It stops there even if a smaller one would fit, so that items leave in the same order at every width.
- **Things of use only together are one item**, such as Undo and Redo. Items of one group stand close, and an empty space parts the groups. The order cannot be changed.
- **The ⋯ menu holds only what does not fit**, and is there only then. A first version listed everything there, with all the pins; those moved to a tab of Settings, which shows all toolbars at once, also the one of the piano roll while it is closed. A pin in the menu brings an item to the toolbar at once.
- **The menu draws the controls themselves** rather than menu entries for them, so nothing has to be written twice.
- **More than one line only when asked for**: by pinning more than fits, or by *Show all, on several lines*, for each toolbar.
- **Settings stays at the right of ⋯** in the main toolbar, always.

*Consequences.*
- Items without room stay in the page, out of sight, so that their width is known when room comes back. A control must therefore not listen for keys of the whole page.
- The CPU meter measures once more while it is in an open ⋯ menu.
- An id in `TOOLBARS` is what pins are kept by, so it must not change.

## 81. A question can be changed and asked again, in place of all after it

*Context.* A question with a slip in it, or one that led the wrong way, could only be followed by another, with the wrong turn still in what the assistant reads.

*Decision.*
- **The conversation is cut before the question** (`core/ai/editQuestion.ts`) and it is asked anew (`AssistantLoop.resend`), with its files. The messages before it stay as they were sent, so the prompt cache still holds for them. There are no branches to go back to: they would have to fit in `localStorage` too.
- **The song stays as it is.** The user may have changed it since, so taking back the old answer's changes could take theirs too. Undo does it, and the field says so.
- **Entries and messages are matched from their ends**, as the oldest messages are left out after a summary. A question whose message is gone cannot be changed, nor can the passes over a MIDI file, whose words the app wrote.
- **While an answer comes**, only the question it answers can be changed; sending it stops the answer first.
- **Stop takes the place of Send** while an answer runs and nothing is typed, 0.7 seconds after sending, so that a double click on Send does not stop what it sent.

*Consequences.*
- The message of a question must go on starting with `STATE_START`, and no other message may.
- What the replaced answers cost stays in the total. The size of the conversation shows again after the new answer.
- Guidance that an answer has read is part of that answer, and cannot be changed by itself.

## 82. Samples are known by an id only, and are managed in a window of their own

*Context.* Samples could be added but never renamed, sorted or deleted, and tracker modules will bring dozens at once (docs/tracker-plan.md).

*Decision.*
- **All that plays a sample names it by its id**, which never changes: `smp-` and a GUID (`core/sampleId.ts`). Ids from before that are shorter and stay valid, as songs and files name them. Name and category are kept with the sample (`StoredSample`).
- **A category is a name, not an id**, as for instruments and songs, so renaming one writes its samples again. The categories to choose from are those listed and those samples are in, so one that comes with a file is there by itself.
- **A sample in a file that is here already stays as it is**, with the name and category it has here.
- **Every change is a Deed** in the undo history (`ui/samples/sampleEdits.ts`) that keeps the samples as they were, bytes and all. They change at once in memory, and are written to the database one after another. A changed sample is only written if the database still has it, so that a tab does not bring back what another one deleted.
- **What is used can be deleted**, after a question that names the places (`ui/samples/sampleHolders.ts`). The undo history is not such a place: its steps go back in order, so the sample is back before the song that used it.
- **`onSampleSounds`** tells of sounds that came or went. The live engine asks for them again (`Engine.samplesChanged`), so clips and SAMPLER fall silent, or play again, without a change of the song.

*Consequences.*
- A new place that keeps instruments, modules or clips must be added to `sampleHolders`, with a test.
- Files outside the browser cannot be searched. They hold their own samples.
- Deleted samples stay in memory while the undo history has them. After a reload they are gone for good.
- Another tab shows a change only after it is loaded again.

## 83. MULTI plays several samples, and knows a note's pitch before it sounds

*Context.* Instruments of tracker modules have up to 16 samples, each for its own keys, with short loops and with envelopes of many points (docs/tracker-plan.md). SAMPLER plays one sample, at a rate that follows a pitch signal.

*Decision.*
- **`ModuleState.multi` holds the zones and envelopes** (`core/multi.ts`), not knobs: their number varies. Anything that looks for the samples of a module asks `samplesOf`.
- **The first zone in the list that has the note plays it**, so the order matters where zones overlap, and reading a file must not sort them.
- **Which zone plays is decided as the gate comes**, before the pitch signal does. MULTI asks `host.sourceVolts` for the pitch and the start, as ARP does (decision 35), and reads the signal as it is now where nothing upstream can tell. So KEYS (its Mod too), SEQ-3x8, ARP and MULT answer `plannedVolts`.
- **A loop the browser cannot play exactly is written out** (`core/loopSound.ts`): to-and-fro loops, and ones so short that rounding would put them out of tune, become longer forward loops. The sample stays as it is in its file.
- **WAV files are read by our own code** (`core/wavFile.ts`) at the rate they have. The browser would convert them to its own rate, and lose the numbers, the loop and the root note.
- **Envelopes are worked out ahead** (`EnvelopeWalk`) and written to audio parameters piece by piece, as a held loop has no end.
- **Release is the fade.** At its top there is none, which counts only if the volume envelope ends in silence; else the note would never end.
- **A note in a file's name counts before the one written in it**, as many programs write C4 into every file.

*Consequences.*
- The panels of MULTI and SAMPLER show the notes of all voices (`useVoices`), only while they are heard (`core/playPlace.ts`, drawn by `ui/playLines.ts`), in MULTI by the zone they started with (`zoneIndexOf`). A loop that goes round in less than 0.15 s has no place to show, as a line would land anywhere in it at each frame: the whole loop is lit.
- A new module that passes pitches on should answer `plannedVolts`, or the first note after a jump may play the zone of the one before.
- Measured: loops of 32 samples and to-and-fro loops of 17 are in tune to a thousandth of a cent, and eight voices of the example *Choir and kalimba* take about a twentieth of the time there is.

## 84. A tracker file is played through without a sound, and the song is what was heard

*Context.* MOD files hold effects that work tick by tick and on each other: a slide goes on from where a vibrato left the pitch, a volume slide from what the last pattern did (docs/tracker-plan.md).

*Decision.*
- **`playThrough` goes through the module as a tracker does** and notes each change of pitch, volume and place. The song is made of that, so no effect needs a translation, and any mix of them comes out right.
- **A track for each sample.** Notes share one where they can sound together: lanes move all notes of a track, so two that bend, or the same pitch twice, need a second track.
- **Four rows are a beat**, unless the tempo would leave what a song can have (then 8 or 2). A change of speed is a change of tempo, so notes stay on the grid. Long and short rows by turns all through become swing.
- **What makes a note start is in its lanes at its very start**, so the transport jumps to a bend or a volume there (`AT_ONCE`) and glides to all others. This holds for MIDI files too.
- **Tracks are turned down for the limiter.** Samples are often as loud as they can be: at the level of MIDI files the limiter would press them together all the time (measured).
- **Samples are kept only when the song is opened**, as WAV files, and compared byte for byte with those here, so that opening a file again adds none.
- **Half the stereo width** unless the user asks for the original, whose hard left and right tire the ear on headphones.

*Consequences.*
- A new format needs a reader that gives a `TrackerModule`, and any effects of its own in `play.ts`.
- Measured: the pitch is right to 0.1 cent from the first 30 ms of a note, and held notes at full volume are within about 0.2 dB of a plain player of the same ticks. Fast volume slides lag by the 12 ms of the track's strip.

## 85. The assistant changes notes where they are

*Context.* Asked to swap one drum in a clip of 1,114 notes, the assistant gave up: it could read only the first 400, and `setNotes` needs the whole list. Splitting the clip did not help, as each part keeps the notes outside it (decision 76) and those were listed first.

*Decision.*
- **`changeNotes`** (`core/ai/noteOps.ts`) picks notes by pitch and bars, in a clip or a whole track, and changes their pitch, loudness, length or place, or removes them. The list never goes through the model.
- **`read_song` goes on from `notesFrom`**, says how many there are, and counts the pitches of a long clip.
- **Only the notes a clip plays are listed.** Those outside it are counted apart.

*Consequences.*
- Tools' descriptions changed, so docs/ai-eval.md has a new case (54).

## 86. An export is limited after it is mixed, and knobs are in place when the sound starts

*Context.* The first note of every export was wrong for about 100 ms. The browser's compressor, which is the master limiter, opens slowly in a new audio context: a steady note began at 79% of its level. That hid a second fault: knobs glided to their values from those their nodes are made with, so without the first fault the same note began at 107%, and in an instrument's export, which starts sooner, at 187%.

*Decision.*
- **The limiter runs over the finished mix.** An export renders past it (`Engine.bypassLimiter`), and `limited` (`audio/limiter.ts`) plays the mix through a limiter that has had half a second of silence, which is cut off again.
- **Nothing glides at time 0.** `glide` (`audio/glide.ts`), which knobs, track strips and the master volume all use, sets the value at once while the audio clock has not started.

*Why not start later.* CLOCK and sequencers with their own tempo start with the context, so a lead-in there would move them against the song. The second pass has no modules, no pauses and no worklets, so it also works in Firefox, which cannot pause a render. Offline sound is not clipped between the two.

*Consequences.*
- An export holds the mix and the limited sound in memory at once, unless the mix is quiet (decision 188).
- Change the limiter only in `masterLimiter`, so that exports sound as the app does. The mix must start at a whole block of 128 frames, and `LIMITER_DELAY` is still cut off songs.
- Use `glide` for a new parameter that follows a control, and never `setTargetAtTime` by itself.

## 87. An XM file's envelopes stay in MULTI, and its notes tell only the rest

*Context.* Instruments of XM files have several samples, envelopes for volume and pan, a fade once a key is let go, and a vibrato of their own. The player (decision 84) could have written all of that into the lanes, as it does with effects.

*Decision.*
- **Envelopes and the fade go into MULTI**, where they can be seen and changed, and where every new note has them. The player follows them only to know when a note is over.
- **Notes that ring on and notes that are cut off are on tracks of their own.** In a tracker the next note in a channel ends the last one at once; MULTI has one Release for all its notes. A note that dies away by itself ends where it was let go, with the fade as Release. One cut off lasts until then, with its fade written into the volume lane.
- **The instrument's own vibrato is written into the bends**, as MULTI has none.
- **The volume of everything is a line for the master volume**, or part of the tracks' levels if it never changes.
- **`XmChannel` extends `Channel`** (a Template method), and the ways to count pitch are `Periods` (a Strategy), so MOD files play as they did.
- **A sample's own pitch is in its rate.** One no browser can play is moved by whole octaves, with its root note.

*Consequences.*
- Envelopes are counted in ticks but kept in seconds, at the pace most of the song has. The dialog says so when the tempo changes.
- Left out and said: jumping within an envelope (L). An instrument named without a note starts its envelope over with a new note from the same place in the sample.
- The effects follow the published behaviour of FastTracker 2, such as its arpeggio, which goes the other way round. Tests cover them by numbers; no real file has been compared by ear.

## 88. The assistant shapes a tracker file's samples, and replaces none

*Context.* The assistant reads MIDI files and modifies them as they are opened (decisions 69 and 74). A tracker file brings its own sounds, and its notes say only how fast a sample plays: one recorded at E sounds an E where the note says C.

*Decision.*
- **Attached, a tracker file is a song to read,** as a MIDI file is, with the names of the samples for instruments. The assistant is told that samples may sound at another pitch, and how the user gets the song with its own sounds.
- **Modified as it is opened, only the sounds and the mix may change.** With other instruments, or with new parts, it would be out of tune, and the assistant cannot hear that. So the user is not asked how far it may go, and `KeepRule` holds the instruments as it holds those chosen by hand: knobs may be turned and modules added.
- **A pass of its own for the sounds,** without the list of instruments; the pass for the mix is the same.
- **Both dialogs share the choice** (`useImprovement`), and the setting that remembers it.

*Consequences.*
- The system prompt and the tools' descriptions still name only MIDI files, as they are not to change without the eval. What the assistant must know goes with the file itself.
- Not tried with the real model: cases 55 and 56 of docs/ai-eval.md.

## 89. S3M effects are made into those of MOD and XM files

*Context.* S3M files write effects as letters. Most do what an effect of MOD or XM files does, but their values are written another way, and most letters share one memory of the last value.

*Decision.*
- **The reader keeps the letters, and `S3mChannel` makes them into the known effects** as it takes each row, since the memory depends on what was played before. Only what differs is written anew: cuts that keep the volume, a slide to a note of another sample, which keeps the one that sounds, and the finer vibrato.
- **The player reads the effects a channel gives, not the cell,** so jumps, speed and tempo go the same way for all formats. Speed and tempo have effects of their own (`SPEED`, `TEMPO`), as A and T cannot be told apart by their value as F's are.
- **Strikes again (Q, R) and tremor (I, T) are in `Channel`**, shared by XM and S3M.
- **AdLib instruments are left out and counted**, rather than given another sound: no instrument of ours is what the file meant.
- **The order keeps its marks**, as jumps count them.

*Consequences.*
- `TrackerModule.pans` says where channels are. Files without it are as wide as the user chooses (*Original stereo*).
- The loops of a pattern (SBx) are common to all channels, and the first SEx of a row counts.
- Left out without a word: S0x, S9x, SAx and SFx, which Scream Tracker 3 does not do itself or only on old cards. Samples in stereo are played as one.
- The effects follow published descriptions and OpenMPT's notes. Tests cover them by numbers; no real file has been compared by ear.

## 90. Panels show every note a module plays, from what the module itself was told

*Context.* KEYS lit only the keys pressed on it, not the notes its track played. ADSR showed one voice of its four or eight, and lost its place whenever the next note was scheduled before the last one ended, as it is in every song. MULTI showed nothing on its envelopes.

*Decision.*
- **A `NoteModule` writes down the notes it is given**, by who plays them, with their times (`PlayedNotes`, which the transport uses too), and `pitchesNow` tells which keys are down. So it works inside sub-patches, and beside a TRACK IN, which takes the track's notes instead.
- **Notes beyond the keys on show light that end of the keyboard.** The keyboard does not move by itself, as Octave also says what the computer's keys play.
- **ADSR's curve is a class of its own** (`audio/adsrCurve.ts`) that keeps every stretch scheduled until its time has passed.
- **A dot for each voice**, read with `useVoices`. In MULTI a dot rides the envelope as it is drawn now, at the time the note has reached.

*Consequences.*
- A panel that shows what a module does must use `useVoices`: `useAudio` gives the first voice only.

## 91. Sounds are analysed by one set of rules, drawn by one window

*Context.* There was no way to see a sound: only its wave, or its loudness. The plan is [analysis-plan.md](analysis-plan.md).

*Decision.*
- **`core/analysis/` works everything out**: the FFT, the spectrogram, the pitch, and the facts of a sound (`soundFacts`). The window, the assistant and *Find the notes* all read those, so that they never disagree. No library was needed.
- **Pitch goes up in octaves**, three rows to a semitone (`scale.ts`). Low notes are read through a long window and high ones through a short one, and rows between are mixed, as no single window tells both a bass note and a hi-hat's time.
- **A note is told with how sure it is.** It is found by comparing the sound with itself moved in time, not from the highest peak, which is often an overtone. Nothing is retuned without being asked, and a sound without a clear note is left as it is.
- **The work is done in a worker** (`audio/soundAnalysis.ts`), or on the page where none can run. What it shares with the stretcher is `audio/workerRunner.ts`.
- **Bars of the song are rendered first**, as `renderSong` does; a track can be shown with the rest of the mix over it. Blue is where the other is at least as loud.
- **Nothing measured is saved.** It is kept while the page is open, and is quick to work out again: about 4 s for five minutes of sound.

*Consequences.*
- A new thing to measure goes in `soundFacts`, with a test on a sound made for it.
- The attack is that of the first hit, as a loop is often loudest later.

## 92. The assistant analyses sound by numbers, not by pictures

*Context.* Claude cannot hear. It judged the samples of a tracker file by their names and where they play, which often say nothing.

*Decision.*
- **One tool, `analyze_sound`**, for up to eight samples, or for a track against another or the rest of the mix. It gives numbers and short words, about 1,500 characters a sample, and says that they are not hearing.
- **No picture.** Numbers are more exact, work with a key and on the plan alike, and stay in the conversation. Phase 6 of the plan is there if the eval shows a need.
- **A track covers another in an octave** when that octave matters to it (within 12 dB of its loudest) and the other is at least about as loud there. These are averages over the bars, and the answer says so: sounds that take turns cover nothing.
- **Tracks are rendered without the limiter** (`trueSound` in `ai/songMeasurer.ts`), as for `measure_song`, so that the limiter does not hide what is too loud.
- **The pass on a tracker file's sounds is told a line about each sample** (`sampleLine`), up to 48. If they cannot be read, the pass goes on without.

*Consequences.*
- The tool stands last in `TOOLS`: where the plan allows fewer tools, it is the one left out.

## 93. SPECTRUM is a module of its own

*Context.* SCOPE stands small beside voices, while a spectrum needs width.

*Decision.*
- **SPECTRUM only listens**, and passes its input on. It reads two `AnalyserNode`s, a long and a short one, joined around 500 Hz (`ui/analysis/liveSpectrum.ts`), with the scale and colours of the Analyse window. 0 dB is a signal of ±5 V.
- **The spectrogram runs by the clock of the sound**, so it stands still while the sound is paused, however often the page draws.

## 94. The assistant can choose, map and tune samples

*Context.* It could turn only the knobs of SAMPLER and MULTI: having found that a sample is flat, it could not tune it.

*Decision.*
- **Four operations** in `edit_instrument` (`core/ai/sampleOps.ts`): `setSample`, `addZone`, `changeZone` and `removeZone`, over the same rules as the panel's own (`core/multi.ts`). They name samples that are in the browser. None makes, changes or deletes a sample.
- **`read_instrument` shows the samples a module plays**, by id and name, and `list_saved` lists them by category.
- **A track that keeps its sound keeps its samples** when a tracker file is modified (`KeepRule`): it may retune them, but not swap or take them out.

## 95. Samples are heard through the song's output

*Context.* The samples window, *Sample properties*, the Analyse window and the tracker dialog each opened an audio output of their own and closed it again. Once they played without a sound while the song could be heard. The delay watch and *Restart audio now* (records 3 and 4) only care for the song's output, so nothing noticed or repaired theirs. The cause was not found: it could not be made to happen again.

*Decision.*
- **`SamplePreview` plays through `engine.liveOutput()`**, straight to the speakers, past the master volume and the limiter. It gets it from `LiveOutputContext`, asked for at each press, as a restart replaces it.
- **Only while the app's sound is paused** does it open an output of its own, as the song's is held then.

*Consequences.*
- Whatever keeps or brings back the song's sound does so for samples too.
- A restart ends what plays, which the preview learns from the state of the output.

## 96. The engine knows nothing of the UI

*Context.* The rules and the sound never used the UI, but each module's file held both its sound and its panel. So whatever asked the registry about a module, as nearly all rules do, brought in React and some fifty files of `ui/`. The assistant's tools may one day also be offered by a program without a page, an MCP server run by Node.

*Decision.*
- **A module is two files:** `modules/<type>.ts` with its definition, documentation and sound, and `ui/panels/<type>.tsx` with its panel. `ModuleSpec` has no panel; `panelOf` (`ui/panels/index.ts`) gives it by type. Modules from libraries share one, `scripted.tsx`.
- **The assistant's tools that need no page are in `ai/`.** What they need of their surroundings is given to them: the song and its transactions (`EditSource`), rendering (`MeasureParts`), and where things are kept (`Kept`), which is this browser's storage in the app (`ui/ai/browserKept.ts`).
- **`tests/layers.test.ts` keeps it so:** nothing outside `ui/`, `App.tsx` and `main.tsx` may import React or the UI, not even a type.

*Consequences.*
- A new module takes a second file and a second list. The type check reports a panel that is missing.
- Reading, editing and looking up work in plain Node. Rendering sound there does not yet: it needs Web Audio, and samples are still kept in IndexedDB. Song files are still read and written in `ui/songLibrary.ts`, which a server would need moved too.

## 97. Tests share what they load

*Context.* The tests took 20 s. Most of that was not testing: each of the 199 files loaded the app's code for itself. One file, on analysing sound, ran on long after the others. Every preset had four tests of its own, and every song and module several.

*Decision.*
- **Two groups** (`vitest.config.ts`). Files that only call pure functions run in threads that keep what they loaded; files that touch globals, storage, settings or the module registry run in processes of their own. A file's words decide, so nobody has to list it.
- **One test for a rule over all presets or modules**, with the name of the one at fault in the message.
- **Sounds no longer than the check needs**, and no real waiting.

*Consequences.*
- The tests take half as long, and nothing they ran before is left out: the code covered is the same.
- A test in the shared group that leaves something behind could disturb another. If one fails only among others, look there first: `npx vitest run --sequence.shuffle.files` mixes the order. Add a word to `ALONE` if a new kind of shared thing appears.
- Vitest sets isolation for a kind of worker, not for a group, which is why the groups use different kinds.

*Later (2026-12-28).* With 306 files the tests took 17 s again, and now take about 12.
- **One configuration instead of a workspace of two,** as each project of a workspace read and translated all the code for itself.
- **Files that only stub globals share code too.** `tests/tidyUp.ts` puts the global object back and stops intervals after each file, so only files that change what the app's code itself remembers run alone: 23 instead of 52.
- **The slowest tests try fewer cases of the same kind,** as five tones instead of eight for the picture of a sound, and shorter sounds. Each still has a case for every branch it was there for.
- **`npm run test:changed` runs what a change can break,** found by following imports from the changed files to the tests (`tools/tests/affected.ts`). This was chosen over groups by subject, which somebody has to keep up and which miss what a change breaks elsewhere. Vitest's own `--changed` stops at our imports of Markdown files. Half of the files of `src/` reach four tests or fewer, but `core/song.ts` or `core/patch.ts` reach some 200, as nearly everything uses them.
- **Tests that read files instead of importing them are listed in `READS`** there: add a new one. All tests still run in `npm run check` and before the page is published.

## 98. More ways to write notes are views of the same notes

**Decision.** The piano roll got a velocity strip, step input, a drum view and chord stamps. None of them keeps anything of its own in the song: all
change the notes of the clip through `useNotes`, and settings remember which are on.

**Why.** A step sequencer beside the piano roll, with its own pattern, would have needed its own undo, recording, looping, export and place in files, and
the two would drift apart. As a view, a beat drawn in cells can be recorded over, quantized and given velocities like anything else.

- **A hit belongs to the cell it starts in**, also when it was played off the grid, and is drawn where it is. So the drum view hides nothing, and a click
  on such a cell takes the hit out instead of doubling it. A hit is drawn as long as the grid, as a drum rings the same however long its note is.
- **What is recorded while the drum view is open snaps by its *Snap*** (`recordedSnap` in `core/recording.ts`), as a grid of cells promises. With piano keys only *Record snap* over the tracks counts, which is off at first (it was called *Quantize*, as is the button that moves notes already there): there, Snap is for writing, and moving what was played would spoil its feel.
- **A drum played by hand gets a row, and is scrolled to if out of sight.** Otherwise a drum was heard with nothing lit, as only the common ones and
  those in the clips had rows. The rows in sight stay in place as one is added.
- **Drums keep their row while the roll is open.** Otherwise, taking out the last hit of a rare drum would move all rows under the pointer.
- **Step input counts what was held once all keys are up**, so a chord need not be pressed at one instant, and → can lengthen it meanwhile. It listens to
  `engine.held`, which hears every keyboard there is. While something is recorded it writes nothing, as the recording does.
- **A place in step input is rounded to 1e-9 of a beat**, finer than the slack of comparisons (1e-6): rounding a third of a beat to 1e-6 at each step
  drifted, and left room for one more step past the end of the clip.
- **Velocity is no lane.** A lane holds points in time (decision 27) and velocity belongs to a note, so `RollLane` adds it only to what the strip can show.
- **Sheet music and typing notes as text were left out**: much work, for little that these do not do.

## 99. A melody is found by the likeliest course, and written by an operation

**Decision.** `melodyOf` follows the pitch of one voice through a recording and cuts it into notes. The assistant is told them by `analyze_sound`, and
writes them with `addMelody`; the menu of a recording does the same without the assistant.

**Why.** The analysis looked for one note in a whole sound, so for any melody the assistant could only say that there was no clear note.

- **Three choices are made over the whole, not moment by moment** (Viterbi's way): which pitch is sung at each moment, which note that belongs to, and
  which beat the note falls on. Looked at one by one, noise adds notes, vibrato and slides split them, and one late note shifts all after it. In the tests' hummed
  tune with rumble and noise, this found all notes where a simple follower lost some and added many.
- **What lies below 75 Hz is left out**, as rumble and hum there are often louder than the voice. So a bass line below about D2 is not followed.
- **A slide is not made of notes.** The first real recording was of calls that swoop over almost three octaves. Its pitch was followed well, but each swoop was
  cut into several notes, and a tuning was worked out of what only slid past. Now a moment where the pitch moves faster than 25 semitones a second, which vibrato
  does not, hardly counts for any note: the notes are where the voice holds or turns. The tuning is that of the notes held, and none if they do not agree on one.
- **The octave is weighed before the choices of a moment are cut to six.** A high note repeats up to 17 times within a look, and the clearest repeats need not
  include the first, so its true octave could be missing from the choice. This also ended the extra notes of a high voice in strong noise.
- **Breath is told from notes by what is sung around it.** In a take of a low voice, the breath after a *k* or a *t* rang in the mouth near 1500 Hz and became
  notes three octaves above the tune. By itself such a moment looks like a high voice in a noisy room. So a note is left out only where it is unclear and more than
  an octave above or below all that is clear, and only if most of the melody is clear.
- **What the numbers cannot say is told in words.** The assistant took the leaps for mistakes and the made-up tuning for bad singing. `melodyFacts` now
  says when the voice mostly slides and when it goes far, so that the notes are a sketch, and the octaves those heard.
- **One voice only.** Chords and mixes would need a trained model, which is far larger than the app.
- **The assistant names the sample, not the notes.** Copying a hundred notes costs tokens and invites slips. `addMelody` takes what the analysis kept
  (`SoundAnalysis.melodyKnown`), as edits run at once and cannot wait for a worker; if nothing is kept, as after a reload, it says to analyse first.
- **The tempo is a guess**, and half or double it fits as well, so the operation can be given one.
- **The menu writes notes where they are heard, on no grid**, so that they can be checked against the recording. Quantizing would go by the song's beats, which are
  not the singer's.
- **Notes that are not sure are marked**, and the assistant is told to pass that on, and never to make up a melody as the user's.

## 100. A frozen track is a recording kept true to its instrument

**Decision.** `Track.frozen` is only a wish. Whatever the instrument would play is recorded in the background (`audio/frozenTracks.ts`), and plays in place of it
(`audio/frozenPlayer.ts`) for as long as nothing it depends on has changed. When something has, the instrument plays until the new recording is ready.

**Why.** Heavy songs crackle, and what a track plays along the song rarely changes while others are worked on.

- **Nothing is locked.** Other programs refuse changes to a frozen track. Here changes come from many places (the hand, Undo, the assistant, the tempo, the
  chords, moved sections), and each would have to know. Instead a key made of everything heard (`frozenNeed`) names the recording, so a wrong one is never found.
- **Recorded before the channel strip and without the limiter.** Volume, pan, sends, mute, solo and their lines work on, and changing them records nothing. So do
  recordings on the track, which cost next to nothing as they are. In three example songs the frozen sound differs from the live one by about −110 dB of its level.
- **From the first beat to the end of the whole song, and 10 seconds on**, since sequencers and drones play where the track has no clips. Making the song longer
  therefore records its frozen tracks again.
- **The transport says where the song is at every stretch**, and the player starts anew only where it is elsewhere. Loops, jumps, hold-ups and a recording that
  becomes ready in the middle are then all the same case. What rings when a loop goes round is cut short, which it is not live.
- **Played by hand, the instrument is needed.** So a frozen track plays live while it is armed or its notes are open. Otherwise its panels are still, and a line over
  the rack says so.
- **What cannot be recorded ahead is refused**: effect tracks, tracks at their own tempo, INPUT and LOOPER.
- **Chance is settled.** An instrument with random parts plays the same every time while it is frozen.
- **Exports, measurements and stems use the instruments**, never the recordings.
- **Rests are left out, and one side is kept of two that are the same**, as three minutes of stereo take 69 MB. At most 900 MB are held in memory and 1 GB in IndexedDB,
  where a reload finds them again. A new version of the app records them anew, and backups leave them out.

## 101. Humanize changes the notes, not how they play

**Decision.** Humanize (`core/humanize.ts`) writes small random changes of start and velocity into the notes, as one undo step that its menu keeps adjusting. It is not a setting that
varies them as they play, as swing is.

**Why.** What is seen is then what is heard, exported and frozen, the same every time, and one hit that came out badly can be moved back by hand.

- **Always from how the notes were.** The menu keeps them as they were when it opened, so turning a slider replaces the last change and never adds to it. The random numbers come from a
  seed, so that a slider makes the same changes larger or smaller, and only *Try again* makes others.
- **What starts together stays nearly together.** Three quarters of a move is shared by a chord or a hit of several drums, or they would sound broken.
- **No new gaps or overlaps.** A note that lasted until the next one still does, as instruments with one voice play joined notes differently from separate ones.
- **Time is asked for in milliseconds**, as that is what the ear judges, and turned into beats by the tempo at the clip.
- **The first beat of a clip can only come late**, as a clip plays nothing before its start.
- **The repeats of a clip are written out** (`core/writtenOut.ts`), as the same small mistakes in every round sound like a machine too. The clip plays as before until its notes are varied, and made longer it repeats all
  of what is written. A clip of very many notes goes on repeating. An eval showed the need: the assistant wrote the rounds out by hand, and added a fill while at it, which its description now tells it not to.
- **The assistant's operation adds to what is there**, as it has no menu to keep the notes as they were, so its description says to use it once (decision 103).

## 102. A group is a track

**Decision.** A group of tracks is a track (`isGroup`) that the sound of others (`group`) goes through on its way out. Its instrument is RETURN into AUDIO, and stands for the group's effects.

**Why.** Volume, pan, mute, solo, meters, sends, lines, the mixer, copies and share links then work for groups as they do for tracks, and effects are patched as in any instrument.

- **Without RETURN the sound goes straight to the group's volume**, so choosing another instrument for a group, or emptying it, never silences its tracks.
- **Its tracks stand right after it**, and there are no groups in groups. A track is put in or taken out by where it is dropped. Dropped right behind the last of a group it stays out, unless it
  came from there; the keys and the menu can put it last.
- **A track dropped right on another is grouped with it** (`groupOnto`), while its row all but covers the other's; between two it only moves. Rows therefore wait to make way until the dragged one is past
  them (`landingPlace`), where before they did half a row earlier. A group dragged onto a track only moves, as it is far more often on its way past.
- **Behind the last of its own group a track stays in, and a third of a row further down it is out**, as both are the same place in the list. Its empty place shows which by the group's band.
- **It changes nothing by being there.** *Canon in D* with all its players in a group differs from it without by −147 dB of its level.
- **What its tracks send themselves is not turned down with the group**, as sends leave before it. For a hall that follows the group's volume, send from the group instead.
- **Switching a group off switches its tracks off**, as they would have nowhere to go, and muting it mutes them before their sends, so that no echo of them is left.
- **Solo reaches both ways**: a soloed group is heard with all its tracks, and a soloed track through its group.
- **A group sends only to effect tracks that are in no group.** Otherwise the sound of one group could reach another and come back, and browsers silence such a circle.
- **Stems are of the tracks, each through its group.** A compressor on the group then hears only that one track, so the stems together are not exactly the mix.
- **Deleting a group deletes its tracks**, as they may be folded out of sight and are what is deleted; Undo brings all back, and *Dissolve* keeps them.
- **Whether a group is folded is not part of the song**: it is kept with the settings, as folded lines are, and makes no undo step.

## 103. The assistant groups, humanizes and freezes by operations of edit_song

**Decision.** `groupTracks`, `setGroup` and `ungroup` (`core/ai/groupOps.ts`), `humanize` (`core/ai/noteOps.ts`) and `freeze` are operations of `edit_song`, described in its text, not tools of their own.

**Why.** They are parts of larger changes ("group the drums and compress them"), which one call then makes whole or not at all (decision 49).

- **A group is mixed, sent and given lines and effects by the operations tracks have**, as it is a track (decision 102). Only what makes and unmakes one is new.
- **Humanize picks notes as `changeNotes` does**, by pitch and bars, so that only the hi-hats can be loosened.
- **`measure_song` leaves frozen tracks out of the load**, or freezing one would seem not to have helped.
- **While a MIDI file is improved** groups may be added where only effect tracks could, but not muted, switched off or turned down to nothing. Humanizing is refused at the levels that keep the notes.
- **A test checks that every operation is in the description**, as one that is not told of is never used.

## 104. A clip keeps the takes that lie under it, and parts of them are picked by cutting it

*Decision 225 gives clips of notes takes as well.*

**Decision.** Recordings laid over each other become one clip that plays one of them and keeps the others (`AudioTake.spares`, `core/takeChoices.ts`). Together with the rounds of a loop (decision 77) these are its *takes*. Rows under the track
show them, and a drag along one picks it for that stretch (`core/takePicking.ts`), which cuts the clip and has the piece play another take.

**Why.** What plays stays a list of plain clips. So the player, exports, fades, stems and rearranging need to know nothing of takes, and every piece can be moved, split and faded as before.

- **A take under the one that plays is told by how far from it it begins**, in beats. Trimming, splitting and copying change only `at`, and the others go along.
- **Recording over a recording makes takes**, where before both played at once. The new one is cut where those below begin or end, so that a piece has the same takes from end to end, and what lies beside it stays. To hear two together, record them on two tracks.
- **A dropped or moved recording asks first**, as any clip that lands on another does: *Play one recording at a time* is the first of the answers (decision 223).
- **Pieces that play the same take again become one**, where they touch the stretch picked, or a clip would fall into ever smaller parts.
- **Takes go on into each other over 4 ms**, as rounds do. A longer crossfade can still be set by hand where two clips overlap.
- **The number of a take is its place in the clip, from the oldest.** The rows go by the recording instead (decision 224).
- **Volume belongs to a take, fades to the clip.** Fitting to the tempo changes the take that plays only.
- **All takes of a clip count as used**: they are in song files and loaded with the song, and deleting their sample asks. *Delete the other takes* lets go of them.
- **Repeating clips are written out round by round where they are stacked** (decision 223). One with rounds of its own changes its take as a whole.
- **Notes have no takes**: notes recorded over a loop still add up in one clip.
- **The assistant picks takes by bars and number** (`pickTake`, `stackTakes` and `keepTake` in `core/ai/takeOps.ts`), as it cannot drag, and is told to go by the user's words, since it cannot hear which take is best.

## 105. A service worker keeps a copy of the app, and the network comes first

**Decision.** The build has a service worker, `sw.js` (`src/worker/`, built by `tools/offline.ts`), which keeps the page and its fonts for opening the app without a network, and a manifest, so that browsers can install it. A page asked for comes from the
network, and from the copy only if the network fails, takes over 4 seconds to begin, or its server is out of order.

**Why.** The app needs no server once loaded, but it could not be opened without a network, and its songs were out of reach there.

- **Not the copy first**, which is common and opens faster: everybody would then see a new version only at the second visit, or need a question about it. The whole app is one file, so a page and a worker of different versions never have to fit together.
- **It touches only the page and the fonts.** Every other request, the assistant's with its key among them, goes past it.
- **All letters of the fonts are kept** at the first visit, as a page asks only for those it shows. Without the fonts the app still opens, in others.
- **Only the page itself is kept**: not an error, nor the sign-in page of a hotel's network.
- **Not on plain `localhost`.** With the preview stopped, an old build would open as if it were the new one. Other names of this computer, as `app.localhost`, have it.
- **Not in the claude.ai artifact**, which can have no service worker (`HAS_WORKER` in `buildInfo.ts`).
- **The policy allows workers from the app's own site** (`worker-src 'self'`), as a browser takes a service worker only from a file. Decision 1 stands: the page is one file and works without the others.
- **Installing is offered in Settings only.** An installed app asks the browser to keep its songs when room runs out (`navigator.storage.persist`).

## 106. VOCODER is a row of filters, not a spectrum taken apart

**Decision.** VOCODER (`audio/vocoderDsp.ts`) splits the voice and the carrier into the same 4 to 24 bands with band-pass filters, three in a row for each, and plays each band of the carrier as loud as that band of the voice.

**Why.** It answers at once, sounds like the machines of the records, and its knobs are what one hears. A vocoder that works on whole spectra (FFT) is late by the length of its window, which a singer hears.

- **Three filters in a row** for each band. With two, a voice in one band opened its neighbours too, and vowels ran into each other. It takes about 0.9% of the sound's time with 16 bands, against 0.5% with two.
- **One voice, also for chords.** It comes after the mix of the voices, as an effect does, so it is never computed eight times over.
- **Consonants are the top of the voice itself**, passed through, as few carriers have anything up there.
- **Without a carrier it whispers**: noise takes its place, so that the module does something from the first cable on.
- **Higher bands are raised**, as voices and synths are both weaker there and are multiplied.

## 107. The bar length changes along the song by a list, and a change starts a bar

**Decision.** `Song.beatsPerBar` is the bar length at the start and `Song.meters` the changes after it, as `bpm` and `tempos` are. `core/bars.ts` alone says where bars are. A change starts a new bar wherever it lies, so the bar before it may be cut short.

**Why.** A song without changes stays as it was, in files, links and code, and older songs need nothing done to them. MIDI files keep their changes in the same way.

- **By beat, not by bar number.** Notes, clips and chords have their places in beats. Changing the length of early bars then moves no later change away from its music, though it may cut a bar short before it.
- **Notes never move.** Only the lines do, as with the length of all bars before. To put a bar of another length in, insert a bar and then change it.
- **A change that makes no difference is dropped** (`tidyMeters`): the same length again, where a bar starts anyway.
- **Every grid starts afresh at a change** (`Grid` in `core/timeline.ts`). After a bar of 7/8, beats and triplets would otherwise lie off the bar lines.
- **Rearranging takes the bar lengths along**, as it does tempo changes. Empty bars put in are as long as the bar before them.
- **The assistant names bars, never beats** (`barLength`, with `bars` for only so many), so one bar of 2/4 is one operation.
- **MIDI files keep the first length wherever it says so**: before it the bars are 4/4, as the format has it.

## 108. ROOM works out the echoes of a room, and does not play recorded ones

**Decision.** ROOM (`audio/roomDsp.ts`) finds its first echoes by mirroring two sound sources in the walls of a box-shaped room, and makes the tail with eight delay lines that feed each other (a feedback delay network). It stands beside PLATE.

**Why.** PLATE is dense from the first moment and says nothing of a place. The first echoes, and when they come, tell the ear how large a room is.

- **Not recorded rooms (convolution).** Those would be files to carry in a page of one file, each with a license, and could not be made larger with a knob. They also cost far more on a phone.
- **Decay is in seconds**, the time to fall by 60 dB, as rooms are described. Each line loses what its length asks for, so the time holds for every size; a test measures it.
- **The tail is equally loud whatever its length**, so that turning Decay does not change the mix.
- **Distance moves the sources** in the plan, which changes both when the echoes come and how loud they are, and brings up the tail.
- **A new size fades in** over 40 ms for the echoes, whose places jump, while the lines of the tail glide.
- **It takes less computing than PLATE**: about 1.4% of the sound's time against 2.3%, measured side by side.

## 109. Punch-in recording uses the part marked for the loop

**Decision.** With *Punch in* on, a recording keeps to the part marked for the loop, whether the loop is on or not. The song starts two bars before the part and goes on after it. The first notes played take the place of the track's notes there.

**Why.** One strip to mark a part on is easier to learn than two, and the part to repair is mostly the part one has been listening to in a loop.

- **It starts two bars before, not at the playhead**, which often rests at the start of the song: a part near the end would take minutes to reach. A song that already plays towards the part plays on, for a longer run-up.
- **Notes are replaced, and only once some are played**, so a missed attempt loses nothing. Adding to what is there is what recording with the loop does, and the later rounds of a loop still do that here.
- **What the track had there is silent while it is recorded** (`Recording.heard`): one cannot sing against one's own old take. The song itself is not changed for it, so nothing needs to be put back, and Undo knows nothing of it.
- **With knobs recorded too, the old notes are heard** until new ones are played, as the user may only want to move a knob.
- **Recordings from the microphone become takes** (decision 104), so the old one is never lost.
- **A note up to half a grid step early counts** for the part's first beat, or 0.1 beat without a grid. Anything earlier was played along to the bars before.
- **The bars before the part are the count-in.** Only a part that starts with the song is counted in.
- **A setting, not part of the song**, as is what else a recording takes along.

## 110. Changes of the key are kept beside the key the song starts in

**Decision.** `Song.keys` holds the changes of key, each on a bar line, and `Song.key` stays the key at the start. Whatever goes by the key asks `keyAt` for that of its place.

**Why.** It is how tempo and bar length already change, so moving, copying and deleting bars, the marks on the ruler and the menus work alike. Songs from before need no change.

- **Setting a key moves no notes**, as in decision 57. *Transpose bars …* is a separate entry, which moves notes, chords and key of a stretch together. Clips that reach over its ends are split there, as a clip half of which moved could not be told apart from a mistake.
- **A song may start without a key and get one later**, but a change to "no key" does not exist: what would be marked there is nothing, and no file or notation says it.
- **A clip that follows the chords remembers the key it was written in** (`Follow.key`). Its other notes move by steps of the key, which can only be counted within one key; into another they go as far as the root of the chord does, and to the nearest note of the key there.
- **MIDI files hold every change of key.** A first one after the first bar no longer counts from the start.

## 111. Linked clips each hold their contents, and are brought in line after a change

**Decision.** Clips with the same `Clip.link` play the same. Each still holds its own notes, lanes, repeat and following, and `keepLinks` compares the song before and after every change, and gives what changed in one to the others.

**Why.** The other way, a shared list of patterns that clips point to, would have to be known by everything that plays, draws, records, exports, cuts or edits a clip. Here none of that knows of links, and a new way of editing keeps them without doing anything for it.

- **It costs little**: a song without links is left at once, and arrays that are the same object need no comparing.
- **Place and length are each clip's own**, so that the last round of a riff can be cut short.
- **Trimming the start unlinks**, as the notes then start elsewhere in the clip, and the others would shift. So does a split for the part after it.
- **Plain copies are linked to each other, not to what they were copied from.** Whoever copies a verse of linked bars to write a second one wants its bars alike, and the first verse left alone.
- **Following the chords ends for each as it is heard.** Linked clips over other chords are heard with other notes, so writing those of one into all would change the others. Those heard alike stop together and stay linked; the rest are parted from them and go on following (`stopped` in `core/followClips.ts`).
- **When several linked clips change differently at once**, as by humanizing them all, the first one wins.
- **A clip left alone loses its link**, so that a mark always means that there are others.
- **Recordings are not linked.** Copies of one already play the same sample, and there is nothing in it to edit.

## 112. A controller shows what happens only when the user asks for it

**Decision.** With `settings.midiShow`, the display of a known controller names the track and what its knobs move, and its pads light up by the drums they play. It is off until switched on in Settings.

**Why.** The messages are of the maker's own kind (SysEx), for which the browser asks a stronger permission, as they could also change a device for good. Nobody should meet that question for plugging in a keyboard.

- **At start, full access is used only if it shows no question.** Otherwise the app takes plain access, and the switch in Settings shows as off until it is pressed again.
- **Each message is sent for both modes of the MiniLab.** It takes only those of the mode it is in, and does not say which that is.
- **Only what is temporary is sent**: nothing that writes a preset. The lamps used keep their colour when the bank changes, until the device is unplugged, so switching the option off leaves them lit.
- **The MiniLab gives a pad its own colour back when it is struck** (seen on the user's unit), so all are sent again shortly after (`MidiDevice.relights`). The same when Shift is let go, as the mode may have changed.
- **A pad struck is named by its drum** on the display (by its note, where it plays no drum kit), and once more shortly after, with the lights, in case the device writes its own *Pad 1* later than that. Pads that launch are told of by what starts.
- **What was moved or struck shows for two seconds**, and then the track again (`ControllerScreen.rest`), so that the display always tells where you are.
- **Pads flash by when a note starts** (`PlayedNotes.struck`), not by how long it is: drum notes are often too short to see, or run into each other.

## 113. The original of an instrument is found by names and dates, not remembered

**Decision.** *Reload instrument*, and the orange marks on knobs, compare a track's instrument with its original: the copy in the saved or example song of this name, or the instrument of this name saved in the browser, whichever was saved last, and else the built-in one. Nothing of this is kept in the song.

**Why.** Songs and instruments are saved and known by their names everywhere else (Ctrl+S, the menus). The song's copy goes first because it may differ on purpose: the example songs bypass the reverbs of their instruments. But one who saves an instrument by itself after the song means that one.

- **An instrument loaded since has other module ids** than the song's copy, by which `originalInSong` knows that it is not the same any more. So Reload keeps the ids of the song's copy, and gives new ones to an original from anywhere else.
- **Lines stay as they are**, as they belong to the song (decision 36).
- **What is saved is read once** for each change of it (`useSavedVersion`), as the marks are worked out at every turn of a knob.

## 114. Ducking between tracks listens to a track before its volume

**Decision.** A track can duck under another (`Track.duck`). Its strip has a gain between volume and pan, moved by a small processor that listens to all that the other track plays, before that one's volume, pan and own ducking. Only a track that plays by itself can be listened to, not a group or an effect track.

**Why.** COMP has a Sidechain jack, but cables do not leave an instrument, and drums have a track of their own in most songs.

- **Sound cannot go round in a circle.** Web Audio silences a loop of nodes without a delay. What a track plays before its strip depends on no other track, so two may even duck under each other. A group's sound comes from its tracks, one of which may be the one that ducks: hence no groups.
- **Before the volume**, so that mixing the drums does not change how much the bass ducks, and a track turned down to nothing can be used for its beat alone. Mute and off stop it, as those say that the track is not to be there. A solo does not, so that a soloed bass sounds as in the mix.
- **There is no threshold**: from −36 to −18 dB the ducking grows to its depth. A kick at its usual level is far over that, and a soft one ducks less.
- **"Low sounds only" is a filter at 80 Hz**, not the kick drum's own output: it works the same for KIT, drums made of modules, recordings and frozen tracks. A tom or a bass on the same track counts too.
- **A stem or a track by itself takes the other along** with its volume at 0 (`asDuckSource`), as otherwise it would not duck. Freezing records the instrument only, so it knows nothing of all this.
- **Both tracks show it.** `ducksOf` tells the heads and the mixer who ducks under whom, and the ↓ slider is lit by `engine.ducked`, read from what the processor sends to the gain, so that it shows what is heard.

## 115. The grid of clips to launch is part of the song, in its own fields

**Decision.** A song has scenes (`Song.scenes`), and a track a clip for each (`Track.slots`, by the id of the scene). They are clips as on the timeline, always from beat 0. The timeline does not know of them, nor they of it.

**Why.** Lying on the timeline after the song's end, or being marks on its clips, would have made every rule about the song's length, export and sections ask whether a clip is a real one.

- **Whatever walks the clips of a track asks `allClips` or `mapClips`** (`core/slots.ts`) if it is about what the song holds (samples, links, transposing, copying), and `track.clips` if it is about what plays along the song.
- **A clip repeats at its own length.** `asSlot` makes that so when one comes from the timeline, and `slotLength` when it is made longer.
- **Scenes from sections** take each track's clips there as one clip, with its repeats written out only where they must be. Of recordings a track plays only one at a time, so the others are told as lost.

## 116. What is launched is not in the song, and a press is always in time

**Decision.** Which clips play is kept by `Launcher` (`audio/launcher.ts`), as the transport keeps whether the song plays. It is never saved nor undone. A press waits for the next bar, and one up to 0.1 seconds late still counts for the bar just begun.

**Why.** Launching is playing, not editing: Undo should take back the last edit, not the last press.

- **The song goes on underneath.** The playhead, chords and tempo move along the timeline, and tracks that were not launched play it. So a launched clip is in time with the rest, and can go back to it at any bar.
- **It goes on past the end of the song**, and through its loop, as long as something is launched.
- **The knobs of a launched track rest** at their own values: its lines were drawn for the timeline.
- **Tracks are not played from their frozen recordings** while the grid shows or something is launched. A recording has only the timeline, and building an instrument takes longer than a press may wait.

## 117. Editors work on a clip of the grid in a song of its own

**Decision.** The piano roll, Humanize, fitting to the tempo, recording and the assistant's operations get `slotSong(s, clipId)`: the song with nothing but that clip, at beat 0. `changeInSlot` takes over what became of it.

**Why.** Each of them finds clips and places by the timeline. Teaching each about the grid would be a second way through all their rules.

- **It has no chords, sections or changes of tempo and bars**, as a clip of the grid plays over any of them. One that follows the chords is shown as it was written.
- **Nothing but the clip comes back.** An operation that makes more clips, as splitting does, is not offered there.

## 118. A performance becomes ordinary clips

**Decision.** `Launcher` remembers what was launched and when. *Put into the song…* makes clips on the timeline of it (`performed` in `core/performed.ts`), after the last bar or in place, that sound as it did.

**Why.** Playing the grid is a way to find the form of a song. The result has to be a song that can be edited and exported like any other, not a recording of button presses.

- **The clips are those of the grid now**, not as they were when played, so a wrong note mended since stays mended.
- **After the last bar, the stretch it was played over is copied along** with its chords, tempo and the tracks that were not launched, as those were part of what was heard.
- **Scenes become sections**, with their names and colours. The example song *Stage lights* and the assistant's `arrangeScenes` lay scenes out in the same way (`arrangeScenes`), so there is one rule for how scenes become a song.

## 119. A clip is recorded into the grid with an open end

**Decision.** ● in an empty place puts a clip there that is longer than anyone plays (`OPEN_END`), launches it, and records notes into it. The next press ends it at the coming bar: it gets that length, and starts anew there (`Launcher.again`).

**Why.** So recording needs no second kind of playing. The clip is on the grid, is launched as any other and waits for its bar the same way.

- **A recording of a new clip and its ending are one step** of the undo history.
- **What is played into a clip that goes round** lands where the clip was then: beat minus start, within its length (`core/slotRecording.ts`).
- **Knobs turned meanwhile are not recorded**, as a clip of the grid has no place for lines.
- **The microphone's take arrives after its end**, so its first round is silent for a moment, and it is heard from there on.

## 120. Every colour has a name, and a theme is a list of them

The styles had some 1100 colours written out, about 330 different ones, so that no other look was possible. Now a colour is named by what it is for (`ColorName`), and a theme is a list of about 190 of them (`core/themes/`). The styles read them as CSS variables, and
canvases, which cannot, ask `colors()` (`ui/themes.ts`) as they draw. *Mixed* is the app as it was: its colours are also in `styles/00-theme.css`, so that the page is right before a script has run, and a test compares the two.

- **Why so many names.** 45 were planned. But a light and a text of the same green (`on`, `onText`) part ways in a pale theme, as do a bright border and a white text on a red button. Two names with the same colour in Mixed are therefore no mistake.
- **Colours a shade apart became one.** Everything was compared with the version before, element by element, over all modules and the main views. The differences left are small, such as the grey of a jack's light or the green of a meter.
- **Black stays written out** where it is a shadow or darkens what is below, and so does white that is let through, for shine. The logo keeps its own colours.
- **A test refuses a colour written out**, and a name given to something else as well: `--head` was the width of the track heads, so the colour is `header`.

## 121. The page gets its theme before the app is read

The theme is a setting (`Settings.theme`), and `ui/themes.ts` writes its colours on the page's root as the app starts and when another is chosen. But the app is some megabytes in one file, and a pale theme would be dark while they are read. A short script at the
head of the page (`tools/startTheme.ts`) therefore reads the setting and gives the background and the colour of the text. It is made from the themes themselves, and the security policy allows it by its hash.

- **Displays, keys and lights are the same in all themes.** Those of real devices are dark too, and what is drawn on them needs no second set of colours.
- **Songs do not change.** Tracks, cables and sections keep their colours, and clips are those colours over `clipBase`, dark or white.
- **`data-look`, not `data-theme`**, says on the page which theme it is: claude.ai sets the other one around the artifact.
- **What can be read is tested**: text has a contrast of 4.5 on what it lies on, marks 3, in every theme. A few pairs that Mixed always had are below that and listed as known, so that Mixed stays as it was.
- **Module and category colours were chosen for a dark ground.** As stripes they stay; as text (headings in the palettes and menus, the help) `readable` makes them darker or lighter until they can be read.
- **A new theme shows on displays that stand still**: the loop that draws them (`ui/hooks.ts`) draws once more when the colours are others, even if live displays are off.

## 122. Decorations are pictures in the background

Most themes have pictures (`core/decorations/`): a row of the rack, a corner for the tracks' empty space, and a small one in the title bar of the Welcome dialog. Each is SVG text made by a few functions, and reaches the page as a CSS variable with a `data:` image.

- **As a background, and not as elements**, they are behind everything by themselves, cannot be clicked, scroll and zoom with the rack, and cost nothing while the app draws. With and without them the UI figure of the CPU meter is the same, 7 to 10 % while a song plays.
- **The rack's picture is one row, drawn twice**: the second time below and shifted by half, so that a sun is not above another. It is as high as a row (`ROW`), which a test compares with the styles, so that pumpkins stand on the rail.
- **In the corner picture the ground fades out at both ends** (`fadingGround`), as it stands alone on the tracks and would look cut off. What stands on it, such as trees and pumpkins, is whole.
- **They stand still.** Falling snow would have the browser draw all the time, and the sound comes first.
- **Bright red and green are only in the pictures of Christmas**, as on a button they would say something. The lights there are drops, not round like the light of a button.
- **Colours were made from those of Dark, Mixed or Light**, by taking each grey to the shade the theme has for that lightness, and are written out in full. What must be told apart is tested as in the others.
- **`--corner` and `--glow`** are factors in the styles, 1 in Mixed. Above 1 the coloured strip of each module shines too, as in Synthwave.

## 123. A theme suggests colours for cables, tracks and sections, and a button takes them

The themes that are more than light or dark have colours of their own for what the user makes (`core/themePalettes.ts`), and the palette editors in Settings have a button for them, *Colours of the theme*. Choosing a theme alone changes none.

- **Why a button.** The colours of a song are the user's, and a palette may have been put together by hand. New tracks that suddenly look like Halloween in a song begun in Mixed would be a surprise.
- **Dark, Mixed and Light have no such button**, as theirs are the default colours, which have one already.
- **Cables and tracks share a list**, as the default ones do. The first eight colours of sections follow the names: *Intro*, *Verse* and so on.
- **Each colour has a name**, for menus, the undo list and screen readers, as the default ones have.
- **Sections without a colour of their own change along at once**, because they take theirs from the palette by name.

## 124. High contrast keeps to stricter rules, and the assistant can change the theme

- **High contrast is for reading, not for looks.** Its text has at least 7 to 1 against what it is on, and its marks 4.5 to 1, where other themes need 4.5 and 3; `tests/themes.test.ts` checks that. Lights have no glow, and every module has a line at its sides, drawn by the theme's `surface`, as black panels on a black rack would run together.
- **Phosphor is not green alone.** Recording, faults, warnings, solo and what is selected keep colours of their own, since they say something. Its fine lines across the panels are a `surface` that stands still.
- **Seventies has a decoration, Phosphor and High contrast have none**: an old screen was empty where nothing was written, and pictures would disturb what High contrast is for.
- **The assistant changes `theme` and `decorations` as any other setting** (`SETTABLE`). The tool's description is made of `THEMES`, so that a new theme is known to it by itself, and the state of the app tells which is in use. It does not take *Colours of the theme*: that replaces a list the user may have made.

## 125. Notes become recordings in place, and a track on a new track

*Turn into a recording* renders a clip with its instrument and puts the sound in the place of the notes. *Turn into recordings on a new track* does it for all a track plays (`core/bounce.ts`).

- **What is recorded is the sound before the track's place in the mix.** Volume, pan, sends, ducking and lines of the track go on working on the recording as they did on the instrument, so nothing changes in what is heard. The lanes of volume and pan belong to the clip, so they are in its recording.
- **A clip is replaced, a track is not.** For one clip Undo is enough, and a second copy would play along. A track may be worked on for long after, so it stays with its notes, switched off, and what ducked under it listens to the new one.
- **The clip lasts as long as the sound rings on**, up to ten seconds, and may lie under the next one, as the sound did. A reverb longer than that fades out, and a sound that is as loud as ever by then, as a drone, ends with the notes. After the last notes of a song this makes the song longer by what rings on, since a recording stops where the song does.
- **In the grid the second round is recorded**, not the first, so that the end of a round is heard over the start of the next. The price is that this is heard the first time too.
- **Recordings follow the tempo** (`bpm` is set) as the notes did, except where the tempo changes within one: that keeps its own speed, which is in time as long as nobody moves the changes.
- **A track becomes a clip for each run of bars that sounds**, from bar line to bar line. A recording can be 25 MB, about two minutes in stereo, so a longer run is cut at a bar line. The two parts overlap by the 4 ms over which each comes and goes, and so are as loud as the whole.
- **Samples are 16 bits**, one channel where both sides are the same. One that goes over full scale, which an instrument may before the mix, is stored softer, and its clip has the gain that makes up for it.
- **Nothing is kept until all is rendered**, so that Cancel leaves no samples behind. After Undo they stay in the samples window, as takes do.
- **The assistant has a tool of its own for it**, `record_sound`, since the operations of `edit_song` are pure functions and this one has to wait for the sound. It is refused while a file just opened is modified, which is about the notes.

## 126. The recording editor shows a track's clips, not a list of pieces

Double-clicking a recording opens it large in the place of the piano roll (`ui/recording/`), with the other recordings of its track beside it along the song.

- **A piece is an ordinary clip.** Splitting here is splitting on the timeline, by the same hook (`useClips`), so both views agree by themselves, and the player, exports and the assistant need nothing new. A list of pieces inside a clip would need a second form of every rule. The price is many small clips on the timeline, and that a clip of the grid, which has its place to itself, cannot be split.
- **It is open on the track, not on one clip.** `App.tsx` remembers the clip and its track (`Opened`), and `stillOpen` finds another recording when that clip is removed, or undone. A clip of the grid is alone, and the editor closes with it.
- **What is selected is one list, kept in `App.tsx`** (`ClipPicks`), for the timeline and the editor alike. The editor counts only the recordings of its track among them, so that Delete there never removes a clip out of its sight.
- **A piece dragged over another of its row goes past it**, after it to the right and before it to the left, and those between close up (`droppedOnto`), as the user asked: pieces cut from one recording are mostly tried in another order. A row is pieces that touch. What the pointer is over is told from where the pieces were as the drag began, so that nothing flickers as they move aside. The dragged piece itself stays under the pointer, over the others (`lifted`), and goes into the room they made as it is dropped. Alt, copies, and drags over a gap or another row are moves as on the timeline, which asks about overlaps.
- **_Close the gaps between them_ is in the menu of a clip, here and on the timeline, only while those selected have gaps between them** (`gapsClosedIn`). Pieces between them that are not selected move along, or gaps would be left beside them; what comes after the last stays, so that the rest of the song keeps its place.
- **Snap is one setting for both views** (`timelineSnap`), and the place of the mouse in either shows on the timeline (`timelineCursor`), as the user asked. The piano roll shows it too, at the start of the step a note put there would take, and each view shows that of the other (`CursorLine`). Auto-scroll means that the play position is kept in view, in all of them; only with it off do they scroll to the mouse's place in the other view.
- **All waves are on one canvas**, between the backs of the pieces and their handles. It lies in the page that scrolls, three views wide, and moves on only near its edge, so that it does not lag behind the pieces as a canvas standing still would.
- **Nothing is kept for looking near.** From afar the wave comes from the bins the timeline uses. Where a column is shorter than two bins it is read from the decoded sound, for what is on the canvas only, which is so little that a recording of 25 minutes scrolls and changes in a frame.
- **The zoom is the editor's own, and not a setting**: it opens where the recording fits. How near it goes depends on the length of the song, as browsers cannot scroll pages of any width.
- **Playing without beats chosen plays the pieces selected**, or all, as one wants to hear what was just changed.
- **Half and double speed** are the fitting to the tempo of record 78, with the tempo that makes it so. The piece follows the song from then on.
- **Dragging an edge with Shift held stretches a recording** (`stretchedTo` in `core/audioTime.ts`), on the timeline too. It is the same fitting again, with the tempo at which the clip ends where the edge is, so it stops where that does, and there is no second way of stretching to keep in step. Shift may be pressed or let go during the drag. Notes are resized as always.
- **Grips at the bottom corners stretch too** (`ui/tracks/clipEdges.tsx`), with the slanted lines of a dialog's grip, as a tablet has no Shift; the user chose them over a button that switches the edges, which would be a mode to forget. In a lane, on touch, they stand beside the edge, not on it, as fades and stretching together would leave no edge to trim by, and a clip too short for them has none until it is zoomed in.

## 127. Copying, pasting and removing come first in every context menu

Copy, Cut, Paste, Duplicate and Remove are the first group of each context menu, in this order, with a line under them, as the user asked.

- **`ModuleMenu` does it, not each menu** (`editsFirst` in `ui/menuOrder.ts`), by the names of the entries, so that a new menu cannot forget it. The other entries keep their groups.
- **Variants stand beside what they vary**, such as *Duplicate linked*, and removing includes deleting a track, a scene or a section. What removes something else than the menu is for, such as *Remove the fades* or the bars under a loop, stays in its own group.
- **They come before the colours and fields** that some menus have on top.

## 128. Transposing and playing backwards are settings of a clip

A recording can sound up to 12 semitones higher or lower, and play from its end to its start (`semis` and `back` of `AudioTake`, `core/audioTurn.ts`). The sample stays as it is.

- **Both are made ahead with the fitting to the tempo**, as one sound (`core/madeTake.ts`), in the same worker, and kept in the same place (record 78). `fittedFor` says what is to be made. The clip says *Working…* and is silent meanwhile.
- **Transposing is stretching, then reading faster.** The stretcher of record 78 makes the sound longer by as much as it is then read faster, so the length stays. Reading goes through a windowed sinc, so that nothing above what the rate can hold folds back. A tone comes out within half a cent. What is heard of the stretcher is heard here too, and voices change their size, as formants move along.
- **Turned round first, then stretched**, so that the stretcher finds the attacks where they are now.
- **Turning a piece round keeps what is heard and where** (`withBack`): the same stretch of the recording in the same place, with silence before it coming after it. Pieces cut from one recording are thus turned round each by itself, not changing places. `at` then counts from the end of the recording, and there and back is the same clip as before.
- **Rounds of a take over a loop are dropped but the one that plays**, as their times count from the front. Other takes stay.
- **Of a long recording only the part needed is made** (`partFor`), in steps of 15 seconds, since each such sound is a whole buffer. Below a minute, or in a loop, all of it is.
- **Whatever reads the sound asks how it plays**: waves are drawn turned round, *Make notes from its melody* writes what is heard, and pieces go on into each other only where these settings are the same.

## 129. Hits are marks to cut at, and what is put on the beat is not stretched

The recording editor marks the hits of recordings, cuts at them, and puts the pieces on the grid (`core/hits.ts`).

- **Marks, not cuts.** They are worked out from the sample whenever they are wanted, and nothing of them is in the song. They follow the clip however it is trimmed, fitted, repeated or turned round.
- **The hits are those the stretcher keeps** (`core/onsets.ts`), now with how far the level rises at each. The slider goes by that, measured against the strongest of the whole recording. The stretcher goes on using all.
- **A cut lies one edge (4 ms) before the hit**, so that the short fade of a cut (`EDGE`) does not take away its attack.
- **Putting on the beat moves pieces and shortens them, but never lengthens them.** The plan was to let a piece play on into a gap after it. What follows it in its recording, though, is the hit of the next piece, which would be heard early and then again. A short gap after a drum is hardly heard; for sustained sounds, stretching between the hits would be the answer, and is left for later.
- **Their order never changes.** Of two pieces nearest to the same line, the later keeps its distance to the one before, and none goes past a piece that is not to move.
- **At most 400 cuts at once**, as a long take has thousands of hits, and each piece is a clip to draw.
- **The assistant must call `analyze_sound` first**, as operations are pure and cannot listen, just as `addMelody` does.

## 130. Joining and slicing render the pieces, and slices are samples of their own

Several recordings of a track become one (`core/joinClips.ts`), or the keys of a MULTI with a clip of notes that plays them where they were (`core/slices.ts`). Both go through what turns notes into recordings (record 125), with its window and Cancel.

- **Pieces that were only split are put together again without a sound being made**, by the rule that joins parts of takes (`rejoin` in `core/takePicking.ts`). What they become keeps the id of the first piece, as the first part of a split does, so the editor stays open at it.
- **Joining is refused over another clip that lies in a gap**, which would be buried under the one they become, and where a clip has several takes (decision 227).
- **The instrument of the track is not in the recording**, only the clips are.
- **Each slice is rendered by itself, not cut out of the sample**, so that its volume, fades, pitch, direction and tempo are in it, by the code that plays it. It takes a moment.
- **A key for each different sound.** Rounds of a loop give the same pieces, which share keys. Where there are still more than 16, pieces that go on into each other are put together at the weakest hits. The user's own cuts are treated in the same way, which the message says.
- **The old track is switched off only if the pieces are all it plays.** Otherwise the pieces are taken away from it, as switching it off would silence the rest, and leaving them would play them twice.
- **It must sound as before**, so the zones make up for what MULTI takes away: 3 dB on each side for a sample of one channel, as panning keeps the power. AUDIO is turned up all the way.
- **Two flaws of playing came up when slices were compared with their recording:**
  - A note of MULTI could play up to 3 ms of its attack at the pitch of the note before, as a source reads its detune once in a block. It now keeps its own pitch for 4 ms before it follows V/Oct.
  - A sound started between two frames of audio is interpolated by the browser, which took up to 5 dB off the top octave. Notes of MULTI and recordings on tracks now start on whole frames. The frames of a recording are counted from where it would begin as a whole, so that its pieces stay in step.

## 131. What MULTI plays is seen as waves, on its panel and in clips

The wave on the panel follows the sample played last, and clips whose notes a MULTI plays can show the waves of its samples (`core/noteWave.ts`).

- **Only the picture on the panel follows, not the settings.** Knobs that changed what they turn while a song plays could not be used. While the mouse is over the wave or the settings, and for four seconds after a press or a key there, the chosen sample stays.
- **Clips show their notes unless waves are chosen** in their menu, for all selected at once (`Clip.waves`, `core/clipLook.ts`). At first waves showed by themselves, but the user wanted to see the keys played, and to pick waves where they help. It is kept in the song and undoable; linked clips each have their own, and it is no reason to record a frozen track anew. The entry is only there for clips that can look both ways.
- **A wave stays 0.7 seconds after its note**, so that a beat does not flicker between it and the chosen one.
- **Waves only where they are true:** MULTI must be all that makes the instrument's sound, and take the pitch and gate right from what plays the track's notes. With an ARP or QUANT between, or an oscillator beside it, a clip shows its notes as bars.
- **Drawn as they sound:** speed, loop, volume, velocity, release and volume envelope count, so a sliced recording looks like the recording it was made from. Start, bends and lanes do not count.
- **The bars stay, faint, where a sample plays several pitches**, as waves say nothing of a melody. With a sound to each key they would only be in the way.
- **One outline to a clip, a column to a pixel**, of at most 12,000, made from the same small outlines of samples that recordings have. So the cost goes by the width of the clip. It is made again only when the clip, the zoom, the tempo or the MULTI changes, never as the song plays. With eight tracks of 4,000 notes each, zooming took about 30 ms and moving a clip 20 to 33 ms, as with bars, and playing stayed at 60 pictures a second.

## 132. The lines of knobs go along with the clips over them

A clip that is moved or copied takes the stretch of each line of its track that lies under it (`core/lineMoves.ts`), so a filter sweep stays with its notes. *Lines follow* in the toolbar of the tracks switches it off (`Settings.linesFollow`), and shows once the song has lines.

- **Lines still belong to the track, not to clips.** They are worked out from the song before and after an edit, whatever the edit was: dragging, copying, pasting, swapping, closing gaps. So a sweep can go over several clips, and nothing new is kept in the song.
- **The place a clip leaves holds the value from before it**, up to where the line goes on as it was. A line that was drawn for the clips alone goes with them as a whole, and leaves nothing.
- **A stretch that another clip needs stays**: with two clips over each other, moving one leaves the line to the other and takes a copy of it.
- **The seams are those of rearranged bars** (`rearrangedLine`): a value on each side, and none where the line is level.
- **To another track, volume and pan go always, knobs only to an instrument built alike**, as in a duplicated track: the same modules in the same order. Elsewhere the knob would not exist, or mean something else.
- **A clip whose length changed was not moved**, so trimming and stretching leave the lines alone.
- **Steps with the arrow keys start from the song before the first of them.** Worked out step by step, a clip would wipe out every line it passes over.
- **A copy on the clipboard brings its lines**, cut to the clips copied. The grid of clips to launch has no place along the song, so nothing goes there or comes from it.
- **The assistant's operations do the same**, unless told `lines: false`; its operations are pure and do not read the setting, which is in what it is told of the app.

## 133. The built app is checked in a real Firefox

`npm run check:firefox` (`tools/firefox/`) opens the built app in the Firefox of the computer and tries the main views. Unit tests have no browser, and a fault that only Firefox has, waves that went flat once their sample was played, was found by the user.

- **No library for driving browsers.** A page on the same address as the app reaches into it through a frame, and tells the command what it saw. That is enough for clicks and pictures, and adds nothing to install or to license.
- **A Firefox of its own**, without a window, with an empty profile that is deleted afterwards. The user's Firefox can stay open.
- **A wave counts as drawn when it covers 8 % of the height.** The flat line of that fault covers 3 %, the quietest sample 15 %. The check was tried against a build with the fault put back, which it finds.
- **Errors count too**: anything in the console, not caught, or refused by the page's own policy fails the check during which it came.
- **Not part of `npm run check`**, as it needs Firefox and a build. Run it after changes to drawing, sound or storage.

## 134. A Select button and two fingers, for touch screens

Going through the app as a tablet user showed that all worked with a finger but selecting several clips, notes or modules, and so whatever is done to several: joining, closing gaps, changing how they look.

- **A button, not a gesture.** Holding a finger already opens the menu of a clip, and a drag scrolls. *Select* (`ui/selectMore.tsx`) stands in for the Ctrl key, with the light the other switches have. A hold still opens the menu, now for all selected.
- **One switch for all views, not kept over a reload**, as Ctrl is one key, and a forgotten switch would puzzle.
- **It stands once, in the main toolbar.** At first each view had one in its own, but they were the same switch, two or three of them in sight at a time.
- **While it is on, a press anywhere on a clip is a press on the clip**, also on its edges, fades and volume line, which a finger can hardly avoid. In the recording editor *Select* and *Split* switch each other off, as a tap can do only one of them.
- **It shows only where a screen can be touched**, also on a laptop with one. With a mouse and keyboard it would only take room.
- **In the piano roll a drag then draws a box**, as with Ctrl, so one finger does not scroll there meanwhile; two do. *Later:* it starts on a note too, unless that is selected, as a full drum pattern has no empty places.
- *Later:* **with a mouse only, the piano roll has the button** (`SelectNotesButton`), as nobody finds a box behind Shift. It is the same switch, in one place at a time, and goes off as the roll closes, since there is then no button to do it.
- **A pinch zooms the tracks and the editors in the steps their buttons have**, as grids and names of bars are drawn for those. The beat first between the fingers stays between them. A second finger ends a press that is not yet a drag, so that a pinch never opens a menu; a drag goes on.
- **In the recording editor one finger moves any piece, and two scroll.** On the timeline a finger moves only a selected clip and scrolls from anywhere else, but pieces fill the whole height of the editor, so there it seemed that they could not be dragged (`fingerDrags` in `useClips`).
- **A context menu longer than the screen scrolls.** That of a recording is about 900 px high with the rows a finger needs, more than a tablet on its side has. Scrolling it closes an open sub-menu, which would stay behind its entry.
- **Small controls on modules look as before**, but take presses from around them. Lists and boxes, where there is room, are larger.

## 135. Stretching between hits gives a recording a pace for each part

*Put on the beat* (record 129) leaves gaps, which sustained sounds make heard. *Stretch to the beat* brings the hits inside a recording to the grid and stretches the sound between them (`core/hitStretch.ts`).

- **The clip stays whole.** `AudioTake.paces` holds the tempo each part was played at, counted in beats from the first sound, as a song's tempo changes are. `paceOf` gives them as a `Tempo`, so all that asks how far into a recording a beat lies works by the rules it had, and the stretcher follows a map with more bends. It keeps attacks where the map puts them already.
- **It follows the song's tempo from then on**, as the hits belong to beats. `bpm` stays as the tempo of the whole, for names; what a clip shows, taken together, is `shownOf(…).bpm`. *Own speed* takes the paces away.
- **The strongest hits come first.** One that would land where a stronger one is, or needs more stretching than a recording can take, goes along with what is around it.
- **The ends of a clip stay**, unless it begins with a hit, which goes to the grid with it. Pieces of a cut recording are stretched up to each other, and go over into each other as before, since both have the hit where they meet in its place.
- **Rounds are let go of**, but for the one that plays, as when playing backwards: they are told by their time from the front, at one pace.
- **The hits moved are those the slider allows**, also while the marks do not show.
- **It is in the menu of a piece**, with *Split at hits* and *Put on the beat*, as the user wished: they were buttons of the toolbar at first, where there was seldom room for them.

## 136. Song files leave out what no clip plays

A long take of which a song plays a few seconds went whole into its file. Now only the parts needed do (`core/sampleParts.ts`), unless the user turns that off in *Song properties → Export / Import*.

- **The recordings in the browser are never cut.** Only the song in the file is changed: it plays parts, which are samples of their own.
- **A part is named by the sample it is of and its place in it**, so opening the file twice brings it once, and it never stands for the whole recording where that is here.
- **A second is kept at each side**, for making a clip a little longer again. Parts nearer than two seconds become one, and a sample of which less than two seconds would go stays whole.
- **What can still be chosen is kept:** the other takes of a clip at its place, and recordings with rounds whole.
- **Also whole:** what an instrument plays too, and recordings at their own speed begun before their clip in a song whose tempo changes, as that place then depends on where the clip is played.
- **WAV files are cut without changing a number.** Compressed ones cannot be cut, so a part becomes a WAV file, if that is smaller.
- **The way out after a crash saves everything whole** (`main.tsx`).

## 137. Long context menus have sub-menus by what they are about

The menu of a recording had grown to some 24 entries, more than fit on a tablet. What is about the same thing is now behind one entry: *Beat*, *Volume*, *Pitch*, *Playback*, *Takes* and *Sample* for clips, *Move and group* and *Sound* for tracks, *Sub-patch* and *Knobs* for modules, *Change from here* on the timeline.

- **`subMenu(act, label, items)`** (`ui/moduleMenu.tsx`) makes one. A single entry stays in the menu itself, as opening a sub-menu for it would only cost a click: so *Fit to the song’s tempo…* is under *Beat* in the recording editor, but not on the timeline.
- **Copying, removing and selecting all stay at the top** of every menu, never in a sub-menu (`ui/menuOrder.ts`).
- **What would change nothing is shown dimmed**, not left out, so that the menu looks the same each time. For the hits, the recording editor finds them as the menu opens (`useHits`), and dims nothing until they are known.
- **On the beat means within a few milliseconds** (`startsOnBeat` in `core/hits.ts`), since a cut lies 2 ms before its hit.
- **Stretching goes on until nothing is left to move** (`stretchToGrid`): a hit that found no room at first may have some once those around it have moved.

## 138. The volume painted along a recording is kept in seconds of its sample

The recording editor has a strip (*Lane*) where the volume along recordings is painted: `AudioTake.levels`, points of `[seconds, gain]` joined by straight lines (`core/takeLines.ts`), where two at one moment make a jump.

- **Seconds of the sample as it was recorded**, not beats of the clip. So moving, splitting, trimming, stretching and turning a clip round change no points: the piece just reads another part of the same line. A clip's `lanes` are in beats, and their volume moves the whole track, so they did not fit.
- **`core/clipPainting.ts` goes between the song and the sample** by `firstSound`, `paceOf` and `back`. Painting one round of a repeating clip paints all, as all play the same seconds.
- **A line, not steps.** The piano roll's lanes keep steps of 1/16 beat, as MIDI does. Here the points of the pointer are joined, which is smooth however near or far one looks. A click still sets one step of the grid.
- **Played by `gainPoints`** with the fades, times `gain`, and never louder than `MAX_CLIP_GAIN`. A jump takes 4 ms (`JUMP`). Nothing is made ahead, so a stroke is heard at once.
- **Thinned as a stroke ends** (`thinned`), judged by the height it is drawn at, and at most `MAX_TAKE_POINTS`. A 20-minute recording painted from end to end made 2800 points and 53 kB.
- **Each take has its own** (`soundOf` in `core/takeChoices.ts`), as it belongs to the sound. A part cut out for a small file takes its stretch along (`linePart`).
- **Pieces that were only split join without rendering** only while their lines are the same (`isRestOf`).

**Don't.** Read `levels` by itself for how loud a clip is: `gain` counts too.

## 139. The pitch painted along a recording is made by stretching it the other way first

*Pitch* in the strip of the recording editor paints `AudioTake.bends`: semitones by seconds of the sample, kept and painted as the volume is (decision 138).

- **Made ahead, with transposing** (`makeTake`), in the worker: the clip says *Working…* until it is there, and is silent meanwhile. A minute in stereo takes about a second.
- **The recording is stretched along a map that bends as much the other way** (`PitchPath.stretchMap`), and then read at the changing speed. So a slide neither moves what comes after it nor makes the piece longer, and attacks stay within a few milliseconds. The speed is worked out every millisecond and goes evenly in between, so a jump in pitch does not click.
- **One reader** (`between` in `core/madeTake.ts`) serves transposing and bending: the faster it reads, the wider its weights reach, which keeps out what would be too high.
- **Up to 12 semitones either way, on top of `semis`.** The formants move along, as in transposing: a voice bent far up sounds smaller. The user listened to a trial (`tools/bendTrial/`) and found it good enough.
- **Pieces that go on into each other share one line**, for the volume as well (`alongWith` in `core/clipPainting.ts`): a stroke within one is written into the others too, where it does not show. If they differed, each would be made by itself: the sound would not go on over the cut without a seam, and they could not be joined without rendering.
- **The key of what is made holds a short name for the line** (`nameOf` in `core/audioTime.ts`), worked out from its points, as there may be thousands.
- **Notes written from the melody of a recording** take the bend in the middle of each note into account.

**Don't.** Smooth what is painted to avoid clicks: there are none to avoid, and a note put right would slide into its pitch.

## 140. Putting a recording in tune paints an ordinary pitch line

*Pitch → Put in tune…* (`core/takeTuning.ts`) takes the notes that `melodyOf` finds, and bends each to the nearest of the song's key, of its chord there, or of the keyboard. The result is `AudioTake.bends` (decision 139), as if painted by hand.

- **A line, not an effect.** It can be seen, painted over, cleared and undone, and it plays without listening again. A module that corrects while it plays would need the pitch before it is sung, and could not be mended note by note.
- **One bend for each note, at the pitch it was held at** (`MelodyNote.sung`, the middle of its steady looks). So vibrato and drift within a note stay. Between notes the bend goes over in 30 ms at each side, and in pauses it goes back to none, so breaths are not bent.
- **What all of it is off by is left out of choosing the notes** (`Melody.tuning`, with the part of a semitone it is transposed by). Otherwise a voice that sings half a semitone flat throughout would have some notes pulled up and others down.
- **Notes that are not sure are left alone.** A wrong guess bent to the key would be heard as a fault that was not there.
- **Worked out from the sample as recorded**, so doing it twice changes nothing the second time, and doing it again with another strength starts afresh. It writes over what was painted where the clip plays, but not beyond the part that was listened to (`Melody.heard`, three minutes).
- **The parts of a split recording are weighed as one** (`alongWith`), so that the bend at a cut is as if it were not there, whichever of them are tuned.
- **The key counts at the middle of each note**, where it lies in the song. A clip that repeats goes by its first round, as all rounds share the line.
- **The assistant** does it with `tuneRecording`, after `analyze_sound` has found the notes.

## 141. A recording that follows the chords remembers its notes, and is bent where it lies

Clips of notes follow the chords (decision 59). A recording does too: `AudioTake.follow` (`core/takeFollow.ts`) holds the notes that `melodyOf` found, the chord each was sung over, and the way.

- **The notes are kept in the clip.** They are found once, in the worker, as following is switched on. So playing, exporting and opening the song on another computer need no listening, and a better finder of melodies does not change old songs.
- **In seconds of the sample, each with its own chord**, as `bends` is (decision 138). Moving, splitting, stretching, turning round and transposing change nothing in it.
- **What is heard is worked out for a place**: `heardTake` gives the recording with the bends of the chords there added to the painted ones, and the rest is as for any painted pitch (decision 139). `audioStarting` and `songFitted` both ask it, so what is made is what is played. Each round of a repeating clip is one of its own; rounds bent alike are made once, as the key of what is made is told by the line.
- **The rules are those of notes** (`followNotes`, note by note), so a recording and a clip of notes over the same chords agree. A held note does not change under a new chord.
- **A line over the whole sample**, not only the part a clip plays, so that the parts of a split recording are bent alike and go on into each other.
- **Tuning puts notes right over the chords they were sung over** (`sungIn`), and what they are remembered as goes along. Otherwise changing a chord afterwards would move them from the wrong place.
- **Stopping paints what is heard.** A repeating recording whose rounds differ becomes a clip for each.
- **Clips to launch do not follow**: their sound must be made ahead, and nobody knows over which chords they will be launched. `asSlot` writes them down.

**Don't.** Ask `take.bends` for how a recording sounds at a place: ask `heardTake`. Nor `clip.follow` for whether a clip follows: ask `followWay`.

## 142. All voices of a context share one copy of a wavetable

WAVE plays a wavetable: a row of single waves that *Position* goes along (docs/wavetable-plan.md).

- **`ModuleState.wave` names the table**, as `{built: id}` for those of the app. It is left out where it is the first one. Those of the app are made by arithmetic (`core/wavetables/builtin.ts`), so there is no licence to mind; their ids must never change.
- **Prepared once for every octave** (`core/wavetableBands.ts`), with the overtones that fit. Reading between numbers is cubic. An octave may hold overtones that fold back above 18 kHz, where nobody hears them; leaving those out would dull the notes below each octave's edge. Measured: a saw from C1 to B8 has nothing below 18 kHz above −70 dB that is not its own overtone.
- **One copy in the audio thread.** The processors of a context run in one place, so tables lie in a map there, by key. The map holds them weakly and each voice holds the one it plays, so a table goes when no voice uses it, without anyone counting.
- **The first voice brings the table, the others only name it** (`audio/tableBank.ts`). A voice that waits in vain asks for it, and one answer serves all. In a render no question could be answered in time, but there the first voice's table is in place before the first sample, as processors are made in order.
- **`table` is a setter in the processor's settings**, so that a table is shared at once, even when the voice that brought it rests.
- **Frames blend, so their overtones must start together.** Made of overtones, they are all sines. A test sees that no table of the app fades out half-way between two frames.
- **The octave follows the highest pitch of late**, not the pitch now, or fast FM would switch overtones on and off.
- **A new table fades in over 10 ms.** Without *Blend*, the frame changes only as a round begins.
- **The panel shows Position as a voice tells it** only while something is patched into *Pos*; otherwise the knob, or its line, says it.

A voice costs about 0.2% of a core, up to three times one of VCO.

**Don't.** Send `table` with every change: name the key, and let the voice ask.

## 143. Drawn wavetables are kept as points or as overtones

The editor of WAVE (`ui/wavetable/waveEditor.tsx`) makes tables of up to 16 frames, kept in the instrument (`DrawnWave` in `core/wavetable.ts`).

- **Two kinds of frame** (`core/waveFrame.ts`): `{points}` for what was drawn, `{tones, phases?}` for what was built of overtones. Each is exact in its own way, and small: 16 drawn frames take about 33 kB at most. A frame is turned into the other kind only when it is changed there.
- **The overtones of a drawn line are worked out exactly**, from its slopes and jumps, not by sampling it. So a square with four points is as clean as one of the app's.
- **Up to 256 overtones**, so that a copy of an app's table sounds as it did.
- **Even loudness is a switch** (`raw` means off): on, frames of any height are equally loud, which is what most want.
- **Fill between moves points where both frames have as many, and else overtones**, with their phases.
- **Each frame is prepared by itself** and kept by the object, so only the changed one is made again: a move of the pointer costs 0.2 ms. The key is a hash of what is in the table.
- **One table fades in before the next**, as they follow each other quickly while a wave is drawn.
- **The editor plays the instrument itself**, with `WaveAudio.keepAt` holding all voices at the frame shown.

**Don't.** Change a frame in place: a new object tells that it must be prepared again.

## 144. A wavetable from a file is a sample, and one from a recording is drawn

- **A file is kept as a sample** in the category *Wavetables*, and named by `{sample, size}` (`LoadedWave`). So files, backups, the list of uses and Undo of deletions work as for samples; `samplesOf` tells of it. The file is written again as it is opened (`keepTable`), with the length of its waves in it.
- **The `clm ` chunk is a hint.** No description of it was published. Without it the length is guessed: the longest usual one that fits and does not hold the same wave twice. The dialog shows the waves, as only a person can be sure.
- **Up to 256 frames, prepared in a worker** (`audio/loadedTables.ts`). The table before plays until then, and renders wait through `host.track`. The frames keep how loud they are beside each other.
- **A table of a recording becomes drawn frames** (`framesFromSound` in `core/wavetableFrom.ts`): the strengths of the overtones at places with a clear note, over six rounds, all beginning together. Cutting single rounds out would keep their phases, and frames would cancel each other half-way.
- **Editing a loaded table copies up to 16 of its frames.** The editor says so.
- **The assistant** makes a table of a recording only after `analyze_sound`, as finding waves takes time and operations must answer at once.

**Don't.** Call `preparedWave` for any table: ask `tableNow`, or `useTable` in a view, which know of files.

## 145. Warps run at twice the rate, beside the plain way

- **The plain way is as it was.** Without a warp, a cable at *Sync* or *Unison*, `WaveDsp` computes what it always did, at the same cost, so older instruments sound the same. The other way fades in over 5 ms.
- **At twice the rate**, brought down by a filter of 19 taps. Jumps, as *Sync*, *Steps* and hard sync make, are smoothed over two numbers (PolyBLEP). A wave that is read quicker is read from a duller octave.
- **On very high notes a warp goes less far** (`most`), as its corners would come back as false tones. Measured with a saw at 100%, the strongest false tone: 45 dB under the note at C4 or better, 32 dB at C8.
- **What a warp leaves above or below the middle is taken out** by a slow filter: otherwise each note would begin with a thump.
- **Another kind of warp waits** until the amount has gone down to nothing, so choosing one never clicks.
- **The copies of unison** are in both outputs, each stronger in one, so *Out* alone will do. Cost: one voice 0.3% of a core, five copies 0.6%, a warp 0.5 to 0.9%, both 2%.
- **`core/waveWarp.ts` has the same sums for the picture**, as a processor must hold all it needs. A test compares them.

To hear a change, build `tools/warpTrial/` after the app into `dist/warp-trial.html` with `npx vite build --config tools/warpTrial/vite.config.ts`.

## 146. An export is measured and levelled after the app's own limiter

*Check the loudness* and *Loudness* in the export dialogs (`ui/renderDialog.tsx`, rules in `core/mastering.ts`).

- **What is levelled is the sound as it is heard**, after the limiter at the output (decision 86). Levelling the mix before it would change how hard that limiter works, and so the sound.
- **A limiter of our own holds the peaks** (`heldUnder`). The browser's is made for live sound: it lets the start of a drum through, so exports could peak over full scale (*House arrangement* did, by 1.2 dB), and it differs between browsers. This one knows the whole sound: it goes down smoothly 4 ms before a peak and comes back in about 0.1 s, the same on both sides.
- **Peaks between the samples count** (`truePeakOf`), worked out at four times the rate, as players and MP3 make them heard. The ceiling is −1 dB, which leaves room for MP3.
- **Holding peaks back makes a sound softer**, so the gain is tried up to four times.
- **As it is mixed is the default**, and changes no sample: a song exported again must not sound different by itself. The report tells if it peaks over full scale.
- **Stems are left alone**, as their levels beside each other are the mix.
- **The sound rendered is kept while the dialog is open**, by the part chosen, so that checking, trying another loudness and saving render once. The work is done in a worker (`audio/masteringDesk.ts`): about 2 seconds for a song of three minutes.

**Don't.** Measure a file with `loudnessOf` before mixing it into one channel, if it will have one: `mastered` does that first.

## 147. Saved songs and instruments are in IndexedDB, and held in memory

*Context.* The lists of saved songs, instruments, sub-patches and module presets shared the 5 MB of `localStorage` with the open song, which has to fit there after every change.

*Decision.* `SavedLists` (`ui/savedLists.ts`) keeps these four lists in the database `modsynth-lists`. IndexedDB answers late, while menus and dialogs read a list as they are drawn. So the lists are read into memory before the app starts, and written behind each change.

- **A list is still one text**, with the key and form it had. The stores changed in one word each, and a backup has the lists where it always had: old backups open here, and new ones in older versions.
- **Nothing leaves `localStorage` before it is read back from IndexedDB** and found the same.
- **What is found in `localStorage` later is added** (`mergedLists`): an older version open in another tab may have saved it, or this one, when IndexedDB failed or the page closed too soon. Of two of the same name the one saved last stays. So a thing deleted at just such a moment can come back, which is better than losing one.
- **Without IndexedDB** all works as before, in `localStorage`. A mark there (`modsynth.listsmoved.v1`) says that lists were moved, so that the user is told if they cannot be read, and does not think they are gone. The app waits at most 4 seconds.
- **`save` says yes before the list is written.** If neither place takes it, a notice says so (`onLost`).
- **Tabs tell each other** of a change (`BroadcastChannel`), and a tab reads the lists again when it comes back into view.

*What stays in `localStorage`:* the open song, which is saved after every change and as the page goes away; settings, favourites and categories, which are small; installed libraries, whose modules must be known before a song is read.

**Don't.** Read a saved list while a file is being loaded: it is not there before `open`.

## 148. Silence is taken out of recordings by cutting clips, and is counted from the loudest moment

*Remove silence…* in the menu of a recording (`core/silence.ts`, `ui/tracks/silenceMenu.tsx`) and the assistant's `removeSilence`.

- **Only clips change.** The parts that sound become pieces by the rules of splitting (`clipWithin`), each where it was, and the sample stays whole behind them, so an edge can be pulled out again.
- **Quiet is so many dB under the loudest moment of the recording**, not under full scale, so that a softly recorded voice is treated as a loud one. Its volume in the clip, painted or not, does not count.
- **The box suggests the number** from the noise in the quietest tenth of the recording, from 30 to 50 dB, and says what would go before anything does.
- **A little is kept around each sound**, 0.05 s before and 0.15 s after, so that no word is clipped. A silence shorter than both together has nothing to take out.
- **A clip with nothing but silence goes** when others beside it sound, but not when all are silent: then the number is wrong, more likely than the clips.
- **The level along the way** is kept for each sample analysed, one byte for each 5 ms (`SoundFacts.levels`), so trying other numbers is at once. It takes the higher of the channels, as a mix of both can cancel out.
- **Not for a clip of the grid to launch**, which has one place for one clip.

## 149. A track's instrument is changed in its head, and the track keeps its name

The ▾ in the head of a track and in its strip of the mixer (`ui/tracks/instrumentPick.tsx`, `swapInstrument` in `core/song.ts`).

- **A name of the track's own stays**, in the toolbar's Instrument menu too, unless it was only the name of the instrument it had: a track must not go by an instrument it no longer has.
- **A track without a name of its own has only the arrow**, as its name is the instrument's already, and a click on it opens the rack as before. In the mixer, where the instrument has a line to itself, it is always named: a wide button with only an arrow looks empty.
- **An effect track is offered only instruments that hold RETURN**, since others would no longer hear what is sent to it. **A group has no dropdown**: its instrument is what makes it one.
- **The view stays**, so that sounds can be compared while the song plays. Only a new, empty instrument opens its rack.

## 150. The assistant modifies the song at hand in the same passes as a file

*Modify with the assistant…* in the Song menu (`ui/ai/modifyDialog.tsx`), for any song with clips on the timeline, shown only while the assistant is enabled.

- **The same passes and the same rule** as for a MIDI file (decision 69), told as a third kind, `song`: it may be finished already, so the assistant is asked to build on its mix, effects and lines.
- **The instruments are kept unless the user lets go of them,** as they are often made by hand. Then no list of instruments is sent for the sounds. Those with samples the user loaded are always kept.
- **The rule compares more than an imported file has:** recordings with all that was done to them, clips to launch and their scenes. What was soloed, muted or turned down before may stay so: otherwise every edit of such a song would be refused.
- **Only what the user loaded or recorded is measured** and told: the names of the app's own samples say enough.
- **A song modified twice in the same words** gets the line about it in its description once.

## 151. The assistant is told as much of a track as of a sample, and can play a test note

Before, `analyze_sound` told the level and octaves of a track and no more, so the assistant could not check what its own knobs did to a sound.

- **A track by itself gets all that has a meaning over some bars:** octaves, partials, width, its first attack, when things start and its course. What it is compared with gets only level and octaves, which is what the comparison needs. No note is named, nor how noisy it is, as many notes together look like noise; nor clipping, as the render is quiet.
- **A test note (`note`)** is a song of its own (`testNote` in `core/ai/analysisTool.ts`): the instrument alone at the song's tempo, without its mix, sends and lines, so that before and after an edit differ only by the edit. It is played in the second bar, as every render starts a bar early.
- **What happens when the key is let go** is measured only here (`letGo` in `core/silence.ts`), as only here is it known when that is.
- **No probe inside an instrument.** To hear a module without the next one, the assistant can bypass it and play the note again.
- The song is not changed, so nothing is asked and there is no undo step.

## 152. The assistant is told how the song plays a sample, not only what the sample is

The assistant made a synth in place of a MULTI, matched it to the sample as measured by itself, and called it done. The clips played that sample 21 semitones above its own note, where it lasts a third as long. Asked afterwards, it named what it should have checked.

- **Facts go with the results it reads anyway,** as a rule in the prompt is easily forgotten: the analysis of a sample says at which note the song plays it and what that does to it, and `read_instrument` which notes the clips play, for how long and how hard (`core/ai/playedAt.ts`).
- **Only where it is certain:** a MULTI or SAMPLER whose pitch comes straight from what plays the track's notes. With a module between, nothing is said.
- **`against` with a test note** plays the same note on two tracks in one call, so that a comparison costs one round. Tracks that are off can be tested, so the old instrument may wait in a copy that is switched off.
- **The prompt has a short part on replacing instruments:** keep a copy, compare at the notes played, finish a few tracks whole at a time, and leave no solo behind. It does not hold in the passes of an improvement, where rounds are few and copies are refused.

## 153. A tooltip opens the properties of what it tells about

The user wanted a click on the tooltip of any instrument or song to open its properties, and later the same for modules.

- **The tooltip names what it opens, it does not hold it.** The attribute `data-tip-opens` has a kind and a name, and the thing is looked up at the click (`openedBy`), so that it is as it is then. What is open in the song opens in place.
- **What is not open is shown in the same dialogs, over a copy.** What is changed there is kept only by *Save*, as nothing on the page would show the change, and there is no undo step for it. A built-in instrument still needs a name of its own first.
- **They lie one over another,** so that a song leads to its instrument, that to a module or a sample, and Esc goes back one step.
- **Module properties only tell.** Knobs are turned on the panel, where the change is heard. Of several modules of one kind in an instrument, the dialog has a list to choose from, as their chip is one.
- **On a touch screen** the first tap on an instrument within a song's tooltip shows its own tooltip, as before, and a tap on that opens it.

## 154. What is copied is text on the system's clipboard, and the key says where it is pasted

The user wanted to copy a module, a track or a clip in one browser and paste it in another. The plan is in [universal-paste-plan.md](universal-paste-plan.md).

- **Plain text, in the form of the app's files,** as a type of our own would not get from one browser to another.
- **Copying is done at once,** in the `copy` event of `execCommand`. That asks for no permission and works in a frame, but only right after a click or a key, so samples are read and cut without waiting. 30 MB takes well under a tenth of a second in Chrome and Firefox.
- **Pasting waits for the browser's `paste` event,** which needs no permission either. It cannot tell where the user is: tried, Firefox sends it to the page rather than to what has the focus, and sends none for Ctrl+Shift+V unless a field has it. So the view says at the key press what it would do (`ask`), and a field out of sight has the focus until the event comes. If none comes in 0.3 s, what was copied in this browser is pasted.
- **The copy kept in the browser wins when it is the same one,** known by an id in the text. It has whole recordings, while the text has only the parts that clips play, which would come back as new samples.
- **What was copied before is not brought back** when the clipboard holds something else: the app says so. Only if the browser refused the clipboard is its own copy used.
- **Ids need no mark of the song they are from.** Tracks and scenes have random ones. Modules of built-in instruments do not, so a cable pasted *with cables* is made only if the module it comes from has that jack.

## 155. A copied song or instrument is its file, and pasting takes whatever can be opened

- **One text for both.** What *Copy* puts on the clipboard is the text of the file (`core/fileText.ts`), so a copy can be saved as a file and the text of a file can be pasted. The box for pasting JSON in the properties dialogs went, as Ctrl+V does the same everywhere.
- **Formats are named `noise-kitchen-…`,** as the user asked. Instrument files said `modsynth-instrument` before and are still read, but an older version of the app cannot read new ones. Copied modules are `noise-kitchen-copied-modules`, as `noise-kitchen-modules` is a library of modules.
- **An instrument goes where one is working:** in place of the one in the rack, as from its menu, and among the tracks as a new track, since replacing the sound of a track by surprise is worse than one track too many. The name of a track, once clicked, is the way to replace it there.
- **A song replaces the one at hand without asking,** as opening one from the menu does. Undo brings it back.
- **Welcome does not stop a paste,** unlike other dialogs: it is the first thing seen in the very browser one wants to paste into.
- **A copy of more than a million characters is kept in memory only,** as `localStorage` has some five million in all and the song at hand needs them.
- **Links are only read, never opened:** the song is in the part after the "#", whatever site the link names.

## 156. Menus ask the browser for the clipboard, and the assistant can read what was copied

- **`readText` is used only from a menu,** as it may make the browser ask the user. The keys go on using the `paste` event, which never asks.
- **The answer may come late,** or never. What pastes goes by how the app is when it comes, and if a menu was used twice, only the last one counts.
- **Refused, the browser's own copy is pasted,** with a message that says so. There is no box to paste into instead: the keys still work, and every tablet has *Paste* in the menu of a text field, such as the assistant's.
- **An entry is grey only when nothing can come of it,** as a menu cannot know what the clipboard holds.
- **The Song menu takes any kind,** as it is the one menu that is always there. There an instrument becomes a new track, as among the tracks. The other menus paste what they are about, and hand on the rest.
- **The assistant gets a copy as an attachment,** read by the app and told in the form it knows from the open song, rather than as thousands of characters of JSON. A track or clips are told as a song of their own. It needs no tool for this, and never reads the clipboard itself.
- **The format is described in the user guide,** which the assistant has whole, for text that stands within a question or is asked about. A test pastes the example there.
- **The tooltip that opens properties says so in a line of its own at its foot,** which stays in sight when the rest scrolls. It was there before in small grey print and was not noticed.

## 157. Capture writes what was played to a metronome that always runs

- **What is played is kept only while the metronome is always on,** as notes need a beat to be written by. Without a click there would be a tempo to guess, and a guess that is wrong spoils the take.
- **While the song stands still the metronome counts bars of its own,** at the tempo and bar length where the playhead is. It does not move the playhead, and another tempo starts it anew, with a new take.
- **The take goes back to a silence of two bars,** or to the last start, stop or jump. What was played before is most often another try. All tracks played in it are captured together, such as keys and pads.
- **In a loop only the last round counts,** measured back from the last note. A recording adds up its rounds as they are heard; here none of them was, so together they would be several tries on top of each other.
- **Played along with the song, notes go where they were heard; played alone, into the first empty bars** from the playhead on. There they belong to no place, so they must not mix with notes that do.
- **Nothing is kept during a recording,** which writes it already. What is kept is forgotten once it is captured, and when another song is opened.
- **The page flashes once as a recording begins,** if there was a wait: a count-in, or the way to a marked part. A recording that starts at once, or a loop that comes round to the part again, does not flash (`core/recordingStart.ts`).
- **The metronome has its own button,** as it is now more than a part of recording. The count-in is in its menu, as the two belong together, but it is a switch of its own and counts also with the metronome off: some want only the start, others only the click. Who had the metronome off before that has the count-in off too. Capture stands in the toolbar only while it can be of use.

## 158. How alike two sounds are is one number, with its reasons

- **`likeness` (`core/analysis/likeness.ts`) brings both sounds to one loudness first,** then compares their spectrum in bands as wide as the ear's, its course in time, the attack, and how even (noisy) it is. Loudness is told apart, as it is a matter of the mix.
- **It says where they differ most,** as a number alone tells nobody which knob to turn.
- **One note and a passage are compared differently.** A passage of music is compared by its average only, as two recordings of the same music never lie exactly over each other.
- **The assistant uses it through `analyze_sound`** (`like`, and `against` with a test note), and climbs by it. The search planned in phase 5 of [rebuild-plan.md](rebuild-plan.md) is to use the same number.

## 159. A recording gives the song its tempo, bars, key and chords, as a guess to be checked

- **Our own rules, no models and no libraries.** The user wants the app small. `core/analysis/course.ts` boils the sound down once, in a worker, to a few numbers for each moment; all the rest reads those in some hundredths of a second, so the dialog can count the music another way at once.
- **The tempo is what comes back after one beat, two, four and eight** (`beats.ts`), with a leaning to usual tempos. Others that fit are offered, and always half and double: which of them is right is often a matter of taste, and the example songs show it, as four of seventeen are found at double what is written. Where a tempo and its double fit about as well, within 15%, the slower goes first: so it was in both songs that had such a tie, too few to be sure of.
- **Bars and chords are found together** (`musicHeard.ts`). For every way of making bars, the best way through the chords is worked out, where a change costs least on the first beat; the bars whose chords read cleanest win. The bass and the drums have a small say. By rhythm alone fewer bars were right.
- **The backbeat has a say of its own.** In a funk track the chords and the bass moved half a beat before the bar, and so the beats were put halfway between the real ones. A snare on two and four, louder than all else, now speaks against that. The harmony still wins where no backbeat stands out.
- **The harmony is what holds on, the bass its average.** Notes are taken by the middle of their strengths over a beat, which leaves drums out. Basses are often short, so there it is the average, and the lower the more it counts.
- **Even music gets one tempo, and its recording a tempo of its own,** so that it follows if the song's tempo is changed later. Music that drifts gets tempo changes at bar lines, as few as keep every bar within 20 ms, and the recording is left as it was played.
- **An even beat wins where it explains the music about as well** (`evenBeat` in `beats.ts`). Strings and voices swell, which draws the followed beats up to 0.2 s away, so a song at exactly 80 got tempo changes. An even beat that catches three quarters of what the followed beats do is taken in their place: truly even songs reach 0.8 or more, those whose tempo moves 0.65 at most. What is slowed down for a few bars is then not followed either.
- **How weak a beat may be depends on the length.** Chance fits a tempo less the longer it goes on, so a soft song of three minutes needs only half of what half a minute does.
- **Only the stretch of the recording changes** (`core/heardSong.ts`). What comes after it in the song has its tempo, bars, key and chords back. Alone in the song, a recording gives its tempo to all of it.
- **Nothing is written before the user has seen it,** and can hear it with clicks. There is no switch that does it as a file is opened.
- **How good it is** is measured on the example songs by `tools/heardTrial/`: half a minute of each. When this was written: tempo right in 11 of 17 and double in 4, bars in 12, key in 12 and it or its relative in 15, chords 86% of the time. Real recordings, with singing and distortion, will do worse.

## 160. Drums and bass are written as notes only where the pattern of the bars speaks for them

- **Each drum is known by what notes do not do** (`core/analysis/drumsHeard.ts`): a kick swells in the lows and is gone from the range above them within a tenth of a second, a snare leaves noise all over the middle, a hi-hat lifts nearly all of the top at once. A share of a range must rise, not its sum, as a plucked note raises only its harmonics. Learning the drums from the song itself (templates that adapt) was tried first and did worse.
- **The bars have their say.** A weak hit counts if the same place in the bars around has that drum, and a lone one does not. A hi-hat under a snare cannot be heard, so it is written where its pattern goes on.
- **A drum is written only if three of five of its hits come back** a bar or two away. In songs with that drum at least 77% did, in those without mostly under 40%. Where between half and three of five do, those are written without the strays. The rest is left out, and the user is told which: a missing drum is better than wrong ones. Cymbals and plucked strings with a steady pattern can still pass for hi-hats.
- **Hits are found in a worker, without the beat;** the beat comes in later, so another way of counting needs no new listening. The bass is read from the course that is kept already, which takes some hundredths of a second.
- **The bass is one line through sixteenths** (`bassHeard.ts`): in each the note whose harmonics stand out, with a price for every change. A note is struck again only if the note itself swells, so that a kick over a held bass is none. Where the notes found are a small share of the lows there is no bass, and nothing is written.
- **Notes lie over the recording, where they are heard.** If three quarters of them are within a few hundredths of a beat of the song's sixteenths, the song was made to fit it, and they go exactly there; those that are not near stay, such as triplets.
- **What is taken for a drum in a quiet passage is no drum.** A voice counting before the drums begin gave snares and hi-hats all through the intro of a real recording. So kicks and snares count only in passages where they are near their usual loudness, and hi-hats beside faint ones only if nearly all come back.
- **A kick with nothing else in the lows is measured by others like it.** Where a bass plays, that is what makes the lows loud, and a break of drums alone, ten decibels quieter, lost all its kicks.
- **A drum may come back every other bar.** Counted twice as fast, a figure of one bar takes two, and a kick that was sure at 76 was left out at 152. So a drum also counts where nearly all of it comes back two and four bars away. Try both counts when changing any of this.
- **A passage of very quiet notes is no bass,** but the ringing of drums that play before the bass begins. The whole passage is judged, as single notes of it are as loud as those of a real quiet bass: a limit for each note let some through when the same song was counted twice as fast.
- **How hard a snare is struck is told by its stroke,** not by the noise it leaves, which is much the same for a soft tap. Drummers play such taps between the strokes, and they are written, but softer.
- **The bass is measured by the bars around it,** not by the whole recording, so that it is found under a quiet beginning too, and a tone a fifth below a note speaks against it: under a guitar's fifth, the lower note is the bass. That cost about one percentage point on the example songs, which have no such guitars.
- **Drums keep their pitches when the recording is transposed,** as a pitch there names a drum.
- **The assistant's `addPart` names a clip, not a sample,** as the notes belong over the recording, unlike `addMelody`, which may put a hummed tune anywhere.

## 161. A recording is rebuilt from what was heard in it, and what was not heard clearly is missing

- **One dialog for all of it** (`ui/tracks/rebuildDialog.tsx`), with the fields of *Find tempo and chords…* (`heardForm.tsx`), as nothing with a pitch can be written before the beat is settled. The rules are in `core/rebuilt.ts`; everything is one undo step.
- **Chords come from the chord row, not note by note.** Reading all notes at once was right about half of the time. The clip follows the row, so a chord put right there is right in the track too.
- **Their rhythm is one bar, heard over all bars** (`core/analysis/rhythmHeard.ts`): where the notes of the chord grow louder. A single bar tells too little, and the places are only taken where they differ clearly; else the chords are held.
- **No chord where only drums play.** The chord finder always finds one, as ringing drums have some pitch. In the drum passages of a real recording the notes of the chord had 8 to 17% of their usual strength, in the softest music at hand 20%: the limit is 18%. This also cleans the chord row of *Find tempo and chords…*.
- **The lead is mostly left out** (`leadHeard.ts`). Taken as the topmost of what sounds, it was right 10% of the time on the example songs, and 3 to 6 times in ten even where one voice made most of the sound. But there nine of ten notes were at least really played, by some instrument. So it is written only in bars where one voice makes 60% of what sounds over the bass, and only if at least half of all bars are such. One of the seventeen example songs has a lead by that rule, and none of the real recordings.
- **Parts are found by loudness, not by chords** (`formHeard.ts`): the lows, the middle and how much is struck, four bars before and after each place. Many songs keep the same chords throughout. They are named by letters, as whether something is a verse or a chorus cannot be told.
- **The recording is muted** when its track holds nothing else: the draft can only be judged alone, and one press brings the recording back.
- **The assistant changes the sounds only,** at whatever level it is set to: its last pass compares some bars with the same seconds of the recording by `likeness`, which means nothing if the notes were changed as well.
- **Bars that begin half a beat off stay a known weakness.** In a song whose snare falls between the kicks, the backbeat rule of decision 159 puts the beats on the snare. Other rules for the backbeat were tried on all example songs and real recordings: each that mended it broke others. The buttons in the dialog are for that.

## 162. An instrument is matched to a sound by playing it a few hundred times

- **The knobs are searched in two ways** (`core/knobSearch.ts`): first one at a time, each with steps of its own, which quickly gets rid of what is plainly wrong; then a cloud of tries around the best place (CMA-ES), which learns which knobs go together, as Cutoff and Env do. In the bench the first way alone got stuck, and the second alone came less near with as few notes.
- **Only knobs that shape the sound** (`shapingKnobs`): no tuning, no switches or models, nothing about how it is played, and no knob for a jack with nothing in it. Those that matter most, at most ten, are found by turning each once.
- **How long the key is held is searched too,** as a recording does not tell it, and a wrong length would be made up for by the envelope.
- **Turns that gain nothing are put back** in the end, so that what the dialog tells is what mattered.
- **Several instruments are each tried with their knobs turned once** before the nearest are searched on from: how one sounds untouched tells little of what it can do. For a plucked sound the best of the basses came to 68 of 100 without that, and to 83 with it.
- **The clock of the modules ticks half as often** while a note is rendered. In Firefox a render waits for the page at each tick, and a note took up to ten times as long.
- **A processor closes its port when destroyed, and a render takes its engine apart.** In Firefox an open port keeps the processor and its whole audio context, about 7 MB for each note. The live app lost memory the same way with each instrument replaced.
- **What the user changes during the assistant's search stays.** The song is free until the assistant's first edit, and a search takes over a minute, so only the knobs that were turned are written into the instrument as it is then (`matchedOnto`). If the track got another instrument meanwhile, nothing is written.
- **It needs a note that sounds alone.** With other instruments under it, the search would bend the sound towards those.

## 163. The rack shows what comes to a module without a cable

- **The rule is in one place** (`core/songFeeds.ts`), beside `noteTargets`, and worked out on the instrument as the engine plays it, so that bypass and sub-patches need no rules of their own. A sub-patch shows what the modules inside it get.
- **A module that keeps to the song's tempo says so in its definition** (`ModuleDef.inTime`), with the input that takes its place when patched. A test finds each module that has a `SongFollower` without it.
- **A badge, and not a cable drawn from nowhere.** A cable can be unplugged and coloured; this cannot. The jacks it stands in for have a small arrow, so that nothing on the panel moves.
- **It says who sends,** as the names of tracks are what the user knows.
- **What comes is shown as voltages** (`AudioModule.fed`): `Engine.volts` counts it at an input beside the cables, so the jacks a module has are lit and read by themselves. A module without such inputs shows virtual jacks (`ui/virtualJacks.tsx`), which are not jacks to the cables at all.
- **The voltages are worked out from the notes and the song's place,** not measured: they are what would have to come in, before Glide, bends and vibrato. Notes played by hand count too, as they make the sound as well.
- **What is only kept from the last note gives no light.** The pitch and velocity voltages do stay after a note, and are told, but a light would say that something still comes in.
- **QUANT and RETURN have none:** chords are not a voltage, and what comes to RETURN is what its outputs show.

## 164. The size of the controls is CSS zoom on what holds them, never on the page

- **Zooming the whole page would zoom the music too,** which has its own zoom, and every drag there counts in pixels. So `35-control-size.css` lists what is resized, and leaves out the rack, the lanes and the editors.
- **Nothing is made smaller twice.** Controls lie in each other, as a menu in a toolbar. `--cz` tells what size a thing already has, and each takes only what is missing.
- **Boxes the app places by pixels of the window keep those pixels** (menus, dialogs, the ⋯ panel): only what is in them is resized. So placing, dragging and resizing them needed no change.
- **What counts in pixels with such controls asks `controlSize()`:** the width of the track heads, the room of a palette, how much fits in a toolbar.
- **At the usual size nothing is written on the page,** so nobody who leaves the setting alone can meet a fault of it.
- **Only in browsers that tell places after zoom as they are on the screen.** Older ones gave them as if there were no zoom, and menus would open in wrong places. It is tried out with an element, as a version number tells little.
- **Marks on the ruler stay as they are,** as they lie on the timeline.
- **`text-size-adjust` is `none`, not `100%`.** Safari on an iPad otherwise ends its styling by setting text back to the size it was given, before zoom (`adjustmentForTextAutosizing` in WebKit's `StyleAdjuster.cpp`): boxes were made smaller and their text was not. Fields to type in were right, as they hold no text of their own there. Chrome shows nothing of it, so check on an iPad.

## 165. Tries of a search share an audio context, as tracks with channels of their own

- **Firefox gives the memory of an offline context back late,** so a search that made one for each note grew to gigabytes. Six notes now play as six tracks of one song, each into two output channels of its own (`Engine.separateTracks`), past the master volume.
- **Six together, three such contexts side by side.** A context runs on one thread: all six alone were twice as slow in Firefox, and three beside each other as fast as before.
- **At most 16 tracks apart,** as browsers take 32 channels.
- **It eases the memory, but does not cure it,** as the walk of one knob at a time needs each answer before its next try. The figures are in docs/rebuild-plan.md.

## 166. Sounds of a recording are cut where they stand alone, never separated

- **Separating instruments needs a trained model,** which the app does without. A moment where little else sounds needs none.
- **Every sound says whether it stands nearly alone or has traces of others,** and can be heard before anything is made. The app offers the worse ones too, as the user's ears decide.
- **A drum is judged by what is there just before it and when it has rung out,** a note by what lies between its harmonics. So something struck in the same instant and ringing as long as a drum cannot be told from it.
- **Below a hi-hat or snare everything is filtered away,** as nothing of theirs is there. The bass goes with it.
- **A loop is a whole number of waves, its end blended into what came before its start.** None where the note is not steady: a sample that ends is better than one that flutters.
- **Not for chords:** a sample of a chord is always that chord. And KIT cannot fill in for a drum that is missing, as it would strike all the others too.

## 167. A jack that carries several channels looks different now, not by its kind

- **Round, with a wide hole and a ring of pins,** and so are the plugs of the thick cables.
- **It goes by what it carries at the moment** (`wideJacks` in `core/poly.ts`). Most outputs of polyphonic modules carry one voice until a thick cable is plugged into the module, and any input takes both kinds of cable. A jack that always looked polyphonic would promise what is not so.

## 168. The colour of a module is worked out from that of its category

- **The user chooses one colour for a category; each module is an offset from it,** in hue and lightness, as before. So the modules of one category can still be told apart in any colour, and no list of 59 colours is needed. Or one colour for all, without offsets.
- **It is a setting, not part of an instrument.** Definitions give their colour when asked (`liveColor`), so whatever makes a copy of a definition must use it again, or the copy keeps the old colour. What shows modules uses `useModuleColors`.
- **Cables, tracks and sections keep their colours in the song,** so there a button gives the chosen ones to all (`core/applyPalette.ts`), as one undo step. A colour that is in the palette stays. The others take those not in use yet, so that changing one colour of the palette changes just the cables that had it. Where all fit already, or all have one colour, the palette is dealt out in turn: otherwise a song once made all red could never get several colours back, as red is in the default palette.
- **Sections and scenes lose the colours given to them one by one,** as the palette then colours them by their names.
- **A theme gives its colours to everything only if the user ticks that** (`ui/themeEverywhere.ts`), as the colours in a song are the user's. Themes suggest none for modules, so each category takes the nearest colour of the theme that no other category has. A colour that fits already stays, as the button's dealing out in turn would shuffle colours at each change between two plain themes.

## 169. The drums shown belong to the instrument, and a hidden drum is left alone

- **`Patch.drums.shown` says which drums have a row** (`core/drumLayout.ts`), beside `Patch.gm`: it says something about that kit, so Undo, files, links and copying carry it. It is missing until the user chooses, and the view then works as it always did, with rows added as drums are used.
- **It changes no sound,** so a frozen track is not rendered again: what a recording depends on counts modules and cables only.
- **Once drums are chosen, one that is played gets no row by itself.** The choice would mean little otherwise. A line under the rows tells of it (`ui/roll/hiddenDrums.tsx`), as it does of drums with hits in the clip.
- **"All" means all that is seen.** Selecting all, quantizing, humanizing, stepping through hits and the velocity strip work on `useNotes().seen`, so that nobody deletes or moves what they cannot see. `RollRows.rowOf` gives a pitch without a row that of another, so whatever draws notes must ask `has` first.
- **Another drum kit on the track takes the choice over** unless it has its own (`withLayoutOf`, in `swapInstrument`), and other instruments do not. The kits of the app have none.

## 170. A pad is known by its place, and what it plays is written as the drum

- **`Patch.drums.pads` gives a drum, or `null` for silence, by the pad's place from 0** (`core/padMap.ts`), not by the note it sends, so a layout works with another controller. The device says which note is which place: `MidiDevice.padNotes`, taken as 36 to 51 for one the app does not know. A pad without an entry plays what it sends.
- **`PadInput` changes the note before anything hears it,** so recordings hold ordinary General MIDI drums. `PadPlayer` remembers what each pad started, as the layout may change while it is down, and lets a drum go on while another pad holds it.
- **Moving a drum to a pad swaps the two,** so that no drum loses its pad by a move. A drum on two pads has to be asked for (*Also on*).
- **A pad is chosen by striking it** while its field has the focus: `MidiPorts.claim` with `first` takes the message before the pads play. The field gives up the focus once chosen, or the next pad struck to hear it would be chosen too.
- **The caps and the marks in KIT show only where pads are known to be there:** on a controller the app knows, or once pads are chosen. Any keyboard on channel 10 would otherwise put numbers on all rows. They go while the pads launch clips.
- **KIT gets the layout through `DrumLayoutContext`,** as a panel knows its module and not the instrument.

## 171. Pads are lit by their drum, and those of an unknown controller are taught by striking them

- **`padLights` gets what each pad plays beside the note it sends:** the note says which lamp, the drum its colour and when it flashes. A pad that plays nothing is dark, so that the lights show the layout.
- **What was taught is about the hardware,** so it is kept in this browser by the name of the port (`modsynth.padPlaces.v1`, so in backups), and is no undo step. *Forget* takes it back.
- **A pad is taught with its channel.** Many pads do not send on channel 10, and then were keys to the app. Those taught are pads on any channel, which a keyboard on the same channel cannot be told from: the panel says so.
- **A device never changes.** When its pads are taught, `MidiPorts.refresh` lets go of what is held and makes the device anew, so that whoever shows devices sees a new one and draws again.
- **A device the app knows is not taught:** its class has its pads.

## 172. Full MIDI access is asked for wherever a question comes anyway

- **Firefox answers `prompt` to `permissions.query` for MIDI, also for an access it then gives without a question** (seen in Firefox with an empty profile and MIDI allowed for all sites). `MidiPorts.open` used to ask for full access (SysEx) only if that was `granted`, so in Firefox the display and the pads of a controller stayed off after each reload, though the user had switched them on.
- **So where the user wants it, `open` asks for full access at once,** and takes the usual one if that is refused. Only `openIfAllowed`, which promises no question, still goes by what the browser says.
- **Settings say so** when the switch is on and the access is not there.

## 173. New drum kits can start with a layout the user chose, and the assistant can lay one out

- **The layout of new kits is a setting** (`settings.newDrums`), taken from the kit at hand by a button in its panel, or chosen in Settings with the same list. It is copied into a kit as it is added; changing the setting later changes no kit there is.
- **What was chosen closest wins:** the kit's own layout, then that of the kit it takes the place of, then the setting.
- **Only what the user adds gets it:** a track, another instrument, or a KIT on a rack without one. Songs opened or imported from MIDI do not, as their drums would be hidden by a choice made for others.
- **The assistant has one operation, `drumLayout`,** whose pads are counted from 1 as the user sees them, and which sets just the pads it names. It moves no drum off another pad by itself, unlike the panel, as what it says is then all that happens.

## 174. The models offered come from the account, and each request holds only what its model takes

- **The user asked for the latest models and a free choice.** With an API key all models that `models.list` gives are offered, the newest of each line first, so a new one needs no new version of the app. No id can be typed, as the list has them all. On a Claude plan there is no such list, and the three newest known are offered.
- **What a model takes is `ClaudeModel.can`** (`core/ai/models.ts`): from the API's own words where it tells, else from the line and version in the id, a newer model than those known counting as the newest known. `requestFor` goes by that alone.
- **A model that is gone is replaced by the newest of its line,** never by one of a dearer line that the user did not choose.
- **The default is Claude Opus 5.6.** What a browser has kept stays: who used 5.5 goes on with it until they choose. Opus 5.6 and Fable need what is sent to be kept for 30 days, which Settings says.
- **Prices are the app's own table,** as the API does not tell them. A model without one is offered all the same, with its cost left out and said to be. The list compares models by one typical answer (`typicalCost`), the same for all, sized from the app's tools and instructions; it is no forecast.
- **`prefix_mismatch_behavior: 'drop_block'` is always sent** where it is taken. Opus and Sonnet 5.6 refuse a conversation whose tools or instructions changed since, and here they do: web search is switched, or a conversation kept meets a newer app.
- **While a search still runs on the server, what the user sent meanwhile waits,** as the next message may then hold only the results of tools.
- **An older model gets the conversation in a form it knows** (`core/ai/messagesFor.ts`): a summary told in words where it knows none. What is kept does not change.
- **The key's field is a sign-in form to the browser,** with a hidden name, so that password managers fill it in and offer to save it. The app still keeps the key in memory only (decision 48).

## 175. Lyrics are lines with a beat each, set by tapping

- **A line has a beat, not a time** (`Song.lyrics`, `core/lyrics.ts`), so the words stay with the music when the tempo changes. It is the beat as written; the swing is counted when it is shown and taken away when it is tapped.
- **A line may be without a place,** as words are written before anybody knows when they are sung. It shows dimmed and is never lit. The places of the others rise along the text; whatever breaks that loses its place, never its words.
- **A line lasts until the next.** An empty line with a place is a rest, and one without is only space between verses.
- **Editing the text keeps the places** by comparing the old lines with the new ones, as people paste and correct whole texts. One or two lines changed at a spot count as reworded; more are other words, and get no places by guess.
- **A tap goes by what is heard** (`Engine.heardBeat`), not by the playhead, which is ahead where the speakers are late.
- **All taps in a row are one undo step,** until something else changes the song.
- **Rearranging takes the lines along with their beats.** A line without a place goes with the one placed before it, once only, and stays in the text when that one's bars are deleted: nobody has said where it is sung, so nobody asked for it to go.
- **The view lies over the panes, which stay as they are under it** (`cover` in `ui/splitView.tsx`). To the tracks it is as if only the instrument showed, so they draw nothing meanwhile.
- **While launched clips play nothing is lit,** as the song is then at no place of its timeline.

## 176. Words with times belong to their line

- **`LyricLine.words` counts characters and beats from the line's own start,** so moving, copying or shifting a line needs to know nothing of them. A reworded line loses them, as they would point into other text.
- **Only files bring them.** Tapping sets whole lines: tapping words is hard to do well, and a lit line is enough to sing by.
- **LRC files count seconds and the song counts beats,** so a file is read with the tempo of the song at hand. Two lines never get one time, in either direction, as their order would be lost.
- **A drag in the row stops at the lines beside it,** unlike a tap, which takes away the places that are in its way: a drag is a correction, and must not undo others.
- **Full screen is the page's own,** with the view laid over it, so that menus, messages and the undo keys work there. Where the browser refuses, the view fills the window.

## 177. Lyrics in MIDI files are read leniently and written plainly

- **Either line break ends a line, wherever it stands,** before or after a syllable, as programs differ. Two in a row are the space between verses; one some time after the last word says that nobody sings from there.
- **One source only:** the track with the most lyric events, or else the karaoke track with the most texts. Files often hold both, saying the same.
- **Texts are words only in a karaoke file,** known by its slashes or its mark `@K`. Others are remarks and stay in the description.
- **Syllables without any spaces are joined with some,** and a hyphen at the end of one joins it to the next, as notation programs write them. A file without line breaks gets them at pauses.
- **The user sees the first lines before they come in,** as old files in other codings than UTF-8 and Latin-1 come out as nonsense, and nobody can tell that but a reader.
- **They come only with a new song.** Parts added to a song at hand leave its own words alone.

## 178. Finding the lines in a recording goes by pauses only

- **There are as many phrases as lines, by definition:** the longest pauses are taken for those between lines, one fewer than there are lines. No threshold for a pause needs choosing, and breaths within a line do no harm.
- **It says how sure it is:** the shortest pause between lines must be clearly longer than the longest within one. With fewer phrases than lines nothing is offered, as any guess would be wrong from the first line on.
- **It hears no words.** That would need a model, which the app does not carry.
- **The assistant may not write down the lyrics of existing songs from memory;** its tool says so. While it improves a song, the words stay unless everything is free (`keepRule`).

## 179. A song's other lyrics lie beside the ones that show

- **`Song.lyrics` are always the ones that show.** `Song.lyricSets` names all of them in order, and holds the lines of the others only. So the row, tapping, files and MIDI go on reading one field, an older copy of the app shows the right words, and nothing is kept twice.
- **Which one shows is part of the song,** saved with it and an undo step, as the row, LRC files and the assistant all mean that one.
- **A song with one text has no names at all.** They come with the second, and go with the last but one.
- **Each has its own times,** as a translation often has other syllables. A new one starts as a copy, and a text pasted over it line for line, with the same empty lines, takes its times: that is what a translation looks like, and other words rarely do.
- **A MIDI file holds one,** chosen as it is saved. The recommended practices of the MIDI Association and Yamaha's XF format name the character set of a file's lyrics, but as far as could be read no way to tell several apart (the full text of RP-017 and RP-026 needs an account). Programs would show both at once, or either.
- **What improves a song may change none of them** (`keepRule`), and rearranging takes them all along.

## 180. Present: the lyrics over a visualizer

- **One view for showing a song,** with the lyrics and a visualizer as two things that can each be left out. Both are on at first. A song without words still has something to show, and making the lyrics stays in the same place, as it is done while listening.
- **What is on belongs to the browser, not to the song** (`presentLyrics`, `visualizer` in the settings). Which of several lyrics shows is the song's (decision 179).
- **The words come first.** Behind them the picture is drawn at 55%, at half of that in the middle, and the letters have a halo of the ground's colour. Measured with a dense song and without counting the halo, the least contrast was 6.8:1 for coming lines and 4:1 for sung ones, where large text needs 3:1. Look at that again when adding a visualizer.
- **Nothing flickers:** the levels rise and sink over some frames, and nothing flashes with the beat over the whole screen.
- **Drawn on a plain canvas,** of at most 900,000 pixels, by copying soft shapes made once for each colour. That needs no library and no WebGL, and works in every theme.
- **A visualizer gets the sound and the notes, not the engine** (`Frame`), so that a new one is a class with one method.
- **A rest is counted down where it stands in the text,** and not in a corner as at first, where nobody saw it; and from one second on, as a bar is no trouble when it is short.
- **The progress bar in the toolbar moves the song where no timeline shows,** as there is no view for it to move then.
- **The toolbar's tool keeps the id `lyrics`,** as pins are kept under it.

## 181. The app is under the AGPL, and what is made with it is not

- **AGPL 3 or later, in place of Apache 2.0,** so that changed versions stay open, also those that only run as a website, which the GPL alone would not ask for. Copies released before keep the Apache License.
- **An exception for what users make** (`NOTICE`, as an additional permission under section 7). A song file or a link carries copies of the built-in instruments, and without it one could ask whether the license reaches the song. The example songs themselves are not in the exception.
- **`LICENSE` is the FSF's text, unchanged,** so that GitHub and other tools know it. What is our own is in `NOTICE`.
- **Both texts are inside the page** (decision 33), as the license must go with every copy, and the build is one file.
- **About links to the source code,** as section 13 asks of a changed version. Whoever publishes one changes `REPO_URL`.
- **New libraries must go with the AGPL 3:** MIT, ISC, BSD, Apache 2.0, LGPL 3 and GPL 3 do; GPL 2 only does not.
- **Others' code belongs to them.** What they allow is in decision 182.

## 182. Contributors agree to a license agreement, and keep their copyright

- **A license agreement (`CLA.md`), not an assignment of copyright.** It leaves the maintainer as free to change the license or to sell another one, asks less of people, and also works where copyright cannot be transferred, as in Germany.
- **It promises something back:** what is in the public source code stays available under an open source license.
- **Agreeing is a box in the pull request** (`.github/pull_request_template.md`). Merge nothing from others without it. A bot that keeps a list of who agreed can come when there are contributors.
- **It follows Finnish law.** The app's own license names no law: the AGPL does not, and allows no further restrictions to be added.
- **A changed agreement gets a new version number,** as each contributor is bound by the text they agreed to.

## 183. The address can open a song by name, present it and play it

- **Three parameters that work alone or together:** `song`, `present` and `play`, as in `?song=Eisenherz&present&play`. The last two also go with a share link, or with the song that is open.
- **One press is asked for.** No browser lets a page fill the screen without one, and most do not let it play. A dialog says so in plain words, rather than a full screen that silently fails. Only sound that the browser allows starts by itself.
- **A name means the example song first,** then one saved in this browser, so that a link opens the same song for everybody. Since decision 186 `mine` beside it asks for the user's own.
- **Only names, no addresses of song files.** Loading files from anywhere would have to be let through the page's security policy (decision 46), and a share link already carries a song.
- **The parameters are taken out of the address once read,** as share links are, or a reload would open the song again over the user's changes.

## 184. Sound that is over ends, and undo shares what did not change

Safari on an iPad closed the page now and then, mostly while the assistant worked on Eisenherz. Measured in Chrome with that song, as there is no Safari to try here:

- **Processors never ended.** An AudioWorklet processor lives for as long as its `process` returns true, connected or not, and ours always did. Each time the song was opened anew, 55 more stayed, with their delay lines, and went on computing until the page was closed: after five times 255 ran instead of 35. A module that goes now tells its processor to end, which lets go of its sound at once.
- **An undo step after an assistant's edit was a whole copy of the song.** Steps are snapshots that share what did not change, but the assistant's edits pass the song's gate (`sanitizeSong`), which makes all of it anew: 0.6 MB each, 114 MB for 200 steps, even for one fader. `shared` (`core/shared.ts`) puts back the parts that are alike: less than 1 MB for 200 such steps. Changing every note of the song still costs what the notes take.
- **`shared` never makes one object of two equal parts of a list.** Notes have no ids and are known by being the same object. So a list without ids is shared whole or not at all.
- **The load was timed over and over.** Each change of an instrument rendered the song in four audio contexts, also between the edits of one answer. It is now two, and not before the answer ends.
- **The code of processors was kept once more for each context,** as the blob addresses were never revoked.

## 185. Undo survives a reload, and each tab has its own song and steps

- **One log for each tab, in IndexedDB.** Two tabs writing one log would mix the steps of two songs. The tab's name is in `sessionStorage`, which lasts over a reload. Duplicating a tab copies it, so a name counts only while a Web Lock is held on it, which one tab can do and which the browser lets go of when a page ends, even by a crash. A duplicate takes a name of its own and starts with a copy of the log.
- **A tab gets its own song back,** from `sessionStorage`. Before, all tabs saved to one place, and a reload could bring back the song of another tab. A new tab still opens the one saved last by any.
- **A log goes only with its song.** If the two differ and both are this tab's, the page closed before the last changes were written, and these become a step, *Latest changes*. Else the log is let go of. A new tab goes on with the log of a closed one only if the song is exactly the same.
- **A song is stored in parts,** tracks, instruments and clips, each once: a fader writes about 5 KB. One value with all steps would keep the sharing too, but would have to be written whole at every change.
- **Only the nearest 50 steps, and none beyond a deed.** What is read back is in memory again, which a tablet has little of. A deed, such as deleting a saved instrument, is code and not data, and the library may have been changed by another tab since.
- **Not in backups,** as frozen tracks are not: it is a convenience, not the user's work. Without room, locks or storage the app works as before, with undo until the page closes.

## 186. An example is known by a mark, not by its name

A new example, as *Eisenherz* was, can get a name that a user has already used. Their own song could then not be saved, and was mixed up with the example in the menus, in *Reload* and by the assistant.

- **`Song.example` and `Patch.builtin`** hold the name of the example it was opened from, or `false` for the user's own (`core/origin.ts`). They go wherever the song or instrument goes. Renaming makes it the user's own for good, also if the old name is typed back. A mark that names no example of today, after one was renamed or removed, counts as the user's own.
- **`false` is kept too, and not only the mark left out.** Without either, something is from an older version and has to be guessed about; with `false` nobody guesses again at each reload.
- **What is saved in the browser is always the user's,** whatever mark it was saved with.
- **Older songs are told apart as they are read.** From a file or link, the example is the one with the same notes. The song that was open is taken for the example, unless its notes are those of the one saved under the name. An instrument is the built-in one, unless it is more like the one saved: first by its modules, then by its knobs. A user's own song that was wrongly taken for the example is mended with *Replace yours*.
- **Saving an example over the user's own is a button of its own, *Replace yours*,** in Song and in Instrument properties. *Save* and Ctrl+S never do it, as it may be a mistake.
- **Names for new examples were not reserved,** and nobody's song is renamed: we cannot know what users have saved, and they look for their song by its name.
- **The address opens the user's own only with `mine`,** so that a link still means the same song for everybody. The assistant takes the user's own first, as before, and the example with `example: true`. *Rebuild as tracks* always takes the built-in instruments.

## 187. One measurement is one render, and a question is kept as it is asked

After decision 184 Safari on an iPad still closed the page while the assistant balanced the mix of *Eisenherz*. That there is too little memory is a guess, as Safari tells nothing and cannot be tried here; what could be counted was that `measure_song` made 31 audio contexts for that song, and the assistant measures again after a change. With what follows, the same requests went through on the iPad without a crash (2026-12-28).

- **All tracks are read from one render of the whole mix.** Each strip also plays into two channels of its own (`Engine.copyTracks`, `renderToRead`), up to 15 tracks as browsers take 32 channels. Tracks that rest in those bars share further renders of where they play. The mix is rendered without the limiter, which cost a second context each time. *Eisenherz* takes 3 contexts now, and 11 seconds instead of 17 in Chrome.
- **The heaviest tracks are timed one after another in one context** (`measureParts`), which changes its rack while the render is paused. Firefox cannot pause a render, and still takes one for each.
- **A track is read before the shared effects and its group,** as these are mixed for all. They have lines of their own instead, which also tells when the hall itself is too loud. `againstWhole` differs by 0.2 LU at most in *Eisenherz*.
- **Levels include the limiter's lift** (`LIMITER_LIFT`): browsers' compressors make all sound 1.9 dB louder, and so are what is heard and exported. Whether the limiter is pressed goes by the level before it. That was judged with the lift before, and so too strictly.
- **The conversation is written as a question is asked,** not only as its answer ends. One found without an answer gets a note that the page closed, for the user and for Claude, whose changes may be there.

## 188. A quiet export needs no second audio context, and files are packed in pieces

Exporting stems rendered each track in two audio contexts, one of them only for the limiter (decision 86), and held the whole sound three times over: 80 MB each for the three and a half minutes of *Eisenherz*, which has nine stems. That could close the page on an iPad as measuring did (decision 187). Nobody has seen it do so: this comes from reading the code. With what follows, exporting *Eisenherz* on an iPad went through without trouble (2026-12-28).

- **The limiter is worked out where it does nothing but its fixed lift.** Below its threshold the browser's compressor only makes the sound louder by one gain and later by some frames. `limited` does the same to the mix in its place when the mix never peaks over 0.6. Most stems are that quiet; a louder mix goes through the limiter as before.
- **The gain and the delay are measured, not written down,** once for each sample rate, with a click and some noise. A browser whose limiter does more than that to quiet sound is noticed by it, and always gets the second context. Firefox is one: its limiter changes the shape of quiet sound too. What Safari does is not known. In Chrome the two ways differ by less than 0.0000001 in all stems of *Eisenherz*.
- **What is rendered is given as a `Sound`,** the channels as they lie in the buffer, not copied into a new one. `limited` uses up the mix it is given.
- **Files are made and packed in pieces of 4 MB.** The bytes go to a `Blob` as they come, and `ZipWriter.addBlob` reads them back a piece at a time for the checksum.
- **Stems are not rendered together,** as the tracks are for measuring: each has its own share of the hall, and nine whole tracks in memory at once would take more than is saved.

## 189. Notes are copied as a clip

The chosen beats of the piano roll got a menu that selects, copies, cuts, pastes and deletes their notes (`core/noteCopy.ts`, `ui/roll/useRangeMenu.tsx`).

- **There is no new kind of copy.** A copy is a clip as long as the chosen beats, with only their notes. So it can be pasted on a track, in another browser or for the assistant too, and a clip copied on the timeline can be pasted into the piano roll.
- **A note belongs to the beats it starts in,** so cutting two stretches side by side never takes a note twice.
- **Pasting adds,** from the start of the chosen beats on. Only a note on the very same pitch and beat is replaced, as two would sound as one that is too loud. What would come after the end of the clip is left out.
- **A right-click on a note still opens the menu of the selected notes.** In the chosen beats, an empty place and the bar numbers open the new one; beside them, both open that of the notes. Both paste at the place clicked, on the grid; from the bar numbers the new one pastes at the start of the chosen beats.
- **The chosen beats are part of the song:** they are its loop (decision 191). So choosing them is an undo step of its own, which a `Deed` outside the song could not be without cutting off what Undo keeps over a reload, and they are there after a reload. **Selected notes** are no part of it: they are kept for the tab only, like where a view is scrolled to.
- **The keys mean the selected notes. Ctrl+C alone means those in the chosen beats without any.** Delete and Ctrl+X did too, until the beats were the same in every clip (decision 191). Choosing beats on the bar numbers lets go of the selection, so that Ctrl+C after it copies what was just chosen.
- **A drag of the chosen beats moves them with the selected notes in them** (`ui/roll/rangeDrag.ts`), as one undo step. Without any it moves only the beats: it took all their notes at first, but the beats are the loop too, which is moved without wanting to change the music. Notes already where they land stay. To choose others, drag from beside them.
- **A double-click on the chosen beats selects their notes,** or lets go of them if all are selected; a click does nothing, as it did select them at first and that was in the way.
- **A loop that plays follows the beats chosen meanwhile** (`Transport.movePassage`), once the drag ends. A recording keeps the beats it began with.
- **An end of the chosen beats can be taken from a little outside it too.** A press right beside it began a new choice from there, which looked as if the other end had jumped.

## 190. A clip made shorter loses the notes past its end

They used to stay in the clip, unheard, for when it was made longer again. The user asked for them to go: they came back unasked for, and lay in the way in the piano roll.

- **A note that only reaches over the end is cut there,** which sounds as it did before. One that starts at the end or later is removed.
- **Linked clips share their notes but not their length,** so notes that another of them still plays stay.
- **A repeating clip loses nothing** until it is shorter than one round.
- **Only the user's hand does this,** at the end of a clip or with Shift and an arrow key. Splitting, trimming the start and the assistant still keep what is out of sight.
- **During a drag nothing is lost:** each move starts from the clip as it was, and the drop is one undo step.

## 191. The beats chosen in an editor are the loop of the song

The piano roll and the recording editor had chosen beats of their own (`Song.chosen`, for one clip at a time) and a Loop of their own (a setting), beside the loop of the song. The user asked for one: chosen in one instrument, it shows in all, on the strip over the tracks, and over their lanes.

- **`Song.loop` is all there is.** `rangeIn` gives it in beats of a clip, on or off, and `withRange` puts it there. It is shown where it is, so it may reach out of the clip. A clip it does not touch shows none, and plays as a whole. In a repeating clip only the first round shows it.
- **Choosing beats does not switch Loop on.** Beats are chosen to copy, record or play once as well, and the song would start to go round. `placeLoop` keeps it as it was; only a new loop drawn on the strip is on at once.
- **Every Loop button is the same switch.** In a song without a loop, that of an editor marks the clip, that of the toolbar the song.
- **The playhead goes into a loop that is drawn, moved or switched on elsewhere** (`keepInLoop`): to its start from before it, and to its end from after it. A song that plays goes on from the start in both cases, as it would go round at the end at once. Not while recording. 
- **Moving the playhead out of the loop by hand removes the loop** (`leaveLoop`): by a drag, a click or the keys on the bar numbers, *Move the playhead here*, or the place in the Present view. It counts where the drag ends, and is an undo step. A loop that is off stays, and so does one that a section, a line of the lyrics or *Back to the start* leads out of.
- **Play starts at the beginning of the loop if the playhead is outside it** (`playSong`). Told where to start, as by Space over the notes, a section or a line of the lyrics, it starts there.
- **Delete and Ctrl+X need selected notes.** The beats are there in every clip that is opened, so a stray key would take notes that nobody chose. The menu of the beats still cuts and deletes, always in the open clip only.
- **Ctrl+V goes where the mouse is over the notes,** before the start of the beats, or a loop left on would catch every paste.
- **A click on the bar numbers does nothing.** It chose the whole clip, which would now take the loop from the whole song. The menu has *Remove the loop*.
- **A drag in the roll takes the selected notes of the open clip along;** on the strip it moves only the mark.
- **A clip of the grid to launch shows none,** as it is at no place of the song.

## 192. MIX adds the voices up unless told to keep them apart

MIX was the one module between oscillators and a filter that made one signal of a polyphonic cable, so an instrument that mixed two oscillators could play one note at a time only: *Fat bass*, *Synth violin*, *Synth cello*, *Flute* and *Unison trio*.

- **A button, Mono as it starts.** Rock organ and the distorted guitars feed several notes into MIX and distort the sum, which is what makes their chords growl, and the user's own racks may do the same. A MIX without the button's value stays as it was.
- **`polyWhen` in the definition** names the button, and `polyLayout` asks it. The engine then rebuilds the module when the button is turned, as for any change in the number of voices. So the button cannot follow a line.
- **All the General MIDI instruments play chords now.** *Fuzz bass* and *Vowel lead* only needed the P jacks of KEYS. One note measures the same as before. Tracks made earlier keep the copy they have.

## 193. The screen stays on while a song is presented

A tablet on a stand went dark in the middle of a song, as nobody touched it. *Present* now asks the browser to keep the screen on (Screen Wake Lock, `ui/present/screenAwake.ts`), in full screen or not.

- **Only once the song plays, and for ten minutes after it stops,** the time to talk between two songs. Then the device does as it always does, so that one left behind does not run its battery down.
- **The browser lets go by itself** when another tab or app is shown, so it is asked again when the page is back.
- **A refusal says nothing.** It comes with a low battery, in an older browser and inside a page that does not allow it, and the user can do little about it there. No video is played in secret to get around it.

## 194. The toolbar of the full screen hides while nobody does anything

An audience is to see the words and the picture, not the buttons. `ui/present/idleWatch.ts` says when three seconds went by without the mouse, a finger or a key.

- **Only in full screen, while the song plays.** In the window, *Present* is one view of the app among its toolbars. With the song stopped, Play must be in sight.
- **Not while the mouse is on the toolbar,** something is held down, or a finger opened one of its lists. The pointer hides with it.
- **The toolbar lies over the view** in full screen, or the words would jump each time it comes and goes. It fades out, and is back at once.
- **A move to the same place is none:** browsers send those for a mouse at rest as the words scroll under it.
- **The tap that brings it back does only that.** It does not play from the line it lands on.

## 195. Going through the instruments of a kind is one step

To hear which bass suits a song, the menu had to be opened for each. The arrows beside the instrument's name, and the keys , and . for the track on show, give it the previous or the next of its category (`core/instrumentTour.ts`, `ui/useInstrumentSteps.ts`), in the order of *Same kind* in its menu.

- **Steps in a row are one step of Undo,** or ten instruments heard would push ten real edits down the list. Anything else done in between begins a new one.
- **The instrument the track had comes round again as it was,** with its own knobs and lines, not as a fresh copy of the preset. One that is in no list has a place in the round too, so that it can be reached.
- **On a track with notes, only instruments that play them or run on them** (record 196) are in the round, as a drone would not heed the clips. The menu still offers the others.
- **Instruments that take what others send are left out,** as *Shared hall*, unless the track has one already. A track that got one on the way became an effect track, was offered only those from then on, and went round among the three for good.
- **With Shift the keys go from category to category,** in the order of the menus, and each is entered where it was left. They are told by their place on the keyboard (`ui/tracks/stepKeys.ts`), as Shift types something else with them in each country. It is still the same round and the same step of Undo, so the instrument it began with waits in its own category.
- **The keys are , and .** as they are free of notes and at hand on Nordic keyboards, unlike the brackets. They do nothing in Present.
- **The arrows are in the head of the track on show only.** On every head they would take the room of the names. They do not take the focus, or Space would press them again rather than play the song.

## 196. Notes that nothing plays run the sequencers of their track

The user asked for *Acid sequence* and its like to play only where the track has notes. Until then the notes of such a track did nothing, and a sequencer could only be on for the whole song or off, short of automating its Run.

- **No setting.** It holds where a track has notes and its instrument has nothing that plays them (`noteTargets` is empty). Such notes were silent before, so no other use of them is lost. An instrument with a keyboard and a sequencer goes on as ever.
- **A track without any notes is silent in the song** (`waitsForNotes`). At first Run had the say there, so that older songs with a bare sequencer track sounded as they did, but the user then asked for CLOCK and EUCLID to play only where there is a note, and one rule for all sequencers is easier to know. Such an older song now needs a long note, or *F* off. Effect tracks, groups and tracks of recordings alone keep to Run, as they have no notes to give. A track whose launched clip has no note is silent too.
- **With notes, Run does not matter,** or a track would be silent for a switch far from its clips. A patched clock still wins over the song, and is itself stopped if it is a CLOCK on the same track.
- **The steps are left out, not the clock stopped** (`SongFollower.steps`, `SongClock.notesAt`; for what is behind a clock see record 204): the sequencer stays where the song has it, so that looping and starting in the middle land on the same step, and a gap does not reset it.
- **Notes held by hand count too:** a track without a module that plays notes gives `SequencerKeys` to whoever plays it (`Transport.receivers`), so MIDI, the computer keyboard, pads and the keys of the piano roll need not know. While the song is stopped the sequencer then runs at its own tempo, from its first step. What was handed out ahead cannot be called back, so it stops up to 0.12 s after the key.
- **A step is played if a note sounds where it starts.** What it starts has its own length, so the last one may ring a little past the note.

## 197. The recordings on a track go through its INPUT

The user asked whether samples on a track could be the input of an instrument with INPUT. Until then they went past it into the strip (record 42), so a vocoder or a filter could only be heard live.

- **It is decided by the patch, not by a setting:** recordings go through the instrument when it has an INPUT that is not bypassed and has a cable (`core/recordingRoute.ts`). Otherwise they play as before, so none is lost to an INPUT that leads nowhere.
- **They are then heard through the instrument alone,** as a voice in a microphone is. Who wants the dry sound too patches it to AUDIO.
- **The strip gathers them and INPUT taps that** (`TrackBus.recordings`), as RETURN does with sends, at the same level: full scale is 5 V. `ClipPlayer` need not know, and what plays goes on when the instrument changes.
- **On is for the microphone only,** or a browser would ask for it to play a recording. With both, they add up.
- **Exports have them,** as they do not come from outside. Freezing such a track stays refused, as INPUT may be live.

*Consequence.* A song made before with recordings on a track whose INPUT is patched sounds different: they were dry.

## 198. DELAY can keep to the song

*Acid sequence* sounded different when notes ran it than when its Run was pressed. The steps were the same to the sample at the same tempo, but the song had another tempo than SEQ-8, and the echo, of three steps at 128 bpm, then fell just beside the steps and was heard as notes played twice.

- **Song on DELAY moves Time to the nearest sixteenth** while the song plays (`core/echoTime.ts`), rather than offering note values: the knob keeps its meaning, also with the song stopped, when the sequencer runs at the tempo it was set for.
- **It is off unless switched on,** so instruments and songs made before sound as they did. The built-in instruments with a sequencer and a DELAY have it on, and a test holds them to it.
- DDL-2 has a clock input for the same, but SEQ-8 has no clock to give.

## 199. Sequencers can be moved as a whole

SEQ-8, SEQ-3x8 (its CV 1) and TURING have a *Transpose* knob, a *Transp* jack of 1 volt per octave, and a *Note* button that lets the note of the track move them. All three add up. The knobs are in `core/transpose.ts` and the sound in `audio/transposer.ts`, once for all three.

- **C4 leaves the pattern as written,** as 0 V does on every pitch jack.
- **Note is on at first,** as the user asked: who holds a key on *Acid sequence* expects to hear that key. A saved sequencer without the button gets it off (`withoutTrackNote`), so no older song changes key by it. In the built-in instruments it is off where a sequencer chooses drums or a sound model instead of a pitch, and where its pitch is added to another that follows, or both would move. Tests hold them to it.
- **It follows the note whoever plays it:** where notes run the sequencer, and also beside KEYS or TRACK IN.
- **The note is asked for by the time of the step** (`SongClock.noteAt`) and not at every tick, so that the change comes with the step. TURING and a clocked SEQ-3x8 know no beats, only times.
- **The jack is added as sound is, to the output,** so it moves a note that sounds already, also with a slide or vibrato from KEYS. The knob and the note wait for the next step on SEQ-8, as its step knobs do.
- EUCLID, TRIGS and CLOCK have no pitches, and ARP plays those it is given.

## 200. A KIT that a sequencer plays leaves the notes to it

In *Radio drums* and *Drum kit tour* TRIGS plays KIT, and KIT also took the notes of the track. A note drawn to start the beat struck one odd drum, and the beat did not start.

- **A KIT with a cable in a jack that strikes a drum, beside a sequencer, is not a player of notes** (`noteTargets`), so notes run the sequencer (decision 196). Clicking its pads still plays it.
- Without a sequencer in the instrument it plays the notes as ever, whatever is patched to it.

## 201. What a track puts out is on TRACK IN, and any empty input can be patched from it

The user wanted to remove the wiring from a track to its instrument and patch it by hand. TRACK IN could do most of that, so what it lacked was added, instead of a way to cut each connection (see [the plan](track-wiring-plan.md)).

- **The menu of an empty input** (`core/trackPatch.ts`, `ui/trackPatchMenu.tsx`) adds TRACK IN by itself, as who needs it may not know of it. A right-click there did nothing before; on a plugged one it still unplugs. A finger held still opens it, and one that moves draws a cable, as ever.
- **Reset comes before the clock of the same moment,** so that a sequencer plays step 1 on it.
- **Chord has four voices whatever the Voices button says,** and Root is in one octave from C4. Where the song has no chord they take the key's first, as QUANT takes the key.
- **SEQ-8 with a clock ignores Run,** as EUCLID does. How long its gates are goes by the time between the last two clocks, and the next clock closes one that is still open.

## 202. A TRACK IN patched for the pitch alone does not play the notes

Any cable from a note jack of TRACK IN used to mean that it plays the notes, and that they do not run the sequencer. Patching V/Oct into *Transp* then made the sequencer play on without end.

- **Only Gate and P Gate say when a note lasts.** With neither patched, the notes run the sequencer as well as reaching TRACK IN (`notesRun`). With one of them patched, Run counts too: a sequencer whose Run is off goes by the notes, and one whose Run is on steps all the time, as beside a voice of TRACK IN's own. Before, *Gated acid* was silent with Run off, although notes start every other sequencer. KEYS and KIT still count as players whatever is patched, as they are there to be played by hand.
- **So instruments whose pitches no sequencer sets can follow the track:** *Switched arpeggio*, *Euclidean polymeter* and *Pumping sidechain* have TRACK IN's V/Oct at their oscillators, and *Gated bells* before its QUANT. *Gated acid* has it at *Transp* in place of *Note*, so that the way of the pitch can be seen.
- What free LFOs step, as *Random melody*, is no sequencer: it plays all the time and follows nothing.

*Consequence.* In a song made before, a sequencer beside a TRACK IN with V/Oct patched and Gate not is now silent between the notes.

## 203. The light on Run tells what runs the module

SEQ-3x8 and CLOCK had a red light beside Run, SEQ-8, EUCLID and TRIGS had none, and on none did Run tell whether the module runs, as notes, keys and clocks run it as well. The user asked for one light: green for Run, yellow for the track or the keyboard.

- **It is on the button itself** (`ui/runButton.tsx`), one for all five, and the module says what runs it (`SongFollower.ranBy`). The red lights are gone.
- **Whether Run is on is in the word on the button,** Run or Stop, and in the dim light while it waits.
- A clock patched into SEQ-8, EUCLID or TRIGS is yellow for two seconds after each pulse. CLOCK needs Run beside its clock, so there it is green. SEQ-3x8 heeds Run too, but notes run it all the same (record 207).

## 204. What is behind a clock counts the steps that are left out

*Drum kit tour* played wrongly on a track with drum notes: its CLOCK gave a pulse only where a note was, so TRIGS, SEQ-3x8 and SEQ-SW behind it went one step for each note, and lost their place in the song. A sequencer that follows the song itself does not (record 196).

- **A step left out is still told,** as a gate that does not rise (`AudioModule.quietly`, `emitSkipped`). Only inputs that count hear of it (`countInput`): Clock and Reset of the sequencers, DIV, SEQ-SW and TURING. They move on and tell those after them, and nothing sounds. The voltage of their pitch waits too, as the last note may still ring.
- **The step lights go on through the gaps,** to show the place. The light on Run stays dim.
- **A step still plays only if a note sounds where it starts,** so under short drum notes a pattern is heard only at those. One long note plays it all.

## 205. The buttons in the head of a track have fixed places

The arrows to the next instrument jumped away from the pointer, as the mark *Runs on notes*, the load and the name beside them came, went and changed width.

- **Everything after the name is laid out from the right edge,** and what comes and goes stands before the instrument, so that only the name of the track gives way.
- **The instrument has a share of the width, not the width of its name,** and the arrows stand before it, as they are there only on the track on show: its ▾ then does not move when the track is chosen.
- The arrows over the rack stand before the name too.
- *Runs on notes* is gone from the head, as the user did not need it.

## 206. A KIT that a sequencer plays leaves the keyboards to it

A key held on *Radio drums* struck a drum, and TRIGS did not run. The transport gave the notes to TRIGS (record 200), but the panel of KIT hears the computer keyboard and MIDI by itself, and what plays the track steps aside for such a panel (`panelHears`).

- **The panel asks the transport** (`leavesNotes`), so that the same rule decides for keys and for clips.
- **Its pads still play one drum each,** by a click, and its hint says what the keys do.

## 207. Notes run a SEQ-3x8 that is clocked, too

*Stumbling sequencer* did not start with a note, as an LFO clocks its SEQ-3x8, and with a clock patched only Run counted there. SEQ-8, EUCLID and TRIGS do not heed Run beside a clock at all.

- **The rule is that of an unclocked one** (`SongFollower.clockedBy`): in the song the notes have the say, and with the song stopped a held key or Run. Steps without a note are counted quietly (record 204).
- **Whether a step sounds is asked for the time of its clock,** not for now, as clocks are told ahead.
- The instrument has CLOCK in place of the LFO, so that its hi-hat rests with the notes and it keeps to the song.

## 208. The computer keyboard plays whatever is on the rack

*Gated bells* was deaf to the computer keyboard, which was heard for an armed track, in the piano roll, by KEYS and KIT and by sequencers, but not by TRACK IN. MIDI keyboards did play it (`MidiKeysInput`).

- **It now plays any instrument that takes notes,** unless a panel on the rack does so itself.
- **TRACK IN ticks its Clock while a key is held and the song is stopped,** at the song's tempo and from a Reset, or what it clocks would still wait for the song.

## 209. New instruments begin with a template

- **A template is no instrument:** it gives no name, description, category or program (its own description stays with it), and is in no list of instruments, so ‹ › and searching never come upon one. It has a store of its own.
- **The default is a setting that names a template,** not a mark on it, so that a built-in one can be it too. It says whether it is the user's own, as the two may share a name (record 186). When it is deleted new racks are empty, and when Undo brings it back it is the default again.
- **The empty rack is a template as well, and the default at first,** so nothing changed for anyone by itself.
- **Only racks the user asks for begin with it.** A track for a recording or an import stays empty.

## 210. SCOPE rolls for what is slow

With Time at 1 s, the steps of S&H stood still in SCOPE for a quarter of a second and then jumped, over and over, which looked like a UI that could not keep up. In Firefox the frames came evenly, each with some 2 ms of work, and its audio clock agreed with what the analyser gave. The trigger did it: the picture began at the last rising zero crossing, and stayed there until that had left the held sound.

- **A window of 0.2 s or more is lined up only on a tone,** which is told by two crossings at most 40 ms apart, the last of them new (`audio/scopeTrigger.ts`). All else rolls by, with the newest sound at the right edge.
- **Shorter windows are as they were,** as nothing can be followed there while it rolls.

## 211. SPLIT, MERGE, XFADE, GATE, PITCH and NOTE

The six modules that other modular synths have and this one lacked.

- **An input can take a thick cable apart in a module with one voice:** its port says for how many (`polyPort` among the inputs, `AudioModule.wideInput`). Every other input of such a module still gets the sum. A mono cable reaches every channel there, as it does everywhere.
- **SPLIT and MERGE have separate jacks for gates.** Gates travel as events with exact times, and one jack for both would have had to read them from the voltage, up to 25 ms late.
- **MERGE has a Voices knob** rather than counting its cables, so that plugging one in does not make every module after it start again.
- **GATE holds its edges back until 0.1 s before they are due** (`audio/gateShaper.ts`). Sent at once, a gate four seconds away would come after gates that are earlier than it, and nothing could take it back. An end that a new gate overtakes is dropped.
- **PITCH jumps to where the wave is most alike** (`audio/pitchDsp.ts`), instead of fading between two heads that run all the time, which makes a held note waver.
- **The text of NOTE is a field of its own** (`ModuleState.text`), not a name or code. It is no part of what a frozen track depends on, as nobody hears it. Typing is one undo step from the first key to leaving the field.
- **Which modules only arrange the rack is told by their family** (`onlyArranges`), as three of them no longer share a look.

## 212. The notes run Ducking pad

Its KEYS took the notes of the track, so EUCLID waited for Run (record 196), and its pad had no gate and never ended. It has TRACK IN now, with Gate at an envelope: notes run EUCLID while its Run is off (record 202), and the pad lasts as long as they do. *Transposed sequence* was silent on a track for the same reason, and has TRACK IN too: its notes only move the line, so they run SEQ-8 whatever its Run says. A test finds any other. *Singing robot* keeps its KEYS, as its CLOCK and SEQ-3x8 run all the time and its chord opens the sound.

## 213. Instruments that play one note at a time only where that is the point

Of the built-in instruments that take notes, 23 played one at a time only because they were wired before the thick cables. They now use P V/Oct, P Gate and P Vel, with Poly on the MIX that adds a voice's oscillators.

- **Their last amplifier is lower,** by up to 6 dB, so that a chord of four peaks near full scale as in the others. One note is that much quieter. *Bending Light* has its bass and lead turned up to match.
- **Left as they are:** *Basic voice*, which is the tutorial; leads that glide or are for one note (*Talking lead*, *MIDI mono lead*); drums and drum loops; those where notes run or move a sequencer; and *Pumping sidechain*, whose every note is a chord.
- **Left because its module has one voice:** *Script oscillator*, as a copy of a script for each note could be heavy to run. Three more followed with record 214.
- **A test follows every thick cable** from KEYS and TRACK IN to a module that plays it as voices, as a module that cannot would quietly play the notes' sum.

## 214. FUNC, SWITCH and MIX-8 for each note of a chord

*Rise-fall pluck*, *Taking turns* and *Auto-pan pad* could play one note at a time only because of these.

- **FUNC and SWITCH run a voice for each note,** as most modules do.
- **The voices of a SWITCH count their turns together** (`SharedTurns`). Counted apart, four notes one after another, each with a voice of its own, would all have got the same side. Notes that begin within 30 ms are a chord and share a turn, and a voice keeps its side until its next note.
- **MIX-8 is still one module with one mix.** Whole copies of it would have added what comes back from its sends, and every thin cable, once for each voice. Only the start of a channel is made for each note, and only while a thick cable is at its Lvl or Pan input: without that the sum of the notes sounds the same. `apartBy` in the definition says so, `polyLayout` works out the width, and the engine tells the module before it joins the cable (`setInputChannels`).
- **Voices rest behind a channel as behind a VCA** (record 22), as `openedBy` can now differ from input to input.

## 215. What changes while the audio restarts waits for the new context

A restart (`Engine.renew`) closes the old audio context, waits 300 ms and opens another. On an iPad the tap that sets it off is also the tap on whatever is under the finger, so the song often changes in that pause.

- **A change to the song is kept, not built.** It was built on the closed context, and the song as it was before was then put over it: what had been added stayed silent. `sync` only keeps the latest while `renewing`, and the new context is given that.
- **The engine's clock stands at 0 meanwhile** (`Engine.now`). A song that was stopped or moved in the pause kept a time of the old clock as the earliest it may start again, so Play waited for as long as the app had been open.
- **Where recordings go is part of building the strips,** so a restart keeps it. Before, a track with an INPUT also played its recordings beside the instrument after one.
- **A gate that is left out has a channel, as a gate has** (record 204), and voices hear of it too. MERGE sends no gates of jacks beyond its Voices, as they would play another voice.
- **The voices of a patch spread for as many rounds as it takes.** Counts only grow and are capped, so that ends by itself. A limit of ten rounds left the end of a long chain with one voice, depending on the order its cables were plugged in.

## 216. Save is in the menus, and shortcuts are written for the keyboard at hand

- **Ctrl+S saves the song and Ctrl+Shift+S the instrument on show, wherever the focus is.** Ctrl+S used to save whichever the keys were in, so the same press in the split view saved one or the other, depending on the last click.
- **Save is never greyed out.** What has no name of its own yet, or is an example, opens its properties, where it gets one: that is what the user has to do next anyway. The menu, the key and the dropdown in a track's head all ask `songWaits` (`ui/songLibrary.ts`) or `instrumentWaits` (`ui/library.ts`).
- **A track that goes by its instrument's name has one button for both.** It named the same thing twice. A press on it also shows the track, as a press on a name does. A track with a name of its own keeps that beside the menu.
- **What stands to the right of a name must not move with it,** or the arrow would leave the pointer as one steps through the instruments. So the dropdowns have a width that does not go by the name, and the CPU share, in the rack's toolbar, a least width.
- **Texts name shortcuts as on a PC, and one place turns them into a Mac's** (`core/shortcuts.ts`), rather than each text naming both. Every key handler takes ⌘ as well as Ctrl, so the wrong guess of a device only costs a sign.
- **Where there is no keyboard, a shortcut in brackets is left out.** `ui/keyboardThere.ts` tells: a tablet has one from the first key pressed on it.

## 217. On a phone the head of a track is one line beside its clips

The heads used to stand above the clips where there was no room for both. A track then took some 150 pixels, so two or three filled the view, and the clips of one were far from those of the next.

- **The slim head has the name and the button that unfolds it,** and Mute, Solo and R only while they are on: what explains why a track is silent must show, and what is off need not. Rows are as low as a finger can hit, 39 pixels.
- **An unfolded head lies over its own row,** as wide as the view, and makes the row higher. It takes the same place in the layout as a slim one (a negative margin), so the clips of all tracks stay in line and nothing scrolls. One is unfolded at a time.
- **It is the same head,** whose parts the styles hide (`.slim`), so that a new control needs no second place. One that should show in a slim head too must be left out of the list in `11-timeline.css`.
- **Any window of a phone's size gets them** (480 pixels wide or high at most), whatever the size of the controls: held sideways it has width to spare, but shows only two whole heads.

## 218. Pause is beside Play, and keeps its icon while paused

Pause silences every track, so it stands in the main toolbar and not over one instrument. It has no text. While sound is paused it is lit in the accent colour rather than turned into a triangle: that is the icon of Play, right beside it, and the two do different things.

## 219. The page for claude.ai is a download from one release

Who wants the app as an artifact of their own should not need Node to build it. The pipeline builds the file at every push and attaches it to the release `latest-build`, replacing the one before, so that one link always gives the file of the site.

- **Not beside the app on GitHub Pages:** a click would open it there, without our security policy and with the same storage as the app.
- **Not as an artifact of the workflow:** those need a GitHub account and expire. Nor committed, at 5 MB a build.
- **The tag moves with the file,** as GitHub offers the source code of the tag beside it, and the license asks for the source of what is given out.

## 220. What a device is missing for is greyed out, with the reason

A button for the microphone or a MIDI device that cannot work is disabled, and its tooltip says what is in the way: no such feature in the browser, the page around ours (as on claude.ai), a refusal, or nothing connected.

- **Only what is known disables.** Where a browser does not say, the button stays, and trying it tells. In a frame, a refusal is taken for the frame's.
- **On claude.ai the microphone is asked for on first use,** and until then the browser calls it forbidden. So there it is greyed out only once it has been tried and refused.
- **What is on can always be switched off.** Nothing hides, so that one can read why.
- **No MIDI device connected disables nothing:** one can be plugged in at any time, and is found.

## 221. With the metronome always on, an armed track records as soon as someone begins

The first note, or the first sound in the microphone, starts a recording, whether the song plays or not, and only Record or Stop ends it. So one needs no button to begin, and no count-in, as the beat is heard already.

- **The clicks and the song are heard in the microphone too.** A moment with a click counts only if it is much louder than the clicks have been. How much of the song comes back is learnt as the median of the two levels, and a sound must be three times that. On headphones that is next to nothing.
- **Two seconds of quiet after a recording,** or what is still played as one presses Record would start the next.
- **A song that stands still joins the metronome,** not the other way round, as the player has the beat already. A sound up to a quarter of a beat before a bar line is meant for that bar.
- **Moving the song begins another clip** there, as one clip cannot be in two places. A take that is as long as one can be goes on in another, with no gap.
- **What grows on the track is only drawn.** The song gets notes as they are complete and a take once it ends, so undo, saving and the engine never see half of one.
- **Capture has no button of its own any more.** It is only for what was played on a track that is not armed, so it is in the metronome's menu.
- **Not with Punch in,** which has a place of its own.

## 222. A part of a recording is cut and pasted as pieces, and the ends come together

In the recording editor, *Select part* makes a drag over the wave select a part of it, to be copied, cut, deleted or pasted over, in the same recording or another.

- **The sample is never changed.** The pieces are split at the edges of the part, and what is copied is clips. So undo costs nothing, a piece can be pulled longer again, and the same clipboard serves the tracks.
- **A button, as a drag already moves pieces.** It is remembered, for those who mostly edit this way. *Split* and *Select* go before it while they are on.
- **Cutting closes the gap, up to the next gap.** That is what one expects within a sample, and pieces dragged past each other close up likewise. What stands apart keeps its place in the song. Where only the start or the end of a recording is cut off, nothing moves.
- **Shift+Delete leaves a gap,** for recordings that must stay with the other tracks.
- **Pasting splits what is there and moves the rest only as far as it must.** It does not ask what to do about an overlap, as the tracks do, since there is none. Clips of notes, or of several tracks, still go in as on the tracks.
- **After a paste the new piece is selected, not a part,** or the next paste would replace it.

## 223. Of recordings that overlap one plays, and only deleting takes one away

Where recordings overlap on a track, the last one placed plays, or the one the user chooses by the number on the clip. The others stay under it as its takes (decision 104).

- **Delete takes away only the recording that plays.** The one before it comes back, and is one clip again with the parts of it that lay beside. Before, deleting a new recording took the one it was recorded over along, unseen. *Remove with all its takes* does that, and cutting takes all to the clipboard.
- **The dialog of clips that overlap offers this first,** and no longer leaves recordings playing over each other. Notes with notes, or with a recording, may still both play. To hear two recordings, one uses two tracks, or a crossfade.
- **Any take can be deleted in the menu of the number,** by the bin beside it, and *Delete the other takes* keeps only the one that plays. Of a recording made over a loop these are its rounds: one deleted is no longer offered (`Rounds.kept`), while the sound stays whole. The samples stay in the samples window either way.
- **Trimming or stretching a recording over another asks too,** as it made both play without a word.
- **Repeating recordings take part,** written out as a clip for each round where they meet others, up to 64 rounds.
- **Songs that have overlapping recordings already sound as they did.** *Play only this one where they overlap*, under *Takes* in the menu, changes that.
- **Rounds of a loop are one recording,** so Delete takes them together.

## 224. A part of one take can be deleted, copied and pasted, and a take keeps its row

In the rows of the takes, what is dragged over is picked, as before, and stays selected. Delete, Ctrl+C, Ctrl+X and Ctrl+V then work inside that one take (`core/takeParts.ts`), so that one good take can be put together from several.

- **Deleting a part takes it out of one take only.** The take stays on both sides, and in between there are the others. Where there is no other, there is silence.
- **Nothing ever moves.** Takes lie at the same place in the song, so a part taken out leaves a hole in its row, and a paste goes in place of what the row has. This differs from *Select part* in the recording editor, which closes gaps and makes room (decision 222). Where the part there has other takes, it now deletes only the one that plays, and pasting over it makes another take.
- **A row goes by the recording, not by the order in the clip** (`core/takeRows.ts`). With a part of take 1 deleted, take 2 would else show in row 1 there. What was pasted goes to the row the clip leaves free. The number on the clip still counts what there is to choose at that place.
- **A drag still picks,** as that is the quickest way to combine takes. With Shift, or *Select* on a touch screen, it only selects.
- **Pasted sound plays at once,** as one wants to hear it. The other takes stay under it.
- **The same recording may be in two rows at one place,** after copying from one take to another. When clips are laid over each other, it is still kept only once.
- **The recording editor shows the rows too,** under the waves, wherever its track has takes, but not for a clip of the grid, which cannot be cut.

## 225. Clips of notes have takes too, each with an id

What decisions 104, 223 and 224 give recordings, clips of notes now have as well: takes to choose from, rows to pick and combine parts in, and a new take in place of adding to what is there. Decision 104 left notes out, as notes recorded over others go into the same clip. That stays the default, since a beat is built that way.

- **What plays stays in `clip.notes`, `lanes` and `follow`;** the others are in `clip.takes`. So the player, the exports and the effects did not change, and an older version plays the song as it was.
- **A take has an id.** A recording is known by its sample, but notes change as they are edited. The id tells which pieces are of one take, for the rows and for joining pieces again. Copies get new ids, or a copy beside its original would be joined with it.
- **`everyTake` makes a change in all takes.** Splitting, trimming and a change of key would else leave the hidden ones at the wrong place.
- **Pieces joined again are what they were.** Each piece holds the notes out of its sight, so notes before the cut come from the first and those after it from the second. A long note that only started again at the cut is one note again.
- **Recording as a new take writes each round into clips of its own,** which are laid over what was there at the end, in the same undo step (`core/noteRounds.ts`). In an editor it goes into the clip that is open instead, as a copy with the stretch played anew, so that the clip is not cut.
- **The last whole round plays,** as one stops in the middle of the next. A round without notes makes no take. A wheel moved without any note goes to the notes that are there.
- **The notes there are silent while a new take is recorded,** with knobs recorded too only from the first note on, as nothing says before that notes will come.
- **Notes and recordings are not takes of each other.** They may lie over each other and both play. Their rows are apart, and a paste of the other kind is refused.
- **Editors show the clips that hang together,** as picking parts makes several of one. The piano roll edits the one that is open and shows the notes of the others faintly.
- **The borders of a selected part can be dragged** (`ui/tracks/partBorders.tsx`), in the rows as in *Select part*. That changes only what is selected: what plays was picked by the drag before it.

## 226. The selected part, and whether the takes show, are in the song

Undo covers the song only, so what is to be undone has to be in it. Which part of a take or recording is selected was state of the view, and so was whether the takes show. Both are now fields of the song, as the stretch of the loop is (decision 191).

- **`Song.part` is the one part selected** (`core/selectedPart.ts`), in a row of takes or over the waves of *Select part*. Dragging along a take picks and selects in one step. Undoing a cut or a deletion selects the part again.
- **Not as a deed of the undo stack.** Steps beyond a deed cannot be kept over a reload, and the view it would change may be closed by then.
- **A drag is one step, and so is each press of an arrow key on a border.** Going through the pieces with Tab selects them without a step, or it would fill the list.
- **`Track.takesUnder` and `Track.takesHidden`** say whether the takes show under the track and in the editors: hidden there and shown here to begin with, as before. This replaces a setting that held for all tracks at once.
- **A song file keeps them, a link does not** keep the part, as track ids are left out of links.

## 227. Selected clips of notes are joined where they lie

Clips of notes could be merged only by putting one on another, which moved them. *Join into one clip* in the menu of the clips now makes one of those selected on each track (`core/joinNotes.ts`).

- **It plays what they did.** Notes stay at their beats, a gap becomes a rest and repeats are written out. A note that was cut by splitting is whole again.
- **It has the id of the first,** and the piano roll goes over to it if one of the others was open.
- **If one follows the chords, all of it does,** as when merging: the notes are written over the chords there now, so they sound the same until the chords change.
- **Only clips with a single take.** Takes of different clips do not belong together, so joining would lose all but the notes that play. The entry is greyed out then, and says why. The same holds for recordings, also for the assistant (`whyNotJoin`).
- **Not over a clip that is not selected,** which would lie buried under the new one.

## 228. Starting a recording automatically does not need the metronome

It used to come with the metronome's *Always on* (decisions 157 and 221), so nobody could have one without the other. It is now *Start automatically* in the menu beside Record, with *Capture what I played* and *Clear what is kept*, and *Always on* only clicks.

- **One switch for starting and for keeping,** as both are about just beginning to play: a track with R is recorded, and what is played on others can be captured.
- **Without clicks the first note gives the beat.** While the song stands still, the note after a pause of two bars is the first beat of a bar, for a recording as for a capture.
- **It and *Punch in* switch each other off,** in `setSettings`, whoever changes them. Both could be on before, and then nothing started by itself, with no word of why.
- **Whoever had *Always on* has both on,** so that nothing changes for them.

## 229. Each view has a guide, opened from its own toolbar

The README tells everything, but by feature and outside the app, and tooltips tell one thing at a time. Somebody who opens the piano roll wants to know how that is used. So each view has a guide: how to begin, every control, and every shortcut.

- **A ? at the right end of every toolbar,** in the same place everywhere, and never moved into the ⋯ menu. `Toolbar` requires a guide, so a new one cannot lack it. The bar for launching clips opens the guide of the track view at its own heading, as it is a part of that view.
- **The texts are data in `core/`,** not Markdown, so that the controls of a toolbar are written by tool id and the type check finds one without a text. The assistant reads the same texts, when it looks a view up.
- **Drums and notes are two guides of one editor.** What they share is written once (`sharedNotes.ts`).
- **All shortcuts of a view are in its guide,** also those that work everywhere, so that nobody has to look in two places. What the mouse does with a key held is there too, as it needs a keyboard.
- **Without a keyboard the shortcuts are left out** and a line says what fingers do in place of clicks. They come once a key is pressed (decision 216).
- **The ? key goes by what was used last,** as most of the page takes no focus.

## 230. The help window floats, and blocks nothing

A guide is read while doing what it tells. As a dialog, the window had to be closed for each step and opened again for the next.

- **It is no dialog:** nothing is dark behind it, a click beside it does not close it, and Space, Undo and the other keys work while it has the focus. Only Esc is its own there. Many handlers leave keys alone in a `[role=dialog]`, and others go by `.overlay`, so it is neither.
- **One at a time,** the guide of a view or the documentation of a module. Its ? shows another in its place, or closes the one that shows.
- **Dialogs and menus lie over it,** except a dialog that it was opened from, which would hide it.
- **It keeps its place, size, contents and scroll position over a reload,** in the memory of the views, so for the tab only. In a window of another size it is moved whole into sight, as its header, which drags it, might otherwise be out of reach.
- **It resizes by its corner alone,** where a dialog grows round its middle, as it stands where it was put.

## 231. Lines of knobs are changed in the editors too

Recorded movements of knobs could only be changed in the row under the track, though the clip they were recorded with is worked on in an editor.

- **The same line and the same strip.** Lane offers the lines of the track, and the strip is that of the row, only taller. There is no second kind of automation inside clips, which would have to be joined with the first when both move one knob.
- **Which knob shows is one setting for all editors,** with the track in it, as ids of modules repeat between tracks. In another track the lane chosen before shows.
- **Taking a knob's changes away from a clip holds the value from just before it.** What is around the clip stays as it sounds. Where the line has no points later, it does not go back to where the removed change left the knob. A line that is left with only the knob's own value goes away.
- **A clip of the grid to launch has no place in the song,** and so no lines.

## 232. The drum view is the Drum editor, and the sample view the Audio editor

These are closer to the names other music programs use. *Audio* and not *Sample*, as it shows all recordings of a track and changes no sample. Earlier records and plans keep the old names, and much of the code calls the audio editor the recording editor, after its files in `ui/recording/`.

## 233. A drum of KIT can have another sound, and keeps its role

KIT had 47 sounds that could only be changed all at once. Now each drum can have the sound of another, and its own tuning, decay, volume and place.

- **The notes stay as they are.** Only the sound behind a note changes, so clips, pads and MIDI files stay standard General MIDI.
- **The output, what it cuts off and its usual place belong to the drum, not to the sound.** A clap on the bass drum still comes out of Kick, where its effects are.
- **It is kept with the module** (`ModuleState.kit`), as it is heard, while `Patch.drums` only lays the kit out for the hand. Only what differs from the usual is kept, so an untouched kit is saved as before.
- **Pan counts from the usual place,** so that 0 is always as it was made, and either end is all the way to that side.
- **A drum is called by what is heard,** on the pads, in the drum editor and on a controller's display, with its usual name in the tooltip. The window that lists them all keeps the usual names, as it says for each what it plays.
- **One window for all drums,** opened by a cog on the panel, and not a menu on each pad: a kit is put together as a whole.

## 234. Samples on drums are played by the processor of KIT, which waits for them to be made

A drum of KIT can play a sample in place of a sound of its own.

- **Played in the processor, not by the page.** The page does not know in time when a trigger comes at a jack. In the processor, hits from clips, jacks and keys work alike, and so do the outputs, the drums that cut each other off, and the limit of 16 voices.
- **The processor is made once the samples are there,** and gets them with its making. A message sent to one already made may come after the first blocks, so a song rendered to a file could lose its first hits, or have them with the drum's own sound. A kit without samples is made at once, as before. Later samples come by message, and the sounds before are heard until then.
- **One copy for all kits of an audio context,** in a map of the audio thread, as for wavetables (decision 142). It goes when no kit has a drum that plays it.
- **At most 10 seconds,** cut in the page before it is sent, so that a long recording put on a drum by mistake does not fill the memory of an iPad. The button that chooses the sound says so.
- **A missing sample gives the drum its own sound,** and the pad and the window say so. A silent drum would look like a fault in the song.
- **Decay only shortens a sample,** as there is nothing after its end.
- **A change is heard only for the drum changed.** The list once played all 47 drums at every change, as each row was told to play whenever the song was new.

## 235. An instrument on a drum of KIT is one recorded note

A drum of KIT can play an instrument, built-in or saved. One note of it is recorded, and is then a sample like any other.

- **Recorded and not run,** as 47 drums that each ran an instrument would cost as much as so many tracks. What is lost is said where it is chosen: every hit sounds the same, only louder or softer, and later changes of the instrument are not followed. *Make again* records it as it is now, so the kit keeps the instrument's name and note (`DrumSound.made`).
- **Its id stands for how it sounds:** a key made of its modules, cables, note and how long that is held. The same instrument at the same note is thus never recorded or kept twice, also after a reload, and one that was changed gets a sample of its own, which leaves songs with the old one as they are.
- **2.5 seconds first, and 10 only for what still rings,** as most drums are over by then. Silence before and after is cut off, so that a hit comes at its time.
- **As loud as on its own track.** The recording went through the instrument's AUDIO, usually at 60%, and goes through that of the kit again, so the processor makes up for it. A plain sample stays as loud as before.
- **Only instruments that play the notes of a track** are offered. A sequencer without them would give the beginning of its pattern.
- **The result is dropped if the window has closed,** as module ids repeat between tracks and it could otherwise reach the kit of another.

## 236. The assistant changes the sounds of a kit with one operation, and instruments are recorded before it

`setDrum` in `edit_instrument` gives drums of KIT another sound (their own, another drum's, a sample, or a note of an instrument) and their tuning, decay, volume and place. `read_instrument` tells of the drums that are not as usual.

- **One operation for all of it,** as with `changeZone`, and for one drum, several or all, so that a whole kit takes one call.
- **The recording comes first, outside the edit.** Edits are pure functions within one undo step and wait for nothing. `DrumPreparer` reads which notes the operations need, records them as samples, and the edit then finds them by their id, which stands for the instrument and its note (decision 235). A note that is silent has no sample, and the edit says so.
- **At most 16 notes in one call,** as each takes up to a few seconds.
- **A recording stays in the samples** if the edit is refused or undone, as one made with the window does.
- **The tool says to change the sound and not the notes,** as moving hits to another drum would change its output, what it cuts off and the row they stand in.

## 237. KIT and its window show the drums by kind, and by name within one

The pads were in an order set by hand, and the *Drum sounds* window went by note. Both now take `DRUMS_BY_KIND` (`core/drumKinds.ts`): kicks, snares with side stick and clap, hi-hats, toms, cymbals, then percussion.

- **The kinds are those of the colours,** so that a colour is one stretch of the list, and both come from one table.
- **Each percussion instrument is a kind of its own,** in the order of their names. By name alone, *High Bongo* and *Low Bongo* would stand far apart.
- **The name is the full one, of General MIDI,** which the window and the tooltips show. The toms on the pads were numbered 1 to 6, which would read as out of order, so they say which tom they are.
- **The drum editor keeps the order of notes,** as its rows are pitches.

## 238. iPhones and iPads are told not to zoom in on fields

Safari there zooms the page in when a field with text smaller than 16 pixels gets the focus, and does not zoom back. A dialog that fitted the screen then runs over its edges. `ui/focusZoom.ts` adds `maximum-scale=1` to the page's viewport.

- **Not larger text in every field,** as the number fields of the toolbars and knobs would grow and toolbars show less.
- **Only on iPhones and iPads.** Safari still lets two fingers zoom, whatever the page says, but on Android this would take that away from people who need it.

## 239. With Auto-scroll on, the views go to the playhead whenever it moves

`PlayheadView` (`ui/tracks/playheadView.ts`) brings the playhead into view at every frame in which the song plays or records, and each time it is moved while the song stands still. In between, the view can be scrolled away from it. Before, a stopped song never moved the view, so that *Back to the start* seemed to do nothing.

- **Moved is told by the beat and not by pixels,** as zooming changes the pixels of a playhead that stands still.
- **Being put where it is already counts too** (`Transport.seeks`), as *Back to the start* does with the playhead at the start and the view elsewhere.
- **A drag comes first.** While something is dragged, the drag scrolls the view; the playhead is back in view once it is let go.
- **The timeline grows ahead of the playhead** (`useTimelineBeats`). It ended some bars after the song, so a recording that went on ran out of the page.
