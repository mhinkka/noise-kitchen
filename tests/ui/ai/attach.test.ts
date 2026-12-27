import { describe, expect, it, vi } from 'vitest';
import { MAX_BINARY, MAX_FILES, type Attached } from '../../../src/core/ai/attachments';
import { textOfCopy } from '../../../src/core/pasted';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch } from '../../../src/core/song';
import { attach, copiedFile, looksCopied, readContent } from '../../../src/ui/ai/attach';
import { AttachmentStore, type FileKeeper } from '../../../src/ui/ai/attachmentStore';
import { DraftStore } from '../../../src/ui/ai/draft';
import { modBytes, WAVE, xmBytes } from '../../trackerBytes';
import { midi, off, on, track } from '../../midiBytes';

/** A place to keep files, in memory. */
function keeper(kept = new Map<string, unknown>()) {
  const k: FileKeeper = {
    all: async () => new Map(kept), put: async (n, v) => { kept.set(n, structuredClone(v)); },
    forget: async ns => { ns.forEach(n => kept.delete(n)); }, clear: async () => { kept.clear(); },
  };
  return { k, kept };
}
const file = (name: string, content: BlobPart, type = '') => new File([content], name, { type });
const patch = { name: 'Lead', modules: [makeModule('vco', 'vco1')], cables: [] };

describe('attaching files', () => {
  it('tells songs, instruments, MIDI files and texts by what is in them', async () => {
    const kind = async (f: File) => { const c = await readContent(f); return 'error' in c ? c.error : c.kind; };
    expect(await kind(file('a.json', JSON.stringify({ format: 'noise-kitchen-song', version: 1, song: songFromPatch(patch) })))).toBe('song');
    expect(await kind(file('b.json', JSON.stringify({ format: 'modsynth-instrument', version: 2, name: 'Lead', patch })))).toBe('instrument');
    expect(await kind(file('c.json', '{"other": 1}'))).toBe('text');
    const copied = textOfCopy({ kind: 'track', track: songFromPatch(patch).tracks[0] }, 'copy-1');
    expect(await kind(await copiedFile(copied))).toBe('song');
    expect(await kind(await copiedFile(textOfCopy({ kind: 'modules', clip: { ...patch, inputs: [] } }, 'copy-1')))).toBe('instrument');
    expect([copied, '{"a": 1}', 'What is a "noise-kitchen-song"?', 'See https://example.org/#top'].map(looksCopied)).toEqual([true, false, false, false]);
    // Windows calls MIDI files audio
    expect(await kind(file('d.mid', midi(track([0, on(0, 60)], [96, off(0, 60)])), 'audio/mid'))).toBe('midi');
    // Tracker files too, by some; and not all are named as such
    const tune = { samples: [WAVE], patterns: [{ 0: { 0: [60, 1] as const } }] };
    expect(await kind(file('d.mod', modBytes(tune), 'audio/x-mod'))).toBe('tracker');
    expect(await kind(file('d.dat', xmBytes({ patterns: [{ 0: { 0: [60, 1] } }] })))).toBe('tracker');
    expect(await kind(file('go.mod', 'module example.com/x'))).toBe('text');
    expect(await kind(file('d.xm', xmBytes({})))).toMatch(/plays no notes/);
    expect(await readContent(file('e.txt', new Uint8Array([0x70, 0xe4, 0xe4])))).toEqual({ kind: 'text', text: 'pää' });
  });

  it('says why a file cannot be taken', async () => {
    const why = async (f: File) => (await readContent(f) as { error: string }).error;
    expect(await why(file('a.mp3', 'x', 'audio/mpeg'))).toMatch(/cannot hear/);
    expect(await why(file('a.bin', new Uint8Array([1, 0, 200])))).toMatch(/not a kind of file/);
    expect(await why(file('a.txt', ' '))).toMatch(/empty/);
    expect(await why(file('a.mid', 'no'))).toBeTruthy();
  });

  it('takes a picture made smaller, and a PDF file as it is, where they can be sent', async () => {
    const small = { kind: 'picture' as const, type: 'image/webp' as const, data: 'AAAA' }, both = { pictures: true, pdf: true }, plan = { pictures: false, pdf: false };
    const png = file('a.png', 'x', 'image/png'), pdf = file('a.pdf', '%PDF-1.7 x', 'application/pdf');
    expect(await readContent(png, both, async () => small)).toEqual(small);
    expect(await readContent(pdf, both)).toEqual({ kind: 'pdf', data: btoa('%PDF-1.7 x') });
    const why = async (f: File, takes = both) => (await readContent(f, takes, async () => { throw new Error('broken'); }) as { error: string }).error;
    expect([await why(png), await why(png, plan), await why(pdf, plan)]).toEqual([expect.stringMatching(/cannot read that picture/), expect.stringMatching(/cannot be sent/), expect.stringMatching(/API key/)]);
    expect([await why(file('a.pdf', 'text')), await why(file('a.pdf', '%PDF-1.7 /Encrypt'))]).toEqual([expect.stringMatching(/not a PDF/), expect.stringMatching(/protected/)]);
    expect(await readContent(file('a.svg', '<svg/>', 'image/svg+xml'))).toMatchObject({ kind: 'text' });
  });

  it('refuses more pictures than a request can hold', async () => {
    const d = new DraftStore(), store = new AttachmentStore(keeper().k);
    store.add([{ kind: 'pdf', name: 'a.pdf', tag: 'aa', data: 'A'.repeat(MAX_BINARY) }]);
    await attach([file('b.png', 'x', 'image/png'), file('c.txt', 'c')], d, store, { picture: async () => ({ kind: 'picture', type: 'image/webp', data: 'AAAA' }) });
    expect(d.files.map(f => f.name)).toEqual(['c.txt']);
    expect(d.problem).toMatch(/Clear it/);
  });

  it('gives each file a name of its own, takes only so many, and says what was left out', async () => {
    const d = new DraftStore(), store = new AttachmentStore(keeper().k);
    store.add([{ kind: 'text', name: 'a.txt', tag: 'aa', text: 'old' }]);
    await attach([file('a.txt', 'new'), file('b.mp3', 'x', 'audio/mpeg'), ...Array.from({ length: MAX_FILES }, () => file('c.txt', 'c'))], d, store);
    expect(d.files.map(f => f.name)).toEqual(['a.txt (2)', 'c.txt', 'c.txt (2)', 'c.txt (3)', 'c.txt (4)']);
    expect(d.problem.split('\n')).toHaveLength(2);
    d.set('Use these');
    expect(d.take()).toMatchObject({ text: 'Use these', files: { length: MAX_FILES } });
    expect([d.text, d.files.length, d.problem]).toEqual(['', 0, '']);
  });
});

describe('the files kept', () => {
  const a: Attached = { kind: 'text', name: 'Notes.txt', tag: 'aa', text: 'A' }, b: Attached = { ...a, name: 'b.txt' };

  it('are there again after a reload, and forgotten with the conversation that named them', async () => {
    const { k, kept } = keeper(), store = new AttachmentStore(k);
    store.add([a, b]);
    const again = new AttachmentStore(k);
    expect(again.get('b.txt')).toBeUndefined();
    await again.ready();
    expect(again.get('notes.TXT')).toEqual(a);
    await again.keepOnly(new Set(['b.txt']));
    expect([again.names, [...kept.keys()]]).toEqual([['b.txt'], ['b.txt']]);
    again.clear();
    expect([again.names, kept.size]).toEqual([[], 0]);
  });

  it('are in memory where the browser keeps nothing', async () => {
    const no = vi.fn(async () => { throw new Error('no storage'); }), store = new AttachmentStore({ all: no, put: no, forget: no, clear: no });
    store.add([a]);
    await store.ready();
    expect(store.get('Notes.txt')).toEqual(a);
  });
});
