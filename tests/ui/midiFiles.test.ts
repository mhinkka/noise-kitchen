import { describe, expect, it } from 'vitest';
import { isMidiFile } from '../../src/ui/midiImport/midiFiles';
import { isAudioFile } from '../../src/ui/tracks/audioTakes';

const file = (name: string, type = '') => new File([], name, { type });

describe('files dropped on the tracks', () => {
  it('are MIDI files by name or type, whatever the system calls them, and then not audio', () => {
    for (const f of [file('Oxygene4.mid', 'audio/mid'), file('a.mid', 'audio/midi'), file('a.MID'), file('a.midi', 'audio/x-midi'), file('a.kar', 'audio/x-karaoke'), file('a.rmi', 'audio/mid'), file('a', 'audio/mid')]) {
      expect([isMidiFile(f), isAudioFile(f)], `${f.name} ${f.type}`).toEqual([true, false]);
    }
  });
  it('are audio when a browser may play them', () => {
    for (const f of [file('a.wav', 'audio/wav'), file('a.mp3', 'audio/mpeg'), file('a.flac'), file('midi song.ogg', 'audio/ogg')]) {
      expect([isMidiFile(f), isAudioFile(f)], `${f.name} ${f.type}`).toEqual([false, true]);
    }
  });
});
