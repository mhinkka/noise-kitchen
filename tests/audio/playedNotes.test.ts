// Which notes the song sounds and strikes now.
import { expect, it } from 'vitest';
import { PlayedNotes } from '../../src/audio/playedNotes';

it('tells what was just struck, also a note that has ended, but not one that sounds on', () => {
  const p = new PlayedNotes();
  p.start('a', 36, 1); p.end('a', 36, 1.02);
  p.start('a', 42, 0.5); p.start('b', 38, 1); p.start('a', 50, 1.2);
  p.forget(1.05);
  expect([p.struck('a', 1.05), p.at('a', 1.05), p.struck('a', 1.15)]).toEqual([[36], [42], []]);
  expect(p.struck('a', 1.25)).toEqual([50]);
  expect([p.begun(0.5, 1.1).map(n => n.pitch), p.begun(1, 1.1)]).toEqual([[36, 38], []]);
});
