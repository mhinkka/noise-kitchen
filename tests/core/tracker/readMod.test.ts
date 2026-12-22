import { describe, expect, it } from 'vitest';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { isTrackerName, nameOfTracker, readTracker } from '../../../src/core/tracker/readTracker';
import { modBytes, WAVE } from '../../trackerBytes';

const read = (b: Uint8Array, name = 'song.mod') => readTracker(b, name) as TrackerModule;

describe('reading MOD files', () => {
  it('reads the title, samples, order and cells', () => {
    const m = read(modBytes({
      title: 'Night drive', samples: [WAVE, { name: 'Kick', data: [0, 127, -128, 5], fine: -1, volume: 32 }], orders: [0, 1, 0],
      patterns: [{ 0: { 0: [60, 1, 0xc20], 3: [72, 2] } }, { 63: { 2: [0, 0, 0xe93] } }],
    }));
    expect(m).toMatchObject({ kind: 'MOD, 4 channels', title: 'Night drive', channels: 4, orders: [0, 1, 0], amiga: true });
    expect(m.samples).toHaveLength(31);
    expect(m.samples[0]).toMatchObject({ name: 'Wave', cents: 0, volume: 1, loop: { from: 0, to: 64, kind: 'forward' } });
    expect(m.samples[1]).toMatchObject({ name: 'Kick', cents: -12.5, volume: 0.5 });
    expect(m.samples[1].loop).toBeUndefined();
    expect([...m.samples[1].data]).toEqual([0, 127 * 256, -32768, 5 * 256]);
    expect(m.patterns[0][0]).toEqual([{ note: 60, sample: 1, effect: [0xc, 0x20] }, {}, {}, { note: 72, sample: 2 }]);
    expect(m.patterns[1][63][2]).toEqual({ effect: [0xe9, 3] });
  });

  it('knows how many channels each mark stands for', () => {
    for (const [mark, channels] of [['6CHN', 6], ['8CHN', 8], ['12CH', 12], ['CD81', 8]] as const) {
      expect(read(modBytes({ mark, channels, patterns: [{ 1: { [channels - 1]: [60, 1] } }] })).patterns[0][1][channels - 1]).toEqual({ note: 60, sample: 1 });
    }
  });

  it('reads files of 15 samples only when their name says what they are', () => {
    const old = modBytes({ mark: '', title: 'old', patterns: [{ 0: { 0: [60, 1] } }] });
    expect(read(old).samples).toHaveLength(15);
    expect(readTracker(old, 'something.bin')).toBeNull();
  });

  it('reads what there is of a file cut short, and refuses what is none', () => {
    const whole = modBytes({ patterns: [{ 0: { 0: [60, 1] } }] });
    const cut = read(whole.slice(0, whole.length - 40));
    expect(cut.damaged).toBe(true);
    expect(cut.samples[0].data).toHaveLength(24);
    expect(cut.samples[0].loop?.to).toBe(24);
    // Any bytes at all, so that nothing a file holds breaks the app
    for (let seed = 1; seed < 40; seed++) {
      const noisy = whole.map((b, i) => (i < 1080 && i > 20 && (i * seed * 7919) % 11 === 0 ? (i * seed) & 255 : b));
      expect(() => readTracker(noisy, 'x.mod')).not.toThrow();
    }
    expect(readTracker(new Uint8Array(50), 'x.mod')).toMatchObject({ error: expect.stringContaining('could not be read') });
    expect(readTracker(new Uint8Array(0), 'x.txt')).toBeNull();
    expect(readTracker(new TextEncoder().encode('Extended Module: x'), 'x.xm')).toMatchObject({ error: expect.stringContaining('XM') });
  });

  it('knows tracker files by their names, of both styles', () => {
    expect(['a.mod', 'MOD.song', 'b.XM'].every(isTrackerName)).toBe(true);
    expect(['a.mid', 'model.wav'].some(isTrackerName)).toBe(false);
    expect([nameOfTracker('mod.night_drive'), nameOfTracker('night_drive.mod')]).toEqual(['night drive', 'night drive']);
  });
});
