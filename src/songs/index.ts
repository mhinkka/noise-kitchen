// The example songs in the Song menu: the list of them all, and which names are theirs. Each has its own file here.
import type { Song } from '../core/song';
import { ambient } from './ambient';
import { canon, CANON_CREDIT } from './canon';
import { house } from './house';
import { prelude } from './prelude';

/** A ready-made song. desc: what it is and what to try, as Markdown; make builds it, under its name. */
export interface ExampleSong { name: string; desc: string; make(): Song }

const exampleSong = (name: string, make: (name: string) => Song, desc: string): ExampleSong => ({ name, desc, make: () => make(name) });

/** Every example song, in the menu's order. */
export const EXAMPLE_SONGS: readonly ExampleSong[] = [
  exampleSong('Canon in D', canon,
    'Johann Pachelbel’s canon. The cello repeats two bars from beginning to end, and three violins play the same melody, each starting two bars after the last.\n\n' +
    '**Try:**\n- press **S** on one violin to follow it alone\n- give a track another instrument from the Instrument menu\n\n' + CANON_CREDIT),
  exampleSong('Prelude in C', prelude,
    'The first prelude of J. S. Bach’s *Well-Tempered Clavier*, on one track.\n\n' +
    '**Try:**\n- double-click a clip to see the pattern in the piano roll\n- give the track another instrument with several voices, such as Poly cable pad\n\n' +
    'Notes from the public domain edition of the Mutopia Project.'),
  exampleSong('House arrangement', house,
    'A house track with an intro, a groove, a break and a drop, all arranged with clips.\n\n' +
    'The kick, bass, chords and bells are written notes. The hi-hats and the acid line come from sequencers that follow the song, and play while their track holds a note.\n\n' +
    '**Try:**\n- make the clip on Acid longer to bring it in sooner\n- loop the break on the strip above the bar numbers'),
  exampleSong('Slow bells', ambient,
    'A slow ambient piece. The pad, the low notes and the choir are a few long notes; the bells choose their own, so it is different every time.\n\n' +
    '**Try:**\n- change the tempo\n- shorten the clip on Bells to leave the pad alone'),
];

const names = new Set(EXAMPLE_SONGS.map(s => s.name.toLowerCase()));

/** Whether a name is an example song's. A song under such a name can be changed, but saved only once it is renamed. */
export const isExampleSong = (name: string) => names.has(name.trim().toLowerCase());
