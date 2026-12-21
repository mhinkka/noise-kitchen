// Fetching the MIDI file a link names: what is sent, and the limits on what comes back.
import { describe, expect, it, vi } from 'vitest';
import { MAX_MIDI_BYTES } from '../../src/core/midiFile';
import { fetchMidiSong } from '../../src/ui/midiLinkOpen';
import { midi, off, on, track } from '../midiBytes';

const URL_OF = { url: new URL('https://files.example.com/tunes/Little_Tune.mid'), upgraded: false };
const TUNE = midi(track([0, on(0, 60)], [96, off(0, 60)]));

describe('fetching a linked MIDI file', () => {
  it('sends no cookies or address of the page, and names the song after the file', async () => {
    const fetcher = vi.fn(async () => new Response(TUNE));
    const r = await fetchMidiSong(URL_OF, fetcher as unknown as typeof fetch);
    expect(r).toMatchObject({ name: 'Little Tune', file: { parts: [{ notes: [{ pitch: 60 }] }] } });
    expect(fetcher).toHaveBeenCalledWith(URL_OF.url.href, expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer' }));
  });

  it('refuses what is not a MIDI file, too large, or not there', async () => {
    const answer = (body: BodyInit | null, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;
    expect(await fetchMidiSong(URL_OF, answer('<script>alert(1)</script>'))).toHaveProperty('error');
    expect(await fetchMidiSong(URL_OF, answer(new Uint8Array(MAX_MIDI_BYTES + 1)))).toEqual({ error: 'The MIDI file is larger than 5 MB.' });
    expect(await fetchMidiSong(URL_OF, answer(null, 404))).toEqual({ error: 'The MIDI file could not be fetched (the site answered 404).' });
    const failing = (async () => { throw new TypeError('CORS'); }) as unknown as typeof fetch;
    expect(await fetchMidiSong(URL_OF, failing)).toHaveProperty('error');
    expect((await fetchMidiSong({ ...URL_OF, upgraded: true }, failing) as { error: string }).error).toMatch(/plain http address/);
  });
});
