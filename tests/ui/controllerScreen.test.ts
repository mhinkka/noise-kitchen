// What is sent to a controller's display and pads.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MidiDevice } from '../../src/core/midiDevices';
import type { Light } from '../../src/core/padLights';
import { ControllerScreen } from '../../src/ui/controller/controllerScreen';

/** A device whose messages can be read. */
class Fake extends MidiDevice {
  display(_: string, text: string) { return [[Number(text)]]; }
  padLight(note: number) { return [[note]]; }
}
const setup = () => { const sent: number[][] = [], d = new Fake('x'); return { sent, screen: new ControllerScreen(of => sent.push(...of(d))) }; };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('shows the first and the last of many texts at once', () => {
  const { sent, screen } = setup();
  for (let i = 0; i < 10; i++) screen.say('Knob', String(i));
  expect(sent).toEqual([[0]]);
  vi.runAllTimers();
  expect(sent).toEqual([[0], [9]]);
});

it('lights the pads again after the device has lit them itself', () => {
  const { sent, screen } = setup(), pads = new Map<number, Light>([[36, [1, 0, 0]], [37, [0, 1, 0]]]);
  screen.light(pads);
  screen.relight();
  screen.light(pads);
  expect(sent).toHaveLength(2);
  vi.advanceTimersByTime(50); screen.light(pads);
  expect(sent).toHaveLength(4);
  vi.advanceTimersByTime(200); screen.light(pads); screen.light(pads);
  expect(sent).toHaveLength(6);
});

it('sends only the lights that changed, and all again to a new device', () => {
  const { sent, screen } = setup(), red: Light = [1, 0, 0], blue: Light = [0, 0, 1];
  screen.light(new Map([[36, red], [37, red]]));
  screen.light(new Map([[36, red], [37, blue]]));
  expect(sent).toEqual([[36], [37], [37]]);
  screen.renew();
  screen.light(new Map([[36, red], [37, blue]]));
  expect(sent.slice(3)).toEqual([[36], [37]]);
});
