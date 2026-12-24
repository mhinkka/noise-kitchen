// What the faders of a MIDI controller move in the mix.
import { masterVol, MAX_MASTER_VOL, MAX_TRACK_VOL, mixTrack, setMasterVol, trackName, type Song, type Track } from '../../core/song';
import type { Settings } from '../settings';

/** Something a fader moves. short: whose it is and what, for a small display; at: where it is now; write: the song with it at n, both from 0 to 1; text: how it reads. */
export interface Slide { id: string; name: string; short: readonly [of: string, what: string]; at: number; write(s: Song, n: number): Song; text(n: number): string }

/** How many faders share the tracks, which they do in groups. */
const FADERS = 4;

const percent = (gain: number) => `${Math.round(gain * 100)}%`;
const side = (pan: number) => (Math.abs(pan) < 0.01 ? 'centre' : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? 'left' : 'right'}`);

const volumeOf = (t: Track): Slide => ({
  id: `vol/${t.id}`, name: `volume of ${trackName(t)}`, short: [trackName(t), 'Volume'], at: t.vol / MAX_TRACK_VOL,
  write: (s, n) => mixTrack(s, t.id, { vol: n * MAX_TRACK_VOL }), text: n => percent(n * MAX_TRACK_VOL),
});
const panOf = (t: Track): Slide => ({
  id: `pan/${t.id}`, name: `pan of ${trackName(t)}`, short: [trackName(t), 'Pan'], at: (t.pan + 1) / 2,
  write: (s, n) => mixTrack(s, t.id, { pan: n * 2 - 1 }), text: n => side(n * 2 - 1),
});
const master = (s: Song): Slide => ({
  id: 'master', name: 'master volume', short: ['Master', 'Volume'], at: masterVol(s) / MAX_MASTER_VOL,
  write: (q, n) => setMasterVol(q, n * MAX_MASTER_VOL), text: n => percent(n * MAX_MASTER_VOL),
});

/**
 * What fader i (from 0) moves. tracks: the volumes of the group of four tracks that the one on show is in; shown: that track's
 * volume and pan and, on the last fader, the master volume. Undefined for a fader with nothing to move.
 */
export function slideOf(faders: Settings['faders'], song: Song, shown: Track, i: number): Slide | undefined {
  if (faders === 'shown') return [volumeOf(shown), panOf(shown), undefined, master(song)][i];
  const at = song.tracks.findIndex(t => t.id === shown.id), t = song.tracks[Math.floor(Math.max(0, at) / FADERS) * FADERS + i];
  return t && volumeOf(t);
}
