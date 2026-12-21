// The example songs in the Song menu: the list of them all, and which names are theirs. Each has its own file here.
import type { SongCategory } from '../core/categories';
import type { Song } from '../core/song';
import { categorizeSong, describeSong } from '../core/songShare';
import { allegretto } from './allegretto';
import { ambient } from './ambient';
import { canon, CANON_CREDIT } from './canon';
import { entertainer } from './entertainer';
import { house } from './house';
import { mountainKing } from './mountainKing';
import { nachtmusik } from './nachtmusik';
import { prelude } from './prelude';

/** A ready-made song: its name, and what builds it, with its name, description and category in it. */
export interface ExampleSong { name: string; make(): Song }

/** desc: what the song is, how it is made and what to try, as Markdown in the style of the instruments' (see docs/recipes.md). */
const exampleSong = (name: string, category: SongCategory, make: (name: string) => Song, desc: string): ExampleSong =>
  ({ name, make: () => categorizeSong(describeSong(make(name), desc), category) });

/** Every example song, in the menu's order. */
export const EXAMPLE_SONGS: readonly ExampleSong[] = [
  exampleSong('Canon in D', 'Classical', canon,
    'Johann Pachelbel’s famous canon, complete, for three violins and a cello.\n\n' +
    'The cello repeats the same eight notes from beginning to end: one clip, made longer. The violins all play one melody, each starting two bars after the one before, so their clips are copies of each other. It starts with slow notes, gets livelier, and calms down again.\n\n' +
    '**Try:**\n- press **S** on one violin to follow the melody alone\n- give a violin another instrument from the Instrument menu, such as Flute\n- change the tempo in the toolbar\n\n' + CANON_CREDIT),
  exampleSong('Prelude in C', 'Classical', prelude,
    'The first prelude of J. S. Bach’s *Well-Tempered Clavier*, on one track.\n\n' +
    'Nearly every bar is a chord of five notes, played one at a time from the lowest up, and then again. Only the chords change, until the last three bars break the pattern.\n\n' +
    '**Try:**\n- double-click a clip to see the pattern in the piano roll\n- give the track another instrument with several voices, such as Poly cable pad\n- add a track with a slow bass under it\n\n' +
    'Notes from the public domain edition by Tobias Erbsland for the Mutopia Project.'),
  exampleSong('Eine kleine Nachtmusik', 'Classical', nachtmusik,
    'The first movement of W. A. Mozart’s serenade, complete but without its repeats, for a string orchestra of five parts.\n\n' +
    'It opens with a call that everybody plays together. Then the first violins sing, and the others keep the music moving with quick repeated notes.\n\n' +
    '**Try:**\n- press **S** on Violins 2 or Violas to hear how much goes on under the melody\n- double-click a clip to follow the notes in the piano roll\n- give every track an instrument from *Leads* or *Bass*, for Mozart on synthesizers\n\n' +
    'Notes from the public domain edition by Mike Blackstock for the Mutopia Project.'),
  exampleSong('Symphony No. 7: Allegretto', 'Classical', allegretto,
    'The second movement of Ludwig van Beethoven’s seventh symphony, from beginning to end, for an orchestra on twelve tracks.\n\n' +
    'One rhythm, long, short, short, long, long, runs through nearly all of it. The low strings begin alone; the second violins and then the first join in, each time with a new melody above, until the whole orchestra plays from bar 75. A gentle middle part in A major begins at bar 102, and from bar 184 the strings chase each other in a small fugue.\n\n' +
    '**Try:**\n- press **S** on Violas and Cellos and start at bar 27, to hear the melody that hides under the rhythm\n- press **M** on the winds, and see what is left\n- look at the clips from far out: they show how the music grows\n\n' +
    'It asks much of the processor in its loud parts, so most instruments have their reverb bypassed. On a slow computer or a tablet, press **Enabled** on some tracks to switch them off.\n\n' +
    'Notes from the public domain edition by Stelios Samelis for the Mutopia Project. Where the winds (but the bassoons) or the cellos split in two, only the upper line is played.'),
  exampleSong('In the Hall of the Mountain King', 'Classical', mountainKing,
    'Edvard Grieg’s music for Peer Gynt’s escape from the trolls, arranged for an orchestra on fourteen tracks.\n\n' +
    'One tune of four bars is played eighteen times. It starts on a bassoon over plucked basses, climbs from instrument to instrument, and gets louder. From bar 50 the brass, the drums and the piccolo join in, and from bar 58 every bar is faster than the one before.\n\n' +
    '**Try:**\n- drag the tempo marks above the bars, or add more, for an even wilder chase\n- drag a clip to another track to change who plays the tune\n- press **M** on Bass drum and cymbals\n\n' +
    'It asks much of the processor in its loud parts, so most instruments have their reverb bypassed. On a slow computer or a tablet, press **Enabled** on some tracks to switch them off.\n\n' +
    'Notes after the public domain piano score in the Mutopia Project; the arrangement is Noise Kitchen’s.'),
  exampleSong('The Entertainer', 'Jazz & blues', entertainer,
    'Scott Joplin’s famous ragtime from 1902, complete with its repeats, on an old bar-room piano.\n\n' +
    'Each hand has its own track. The left walks steadily between low notes and chords, while the right plays *ragged* time: its accents fall between the beats.\n\n' +
    '**Try:**\n- press **S** on each hand to hear how differently they move\n- give both tracks Sampled piano, Music box or Vibraphone\n- slow the tempo down; Joplin himself asked players not to hurry\n\n' +
    'Notes from the public domain edition in the Mutopia Project.'),
  exampleSong('House arrangement', 'Electronic', house,
    'A house track in C minor that shows how to arrange a song with clips.\n\n' +
    '- **Intro**, from bar 1: kick, then hi-hats and snare\n- **Groove**, from bar 9: bass and chords, with the acid line from bar 17\n- **Break**, from bar 25: pad and bells without the kick\n- **Drop**, from bar 33: the beat is back, and every track plays from bar 41\n- **Outro**, from bar 49: the parts leave one by one\n\n' +
    'The kick, bass, chords, pad and bells are written notes. Tops and Acid are sequencers that follow the song, and are heard only while their track holds a note.\n\n' +
    '**Try:**\n- make the first clip on Acid start sooner\n- loop the drop on the strip above the bar numbers, and press **M** on tracks to hear what each adds\n- click cells on TRIGS in Tops to change the beat'),
  exampleSong('Slow bells', 'Ambient', ambient,
    'A slow, quiet piece in A minor that is never the same twice.\n\n' +
    'Four chords go round on the pad, and low notes and a choir join it later. Nobody wrote the bells: slow LFOs choose their notes from a scale that fits every chord, and COIN decides by chance which beats ring.\n\n' +
    '**Try:**\n- turn **Prob 1** on COIN in Bells for more or fewer bells\n- change the tempo in the toolbar: the bells follow\n- press **S** on Bells to hear them alone'),
];

const names = new Set(EXAMPLE_SONGS.map(s => s.name.toLowerCase()));

/** Whether a name is an example song's. A song under such a name can be changed, but saved only once it is renamed. */
export const isExampleSong = (name: string) => names.has(name.trim().toLowerCase());
