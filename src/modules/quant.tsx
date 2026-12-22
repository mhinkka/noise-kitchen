// QUANT: rounds a 1 V/oct pitch voltage to the nearest of the notes switched on, so any voltage plays in tune.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { SongNotes, type NotePlan } from '../audio/songNotes';
import { NOTE_NAMES, param, port, toggle } from '../core/params';
import { SCALES } from '../core/scales';
import type { NoteSource } from '../core/songNotes';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob, changedModule } from '../core/undoLabels';

const NOTE_IDS = NOTE_NAMES.map((_, i) => i);
const BLACK = new Set([1, 3, 6, 8, 10]);
/** Left edge of each black key, as a share of the keyboard width. */
const BLACK_LEFT: Record<number, number> = { 1: 0.095, 3: 0.24, 6: 0.523, 8: 0.666, 10: 0.81 };
/** Scales for the quick-pick buttons: name and the notes in it. */
const QUICK: [string, readonly number[]][] = [
  ['Chrom', NOTE_IDS], ['Major', SCALES.major.notes], ['Minor', SCALES.minor.notes], ['Penta', SCALES.minorpenta.notes],
];
/** Input and output range, in volts: the shaper works on ±RANGE. */
const RANGE = 10;
/** Points in the quantizing curve: about 3000 per volt, so a step is sharp to a third of a millivolt. */
const CURVE_SIZE = 65537;

/** Where the notes come from, by the value of the Song knob: the keys on the panel, the song's chords or its key. */
const SOURCES: readonly (NoteSource | undefined)[] = [undefined, 'chords', 'key'];
const SOURCE_NAMES = ['Off', 'Chords', 'Key'];

/** A staircase and the gain that lets it through. */
interface Stairs { shaper: WaveShaperNode; gate: GainNode }

/**
 * Quantizer audio: a WaveShaper whose curve is a staircase of the enabled notes, so each sample is
 * quantized at audio rate. A curve cannot change at a set time, so for a chord to come a second staircase
 * is made ready, and the two change places at the very moment. Public so the panel can light the notes.
 */
export class QuantAudio extends AudioModule {
  private readonly pre: GainNode;
  private readonly post: GainNode;
  private readonly offset: ConstantSourceNode;
  private readonly meter: AnalyserNode;
  private readonly probe = new Float32Array(1);
  private readonly song = new SongNotes(() => this.host.song);
  /** The staircase heard, and the one for the next chord, made once it is needed. */
  private live: Stairs;
  private spare?: Stairs;
  /** The notes of the staircase heard. */
  private notes: readonly number[] = [];
  /** The change that is scheduled, if any. */
  private coming?: { t: number; notes: readonly number[] };

  /** Builds input → (plus Offset) → staircase → output. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.pre = this.gain(1 / RANGE);
    this.offset = this.constant(this.params.offset);
    this.input('in').connect(this.pre);
    this.offset.connect(this.pre);
    this.post = this.gain(RANGE);
    this.live = this.stairs(1);
    this.output('out', this.post);
    this.meter = this.analyser(this.post, 32);
    this.notes = this.ownNotes();
    this.live.shaper.curve = staircase(this.notes);
  }

  /** The note now coming out (0 = C … 11 = B), or −1 while nothing is patched into In. */
  note() {
    if (!this.isPatched('in')) return -1;
    this.meter.getFloatTimeDomainData(this.probe);
    return ((Math.round(this.probe[0] * 12) % 12) + 12) % 12;
  }

  /** The notes let through now: those of the panel's keys, or of the song. */
  allowed() { return this.notes; }

  tick(now: number) {
    const from = SOURCES[Math.round(this.params.song)], own = this.ownNotes();
    if (this.coming && this.coming.t <= now) this.swap();
    const { notes, next }: NotePlan = from ? this.song.plan(now, from, own) : { notes: own };
    if (notes.join() !== this.notes.join()) {
      this.notes = notes;
      this.live.shaper.curve = staircase(notes);
    }
    if (next?.t !== this.coming?.t || next?.notes.join() !== this.coming?.notes.join()) this.schedule(now, next);
  }

  protected onParam(k: string, v: number) {
    if (k === 'offset') this.offset.offset.setTargetAtTime(v, this.ctx.currentTime, 0.002);
    else this.tick(this.ctx.currentTime);
  }

  /** The notes switched on with the panel's keys. */
  private ownNotes() { return NOTE_IDS.filter(n => this.params['n' + n] >= 0.5); }

  /** A staircase between the input and the output, let through or not. */
  private stairs(open: 0 | 1): Stairs {
    const shaper = this.own(new WaveShaperNode(this.ctx, { oversample: 'none' })), gate = this.gain(open);
    this.pre.connect(shaper).connect(gate).connect(this.post);
    return { shaper, gate };
  }

  /** Makes a change of notes ready for its time, in place of the one scheduled before; undefined only calls that off. */
  private schedule(now: number, next: NotePlan['next']) {
    this.coming = next;
    if (!next && !this.spare) return;
    const spare = this.spare ??= this.stairs(0);
    for (const { gate } of [this.live, spare]) gate.gain.cancelScheduledValues(now);
    if (!next) return;
    spare.shaper.curve = staircase(next.notes);
    this.live.gate.gain.setValueAtTime(0, next.t);
    spare.gate.gain.setValueAtTime(1, next.t);
  }

  /** The change scheduled has happened: the spare staircase is the one heard. */
  private swap() {
    if (!this.coming || !this.spare) return;
    [this.live, this.spare] = [this.spare, this.live];
    this.notes = this.coming.notes;
    this.coming = undefined;
  }
}

/** The staircases made lately, by their notes: a song goes round a few chords, and four voices need the same ones. */
const made = new Map<string, Float32Array>();
const KEPT = 24;

/** The curve that takes every input voltage to the nearest of some notes; without any it passes through. */
function staircase(on: readonly number[]): Float32Array {
  const key = on.join(), curve = made.get(key) ?? new Float32Array(CURVE_SIZE);
  if (!made.delete(key)) {
    for (let i = 0; i < CURVE_SIZE; i++) {
      const v = (i / (CURVE_SIZE - 1)) * 2 * RANGE - RANGE; // input volts
      curve[i] = (on.length ? nearest(v, on) : v) / RANGE;
    }
  }
  made.set(key, curve); // the latest used is last
  if (made.size > KEPT) made.delete(made.keys().next().value!);
  return curve;
}

/** The enabled note (in volts, 1/12 V per semitone) nearest to v. */
function nearest(v: number, on: readonly number[]) {
  const semis = v * 12, oct = Math.floor(semis / 12);
  let best = 0, dist = Infinity;
  for (let o = oct - 1; o <= oct + 1; o++) {
    for (const n of on) {
      const s = o * 12 + n, d = Math.abs(s - semis);
      if (d < dist) { dist = d; best = s; }
    }
  }
  return best / 12;
}

/** The tooltip of what the Song knob puts out of use. */
const BY_SONG = 'The song chooses the notes now, and the lit keys show them. Turn Song to Off to choose them here.';

function QuantPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<QuantAudio>();
  const keys = useRef<(HTMLButtonElement | null)[]>([]);
  useRaf(() => {
    const n = audio()?.note() ?? -1, allowed = audio()?.allowed();
    keys.current.forEach((k, i) => { k?.classList.toggle('play', i === n); k?.classList.toggle('now', !!allowed?.includes(i)); });
  });
  /** Whether the song chooses the notes: the keys then only show them. */
  const song = mod.params.song >= 0.5;
  const toggleNote = (n: number, on: boolean) => { if (song) return; a.begin(changedKnob(mod, 'n' + n)); a.setParam(mod.id, 'n' + n, on ? 0 : 1); };
  const pickScale = (notes: readonly number[]) => { if (song) return; a.begin(changedModule(mod)); NOTE_IDS.forEach(n => a.setParam(mod.id, 'n' + n, notes.includes(n) ? 1 : 0)); };
  const whites = NOTE_IDS.filter(n => !BLACK.has(n));
  return <>
    <div className={'qkb' + (song ? ' song' : '')} role="group" aria-label="Notes to quantize to">
      {[...whites, ...[...BLACK]].map(n => {
        const on = mod.params['n' + n] >= 0.5, black = BLACK.has(n);
        return (
          <button key={n} ref={el => { keys.current[n] = el; }} aria-pressed={on} aria-disabled={song} aria-label={`Note ${NOTE_NAMES[n]}`}
            className={(black ? 'qb' : 'qw') + (on ? ' on' : '')}
            style={black ? { left: BLACK_LEFT[n] * 100 + '%' } : undefined}
            data-tip-title={song ? `QUANT ${NOTE_NAMES[n]}` : `QUANT ${NOTE_NAMES[n]}: ${on ? 'on' : 'off'}`} data-tip={song ? BY_SONG : spec.doc.params['n' + n]}
            onClick={() => toggleNote(n, on)}><i>{NOTE_NAMES[n]}</i></button>
        );
      })}
    </div>
    <div className="tgs qscales">
      {QUICK.map(([name, notes]) => (
        <button key={name} className="tg" aria-disabled={song} data-tip-title={`QUANT ${name}`} data-tip={song ? BY_SONG : spec.doc.extra?.[name]?.text}
          onClick={() => pickScale(notes)}>{name}</button>
      ))}
    </div>
    <Knobs cols={2}><K p="offset" /><K p="song" /></Knobs>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}

const quant: ModuleSpec = {
  def: {
    type: 'quant', name: 'QUANT', full: 'Quantizer', hp: 10, color: moduleColor('quant'), poly: true,
    params: [
      param('offset', 'Offset', -1, 1, 0, { fmt: v => (v > 0.0005 ? '+' : '') + (v * 12).toFixed(1) + ' st' }),
      param('song', 'Song', 0, 2, 0, { step: 1, norand: true, fmt: v => SOURCE_NAMES[Math.round(v)] }),
      ...NOTE_IDS.map(n => toggle('n' + n, NOTE_NAMES[n], 1)),
    ],
    inputs: [port('in', 'In', 'cv')],
    outputs: [port('out', 'Out', 'cv')],
  },
  doc: {
    purpose: 'Keeps a pitch voltage in tune by snapping it to the notes of a scale.',
    about: 'A pitch quantizer: it rounds a 1 V/oct voltage to the nearest of the notes you switch on, so an LFO, a random voltage or a freely set sequencer row plays in tune and in key. The note now coming out lights up on the keyboard.',
    params: {
      offset: 'Shifts the input up or down by up to an octave (±1 V) before it is quantized. Turning it moves a melody through the scale rather than transposing it.',
      song: 'Lets the song choose the notes. Chords: the notes of the chord there now, changing with it (the key’s where there is no chord). Key: the notes of the song’s key. Off, or where the song has neither: the keys switched on here.',
      ...Object.fromEntries(NOTE_IDS.map(n => ['n' + n, `Click to let ${NOTE_NAMES[n]} through (lit) or skip it. With no notes on, the input passes unchanged.`])),
    },
    inputs: {
      in: 'The pitch voltage to quantize, 1 V per octave, ±10 V.',
    },
    outputs: {
      out: 'The quantized pitch: the nearest enabled note, 1 V per octave. Patch it into VCO or MACRO V/Oct.',
    },
    usage: [
      'Patch a voltage, such as an LFO Tri or SEQ-3x8 CV 1, into In and Out into VCO V/Oct.',
      'Click the keys to choose the notes, or pick a scale with the buttons, then gate the VCO’s envelope with a clock.',
    ],
    tips: [
      'Turn Song to Chords and patch TURING’s CV into In: random melodies that fit every chord of the song. With Song on Key they are freer.',
      'A slow LFO with a small Amount through QUANT gives a rising and falling arpeggio in key.',
      'Mix two LFOs at different rates into In for melodies that take a long time to repeat.',
    ],
    extra: {
      Chrom: { label: 'Chrom', text: 'Switches all twelve notes on: rounds to the nearest semitone.' },
      Major: { label: 'Major', text: 'Switches on the C major scale: C D E F G A B.' },
      Minor: { label: 'Minor', text: 'Switches on the C natural minor scale: C D E♭ F G A♭ B♭.' },
      Penta: { label: 'Penta', text: 'Switches on the C minor pentatonic scale: C E♭ F G B♭.' },
    },
  },
  audio: QuantAudio,
  Panel: QuantPanel,
};

export default quant;
