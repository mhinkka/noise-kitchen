// The assistant's tools that change the song and its instruments: edit_song and edit_instrument (Command pattern). Each takes a list of
// operations (core/ai/operations.ts), so that one call makes a whole change and the tool list stays short and cached. Operations are
// described in the tool's text rather than as a schema for each, as the inputs are checked in code (decision 49).
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Song } from '../song';
import { editInstrument, editSong, type EditResult, type EditWorld } from './operations';
import { ToolInputError } from './toolInput';
import { MOST_TONES, SHAPE_NAMES, TABLE_NAMES } from './waveOps';

/** The two tools, in a fixed order. */
export const EDIT_TOOLS: BetaTool[] = [
  {
    name: 'edit_song', eager_input_streaming: true,
    description: `Changes the song: its tracks and their groups, mix, tempo, key, chords, sections, clips with their notes, the grid of clips to launch, and lines that knobs follow. The operations are done in order, and all of them or, if any is wrong, none. Everything you change while answering one message is one step that the user's Undo takes back. Returns what was done and the ids of what was made. Places are bars counted from 1 (decimals for a part of a bar); notes are placed in beats from their clip's start.
Operations, each an object with "op":
- addTrack {instrument?: an example or saved instrument's name, or "empty"; name?}
- removeTrack {track}, renameTrack {track, name}, moveTrack {track, position: from 1}, duplicateTrack {track}, colorTrack {track, color: "#rrggbb"}: a group goes with its tracks, so removing it removes them too
- groupTracks {tracks: a list, name?}: puts tracks in a new group, a track of its own that their sound goes through; setGroup {tracks, group: the group, or "none" to take them out}; ungroup {group}: takes the group away and keeps its tracks. mix, send and setLine on a group work on all its tracks together, and so do effects put in its instrument with edit_instrument, between RETURN and AUDIO: to squeeze or filter the drums as one, group them and add COMP or VCF there. A group has no clips and is in no other group. What its tracks send themselves does not follow the group's volume; what the group sends does
- setInstrument {track, instrument}: replaces the track's instrument with a copy of an example or saved one
- mix {track, volume?: percent 0 to 200, pan?: -100 (left) to 100, mute?, solo?, off?: switched off, not computed}
- send {track, to: an effect track (one whose instrument holds RETURN), amount: percent 0 to 100}
- duck {track, under: another track, or "none" to stop it; depth?: dB softer, 1 to 24 (9 if left out); release?: ms to swell back, 50 to 1000 (200); lowOnly?: listen only to low sounds, so to the kick drum of a kit and not its snare and hats (true if left out when that track has a kick drum)}: the track gets softer whenever the other sounds. For a bass or pads that hide the kick, 3 to 6 dB is not noticed as such; for the pumping sound of dance music, 9 dB and more with a release until just before the next beat. The track can be a group or an effect track; under must be neither. The other's volume makes no difference, but muted it ducks nothing
- freeze {track, on?: true (the default) or false}: the track plays as a recording of its instrument, which costs the computer almost nothing and sounds the same; the app makes it, and makes it again after changes. For heavy tracks when the sound crackles or the computer is short of power. Not for groups and effect tracks
- barLength {beats: quarter notes in a bar, 4 for 4/4, 3 for 3/4 or 6/8, 3.5 for 7/8; bar?: the bar it starts at (1 if left out); bars?: for only so many bars, after which the length before comes back; without it, up to the next change}: the bar lines move and the notes stay where they are, so to put in a bar of another length use insertBars first. Later bars get new numbers
- tempo {bpm}, masterVolume {volume: percent 0 to 200}, songInfo {name?, description?: Markdown, category?}
- addClip {track, bar, bars?: length in bars (1 if left out), repeatEvery?: bars after which its notes start over, notes?}
- addMelody {track, sample, bar: where it begins, bpm?: the tempo it was sung at, guessed if left out, snap?: grid in beats (0.25 if left out, 1/3 for triplets, 0 to keep the timing), transpose?: semitones, from?, to?: seconds of the sample}: writes the melody that analyze_sound found in a sample as a clip of notes. The beats follow the singer. It is a draft: read it with read_song, and mend notes that fit neither the key nor what is around them
- removeClip {clip}, moveClip {clip, bar?, bars?: new length, track?: another track}. moveClip, copyClip, movePiece and closeGaps take the lines of knobs under a clip along (those set with setLine; to another track only volume and pan, unless its instrument is built alike), so do not draw them again there. With lines: false they stay where they are, as for a sweep over the whole song or when the user has Lines follow off
- copyClip {clip, bars: a list of the bars to put copies at, track?: another track, linked?: true}: linked copies stay the same as the clip: whatever changes the notes, lines of bend and volume, or repeats of one changes all of them. Link the clips of a riff or beat that comes back, so that it is written and mended once; leave them unlinked where each is to vary
- unlinkClip {clip}: from then on it changes by itself. read_song tells which clips are linked, as linkedWith: to vary only one of them, unlink it first
- splitClip {clip, bar}: splits it in two there, a repeating one perhaps in three; the first part keeps the id
- showClip {clip, as: "waves" or "notes"}: how a clip of notes played by a MULTI looks on the timeline and in the grid, as its notes (as it is unless changed) or as the waves of the samples; it sounds the same. Only when the user asks for it
- movePiece {clip, before: the id of another clip of the row, or "end"}: puts a clip, of notes or a recording, elsewhere among clips of its track that follow each other without gaps, as after splitClip; the ones between close up, and the row as a whole stays where it is. To swap clips, or try beats or phrases in another order, use this and not moveClip
- setFades {clip: a recording, in?: seconds, out?: seconds}: fades it in at its start and out at its end; 0 for none
- closeGaps {clip, to: the id of a later clip of the same track}: moves the clips after the first of them earlier, up to the last of them, so that each begins where the one before it ends. What comes after stays; for a pause cut out of a recording, or pieces left apart after removing some
- clipVolume {clip: a recording, volume: dB, -60 to 12}: how loud that clip plays, 0 as it was recorded; for a piece that is too loud or soft beside the others. For a whole track use mix
- setClipVolumeLine {clip: a recording, points: [{bar, volume: dB, -60 (silence) to 12}]}: paints the volume along that recording from the first point to the last, straight from one to the next, on top of clipVolume; two points at one bar make a jump. What is outside them stays as it was, so to change one word or breath give points around it only. It belongs to the sound: it goes along when the clip is moved, split, stretched or turned round. An empty list clears it. read_song for the clip shows it as volumeLine. For a clip of the grid bar 1 is its own start
- tuneRecording {clip: a recording of one voice or instrument, to?: "key" | "chords" | "semitones", strength?: 10 to 100, 100 if left out}: bends each note of it to the nearest of the song's key, of its chord there, or of the keyboard, and paints that as its pitchLine in place of what was there. Call analyze_sound with its sample first, which finds the notes. Without “to” it is the key if the song has one. Vibrato and slides stay; about 70 sounds more natural. For a single wrong note use setClipPitchLine
- setClipPitchLine {clip: a recording, points: [{bar, semitones: -12 to 12}]}: bends the pitch along that recording in the same way, on top of transposeRecording, as long as before: a slide, a fall at the end of a phrase, or one sung note put right, with two points at one bar at each of its ends for a jump. analyze_sound tells the pitch, and where a note is off. An empty list clears it. read_song for the clip shows it as pitchLine. Moves of a few semitones sound best; to move a whole recording use transposeRecording
- fitTempo {clip: a recording, beats?: how many beats the clip holds as it was played, guessed as whole bars if left out; own?: true to give it its own speed back}: from then on it follows the song's tempo and keeps its pitch, from half to eight times its speed, rougher the further it goes past double. Also to make a recording last longer or shorter at its pitch: beats is then how long it is to last. For drum loops and other music in time; the clip gets as many beats long
- transposeRecording {clip: a recording, semitones: -12 to 12 from how it was recorded, not from how it is now; fractions tune it, 0 puts it back}: plays it higher or lower, as long as before. For a sample or a sung phrase in another key than the song; a few semitones sound best, and whole mixes and chords get rough sooner than single notes. analyze_sound tells the pitch
- reverseRecording {clip: a recording, on?: true (the default), or false for forwards again}: plays the same stretch of sound backwards in the same place, as for a swell of a cymbal into a downbeat. For a part of a recording, splitClip first
- splitAtHits {clip: a recording, most?: how many of the strongest hits to cut at; all if left out}: cuts it into pieces where drums, notes or words are struck, to put them in another order with movePiece, or to change, turn round or remove single hits. Call analyze_sound with its sample first, which finds them and tells how many there are. A place in the grid cannot be split
- putOnBeat {clip: a recording, to?: a later clip of its track, for all recordings from the one to the other, grid: in beats, such as 0.25 for sixteenths or 0.5 for eighths}: moves the start of each to the nearest place of the grid, to tighten loose playing after splitAtHits. The song must have the tempo that was played: compare with ifItIsALoop of analyze_sound, or use fitTempo first. Nothing is stretched, so a piece that comes later leaves a short gap, which sustained sounds make heard: use stretchToBeat for those
- stretchToBeat {clip: a recording, to?: a later clip of its track, as in putOnBeat, grid: in beats, share?: how many of its hits, 0 for only the strongest to 100 for all (70 if left out)}: moves the hits inside a recording to the grid and stretches the sound between them, so nothing is cut and no gaps come. For guitar, bass, piano or singing played loosely; no splitAtHits first. Call analyze_sound with its sample before it, and see that the song has the tempo that was played, as for putOnBeat. From then on it follows the song's tempo; fitTempo with own: true takes it back
- pickTake {track, take: from 1, the oldest, fromBar?, toBar?: from the one bar up to the other; all of the track if left out}: has that take of its recordings play there. A recording made over a loop, or over another recording, keeps every take, and read_song tells which clips have several. For the best parts of each, pick again for other bars; the parts go on into each other without a gap. You cannot hear which is best: go by what the user says. When asked to judge, pick one after the other and use analyze_sound on the track for those bars, and say that you went by numbers
- stackTakes {clip}: lays a recording over those it overlaps on its track, which then become takes of the same place, instead of all playing at once
- keepTake {clip}: lets go of the other recordings of a clip; only if the user asks, as it can go on without
pickTake and stackTakes can cut recordings, and join them again, so read_song before naming their clips after them
- setNotes {clip, notes}: replaces all its notes; addNotes {clip, notes}
- changeNotes {clip, or track for all its clips; pitches?: only notes of these, a list; fromBar?, toBar?: only notes that start from the one bar up to the other, bars of the song; and what to do: toPitch?, transpose?: semitones, velocity?: percent, velocityTimes?: percent of what each has, length?: beats, shift?: beats later, or earlier if negative, remove?: true}: changes the notes where they are, however many. Use it rather than setNotes to change part of a clip or a long one: to swap a drum for another, give its pitch and toPitch
- humanize {clip, or track for all its clips; pitches?, fromBar?, toBar?: only some notes, as in changeNotes; timing?: at most how many milliseconds early or late, 0 to 50 (12 if left out); velocity?: at most how many percent softer or louder, 0 to 40 (12 if left out)}: varies the notes a little at random, so that they sound played by hand. Chords and drums hit together stay together. 5 to 15 ms sounds natural, and more sounds loose. A repeating clip gets its repeats written out, so that each comes out different; it keeps its id. Each use adds to the last, so do it once, after the notes are written. To make music sound more human or less like a machine this alone is enough: write no notes again, and add none, such as fills or ghost notes, unless the user asks; you may suggest them as a next step
- setKey {key: a note and a scale, as "A minor" or "Bb major", or "none"; bar?: the bar it starts at (1 if left out), up to the next change}: marks the key and moves no notes; “none” with a bar takes the change of key there away, and the key before it goes on. A part that is to sound in another key needs its notes and chords moved as well (the user can move them with Transpose the song… in the Key menu)
- setChords {chords, bar?: where they start (1 if left out), toEnd?: true to go round them to the end of the song}: puts chords in the row over the tracks, in place of those there; an empty list removes the chords from the bar on. Each chord is a name for one bar ("Am7", "F", "C/E", "N.C." for none) or {chord, bars}. They make no sound themselves
- followChords {clips: ids, or track for all its clips; way: "shape" (the notes move with the root and keep their shape: basses, riffs, melodies), "near" (each goes to the nearest note of the new chord: pads, held chords) or "off"}: from then on their notes move whenever the chords change; not for drums. A recording of one voice or instrument can follow too, once analyze_sound has found the melody of its sample: its notes are bent, and near sounds most natural for singing. When it goes to other chords (moveClip, copyClip, or repeating over a progression), it fits them there. The notes must fit the chords there when it is switched on, as they are taken as written over them. So one bar that fits the first chord, in a clip repeating every bar, plays the whole progression: add it with addClip and repeatEvery, then followChords. To give clips new chords, make them follow first and then use setChords
- setLine {track?, module?, knob, points: [{bar, value}]}: draws the line a knob follows while the song plays, in place of the one it has: slow filter sweeps, swells, fades. knob is "volume" or "pan" of the track, with values as in mix; or with module (its id, or subPatchId/moduleId inside a sub-patch) one of that module's knobs by label or id, with values as in setKnob; without a track, "volume" of the master. It moves straight from point to point, holds the first value before them and the last after them, and jumps where two points share a bar. Bars may have decimals. While it plays the line goes before the knob's own value. An empty list removes it; a few points are enough
- setSections {sections: a list of {name, bar: the whole bar it starts at, color?: "#rrggbb", only if the user wants one, as names give colours}}: names the parts of the song (Intro, Verse, Chorus…), in place of the names there; each goes on to the next and the last to the end of the song, and an empty list removes the names. No music changes. Names that repeat are numbered (Verse, Verse 2)
- moveSection {section: its name, before: another section's name, or "end"}, copySection {section, before?: right after itself if left out}: with all that is in its bars, on all tracks: clips, chords, tempo changes and lines. What comes after moves along
- deleteSection {section}: with its bars and all that is in them; to remove only names use setSections
- insertBars {bar, bars}: that many empty bars before a bar, on all tracks; deleteBars {bar: the first, bars}: takes bars out of all tracks, and what comes after moves up
moveSection, copySection, deleteSection, insertBars and deleteBars can cut clips in two and give the pieces new ids: read_song again before naming clips after them. To repeat or reorder parts of a song use them, not one moveClip after another
- addScene {name?, before?: another scene, color?, rounds?}, changeScene {scene, name?, color?, rounds?, position?: from 1}, copyScene {scene}, removeScene {scene}: the scenes of the grid of clips to launch (the Launch button over the tracks), for playing a song live or trying parts against each other. A scene is a column with a clip for each track, or none, that start together and repeat until another is launched; a track without a clip there falls silent. rounds: after so many rounds of its longest clip the next scene starts by itself, 0 to stay until the user goes on. The timeline is another thing and stays as it is
- scenesFromSections {}: makes a scene of each section of the song, with what every track plays there: the quickest way from a song to a grid
- putInScene {track, scene, clip: the id of a clip to copy, from the timeline or the grid, linked?, or else notes, with bars?: its length (as long as the scene's others if left out), repeatEvery?}: in place of what is there. A clip of 1 to 8 bars that goes round well is best. setNotes, addNotes, changeNotes, humanize, setFades, clipVolume, fitTempo, transposeRecording, reverseRecording, unlinkClip, showClip, removeClip and moveClip (only with bars, for its length) also work on clips of the grid by their ids, with bars counted from the clip's own start
- arrangeScenes {scenes: a list of names, or {scene, rounds?}}: puts scenes one after another on the timeline, after the last bar, as clips with a section for each: a song made from the grid
A note is {pitch: "C4", "F#3", "Bb2" or 0 to 127 (C4 is 60), beat: from the clip's start, length: in beats, velocity?: percent 1 to 100, 80 if left out}. Tracks are named by id or name, clips by id (read_song gives them).`,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['operations'],
      properties: { operations: { type: 'array', items: { type: 'object' }, description: 'The operations, in order.' } },
    },
  },
  {
    name: 'edit_instrument', eager_input_streaming: true,
    description: `Changes one track's instrument: its modules, knobs and cables, at the rack's level or inside a sub-patch. The operations are done in order, and all or none. Undo takes back everything changed in one answer, as one step. Read the instrument first (read_instrument), and the module's documentation (read_docs) for what its knobs and jacks do.
Operations, each an object with "op":
- addModule {type: a module type or name, id?: an id of your own (letters, digits, - and _) so that later operations can name it, knobs?: {knob: value}}
- removeModule {module}: with its cables
- setKnob {module, knob: its label or id, value: the number in brackets in read_instrument, in the knob's own range}
- bypass {module, on?: true to bypass (the default), false to bring it back}
- connect {from: "module.output", to: "module.input"}: jacks by id or label, such as "vco1.saw" to "vcf1.in"; an input can take several cables
- disconnect {from?, to?}: removes the cables between them, or all on the one given
- makeSubPatch {modules: ids, name, id?}: puts modules into a new sub-patch
- instrumentInfo {name?, description?: Markdown, category?}: the instrument's own, at any level
- setSample {module: a SAMPLER, sample: id or name}
- setWavetable {module: a WAVE, table: one of ${TABLE_NAMES}}, or in place of table {frames: 1 to 16 of {shape: ${SHAPE_NAMES}} or {overtones: up to ${MOST_TONES} strengths from 0 to 1, the note itself first}, fill?: how many frames there are to be, those missing made between yours, evenVolume?: false keeps each frame as loud as given} or {sample: id or name, either a wavetable the user opened from a file (category Wavetables) or a recording with one clear note at a time, such as a sung vowel, whose single waves become 16 frames; call analyze_sound for a recording first}: what its Position knob goes through, from the first frame to the last. Two to five frames of your own with fill 16 make a table that moves smoothly; this replaces a table the user has drawn, so ask before that. For a sound that moves, patch an LFO or envelope into its Pos, or draw a line for Position
- addZone {module: a MULTI, sample, root?: the note it sounds as recorded, low?, high?: the keys it plays for, cents?: -100 to 100, volume?: percent 0 to 200, pan?: -100 to 100, loop?}, changeZone {module, zone: from 1, and any of the same}, removeZone {module, zone}: notes as names such as C3; loop is false, or {from, to, kind?: "forward" or "both"} in samples of the file. To tune a sample that sounds 14 cents flat, set cents to 14. Samples cannot be made or edited
Modules are named by id.`,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['operations'],
      properties: {
        track: { type: 'string', description: 'The track (id or name) whose instrument to change; the one on the rack if left out.' },
        subPatch: { type: 'array', items: { type: 'string' }, description: 'To change inside a sub-patch: the ids of the sub-patch modules from the rack inwards.' },
        operations: { type: 'array', items: { type: 'object' }, description: 'The operations, in order.' },
      },
    },
  },
];

/** Whether a tool is one of these. */
export const isEditTool = (name: string) => EDIT_TOOLS.some(t => t.name === name);

/** Runs edit_song or edit_instrument on a song; shownTrack: the track on the rack. Throws a ToolInputError for an input that is wrong. */
export function runEdit(name: string, input: unknown, song: Song, shownTrack: string, w: EditWorld): EditResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const i = input as Record<string, unknown>;
  const allowed = name === 'edit_song' ? ['operations'] : ['operations', 'track', 'subPatch'];
  const extra = Object.keys(i).filter(k => !allowed.includes(k) && i[k] !== null && i[k] !== undefined);
  if (extra.length) throw new ToolInputError(`${name} takes no ${extra.map(k => `“${k}”`).join(', ')}.`);
  if (name === 'edit_song') return editSong(song, i.operations, w);
  if (i.track !== undefined && i.track !== null && typeof i.track !== 'string') throw new ToolInputError('“track” must be a string.');
  const path = i.subPatch ?? [];
  if (!Array.isArray(path) || !path.every(x => typeof x === 'string')) throw new ToolInputError('“subPatch” must be a list of module ids.');
  return editInstrument(song, (i.track as string | undefined) ?? shownTrack, path, i.operations, w);
}

/** The label of one undo step for all an answer changed: its first change, and how many more. */
export function answerLabel(changes: readonly { text: string }[]): string {
  if (!changes.length) return 'Assistant’s changes';
  return `Assistant: ${changes[0].text}${changes.length > 1 ? ` and ${changes.length - 1} more` : ''}`;
}
