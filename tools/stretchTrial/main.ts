// A page to judge the stretcher by ear (docs/audio-editing-plan.md, phase 3): some bars of an example song and the user's own files, at
// several speeds, beside the same bars played anew at those tempos. See vite.config.ts here for how to build it.
import { renderSong } from '../../src/audio/offline';
import { bufferOf } from '../../src/audio/zoneSounds';
import type { Song } from '../../src/core/song';
import { evenMap, stretch } from '../../src/core/stretch';
import { neonHarbour } from '../../src/songs/neonHarbour';
import { changed, level, RATE, showTrial, type Sound } from '../trialPage';

const SPEEDS = [0.8, 0.9, 1, 1.1, 1.25];
const CHANGES = SPEEDS.map(speed => (speed === 1 ? 'Original' : `${Math.round(speed * 100)} %`));

/** A sound at another speed. */
const stretched = (b: AudioBuffer, speed: number) => changed(b, x => stretch(x, b.sampleRate, evenMap(b.duration, speed), b.duration / speed));
const row = (source: () => Promise<AudioBuffer>) => ({ name: 'Stretched', make: async (i: number) => (SPEEDS[i] === 1 ? source() : stretched(await source(), SPEEDS[i]).buf) });

/** Four bars of a song, of one track or of all. */
function bars(name: string, about: string, from: number, track?: string): Sound {
  const song = neonHarbour('Trial');
  const at = async (speed: number) => {
    const s: Song = { ...song, bpm: song.bpm * speed, tracks: song.tracks.filter(t => !track || t.name === track) };
    const { channels, rate } = await renderSong(s, { from: from * 4, to: from * 4 + 16, tail: 0 }, { sampleRate: RATE });
    return level(bufferOf(channels, rate));
  };
  let made: Promise<AudioBuffer> | undefined;
  const source = () => made ??= at(1);
  return { name, about, rows: [row(source), { name: 'Played anew', make: i => (SPEEDS[i] === 1 ? source() : at(SPEEDS[i])) }] };
}

showTrial(CHANGES, [
  bars('Drum loop', 'Kick, snare, claps and hi-hats.', 60, 'Drums'),
  bars('Bass line', 'Low notes, where a wrong cut is heard as a wobble.', 32, 'Bass'),
  bars('Voice', 'A synthesizer’s voice, with long notes.', 16, 'Voice'),
  bars('Full mix', 'Drums, bass, lead and chords together: the hardest.', 32),
], { changes: CHANGES, sound: (name, about, buf) => { level(buf); return { name, about, rows: [row(async () => buf)] }; } });
/** For measuring in the page's console. */
Object.assign(window, { trial: { stretched, bars } });
