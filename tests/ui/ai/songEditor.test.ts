import { describe, expect, it } from 'vitest';
import type { EditWorld } from '../../../src/core/ai/operations';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch, type Song } from '../../../src/core/song';
import { UndoStack } from '../../../src/core/undoStack';
import { SongEditor } from '../../../src/ui/ai/songEditor';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#222222'] };

/** An editor over a song kept with a real undo stack, as the app's history keeps it. */
function editor() {
  const stack = new UndoStack<Song>(), log: string[] = [];
  let song = songFromPatch({ name: 'Lead', modules: [makeModule('vco', 'vco1')], cables: [] });
  const before = song;
  const e = new SongEditor({
    song: () => song, shownTrack: () => song.tracks[0].id, world: () => world,
    setSong: (s, label) => { stack.begin(song, label); song = s; },
    openTransaction: () => { log.push('open'); stack.openTransaction(song); },
    commit: label => { log.push(`commit ${label}`); stack.commit(song, label); },
    rendered: async () => {},
  });
  return { e, stack, log, before, song: () => song };
}

describe('the assistant’s song editor', () => {
  it('makes all of one answer’s edits one undo step, labelled with what was done', async () => {
    const { e, stack, log, before, song } = editor();
    const a = await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 90 }] });
    await e.run('edit_instrument', { operations: [{ op: 'bypass', module: 'vco1' }] });
    expect(a).toMatchObject({ error: false, chip: '', changes: [{ text: 'Set the tempo to 90 BPM' }] });
    expect(stack.transacting).toBe(true);
    e.ended();
    expect(log).toEqual(['open', 'commit Assistant: Set the tempo to 90 BPM and 1 more']);
    expect(stack.counts.past).toBe(1);
    expect(stack.undo(song())).toMatchObject({ value: before, label: 'Assistant: Set the tempo to 90 BPM and 1 more' });
  });

  it('holds nothing for an answer that only read, or whose edits were all wrong', async () => {
    const { e, log, stack } = editor();
    const r = await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 9000 }] });
    expect(r.error).toBe(true);
    e.ended();
    expect(log).toEqual([]);
    expect(stack.counts.past).toBe(0);
  });

  it('starts afresh with the next answer', async () => {
    const { e, log } = editor();
    await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 90 }] });
    e.ended();
    await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 100 }] });
    e.ended();
    expect(log).toEqual(['open', 'commit Assistant: Set the tempo to 90 BPM', 'open', 'commit Assistant: Set the tempo to 100 BPM']);
  });

  it('holds the song from the start for an answer under a rule, which may refuse or add to every edit, until it ends', async () => {
    const { e, stack, song } = editor();
    e.begin(s => { if (s.bpm > 150) throw new ToolInputError('Too fast.'); return { ...s, desc: 'Improved' }; });
    expect([stack.transacting, e.ruled]).toEqual([true, true]);
    expect(await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 160 }] })).toMatchObject({ error: true, text: 'Too fast.' });
    await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 100 }] });
    expect(song()).toMatchObject({ bpm: 100, desc: 'Improved' });
    e.ended();
    expect([stack.transacting, e.ruled, stack.counts.past]).toEqual([false, false, 1]);
    await e.run('edit_song', { operations: [{ op: 'tempo', bpm: 160 }] });
    expect(song().bpm).toBe(160);
  });
});
