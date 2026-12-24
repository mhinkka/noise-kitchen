// The MIDI inputs, with ports that are made up.
import { describe, expect, it } from 'vitest';
import { MidiPorts } from '../../src/ui/midiPorts';

/** A port that sends what it is told to. */
class FakeInput extends EventTarget {
  state = 'connected';
  constructor(readonly id: string, readonly name: string) { super(); }
  open() { return Promise.resolve(this); }
  send(...d: number[]) { this.dispatchEvent(Object.assign(new Event('midimessage'), { data: Uint8Array.from(d) })); }
}
class FakeAccess extends EventTarget {
  sysexEnabled = false;
  inputs = new Map<string, FakeInput>();
  outputs = new Map<string, { id: string; name: string; state: string; send(m: number[], at: number): void }>();
  plug(...ports: FakeInput[]) { for (const p of ports) this.inputs.set(p.id, p); this.dispatchEvent(new Event('statechange')); }
}

async function setup({ allowed = false, refuse = false, wantsFull = false, fullAllowed = false } = {}) {
  const access = new FakeAccess(), choices: Record<string, boolean> = {}, outs: Record<string, boolean> = {}, heard: number[][] = [];
  let asked = 0;
  const kinds: boolean[] = [];
  const midi = new MidiPorts({
    request: full => { asked++; kinds.push(full); access.sysexEnabled = full; return refuse ? Promise.reject(new Error('no')) : Promise.resolve(access as unknown as MIDIAccess); },
    allowed: full => Promise.resolve(full ? fullAllowed : allowed), wantsFull: () => wantsFull, choices: () => ({ ins: choices, outs }), onChoices() { /* refreshed by hand */ },
  });
  return { midi, access, choices, outs, heard, kinds, asked: () => asked, listen: async () => { midi.listen(d => heard.push([...d])); await Promise.resolve(); await Promise.resolve(); } };
}

describe('midi inputs', () => {
  it('can be listened to without asking, which hears them once access is there', async () => {
    for (const allowed of [false, true]) {
      const s = await setup({ allowed }), key = new FakeInput('a', 'Keys');
      s.midi.listen(d => s.heard.push([...d]), false);
      await new Promise(r => setTimeout(r));
      expect(s.asked()).toBe(allowed ? 1 : 0);
      await s.midi.open();
      s.access.plug(key);
      key.send(0x90, 60, 9);
      expect(s.heard).toEqual([[0x90, 60, 9]]);
    }
  });
  it('asks once, and hears devices plugged in later, but not the clock', async () => {
    const s = await setup(), key = new FakeInput('a', 'Keys');
    await s.listen(); await s.listen();
    expect([s.asked(), s.midi.status().state]).toEqual([1, 'open']);
    s.access.plug(key);
    key.send(0xf8); key.send(0x90, 60, 9);
    expect(s.heard).toEqual([[0x90, 60, 9], [0x90, 60, 9]]); // two listeners
  });
  it('leaves out the ports of a known device that are not for playing, unless the user wants them', async () => {
    const s = await setup(), mcu = new FakeInput('b', 'Minilab3 MCU/HUI');
    await s.listen();
    s.access.plug(mcu);
    mcu.send(0x90, 60, 9);
    expect(s.heard).toEqual([]);
    s.choices['Minilab3 MCU/HUI'] = true; s.midi.refresh();
    mcu.send(0x90, 60, 9);
    expect(s.heard).toHaveLength(1);
  });
  it('lets go of keys and pedal when a device is unplugged or switched off', async () => {
    const s = await setup(), key = new FakeInput('a', 'Keys');
    await s.listen();
    s.access.plug(key);
    key.send(0x91, 60, 9); key.send(0x91, 62, 9); key.send(0x81, 62, 0); key.send(0xb1, 64, 127);
    s.heard.length = 0;
    key.state = 'disconnected';
    s.access.plug();
    expect(s.heard).toEqual([[0x81, 60, 0], [0xb1, 64, 0]]);
    expect(s.midi.status().ports).toEqual([]);
    key.send(0x91, 60, 9);
    expect(s.heard).toHaveLength(2);
  });
  it('keeps a message that is claimed from the listeners', async () => {
    const s = await setup(), key = new FakeInput('a', 'Keys');
    await s.listen();
    s.access.plug(key);
    const stop = s.midi.claim((d, device) => device.isPad(d));
    key.send(0x99, 36, 9); key.send(0x90, 36, 9);
    stop();
    key.send(0x99, 36, 9);
    expect(s.heard).toEqual([[0x90, 36, 9], [0x99, 36, 9]]);
  });
  it('does not ask for access for pads alone, unless it is allowed already', async () => {
    for (const allowed of [false, true]) {
      const s = await setup({ allowed });
      s.midi.claim(() => false);
      await new Promise(r => setTimeout(r));
      expect(s.asked()).toBe(allowed ? 1 : 0);
    }
  });
  it('asks again after a refusal only when told to', async () => {
    const s = await setup({ refuse: true });
    await s.listen();
    expect(s.midi.status().state).toBe('refused');
    await s.midi.open();
    expect(s.asked()).toBe(1);
    await s.midi.open(true);
    expect(s.asked()).toBe(2);
  });
  it('sends the tempo to the port of a known device that keeps time with it, or as the user says', async () => {
    const s = await setup(), sent: string[] = [];
    for (const name of ['Minilab3 MIDI', 'Minilab3 ALV', 'Synth']) s.access.outputs.set(name, { id: name, name, state: 'connected', send: (_m, at) => sent.push(`${name} ${at}`) });
    await s.listen();
    s.midi.send([0xf8], 1);
    s.outs.Synth = true; s.outs['Minilab3 MIDI'] = false; s.midi.refresh();
    s.midi.send([0xf8], 2);
    expect(sent).toEqual(['Minilab3 MIDI 1', 'Minilab3 MIDI 1', 'Synth 2']); // a start, and then the tick
  });
  it('shows things on a known device only with full access, which it asks for only when told to', async () => {
    const s = await setup({ wantsFull: true }), sent: string[] = [], key = new FakeInput('a', 'Keys');
    for (const name of ['Minilab3', 'MIDIOUT2 (Minilab3)', 'Synth']) s.access.outputs.set(name, { id: name, name, state: 'connected', send: m => sent.push(`${name} ${m}`) });
    s.access.inputs.set('a', key);
    await s.listen();
    await new Promise(r => setTimeout(r));
    s.midi.show(() => [[1]]);
    expect([s.kinds, s.midi.status().full, sent]).toEqual([[false], false, []]);
    expect(await s.midi.openFull()).toBe(true);
    s.midi.show(() => [[1], [2]]);
    expect([s.kinds, sent]).toEqual([[false, true], ['Minilab3 1', 'Minilab3 2']]);
    key.send(0x90, 60, 9);
    expect(s.heard).toHaveLength(1);
    const again = await setup({ wantsFull: true, allowed: true, fullAllowed: true });
    await again.listen();
    await new Promise(r => setTimeout(r));
    expect([again.kinds, again.midi.status().full]).toEqual([[true], true]);
  });
  it('tells an arpeggiator that waits for it to run on while the song is stopped, and no other device', async () => {
    const s = await setup(), sent: Record<string, string[]> = { 'Minilab3 MIDI': [], Synth: [] };
    for (const name of Object.keys(sent)) s.access.outputs.set(name, { id: name, name, state: 'connected', send: m => sent[name].push(m[0].toString(16)) });
    s.outs.Synth = true;
    await s.listen();
    // Two ticks before the song, one in it and two after it
    const all = [0xf8, 0xf8, 0xfa, 0xf8, 0xfc, 0xf8, 0xf8];
    all.forEach((m, at) => s.midi.send([m], at));
    expect(sent['Minilab3 MIDI']).toEqual(['fa', 'f8', 'f8', 'fa', 'f8', 'f8', 'f8']); // no stop, which could come after the next start
    expect(sent.Synth).toEqual(all.map(m => m.toString(16)));
    s.outs['Minilab3 MIDI'] = false; s.midi.refresh();
    s.outs['Minilab3 MIDI'] = true; s.midi.refresh();
    s.midi.send([0xf8], 9);
    expect(sent['Minilab3 MIDI'].slice(-2)).toEqual(['fa', 'f8']);
    // The same after the tempo was gone for a while, as when the audio is restarted
    s.midi.send([0xf8], 100); s.midi.send([0xf8], 900);
    expect(sent['Minilab3 MIDI'].slice(-3)).toEqual(['f8', 'fa', 'f8']);
  });
});
