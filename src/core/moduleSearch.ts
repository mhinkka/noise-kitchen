// Finds modules by what a user types: a module name ("vcf"), what it is ("filter"), or what it does
// ("reverb", "drum", "microphone"), so the Add module panel works without knowing the jargon first.
import { getSpec, moduleOrder, modulesVersion } from '../modules';
import type { ModType } from './types';

/** Lower case, without accents, and with every run of other characters turned into one space. */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** norm() without spaces, so "seq8" finds "SEQ-8" and "s h" finds "S&H". */
const compact = (s: string) => norm(s).replace(/ /g, '');

/**
 * Everyday words for modules whose names and help do not already use them, counted like the full
 * name: what a beginner might type before learning the synth terms.
 */
const TAGS: Partial<Record<ModType, string>> = {
  audio: 'speakers output sound record recording recorder mp3 wav volume',
  trigs: 'beat drum machine pattern rhythm grid',
  seq: 'melody pattern', seq3: 'melody pattern', turing: 'random melody generative',
  keys: 'piano play notes', midicv: 'piano controller', trackin: 'song notes timeline daw sync tempo transport', scenes: 'snapshot memory preset morph crossfade recall store', input: 'microphone mic line voice guitar',
  vco: 'tone sound synth', macro: 'tone sound', wave: 'wavetable tone sound synth morph', noise: 'white pink hiss', plate: 'reverb space hall', room: 'reverb space hall church studio ambience reflections', vocoder: 'robot voice talk speech sing talkbox',
  newrow: 'line break wrap layout arrange space', indent: 'spacer gap blank margin indentation layout arrange', note: 'text label comment instructions sticky write words title markdown',
  split: 'polyphonic voices chord separate demultiplex strum', merge: 'polyphonic voices chord join combine strum',
  xfade: 'crossfade crossfader blend morph pan panner stereo', gate: 'late longer shorter length trigger swing strum hold time', pitch: 'pitch shifter transpose harmony harmonizer octave octaver shimmer detune tune',
  delay: 'echo', ddl: 'echo', looper: 'loop record', grain: 'texture cloud freeze',
  scope: 'oscilloscope display waveform', spectrum: 'analyser analyzer spectrogram frequencies harmonics display', mix: 'volume sum', mix8: 'volume stereo pan', vca: 'volume loudness',
  kick: 'bass drum', kit: 'drum machine percussion gm cymbal tom', hat: 'hihat cymbal', chorus: 'flanger phaser', fold: 'distortion bitcrusher',
};

/** The searchable text of one module type. */
interface Entry { type: ModType; name: string; full: string[]; text: string[] }

let index: Entry[] | null = null, indexVersion = -1;
/** Builds the index on first use: names, full names, and the words of the help text. */
function entries(): Entry[] {
  if (indexVersion !== modulesVersion()) { index = null; indexVersion = modulesVersion(); } // modules were registered or removed
  index ??= moduleOrder().map(type => {
    const { def, doc } = getSpec(type);
    const text = [doc.about, ...def.params.map(p => p.label), ...(doc.usage ?? [])].join(' ');
    return { type, name: compact(def.name), full: norm(def.full + ' ' + (TAGS[type] ?? '')).split(' '), text: norm(text).split(' ') };
  });
  return index;
}

/**
 * How well one typed word fits a module: 0 for not at all. Name matches count most, then the full
 * name, then the help text. Words under three letters only match names, so "a" finds nothing in prose.
 */
function score(e: Entry, word: string): number {
  if (e.name === word) return 100;
  if (e.name.startsWith(word)) return 60;
  if (e.full.some(w => w.startsWith(word))) return 40;
  if (word.length < 3) return 0;
  if (e.name.includes(word)) return 30;
  if (e.text.some(w => w.startsWith(word))) return 10;
  return 0;
}

/**
 * The module types matching a query, best first. Every word of the query has to match somewhere;
 * modules with equal scores keep the Add module panel's order.
 */
export function searchModules(query: string): ModType[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  // The whole query without spaces as a name too, so "seq 8" and "mix 8" find their modules first
  const whole = compact(query);
  return entries()
    .map((e, i) => {
      const per = words.map(w => score(e, w));
      const total = per.every(s => s > 0) ? per.reduce((a, b) => a + b, 0) : e.name.startsWith(whole) ? 60 : 0;
      return { type: e.type, total, i };
    })
    .filter(r => r.total > 0)
    .sort((a, b) => b.total - a.total || a.i - b.i)
    .map(r => r.type);
}
