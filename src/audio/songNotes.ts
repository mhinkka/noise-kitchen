// Tells a module which notes the song offers now and which come next, with the exact time, so that it can change with the chord.
import type { Harmony } from '../core/chordFollow';
import { notePlaces, songNotesAt, type NoteSource } from '../core/songNotes';
import { timeOf, type Span } from '../core/songTime';
import type { SongClock } from './songClock';

/** How long stretches of the song are remembered after they played, in seconds: longer than swing delays anything. */
const MEMORY = 0.5;

/** The notes that count now, and the next that differ, if they are due soon. t: on the audio clock. */
export interface NotePlan { notes: readonly number[]; next?: { t: number; notes: readonly number[] } }

/** One module's view of the song's notes. Ask at every tick, as the stretches of the song are given only once. */
export class SongNotes {
  private seen = -1;
  private spans: Span[] = [];

  /** clock: the song. */
  constructor(private readonly clock: () => SongClock) {}

  /** Whether the song offers any notes where it is now. */
  offers(from: NoteSource) {
    const song = this.clock();
    return songNotesAt(song.harmony, song.position(), from) !== undefined;
  }

  /** What counts at audio time now, worked out afresh, so that a song changed while it plays is heard at once. own: the notes where the song has none. */
  plan(now: number, from: NoteSource, own: readonly number[]): NotePlan {
    return this.planOf(now, (h, beat) => songNotesAt(h, beat, from) ?? own);
  }

  /** The same for any other notes that go by the song's chords and keys. notesAt: those at a beat. */
  planOf(now: number, notesAt: (h: Harmony, beat: number) => readonly number[]): NotePlan {
    const song = this.clock(), at = (beat: number) => notesAt(song.harmony, beat);
    if (!song.playing) this.spans = [];
    else if (song.serial !== this.seen) this.spans = [...this.spans.filter(s => timeOf(s, s.to) > now - MEMORY), ...song.spans];
    this.seen = song.serial;
    let notes = at(song.position());
    for (const { t, beat } of notePlaces(this.spans, song.harmony)) {
      const there = at(beat);
      if (t <= now) notes = there;
      else if (there.join() !== notes.join()) return { notes, next: { t, notes: there } };
    }
    return { notes };
  }
}
