// The example songs in the Song menu: the list of them all, and which names are theirs. Each has its own file here.
import type { SongCategory } from '../core/categories';
import type { Song } from '../core/song';
import { categorizeSong, describeSong } from '../core/songShare';
import { ambient } from './ambient';
import { canon, CANON_CREDIT } from './canon';
import { house } from './house';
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
