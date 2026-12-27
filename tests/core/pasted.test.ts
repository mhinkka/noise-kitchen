// What is copied, as text and back.
import { describe, expect, it } from 'vitest';
import { makeClip as copyModules } from '../../src/core/clipboard';
import guide from '../../README.md?raw';
import { describeInstrument, describeSong } from '../../src/core/ai/songReader';
import { NOTHING, readable, readPasted, readPastedText, samplesOfThing, textOfCopy, throughSong, type Thing } from '../../src/core/pasted';
import { makeModule } from '../../src/core/patch';
import { partsNeeded, withParts } from '../../src/core/sampleParts';
import { makeClip, putClip, songFromPatch, type Clip } from '../../src/core/song';
import { shareUrl, songUrl } from '../../src/core/shareLink';
import { fromFile, toFile } from '../../src/ui/library';
import { songFromFile, songToFile } from '../../src/ui/songLibrary';
import { copyOfClips, copyTrack } from '../../src/core/trackCopy';
import { voicePatch } from '../fixtures';

const take: Clip = { ...makeClip(40, 4), id: 'take', kind: 'audio', audio: { sample: 'smp-voice', at: -20, secs: 120 } };
const patch = voicePatch(), sampler = { ...makeModule('sampler', 'smp'), sample: 'smp-hit' };
const bare = songFromPatch({ ...patch, modules: [...patch.modules, sampler], name: 'Lead' }), id = bare.tracks[0].id, song = putClip(putClip(bare, id, makeClip(2, 4)), id, take);
const things: [string, Thing][] = [
  ['modules', { kind: 'modules', clip: copyModules(song.tracks[0].instrument, ['vcf', 'vca', 'smp']) }],
  ['track', copyTrack(song, id)!],
  ['clips', copyOfClips(song, song.tracks[0].clips.map(c => c.id))!],
  ['song', { kind: 'song', song: { ...song, name: 'Dawn' } }],
  ['instrument', { kind: 'instrument', name: 'Lead', patch: song.tracks[0].instrument }],
];
const thingOf = (text: string) => { const x = readPasted(text); if ('error' in x) throw new Error(x.error); return x; };

describe('what is copied', () => {
  it.each(things)('comes back from its text: %s', (kind, thing) => {
    const back = thingOf(textOfCopy(thing, 'copy-1', { x: 1 }));
    expect([back.thing.kind, back.copy, back.samples]).toEqual([kind, 'copy-1', { x: 1 }]);
    // Once more is the same, so nothing is lost or added
    expect(thingOf(textOfCopy(back.thing, 'copy-1')).thing).toEqual(back.thing);
    expect(samplesOfThing(back.thing).sort()).toEqual(samplesOfThing(thing).sort());
  });

  it('names the samples it plays', () => {
    expect(things.map(([, t]) => samplesOfThing(t).sort())).toEqual([['smp-hit'], ['smp-hit', 'smp-voice'], ['smp-voice'], ['smp-hit', 'smp-voice'], ['smp-hit']]);
  });

  it('is the file of a song or an instrument, and those files can be pasted, also old ones and a bare patch', async () => {
    const [, , , [, whole], [, inst]] = things, own = song.tracks[0].instrument;
    expect(songFromFile(textOfCopy(whole, 'c'))).toMatchObject({ song: { name: 'Dawn' } });
    expect(fromFile(textOfCopy(inst, 'c'))).toMatchObject({ name: 'Lead' });
    expect(thingOf(await songToFile(song)).thing.kind).toBe('song');
    const now = await toFile('Lead', own);
    expect(JSON.parse(now).format).toBe('noise-kitchen-instrument');
    for (const text of [now, now.replace('noise-kitchen-instrument', 'modsynth-instrument'), JSON.stringify(own)]) {
      expect(thingOf(text).thing).toMatchObject({ kind: 'instrument' });
      expect(fromFile(text)?.patch.modules).toHaveLength(own.modules.length);
    }
  });

  it('can be a share link, by itself or in a message', async () => {
    const kind = async (text: string) => { const x = await readPastedText(text); return 'error' in x ? x.error : x.thing.kind; };
    const link = await songUrl(song, 'https://example.org/kitchen/');
    expect(await kind(link)).toBe('song');
    expect(await kind(`Listen to this: ${link}\nIt is new.`)).toBe('song');
    expect(await kind(await shareUrl(patch, 'Lead', 'http://localhost:4174/'))).toBe('instrument');
    expect(await kind(link.slice(0, 120))).toMatch(/damaged/);
    expect(await kind('https://example.org/#part')).toBe(NOTHING);
    expect(await kind(textOfCopy(things[0][1], 'c'))).toBe('modules');
  });

  it('is told apart from other texts, damaged ones and those of a newer version', () => {
    const error = (text: string) => { const x = readPasted(text); return 'error' in x ? x.error : ''; };
    for (const text of ['', 'hello', '{', '{"a":1}', '[1]', 'null']) expect(error(text)).toBe(NOTHING);
    const text = textOfCopy(things[0][1], 'c');
    expect(error(text.replace('"version":1', '"version":2'))).toMatch(/newer/);
    expect(error(JSON.stringify({ format: 'noise-kitchen-track', version: 1, copied: { kind: 'clips', rows: [[makeClip(0, 1)]] } }))).toMatch(/damaged/);
    expect(error(JSON.stringify({ format: 'noise-kitchen-copied-modules', version: 1, copied: { kind: 'modules', clip: { modules: 'x' } } }))).toMatch(/damaged/);
    expect(error('{"format":"noise-kitchen-song","version":1}')).toMatch(/damaged/);
    expect(error(textOfCopy(things[3][1], 'c').slice(0, 500))).toMatch(/cut short/);
    expect(error('{"format":"noise-kitchen-modules"}')).toMatch(/library/);
  });

  it('can be read by the assistant, as a song or an instrument', () => {
    const kinds = things.map(([, t]) => { const x = readable(t); return x.kind === 'song' ? describeSong(x.song).tracks : describeInstrument(x.patch).modules; });
    expect(kinds.map(k => (k as unknown[]).length)).toEqual([3, 1, 1, 1, song.tracks[0].instrument.modules.length]);
  });

  it('is as the user guide says, from which the assistant knows it', () => {
    const part = guide.slice(guide.indexOf('## Formats of what is copied')), example = readPasted(/```json\s([^`]+)```/.exec(part)![1]);
    expect(example).toMatchObject({ thing: { kind: 'clips', rows: [[{ kind: 'notes', notes: [{ pitch: 60, vel: 0.8 }] }]] } });
    for (const [, t] of things) expect(part).toContain(`\`${JSON.parse(textOfCopy(t, 'c')).format}\``);
  });

  it('can play parts of its recordings, as a song file does', () => {
    for (const [, thing] of things.slice(1)) {
      if (thing.kind === 'modules' || thing.kind === 'instrument') continue;
      const out = throughSong(thing, song, s => withParts(s, new Map([...partsNeeded(s)].map(([k, parts]) => [k, parts.map((p, i) => ({ ...p, id: `${k}-${i}` }))]))));
      expect(samplesOfThing(out)).toContain('smp-voice-0');
      expect(samplesOfThing(out)).not.toContain('smp-voice');
      expect(out.kind).toBe(thing.kind);
    }
  });
});
