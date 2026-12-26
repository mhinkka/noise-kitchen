// Collecting what the browser keeps, and putting a backup in its place, also when there is no room.
import { beforeEach, describe, expect, it } from 'vitest';
import { Backups } from '../../src/ui/backup';

let texts: Map<string, string>, room: number;
const storage = {
  getItem: (k: string) => texts.get(k) ?? null, removeItem: (k: string) => void texts.delete(k), key: (i: number) => [...texts.keys()][i] ?? null, get length() { return texts.size; },
  setItem: (k: string, v: string) => { if (v.length > room) throw new Error('full'); texts.set(k, v); },
} as unknown as Storage;
/** A database in memory. */
class Kept {
  readonly values = new Map<string, unknown>();
  constructor(private readonly works = true) {}
  async all() { if (!this.works) throw new Error('none'); return new Map(this.values); }
  async put(n: string, v: unknown) { if (!this.works) throw new Error('none'); this.values.set(n, v); }
}
/** The open song, telling whether it is held. */
const song = { held: false, stored: () => ({ 'modsynth.song.v1': 'newest' }), hold(on: boolean) { this.held = on; } };

beforeEach(() => {
  room = 100;
  song.held = false;
  texts = new Map([['modsynth.song.v1', 'older'], ['modsynth.gone.v1', 'x'], ['another.app', 'its own']]);
});

describe('Backups', () => {
  it('collects the app’s own texts, the song as it is now, and the databases', async () => {
    const samples = new Kept(), b = new Backups(() => storage, { samples, attached: new Kept(false) });
    samples.values.set('smp-a', { name: 'A' });
    b.watch(song);
    const all = await b.collect(new Date(0));
    expect(all.local).toEqual({ 'modsynth.song.v1': 'newest', 'modsynth.gone.v1': 'x' });
    expect([all.kept.samples.get('smp-a'), all.missed]).toEqual([{ name: 'A' }, ['attached']]);
  });

  it('puts a backup in place, adds its samples, and stops saving the open song', async () => {
    const samples = new Kept(), b = new Backups(() => storage, { samples });
    samples.values.set('smp-old', 1);
    b.watch(song);
    await b.restore({ made: new Date(0), local: { 'modsynth.song.v1': 'restored' }, kept: { samples: new Map([['smp-a', 2]]) } });
    expect([...texts].sort()).toEqual([['another.app', 'its own'], ['modsynth.song.v1', 'restored']]);
    expect([...samples.values.keys(), song.held]).toEqual(['smp-old', 'smp-a', true]);
  });

  it('takes the lists of saved things along among the texts, and puts them back where they are kept', async () => {
    const of = (now: Record<string, string>) => ({ now, unread: false, has: (k: string) => k === 'modsynth.songs.v1', texts() { return this.now; }, async replace(t: Record<string, string>) { this.now = t; } });
    const lists = of({ 'modsynth.songs.v1': '[1]' }), b = new Backups(() => storage, {}, lists);
    expect((await b.collect(new Date(0))).local).toMatchObject({ 'modsynth.songs.v1': '[1]', 'modsynth.gone.v1': 'x' });
    const from = { made: new Date(0), local: { 'modsynth.songs.v1': '[2]', 'modsynth.a.v1': 'y' }, kept: {} };
    await b.restore(from);
    expect([lists.now, [...texts.keys()].sort()]).toEqual([{ 'modsynth.songs.v1': '[2]' }, ['another.app', 'modsynth.a.v1']]);
    lists.now = { 'modsynth.songs.v1': '[1]' };
    room = 10;
    await expect(b.restore({ ...from, local: { ...from.local, 'modsynth.b.v1': 'x'.repeat(50) } })).rejects.toThrow('no room');
    expect(lists.now).toEqual({ 'modsynth.songs.v1': '[1]' });
    lists.unread = true;
    expect((await b.collect(new Date(0))).missed).toEqual(['lists']);
  });

  it('changes nothing when there is no room', async () => {
    const b = new Backups(() => storage, { samples: new Kept() }), was = [...texts].sort();
    b.watch(song);
    room = 10;
    await expect(b.restore({ made: new Date(0), local: { 'modsynth.a.v1': 'y', 'modsynth.song.v1': 'x'.repeat(50) }, kept: {} })).rejects.toThrow('no room');
    expect([[...texts].sort(), song.held]).toEqual([was, false]);
    const full = new Backups(() => storage, { samples: new Kept(false) });
    await expect(full.restore({ made: new Date(0), local: {}, kept: { samples: new Map([['a', 1]]) } })).rejects.toThrow('no room');
    expect([...texts].sort()).toEqual(was);
  });
});
