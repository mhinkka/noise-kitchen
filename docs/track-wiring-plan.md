# Plan: wiring between a track and its instrument

All built (decisions 201 and 202 of [decisions.md](decisions.md)).

## What was asked

1. To remove the wiring a track has to its instrument by default, and put modules of one's own in its place.
2. To patch by hand from anything a track puts out to any socket.

## What TRACK IN did already

Most of it. A cable from its Gate takes the notes from KEYS, MIDI-CV and KIT, and modules can be put after it. Clock into the Clk of a sequencer takes the song's place, INPUT brings the recordings, and Bend and Mod the lanes.

## What was missing, and is built

1. **SEQ-8 has Clk and Reset,** as the other sequencers have. It was the only one that could not be clocked by cable.
2. **TRACK IN has Reset, Chord and Root:** a trigger as the song starts, jumps or loops, and the song's chord as pitches.
3. **Patch from the track:** right-click an empty input, or hold a finger on it, and choose what the track puts out. TRACK IN is added if there is none.

## Left out

- **Cutting each connection by itself,** with a menu at its badge, and **Show as cables,** which would have drawn them all. TRACK IN does the same with a cable or two, and both would have been one more thing to keep, save and explain.
- **A strip of the track's jacks along the rack.** Its cables would end at something that is not a module, and it would take room from every rack.
- **The Volume and Pan lanes as jacks.** Nobody has asked for them.
