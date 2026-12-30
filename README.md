# Noise Kitchen

**Music from scratch**

A modular synthesizer and a music studio in one. Every track of a song plays an instrument that you can open, down to its oscillators and cables, and patch anew while the song runs.

**[Open it in your browser](https://mhinkka.github.io/noise-kitchen/)**: free, with nothing to install and no account. It is under constant development, and the page is always the newest version: see [how to keep your work and a version you like](#updates-backups-and-a-copy-of-your-own).

> Plug things in. Listen. Change something. Repeat.

## Why Noise Kitchen?

A modular synthesizer usually leaves the song to another program, and a music studio usually comes with instruments you cannot take apart. Here they are one thing, and that makes a few things possible that are hard to find together elsewhere:

- **Nothing is a closed box.** The more than 200 instruments are all built of the same 66 modules that you patch with. Open any of them to see how it works, change it, or build your own; a module that is missing you can [write yourself](#code-your-own-modules), right in the app.
- **Recordings become music you can edit.** Hum a melody and get its notes. Give it a recorded song, and it finds the tempo, the key and the chords, writes out the drums and the bass, and can [rebuild it as tracks](#instrument-properties). It can also turn the knobs of an instrument until it sounds like a recorded note. These are drafts to work on, and they are made on your own computer: nothing is uploaded.
- **The harmony belongs to the song.** Write its chords in a row over the tracks, and clips, sung recordings and the modules inside instruments can [follow them](#clips-that-follow-the-chords). Change a chord, and all of them change along.
- **Made for the stage too.** [Launch clips](#launch-clips-live) from a grid or the pads of a controller, morph a whole instrument from one sound to another, and [present the song](#present-the-song-with-its-lyrics) with its lyrics over a picture that moves with the music. [URL parameters](#url-parameters-open-a-song-from-the-address) open a song, play it and present it from a link.
- **Old songs open as songs.** [MIDI files](#import-midi-files) get an instrument for each part, and [tracker modules](#import-tracker-files) (MOD, XM and S3M) their own samples, all as tracks and clips to go on with.
- **Copy anything, paste it anywhere.** Songs, instruments, modules, tracks and clips are copied as plain text, with the samples they play (up to about 20 MB of them). Paste them in another tab or another browser, or into a chat, an e-mail or a text editor, and whoever copies that text can [paste it into their own song](#copy-and-paste).
- **A place to learn.** Every module, knob and jack explains itself, jacks tell the voltage in them now, every instrument says how it works and what to try, and Undo goes back 200 steps, each by name.
- **An assistant that works in the song, only if you want one.** [It](#assistant) reads and changes the song itself, measures how it sounds, and each answer is one step to undo. It needs a Claude API key or plan of yours; until then nothing of it shows.
- **Yours, and private.** The whole app is one file without a server. It works without a network, and your songs, samples and recordings stay in your browser unless you share them or show them to the assistant. It is open source, and [what you make with it is yours](#license).

**Another program may suit you better** if you depend on plugins (VST or Audio Units), which a browser cannot load, if several people should work on one song at the same time, or if your songs are so large that they need all the power of a computer.

## Features

### Make whole songs

Noise Kitchen is also a small music studio (a DAW, or digital audio workstation). Every track plays a modular instrument that you can open, repatch and play while the song runs.

#### Tracks, meters and bars

Play several instruments at once, each on a track of its own with volume, pan, mute, solo and a level meter, and an *ON* button that stops computing it. If you play a track that you cannot hear, as it is muted, its volume is at zero or another track is soloed, the app tells you why. The view buttons in the toolbar show the tracks, the instrument of the track you chose, or both with a divider to share the space. While only the tracks show, a clip you open is shown under them, and closing it leaves the tracks alone again. The computer keyboard and MIDI play the track on show.

Every track has a level meter, green through yellow to red, for its left and right channel, and so does the whole output, on the **Mixer** button in the top toolbar. Click it to open the mixer, where the **master volume** goes from 0% to 200%; it is saved with the song, and an export uses it too.

*Bar* in the tracks' toolbar sets the length of a bar, from 2/4 to 7/4 and 5/8 to 11/8. **It can change along the way**, for a bar of 2/4 or a part in three: right-click a bar number and choose *Change from here → Change the bar length from bar … on…*. The changes show as marks above the bars, to drag, click or remove, and *Only bar …* in the same menu changes a single bar. The notes stay where they are; bar numbers, snapping, the metronome, sections and chords follow. *Snap* and *Record snap* have grids of triplets (1/3 and 1/6 of a beat) and of 1/8 of a beat. *Swing* plays every second eighth or sixteenth note a little late, from light to a full triplet feel. The notes stay where you wrote them, so you can change it at any time; sequencers swing along, triplets stay even, and what you record is written straight.

#### Timeline

Beside each track's head is its lane, where clips say when it plays. Draw, move, resize, copy, paste and repeat clips, let them snap to the grid, zoom, and loop a part of the song on the strip above the bar numbers. Each track's head also shows which modules play its notes and how much of the computer its sound takes.

A clip put on top of others can change places with them (if they follow each other without gaps), be merged with them, or push them later. Of recordings that overlap, only the one on top plays, and the others are kept under it as [takes](#recording-a-voice-or-a-guitar): the app says so when you drop, paste or trim one over another. To hear two at the same time, put them on two tracks. Clips of notes may sound together, or become takes in the same way: choose *Play one at a time*.

**Linked clips** stay the same: change the notes of one, and all of them change, on whatever track they are. Make them with *Duplicate linked* or *Paste linked clips here* in the menu, for a beat or a riff that comes back through the song. Each has a ⧉ and its own place and length, and selecting one outlines the others. *Linked clips → Select all linked to it* finds them all, and *Unlink* there lets a clip go its own way; so does trimming its start, or splitting it, for the part after the split. Plain copies are linked to each other as the clips were, but not to those. Recordings cannot be linked.

Right-click for **inserting empty bars** or **deleting the bars of the loop** on all tracks at once: the chords, changes of tempo, bar length and key, and lines after them move along.

Tracks can be renamed, coloured, copied, pasted, duplicated, deleted and reordered, and *Add track* starts one from any instrument. Double-click the empty room below the heads of the tracks for an empty track. To give a track another instrument, open the menu at the instrument's name in the track's head: *Same kind* lists those like it, the box at the top searches, and the song can go on playing while you compare them. **Quicker still:** press **.** for the next instrument of the same category and **,** for the previous one, or use the arrows ‹ › to the right of the name, on the track on show and over the rack. **Shift+.** and **Shift+,** go to the next and the previous category, to the instrument you last heard there or else its first. The one you started from comes round again with the changes you had made, and one Undo brings it back at once. On a track with notes, instruments that do nothing with them are left out. The clips, the mix and a name you gave the track stay. *Save instrument* there keeps the track's instrument in this browser, and *Instrument properties…* shows it in its dialog. A track without a name of its own goes by its instrument's, and that menu is then its name.

#### Piano roll

Double-click a clip to write its notes. Click to add a note, drag to draw one, and move, stretch, copy or quantize them, with a velocity for each.

There are other ways to write them:

- **Step** writes notes one after another, without playing in time. Play a note or a chord on any keyboard, and it is written at the bright column, which then moves on. Steps are as long as *Snap* says.
- **Drum editor** opens by itself for a drum kit: a row for each common drum, by name, and for any other as soon as you use or play it. *Drums…* over the names is where you choose which drums have a row: tick them, or take *Those used* or *All*; *Usual* goes back. A right-click on a name hides that drum. The choice is kept with the instrument, and another drum kit on the track takes it over. Hits of a hidden drum still play: a line under the rows names such drums and can show them, and until then selecting all, quantizing and deleting leave their hits alone. *New kits like this* gives these rows, and the pads below, to every drum kit you add from now on; *New kits as usual* ends that. Both rows and pads of new kits can also be chosen in *Settings → General → New drum kits*. Kits with a choice of their own keep it, and songs you open or import stay as they are. Beside a name stands the key of the computer keyboard that plays it; Z and X move the keys to other drums. A click switches a hit on or off and a drag paints several. It shows the same notes as the piano keys do, so you can switch between the two at any time. Hits you record while it is open go into its cells, by *Snap*; with *Snap* off, *Record snap* over the tracks counts, as elsewhere.
- **Pads for the drums:** once a MIDI controller has been connected, *Drums…* also says which of its pads plays each drum. *Put these on the pads* gives the drums shown the pads from the first on, the lowest drum first, and silences the rest. For one drum, click its pad field and strike the pad, or take the pad from the list; the drum that was there changes places with it, or choose *Also on* to have a drum on two pads. *On pads* shows only the drums that the pads play. A cap beside a name says its pad (*A3* is pad 3 of bank A on a MiniLab), and the KIT module marks those drums. What you record is the drum, so changing the pads later changes no music. *As the pads send* goes back. If the app counts the pads of your controller wrongly, or they do not play the drums at all, choose *Teach the pads…* and strike them in order; this browser remembers them for that controller.
- **Chord** makes a click write a whole chord: one kind, such as minor sevenths, or the chord of the song's key on the note you click.

**Humanize…** makes notes sound less mechanical: the selected ones, or all, come a little early or late and a little softer or louder, as when a person plays. Two sliders say how much, *Try again* rolls the dice again, and if the song is playing you hear every change at once. Notes that start together stay nearly together. In a repeating clip every repeat gets changes of its own, so its repeats are written out as notes. For whole clips it is in their right-click menu.

Under *Lane* you see and paint how hard each note is played (*Velocity*), or what moves while the notes play: pitch bend, modulation (vibrato), volume or pan. Notes sound as you work, and the keys at the left play the instrument, whether you record or not: press one, or slide across them, as on KEYS. They also show what you play on the computer keyboard or a MIDI keyboard, and what the track plays. While you record or step notes in, the view scrolls up or down to each new note that is out of sight. The letters on them, the same as on KEYS, are the keys of the computer keyboard that play them now; Z and X move them by an octave. Playing them, or the keys of KEYS, also ends a *Pause*. Parts the clip does not play are dark.

It has its own play and record buttons, apart from the song's: drag along the bar numbers to choose some bars or beats, then play just those, or record into them from the computer keyboard, the on-screen keys or MIDI. These are the loop of the song, the same for every instrument, and its loop button, as that of the toolbar, plays them over and over, and *S* solos the track in place of any other, so that you hear it alone. (*S* in the header of a track leaves other solos on.)

#### Recording

Press the record button and play on the computer keyboard, the on-screen keys or MIDI. What you play becomes notes on the track shown, in the clip that is there or in a new one. The **metronome** clicks along in every kind of recording, and **Count-in** clicks one bar or two before it starts; the metronome's button is beside Record, and *Count-in* and its length are in the menu of its arrow. Each is on or off by itself. *Always on* in the same menu makes it click all the time, also while the song stands still. The edges of the page flash red at the moment the recording begins, after the count-in or as a part to *Punch in* is reached. *Record snap* lines the notes up as you play, and with the loop on you can add more in each round.

**Capture a take you did not record:** with *Start automatically* on in the menu of the arrow beside Record, what you play on a track without *R* is not lost either: the app keeps what you play on the keys for ten minutes. When something went well, choose *Capture what I played* from the same menu, or press Ctrl+Enter: it is written as notes, with the wheels, as if you had recorded it. The take goes back to the last silence of two bars, or to where you started or stopped the song. What you played along with the song goes where you heard it, and in a loop only your last round counts. What you played with the song stopped goes into whole bars, as the metronome counted them if it is *Always on*, or else from your first note on, in the first empty place of the track from the playhead on. Playing by itself writes nothing, *Clear what is kept* in the same menu forgets what you played until then, so that a new take starts clean, Undo takes a capture back, and while you record as usual there is nothing to capture.

The **pitch-bend and modulation wheels** of a MIDI keyboard are recorded too, into the *Pitch bend* and *Modulation* lanes of the clip, where the piano roll shows them and they can be painted over; a second take writes over only where the wheel moved.

**Punch in** to record a part anew, such as four bars that went wrong: mark the part on the strip above the bar numbers, as for a loop, and choose *Punch in* from the arrow beside Record (the marked part then has a red edge). Press record: the song plays two bars before the part, records only within it, and plays on. For a longer run-up, press Play first. What you play takes the place of the notes there, and from the microphone it becomes a new take, with the old one kept. If you play nothing, nothing changes. With the loop on, the part comes round again and again, and each round adds to the notes.

**Try a part again without losing the first try:** choose *Notes as a new take* from the arrow beside Record. What you play over notes then becomes a new take. The notes there are silent on that track while you record, and are kept under it. Over a loop each round with notes is a take, and the last whole one plays. Click the number on the clip, such as *3/5*, to choose another. It also counts for *Punch in*, for *Capture what I played* and for recording in the piano roll. Leave it off to build a beat, where each round is to add to the last.

**Try a variation:** press *Takes* in the toolbar of the piano roll or the drum editor, or right-click the clip → *Takes*. *New take from this one* copies the notes, so that you can change them and still go back, and *New empty take* starts from nothing. The takes show under each other below the notes, where you [pick and combine parts](#recording-a-voice-or-a-guitar) as with recordings: drag along a take to use it there. Double-click a part of a take to open it above. The notes that play beside the part you have open show faintly.

*R* on a track arms it: the keyboard plays it even if its instrument has no KEYS, only TRACK IN.

#### Recording a voice or a guitar

Switch on **Mic** on a track, arm it with *R* and press record: what the microphone or line input picks up becomes a recording on the track, placed where you played it. The app takes off the delays of the speakers and the microphone that the browser reports; if takes still land late, *Microphone takes* in Settings puts them earlier. A take can last about four minutes; after that the recording goes on in another clip.

**Recording that starts by itself:** choose *Start automatically* from the arrow beside Record, and switch on *R* for a track, with *Mic* too if you want to record the microphone. Then just begin: the first note you play on any keys, or the first sound the microphone hears, starts the recording, whether the song plays or stands still, and it is in the recording. The record button has a red **A** while *Start automatically* is on. The A blinks and the button has a dashed edge while it waits for you to begin, and the button is red while it records.

- **The clip grows on the track as you play,** in red, with its notes or its waveform. If you move the song to another place meanwhile, the recording goes on there, in a clip of its own.
- **It goes on until you press Record,** or stop the song. Then nothing starts until it has been quiet for two seconds.
- **With the song standing still,** the song starts along with you, from the bar at the playhead or the next bar line after it: in time with the metronome if it is *Always on*, or else with your first note as the first beat.
- **Use headphones with the microphone.** The clicks and the song from the speakers do not start a recording, but they are heard in it, and you have to be clearly louder than they are to start one. When the song begins to play, the app listens for a moment to learn how loud it is in the room.
- *Start automatically* and *Punch in* switch each other off, as one starts when you begin and the other at the marked part. Nothing starts by itself while the piano roll plays a passage by itself.

**Play a recording through an instrument:** give its track an instrument with INPUT, such as *Talking synth*, which lets a voice shape the chords you play, or *Mic filter sweep*. The recordings on the track then go into INPUT as if they came from the microphone, and are heard only through what is patched to it: filters, echoes, a vocoder. INPUT's *On* is for the microphone alone and can stay off. **For effects alone,** choose *New from template → Recording effects* in the Instrument menu, and put DELAY, PLATE or what you like between its INPUT and AUDIO: the samples of the track then sound through them, as loud as before. In any other instrument, recordings play beside it as they are.

**Drop an audio file** (WAV, MP3, OGG, FLAC…) on a track to put it there as a recording, such as a drum loop. A sample the app already has is quicker: right-click the track’s lane where it should start and open *Add a sample at …*. Its sub-menu has the samples of the song, each of your categories, and the built-in ones, each in its category's colour, with a box to find one by name; resting on a sample tells its details. It can load a file too.

**Record several takes** until it goes well: loop a part of the song and record over it, where each round is a take, or just record again over what is there. The newest take plays, and the clip shows its number, such as *5/5*. Nothing is lost: what you recorded before stays as an earlier take, also where the new one covers only a part of it. **Click the number to choose which one plays.** Delete takes away only the one that plays, and the one before it comes back; *Remove with all its takes* in the right-click menu takes all. In the menu of the number, the bin beside a take deletes it, and *Delete the other takes* keeps only the one that plays; the samples stay in the samples window. If you change the loop or the tempo, or move the playhead, while recording over a loop, its rounds cannot be told apart and the clip holds the first one.

**Pick the best of each take:** click the number on the clip and choose *Pick and combine parts: show the takes under each other*. Every take gets a row under the track, and in the audio editor under the waves, and what plays is lit. Drag along a take to use it for that stretch, click a piece to use all of it, or press *All* to play one take from beginning to end. The bin beside *All* deletes that take; where there is no other, nothing is left. Do it while the song plays, to hear the difference. The parts go on into each other without a gap, and you can pick again at any time. Recordings made elsewhere become takes too: drop one on another and choose *Play one at a time*.

**Combine takes:** what you dragged along in a row stays selected. *Delete* takes that part out of this take only: the take stays on both sides, and in between there are the other takes. *Copy*, *Cut* and *Paste* work inside one take in the same way, or from one take to another: what you paste takes the place of what that take had there, and nothing else moves. Drag its borders, or move them with the arrow keys, to make the part longer or shorter: that only changes what is selected. Hold Shift while dragging to select a part without having it play. All of it can be undone, also selecting a part and showing or hiding the takes, which the song remembers. The recordings themselves are never changed. In the audio editor, *Select part* over the waves is for what plays: where there are other takes, deleting a part leaves those, and nothing moves.

**Edit a recording up close:** double-click it, and it opens large under the tracks, with the other recordings of its track beside it. Zoom in (Ctrl + mouse wheel) until you see the wave itself. Switch on *Split* and click wherever to cut; then drag the pieces (dragged past others in the same row, a piece takes its place there and the ones between close up), close the gaps between those selected (in the right-click menu), trim their edges, stretch them at the same pitch with the grips at the bottom corners, fade them with the round handles, and drag the line across a piece for its volume. To change the volume *within* a recording, as for a loud breath or a swell, choose *Volume* in *Lane*: a strip opens under the pieces, where you drag to paint it, from silence to +12 dB, or click for one step of the grid. *Pitch* there bends the sound in the same way without making it longer or shorter: a slide, a vibrato, or one sung note put in tune. What you paint stays with the sound when a piece is moved, split, stretched or turned round. The bar over it has the volume in dB, *Transpose* in semitones, *Backwards*, the speed (*Own speed*, *Follow the song*, *Half speed*, *Double speed*) and a play button for the pieces selected or the beats chosen on the ruler. It also tells how long the piece or the part selected plays, in seconds and in beats, and how long the whole sample is. *Hits* marks where drums, notes or words are struck: the slider beside it says how many, the flag of a mark splits there, and *Beat → Split at hits* in the right-click menu of a piece splits at all of them at once. *Put on the beat* (Q), beside it in the menu, then moves each piece to the grid of *Snap*, to tighten loose playing. Nothing is stretched, so a piece that moves later leaves a short gap, which suits drums. For a guitar, a bass or a voice use *Stretch to the beat* there (Shift+Q) instead, without splitting first: it moves the hits inside the recording to the grid and stretches the sound between them, at the same pitch and without cuts or gaps. *Own speed* takes that back. When you are done, select the pieces and choose *Join into one recording* in the right-click menu. To edit within a recording as in a sample editor, switch on *Select part* and drag over the wave. Drag the borders of the part to make it longer or shorter. Then copy the part (Ctrl+C), cut it out (Ctrl+X) or delete it (Delete), and the ends come together: what follows moves earlier, up to the next gap. *Make silent* in its right-click menu (Shift+Delete) leaves a gap instead, so that nothing moves. Paste (Ctrl+V) puts what you copied where the mouse is, in the same recording or in one on another track, which is split there and goes on after it; with a part selected, it takes the place of that. The recording itself is never changed. A line over the tracks above shows where the mouse is, or where the cut would come. *Snap* is one setting for both views. What you do there shows on the timeline too, as the pieces are clips like any other, and those you select in one are selected in the other. A recording in the grid of clips to launch opens there as well, but cannot be split.

**Clean up a take** by splitting it where the playhead is (Ctrl+E) and removing or moving the parts; parts that still follow each other play on without a gap. The round handles at the top corners of a recording fade it in and out, and where two recordings overlap they can crossfade. The recording itself is never changed, so *Show the whole recording* brings everything back.

**Take out the silence:** right-click a recording and choose *Remove silence…*. The quiet stretches go, such as a singer's pauses with their noise, and what sounds stays where it was, as pieces. The box suggests how quiet that is, from the noise in the recording, and says what would go; change how quiet, or how long a silence must last. Nothing is lost: pull an edge of a piece to bring some back.

**Play the pieces of a loop from the keyboard:** right-click a recording and choose *Sample → Slice to keys, on a new track*. It is cut at its hits, or as you have cut it if you select several pieces, and each piece goes on a key of a MULTI, from C2 up. A clip of notes plays them where they were, so it sounds as before; then change the notes to make another beat, or play your own on the keys or pads. A MULTI has 16 keys at most, so a recording with more hits is cut at the strongest, and pieces that sound the same share a key. The old track is switched off, or keeps what else it plays.

**Turn notes into a recording** (other programs call it bouncing) to do with them what only a recording can do: chop up a pad, fade it, stretch it. Right-click a clip and choose *Turn into a recording*, and its sound takes the place of its notes, with what rings on after them. It sounds the same as before, since the volume, pan and effects of the track still work on it, and it follows the song’s tempo. In the grid of clips to launch, the end of a round rings over the start of the next. For a whole track choose *Sound → Turn into recordings on a new track* in its ⋯ menu: the recordings go on a track below, a clip for each part that sounds, and the track itself stays with its notes, switched off. The recordings are among your samples, so SAMPLER and MULTI can play them too.

**Fit a loop to the song’s tempo:** right-click a recording and choose *Beat → Fit to the song’s tempo…*. The app guesses how many beats it holds, from its length or from a tempo in its name such as *98 bpm*; correct the number if it is wrong. From then on the recording follows the tempo, also where it changes, and keeps its pitch. It can go from half to eight times its speed. Drums, bass and single voices take it best; whole mixes get rougher the further they are stretched, and anything does past double. For what you recorded along with the song, choose *It is in time now* instead: it stays as it is, and follows the tempo from then on. After a change of tempo the clip says *Working…* and is silent for a moment, until its new sound is ready.

**Build a song along with a recording of music:** right-click it and choose *Beat → Find tempo and chords…*. The app listens to it and shows its tempo, how its bars go, its key and its chords. *Listen with clicks* plays it with a click on each beat, the high one on the first of a bar; choose another of the tempos, or move the bars by half beats, until they fit. *Use* then puts the recording on the bars and gives the song its tempo, key and chords, as one undo step. If it was played freely, the tempo of the song follows it bar by bar. All of it is a guess: the tempo is mostly right, or half or double of what you would count; where bars begin, and the chords, need checking more often. It takes a beat that stays much the same: a strong slowing down or speeding up is not followed. It works in the browser, without the assistant.

**Play a recording higher, lower or backwards:** *Pitch → Transpose…* and *Playback → Play backwards* are in its right-click menu, and in the bar when it is open large. Transposing goes up to an octave either way and keeps the length; type 0.1 or so to tune. A few semitones sound best, as voices seem smaller or larger beyond that. Backwards, a piece plays the same sound in the same place, from its end to its start: try it on the last hit before a chorus. The clip shows both, such as *◀ · +3 st*, and its wave turns round.

Recordings are drawn as waveforms; drag them, trim them at their edges, or make them repeat as other clips. Unless fitted, they keep their own speed whatever the tempo. They play through the track's volume, pan and sends, and are kept in this browser, whose room is limited: the app says when it runs short. Song files carry the recordings; share links cannot.

#### Position and length

Beside the play buttons, the toolbar shows the bar and beat the song is at and how many bars it has, as `12.3 / 64`, over a bar that fills as the song goes on. A thin frame in it shows which part of the song you see in the track view; it follows as you scroll or zoom. When you reload the page, the song is still where it was, ready to play on from there.

Press or drag on the bar to move the track view to that part of the song (the song goes on playing where it was). This switches *Auto-scroll* off. Rest the pointer on it (or hold a finger) to see the position and the length in seconds and minutes, counting along while the song plays.

The status bar at the bottom of the window tells more. It shows with the tracks and with an open clip, but not with the instrument alone or in Present. Each place is told as bar and beat and in seconds from the start of the song:

- **Cursor:** where the line under the mouse is, over the tracks or in the editor under them.
- **Playhead:** where the song plays, or will play from.
- **Clip:** where the clip selected on the tracks starts and how long it is, also while you draw it or change its length. With several, it says how many, and reaches from the start of the first to the end of the last.
- **Selection:** the same for what you select in the piano roll, the drum editor, the audio editor or a take: the notes, the part, or the beats on the ruler. It follows as you draw it. This and *Clip* show only while something is selected.
- **Song:** how long the song is, to the end of its last bar.

Places are counted from `1.1`, and a third number is a part of a beat in hundredths: `3.2.50` is halfway through the second beat of bar 3. Lengths count whole bars and beats: `2.1` is two bars and a beat. In a narrow window the song's length, the cursor and then the clip make room for the selection; on a touch screen there is no cursor.

#### Song tempo

Press Play in the toolbar, or Space, and the sequencers on every track start together at the song's tempo. SEQ-8, SEQ-3x8, CLOCK, EUCLID and TRIGS follow by themselves, where their track has a note (see below), and so does ARP, unless a clock is patched into them, and stop with the song; switching off *F* (Follow) on a track lets it keep its own tempo. While the song is stopped, a sequencer runs on its own as before: switch its Run off and on if it stopped with the song.

**Say when a sequencer plays with notes.** An instrument that plays by itself, such as *Acid sequence*, plays in a song only where its track has notes. Double-click the track for a clip and draw a note as long as it should play: it runs while a note lasts and stops where there is none. **Holding a key does the same,** on a MIDI keyboard or on the computer keyboard while the instrument is on the rack, its track is armed or the piano roll is open: with the song stopped it plays from its first step at its own tempo, and with the song playing it joins in step. What you hold can be recorded as notes. **The note also moves the pattern** of SEQ-8, SEQ-3x8 and TURING: a note at C4 plays it as written, one at D4 two semitones higher, and so on. Switch *Note* off on the module to keep the pattern where it is. This also works beside KEYS or TRACK IN, as in *Gated acid*, where TRACK IN's V/Oct goes into *Transp* and QUANT fits the moved line to the chord. In songs from before the button it is off. They also have a *Transpose* knob, and a *Transp* jack to move the pattern from KEYS, TRACK IN or another sequencer (switch *Note* off then, or it moves twice). On SEQ-3x8 this moves CV 1, the pitch. The loudness of the note does not matter, and neither does the sequencer's Run. It stays in step with the song, so a note that starts in the middle of its pattern joins it there. It plays at the song's tempo, not at the one on its own Tempo knob, so it can sound faster or slower than when you press Run with the song stopped; *Song* on DELAY keeps the echoes on the steps at any tempo. A track without any notes is silent in the song. For a sequencer to play all the way through, draw one long note or switch *F* (Follow) off. Its Run has the say only where notes do not: with the song stopped, with *F* off, on effect tracks, on tracks that have only recordings, and in instruments with KEYS, MIDI-CV, or KIT, which play the notes themselves. Where TRACK IN's Gate is patched, as in *Gated acid*, both work: with Run off the notes run the sequencer, and with Run on it steps all the time. With only V/Oct of TRACK IN patched the notes still run the sequencer, as in *Switched arpeggio*. A KIT that a sequencer plays by cable, as in *Radio drums*, leaves the notes to the sequencer.

**The light on Run** of SEQ-8, SEQ-3x8, CLOCK, EUCLID and TRIGS shows whether the module runs now and what runs it: green for Run itself, yellow for notes of the track, held keys or a clock patched in. It is dim while Run is on but the sequencer waits, as for a note.

**TRACK IN** gives the song's clock to modules without a tempo, such as TURING and DIV. **Reset** ticks as the song starts, jumps or loops; **Chord** carries the notes of the song's chord on one thick cable, and **Root** its root, which into *Transp* of a sequencer makes the pattern follow the chords.

**Patch from the track:** right-click an empty input of any module, or hold a finger on it, and choose what the track is to send there: the pitch or gate of its notes, the clock, the chord and so on. TRACK IN is added if the rack has none. This is also how to replace the wiring a track has by itself: patch its gate and pitch where you want them, with your own modules between, and KEYS gets the notes no more. The song stops by itself after its last bar, and Play then starts it over; a loop, a recording and a song without clips play on.

**The tempo can change** along the way: right-click the bar numbers and choose *Change from here → Change the tempo here…*. The changes show as marks above the bars, to drag, click or remove, and sequencers, the metronome, recording and exports all follow them.

#### Sections

*Sections* in the tracks' toolbar shows a row for the parts of the song over the tracks, such as *Verse* and *Chorus*. Click a bar there and choose a name, or type your own; names that repeat are numbered, and all verses share a colour, unless you give a section one of its own from its menu.

Click a section to play from it, loop it, rename it, start another one within it or take its name away.

**Drag a section** to move that part of the song, with its clips on all tracks, its chords, tempo changes and lines; the tracks show the new order as you drag. Hold Ctrl to copy it instead. Its menu can also duplicate it, or delete it together with its bars, and what comes after moves up. Drag the end of a section to make it longer or shorter: that moves only the names, never the music. Bars put in or deleted take the sections along.

Sections are saved with the song, in files and links too, and go into MIDI files as markers. The example songs have theirs.

#### Present the song, with its lyrics

*Present* in the top toolbar shows the song to an audience, or to those who sing along: its lyrics, large, over a picture that moves with the music. It takes the place of the tracks and the instrument. Click it again, or ×, to go back. At the top you choose what shows:

- **Lyrics:** on or off, or which of them in a song that has several.
- **Visualizer:** *Northern lights* hang higher the louder their pitches are, *Notes as lights* shows every note in the colour of its track, *Flight through stars* gets faster as the music gets louder, and *Spectrum* shows how loud each pitch is. Behind words it is dimmed, so that they stay easy to read. *None* leaves it out. It follows *Live displays* in Settings, and moves slower if you asked your system for less motion.
- *Full screen* fills the screen (Esc leaves it), without *File* and the buttons *Show*, *Write lyrics* and *Set the times*. Space plays and stops the song there. While the song plays, the toolbar and the mouse pointer hide after three seconds in which you do nothing, and come back as soon as you move the mouse, touch the screen or press a key. They stay while the mouse is on the toolbar. The tap that brings them back does not play from the line you touch.

**The screen stays on** while the song plays in *Present*, and for ten minutes after it stops, so that a tablet does not go dark before an audience. The device can still refuse, as with a low battery, and older browsers cannot do it.

Press or drag the song's progress bar in the top toolbar to move along the song. The same bar moves the track view while that shows.

**The words** are made here too, and saved with the song, in files and links as well. Sections take theirs along when you move or copy them.

- **Write lyrics:** write or paste the words, a line to a line, with an empty line between verses. You can correct them at any time: lines you leave as they are, and one you reword, keep their times.
- **Set the times:** press Play, and then the large button or Space as each line begins. *Rest* (Enter) marks where nobody sings, and *Take back* (Backspace) takes the last time away and goes back a little. Click a line to go on from there. *Earlier* and *Later* move all lines a tenth of a second.
- **Show:** the line sung now is large and in the middle. While nobody sings, also before the first line, a bar fills until the words go on, with the seconds left beside it. Click a line to play from there. Where a file gave the times of the words, they light up one by one. If you scroll by hand, the words stay where you put them until you press *Back to the line sung now*. *Size* makes them larger or smaller.

**The lyric row** over the tracks shows each line where it is sung, once a song has lyrics (*Lyric row* in the tracks' toolbar shows or hides it). Drag a line to move it, click it to change its words or play from there, and click an empty place to put a line there. *Take its place away* (Del) leaves the words in the text.

**Files:** *File* in *Present* opens **LRC** files, which hold a time for each line or word, and plain text. You can also drop one on the view. *Save as LRC file* writes one for music players, and *Copy the words* puts the text on the clipboard. MIDI files bring and take lyrics too: when you open one with words, such as a karaoke file, it shows the first lines with a box to leave them out. A MIDI file has room for one text only, so when you save one you choose which lyrics go along, or none.

**Several lyrics:** a song can have more than one, such as its words in two languages. *File → Add other lyrics…* asks for a name and starts from the words there are, or empty. Write over them line by line, or paste a translation with the same lines and the same empty lines between verses: the lines keep their times. From then on the list named *Lyrics* at the top chooses which one shows, there and in the lyric row, and *File* renames or removes the one that shows. LRC files hold the one that shows.

**Find the lines in a recording…** (in *File*) places the lines for you when somebody sings them in a recording on a track. It looks for the longest pauses, one between each two lines, and does not listen to the words, so it works best on a voice alone. It says whether the pauses stand out, or that there are too few of them.

A line belongs to a beat, so the words follow when you change the tempo. They follow the timeline only, not clips launched from the grid. Two example songs have words: *Greensleeves*, from 1584, and *Eisenherz*, in English and in German.

#### Launch clips live

**Launch** in the tracks' toolbar shows a grid of clips in place of the timeline, for playing a song live or trying its parts against each other. Each column is a **scene**, such as a verse or a break, with one clip or none for each track. The example song *Stage lights* is made for it.

- **▶ on a scene** starts all its clips together at the next bar, and they go round until you start another. Tracks without a clip there fall silent. ▶ on one clip starts only that, and the other tracks play on.
- **What waits blinks.** Press it again to take it back. ■ stops a clip, and **↩** gives a track back to its timeline. *Start* sets when things start: at the next bar, 2 or 4 bars, the next beat, or at once.
- **Make scenes from the sections** fills the grid from a song that has sections. Or double-click an empty place for a new clip, drop an audio file or paste clips there, or use *Put into the grid, to launch* in the menu of a clip on the timeline (*Put into the grid, linked* keeps the two the same).
- **Clips** move by dragging, also to other tracks, and open with a double-click, notes in the piano roll and recordings in their editor. Their menu sets their length, humanizes them, or puts them on the timeline.
- **A scene can go on by itself:** *Go on to the next by itself…* in its menu sets after how many rounds. Its head then shows, for example, *×2 →*.
- **Record into the grid:** arm a track with **R** and press **●** in an empty place. Recording begins at the next bar, or after a count-in if nothing plays. Press ● again, and what you played goes round. **Record** adds to a clip while it plays.
- **Put into the song…** makes ordinary clips of what you launched, after the last bar or over the bars it was played in, with the scenes as sections.
- **The pads of a MiniLab 3** start scenes 1 to 8 in bank A, and in bank B the clips of the track on show, while the grid shows and *Pads launch* is on.

The grid is saved with the song. Exports, MIDI files and freezing go by the timeline, so put what you launched into the song first.

#### Key

*Key* in the tracks' toolbar says what key the song is in, such as A minor. Choose a note and a scale, or take one of the likeliest keys, which the app finds from the notes.

Choosing a key does not change how the song sounds (unless clips follow the chords, see below): in the piano roll the rows outside it turn dark and its first note gets a line and a name, written with sharps or flats as the key is. With **Scale** on there, the notes you add land in the key and those you move go along it, so that chords stay in tune; hold Alt to place them freely. Right-click for *Move all into* the key.

*Transpose the song…* in the same menu moves all notes and the key up or down, drums excepted. MIDI files bring their keys along, and take them with them.

**The key can change along the way**: right-click a bar number and choose *Change from here → Change the key from bar … on…*. The changes show as marks above the bars, to drag, click or remove. The piano roll, the names of the chords, the chords on offer, clips that follow the chords and QUANT all go by the key of the place. This moves no notes; to lift the last chorus into another key, choose *Transpose bars …* in the same menu, which moves the notes, the chords and the key there, and splits clips that reach over the ends.

#### Chords

*Chords* in the tracks' toolbar shows a row for the song's chords over the tracks. Click a bar there: the seven chords that fit the key are one click away, and you hear each on the track shown, or on another if that one plays only drums or single notes. *Other chords* has the rest, with any lowest note (as in C/E). Drag a chord by its name to move it.

*Start from a progression…* fills in well-known rows of chords, such as a twelve-bar blues, once or to the end of the song.

The chords make no sound by themselves: *Write the chords as notes* puts them on a track as a clip you can edit, which follows the chords from then on. MIDI files carry the names of the chords along.

#### Clips that follow the chords

Right-click a clip and choose *Chords → Follow the chords: keep the shape* (basses, riffs, melodies: a third stays a third) or *move as little as possible* (pads and held chords). Nothing changes at that moment, except in later rounds of a repeating clip; from then on, change a chord and the notes move along, and change it back and they return exactly. So a bar of bass, repeated, can play a whole song.

Such a clip carries a ♪. The piano roll shows its notes as you hear them and lets you edit them so, and *Write these notes down* there keeps them that way and stops the following. Drums and sequencers inside instruments do not follow.

**Recordings can follow too**, if they are of one voice or instrument at a time: singing, humming, a bass line. Right-click one and choose the same. The app listens for its notes, and from then on each is bent from the chord it was sung over to the chord there now. So sing a phrase once, repeat it or copy it over other chords, and it fits there; change a chord, and it changes along. *Move as little as possible* sounds most natural, as a voice bent far sounds unlike itself. Where a repeating recording comes round to another chord, that round is bent by itself. Notes that are not clear, and what comes after the first three minutes, stay as they are. In the audio editor, *Lane → Pitch* shows with a dotted line how far the chords bend it, beside what you paint. *Don’t follow the chords* keeps it as you hear it now. A recording put into the grid to launch is also kept as it is heard, and follows no more.

#### Modules that follow the chords

Turn **Song** on QUANT to *Chords*, and whatever goes through it, such as a random melody from TURING, lands on the notes of the chord there now, and changes the moment the chord does. *Key* uses the notes of the song's key instead. Where the song has neither, QUANT uses the keys switched on its panel.

The example instruments that make up their own notes, such as *Wandering melody*, *Turing melody* and *Gated bells*, work this way; hear them in the example songs *Chance of rain* and *Slow bells*, and an acid line in *House arrangement*.

#### Songs

The Song menu, first in the tracks' toolbar, starts a new song (one track, with no instrument until you choose one), opens the ones you saved under *My songs*, and lists them in *Songs by Category*, with a search box, beside eighteen **example songs**: Pachelbel's *Canon in D*, Bach's *Prelude in C*, Mozart's *Eine kleine Nachtmusik* for strings, the Allegretto of Beethoven's *Symphony No. 7* for an orchestra of twelve tracks, Grieg's *In the Hall of the Mountain King* for one of fourteen, the *Largo* from Dvořák's *New World Symphony*, Joplin's *The Entertainer*, the old English tune *Greensleeves*, and pieces written for Noise Kitchen: the synth-pop of *Neon harbour*, the industrial metal march *Eisenherz*, with words that light up as it plays, *Stage lights*, made for launching its clips, *Bending light*, whose sounds are all wavetables, *Waltz in the middle*, which shows linked clips, a key change and bars that change their length, the hopping *Rubber ball*, *One bar, many chords*, whose bass, plucks and pad play a whole song from one bar each by following its chords, *House arrangement*, a house track arranged with clips, *Chance of rain*, whose melody and bells are left to chance but keep to the chords, and *Slow bells*, an ambient piece whose bells choose their own notes.

In *Song properties…* you name and describe the song, give it a category (a built-in one, or one of your own; each has a colour, and its songs have the same one in the menu and on the Song button), save it in this browser (or choose *Save song* above it in the menu, or press Ctrl+S), share it as a link, and export or import it as a file with its instruments and samples inside.

**Back up everything** kept in the browser under *Settings → General → Backup*: the open song, all saved songs, instruments and sub-patches, module presets and libraries, samples and recordings, settings, and the assistant's conversation go into one file (`.nkbackup`), but never an API key. *Restore a backup…* shows what a file has and asks before it replaces everything, as Undo cannot take that back; samples already here are kept. Reloading the page keeps the track, the notes and the places you had scrolled to in each view.

*Reload song*, below it in the menu, puts a song you have saved back to how you last saved it, without the changes made since, and an example song back to how it came. It shows only for those: a song saved in this browser under its name, or an example.

A song or instrument of your own may have **the same name as one that comes with the app**. The two stay apart: the menus write *yours*, *example* or *built-in* after them, and each reloads to its own. An example is yours once you rename it. To save one over your own of the same name, press **Replace yours** in its properties.

Opening or reloading a song can be undone. Point at a song in the menu, or at the Song button, to see its description and its instruments; point at an instrument there, or at a track in Song properties, to read about that instrument.

#### Import MIDI files

*Import MIDI or tracker file…* in the Song menu, or a `.mid` file dropped on the tracks, makes a song of it: a track for each part, with the built-in instrument that stands for its MIDI program, its volume, its pan and its notes, lengthened where the pedal holds them. Tempo changes, pitch bends, vibrato, fades and moving pans come along, and bars may be of any length, such as 7/8.

A dialog first shows the parts; leave some out, choose other instruments, and then open them as a new song or add them to the one you have.

There is a built-in instrument for each of the 128 General MIDI programs, and drums get the *GM drum kit*. A part you give another instrument is marked ≈.

What the file says about itself, such as its title, copyright, key, and the notes of whoever made it, goes into the description of a new song. Markers on bar lines, which many files have where a verse or a chorus starts, become the sections of the song. Lyrics and the words of karaoke files become its lyrics, if you leave their box ticked.

Once the assistant is enabled, the dialog also offers **Modify it with the assistant**, for a file opened as a new song: say if you like what the music is or how it should sound, such as *Jarre composition*, and choose what may change. *Sounds and mix* gives the parts better instruments, effects and levels, lets some knobs move along the song (a filter that opens slowly, a fade), and keeps every note, the tempo and the length; *Also add parts* may add tracks, such as a pad or drums; *Rearrange freely* may change anything. Instruments you choose yourself in the dialog are kept.

The assistant then works by itself, in two to four passes that the panel shows, and **Stop** ends it. The app refuses any edit that breaks your choice. Undo brings back the plain song, and Redo the modified one; tick *Also save the original as its own song* to keep the plain one in the Song menu too, and save the modified one yourself.

The assistant cannot hear the song, so it goes by the notes, what it knows of the style, and measured levels: at the end it measures how loud each part is and how much of your computer the sound takes, and corrects the mix.

#### Import tracker files

The same menu entry, or a file dropped on the tracks, opens **MOD files** of ProTracker and the trackers that followed it, **XM files** of FastTracker 2 and **S3M files** of Scream Tracker 3, with 1 to 32 channels, as songs to edit: a track for each instrument, played by KEYS and MULTI with its own samples, a clip and a section for each pattern, and the effects as pitch bends, volume and pan. Uneven speeds become tempo changes, or swing where they go by turns.

The instruments of an XM file keep the samples of their keys, their volume and pan envelopes and their fade, all of which you can change in MULTI. Notes that ring on after they are let go and notes that are cut off are on tracks of their own. A volume for the whole song that changes becomes a line for the master volume.

A dialog first shows the instruments; hear them, leave some out, and for a MOD file choose *Original stereo* for channels wholly left and right. The samples go into a category of the song's name, and opening the same file again adds none. What a song cannot hold, such as the Amiga's filter, is named in the dialog. Some S3M files also play the AdLib sound chip of old sound cards, which has no samples: those parts are left out, and the dialog says how many notes that is. A song that goes round has its loop marked: switch *Loop* on. IT files do not open.

Once the assistant is enabled, this dialog too offers **Modify it with the assistant**, for a file opened as a new song. It may add filters, effects and movement and set the levels; the file's samples, every note, the tempo and the length stay.

#### Modify a song with the assistant

Once the assistant is enabled, the Song menu also has **Modify with the assistant…**, which works on the whole song at hand, one of yours or an example. Say if you like how it should sound, and choose what may change, as for a [MIDI file](#import-midi-files): the sounds and the mix, new parts too, or anything. *Keep the instruments*, on at first, lets it turn their knobs and add effects, but not swap them. Samples and recordings of yours always stay. One Undo brings back the song as it was.

#### Keep a song file small

A song file holds the recordings its clips play. *Leave out what no clip plays*, in *Song properties → Export / Import*, is on to begin with: the file then has only the parts the song needs, with a second around each, and all takes you can still choose from. The recordings in this browser stay whole. Turn it off to keep everything that was trimmed away in the file too.

It can also free space in the browser: export the song, import the file, and delete the long recordings in the *Samples* window once nothing else uses them.

#### Save a song as a MIDI file

*Save as MIDI file…* in Song properties → Export / Import, for other music programs and keyboards. The file holds the notes, the tempo and the bar length with their changes, the sections as markers, the lyrics that have a time (of a song with several, the ones you choose in the dialog), and each track's volume, pan, bends, modulation and fades. It does not hold the sounds, the master volume, or what sequencers play by themselves.

A dialog lists the tracks with the General MIDI instrument that stands for each; choose others, or leave tracks out. Tracks that are silent in the mix are left out to begin with. A MIDI file has 15 channels besides the drums, so in larger songs the tracks most alike share one, and the dialog says what that costs.

#### Export a song as audio

*Export audio…* in *Song properties → Export / Import* renders all its tracks, as they are mixed, to MP3 or WAV, faster than real time. The file is named after the song and the time, such as `neon-harbour-2026-12-17-153000.nk.mp3`.

Choose the whole song, the loop, or a number of bars, and how long the end rings out; with 0 seconds a loop repeats without a gap. *Each track as its own file* saves every track that is heard as a file (a stem), all equally long, in one ZIP file, for mixing or working on in another program.

**Is it loud enough?** *Check the loudness* in the same dialog, also for an instrument, renders the sound without saving it, and tells how loud it is to the ear, in LUFS, how high it peaks, and what that means beside other music. With *Loudness* you can bring the file to a usual level:

- **As it is mixed** changes nothing.
- **Streaming (−14 LUFS)** is what most streaming services play music at.
- **Softer (−16 LUFS)** leaves more room between soft and loud.
- **Loud (−10 LUFS)** is for a file played beside loud ones. Drums may lose some of their punch.

The highest peaks are held back smoothly at −1 dB, so nothing is cut off, in MP3 either. The dialog says by how much. The song itself does not change, and stems always keep their levels.

### Build instruments

#### The essentials

Noise Kitchen has **66 modules** in the spirit of Eurorack and VCV Rack: sound sources, filters, envelopes, modulation, sequencers, utilities, effects, and audio in and out. There are also **more than 200 preset instruments** in 11 categories, from *Getting started* to generative patches and live loopers, with one for every General MIDI program: pianos, guitars, strings, saxophones, bells, and even a telephone. Each one explains how it works and what to try next.

**Patch cables** droop and glow with the signal they carry. Any output can feed several inputs, and an input adds up everything plugged into it. Click a cable to give it the next colour, or pick one from its menu (right-click it), or hide all cables but their plugs with *Cables* in the toolbar; the slider beside it makes them fainter. A **polyphonic cable** is one thick cable that carries up to eight voices. It has jacks and plugs of its own: round, with a ring of pins. Patch KEYS or MIDI-CV P V/O into a single VCO, and the oscillators, filters, envelopes and amplifiers along the cable each play every voice. KEYS and MIDI-CV also have one jack per voice for patching voices separately.

A **small dark badge** beside a module's name says that something comes to it from the track or the song without a cable: a note for the notes of the track, a metronome for the song's tempo, bars of text for its chords or key, and a wave for the sound of other tracks (in RETURN) or the track's own recordings (in INPUT). On a narrow module it is under the name. Inputs that this concerns, such as *Clk* of a sequencer that keeps to the song, have a small arrow at their left. Rest the pointer on the badge or the input to read what it is. Patch a cable into *Clk* and its mark goes, as the cable then has the say. While the song plays, these inputs are lit by what a cable would have to carry for the same result, and their tooltips tell it in volts. KEYS, MIDI-CV and SEQ-8 have no such inputs, so they show **track inputs**: jacks with a dashed edge: Gate, V/Oct and Vel (KEYS also Bend and Mod), or Clk, lit in the same way, with the voltages of all notes now in their tooltips. After a note its pitch and velocity voltages stay, but the lights go dark. Track inputs only show what comes: no cable goes there.

There is **built-in help** for every module, knob and jack. Hovering over a jack shows the signal on it right now. In the menus, hovering over a module name says in one line what the module is for. At your first visit the **Welcome** dialog says what the app is and how to begin. From there you can open an example song and hear it at once, [presented](#present-the-song-with-its-lyrics) over the whole screen with its words and a picture that moves with it (Esc leaves the full screen, and *Present* then shows its tracks), or open any built-in instrument alone in a new song, or a MIDI or tracker file of your own. The song and the instrument are chosen from menus like those of the main view, by category or by searching, with the same colours and tooltips. At its foot, as in *About*, a link takes you to GitHub to report a problem or suggest an idea. **Welcome…** in Settings opens it again.

Modules that do similar jobs **share a colour** (reds make sound, blues shape it, purples modulate, greens are effects), in the rack and in the menus, where modules are listed family by family. Instruments have the colour of their category, in the menus, in *Add track* and as a bar before their names on the tracks; a track keeps a colour of its own. **Each view has a toolbar:** the tracks have their own (Song menu, bar length, swing, quantize, snap, zoom), and so does the instrument (Instrument menu, zoom, cables). The one at the top holds what serves both.

**Play it your way:** computer keyboard, on-screen keys, a MIDI keyboard (Web MIDI), sequencers and clocks, or your microphone. The **drum kit**, KIT, plays the 47 drums of General MIDI, from a track, the computer keyboard, a MIDI keyboard, its pads or triggers. The kick, snare and hi-hats have jacks of their own, for effects on just one of them. The cog on its panel opens *Drum sounds*, a list of all its drums and what each plays, by kind and then by name, as on its pads: any of them can have the sound of another, one note of an instrument or a sample of yours, and its own tuning (the note it comes to is shown over the knob; for an exact note, right-click the knob, or hold a finger on it, and type one, such as C2), decay, volume and place between left and right. *An instrument* records a note of a built-in instrument or one of yours as a sample, which takes up to a few seconds. It then sounds the same at each hit, only louder or softer. *Its note* in the same menu records another note, and *Make again* the instrument as it is saved now, as later changes of it are not followed. Such samples are in the category *Drum sounds* of your samples. Choose a sample from the list, load a sound file there, or drop a file on the drum or on its pad. A drum plays the first 10 seconds of a sample at most, in stereo in the mix, and hi-hats made of samples still cut each other off. You hear each change. The drum keeps its note and its output, so the hits in your clips stay as they are, and the pads and the drum editor show the name of the sound you chose. Load *GM drum kit* to play it, or *Drum kit tour* to hear what it does.

With a **MIDI keyboard**, the Welcome dialog, or a short offer the first time a device is noticed, opens a new song with an instrument for the keys and a drum kit for the pads, ready to record. A panel beside the rack says what each control does, and ticks it when the app hears it. Settings shows the panel again. The pads of a MIDI controller play the track with the drum kit while its keys play the track you see. The sustain pedal and the pitch and modulation wheels work on every track. *Settings* lists the MIDI devices, lets you choose which ones to play from, and shows what they send. **MIDI learn** maps a knob or slider on a hardware MIDI controller to any knob on screen. It takes over once it has reached the position of the knob, so the sound does not jump.

**Rack templates** save you from building the same start again and again. *Save as template…* in the Instrument menu keeps the rack you have, with its modules, knobs and cables; give it a description if you like, and tick **Use for new instruments** and it is the default, which *New instrument*, *New song* and a new empty track begin with. *New from template* beside it begins with another one this once: one of your own, or a built-in one (*Voice*, *Voice from the track*, *Sequence*, *Drums*, *Effect*, *Recording effects*, or *Empty*, which is the default until you choose). To change the default later, or to rename, describe or delete templates, choose *New from template → Rack templates…*. The list there, and the tooltips in the menu, show the modules of each. A new instrument is a copy, so changing it never changes the template.

Type an **exact value** into any knob (440, 1.2 kHz, 250 ms), and Initialize or Randomize a module's knobs from its menu. **Module presets** save a module's settings under a name from its menu (*Presets…*), and load them into any module of the same type, in any rack. A SAMPLER preset keeps its sample, and a SCRIPT preset its code and name, and a NOTE preset its text. Presets are kept in this browser. **Bypass** any module with Ctrl+E or its menu: effects and filters pass their input straight through, other modules go silent, and every setting and cable stays.

The NEW ROW strip starts a **row of your own**: it makes the module after it start on a new row of the rack. Drag it, and the rack rearranges itself as you go: carry it right, into the empty end of a row, and the next modules move up as soon as they fit before it.

**INDENT** leaves empty space in a row, so that the modules after it start further to the right, under the ones they belong to. Drag its right edge to make it wider or narrower, and the space itself to move it.

**NOTE** is a sheet of paper on the rack. Click *Write* on it, or double-click the paper, to say what to press first or what the modules beside it do; headings, lists and **bold** words work. Its right edge sets how wide it is, and the text goes along when you share the instrument.

**The voices of a chord one by one:** SPLIT takes a thick cable apart, so that each note has jacks of its own, and MERGE joins them again. With a GATE for each voice in between, a chord is strummed: see the instrument *Strummed strings*. *Drifting keys* shows XFADE, which fades between two sounds and moves them from left to right, and *Shimmer pad* a PITCH in the way round a reverb.

**Record** the output as MP3 (96–320 kbit/s) or lossless WAV (16-bit, 24-bit or 32-bit float), in stereo or mono. The gear button next to Rec opens the recording settings. Or **export audio** faster than real time: render any length of the rack to MP3 or WAV without playing it, from *Export audio…* in *Instrument properties → Export / Import*. Sequencers start from their first step, so the same rack always gives the same file.

*Share as a link…* in *Instrument properties → Export / Import* makes **an address that opens the rack**, cables and settings included. The rack travels inside the link, so nothing is uploaded. Samples you loaded yourself are not included; export a file for those.

**Undo and redo** go up to 200 steps, including the deletion of a saved song, instrument or sub-patch. Every step says what it did: point at Undo or Redo to see what it would take back or do again (*Undo: Moved 3 clips*), and after pressing one the app says what it undid or redid. **Hold either button** for the list of all steps, each with how long ago it was made (point at that for the exact time), the newest at the top and *Now* where you are: click one to go straight to the song as it was after it, back or ahead. The nearest 50 steps are still there after you reload the page, or when you open the app again after closing it with the same song, back to the last one that changed something outside the song, such as deleting a saved instrument or changing a sample. Each browser tab keeps its own song and steps, so several can be open at once; a new tab opens the song saved last. **Modules that are not installed** are never lost. An instrument holding a module this app does not know (one from a newer version, or a module library not installed here) loads with a grey placeholder in its place, named after the module, that keeps its settings and the jacks its cables use, so saving and sharing the instrument loses nothing. It makes no sound. Once the module is known, loading the instrument again brings it back.

**Freeze a track** when a song gets too heavy for the computer and starts to crackle: *Sound → Freeze* in the track's ⋯ menu. The app records what its instrument plays along the song, and then plays that recording in its place, which takes almost no computing. You can go on changing a frozen track, or the tempo and the chords: its instrument plays until it has been recorded again, by itself, a moment after. Volume, pan, sends, mute and solo work as always. A ❄ at the track's name shows it is frozen, or how far the recording is; click it to unfreeze. While a frozen track is armed or its notes are open, its instrument plays, so that you can play it by hand. Effect tracks, tracks that keep their own tempo, and instruments with INPUT or LOOPER cannot be frozen. To cut or stretch what a track plays, turn it into a recording instead.

The **CPU meter** in the toolbar is a rough estimate: one bar with two colours, *Sound* (how much of the computer's real-time audio budget the sound of all tracks uses now, more while more notes sound) and *UI* (how much of the page's time goes to redrawing scopes, meters and lights). Click it for the most the sound can take, with every voice sounding, for what each track takes, heaviest first (click one to show it), and for the heaviest modules of the instrument on show. That instrument's own figure stands beside its name in the instrument view's toolbar, after the arrows. Settings can hide all of this. **Pause** (❚❚), right of Play in the main toolbar, stops all sound, of every track, and stays paused after a reload until you press Resume, or play or record the song.

It works on **desktop and tablet**, with mouse, touch and pen. This includes long press and double tap for cables, and zooming with two fingers in the rack, the tracks and the editors. On a touch screen a **Select** button in the toolbar at the top stands in for the Ctrl key: while it is on, taps add clips, notes, pieces or modules to those selected. The app **ships as a single HTML file** (plus icons and a small script for offline use), with no server, and nothing to install.

It also **works without a network**: after your first visit to the GitHub Pages version the browser keeps a copy of the app, fonts included, and opens that when there is no network or it is very slow. With a network you always get the newest version. If you like, **install it** as an app of its own, with an icon and a window without the browser's bars: *Settings → General → Install* in Chrome and Edge, *Share → Add to Home Screen* on an iPhone or iPad, or your browser's own menu. The installed app has the songs you made in that browser, except on an iPhone or iPad, where it starts empty: take them along with a backup. Browsers can delete what a page keeps, so make a backup now and then anyway. Only the assistant needs a network.

#### Updates, backups and a copy of your own

Noise Kitchen changes often, and the page updates itself: the next time you open it with a network, you have the newest version. Your songs stay, and new versions are made to open what older ones saved. Still, something may sound or work differently, or go wrong. So if a song matters to you:

1. **Make a backup now and then**, with *Settings → General → Backup*, and keep the file outside the browser. This is what saves your work: songs, instruments and recordings are kept by the browser, not in the page. For a single song, use *Export file* in *Song properties → Export / Import*, and export it as audio too, which no update can change.
2. **Keep a copy of the app**, if you want to go on with the version you have. Choose *Save page as* in the browser's own menu (Ctrl+S saves the song in the app instead). As the type, take *HTML only*, not the complete page. The file is the whole app and never updates itself; open it by double-clicking it.

A copy starts empty, as the browser keeps its songs apart from those of the web page: restore your backup in it. It has been tried in Chrome; other browsers may hold back some of what a page opened from a file can do. A backup or file from a newer version may not open in an older copy, so make a backup with the same version you keep.

#### Panels for adding things

At the left of the rack, *Add module* lists every module, and at the left of the tracks, *Add track* lists the instruments a new track can play, by category, your own first in each. Both put your favourites (☆) and what you added last first, have a search box, headings and categories that open and fold away what is under them (all are folded at first) and tell how many things that is, and show with a number such as ×2 what is in use already. Click one to add it.

The toolbar over an instrument has the switches of its track too (ON, R, M, S, the microphone and F), with its volume and pan, so that you need not go back to the tracks for them.

**On a phone,** upright or held sideways, each track takes one low line: its name beside its clips, and M, S or R while they are on. Its **▾** unfolds the rest over that line: the instrument, volume and pan, the sends and the menu.

The arrow at the top folds a panel into a narrow strip, and a click on the strip opens it again. Where there is little room, as on a phone or beside the open assistant, the panels start folded; a panel then opens over the view and closes when you have chosen.

#### Guides of the views

**Every toolbar has a ? at its right end,** which opens the guide of its view: the main view, the track view, the instrument view, the piano roll, the drum editor and the audio editor. Each tells how to begin, what every control does, and all the keyboard shortcuts of that view, written for your keyboard: with ⌘ on a Mac, and left out where there is no keyboard. The tabs at the top go from one view to another.

**The window can stay open while you work:** everything behind it works as usual. Drag it by its top to where it is out of the way, and its bottom right corner to make it larger or smaller. After a reload of the page it is where you left it, at the same place in the text. The **?** key opens the guide of the view you are in, and closes it again, as the ? of the toolbar does. The documentation of a module opens in the same window.

#### Toolbars

Each toolbar stays on one line. Where there is not room for everything, the tools used least move into a **⋯** menu at its right, where they work as in the toolbar. When everything fits, there is no such menu.

Click the pin beside a tool in the menu to keep it in the toolbar at every width. *Toolbars* in Settings lists everything in every toolbar, to pin and unpin. If you pin more than one line holds, the toolbar takes more lines. *Show all, on several lines* never hides anything. This browser remembers your choices.

#### Mixer

**Mixer** in the top toolbar, with the level meter, shows every track as a strip side by side, in place of the timeline (its green light is then on): its name (click it to show its instrument), its instrument (the ▾ gives it another, as in the head of the track), *ON*, *M* and *S*, what it sends to effect tracks, how much it ducks, its pan, a fader for its volume with a scale in dB, and its meter, with the **master** first, at the left. All faders are equally high.

Under each fader is its volume in percent and dB, and over the meter the loudest peak so far, in dB: it turns red over full scale, and a click starts it again.

Everything there is the same as in the heads of the rows, lines along the song included: right-click a fader to make it follow one. It works in the split view too, with the instrument below. Click *Mixer* again for the timeline.

#### URL parameters: open a song from the address

The address (URL) of the app can say what to open, for a bookmark, a link on a web page or a show. Put a `?` after the address, and `&` between the parameters, in any order:

| Parameter | What it does |
|---|---|
| `song=Eisenherz` | Opens the song of that name: an example song, or else one saved in this browser. Write a space as `+` or `%20` (`song=Canon+in+D`). |
| `song=Eisenherz&mine` | Opens your own song of that name, saved in this browser, where an example has the name too. |
| `present` | Presents it in full screen |
| `play` | Plays it |

`mine`, `present` and `play` need no value. With `0`, `no`, `off` or `false`, as in `play=0`, they are off.

Together: `https://mhinkka.github.io/noise-kitchen/?song=Eisenherz&present&play`. Without `song`, *present* and *play* go for the song that is open already. In a share link, they stand before its `#`.

A browser lets a page play and fill the screen only after a click or a key, so the app asks you to press **Start** first (Enter does it too). It is left out where only `play` is asked for and your browser allows it by itself. The song takes the place of the one that was open, which Undo brings back, and the address is then cleared, so that a reload does not take back your changes. If it is your first visit, the Welcome dialog waits until you open the app without any of these.

#### Shared effects

One reverb or echo can serve many tracks, which takes far less of the processor than one on each. Add **Shared hall**, **Shared room** or **Shared echo** (Effects & textures) as a track: it is an **effect track**, whose instrument starts from **RETURN**.

Every other track then has a slider **→** with its name under the volume and pan, which sends that much of the track to it, after its volume and pan. Effect tracks stay heard when you solo another track. The orchestral example songs play into a shared *Hall* this way.

#### Ducking

A bass often hides the kick drum, as both are low. Let the bass **duck**: it gets softer for a moment whenever the drums sound, and both are heard clearly. In the **⋯** menu of the bass, choose *Duck under* and then the track with the drums. With more depth it becomes the pumping sound of dance music, which suits pads and chords too.

- **Depth** says how much softer the track gets. It is also the **↓** slider under the volume and pan, in the mixer too.
- **Release** says how long it takes to swell back.
- **Low sounds only** listens for the kick drum alone, so that the snare and the hi-hats do not duck anything. It is on by itself for a track with a drum kit. *Ducking settings…* in the ⋯ menu opens these again.

In the head of the track and in the mixer, the **↓** slider names the track it ducks under, and lights up towards its knob while the track is being turned down. The other track shows **↑** and the names of those that duck under it.

A track ducks the same whatever the volume of the other, so you can turn that one down to nothing and use it for the pumping alone. Mute stops the ducking. Groups and effect tracks can duck, but not be ducked under: choose the track in the group that has the kick. Exported songs, stems and frozen tracks all have it. Inside one instrument, **COMP** does the same with its *Sidechain* jack.

#### Track groups

Tracks are numbered from the top, in the corner of their heads and of their strips in the mixer. A track in a folded group keeps its number.

Put tracks that belong together, such as the drums or all the strings, into a **group**: drag one by its **⠿** right on top of another, and let go when it says *Group with …*. Drag more tracks onto the group or among its tracks to add them, and drag a track above or below the group to take it out. The ⋯ menu of a track can do the same, with *Move and group → New group with this track* and *Put into*. The sound of its tracks goes through the group, so its volume, pan, mute, solo, sends and lines work on all of them at once.

*Group of 5* on the group folds its tracks away and brings them back, in the mixer too; their clips stay visible, small, on the group's lane. Drag the group to move everything in it. Copying, duplicating and deleting a group take its tracks along, and *Dissolve* takes away only the group.

A group has an instrument of its own, which passes the sound from **RETURN** to **AUDIO**. Put an effect between the two, such as a compressor or an EQ, and it works on the whole group.

What a track in the group sends to an effect track does not follow the group's volume. Use the **→** slider of the group itself for a reverb that does.

#### Knobs that move along the song

Right-click a knob or a switch and choose *Automate*, then draw the line it follows under its track: a filter that opens through a build-up, an echo that swells at the end of a verse. The knob turns on screen while the song plays, and the song is exported as you hear it. A knob keeps its own value for when the song is stopped.

Or **record** it: choose **Knobs** from the arrow beside Record (a small knob then shows in the button), then turn knobs (on screen, or on a MIDI controller) while you record; each movement becomes points of the knob's line, and Undo takes back the whole recording.

**Change the lines where you work on the clip:** open a clip in the piano roll, the drum editor or the audio editor, and choose the knob under *Knobs* in **Lane**. A dot marks the knobs that move under the clip. Click to add a point, drag points or the line between them, and select points and press Del to remove them. **To remove what a knob does under one clip,** click *Clear* there, or right-click the clip and choose *Remove changes of …* (with several knobs, under *Knob changes*). The knob then stays as it was before the clip, and the rest of its line stays.

A track's **volume and pan** and the **master volume** can follow lines too (right-click the slider), and so can **SCENES** Morph, A and B, which then move the knobs the scenes store. DELAY Time moves smoothly along its line, without steps.

**Lines follow their clips:** move or copy a clip, and the part of each line under it goes along, so a sweep stays with its notes. Click *Lines follow* over the tracks to switch that off and leave the lines where they are; the button is there once the song has a line.

#### Arturia MiniLab 3

Plug it in and it works. Its eight knobs move the knobs that matter most in the instrument you see, named in a bar over the rack and marked on the rack itself with a thin ring and the number of the MiniLab’s knob, and you can choose others: right-click a knob on screen. A knob lights up while you turn it, with a dashed ring while yours still has to meet it. If it is inside a sub-patch, the button that opens the sub-patch lights up. The faders set the volume of the tracks. The main knob goes through the tracks; click it for a list of instruments, turn, and click to load one.

In its DAW mode (Shift + pad 3, marked *Prog*), hold Shift and press pads 4 to 8 to loop, stop, play, record and tap the tempo. Its arpeggiator can keep time with the song, whose tempo is sent to it; if a key you hold plays over and over, the arpeggiator is on, and Shift + pad 1 (*Arp*) switches it off.

It can also show what happens in the app: switch on *Settings → Devices → Show what happens on the controller*. Its display then names the track, the knob or fader you move with its value, and the drum that a pad you strike plays, and goes back to the track after two seconds. Its pads take the colours of the drums they play, also of those you put on them yourself, and flash as the song plays them. A pad that plays nothing is dark. In the drum editor a line beside the name of each drum shows the colour of its pad, as it does in the list of *Drums…* and on each pad of the KIT module. Your browser asks for permission first.

#### Instrument properties

Open *Instrument properties* from the Instrument menu to give the instrument a name, a description, a category and a MIDI program, to see the modules it uses, save it in this browser (or choose *Save instrument* above it in the menu, or press Ctrl+Shift+S), share it as a link, export its audio, and copy it, or import or export it as a file. The instruments saved in this browser are listed under *Saved in this browser*, which opens with a click.

*Reload instrument*, in the Instrument menu and in a track’s ⋯ menu, puts one track’s instrument back to how it was, while its clips, mix, group and lines stay. That is how you last saved it, in the song or by itself, or else how it came with the app. An **orange mark** on a knob shows where it was there, so you can see what has been changed, such as by the knobs of a MIDI controller. Undo brings your changes back.

The description can use Markdown (**bold**, *italic*, headings, lists, quotes, `code` and links); **Preview** beside it shows the result. A long description scrolls, and its icon button opens it whole in a separate dialog, in Instrument properties and in the menus' tooltips (move the pointer onto the tooltip to scroll it or press the button).

Instrument properties also list the **modules** and **samples** of the instrument: a click on one opens *Module properties* or *Sample properties*. Song properties list the tracks, and a click on one opens the properties of its instrument. The properties of an instrument or a song that is not open come from its tooltip: they show a copy, and what you change there is kept when you press **Save**.

Name and description apply as you type, and Undo takes them back; they travel in saved instruments, files and share links.

Point at an instrument in the Instrument menu, or at the instrument's name in the toolbar for the one on the rack, to see its description and the modules it uses; at the name in the head of a track you also see its category, in its colour; a sub-patch opens up there, and in Instrument properties, into the modules inside it, grouped on a background in its colour.

Your saved instruments are also listed in Instruments by Module and, once they have a category, in Instruments by Category. Choose **New category…** in the Category list to add a category of your own; a category of your own can be deleted again (its saved instruments are kept, with no category), while the built-in ones stay.

**MIDI program** says which of the 128 General MIDI instruments this one stands for, the list MIDI files choose from by number; it shows in the instrument's tooltip, and *Instruments by General MIDI* lists the instruments that have one, by family. The search boxes find instruments by name, or by the program's name or number, such as *violin* or *41*. The built-in instruments with a program follow how hard each note is played, and most of them play chords.

The built-in instruments cannot be changed for good: to save one, or change its description, category or MIDI program, give it another name first.

**Manage your samples** in the *Samples* window: *Settings → General → Samples…*, or *Manage samples…* in the sample menus of SAMPLER, MULTI and the lanes, and in *Sample properties*, where the name and category of that one sample can be changed too. It shows every sample and recording in this browser, to hear, rename, sort into categories of your own, save as WAV files and delete, one or several at a time, and tells where each is used: in the open song, saved songs and instruments, sub-patches, libraries and module presets. *Select unused* finds those nothing uses, and *Delete unused…* deletes, after asking, those of them that have no category: a sample you have put in a category is kept. Deleting one that is used asks first, and Undo brings it back until the page is closed.

Your own samples can be loaded into SAMPLER, or recorded straight into it from the microphone with its **Rec** button (up to 30 seconds; the silence at each end is cut and the level evened out).

**See a sound** in the *Analyse* window: its spectrogram, with time across, pitch upwards and loud tones bright, its average spectrum and its wave, with where things start in it. It names the note the sound plays and how far off it is, its loudness and highest peak. Point at the picture to read it, press in it to hear from there, or save it as a picture. It opens from *Sample properties*, the *Samples* window, the menu of a recording, and MULTI, where *Use in MULTI* tunes the sample to the note found. *Sound → Analyse the sound…* in a track’s menu, or *Analyse…* on the master strip of the mixer, does the same for bars of the song, and can show the rest of the mix over a track, in blue where it covers it. The module **SPECTRUM** shows any cable like this as it plays: try *Seeing a filter* in the Instrument menu.

**Hum a melody and get its notes.** Right-click a recording on the timeline → *Notes → Make notes from its melody*, and its notes appear on a new track below it, each where it is heard. It works for one voice at a time: humming, singing, whistling or a single instrument. It copes with some noise and with singing that is out of tune, but it is a draft, and only a sketch where the voice swoops rather than holds notes: play both together and mend what is wrong in the piano roll.

**Get the drums and the bass of a recorded song.** Right-click a recording of music on the timeline → *Notes → Make notes from its drums* or *Make notes from its bass*. The kick, the snare or clap and the hi-hat go on a new track with a drum kit, the bass line on one with a bass, each right where it is heard. Use *Beat → Find tempo and chords…* first: then the notes lie exactly on the beats of the song. It needs music with a steady beat, at least a few bars of it. A drum that does not come back from bar to bar is left out, and the message says which. Expect a draft: hi-hats are often heard wrongly as open or closed, toms and cymbals are not told apart, and a bass note may be an octave off or struck once too often. Everything happens in your browser.

**Rebuild a recorded song as tracks.** Right-click a recording of music on the timeline → *Notes → Rebuild as tracks…*, or press *Rebuild as tracks…* in the samples window for one that is stored. The dialog shows the tempo, bars and key it heard, to check with clicks and put right as in *Find tempo and chords…*, and then what it can make tracks of: the **drums**, the **bass**, the **chords**, struck in the rhythm in which the recording grows louder, and the **lead**, but only where one voice stands out clearly, which in most music none does. What is not sure is left out or not ticked, and it says so. It can also mark the **sections**: *Part A*, *Part B*, with the same letter where the music comes back. *Rebuild* fits the song to the recording, puts the tracks in a group under it, and mutes the recording, so that you hear them alone: press *M* on it to compare. One Undo takes all of it back. It is a draft to work on, not a copy: voices and most melodies are missing, and the instruments are plain ones. The drums, the bass and the lead can also be **played by sounds of the recording** itself: choose it under *Played by*, and the app cuts out each drum, and a few notes, at the moment where they are heard with the least of everything else. It takes no instruments apart, so it says which stand nearly alone and which have traces of others. Press ▶ to hear each, and *Another* to take it from another place. They become samples of a MULTI. With the assistant enabled, a box in the dialog has it choose and shape the instruments, mix them, and compare the result with the recording. If others made the music, you need their permission before you share the result.

**Make an instrument sound like a recording.** *Match to a recording…* in the Instrument menu, or in the dropdown of a track’s instrument, turns the knobs of an instrument until one note on it sounds as much as it can like one note of a sample. Choose the sample and a note in it that sounds alone: with other instruments or a voice under it, those would be taken for a part of the sound. Start from the instrument the track has, or let it find the best one of a kind, such as Bass. *Search* then plays a few hundred notes silently, for a minute or two at most, and tells how alike the two are, from 0 to 100, what is still different and which knobs it turned. Listen to the recording, to how it was and to what it found, and press *Use* to keep it, as one undo step. It leaves tuning, switches and cables alone, so an instrument that cannot make such a sound only comes a little nearer. In Firefox a search can take two or three gigabytes of memory while it runs. The assistant can do the same: ask it to make a track sound like a sample.

**Put a recording in tune.** Right-click it → *Pitch → Put in tune…*: each note is bent to the nearest of the song’s key, of the chord there, or simply to the nearest semitone. At 100 % strength it lands right on the note; about 70 % keeps more of the singer. Vibrato and slides stay. It works for one voice or instrument at a time. What it did is painted under *Lane → Pitch* in the recording’s editor, where you can change any note by hand, or clear it all.

**A tone that changes by itself** comes from **WAVE**, a wavetable oscillator. A wavetable is a row of single waves, and *Position* goes from the first to the last, blending those between. Choose one of the 14 tables with the button at the top, such as *Vowels*, *Sync sweep* or *Growl*, and turn *Position* while you hold a note, or drag up and down on the picture. Patch an LFO or an envelope into *Pos* to have it move by itself, or draw a line for *Position* along the song. *Blend* off makes it jump from wave to wave. High notes stay clean with every table. To hear it, load *Drifting clouds*, *Snarling bass*, *Talking lead*, *Tearing lead*, *Rising tide*, *Bright plucks*, *Glass bells* or *Wave sequence*, or the example song *Bending light*, where lines along the song turn *Position*.

- **Your own waves:** press *Edit…*, or double-click the picture. A table has up to 16 frames, which you *Draw*, set by *Points*, or build of *Overtones*, and hear on the keys below as you go. *Start from* puts in a simple shape or a copy of another table, *Fill between* makes the frames between two, *Tidy* smooths and lines up, and *Snap* holds what you draw to a grid. With *Hear this frame* WAVE stays at the frame you work on. *Even volume* makes all frames equally loud. The table is kept in the instrument; to use it in others, save it as a preset of the module.
- **From a recording:** in the menu of tables, choose *From a recording…*, a sample and the part of it. Single waves are taken out of it, so that *Position* goes through a sung word or a plucked string. It needs one clear note at a time.
- **From a file:** drop a WAV file with a wavetable made for another synth on the picture, or choose *From a file…*. The app guesses how long each wave in it is, shows them, and lets you correct it. The file is kept among your samples, in the category *Wavetables*. *Save as a file…* writes any table for other synths. A share link cannot carry a table from a file; an exported file does.
- **Warps** bend the waves as they play: *Bend*, *Squeeze*, *Mirror*, *Sync*, for a tearing sound without a second oscillator, and *Steps*. Turn *Warp*, or patch an envelope into its input. An oscillator at the *Sync* input restarts the wave, as in VCO.
- **Unison** plays up to five copies, *Detune* apart. Send *Out* to the left and *Out 2* to the right for a wide sound. Five copies take about twice the work of one, or seven times with a warp on.

**An instrument of several samples** is made with **MULTI**: up to 16 of them, each with the keys it plays for, its own note, tuning, volume, pan and loop (forwards or to and fro). Drop audio files on it, or press *Load files*: a note in a file’s name (*Piano C3.wav*), or the note and loop written in a WAV file, puts it on the right keys. Drop a file on a sample in the list to replace that one. Double-click one for its *Sample properties*, where you can hear it and see all that uses it. Under *Volume* and *Pan* you draw envelopes, with a point where a held note waits, or a loop; a dot on the line shows where each note that sounds is. While it plays, the wave is that of the sample played last, with its name; as soon as you point at the wave or the settings, it is the chosen one again. On the timeline and in the grid of clips, notes played by a MULTI can show as the waves of their samples, as loud, as fast and as long as they sound, with the notes behind them where a sample plays several: select clips, right-click one and choose *Show as waves*, or *Show as notes* to go back. *Find the notes* listens to all samples and tunes each to the note it plays, leaving those without one, such as drums. *Choir and kalimba* in the Instrument menu shows how it works.

#### Sub-patches

Select modules and press Ctrl+G to wrap them into one module. The cables crossing into or out of the group become its jacks, and you choose which knobs inside to show on its panel.

**Open** one (double-click its name) to see and edit the modules inside right in the rack, with a bar at the top to step back out (or Esc); its own jacks are ringed there. Its Jacks and knobs dialog adds, removes and renames jacks. Ungroup (Ctrl+Shift+G) unpacks it for good.

Save one to **My sub-patches** and it appears in the Add module panel, ready to reuse. Sub-patches can hold sub-patches, and they travel in saved files and share links.

The **Sub-patch band**, **Sub-patch song** and **Switchyard** presets (Bands & grooves) are whole bands built this way; in Sub-patch song the MELODY panel's Note 1–8 knobs are the tune, and Switchyard changes section every four bars with DIV and SWITCH, and arpeggiates with MULT and SEQ-SW.

#### Code your own modules

Code your own modules with **SCRIPT**: its sound is a JavaScript class you write, with four knobs, four inputs and four outputs.

Edit code… opens a code editor (CodeMirror, with syntax colours, line numbers, bracket matching, search and Ctrl+Enter to run) with examples (sine oscillator, bit crusher, plucked string, random voltages), a syntax check as you type and a short guide.

The **Script oscillator** (Leads) and **Script filter** (Bass) presets show SCRIPT as a morphing oscillator and as a multimode filter, each with four outputs and every knob in use; their code is also in the editor's Examples.

The JSON box of the Libraries dialog uses the same editor, and marks JSON mistakes where they are. The code is saved with the instrument.

A **Name** box in the editor, beside Examples, names the module (on its panel and in its menu), as sub-patches are named. **Make it a module** in the editor turns a script into a module of its own in the Add module panel, or exports it as a module library file. See [Writing modules as code](#writing-modules-as-code).

#### Libraries

*Libraries…*, last in the Add module panel, makes and installs library files, of two kinds.

A **module library** (`.nk-modules.json`) adds modules written as code; install the **example modules** (CRUSH, PLUCK, DRIFT and SINE) with one click.

A **sub-patch library** (`.nk-lib.json`) holds sub-patches, with any samples they use inside, and can bring modules written as code along.

**Make a library** of your own to share, or to move to another browser: tick what goes in it among your sub-patches, the SCRIPT modules you have saved (right-click one, *Presets…*), and the modules written as code that are installed here. A saved SCRIPT becomes a module of its own in the library, with its knobs as saved and only the jacks its code uses.

Install a library file someone gave you (from a file or pasted JSON) and what is in it appears in the Add module panel under the library's name; search finds them by their name or the library's.

Installed libraries can be exported again or removed. Sub-patches already in the rack stay; modules from a removed module library become placeholders until it is installed again.

#### Scenes

The SCENES module keeps up to eight snapshots of every knob beside it in the rack. Click a scene to recall it, or pick two as A and B and turn **Morph** to glide every knob from one to the other: filters sweep, and a sequencer's notes move from one tune to the next. Map Morph to a MIDI controller to play it by hand. Run switches and the output volume are never stored.

The **Scene morph** (Getting started) and **Scene melody** (Sequences & arpeggios) presets show it off; Scene melody's four scenes are four sections of a song.

#### Assistant

The assistant shows only once you give a Claude API key of your own in Settings → Assistant, or, where Noise Kitchen runs as an artifact on claude.ai, on your own Claude plan with no key: claude.ai asks you once to allow it, its use counts toward your plan's usage limits, and the panel's header says *On your plan* in place of a cost; there it cannot search the web. MIDI devices (keyboards and controllers) don't work in an artifact, while importing and exporting MIDI files does: **to have MIDI devices and the assistant together, use [the web page](https://mhinkka.github.io/noise-kitchen/) with an API key**, whose use is billed apart from a plan.

It is a panel at the right edge of the app, which folds into a strip as *Add track* and *Add module* do at the left (click the strip, or press Ctrl+I) and whose left edge you can drag to make it wider (its width, and whether it is open, are remembered). Drag the divider over the message field to make that higher, up to half of the window. There you can ask how to do something, what a module does, or why your patch sounds as it does, or ask for a change.

The assistant sees what you see (the song, the view, the selected modules, what you did last) and can read your songs, instruments, the module documentation and this guide. It can change chosen notes in clips of any length, such as every ride cymbal to a hi-hat. In a drum kit it can also change what a drum sounds like while its hits stay: ask it for a clap in place of the cowbell, a deeper kick, or one of your samples or instruments on a drum.

It can change your song (add, remove, rename and move tracks, give them instruments, mix them, send them to effect tracks, make one duck under another, put them in groups, freeze them, set the tempo, the key and the chords, write lyrics of its own or put in yours, write clips and their notes, humanize them, pick which take of a recording plays, turn clips and tracks into recordings, make clips follow the chords, and draw the lines that knobs, volumes and pans follow: "open the filter slowly over the verse", "fade out at the end") and its instruments (add and remove modules, turn knobs, patch and unpatch cables, bypass modules, make sub-patches, name them).

Everything it changes in one answer is **one undo step**, labelled with what it did, and listed as **Changes**: click a line to see that track, module or clip. What it did on the way to its answer (what it read, its changes, its remarks) is **folded under one line** that says what it was, such as *12 changes to Bass and Drums · Read the song*: click the line to see all of it. Problems and questions to you are never folded away.

It cannot hear, but it can **measure**: ask "is the bass too quiet?" or "why does it crackle?", and it plays a few bars silently and reads how loud each track and the whole are, and how much of your computer the sound takes. It can also **analyse** samples and tracks: ask "what note is this sample?", "which of these is the kick?", "tune these samples" or "why does the bass not come through?". To judge an instrument it can play a single **test note** on it silently and measure that: ask "is this bass in tune?", "make the attack of this pad softer" or "why does it click when I let go?". It can play the same note on two tracks to compare them, as when it builds a synth to replace samples. If you hummed, sang or played a melody, ask "make a song of the melody in this recording": it finds the notes, puts them on the beats and builds the rest around them, and tells you which notes it was not sure of. What a sound is, it can only guess from the numbers.

While it changes the song, the page is veiled so that your own edits don't mix into its step; **Stop** ends the answer and gives the song back. You can **send more while it works** ("leave the drums as they are"): your message shows as *Waiting…*, the assistant reads it at its next step and goes on with it in mind, or answers it next if it was just finishing, still within the one undo step. *Take back* puts a waiting message back in the field, and so does Stop. While an answer runs and the field is empty, Stop is in the place of Send.

**Copy** under an answer puts its text on the clipboard as Markdown, without the folded work.

You can **edit a message you have sent**: point at it and click the pencil beside it (on a touch screen it always shows), change the words and send it again. The new answer takes the place of everything after that message. What the assistant had already changed in your song stays, until you undo it. If the answer is still coming, it is stopped first. Messages from before the older conversation was summarised may no longer have a pencil.

You can **attach files** for it to read: texts, songs, instruments, MIDI and tracker files and pictures (a photo of sheet music, a screenshot of another synth), up to five a question, and with a Claude API key also PDF files up to 5 MB, with the **+** button, or by dropping them on the panel or pasting them ("use the bass line of this file", "set these lyrics to a tune").

Attaching opens nothing in the app; what you attach is sent to Anthropic with your question, and stays in this browser until you clear the conversation. Pictures are made smaller first, which also removes where they were taken. With a key, the assistant goes on seeing them through the conversation, and each request reads them again; on your Claude plan it sees a picture only with the question it came with. Recordings cannot be attached.

To show you where things are, it can also change what you see (the view, the mixer, the track on show, a sub-patch, the piano roll or the audio editor, dialogs, palettes, the rack's zoom and some settings, such as the theme, snapping or tooltips; ask it to “make it easier on my eyes”) and play, stop, move or loop the song.

When you ask, it saves the song or an instrument in this browser, opens a saved or example song, or deletes saved ones, all within the same one undo step (Undo brings back what it saved over or deleted), and records what you play on a track. Before anything that cannot be undone, such as recording from the microphone, it asks on a card in its answer: **Allow** or **Don't**.

While the conversation is empty, the panel suggests a few questions that fit what you see (a module selected, a song of one track, sound that waits for a click): a click puts one in the field, to send or change. After an answer it offers up to three **next steps** as buttons: a click asks one at once, or adds it to what you have typed (turn them off with *Suggest what to do next* in Settings → Assistant).

Answers appear as they are written, and each shows what it cost and how long it took. The panel's header shows what the whole conversation has cost and how full it is: a small gauge of the tokens it reads with each question, against the 100,000 at which its older part is summarised (the fuller it is, the more each question costs). The conversation is kept in this browser until you clear it; when it grows long, the assistant summarises its older part.

#### Settings

The cog at the right end of the toolbar opens the settings, in five tabs. *General* opens first, with **Welcome…** and **About Noise Kitchen…** at the top, then how the page looks and behaves; *Devices* holds the audio, microphone and MIDI settings; *Toolbars* what always shows in each toolbar; *Colors* the theme, and the colours of cables, tracks and sections; and *Assistant* the assistant.

Among them: how often scopes, meters and lights redraw, from every frame down to off, to leave more of a tablet for the sound; the **theme** (*Dark*, *Mixed*, which is dark with pale module panels, *Light*, *High contrast* for weak eyes and bright light, *Synthwave*, *Summer afternoon*, *Misty Autumn*, *Winter day*, *Christmas*, *Halloween*, *Seventies* or *Phosphor*; songs stay the same, and displays are dark in all of them) and, for those that have them, whether their **decorations** are shown: pictures behind the rack and in the empty space of the tracks, which stand still; **Colours of the theme** beside the cable, track and section colours takes those that suit such a theme, and **Theme colours for everything** gives them to all modules, cables, tracks and sections at once, now and whenever you choose another theme; show or hide the CPU meter; tooltip speed; how far cables droop; the colours new cables, and new tracks, take in turn, and those of a song's sections (add, remove or change them with a colour picker; leave only one to have it for all). *Apply to all cables*, *tracks* or *sections* gives the chosen colours at once to all that the song already has, as one undo step; press it again to deal the colours out to them in turn. The **colours of modules** are there too: one for each category, of which every module has its own slightly different shade, or *One colour for all*.

In *Devices*, for **MIDI controllers**: which devices to play from, with a light when something arrives and a *MIDI monitor* of what they send; **Send the tempo to**, which keeps the arpeggiator or sequencer of a device in time with the song (MIDI clock); **Faders move** the volumes of four tracks, or those of the track on show and the master; **Pads play the drums**, whichever track is on show; and **MIDI controls wait for the knob**, which you can switch off if a knob on screen should jump to where yours is.

In *Assistant* you can give a Claude API key of your own (made in the Claude Console; its use is billed to your Claude account), kept only until the tab is closed or reloaded and never saved by the app; the field is one that a password manager can fill in and offer to save (the tab says so in full: you give a key at your own risk, and the page may send it to Anthropic's API alone), and then choose the model from all that your key can use, the newest first, each with an estimate of what a typical answer costs, how hard it thinks, whether it suggests **what to do next** after an answer, and whether it may **search the web** (off at first; each search costs about $0.01 on top of the tokens, and your organization's admin must allow web search in the Claude Console: if it does not, the assistant answers without it and the switch is greyed out, with a tooltip saying why), or clear the conversation (without a key nothing of the assistant shows and nothing is sent).

**Size of controls** (in *General*) makes everything you press outside the music smaller or larger, from 60 to 130%: toolbars, menus, dialogs, palettes, the heads of the tracks, the grid of clips to launch and the mixer. Small ones leave more room on a tablet used with a pen, whose tip is more exact than a finger. The timeline, the piano roll, the drum editor, the audio editor and the rack keep their own zoom. It needs a browser from 2024 or later; in an older one the setting says so.

**Keep the sound in time** watches how far the speakers lag behind the sound being computed and shows a message when that delay has clearly grown (restarting is then up to you, with the button below). Where the browser does not report the speakers' delay (Safari), the delay is read from the drift between the audio clock and the page's clock.

Beside it, Settings show how late the sound is now. A **Restart audio now** button does the same by hand (moving each time to a sample rate not used lately, between 48 and 44.1 kHz, remembered across visits: Safari on iPad keeps an output per sample rate, and one that has fallen behind stays behind even after a reload; MP3 recordings made at the rates between are converted to 48 kHz as they are encoded), for sound that is late or still playing after it was stopped, and **Reload app** reloads the page with the rack kept, for when that is not enough.

On an iPad or iPhone the audio also restarts on a fresh sample rate at the first tap after the app opens, and after locking it or switching apps (away more than 3 seconds): iOS can bring the sound back late. Every automatic restart happens at the end of a tap, a click or a key, as the button's does, because only then does iOS let a page start sound properly.

**Audio details** under the buttons shows what the watch measures (the delay by each method, how fast the audio clock runs, the latest restarts and why), with a button that copies it as text.

**About Noise Kitchen…** shows when the app was built and from which git revision, links to the app on GitHub Pages and its source code, and what is inside, its license and those of its libraries, and what the browser supports (microphone permission, sample rate, audio worklets, Web MIDI).

## Getting started

You need [Node.js](https://nodejs.org/) 18 or later.

```sh
npm install
npm run dev      # development server with hot reload, usually at http://localhost:5173
npm run build    # type-checks, then builds dist/index.html
npm test         # runs the unit tests once (npm run test:watch reruns them on every change)
npm run test:changed    # runs only the tests that your uncommitted changes can break
npm run check:firefox   # builds, then tries the app in the Firefox on this computer
```

`npm run build` produces one self-contained file, `dist/index.html`, with all scripts and styles inlined. Beside it are the icons (copied from `public/`), `manifest.webmanifest`, which lets browsers install the app, and `sw.js`, the service worker that keeps a copy for opening it without a network. The page works without them too. Open it from any https web server, or from `localhost` during development.

To preview the built file locally:

```sh
npx vite preview --port 4174
```

On plain `localhost` no offline copy is kept, so that you never see an old build by mistake. To try it, open `http://app.localhost:4174` instead, then stop the server and reload.

## Tests

The unit tests in `tests/` use [Vitest](https://vitest.dev/) and run in Node, without a browser or the audio engine. They cover the app's pure logic:

- **Patches:** making modules, fresh ids, and checking loaded patches and their MIDI mappings (`sanitize`).
- **Sub-patches:** wrapping and ungrouping (an exact round trip), editing jacks and knobs, pruning, flattening for the engine, nested paths (`SubPath`), and loading.
- **MULTI:** which sample a note plays, loops, envelopes, and WAV files written and read back.
- **Songs:** tracks and clips, the mix, checking a loaded song, saving it, song files and links, reading MIDI files, whole and broken, and making songs of them, saving songs as MIDI files that open the same again, the part an export holds, and taking over the single rack of an older version.
- **Launching clips:** scenes and their clips, starting on the bar, going back to the timeline, putting what was launched into the song so that it sounds the same, recording into the grid, and the lights of the pads.
- **Playing a song:** beats to time with tempo changes and loops, bends and fades in the lanes of clips, notes starting and ending at exact times, which modules play a track's notes, and sequencers that start, step and stop with the song.
- **Scenes:** storing, recalling and morphing, knobs that switch halfway, Morph shown on a sub-patch, and scenes following modules through copies, fresh ids and ungrouping.
- **Bypass, polyphony, share links and the clipboard.**
- **Module registry and placeholders:** adding and removing module types while the app runs, their families and search, and modules of unknown types kept with their settings and cables (inside sub-patches too), left out of the sound, and brought back once their type is known.
- **Scripts:** the wrapper the code runs in (inputs, knobs, clamped outputs, errors, reset), the syntax check (which never runs the code), every example script, and bypassing scripts at every level.
- **Module library files:** reading and writing, checks and limits on every entry, definitions, registering, modules coming back when installed and turning into placeholders when removed, and making a module from a SCRIPT.
- **Sub-patch library files:** writing and reading back, leaving out rack-only settings, refusing other files and newer versions, unique names, and finding the samples to embed.
- **Module presets:** what a preset keeps, checking it when read back, and loading it within each knob's range.
- **Clock division:** DIV's divisions, multiplications, tempo changes, resets and gate lengths.
- **Output delay watch:** when a growing delay to the speakers counts as lag, and that steady or briefly spiking delays do not.
- **Recordings:** splitting, fades, takes, silence, hits, stretching and pitch, and the tempo, chords, drums, bass and melody heard in test sounds.
- **Lyrics:** lines and their times, LRC files, lyrics in MIDI files, and several lyrics in one song.
- **The assistant:** its tools and operations, what it may change, and its loop, answering from a script.
- **Layers:** that nothing outside the UI needs a page.
- **Knob values:** conversion to and from knob travel, display formats, and reading typed values.
- **MIDI input:** ports coming, going and switched off, known devices and their controls, which track the pads play, controls that wait for their knob, what a controller's knobs and faders move, MIDI clock, and the pedal and wheels.
- **Module catalogue:** every module's ports and knob ranges, families, colours and search.
- **Presets:** each one loads unchanged, survives a share link, and has every module cabled into AUDIO, inside sub-patches too.

`tests/fixtures.ts` holds the shared test patches, written in the preset wiring notation of `src/presetKit.ts`. Test files are type-checked with the app by `npm run build`.

`npm run check:firefox` tries the built app in a real Firefox: opening and playing a song, waves, the editors, the mixer, Settings, undo and a reload. It needs Firefox and Node 22.18 or newer, opens no window, and uses an empty profile of its own, so your Firefox is not touched. If Firefox is not found, put its path in the environment variable `FIREFOX`.

## Deployment

The app is published with GitHub Pages at <https://mhinkka.github.io/noise-kitchen/>.

The workflow in `.github/workflows/pages.yml` runs `npm ci`, `npm test` and `npm run build` on every push to `main`, then publishes `dist/`. After that it runs `npm run build:artifact` and attaches the file to the release *Latest build*, for [running the app as a Claude artifact](#as-a-claude-artifact). The built file is not committed: `dist/` is in `.gitignore`.

To set it up in a fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.

### As a Claude artifact

The app can also run as an artifact: a page on claude.ai, private to you until you share it. There the assistant can use your own Claude plan in place of an API key, but **MIDI devices (keyboards and controllers) don't work**, as claude.ai doesn't let a page use Web MIDI. MIDI files can still be imported and exported. If you want MIDI devices and the assistant, use [the web page](https://mhinkka.github.io/noise-kitchen/) with a Claude API key instead (*Settings → Assistant*). You need Claude Code (in a terminal, an editor or the Claude desktop app) signed in to a claude.ai account on a paid plan. How artifacts work, what they need and who can see them is in [Share session output as artifacts](https://code.claude.com/docs/en/artifacts) in the Claude Code documentation; the steps for this app are:

1. Download **[noise-kitchen-artifact.html](https://github.com/mhinkka/noise-kitchen/releases/download/latest-build/noise-kitchen-artifact.html)**, the whole app in one file. It is built anew at every change of the app, and the link stays the same.
2. In Claude Code, opened in the folder where the file is, ask:

   > Publish noise-kitchen-artifact.html as an artifact titled “Noise Kitchen”, as it is. Declare the capabilities `downloads`, `sample` and `microphone`.

   `sample` lets the page ask Claude on the plan of whoever views it, and `downloads` lets a page offer files to save, and `microphone` lets it record. An artifact with the microphone may be refused when you want to share it with everyone who has the link; leave it out then. Claude may ask you to approve them.
3. Open the link Claude gives you, in claude.ai or the Claude desktop app. After a few seconds the **Assistant** strip shows at the right edge. claude.ai asks once, at your first question, whether the page may use Claude.

To update it to a newer version, download the file again and ask, with the artifact's own link:

> Update the artifact https://claude.ai/artifact/… from noise-kitchen-artifact.html, and keep its capabilities.

An artifact made before the microphone was among them gets it if you ask to declare `microphone` too.

To build the file yourself, as after changing the code, run `npm run build:artifact` and use `dist-artifact/index.html` in its place. Don't use `dist/index.html`: it carries the security policy made for GitHub Pages, which stops claude.ai from adding what the assistant needs there.

The link stays the same. Some things differ from GitHub Pages: an API key cannot be used, as claude.ai lets the page connect to no other site, and the page runs in a frame that holds back some of what a browser allows, such as MIDI devices. **The microphone** works if the artifact declares it: claude.ai asks once, when you first record, and loads the page anew when you allow it, so then press record again. If you said no, allow it in the artifact's Permissions menu. It does not work in the Claude mobile apps. claude.ai saves only some kinds of files, so a WAV file, a MIDI file or a backup is saved there as a ZIP file (a backup can be restored from it as it is). Songs and instruments you save there are kept apart from those on GitHub Pages; move them with files.

## Using Noise Kitchen

1. Choose an instrument in the Welcome dialog, or from the menu at the top left. *Getting started → First notes* is a good first stop.
2. Play with the keys **A** to **'** on your computer keyboard. **W E T Y U O P** are the sharps, and **Z** / **X** shift the octave.
3. Turn a knob, or move one cable, and listen to what changes.
4. Hover over any knob or jack to read what it does. The **?** on each module opens its full help, on touch screens too.

On a Mac, and on an iPad with a keyboard, press **⌘** where this guide says Ctrl, and **⌥** (Option) for Alt; the menus and tooltips there show them so. Without a keyboard they show no shortcuts.

### Patching

| Action | Mouse | Touch screen |
|---|---|---|
| Add a cable | Drag from a jack to another jack | Drag from a jack to another jack |
| Move a cable end | Drag a plugged jack | Drag a plugged jack |
| Add another cable to a plugged jack | Ctrl / ⌘ + drag | Hold for half a second until the jack pulses, then drag |
| Remove a cable | Right-click the jack, or double-click the cable | Double-tap the jack or the cable |
| Patch an input from the track | Right-click an empty input | Hold a finger on an empty input |
| Change a cable's colour | Click the cable for the next colour, or right-click it and pick one | Hold a finger on the cable, then pick a colour |
| Hide or show all cables | Click *Cables* over the rack | Tap *Cables* over the rack |
| Turn a knob | Drag up and down (Shift for fine), or use the wheel | Drag up and down |
| Reset a knob | Double-click | Hold a finger on it, then *Default* |
| Put a knob back to where it was in the original instrument (the orange mark) | Right-click, then *Original* | Hold a finger on it, then *Original* |
| Type a knob value | Right-click the knob, or Enter when it has focus | Hold a finger on the knob |
| Make a knob follow a line along the song | Right-click the knob or switch, Automate | Hold it, Automate |
| Make a track's volume or pan, or the master volume, follow a line | Right-click the slider, Automate | Hold the slider, Automate |
| Count in before a recording, or not | *Count-in* in the menu of the arrow beside the metronome; its length, one bar or two, is under it | The same |
| Have the metronome always on | The arrow beside the metronome in the toolbar | The same |
| Forget what is kept for Capture | *Clear what is kept* in the menu of the arrow beside Record | The same |
| Capture what you just played | With *Start automatically* on: Ctrl+Enter, or *Capture what I played* in the menu of the arrow beside Record | The menu |
| Have a recording start by itself as you begin to play or sing | *Start automatically* in the menu of the arrow beside Record, and **R** on for the track, with **Mic** for the microphone | The same |
| Record only a part of the song anew | Mark it on the strip above the bar numbers, click the arrow beside Record and choose **Punch in**, then record | The same |
| Change the line of a knob in the piano roll, drum editor or audio editor | Choose the knob in **Lane**, then click to add a point and drag points | The same, with a finger |
| Remove what a knob does under a clip | Right-click the clip, *Remove changes of …*, or *Clear* beside the knob's line in the editor | Hold the clip |
| Record knobs into their lines | Click the arrow beside Record and choose **Knobs**, record, and turn knobs or sliders | The same |
| Leave the lines of knobs in place when clips move | Click **Lines follow** over the tracks to switch it off | Tap it |
| Show or hide the lines of a track | Click **▸** beside its name in the track view | Tap it |
| Fold one line to a thin strip, or open it | Click **▾** before the line's name, or click the strip to open it; **⋯** folds or opens every line of the track | Tap the same |
| Add a point to a line, or remove one | Click; double-click the point, or Delete | Tap; double-tap the point |
| Move points | Drag a point, or the line between two of them up and down; Alt to leave the grid; arrow keys for the selected ones | Drag a point |
| Select several points | Drag a box over them, Ctrl- or Shift-click, Ctrl+A | Hold a point to add it to the selection |
| Type the value of a point; copy, paste, clear or remove a line | Right-click the line, or **⋯** beside its name | Hold an empty place, or **⋯** |
| Send a track to an effect track | Drag its **→** slider under Vol and Pan; double-click for none | Drag the slider |
| Make a group of tracks | Drag a track by **⠿** right on top of another, and more onto the group; or **⋯** → *Move and group → New group with this track* and *Put into* | The same |
| Fold the tracks of a group away, or show them | Click *Group of …* on the group | Tap it |
| Make a track duck under another | *Duck under* in its **⋯** menu; then its **↓** slider | The same |
| Humanize notes | *Humanize…* over the piano roll, or right-click notes or clips | The same; hold notes or clips |
| Put an audio file on a track | Drop the file on the track, where it should start | Hold a finger on the lane → *Add a sample at …* → *Load a sound file…* |
| Split clips, of notes or recordings | Select them, put the playhead where to split, and press Ctrl+E; or right-click the clip → *Split at …* | Hold the clip at the place → *Split at …* |
| Edit a recording up close | Double-click it, or Enter on it; Esc or **▾**, first in its toolbar, goes back | Hold a finger on it, *Edit the recording* |
| Cut a recording there | *Split*, then click where; Alt ignores the grid; Esc ends it | *Split*, then tap where |
| Scroll the audio editor | The scrollbar, or Shift + mouse wheel | Two fingers, as one finger moves the piece under it; while *Split* is on, one finger too |
| Copy, cut, silence or delete a part of a recording | *Select part* over the pieces, then drag over the wave: Ctrl+C, Ctrl+X, Shift+Delete, Delete; or right-click the part | *Select part*, drag a finger over the wave, then hold a finger on the part |
| Paste into a recording | Ctrl+V in the audio editor, where the mouse is or over the part selected; or right-click → *Paste here* | Hold a finger where it should go → *Paste here* |
| Put a piece elsewhere in a row of pieces that touch | Drag it over another: it goes after that when dragged to the right, and before it when dragged to the left; Alt moves it freely | Drag it over another |
| Transpose recordings, or turn them round | *Transpose* and *Backwards* over the pieces; or right-click → *Pitch → Transpose…*, *Playback → Play backwards* | Hold a finger on it → *Pitch → Transpose…*, *Playback → Play backwards* |
| Split at the hits, and put the pieces on the beat | *Hits* over the pieces, then click the flag of a mark, or right-click a piece and choose *Beat → Split at hits*; then Q, or *Beat → Put on the beat* | Hold a piece, and choose the same |
| Stretch a recording so that its hits are on the beat | Shift+Q in the audio editor, or right-click a piece and choose *Beat → Stretch to the beat* | Hold a piece, and choose *Beat → Stretch to the beat* |
| Join clips of notes into one | Select them on one track, then right-click one → *Join into one clip*: every note stays where it is, repeats are written out and gaps become rests. It is for clips with a single take | Hold a finger on one of those selected, same entry |
| Join pieces into one recording | Select them, then right-click one → *Join into one recording*. It is for clips with a single take | Hold a finger on one of those selected, same entry |
| Put the hits of a loop on keys | Right-click the recording → *Sample → Slice to keys, on a new track* | Hold a finger on it, same entry |
| Paint the volume along recordings there | Choose *Volume* in *Lane*, then drag in the strip under the pieces, or click for one step of *Snap*. *Clear*, or *Volume → Clear the painted volume* in the right-click menu, takes it away | The same, with a finger |
| Bend the pitch along recordings there | Choose *Pitch* in *Lane* and paint in the same way: a slide, a vibrato, or one note put in tune. *±2* makes the strip reach ±12 semitones. *Clear*, or *Pitch → Clear the painted pitch*, takes it away | The same, with a finger |
| Put a recording in tune | Right-click it → *Pitch → Put in tune…*, choose what its notes go to and how strongly | Hold a finger on it, same entry |
| Set the volume of pieces there | Drag the line across a piece, or type it in *Volume*; all selected change by as much | Tap a piece, then drag its line |
| Play the selected pieces there | Shift+Space, or the play button over them | The play button |
| Turn clips of notes into recordings | Right-click a clip → *Turn into a recording*; with several selected, all of them | Hold the clip, same entry |
| Make a recording of a whole track | The track’s ⋯ menu → *Sound → Turn into recordings on a new track* | The same |
| Choose which take of a clip plays | Click the number on the clip, such as *3/5*, or right-click it → *Choose the take…* (under *Takes* where there is more to do with them); with several parts selected, for all of them | Tap the number |
| Delete takes | The bin beside *All* in the rows of takes, or click the number on the clip, then the bin beside a take, or *Delete the other takes*; Del takes the one that plays | The same bins |
| Copy, cut, paste or delete a part of one take | In the rows of the takes: drag along a take (Shift: without having it play), then Ctrl+C, Ctrl+X or Del; Ctrl+V pastes into the take under the mouse. Or right-click the part | Drag along the take, then hold a finger on it for the same menu |
| Add a take to a clip of notes | *Takes* in the toolbar of the piano roll, or right-click the clip → *Takes* → *New take from this one* or *New empty take* | Tap *Takes*, or hold a finger on the clip |
| Make the selected part of a take longer or shorter | Drag one of its borders (Alt: without the grid); Tab to it, then ← and → | Drag a border |
| Pick parts of several takes | Click the number → *Pick and combine parts*, then drag along a take (Alt: without the grid), or click a piece; Tab and Enter on the keyboard | Tap the number → *Pick and combine parts*, then drag along a take or tap a piece |
| Turn a hummed melody, or the drums or bass of a song, into notes | Right-click the recording → *Notes* | Hold a finger on the recording, same entry |
| Fit a loop to the song’s tempo, or give it its own speed back | Right-click the recording → *Beat → Fit to the song’s tempo…* | Hold the recording, same entry |
| Find the tempo, bars, key and chords of a recording | Right-click it → *Beat → Find tempo and chords…* | Hold a finger on it, same entry |
| Rebuild a recording as tracks | Right-click it → *Notes → Rebuild as tracks…* | Hold a finger on it, same entry |
| Make an instrument sound like a recorded note | The dropdown of a track’s instrument, or the Instrument menu → *Match to a recording…* | Same |
| Fade a recording in or out | Drag the round handle at its top corner; with the handle in focus, arrow keys, with Shift for more | Tap the recording, then drag the handle |
| Make a recording last longer or shorter at the same pitch | Drag the grip with slanted lines at its bottom corner, or its edge with Shift held (Alt: without the grid), from an eighth to twice as long | Tap the recording, then drag the grip with slanted lines at its bottom corner; zoom in if a short one shows none. Or hold it → *Beat → Fit to the song’s tempo…*, and type how many beats it is to last |
| Take the silence out of a recording | Right-click it → *Remove silence…*, for all recordings selected | Hold it, and choose the same |
| Close the gaps between clips, or between pieces of a recording | Select them (Shift- or Ctrl-click), then right-click one → *Close the gaps between them* | Hold a finger on one of those selected, same entry |
| Swap clips that follow each other without gaps | Drag one over another → *Change their order* | Tap the clip, drag it over another → *Change their order* |
| Crossfade two recordings | Drop one over the end of the other → *Crossfade the recordings*; or right-click one where they overlap already | Hold one that overlaps → *Volume → Crossfade where it overlaps* |
| Make a recording louder or quieter, set its volume in dB, get back what was trimmed, or save it as a WAV file | Right-click the recording | Hold the recording |
| Record the microphone onto a track | Switch on **Mic** on the track, arm it with **R**, and press record | Tap the same |
| Put a knob you turned while the song played back on its line | *Back to the line* in the toolbar, or stop the song | The same |
| Map a MIDI controller to a knob | Right-click the knob, MIDI learn, then move the hardware control. The knob keeps a ring and the control’s number, and lights up while you turn it | Hold the knob, MIDI learn |
| Choose what a MiniLab 3 knob moves | Right-click the knob on screen, then pick *Knob 1* to *8* | Hold the knob on screen, then pick *Knob 1* to *8* |
| See what the controls of a MIDI device do | Settings (cog) → *Show what each control does* | Settings (cog) → *Show what each control does* |
| Choose MIDI devices, or see what one sends | Settings (cog) → *MIDI devices* | Settings (cog) → *MIDI devices* |
| Initialize or randomize a module | Module menu | Module menu |
| Bypass modules | Ctrl+E for the selection, or the module menu | Module menu |
| Make a sub-patch | Ctrl+G for the selection, or the module menu | Module menu |
| Open a sub-patch | Double-click its name, or its “modules inside” button; Esc steps back out | Tap its “modules inside” button |
| Ungroup a sub-patch | Ctrl+Shift+G, or the module menu | Module menu |
| Add a module | Click it in the Add module panel, or type in its search box (a name, or what it does: “reverb”, “drum”) and press Enter | Tap the + Add module strip, then the module |
| Try the instruments of the same category on the track on show | **.** for the next and **,** for the previous, or ‹ › before its name | ‹ › before its name |
| Go to another category of instruments on the track on show | **Shift+.** for the next and **Shift+,** for the previous | *Instruments by Category* in the menu at its name |
| Keep a module or saved sub-patch at the top of Add module | Point at it in the panel and click its ☆; your favourites and what you added last are listed first | Tap its ☆ |
| Keep an instrument at the top of Add track | Point at it in the panel and click its ☆ | Tap its ☆ |
| Start a new row in the rack | Add NEW ROW, and drag it in front of the module that should come first | The same with a finger |
| Indent a row of the rack | Add INDENT, and drag it in front of the first module of the row; drag its right edge to set how wide it is | The same with a finger |
| Save the song in this browser | Ctrl+S, or Song menu → *Save song*. A song that has no name of its own yet, as an example, opens Song properties to give it one | Song menu → *Save song* |
| Save the instrument on show in this browser | Ctrl+Shift+S, or Instrument menu → *Save instrument*. One that has no name of its own yet, as a built-in one, opens Instrument properties to give it one | Instrument menu → *Save instrument* |
| Delete a saved song, instrument or sub-patch | Point at it in *My songs*, *My instruments* or the panels at the left, click its bin, and click *Delete?*. Or choose *Delete* in Song or Instrument properties, or *Delete from browser* in a sub-patch's *Jacks and knobs*, then *Delete* in the dialog that asks. Undo (Ctrl+Z) brings it back until the app is closed or reloaded; tracks that play the instrument keep their copy | Tap its bin, then *Delete?*, or the same buttons in the dialogs |
| Show the tracks, the instrument, or both | The three view buttons in the toolbar | The same buttons |
| Play or stop the song | Space, or the play button in the toolbar. Once a loop is drawn, moved or switched on, a playhead outside it goes to the nearest end of it. Drag the playhead out of the loop, and the loop is removed (Undo brings it back) | The play button |
| Play from a place in the piano roll or the drum editor | Space with the mouse over the notes: it plays from the line at the mouse, and goes round in the loop if Loop is on. Choose other beats while it goes round, and it follows them. Press it again to stop | Move the playhead there in the timeline, then the play button |
| Change the master volume | Click *Mixer* in the toolbar, then drag the Master fader; double-click it for 100% | Tap *Mixer*, then drag the fader |
| Change the song's tempo | Type it next to the play button and press Enter; it is the tempo where the playhead is | Tap the number next to the play button |
| Change the tempo from some bar on | Right-click the bar numbers or the timeline → *Change from here → Change the tempo here…*; then drag or click its mark | Hold the timeline → *Change from here → Change the tempo here…*; then drag or tap its mark |
| Change the bar length from some bar on | Right-click the bar numbers or the timeline → *Change from here → Change the bar length from bar … on…*; then drag or click its mark | Hold the timeline → the same entry; then drag or tap its mark |
| Change the key from some bar on, or transpose those bars | Right-click the bar numbers or the timeline → *Change from here → Change the key from bar … on…*; then drag or click its mark; Del removes it | Hold the timeline → the same entry; then drag or tap its mark |
| Insert empty bars, or delete bars, on all tracks | Right-click the bar numbers or the timeline → *Insert empty bars before bar …*; or loop the bars you want gone, then → *Delete bars …, where the loop is* | Hold the timeline, same entries |
| Bend notes, add vibrato, or move volume and pan | In the piano roll, choose a *Lane* and paint in the strip under the notes; a click sets one step of the grid | The same, with a finger |
| Loop a part of the song | Drag on the strip above the bar numbers; drag the bar or its ends to change it; click it, or the loop button, to switch it on or off. It is tinted over all tracks, and is also what the piano roll shows as chosen | The same with a finger |
| Remove the loop, or delete the bars it covers | Click the loop on the strip and press Del, which takes away only the mark; right-click it → *Remove the loop*, or *Delete bars …* on all tracks. *Remove the loop* is also in the menu of the chosen beats in the piano roll | Hold a finger on it |
| Move the playhead | Click or drag on the bar numbers, or use the arrow keys there. Out of a loop that is on, this removes the loop | Tap or drag on the bar numbers |
| Add an empty track (or one with your default template) | Double-click the room below the heads of the tracks, or *Add track → New instrument* | *Add track → New instrument* |
| Add a clip | Drag on an empty part of a track's lane, or double-click it for one bar; it starts at the line under the mouse | Hold a finger on the lane, New clip here |
| Select clips | Click; Shift-click another for all between them, also across tracks; Ctrl-click for one more or one less; Ctrl+A for all | Tap; for several, switch on **Select** at the top and tap each |
| Put a stored sample on a track | Right-click the lane where it should start → *Add a sample at …* → a category; or type to find one, Enter takes the first | Hold a finger on the lane, same entry |
| Hear, rename, sort and delete samples | *Settings → General → Samples…*; Ctrl or Shift chooses several, Delete deletes them, drag them to a category | Same window; the boxes choose several |
| Hear a recording’s sample, change its name or category, and see its length, format, sample rate, size and use | Right-click the recording → *Sample → Sample properties…* | Hold the recording, same entry |
| See a sound’s spectrogram and its note | *Analyse* in the *Samples* window, *Sample properties* or MULTI, or a track’s or recording’s menu. In the picture the arrow keys read it, with Shift in larger steps, and Enter plays from there | Same buttons; tap the picture to hear from there |
| Move clips | Drag them, also to another track, or use the arrow keys; Alt ignores the grid; Esc gives up the drag. On top of other clips, you are asked whether to merge them, crossfade recordings, or move the others later | Tap a clip, then drag it |
| Make a clip longer or shorter | Drag its ends, or Shift + ← / →. Notes past the end of a clip made shorter are removed, unless a linked clip still plays them; Undo brings them back | Tap a clip, then drag its ends |
| Copy clips | Ctrl / ⌘ + drag, or Ctrl+D to place the copies right after | Clip menu, Duplicate |
| Make linked copies of clips, which change together | Ctrl+Shift+D to place them right after; or Ctrl+C, then Ctrl+Shift+V where they should go | Clip menu, *Duplicate linked*; or Copy, then hold a finger on the lane, *Paste linked clips here* |
| Make a clip repeat | Right-click it, choose *Playback → Repeat the notes when made longer* (or *the recording*), then drag its right edge out: it plays again to fill the length. Select several clips first to switch them all; *Play … only once* switches it off | Hold the clip, same entry |
| Copy, cut and paste clips | Ctrl+C, Ctrl+X, Ctrl+V: they start exactly at the line that shows where the mouse is, on the track it is over or else on the track shown, and without a line at the playhead. Beside the tracks' lanes the next paste goes right after them; or right-click the lane, *Paste here* | Clip menu, Copy or Cut; then hold a finger on the lane, *Paste here* |
| Copy, cut and paste a whole track | Select it, then Ctrl+C, Ctrl+X, Ctrl+V; or ⋯ on the track. It also works between songs and browsers | ⋯ on the track |
| Delete a track | The bin on the track, or Delete after selecting it. After the last one, an empty track is left | The bin on the track |
| Repeat a clip's notes, loop the song at it, or remove it | Right-click the clip; Delete removes the selected ones | Hold a finger on the clip |
| See the place under the mouse | Move it over the tracks, the piano roll or the audio editor: a line shows it in both views, and over the takes under them, on the grid of *Snap*; Alt goes without the grid. With *Auto-scroll* off, the other view scrolls to it | – |
| Keep the play position in view, or scroll freely | *Auto-scroll* over the tracks: on, the tracks, the piano roll and the audio editor scroll to the play position whenever it moves: as the song plays or records, and when you move it yourself, as with *Back to the start*. While it stands still you can scroll freely. Off, they stay where you scroll them, and show the place under the mouse. Switch it on to go to the playhead, if it is out of view, also while the song is stopped. The tracks also go to it when you come back from the Mixer or the instrument | The same |
| Zoom the timeline | Ctrl / ⌘ + mouse wheel over it, or the − / + buttons over the tracks | Two-finger pinch, also in the piano roll and the audio editor; or the − / + buttons |
| See all the controls of a track on a phone | **▾** in its head; **▴** folds them away | The same |
| Rename, colour or duplicate a track | ⋯ on the track, or right-click its head; double-click a name of its own to change it | ⋯ on the track |
| Write a clip's notes | Double-click the clip, or Enter on it; Esc or **▾**, first in its toolbar, goes back | Hold a finger on the clip, Edit the notes |
| Add a note in the piano roll | Click, or drag to draw its length | Tap |
| Select notes | Click; Shift- or Ctrl-click for more; switch on *Select* in the piano roll and drag a rectangle, or Shift or Ctrl + drag over an empty place; Ctrl+A for all; ← / → steps through them | Tap; for several, switch on **Select** at the top and tap each, or drag a rectangle; tap an empty place to select none |
| Paint velocities | *Lane* → *Velocity*, then drag a bar or across several; with notes selected, only those change | The same |
| Write notes step by step | *Step*, then play; → makes a rest, or a longer note while you hold the keys; ← goes back; Backspace goes back and removes; click the grid to go elsewhere; Esc ends it | *Step*, then play the keys at the left; tap the grid to go elsewhere |
| Switch a drum hit on or off | Click its cell; drag across several to paint; Shift- or Ctrl-click a hit to select it | Tap its cell |
| Write a chord with a click | Choose one under *Chord* | The same |
| Move notes | Drag them, or use the arrow keys; Shift + ↑ / ↓ moves an octave; Alt + drag ignores the grid | Tap a note, then drag it |
| Make notes longer or shorter | Drag their ends, or Shift + ← / → | Tap a note, then drag its ends |
| Copy, quantize or remove notes | Ctrl / ⌘ + drag or Ctrl+D; Q; Delete or a double-click | Hold a finger on the note |
| Copy, cut, paste or delete notes in the piano roll | Ctrl+C, Ctrl+X, Ctrl+V and Delete, for the selected notes. Without any, Ctrl+C copies those in the beats chosen on the bar numbers. Notes are pasted where the mouse is, or else at the start of those beats | Hold a finger on the notes or the chosen beats |
| Place or move a note outside the key, with *Scale* on | Hold Alt while clicking or dragging; Alt+↑ and Alt+↓ move selected notes a semitone | Switch *Scale* off |
| Choose the song's key, or transpose the song | *Key* in the tracks' toolbar | The same |
| Name a section of the song | Click a bar in the section row; Enter for the bar at the playhead | Tap |
| Play, loop, rename or remove a section | Click it; with the focus on it, Enter opens its menu and Del removes the name | Tap |
| Move a section, with all that is in it | Drag it, or press Alt+← and Alt+→ on it; Esc gives up the drag | Drag it |
| Copy a section | Ctrl+drag it, or press Ctrl+D on it for a copy right after it | Tap it → *Duplicate* |
| Show the grid of clips to launch, or the timeline | *Launch* over the tracks | The same |
| Launch a scene or a clip, or stop it | Its ▶ or ■; or Enter on a clip | Tap its ▶ or ■ |
| Move or copy clips in the grid | Drag them; hold Ctrl to copy. Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+D work too, with Shift for linked copies | Tap a clip, then drag it |
| Make a clip in the grid, or write its notes | Double-click the place; or E on a clip | Hold a finger on the place |
| Record a clip into the grid | **R** on the track, then ● in an empty place; ● again to end it | The same |
| Rename, colour, copy, move or delete a scene | Its **⋯**; drag it to move it; double-click it to rename it | Its **⋯**, or hold a finger on it |
| Delete a section and its bars | Click it → *Delete the section and its bars* | Tap it, same entry |
| Move the end of a section | Drag its end in the section row, or press ← and → on it | Drag its end |
| Set when a line of the lyrics is sung | In *Present*, *Set the times*: Space as it begins, Enter for a rest, Backspace to take the last one back | The buttons there |
| Move along the song while it is presented | Press or drag the progress bar in the top toolbar | The same |
| Move a line of the lyrics | Drag it in the lyric row, or press ← and → on it; Del takes its place away | Drag it |
| Change a line of the lyrics, or put one in | Click it in the lyric row, or an empty place there | Tap |
| Play from a line of the lyrics | Click it in *Present* | Tap |
| Put a chord, or change one | Click a bar in the chord row, or a chord's name; Del removes the chord with the focus | Tap |
| Move a chord | Drag its name in the chord row; hold Alt to place it freely | The same |
| Choose bars or beats in the piano roll | Drag along its bar numbers, or *R* for those of the selected notes, or without any for the whole clip. They are the loop of the song, so every instrument and the tracks show the same. Choosing is a step of its own in Undo | Drag along its bar numbers |
| Move them, with the selected notes in them | Drag the chosen beats along the bar numbers; Alt ignores the grid. Notes that are not selected stay. Double-click the beats first to take all their notes along | The same |
| Select, copy, cut, paste or delete the notes in them | Double-click the chosen beats on the bar numbers to select their notes, and again to select none of them. Only the notes of the open clip are meant. For all of these right-click the chosen beats, on the bar numbers or on an empty place among the notes. Copied notes can also be pasted on a track, as a clip | Double-tap them, or hold a finger there |
| Paste copied notes at any place in the piano roll | Right-click there, among the notes or on the bar numbers → *Paste here*, once you have copied notes or a clip | Hold a finger there |
| Repeat them until you stop | The loop button, in the piano roll or in the toolbar: both are the same switch | The same |
| Play or record just those | The buttons in the piano roll, or Shift+Space to play | The buttons in the piano roll |
| Record | The record button in the toolbar, then play; again to stop | The same |
| Play a track from the keyboard, ready to record | *R* on the track | The same |
| Reorder tracks | Drag the dots before the name: the track follows the pointer, and a gap shows where it will land; Esc gives up the drag. Or use the arrow keys on the dots | Drag the dots with a finger |
| Share the space between tracks and instrument | Drag the divider, or use the arrow keys, Home and End on it; double-click it (or press Enter) to go back to one view | Drag the divider with a finger |
| Select a track | Click the background of its head, beside the buttons. The keys that copy and delete a track then mean this one | Tap it there |
| Open a track's instrument | Click the track's name: the rack opens below the tracks if it is not on show | Tap the track's name |
| Give a track another instrument | Click the instrument’s name with the ▾ in the track’s head or in the mixer, or only the ▾ if the track has no name of its own | The same |
| Choose a theme | *Settings → Colors*, then click a picture | The same |
| Move a dialog | Drag its title bar | Drag its title bar with a finger |
| Resize Settings, Samples, or the properties of an instrument, a song or a sample | Drag the grip in the bottom-right corner | Drag the grip with a finger |
| Move a module | Drag its name (Esc puts it back); dragging a selected module moves the whole selection | Drag its name |
| Select modules | Click a name; Shift-click to add more; drag a rectangle across the empty rack; Ctrl+A for all | Tap a name; for several, switch on **Select** at the top and tap each; hold a finger on the empty rack, then drag a rectangle; Select all in the module menu |
| See a jack's signal | Hover over the jack: its tooltip shows the voltage now | Tap the jack; the next touch closes the tooltip |
| Read how a view is used, with its controls and shortcuts | **?** at the right end of its toolbar, or the ? key | **?** at the right end of its toolbar |
| Read about the instrument on the rack | Hover over its name over the rack, or over the track's name | Hold a finger on its name; lifting the finger does not open the menu |
| Import a MIDI or tracker (MOD, XM, S3M) file | Song menu → *Import MIDI or tracker file…*, or drop the file on the tracks | Song menu → *Import MIDI or tracker file…* |
| Save as a MIDI file | Song menu → *Song properties…* → Export / Import → *Save as MIDI file…* | The same |
| Read about a song and its instruments | Hover over a song in the Song menu, or over the Song button; then over an instrument in the tooltip | Hold a finger on the song; then tap an instrument in the tooltip |
| Read about an instrument in Instruments by Module or by Category | Hover over it: its tooltip shows its description and the modules it uses. Move onto the tooltip to scroll a long description or open it in a separate dialog | Hold a finger on it; lifting the finger does not load it. Tap the tooltip's icon to open the description in a separate dialog |
| Open the properties of an instrument, a song or a module from its tooltip | Click the tooltip, which says so at its foot, or an instrument in a song's tooltip | Tap the tooltip |
| See a module's properties: its knob values, what is plugged into it, its samples | Module menu → *Module properties…*, click its name in Instrument properties, or click its tooltip in the Add module panel; the *?* by its name opens its documentation, and a click on a module it is patched to opens the properties of that one | The same |
| Copy a song or an instrument, also to another browser | Song menu → *Copy song*, Instrument menu → *Copy instrument*, or Ctrl+C in the rack with no module selected; then Ctrl+V where it should go, or *Paste* in the Song menu | Song menu → *Copy song*, Instrument menu → *Copy instrument*; then Song menu → *Paste* |
| Copy, paste, duplicate modules | Ctrl+C, Ctrl+V, Ctrl+D; add Shift to bring input cables | Hold a module's name for the menu |
| Move in a menu | ↑ and ↓ (Home and End for the ends), → into a sub-menu and ← back; Enter or Space chooses, and Esc closes. ↓ on a menu's button opens it. In a menu with a search box, just type | Tap |
| Move in *Add track* and *Add module* | ↑ and ↓; → opens a folded heading and goes to its first entry, ← goes back to the heading and folds it. Enter or Space adds | Tap |
| Module menu | Right-click a module's name | Hold a finger on the name |
| Remove modules | × on the module, or Delete for the selection | × on the module, or the menu |
| Zoom the rack | Ctrl / ⌘ + mouse wheel, or the zoom field over the rack: its arrows, or type a number from 25 to 200; click its **%** for 100% | Two-finger pinch, or the zoom field |
| Undo / redo (the button's tooltip says what) | Ctrl+Z / Ctrl+Y | Toolbar buttons |
| Go straight to any undo step | Hold *Undo* or *Redo*, or right-click it | Hold *Undo* or *Redo* |
| Open or fold the assistant (only once it is enabled) | Ctrl+I, or the **Assistant** strip at the right edge | The **Assistant** strip at the right edge |
| Attach a file for the assistant to read | Drop it on the panel, or click **+** | Tap **+** |
| Show the assistant a song, instrument, module, track or clip from elsewhere | Copy it there, then Ctrl+V in the assistant's message field | Copy it, then paste into the message field |

### Copy and paste

Copies keep every setting. Cables between the copied modules always come along. "With cables" also connects the copies to whatever feeds the originals' inputs, so a duplicated voice plays from the same sequencer. Songs, instruments, modules, tracks and clips are copied as text to the clipboard of your computer, with the samples and recordings they play, so Ctrl+V also pastes them **in another tab or another browser**, wherever you are in the app:

- **Clips** go where the mouse is on a lane, or else to the playhead.
- **A track** goes below the track shown.
- **Modules** go into the instrument shown.
- **An instrument** takes the place of the one in the rack. Among the tracks it makes a new track, or replaces the instrument of a track whose name you clicked.
- **A song** opens in place of yours. Undo brings yours back.

Copy a song with *Copy song* in the Song menu, and an instrument with *Copy instrument* in the Instrument menu, or with Ctrl+C in the rack while no module is selected. As it is text, you can also paste it into a chat, an e-mail or a text editor, to keep it or send it to someone, who copies it from there and pastes it in the app. Ctrl+V also takes a **share link**, the text of a song or instrument file, and a **file** copied in your file manager: a song, an instrument, a sound, a MIDI or a tracker file. A copy with more than about 20 MB of samples goes without them to another browser. *Paste* in the Song menu takes anything of this, so nothing but menus is needed on a tablet, and the menus of instruments, tracks, modules, lanes and the grid paste what fits there. Your browser may ask first whether the page may see the clipboard, or show a small *Paste* button of its own. If it refuses, a menu pastes what was copied last in the same browser. [Formats of what is copied](#formats-of-what-is-copied) says how the text is made. On a Mac, use ⌘ instead of Ctrl.

### Polyphonic cables

Some outputs carry several voices on one cable, drawn thicker: **P V/O**, **P Gate** and **P Vel** on KEYS, MIDI-CV and TRACK IN, and the outputs of any polyphonic module that receives them. VCO, MACRO, WAVE, SAMPLER, MULTI, VCF, SVF, ADSR, VCA, FOLD, RING, SLEW, QUANT, FUNC and SWITCH are polyphonic: patched from a thick cable they run one voice per channel. MIX is too once its button is set to **Poly**, so that several oscillators can be mixed for each note before its filter and envelope; in **Mono**, as it starts, it adds the notes up, which is what makes a chord growl in a distortion after it. MIX-8 makes one stereo mix of everything, but a thick cable at a channel's **Lvl** or **Pan** input gives each note there a level and a place of its own, so the channel can be the VCA of a chord. The cables carry four voices, or eight with the **Voices** button on KEYS or TRACK IN, for sounds that ring long; eight take twice the processor time. P Vel into the CV of a second VCA makes harder notes louder, voice by voice. KEYS, MIDI-CV and TRACK IN bend all their pitches with the pitch wheel, or the track's *Pitch bend* lane; the modulation wheel or lane adds vibrato, as deep as **Vibrato** says, and moves the **Mod** jack. A voice whose ADSR has closed its VCA is not computed until its next note, so its cables show no signal in the meantime; a SCOPE patched before the VCA keeps it running. A thin cable into a polyphonic module reaches every voice, so one LFO can sweep every filter. A thick cable into any other module is summed, so a polyphonic VCA can go straight into a mixer, an effect or AUDIO. The *Poly cable pad* preset shows it.

KEYS lights up the keys of all notes it plays, also those of its track, and the screen of ADSR shows a dot for each of them. A light at the end of the keyboard says that notes sound beyond the keys on show.

### Voltage conventions

The modules share the voltage conventions of hardware modular synths:

- **Pitch:** 1 V per octave (V/Oct).
- **Gates and triggers:** 10 V.
- **Audio:** ±5 V is full scale at the AUDIO output.
- **VCA CV:** 10 V is unity gain.

## Modules

| Group | Modules |
|---|---|
| Play and control | **KEYS** keyboard (computer, on-screen and MIDI) · **MIDI-CV** MIDI to CV, four voices · **TRACK IN** the track's notes and the song's clock · **INPUT** audio input (microphone or line) · **RETURN** what other tracks send to an effect track · **SCENES** knob snapshots and morph |
| Timing and sequencing | **CLOCK** master clock · **DIV** clock divider and multiplier · **EUCLID** Euclidean rhythms · **SEQ-8** step sequencer · **SEQ-3x8** three-row sequencer · **TURING** random looping sequencer · **TRIGS** drum trigger grid · **ARP** arpeggiator |
| Sound sources | **VCO** oscillator with pulse width and hard sync · **MACRO** macro oscillator · **WAVE** wavetable oscillator · **SAMPLER** sample player · **MULTI** player of several samples, each for its own keys · **NOISE** noise source |
| Drums | **KICK** kick drum · **SNARE** snare drum · **HAT** hi-hat, each with Tune, Decay and Snap · **KIT** a whole drum kit, with a pad and a note for each of its 47 drums, whose sounds can be changed one by one |
| Modulation | **LFO** low-frequency oscillator · **FUNC** function generator · **ADSR** envelope · **FOLLOW** envelope follower · **S&H** sample and hold · **SLEW** slew limiter |
| Utilities | **QUANT** quantizer · **ATTEN** dual attenuverter · **MULT** buffered multiple · **SPLIT** and **MERGE** a chord's voices apart and together · **SWITCH** A/B switch · **SEQ-SW** sequential switch · **LOGIC** logic and comparator · **GATE** gate delay and length · **COIN** Bernoulli gate · **SCRIPT** code your own module |
| Filters and shaping | **VCF** filter · **SVF** multimode filter · **FOLD** wavefolder and crusher · **RING** ring modulator · **VCA** amplifier |
| Mixing and dynamics | **MIX** mixer · **MIX-8** stereo mixer · **XFADE** crossfader and panner · **COMP** compressor with sidechain · **EQ** equalizer |
| Effects | **CHORUS** chorus, flanger and phaser · **PITCH** pitch shifter · **DELAY** echo, in time with the song if you like · **DDL-2** dual clock-sync delay · **LOOPER** phrase looper · **GRAIN** granular processor · **VOCODER** makes a synth talk · **ROOM** room reverb, from a studio to a church · **PLATE** plate reverb |
| Output and display | **SCOPE** oscilloscope · **SPECTRUM** spectrum analyser and spectrogram · **AUDIO** audio output and MP3 / WAV recorder |
| Rack layout | **NEW ROW** starts a new row in the rack, **INDENT** leaves empty space in a row, **NOTE** holds text |

## Browser support

Noise Kitchen runs in current versions of Chrome, Edge, Firefox and Safari, on desktop and tablet.

- **MIDI keyboards** need Web MIDI, which Chrome, Edge and Firefox support on a computer and Safari does not. They don't work where the app runs [as a Claude artifact](#as-a-claude-artifact). **On an iPad**, Safari, Chrome and Firefox run everything but MIDI. For a MIDI keyboard there, use the app [MIDIWeb Browser](https://apps.apple.com/app/midiweb-browser/id6757226617): a MiniLab 3 has been tried with it and works. It keeps songs of its own, so take yours along with a backup (*Settings*). **If a device is in the list in *Settings → Devices*, but its light and the *MIDI monitor* show nothing** when you play it, close the browser completely, all its windows, and open it again. This can happen when the device was plugged in while the browser was already running.
- **The microphone (INPUT, and Mic on a track)** needs a secure page (https or `localhost`). It may not work when the app is embedded in a frame on another site; open it in its own tab instead. Where it cannot be used, or none is connected, its buttons are greyed out and their tooltips say why; so are those for MIDI devices. Use headphones, or the speakers will feed back into the microphone.
- **Sound starts after your first click or key press,** because browsers don't allow pages to play audio on their own.
- **Songs, instruments and settings are saved in the browser**, for each web address. Saved songs, instruments, sub-patches and module presets are in IndexedDB, as samples are, which has room for gigabytes on most computers; the open song and the settings are in localStorage, which has about 5 MB. Export songs and instruments, or make a backup, to move them to another browser or address.

## Project structure

```
src/
  App.tsx           Joins the views, the toolbar, the dialogs and the undo history
  buildInfo.ts      This build's time and git revision (stamped in by vite.config.ts), for About
  core/             The rules, without a page or sound: patches, cables, sub-patches, songs, clips, chords, lyrics,
                    recordings, file formats, share links and search. core/ai/ has those of the assistant,
                    core/analysis/ hears tempo, chords, drums and notes in sound, core/tracker/ reads tracker files
  audio/            The audio engine, module base classes and DSP code
    Engine.ts         Creates modules and connects cables (Web Audio)
    AudioModule.ts    Base class: jacks, gates, parameters and scheduling
    PolyModule.ts     Runs a module as several voices for polyphonic cables
    DspModule.ts      Base class for modules with sample-level DSP (AudioWorklet)
    transport.ts      Plays the song: the playhead, and each track's notes scheduled ahead
    NoteModule.ts     Base class of the modules that play notes: KEYS, MIDI-CV and TRACK IN
    offline.ts        Renders a patch faster than real time: audio export and the CPU meter
    renderClock.ts    Keeps such a render in step with the modules, also in Firefox
    limiter.ts        The master limiter, and running it over a finished render
    *Dsp.ts           DSP for individual modules
  modules/          One file per module: definition, help text and audio class; index.ts is the module
                    registry, which also takes modules added while the app runs (registerModule)
  presets/          The built-in instruments and their descriptions, one file per category; gm/ has those for
                    the General MIDI programs
  presetKit.ts      Building blocks for writing instruments: wiring notation, voices, scales, wrapping sub-patches
  scriptExamples.ts Example scripts for SCRIPT, and the same code as the example module library
  songs/            The example songs, one file each, written with songKit.ts
  ai/               The assistant's tools that need no page
  ui/               Everything on screen: the modules' panels (panels/), the tracks (tracks/), the piano roll (roll/),
                    the audio editor (recording/), the grid of clips (launch/), Present (present/, lyrics/),
                    the assistant (ai/), controls, menus, dialogs, MIDI input and what is kept in the browser
  styles/           All styles, one file per area
  worker/           The service worker, for opening the app without a network
tests/              Unit tests (Vitest), in the same folders as src/; fixtures.ts holds shared test patches
tools/              For development: the page's security policy, licenses, the Firefox checks, and pages to hear changes with
docs/               Why things are as they are (decisions.md), how to make common changes (recipes.md), and plans
```

### Adding a module

1. Create `src/modules/<name>.ts` that exports a `ModuleSpec`:
   - `def`: name, width in HP, colour, parameters and jacks.
   - `doc`: help text for the module, its parameters and jacks, and `purpose`, the one-line summary shown in menus.
   - `audio`: a class extending `AudioModule`, or `DspModule` for sample-level processing.
2. Create its panel, a React component, in `src/ui/panels/<name>.tsx`.
3. Add its type to the `BuiltinType` union in `src/core/types.ts`.
4. Register it in `BUILTIN` in `src/modules/index.ts`, and its panel in `PANELS` in `src/ui/panels/index.ts`.
5. Add it to a family in `MODULE_GROUPS` in `src/core/moduleGroups.ts`, which sets its colour and its place in the menus.
6. If it processes a signal, list its pass-through jacks in `THROUGH` in `src/core/bypass.ts`, so bypassing it passes the signal on instead of silencing it.

Notes for module authors:

- A `Dsp` class is turned into source text and loaded into an AudioWorklet, so it must be self-contained: keep constants inside the class, not at module level.
- Panels must fit within 380 px of height and leave at least 14 px below the lowest jack.

## Writing modules as code

A module written as code is a JavaScript class, run in the browser's audio thread (an AudioWorklet):

```js
class {
  constructor(sampleRate) { this.phase = 0; }   // optional
  process(ins, outs, knobs) {                    // every block of 128 samples
    const out = outs[0];
    for (let i = 0; i < out.length; i++) out[i] = ins[0][i] * knobs.a;
  }
  reset() {}                                     // optional: clear state
}
```

- `ins[i]` and `outs[i]` are `Float32Array`s, one per jack in order, in volts: audio about ±5 V, pitch 1 V per octave with 0 V at C4, gates 0 or 10 V (high from 1 V). Unpatched inputs read 0.
- `knobs` holds the knob values by id (`a`–`d` on SCRIPT, 0–1).
- **Safety:** the code is never run on the page. It is checked for syntax errors by compiling it only, then runs in the audio worklet, which has no access to the page, stored data or the network. Outputs are limited to ±12 V and NaN becomes silence. An error stops the module and shows on its panel. A script that loops forever stops the sound, and in some browsers the whole tab: the app notices, saves the rack with its scripts bypassed and asks for the app to be opened again.

A **module library** file names the modules' knobs, jacks and help, with the code as a string:

```json
{
  "format": "noise-kitchen-modules", "version": 1, "name": "My modules", "description": "",
  "modules": [{
    "id": "crush", "name": "CRUSH", "full": "Bit crusher", "family": "fx",
    "params":  [{ "id": "a", "label": "Bits", "min": 0, "max": 1, "def": 0.4, "unit": "%" }],
    "inputs":  [{ "id": "in", "label": "In", "kind": "audio" }],
    "outputs": [{ "id": "out", "label": "Out", "kind": "audio" }],
    "doc": { "purpose": "One line for menus", "about": "…", "params": { "a": "…" }, "inputs": {}, "outputs": {}, "usage": [] },
    "code": "class { process(ins, outs, knobs) { … } }"
  }]
}
```

- Ids are lower-case letters, digits and `_`, starting with a letter. A module may have up to 16 knobs, 8 inputs and 8 outputs, and needs at least one output.
- Knob `unit` is one of `""`, `"%"`, `"Hz"`, `"s"`, `"V"` or `"st"`; `step` makes a stepped knob and `exp: true` an exponential one. Jack `kind` is `audio`, `cv` or `gate`.
- `family` is a family id (`source`, `mod`, `filter`, `fx`, `util`…); other modules go under Custom.
- Each module's type is `lib:<library name>/<id>`, so instruments using it find it again once the library is installed. Export the example library from the Libraries dialog for complete examples.

## Formats of what is copied

What you copy is JSON text, the same as in the app's files, so it can be read, kept or written by a program. Every object says its `format` and `version`. `samples` holds the recordings and loaded samples that are played, by their id: `{ "smp-…": { "name", "data", "category" } }` with the sound file as base64. `copy` is only an id of that copy.

| Copied | `format`, `version` | Where it is in the text |
|---|---|---|
| Song | `noise-kitchen-song`, 1 | `song`: a song |
| Instrument | `noise-kitchen-instrument`, 2 (older files: `modsynth-instrument`) | `name`, and `patch`: a patch |
| Modules | `noise-kitchen-copied-modules`, 1 | `copied.clip`: `modules`, the `cables` between them, and `inputs`, the cables that came from other modules |
| Track | `noise-kitchen-track`, 1 | `copied.track`: a track; `copied.members`: the tracks in it, if it is a group |
| Clips | `noise-kitchen-clips`, 1 | `copied.rows`: for each track, from the topmost, a list of clips; `copied.lines`: the knob lines under them |

- **Patch:** `modules` in the order of the rack, and `cables`. A module has an `id`, its `type`, and `params`: its knobs by their ids, in their own units, buttons 0 or 1. What is not in `params` has its usual value. Some have more: `sample` (SAMPLER), `multi` (MULTI), `wave` (WAVE), `code` (SCRIPT), `scenes` (SCENES), `sub` (what is in a sub-patch), `bypass`, and `auto` (lines that knobs follow along a song). A cable goes `from` an output `to` an input, each `{ "m": module id, "p": jack id }`, and has a `color`.
- **Song:** `tracks` from the top, `bpm`, `beatsPerBar`, and perhaps `name`, `desc`, `category`, `vol`, `swing`, `key`, `chords`, `sections`, `scenes` (the columns of the grid) and `loop`. `tempos`, `meters` and `keys` are changes along the way, each from its `beat`. Chords and keys have a `root` from 0 (C) to 11.
- **Track:** `id`, `name`, `color`, its `instrument` (a patch), `clips`, and its mix: `vol` (1 is unchanged), `pan` (−1 to 1), `mute`, `solo`, `off`, `sends` and `duck` (by the ids of other tracks). `slots` has the clips of the grid by the id of their scene. A group has `isGroup`, and the tracks in it name it in `group`.
- **Clip:** `kind` is `notes` or `audio`. `start` and `length` are in beats (quarter notes) from the start of the song. With `loop` its first so many beats repeat. `lanes` has pitch bend, modulation, volume and pan, and clips with the same `link` are linked.
- **Note:** `pitch` is the MIDI number (60 is C4), `start` and `length` are beats from the start of its clip, and `vel` is how hard it is played, from 0 to 1.
- **Recording:** a clip of kind `audio` has an `audio` with the id of its `sample`, `at` (the beat of the clip where the recording starts), `secs` (its length in seconds), and perhaps `gain`, `bpm`, `semis` and more.

This is a clip with one note, middle C for one beat:

```json
{ "format": "noise-kitchen-clips", "version": 1, "copied": { "kind": "clips", "rows": [[
  { "id": "a", "kind": "notes", "start": 0, "length": 4, "notes": [{ "pitch": 60, "start": 0, "length": 1, "vel": 0.8 }] }
]] } }
```

Paste any of it into the message field of the assistant, and it becomes an attachment that the assistant can read: ask what it is, or have its notes or sounds used in your song. Of copied clips it does not see the instrument, and samples it cannot hear.

## Built with

[React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vitejs.dev/) with [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile), the Web Audio API (AudioWorklet), Web MIDI, [CodeMirror](https://codemirror.net/) for editing code and JSON, and [lamejs](https://github.com/gideonstele/lamejs) for MP3 encoding. Tested with [Vitest](https://vitest.dev/).

## Credits

The classical example songs and the ragtime take their notes from the [Mutopia Project](https://www.mutopiaproject.org/):

- **Canon in D** (J. Pachelbel): [*Canon per 3 Violini e Basso*](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2047), edited by Michael Fischer v. Mollard, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Converted from MIDI, played by Noise Kitchen's instruments, with the last note held longer.
- **Prelude in C** (J. S. Bach, BWV 846): [edition by Tobias Erbsland](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5), public domain.
- **Eine kleine Nachtmusik**, first movement (W. A. Mozart, KV 525): [edition by Mike Blackstock](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2230), public domain.
- **Symphony No. 7: Allegretto** (L. van Beethoven, Op. 92): [edition by Stelios Samelis](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=595), public domain. The clarinets, horns and trumpets are put at the pitch they sound at, and some second voices are left out.
- **In the Hall of the Mountain King** (E. Grieg, Op. 46 No. 4): arranged for Noise Kitchen's instruments after the [piano score](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1888), public domain.
- **The Entertainer** (S. Joplin): [edition of the Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=263), public domain.

*Greensleeves*, a traditional tune from the 1500s, and the *Largo* from the *New World Symphony* (A. Dvořák, 1841–1904) were arranged for Noise Kitchen without using an edition. The other example songs were written for it.

## Contributing

Problems, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Contributors keep their copyright and agree to a short [Contributor License Agreement](CLA.md).

## License

Copyright 2026 Markku Hinkka. Noise Kitchen is free software under the [GNU Affero General Public License](LICENSE), version 3 or later (AGPL-3.0-or-later). You may use, change, share and sell it. If you share a changed version, or let others use one over a network, you must offer them its source code under the same license: point `REPO_URL` in `src/buildInfo.ts`, which the About dialog links to, at yours.

**What you make with it is yours.** Songs, instruments, samples and audio you make may be used and sold under any terms, even though they can contain copies of the built-in instruments. [NOTICE](NOTICE) has the exact words of this exception. It does not cover the example songs themselves.

Versions released until December 2026 were under the Apache License 2.0, and those copies still are.

The libraries built into it keep their own licenses: MIT, ISC, Apache 2.0 or the Unlicense, except lamejs, the MP3 encoder, which is used unchanged under the [GNU LGPL 3.0](tools/licenses/LGPL-3.0.txt). All their texts are in the app: *Settings → General → About Noise Kitchen… → Licenses…*. To use a version of lamejs of your own, replace the package and run `npm run build`.
