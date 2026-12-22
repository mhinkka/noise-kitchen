// What the bytes of a sound file say about it: its format, and the sample rate, channels and bits it was made with. Browsers do not tell these:
// they turn every file to the rate the app runs at as they decode it. Only the beginning of the file is read. Pure rules.

/** What is known of a sound file. */
export interface SoundFileFacts { format: string; rate?: number; channels?: number; bits?: number }

const MP3_RATES = [44100, 48000, 32000];

/** The facts of a WAV file, from its “fmt ” chunk. */
function wavFacts(v: DataView, text: (at: number, n: number) => string): SoundFileFacts {
  for (let at = 12; at + 24 <= v.byteLength; at += 8 + v.getUint32(at + 4, true) + (v.getUint32(at + 4, true) % 2)) {
    if (text(at, 4) === 'fmt ') return { format: 'WAV', channels: v.getUint16(at + 10, true), rate: v.getUint32(at + 12, true), bits: v.getUint16(at + 22, true) };
  }
  return { format: 'WAV' };
}

/** The facts of an MP3 file, from its first frame, which may come after a tag; undefined if there is none where it should be. */
function mp3Facts(v: DataView, tagged: boolean): SoundFileFacts | undefined {
  // The size of the tag is written in four bytes of seven bits
  const at = tagged ? 10 + [6, 7, 8, 9].reduce((n, i) => n * 128 + (v.getUint8(i) & 127), 0) : 0;
  if (at + 4 > v.byteLength) return tagged ? { format: 'MP3' } : undefined;
  const h = v.getUint32(at), version = (h >>> 19) & 3, layer = (h >>> 17) & 3, rate = MP3_RATES[(h >>> 10) & 3];
  if (h >>> 21 !== 0x7ff || version === 1 || layer !== 1 || !rate) return tagged ? { format: 'MP3' } : undefined;
  return { format: 'MP3', rate: rate / { 3: 1, 2: 2, 0: 4 }[version as 0 | 2 | 3], channels: ((h >>> 6) & 3) === 3 ? 1 : 2 };
}

/** What a sound file's bytes say of it; undefined for a format not known here. */
export function soundFileFacts(bytes: ArrayBuffer): SoundFileFacts | undefined {
  const v = new DataView(bytes);
  if (v.byteLength < 12) return undefined;
  const text = (at: number, n: number) => (at + n > v.byteLength ? '' : String.fromCharCode(...new Uint8Array(bytes, at, n)));
  const start = text(0, 4);
  if (start === 'RIFF' && text(8, 4) === 'WAVE') return wavFacts(v, text);
  if (start === 'fLaC' && v.byteLength >= 26) {
    // The rate has 20 bits, the channels 3 and the bits 5, one after the other
    const x = v.getUint32(18);
    return { format: 'FLAC', rate: x >>> 12, channels: ((x >>> 9) & 7) + 1, bits: ((x >>> 4) & 31) + 1 };
  }
  if (start === 'OggS') {
    if (text(28, 8) === 'OpusHead') return { format: 'Opus', channels: v.getUint8(37) };
    if (text(29, 6) === 'vorbis' && v.byteLength >= 44) return { format: 'OGG Vorbis', channels: v.getUint8(39), rate: v.getUint32(40, true) };
    return { format: 'OGG' };
  }
  if (start === 'FORM') return { format: 'AIFF' };
  if (text(4, 4) === 'ftyp') return { format: 'M4A' };
  if (v.getUint32(0) === 0x1a45dfa3) return { format: 'WebM' };
  return mp3Facts(v, text(0, 3) === 'ID3');
}
