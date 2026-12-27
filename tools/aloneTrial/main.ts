// The page of the bench: renders the busiest part of each example song, has the app cut out the sounds that stand alone, and compares each with the same
// moment of its track rendered alone. ?part=2/3 takes the second of three parts of the songs, ?beats=64 more of each than 32 beats.
import { renderSong } from '../../src/audio/offline';
import { aloneFound, CLEAR_DRUM, CLEAR_NOTE, cutOut, drumAbove, type AloneSound } from '../../src/core/analysis/aloneHeard';
import { drumsIn } from '../../src/core/analysis/drumsHeard';
import { musicCourse } from '../../src/core/analysis/course';
import { likeness, soundPrint } from '../../src/core/analysis/likeness';
import { heardIn } from '../../src/core/analysis/musicHeard';
import { bassPart, drumPart } from '../../src/core/analysis/partsHeard';
import { pitchText } from '../../src/core/analysis/scale';
import { oneChannel } from '../../src/core/analysis/spectrogram';
import { playsDrums } from '../../src/core/songPlayback';
import type { Song } from '../../src/core/song';
import { EXAMPLE_SONGS } from '../../src/songs';
import { IS_BASS, IS_KICK, truthOf } from '../heardTrial/bench';

const RATE = 44100, NAMES: Record<number, string> = { 36: 'kick', 38: 'snare', 42: 'closed hi-hat', 46: 'open hi-hat' };
const BEATS = Number(new URLSearchParams(location.search).get('beats')) || 32;
const table = document.querySelector('tbody')!, ctx = new AudioContext({ sampleRate: RATE }), [part, parts] = (new URLSearchParams(location.search).get('part') ?? '1/1').split('/').map(Number);
const cell = (tr: HTMLTableRowElement, text: string, right = true) => { const td = tr.insertCell(); td.textContent = text; if (!right) td.className = 'no'; return td; };
function play(channels: readonly Float32Array[]) {
  const b = ctx.createBuffer(channels.length, channels[0].length, RATE), s = ctx.createBufferSource();
  channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  s.buffer = b; s.connect(ctx.destination); void ctx.resume(); s.start();
}
const all: { drum: boolean; clear: boolean; alike: number }[] = [];
for (const { name, make } of EXAMPLE_SONGS.filter((_, i) => i % parts === part - 1)) {
  const song = make(), { from, to: end, drums: hasDrums, bass: hasBass } = truthOf(name, song);
  if (!Object.keys(hasDrums).length && !hasBass.length) continue;
  const to = Math.min(end, from + BEATS), render = async (s: Song) => { const b = await renderSong(s, { from, to, tail: 0 }, { sampleRate: RATE }); return Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)); };
  const only = (f: (t: Song['tracks'][number]) => boolean) => ({ ...song, tracks: song.tracks.map(t => (f(t) || t.isGroup ? t : { ...t, mute: true, solo: false })) });
  const mix = await render(song), x = oneChannel(mix), heard = heardIn(musicCourse(x, RATE)), beat = heard.ways[0]?.beat;
  if (!beat) continue;
  const drums = drumPart(drumsIn(x, RATE), beat).notes, bass = bassPart(heard.course, beat).notes, { sounds } = aloneFound({ alone: true, channels: mix, rate: RATE, drums, lines: [bass] });
  const isDrum = (t: Song['tracks'][number]) => playsDrums(t.instrument) || IS_KICK.test(t.name ?? '');
  const shown = async (own: readonly AloneSound[], drum: boolean) => {
    if (!own.length) return;
    const by = await render(only(t => (drum ? isDrum(t) : IS_BASS.test(t.name ?? ''))));
    for (const { pitch, moments } of own) for (const m of moments.slice(0, 1)) {
      const end = m.loop?.to ?? m.channels[0].length, real = cutOut(by, RATE, m.at, end / RATE, drum ? drumAbove(pitch) : undefined).channels, to = soundPrint(oneChannel(real), RATE), of = soundPrint(oneChannel(m.channels).slice(0, end), RATE), like = to && of ? likeness(to, of) : null;
      const clear = m.clear >= (drum ? CLEAR_DRUM : CLEAR_NOTE), tr = table.insertRow();
      all.push({ drum, clear, alike: like?.score ?? 0 });
      cell(tr, name); cell(tr, drum ? NAMES[pitch] : `bass ${pitchText(pitch)}`); cell(tr, m.at.toFixed(2)); cell(tr, m.clear.toFixed(1), clear); cell(tr, String(like?.score ?? 'silent'), (like?.score ?? 0) >= 70); cell(tr, m.loop ? `${((m.loop.to - m.loop.from) / RATE).toFixed(2)} s of ${(end / RATE).toFixed(2)}` : 'none');
      const td = cell(tr, '');
      for (const [text, sound] of [['Cut out', m.channels], ['Alone', real]] as const) { const b = document.createElement('button'); b.textContent = text; b.onclick = () => play(sound); td.append(b); }
    }
  };
  if (Object.keys(hasDrums).length) await shown(sounds.drums, true);
  if (hasBass.length) await shown(sounds.lines[0], false);
}
const mean = (some: typeof all) => (some.length ? `${Math.round(some.reduce((v, a) => v + a.alike, 0) / some.length)} of ${some.length}` : '–');
document.getElementById('sum')!.textContent = [true, false].map(d => { const own = all.filter(a => a.drum === d); return `${d ? 'Drums' : 'Bass'}: alike ${mean(own.filter(a => a.clear))} that are clear, ${mean(own.filter(a => !a.clear))} that are not`; }).join('. ');
