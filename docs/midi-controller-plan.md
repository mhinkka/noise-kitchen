# Plan: playing the app from a MIDI controller

This is a plan for a coding agent. Read [AGENTS.md](../AGENTS.md) first, and [decisions.md](decisions.md) for what must not be
"simplified". Status: **all phases are built**, and the messages they expect have been compared with those of a real MiniLab 3.

## What the user asked for

The user is getting an Arturia MiniLab 3 and wants the app to work with it as smoothly as possible, without setup. They also asked that
**everything specific to a device lives in a file of its own**, as a subclass of a generic MIDI device class.

## How it is built

- `core/midiDevices/midiDevice.ts` is `MidiDevice`, which fits any device: whether a port is for playing, which messages are pads, what a
  control is called. `miniLab3.ts` is the only file that knows the MiniLab 3. `index.ts` lists the known devices (`deviceFor`).
- What a later phase needs from a device becomes a method of `MidiDevice` with an answer that fits any device, which the subclass overrides.
  The rest of the app must never ask which model it has.
- `MidiDevice.action` turns a message into a `ControlAction` (`controlAction.ts`), which `ui/controller/controllerInput.tsx` carries out.
- `core/controllerKnobs.ts` says which knobs of an instrument the controller moves: the user's choices (`ModuleState.ctl`), then suggestions.
- `MidiDevice.parts` and `tips` are what `ui/controller/controllerGuide.tsx` tells the user about the device.
- `ui/midiPorts.ts` holds the ports, `ui/midi.ts` the app's one instance and its hooks.

## What the MiniLab 3 sends

From [a table others have recorded](https://openaudiovisual.com/controllers/arturia-minilab3/) for its Arturia mode, and the scripts for
[Live](https://github.com/gluon/AbletonLive12_MIDIRemoteScripts) and [Logic](https://github.com/elewarr/MiniLab3.device) for its DAW mode.
Recorded from the user's own unit on 2026-12-24, all of it right but for what is said to be unknown:

| Control | Message |
|---|---|
| Keys, pitch strip, modulation strip | Notes, pitch bend and CC 1 on channel 1 |
| Knobs 1–8 | CC 74, 71, 76, 77, 93, 18, 19, 16; in DAW mode CC 86, 87, 89, 90, 110, 111, 116, 117 |
| Faders 1–4 | CC 82, 83, 85, 17; in DAW mode CC 14, 15, 30, 31 |
| Pads 1–8, bank B | Notes 36–43 and 44–51 on channel 10, in both modes. Struck, they sent no pressure |
| Shift | CC 9; in DAW mode CC 27 |
| Main knob, with Shift | CC 114 and 112; in DAW mode CC 28 and 29. 64 plus or minus the steps; in Arturia mode a plain 64 comes before each |
| Main knob clicked, with Shift | CC 115 and probably 113, as other Arturia controllers send; in DAW mode CC 118 and 119 |
| Pads 4–8 with Shift, DAW mode | CC 105 loop, 106 stop, 107 play, 108 record, 109 tap |

The arpeggiator takes over the clock that comes over USB as soon as it ticks, and then keeps silent, all keys with it, until it gets a Start: seen on
the user's unit. The app sends one also while the song is stopped (`MidiDevice.waitsForStart`).

What Shift does with pads 1 to 8 is printed on them: Arp, Pad (the bank), Prog (the mode), and signs for loop, stop, play and record, then Tap.

**On Windows** its ports are `Minilab3`, and then `MIDIIN2 (Minilab3)` to `MIDIIN4` and `MIDIOUT2` to `MIDIOUT4` (seen on the user's unit, 2026-12-24).

## Phases

1. **MIDI in general. Built.** Choice of ports, a monitor, pads that play the drums, soft takeover, and the pedal and wheels for tracks without a
   keyboard module on show.
2. **It works when plugged in. Built.** The knobs move the main knobs of the track on show, eight for each instrument, which the user can change;
   mappings made with MIDI learn come first. A bar over the rack names them. The faders set the volume of four tracks, or of the track shown and
   the master volume. The main knob goes through the tracks; a click opens the list of instruments, where it turns through them and a click loads
   one. The transport pads play, stop, record, loop and tap the tempo. The app sends MIDI clock, so the arpeggiator keeps time with the song.
3. **A quick start. Built.** The Welcome dialog offers *Play with a MIDI keyboard*, by the device's name when access is allowed already. It opens a new
   song in the split view: an instrument ready to be played, a drum kit for the pads (also for a device the app does not know, which may have some), recording armed, and a panel that shows what each
   control does. Users who do not see the Welcome dialog get a short offer the first time a device is noticed.
4. **The controller shows what happens. Built** (decision 112). Names and values on its display, colours on its pads. Arturia does not publish these messages: they come
   from [scripts others have taken apart](https://gist.github.com/Janiczek/04a87c2534b9d1435a1d8159c742d260), and need the browser's permission for SysEx, asked for only when the user
   switches it on. On the user's unit in its Arturia mode, a text and a colour of pad 1 (lamp 04) written for that mode showed, and those for DAW mode did not (2026-12-24). The lamps
   the app uses (from 34 on) work there too, and get their colours back after a pad is hit. DAW mode works as well, and the user
   calls the whole integration done (2026-12-24).

## Later

- Recording the pads into the drum track while the keys are recorded into another: today only the armed track is recorded.
- ~~Recording bend, modulation and knob movements into the lanes of a clip.~~ Built: knobs as lines along the song (decision 38), the wheels into the lanes of the clip (decision 44).
