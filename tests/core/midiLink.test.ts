// Links that open a MIDI file: which addresses are taken, and what the song is called.
import { describe, expect, it } from 'vitest';
import { midiLink, midiLinkOf, nameOfMidiUrl, withoutMidiLink } from '../../src/core/midiLink';

const PAGE = 'https://example.org/noise-kitchen/';
const link = (file: string, page = PAGE) => midiLinkOf('?midi=' + encodeURIComponent(file), page);
/** The address fetched, or why there is none. */
const of = (file: string, page = PAGE) => { const r = link(file, page); return r && 'url' in r ? r.url : r; };

describe('MIDI links', () => {
  it('take plain http, in its https form on a secure page', () => {
    expect(link('http://example.com/a.mid')).toMatchObject({ upgraded: true });
    expect(String(of('http://example.com/a.mid'))).toBe('https://example.com/a.mid');
    expect(link('http://example.com/a.mid', 'http://localhost:4174/')).toMatchObject({ upgraded: false });
    expect(String(of('http://example.com/a.mid', 'http://localhost:4174/'))).toBe('http://example.com/a.mid');
  });

  it('take a file on a secure address, or on the page’s own site', () => {
    expect(String(of('https://files.example.com/tunes/a.mid'))).toBe('https://files.example.com/tunes/a.mid');
    expect(String(of('songs/b.mid'))).toBe('https://example.org/noise-kitchen/songs/b.mid');
    expect(String(of('/x.mid', 'http://localhost:4174/'))).toBe('http://localhost:4174/x.mid');
    expect(midiLinkOf('?other=1', PAGE)).toBeNull();
  });

  it('refuse anything else', () => {
    for (const bad of ['javascript:alert(1)', 'data:audio/midi;base64,TVRoZA==', 'file:///etc/passwd',
      'blob:https://example.org/1', 'https://user:secret@example.com/a.mid', 'ftp://example.com/a.mid', '', 'https://' + 'a'.repeat(2100)]) {
      expect(of(bad), bad).toHaveProperty('error');
    }
  });

  it('name the song after the file, and leave the address without the link', () => {
    expect(nameOfMidiUrl(new URL('https://e.com/songs/Mountain_King.mid?x=1'))).toBe('Mountain King');
    expect(nameOfMidiUrl(new URL('https://e.com/%E0%A4%A.mid'))).toBe('%E0%A4%A');
    expect(nameOfMidiUrl(new URL('https://e.com/'))).toBe('e.com');
    expect(withoutMidiLink('https://e.com/app/?midi=x&y=2#h')).toBe('/app/?y=2#h');
    expect(midiLink(PAGE, 'https://e.com/a b.mid')).toBe('https://example.org/noise-kitchen/?midi=https%3A%2F%2Fe.com%2Fa+b.mid');
  });
});
