// The undo stack: snapshots and deeds, each with a label that moves with it between Undo and Redo.
import { describe, expect, it } from 'vitest';
import { UndoStack, type Deed } from '../../src/core/undoStack';

/** A deed that counts its undos and redos, and can refuse them. */
function deed(ok = true): Deed & { log: string[] } {
  const log: string[] = [];
  return { log, undo: () => { log.push('undo'); return ok; }, redo: () => { log.push('redo'); return ok; } };
}

describe('UndoStack', () => {
  it('undoes and redoes a change, with its label both ways', () => {
    const u = new UndoStack<string>();
    u.begin('a', 'Renamed the song');
    expect(u.undoLabel('b')).toBe('Renamed the song');
    expect(u.undo('b')).toEqual({ label: 'Renamed the song', value: 'a', done: true });
    expect(u.undoLabel('a')).toBeUndefined();
    expect(u.redoLabel('a')).toBe('Renamed the song');
    expect(u.redo('a')).toEqual({ label: 'Renamed the song', value: 'b', done: true });
    expect(u.undoLabel('b')).toBe('Renamed the song');
  });

  it('skips a step that changed nothing, and its label', () => {
    const u = new UndoStack<string>();
    u.begin('a', 'Added a track');
    u.begin('b', 'Turned Cutoff on VCF'); // the drag ended where it began
    expect(u.undoLabel('b')).toBe('Added a track');
    expect(u.undo('b')).toEqual({ label: 'Added a track', value: 'a', done: true });
  });

  it('gives no step when there is none', () => {
    const u = new UndoStack<string>();
    expect(u.undo('a')).toBeUndefined();
    expect(u.redo('a')).toBeUndefined();
  });

  it('runs a deed back and forth, keeping it when it cannot be undone', () => {
    const u = new UndoStack<string>();
    const d = deed();
    u.record(d, 'Deleted “Bass” from this browser');
    expect(u.undo('a')).toEqual({ label: 'Deleted “Bass” from this browser', done: true });
    expect(u.redo('a')).toEqual({ label: 'Deleted “Bass” from this browser', done: true });
    expect(d.log).toEqual(['undo', 'redo']);
    const stuck = new UndoStack<string>();
    stuck.record(deed(false), 'Deleted “Lead”');
    expect(stuck.undo('a')?.done).toBe(false);
    expect(stuck.undoLabel('a')).toBe('Deleted “Lead”');
  });

  it('clears redo on a new step, and discard brings it back', () => {
    const u = new UndoStack<string>();
    u.begin('a', 'One');
    u.undo('b');
    u.begin('a', 'Two');
    expect(u.redoLabel('a')).toBeUndefined();
    u.discard();
    expect(u.redoLabel('a')).toBe('One');
  });

  it('keeps only the newest steps', () => {
    const u = new UndoStack<number>(2);
    u.begin(1, 'First');
    u.begin(2, 'Second');
    u.begin(3, 'Third');
    expect(u.counts).toEqual({ past: 2, future: 0 });
    u.undo(4);
    expect(u.undoLabel(3)).toBe('Second');
  });
});
