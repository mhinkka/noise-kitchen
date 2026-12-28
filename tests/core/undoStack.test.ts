// The undo stack: snapshots and deeds, each with a label that moves with it between Undo and Redo.
import { describe, expect, it } from 'vitest';
import { UndoStack, type Deed, type UndoSteps } from '../../src/core/undoStack';

/** A deed that counts its undos and redos, and can refuse them. */
function deed(ok = true): Deed & { log: string[] } {
  const log: string[] = [];
  return { log, undo: () => { log.push('undo'); return ok; }, redo: () => { log.push('redo'); return ok; } };
}

/** The labels of steps alone. */
const labels = ({ past, future }: UndoSteps) => ({ past: past.map(x => x.label), future: future.map(x => x.label) });

describe('UndoStack', () => {
  it('knows when each step was made, also once it is undone, and a transaction by its end', () => {
    let now = 1000;
    const u = new UndoStack<string>(undefined, undefined, () => now);
    u.begin('a', 'One');
    now = 2000; u.openTransaction('b');
    expect(u.kept(9).past.map(x => x.at)).toEqual([1000, 2000]);
    now = 3000; u.commit('c', 'Two');
    now = 9000; u.undo('c');
    expect(u.steps('b')).toEqual({ past: [{ label: 'One', at: 1000 }], future: [{ label: 'Two', at: 3000 }] });
    expect(u.kept(9)).toEqual({ past: [{ label: 'One', at: 1000, value: 'a' }], future: [{ label: 'Two', at: 3000, value: 'c' }] });
  });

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

  it('lists all steps, and jumps to any of them and back', () => {
    const u = new UndoStack<string>(), d = deed();
    u.begin('a', 'One');
    u.begin('b', 'Two');
    u.begin('c', 'Nothing'); // it ended where it began, so it is neither listed nor counted
    u.record(d, 'Deleted “Bass”');
    u.begin('c', 'Three');
    expect(labels(u.steps('d'))).toEqual({ past: ['Three', 'Deleted “Bass”', 'Two', 'One'], future: [] });
    expect(u.jump('d', -3)).toBe('b');
    expect(labels(u.steps('b'))).toEqual({ past: ['One'], future: ['Two', 'Deleted “Bass”', 'Three'] });
    expect(d.log).toEqual(['undo']);
    expect(u.jump('b', 2)).toBe('c');
    expect(labels(u.steps('c'))).toEqual({ past: ['Deleted “Bass”', 'Two', 'One'], future: ['Three'] });
    expect(u.jump('c', 99)).toBe('d');
    expect(u.jump('d', 1)).toBeUndefined();
  });

  it('stops a jump at a deed that cannot be undone', () => {
    const u = new UndoStack<string>();
    u.begin('a', 'One');
    u.record(deed(false), 'Deleted “Bass”');
    u.begin('b', 'Two');
    expect(u.jump('c', -3)).toBe('b');
    expect(labels(u.steps('b'))).toEqual({ past: ['Deleted “Bass”', 'One'], future: ['Two'] });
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

describe('a transaction', () => {
  /** A deed that writes what it does into one shared log, and can refuse to undo. */
  const named = (log: string[], name: string, ok = true): Deed => ({
    undo: () => { log.push(`undo ${name}`); return ok; }, redo: () => { log.push(`redo ${name}`); return true; },
  });

  it('is one step for every change and deed while it is open', () => {
    const u = new UndoStack<string>(), log: string[] = [];
    u.openTransaction('a');
    u.begin('a', 'Added a track');
    u.record(named(log, 'delete'), 'Deleted “Pad”');
    u.begin('b', 'Turned a knob');
    expect(u.transacting).toBe(true);
    expect(u.undo('c')).toBeUndefined();
    u.commit('c', 'Assistant: Added a track and 2 more');
    expect(u.transacting).toBe(false);
    expect(u.counts).toEqual({ past: 1, future: 0 });
    expect(u.undo('c')).toEqual({ label: 'Assistant: Added a track and 2 more', value: 'a', done: true });
    expect(u.redo('a')).toEqual({ label: 'Assistant: Added a track and 2 more', value: 'c', done: true });
    expect(log).toEqual(['undo delete', 'redo delete']);
  });

  it('undoes its deeds the last first, and redoes them the first first', () => {
    const u = new UndoStack<string>(), log: string[] = [];
    u.openTransaction('a');
    u.record(named(log, 'one'), 'One');
    u.record(named(log, 'two'), 'Two');
    u.commit('a', 'Both');
    u.undo('a');
    u.redo('a');
    expect(log).toEqual(['undo two', 'undo one', 'redo one', 'redo two']);
  });

  it('is kept whole when a deed cannot be undone, to be tried again', () => {
    const u = new UndoStack<string>(), log: string[] = [];
    u.openTransaction('a');
    u.record(named(log, 'one'), 'One');
    u.record(named(log, 'two', false), 'Two');
    u.commit('b', 'Both');
    expect(u.undo('b')).toEqual({ label: 'Both', done: false });
    expect(log).toEqual(['undo two']);
    expect(u.undoLabel('b')).toBe('Both');
  });

  it('records nothing when it changed nothing, and keeps redo then', () => {
    const u = new UndoStack<string>();
    u.begin('a', 'First');
    u.undo('b');
    u.openTransaction('a');
    u.commit('a', 'Nothing');
    expect(u.counts).toEqual({ past: 0, future: 1 });
  });

  it('can be cancelled, taking back its deeds and giving the value from before', () => {
    const u = new UndoStack<string>(), log: string[] = [];
    u.openTransaction('a');
    u.record(named(log, 'one'), 'One');
    expect(u.cancel()).toBe('a');
    expect(log).toEqual(['undo one']);
    expect(u.counts).toEqual({ past: 0, future: 0 });
    expect(u.cancel()).toBeUndefined();
  });

  it('gives the steps that can be stored, up to the first with a deed, and goes on from them', () => {
    const u = new UndoStack<string>(undefined, undefined, () => 5);
    u.begin('a', 'A'); u.record(deed(), 'Deleted a sample'); u.begin('b', 'B'); u.begin('c', 'C');
    u.undo('d');
    const kept = u.kept(10);
    expect(kept).toEqual({ past: [{ label: 'B', at: 5, value: 'b' }], future: [{ label: 'C', at: 5, value: 'd' }] });
    const v = new UndoStack<string>(undefined, kept);
    expect(labels(v.steps('c'))).toEqual({ past: ['B'], future: ['C'] });
    expect(new UndoStack(undefined, { past: ['x', 'y', 'z'].map(value => ({ label: value, value })), future: [] }).kept(2).past.map(s => s.value)).toEqual(['y', 'z']);
  });

  it('gives a transaction still open as a step, unless a deed is in it, and tells of every change', () => {
    const u = new UndoStack<string>(undefined, undefined, () => 5);
    let told = 0;
    u.onChange = () => { told++; };
    u.begin('a', 'A'); u.openTransaction('b');
    expect(u.kept(10).past).toEqual([{ label: 'A', at: 5, value: 'a' }, { label: 'Changes cut short', at: 5, value: 'b' }]);
    u.record(deed(), 'Deleted a sample');
    expect([u.kept(10), told]).toEqual([{ past: [], future: [] }, 3]);
    u.commit('c', 'All'); u.undo('c');
    expect(told).toBe(5);
  });
});

