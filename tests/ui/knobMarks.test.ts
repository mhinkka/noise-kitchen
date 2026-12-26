// The marks on the knobs that a controller moves.
import { expect, it } from 'vitest';
import { chooseKnob, controllerKnobs } from '../../src/core/controllerKnobs';
import { SubPath } from '../../src/core/subPath';
import { marksOf } from '../../src/ui/controller/knobMarks';
import { voicePatch } from '../fixtures';

it('marks the knobs that the controller moves, as many as it has, with their numbers', () => {
  const p = voicePatch(), m = p.modules.find(x => x.type === 'vco')!, chosen = chooseKnob(p, SubPath.ROOT, m.id, 'fine', 2);
  const spots = controllerKnobs(chosen), marks = marksOf(spots, 8, 'MiniLab 3', 't1');
  expect(marks.get(`t1|${m.id} fine`)).toEqual({ knob: 2, device: 'MiniLab 3' });
  expect(marks.size).toBe(spots.filter(Boolean).length);
  expect([...marksOf(spots, 1, 'x', 't1').values()].every(x => x.knob === 1)).toBe(true);
  expect(marksOf(spots, 0, '', 't1').size).toBe(0);
});
