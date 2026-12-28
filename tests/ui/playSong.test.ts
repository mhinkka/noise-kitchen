// Playing by Space: from the line at the mouse over the notes of a clip, and from the playhead elsewhere.
import { expect, it, vi } from 'vitest';
import type { Engine } from '../../src/audio/Engine';
import { playOrStop, playSong } from '../../src/ui/playSong';
import { playsFromLine } from '../../src/ui/tracks/timelineCursor';

vi.mock('../../src/ui/soundOn', () => ({ soundOn: () => {} }));

/** A song at a beat, as far as playing needs it. */
const songAt = (position: number, playing = false) => {
  const transport = { playing, position, atEnd: false, seek(b: number) { this.position = b; }, play() { this.playing = true; }, stop() { this.playing = false; } };
  return { transport, engine: { transport } as unknown as Engine };
};

it('plays from the playhead or in the way given, and stops a song that plays', () => {
  const to = songAt(20), on = songAt(20), off = songAt(20, true);
  playOrStop(to.engine, () => playSong(to.engine, 6));
  playOrStop(on.engine);
  playOrStop(off.engine, () => playSong(off.engine, 6));
  expect([to, on, off].map(s => [s.transport.playing, s.transport.position])).toEqual([[true, 6], [true, 20], [false, 20]]);
});

it('plays from the mouse only over the notes of a clip in the song', () => {
  const play = vi.fn();
  playsFromLine({ beat: 0, trackId: 't', apart: false, play })!();
  expect(play).toHaveBeenCalledWith(0);
  for (const at of [{ beat: 5 }, { beat: 5, trackId: 't' }, { beat: 5, trackId: 't', apart: true, play }, null]) expect(playsFromLine(at)).toBeUndefined();
});
