// What a sound file's own bytes tell, and where a song uses a sample.
import { describe, expect, it } from 'vitest';
import { sampleUses, usedText } from '../../src/core/sampleUse';
import { makeClip, putClip, songFromPatch } from '../../src/core/song';
import { soundFileFacts } from '../../src/core/soundFile';
import { voicePatch } from '../fixtures';

/** Bytes from texts and numbers, filled up to a length. */
const bytes = (parts: (string | number[])[], length = 64) => {
  const all = parts.flatMap(p => (typeof p === 'string' ? [...p].map(c => c.charCodeAt(0)) : p));
  return Uint8Array.from({ length: Math.max(length, all.length) }, (_, i) => all[i] ?? 0).buffer;
};
const le = (n: number, size: number) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
const fmt = ['fmt ', le(16, 4), le(1, 2), le(2, 2), le(44100, 4), le(176400, 4), le(4, 2), le(24, 2)];

describe('the facts of a sound file', () => {
  it('are read from WAV, also behind another chunk', () => {
    const facts = { format: 'WAV', rate: 44100, channels: 2, bits: 24 };
    expect(soundFileFacts(bytes(['RIFF', le(0, 4), 'WAVE', ...fmt]))).toEqual(facts);
    expect(soundFileFacts(bytes(['RIFF', le(0, 4), 'WAVE', 'LIST', le(3, 4), 'abc', [0], ...fmt]))).toEqual(facts);
    expect(soundFileFacts(bytes(['RIFF', le(0, 4), 'WAVE', 'fmt']))).toEqual({ format: 'WAV' });
  });
  it('are read from FLAC, OGG and MP3', () => {
    const x = ((48000 << 12) | (1 << 9) | (15 << 4)) >>> 0;
    expect(soundFileFacts(bytes(['fLaC', Array(14).fill(0), le(x, 4).reverse()]))).toEqual({ format: 'FLAC', rate: 48000, channels: 2, bits: 16 });
    expect(soundFileFacts(bytes(['OggS', Array(24).fill(0), [1], 'vorbis', le(0, 4), [1], le(22050, 4)]))).toEqual({ format: 'OGG Vorbis', rate: 22050, channels: 1 });
    expect(soundFileFacts(bytes(['OggS', Array(24).fill(0), 'OpusHead', [1, 2]]))).toEqual({ format: 'Opus', channels: 2 });
    const frame = [0xff, 0xfb, 0x90, 0xc0]; // 44.1 kHz, mono
    expect(soundFileFacts(bytes([frame]))).toEqual({ format: 'MP3', rate: 44100, channels: 1 });
    expect(soundFileFacts(bytes(['ID3', [3, 0, 0, 0, 0, 0, 5], [1, 2, 3, 4, 5], frame]))).toEqual({ format: 'MP3', rate: 44100, channels: 1 });
  });
  it('are nothing for what is no sound file', () => {
    expect(soundFileFacts(bytes(['hello there, this is text']))).toBeUndefined();
    expect(soundFileFacts(new ArrayBuffer(3))).toBeUndefined();
  });
});

it('tells where a song uses a sample', () => {
  const p = voicePatch(), s = songFromPatch({ ...p, name: 'Voice', modules: [...p.modules, { id: 'sam', type: 'sampler', params: {}, sample: 'smp-a' }] }), id = s.tracks[0].id;
  const clip = (start: number) => ({ ...makeClip(start, 2), kind: 'audio' as const, audio: { sample: 'smp-a', at: 0, secs: 1 } });
  const uses = sampleUses(putClip(putClip(s, id, clip(0)), id, clip(4)), 'smp-a');
  expect(uses.map(usedText)).toEqual([`${uses[0].track}: 2 clips and its instrument`]);
  expect(sampleUses(s, 'smp-b')).toEqual([]);
});
