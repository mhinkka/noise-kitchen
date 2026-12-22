// The transport plays the recordings of audio clips at the right time, and stops them with the song.
import { beforeEach, describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import { Transport } from '../../src/audio/transport';
import { putClip, setTempo, songEnginePatch, songFromPatch, updateTrack, type Clip, type Song } from '../../src/core/song';

const take = (start: number, length: number): Clip => ({ id: 'rec', kind: 'audio', start, length, notes: [], audio: { sample: 'smp-voice', at: 0, secs: 10 } });

describe('audio clips on the transport', () => {
  let now: number, log: string[], transport: Transport;
  const at = (t: number) => t.toFixed(2);
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) transport.advance(now); };
  const song = (clip = take(2, 4)): Song => { const s = setTempo(songFromPatch(voicePatch()), 60); return putClip(s, s.tracks[0].id, clip); };
  const load = (s: Song) => transport.setSong(s, songEnginePatch(s));

  beforeEach(() => {
    now = 0;
    log = [];
    transport = new Transport({
      now: () => now, receiver: () => undefined,
      audio: { play: (_track, p, when, until) => void log.push(`play ${at(p.offset)} ${at(when)}-${at(until)}`), stopAll: t => void log.push(`stop ${at(t)}`) },
    });
  });

  it('plays a recording from its clip’s start until its end', () => {
    load(song());
    transport.play();
    run(4);
    expect(log.filter(l => l.startsWith('play'))).toEqual(['play 0.00 2.05-6.05']);
  });

  it('starts in the middle when the song starts inside the clip, and stops when the song stops', () => {
    load(song());
    transport.seek(3);
    transport.play();
    run(1);
    transport.stop();
    expect(log.filter(l => !l.startsWith('stop 0.0'))).toEqual(['play 1.00 0.05-3.05', 'stop 1.10']); // after what was scheduled, as notes
  });

  it('plays one fitted to the tempo again when the tempo changes or its sound is ready, and leaves others playing', () => {
    const fitted = (s: Song): Song => putClip(s, s.tracks[0].id, { ...take(0, 8), audio: { sample: 'smp-voice', at: 0, secs: 10, bpm: 60 } });
    const plays = () => log.filter(l => l.startsWith('play')).length;
    for (const [s, more] of [[fitted(song()), 1], [song(take(0, 8)), 0]] as const) {
      transport.stop();
      transport.seek(0);
      load(s);
      transport.play();
      run(now + 1);
      const before = plays();
      load(setTempo(s, 90));
      expect(plays()).toBe(before + more);
      transport.recordingsChanged();
      expect(plays()).toBe(before + more + 1);
    }
  });

  it('plays nothing for a track that is switched off', () => {
    const s = song();
    load(updateTrack(s, s.tracks[0].id, t => ({ ...t, off: true })));
    transport.play();
    run(4);
    expect(log.filter(l => l.startsWith('play'))).toEqual([]);
  });

  it('plays again from where the song is when the clip is moved while it plays', () => {
    const s = song(take(0, 8));
    load(s);
    transport.play();
    run(2);
    log = [];
    load(putClip(s, s.tracks[0].id, { ...take(0, 8), start: 1, length: 7 }));
    expect(log[0]).toMatch(/^stop /);
    expect(log[1]).toMatch(/^play 0\.9/); // a little under a beat into the recording, as it now starts a beat later
  });
});
