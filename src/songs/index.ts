// The example songs in the Song menu: the list of them all, and which names are theirs. Each has its own file here.
import type { SongCategory } from '../core/categories';
import type { Song } from '../core/song';
import { isSameName } from '../core/origin';
import { categorizeSong, describeSong } from '../core/songShare';
import { allegretto } from './allegretto';
import { ambient } from './ambient';
import { bendingLight } from './bendingLight';
import { canon, CANON_CREDIT } from './canon';
import { eisenherz } from './eisenherz';
import { entertainer } from './entertainer';
import { greensleeves } from './greensleeves';
import { house } from './house';
import { largo } from './largo';
import { mountainKing } from './mountainKing';
import { nachtmusik } from './nachtmusik';
import { neonHarbour } from './neonHarbour';
import { oneBar } from './oneBar';
import { rain } from './rain';
import { prelude } from './prelude';
import { rubberBall } from './rubberBall';
import { stageLights } from './stageLights';
import { waltz } from './waltz';

/** A ready-made song: its name, and what builds it, with its name, description and category in it. */
export interface ExampleSong { name: string; make(): Song }

/** desc: what the song is, how it is made and what to try, as Markdown in the style of the instruments' (see docs/recipes.md). */
const exampleSong = (name: string, category: SongCategory, make: (name: string) => Song, desc: string): ExampleSong =>
  ({ name, make: () => ({ ...categorizeSong(describeSong(make(name), desc), category), example: name }) });

/** The credit of the songs written for the app, whose notes are from no score or MIDI file. */
const OURS = '\n\nWritten by Noise Kitchen.';
/** What the songs that share a hall say of it. */
const HALL = 'Every instrument plays into one shared reverb, the effect track **Hall**, in place of a reverb of its own: turn a track’s **→ Hall** slider for more or less room.';

/** Every example song, in the menu's order. */
export const EXAMPLE_SONGS: readonly ExampleSong[] = [
  exampleSong('Canon in D', 'Classical', canon,
    'Johann Pachelbel’s famous canon, complete, for three violins and a cello.\n\n' +
    'The cello repeats the same eight notes from beginning to end: one clip, made longer. The violins all play one melody, each starting two bars after the one before, so their clips are copies of each other. It starts with slow notes, gets livelier, and calms down again. The row over the tracks names the eight chords that go round.\n\n' + HALL + '\n\n' +
    '**Try:**\n- press **S** on one violin to follow the melody alone\n- give a violin another instrument from the Instrument menu, such as Flute\n- change the tempo in the toolbar\n\n' + CANON_CREDIT),
  exampleSong('Prelude in C', 'Classical', prelude,
    'The first prelude of J. S. Bach’s *Well-Tempered Clavier*, on one track.\n\n' +
    'Nearly every bar is a chord of five notes, played one at a time from the lowest up, and then again. Only the chords change, until the last three bars break the pattern. The row over the track names them.\n\n' +
    '**Try:**\n- double-click a clip to see the pattern in the piano roll\n- give the track another instrument with several voices, such as Poly cable pad\n- add a track with a slow bass under it\n\n' +
    'Notes from the public domain edition by Tobias Erbsland for the Mutopia Project.'),
  exampleSong('Eine kleine Nachtmusik', 'Classical', nachtmusik,
    'The first movement of W. A. Mozart’s serenade, complete but without its repeats, for a string orchestra of five parts.\n\n' +
    'It opens with a call that everybody plays together. Then the first violins sing, and the others keep the music moving with quick repeated notes.\n\n' +
    '**Try:**\n- press **S** on Violins 2 or Violas to hear how much goes on under the melody\n- double-click a clip to follow the notes in the piano roll\n- give every track an instrument from *Leads* or *Bass*, for Mozart on synthesizers\n\n' + HALL + '\n\n' +
    'Notes from the public domain edition by Mike Blackstock for the Mutopia Project.'),
  exampleSong('Symphony No. 7: Allegretto', 'Classical', allegretto,
    'The second movement of Ludwig van Beethoven’s seventh symphony, from beginning to end, for an orchestra on twelve tracks.\n\n' +
    'One rhythm, long, short, short, long, long, runs through nearly all of it. The low strings begin alone; the second violins and then the first join in, each time with a new melody above, until the whole orchestra plays from bar 75. A gentle middle part in A major begins at bar 102, and from bar 184 the strings chase each other in a small fugue.\n\n' +
    '**Try:**\n- press **S** on Violas and Cellos and start at bar 27, to hear the melody that hides under the rhythm\n- press **M** on the winds, and see what is left\n- look at the clips from far out: they show how the music grows\n\n' +
    HALL + ' It still asks much of the processor in its loud parts; on a slow computer or a tablet, press **ON** on some tracks to switch them off.\n\n' +
    'Notes from the public domain edition by Stelios Samelis for the Mutopia Project. Where the winds (but the bassoons) or the cellos split in two, only the upper line is played.'),
  exampleSong('In the Hall of the Mountain King', 'Classical', mountainKing,
    'Edvard Grieg’s music for Peer Gynt’s escape from the trolls, arranged for an orchestra on fourteen tracks.\n\n' +
    'One tune of four bars is played eighteen times. It starts on a bassoon over plucked basses, climbs from instrument to instrument, and gets louder. The piccolo joins in at bar 46, the rest of the brass and the drums at bar 50, and from bar 58 every bar is faster than the one before.\n\n' +
    '**Try:**\n- drag the tempo marks above the bars, or add more, for an even wilder chase\n- drag a clip to another track to change who plays the tune\n- press **M** on Bass drum and cymbals\n\n' +
    HALL + ' It still asks much of the processor in its loud parts; on a slow computer or a tablet, press **ON** on some tracks to switch them off.\n\n' +
    'Notes after the public domain piano score in the Mutopia Project; the arrangement is Noise Kitchen’s.'),
  exampleSong('New World Symphony: Largo', 'Classical', largo,
    'The famous tune from the second movement of Antonín Dvořák’s ninth symphony, which he wrote in America in 1893, for a small orchestra on nine tracks.\n\n' +
    'Low brass opens with chords that wander far from home and back. Then an English horn plays the tune, calm and a little homesick. A second tune follows on the clarinet, and at the end the whole orchestra plays both. The movement itself is much longer.\n\n' +
    '**Try:**\n- press **S** on English horn and Strings, and hear how little the tune needs\n- make the tempo slower, as many conductors do\n- give English horn another instrument, such as Synth cello or Harmonica\n\n' + HALL + '\n\n' +
    'The music is Dvořák’s; the arrangement was written by Noise Kitchen.'),
  exampleSong('The Entertainer', 'Jazz & blues', entertainer,
    'Scott Joplin’s famous ragtime from 1902, complete with its repeats, on an old bar-room piano.\n\n' +
    'Each hand has its own track. The left walks steadily between low notes and chords, while the right plays *ragged* time: its accents fall between the beats.\n\n' +
    '**Try:**\n- press **S** on each hand to hear how differently they move\n- give both tracks Sampled piano, Music box or Vibraphone\n- slow the tempo down; Joplin himself asked players not to hurry\n\n' +
    'Notes from the public domain edition in the Mutopia Project.'),
  exampleSong('Greensleeves', 'Folk & traditional', greensleeves,
    'An English tune from the 1500s that everybody still knows, for a small band of old instruments.\n\n' +
    'It has four verses, each with its refrain. The recorder plays the tune over a lute, and then the fiddle takes it, with a cello below. In the third verse the dulcimer varies it in running notes, as players did at the time, while a drum and a tambourine join in. At the end the recorder has the tune again, and the fiddle a second part under it.\n\n' +
    'A bar has six short beats in two groups of three. Here that counts as three beats to a bar.\n\n' +
    '**Try:**\n- press **S** on Dulcimer and Lute in the third verse, and find the tune in the running notes\n- give Recorder another instrument, such as Pan flute or Whistle\n- press **M** on the drum for a quieter piece, and slow the tempo down\n\n' + HALL + '\n\n' +
    'The tune is traditional; the arrangement was written by Noise Kitchen.'),
  exampleSong('Neon harbour', 'Pop & rock', neonHarbour,
    'Synth-pop as in the early 1980s: a drum machine, a bass that jumps by octaves, and a synth that sings the hook in place of a singer.\n\n' +
    '- **Hook**, from bars 9, 41 and 77\n- **Verse**, from bars 17 and 49, for the voice\n- **Chorus**, from bars 33 and 61, on other chords\n- **Break**, from bar 57, without the drums\n\n' +
    '**Try:**\n- drag a chorus in the row over the tracks to another place: all tracks go along\n- loop the chorus on the strip above the bar numbers, and record a tune of your own over it\n- turn **Cutoff** on Bass while it plays\n- give Lead another instrument from *Leads*' + OURS),
  exampleSong('Waltz in the middle', 'Pop & rock', waltz,
    'Cheerful pop that turns into a waltz halfway, and comes back a whole tone higher. It shows bars that change their length, a key that changes, and linked clips.\n\n' +
    '- **Verse**, from bars 5 and 21, whistled\n- **Chorus**, from bars 13 and 29, for synth brass\n- **Waltz**, from bar 37: three beats to a bar, and an accordion\n- **One short bar**, bar 53, of just two beats\n- **Chorus** twice more, from bar 54, now in E major instead of D\n\n' +
    'Clips with a **⧉** are linked: both verses and all four choruses share their notes. They also follow the chords (**♪**), so the last choruses need no notes of their own for the new key. The marks above the bars show where the bar length and the key change.\n\n' +
    '**Try:**\n- double-click a chorus on Brass, change a note, and hear it change in every chorus, in both keys\n- select a linked clip to see the others outlined\n- drag the **E major** mark above the bars a few bars back, and look at the piano roll’s shading there\n- right-click bar 54 and choose *Transpose bars 54 on…*, for an even higher end' + OURS),
  exampleSong('Eisenherz', 'Pop & rock', eisenherz,
    'An industrial metal march in D minor, **with words**. The name is German for *iron heart*: something forged of ore and chains tells how it was once a human being.\n\n' +
    'Press **Present** in the toolbar and play: the words light up syllable by syllable, as in karaoke. They are there in **English** and in **German**: choose under *Lyrics* there. Nobody sings them yet. The track **Deep voice line** plays the tune they are written for, one note to a syllable, so you can sing along.\n\n' +
    '- **Riff**, from bar 9: two guitars, one at each side, over marching drums; their instruments, **Industrial guitar** and **Dark industrial guitar**, are in the Instrument menu, as are **Gritty bass** and **Punchy drum kit**\n- **Verse**, from bars 17 and 45\n- **Chorus**, from bars 33, 61 and 85, with strings and a choir\n- **Bridge**, from bar 69: a piano under the voice, and a soft choir from bar 73\n- the last chorus, from bar 93, has other words\n\n' +
    '**Try:**\n- press **M** on Deep voice line, and sing it yourself\n- record your voice: add a track, and arm its microphone\n- press *Write lyrics* in Present, and change a line to words of your own\n- turn **Drive** on FOLD in a guitar for more or less dirt\n- press **M** on Guitar right, to hear how much two guitars do that one does not' + OURS),
  exampleSong('House arrangement', 'Electronic', house,
    'A house track in C minor that shows how to arrange a song with clips.\n\n' +
    '- **Intro**, from bar 1: kick, then hi-hats and snare\n- **Groove**, from bar 9: bass and chords, with the acid line from bar 17\n- **Break**, from bar 25: the beat stops, Acid fades away while the filter of Pad opens, and bells join softly from bar 27\n- **Drop**, from bar 33: the beat is back, and every track plays from bar 41\n- **Outro**, from bar 49: the parts leave one by one\n\n' +
    'The kick, bass, chords, pad and bells are written notes. Tops and Acid are sequencers that follow the song, and are heard only while their track holds a note. QUANT in Acid moves its notes to the chords in the row over the tracks. The song swings a little: every second sixteenth note comes late.\n\n' +
    'The bass, the chords and the pad **duck** under the kick: they get softer at every beat and swell back, which makes the pumping of house music. The pad does it most: compare the break, which has no kick, with the drop.\n\nThe **Cutoff** of VCF on Acid and Pad follows a line along the song, and so does the volume of Acid: press the **▸** with a number on those tracks to see them.\n\n' +
    '**Try:**\n- drag the points of the line on Acid\n- turn the **↓ Kick** slider of Pad up and down during the drop\n- make the first clip on Acid start sooner\n- loop the drop on the strip above the bar numbers, and press **M** on tracks to hear what each adds\n- click cells on TRIGS in Tops to change the beat\n- set **Swing** in the toolbar to Off, or to more' + OURS),
  exampleSong('Stage lights', 'Electronic', stageLights,
    'An electronic piece to play live: it shows the grid of clips that the **Launch** button over the tracks opens.\n\n' +
    'Each column of the grid is a **scene**, whose clips start together and go round until you press another. All clips are written over the same four chords, so any of them fits with any other. The timeline holds one way to play it.\n\n' +
    '- **Intro**, **Groove**, **Verse**, **Build**, **Drop** and **Break** go on to the next by themselves, after the rounds that their heads show\n- **Outro** plays until you stop it\n- **Jam** has no lead: that is yours\n\n' +
    '**Try:**\n- press **Launch**, and then ▶ of the Intro\n- press ▶ of a scene while another plays: it waits for the bar\n- start the Drop, and swap only its drums for those of Break\n- start Jam, press **R** on Lead and then ● in its empty place, and play the keys: press ● again, and what you played goes round\n- press **Put into the song…** when you have stopped, and your performance is on the timeline\n- right-click a scene to let it stay, or to go on by itself\n\n' +
    'The bass and the pad duck under the kick drum, and clips with a **⧉** are linked: change one, and it changes in every scene.' + OURS),
  exampleSong('Bending light', 'Electronic', bendingLight,
    'An electronic piece in B minor around **WAVE**, the wavetable oscillator. Every instrument but the drums is built on it.\n\n' +
    'A wavetable is a row of waves, and **Position** goes from one to the next. Here lines along the song turn it: the pad starts hollow and opens up to the choruses, and the plucks brighten with it. Voice says a vowel at the start of each note and another at its end, and Lead tears its wave with the **Sync** warp, more and more towards the end.\n\n' +
    '- **Verse**, from bar 9\n- **Chorus**, from bars 29 and 57\n- **Break**, from bar 45, with the pad hollow again\n\n' +
    '**Try:**\n- press **S** on Pad and play from bar 21, to hear Position move alone\n- press **▸ 1** on Pad to see that line, and drag its points\n- press **Edit…** on WAVE in Pad, and draw a wave of your own\n- choose another warp on Lead, such as **Squeeze**' + OURS),
  exampleSong('Rubber ball', 'Electronic', rubberBall,
    'A cheerful instrumental that hops along on short notes.\n\n' +
    'A plucked synth has the tune, and a xylophone answers in its gaps. The part from bar 21 has long notes for once. From bar 41 everything is a whole tone higher, an old trick to make the end feel brighter.\n\n' +
    '**Try:**\n- turn **Morph** on MACRO in Pluck for shorter or longer notes\n- press **S** on Pluck and Xylophone from bar 29, to hear them share the tune\n- set the tempo to 170' + OURS),
  exampleSong('One bar, many chords', 'Electronic', oneBar,
    'A relaxed tune in A minor that shows clips which follow the chords.\n\n' +
    'Bass, Plucks and Pad each hold just **one bar** of notes, written over the first chord and repeated through the whole song. The row of chords over the tracks does the rest: every bar, the notes move to the chord there. The bass and the plucks *keep their shape*, and the pad *moves as little as possible*. Such clips carry a ♪. Drums and Tune are ordinary clips.\n\n' +
    '- **Verse**, from bars 5 and 29\n- **Chorus**, from bars 21 and 45\n- **Bridge**, from bar 37, on chords that hold for two bars\n\n' +
    '**Try:**\n- click a chord in the row over the tracks, choose another, and play from there\n- double-click the clip on Bass, change its bar, and hear it change everywhere\n- right-click the clip on Pad and choose *Chords → Follow the chords: keep the shape*, to hear why pads are better off moving little' + OURS),
  exampleSong('Chance of rain', 'Ambient', rain,
    'A mellow piece in D major whose melody and bells are made up by chance, and still fit every chord. It is never the same twice.\n\n' +
    'In Melody, TURING rolls the dice for each step, and QUANT moves the result to a note of the chord in the row over the tracks. Bells does the same with two slow LFOs. That is what the **Song** knob on QUANT is for: set to *Chords*, it changes notes the moment the chord does. Bass and Pad hold one bar each and follow the chords too.\n\n' +
    '**Try:**\n- press Play again from the start, and hear another melody\n- click a chord in the row over the tracks and choose another: everything follows but the drums\n- turn **Song** on QUANT in Melody to *Key* for a freer tune, or to *Off* to hear it lose the chords\n- turn **Change** on TURING to 0 when you like what it plays' + OURS),
  exampleSong('Slow bells', 'Ambient', ambient,
    'A slow, quiet piece in A minor that is never the same twice.\n\n' +
    'Four chords go round on the pad, and low notes and a choir join it later. Nobody wrote the bells: slow LFOs and QUANT choose their notes from the chord in the row over the tracks, and COIN decides by chance which beats ring.\n\n' +
    '**Try:**\n- turn **Prob 1** on COIN in Bells for more or fewer bells\n- change the tempo in the toolbar: the bells follow\n- click a chord in the row and choose another: the bells change with it\n- press **S** on Bells to hear them alone' + OURS),
];

/** The example song of a name, ignoring case. */
export const exampleNamed = (name: string | undefined): ExampleSong | undefined => EXAMPLE_SONGS.find(s => isSameName(s.name, name));

/**
 * The example that a song is: one opened from the menu, with any changes, until it is renamed. It can be changed, but saved only once it is
 * renamed. Undefined for the user's own, also one with the name of an example. See decision 186.
 */
export const exampleOf = (s: Song): ExampleSong | undefined => (s.example && isSameName(s.name, s.example) ? exampleNamed(s.example) : undefined);

/** Whether a song is an example. */
export const isExample = (s: Song) => !!exampleOf(s);
