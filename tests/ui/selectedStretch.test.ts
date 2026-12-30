// What is selected in the editors, as the status bar hears of it.
import { describe, expect, it, vi } from 'vitest';
import { SelectedStretch } from '../../src/ui/tracks/selectedStretch';

describe('the stretch selected in the editors', () => {
  it('is that of the place where it changed last, and of another once that lets go', () => {
    const s = new SelectedStretch(), told = vi.fn(), notes = { from: 1, to: 3 }, take = { from: 4, to: 5 };
    s.subscribe(told);
    s.tell('roll', notes);
    s.tell('takes', take);
    expect(s.now).toBe(take);
    s.tell('takes', null);
    expect(s.now).toBe(notes);
    s.tell('roll', null);
    expect(s.now).toBeNull();
    expect(told).toHaveBeenCalledTimes(4);
    s.tell('roll', null);
    expect(told, 'nothing again').toHaveBeenCalledTimes(4);
  });
});
