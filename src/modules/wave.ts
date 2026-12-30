// WAVE: a wavetable oscillator. It repeats one of a row of single waves at the pitch of the note, and Position goes along the row, blending them.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { loadedTables, tableNow } from '../audio/loadedTables';
import { tableBank } from '../audio/tableBank';
import { WaveDsp } from '../audio/waveDsp';
import { bip, C4, hz, param, pct, port, toggle } from '../core/params';
import type { ModuleSpec, ModuleState } from '../core/types';
import { moduleColor } from '../core/moduleGroups';
import { isLoaded, waveKey, type Wave } from '../core/wavetable';
import type { PreparedTable } from '../core/wavetableBands';
import { WARPS } from '../core/waveWarp';

/** Input jacks, in the processor's channel order. */
const INPUTS = ['voct', 'fm', 'pos', 'warp', 'sync'];

/** One voice. */
export class WaveAudio extends DspModule {
  private wave?: Wave;
  private key = '';
  private running = false;
  private asleep = false;
  /** The place it is kept at, or null. */
  private only: number | null = null;
  /** Where the voice said it was last, and when, in seconds of audio. */
  private heard = { pos: 0, at: -1 };

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, WaveDsp, 'wavetable', INPUTS.length, ['fm', 'pos', 'pcv', 'smooth', 'kind', 'warp', 'wcv', 'uni', 'det']);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    this.dspOut.connect(this.output('out', this.gain(1)), 0);
    this.dspOut.connect(this.output('out2', this.gain(1)), 1);
  }

  private base() { return C4 * 2 ** ((this.params.freq + this.params.fine) / 12); }

  update(state: ModuleState) {
    super.update(state);
    const key = waveKey(state.wave);
    if (key === this.key) return;
    this.wave = state.wave; this.key = key;
    if (this.running) this.choose();
  }

  /** Tells the processor which table to play, with the table itself if no voice has brought it yet. */
  private choose() {
    this.withTable(table => this.setDsp({ key: this.key, ...(tableBank.isFirst(this.ctx, this.key) ? { table } : {}) }));
  }

  /** Does something with the table: now, or for one from a file once it is prepared, unless another was chosen meanwhile. The one before plays until then. */
  private withTable(then: (t: PreparedTable) => void) {
    const { wave, key } = this, now = tableNow(wave);
    if (now && now !== 'missing') then(now);
    else if (isLoaded(wave)) this.host.track(loadedTables.load(wave).then(t => { if (t && key === this.key) then(t); }));
  }

  /** Loads a table from a file again when its sample has come. */
  samplesChanged(ids: ReadonlySet<string>) { if (this.running && isLoaded(this.wave) && ids.has(this.wave.sample)) this.choose(); }

  protected onParam(k: string, v: number) {
    super.onParam(k, v);
    if (k === 'freq' || k === 'fine') this.setDsp({ hz: this.base() });
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'pos') this.setDsp({ tell: on ? 1 : 0 });
    if (port === 'sync') this.setDsp({ sync: on ? 1 : 0 });
  }

  protected onDspReady() {
    this.running = true;
    if (!this.key) this.key = waveKey(this.wave);
    this.setDsp({ hz: this.base(), tell: this.isPatched('pos') ? 1 : 0, sync: this.isPatched('sync') ? 1 : 0, only: this.only ?? -1 });
    this.choose();
  }

  protected onDspMessage(msg: { need?: string; pos?: number }) {
    if (msg.need === this.key && tableBank.mustSend(this.ctx, this.key)) this.withTable(table => this.setDsp({ table }));
    if (msg.pos !== undefined) this.heard = { pos: msg.pos, at: this.ctx.currentTime };
  }

  /** Keeps it at one place in the table, from 0 to 1, whatever its knob and cables say, or lets it go with null: to hear the frame being edited. */
  keepAt(place: number | null) {
    if (place === this.only) return;
    this.only = place;
    this.setDsp({ only: place ?? -1 });
  }

  rest(on: boolean) { this.asleep = on; super.rest(on); }

  /** The place in the table where this voice plays now, from 0 to 1, and when it last moved there. A cable moves each voice by itself; a voice that rests does not know. */
  position(): { pos: number; at: number } {
    if (this.only !== null) return { pos: this.only, at: this.ctx.currentTime };
    return this.isPatched('pos') && !this.asleep && this.heard.at >= 0 ? this.heard : { pos: this.params.pos, at: -1 };
  }
}

const wave: ModuleSpec = {
  def: {
    type: 'wave', name: 'WAVE', full: 'Wavetable oscillator', hp: 26, color: moduleColor('wave'), poly: true, rests: true,
    params: [
      param('freq', 'Freq', -48, 48, 0, { fmt: v => hz(C4 * 2 ** (v / 12)) }),
      param('fine', 'Fine', -1, 1, 0, { fmt: v => (v > 0 ? '+' : '') + Math.round(v * 100) + ' ct' }),
      param('pos', 'Position', 0, 1, 0, { fmt: pct }),
      param('pcv', 'Pos CV', -1, 1, 0.5, { fmt: bip }),
      param('fm', 'FM amt', 0, 1, 0),
      toggle('smooth', 'Blend', 1),
      param('kind', 'Warp kind', 0, WARPS.length - 1, 0, { step: 1, noauto: true, fmt: v => WARPS[Math.round(v)] ?? '' }),
      param('warp', 'Warp', 0, 1, 0, { fmt: pct }),
      param('wcv', 'Warp CV', -1, 1, 0.5, { fmt: bip }),
      param('uni', 'Unison', 1, 5, 1, { step: 1, fmt: v => (Math.round(v) === 1 ? 'Off' : `${Math.round(v)} copies`) }),
      param('det', 'Detune', 0, 1, 0.25, { fmt: v => `±${Math.round(v * 50)} ct` }),
    ],
    inputs: [port('voct', 'V/Oct', 'cv'), port('fm', 'FM', 'cv'), port('pos', 'Pos', 'cv'), port('warp', 'Warp', 'cv'), port('sync', 'Sync', 'audio')],
    outputs: [port('out', 'Out'), port('out2', 'Out 2')],
  },
  doc: {
    purpose: 'An oscillator that glides through a row of different waves.',
    about: 'A wavetable oscillator. A wavetable is a row of single waves, called frames, such as the vowels A, E, I, O and U. WAVE repeats one of them at the pitch of the note, and Position goes from the first to the last, blending those in between. Move Position while a note sounds, with an LFO or an envelope, and the tone itself comes alive. Fourteen tables come with the app, and you can draw your own with Edit, make one from a recording, or open a file made for another synth.',
    params: {
      freq: 'Base pitch, shown in hertz. At the centre it plays C4 (261.6 Hz) when V/Oct is at 0 V. Each step of 12 is an octave.',
      fine: 'Fine tuning, up to one semitone either way. Detune a second WAVE slightly for a fat, chorused sound.',
      pos: 'Where in the table it plays, from the first wave to the last. This is the knob to play with. You can also drag up and down on the picture.',
      pcv: 'How much, and in which direction, the Pos input moves Position. At +100%, 10 V goes through the whole table.',
      fm: 'How strongly the FM input bends the pitch. With nothing patched into FM it has no effect.',
      smooth: 'On, neighbouring waves are blended, so that Position moves without steps. Off, it jumps from wave to wave, as early wavetable synths did.',
      kind: 'The way Warp bends the waves: Bend, Squeeze, Mirror, Sync or Steps. Hover each to read what it does.',
      warp: 'How far the waves are bent, in the way chosen above. At 0% they are played as they are. On very high notes it goes less far, to stay clean.',
      wcv: 'How much, and in which direction, the Warp input moves Warp. At +100%, 10 V goes from one end to the other.',
      uni: 'Plays up to five copies at once, a little out of tune, for a wide and thick sound. The more copies, the more work for the computer.',
      det: 'How far apart in pitch the copies of Unison are, up to 50 cents either way. A little shimmers, much is a wall.',
    },
    inputs: {
      voct: 'Pitch control, 1 volt per octave. Patch KEYS or SEQ-8 V/Oct here so the oscillator plays notes.',
      fm: 'Frequency modulation. A slow LFO here gives vibrato; an audio-rate oscillator gives metallic tones.',
      pos: 'Moves Position, scaled by the Pos CV knob. An envelope gives every note a tone that changes as it dies away; a slow LFO keeps a pad moving.',
      warp: 'Moves Warp, scaled by the Warp CV knob. Choose a way of warping first.',
      sync: 'Hard sync. Patch another oscillator here: every time that wave rises through 0 V this one starts its wave again, so it follows the other’s pitch.',
    },
    outputs: {
      out: 'The wave, up to about ±5 V. With Unison, all copies, half of them stronger here.',
      out2: 'The same wave; with Unison, the other half of the copies is stronger here. Send Out to the left and Out 2 to the right for a wide sound.',
    },
    usage: [
      'Patch KEYS V/Oct into V/Oct, and Out into a VCF or a VCA.',
      'Choose a table with the button at the top, then turn Position while you hold a note.',
      'Patch an LFO or an ADSR into Pos and turn Pos CV up.',
      'Drop a WAV file on the picture to play it as a wavetable, or choose From a recording in the menu of tables to make one of a voice.',
      'Choose Bend, Squeeze, Mirror, Sync or Steps, and turn Warp.',
      'Turn Unison up, and send Out to the left and Out 2 to the right.',
      'Press Edit to draw waves, set their overtones, and put them in a row.',
    ],
    tips: [
      'Let one envelope open the VCA and move Position: soft at the end of the note, bright at its start.',
      'Two WAVEs with the same table, slightly detuned and at different Positions, make a wide pad.',
      'Turn Blend off and patch a stepped voltage, such as SEQ-3x8 CV 2, into Pos for a new wave on every step.',
    ],
    extra: {
      table: { label: 'Wavetable', text: 'The row of waves it plays. Hover one in the menu to read how it sounds. At its end, open a file or make a table from a recording.' },
      sample: { label: 'Recording', text: 'The sample whose waves become a wavetable, chosen in From a recording.' },
      view: { label: 'The waves', text: 'All waves of the table, the first in front, and the one that sounds now. Drag up and down to move Position. Double-click to edit them.' },
      edit: { label: 'Edit the wavetable', text: 'Draw its waves or set their overtones, and hear it at once. A table of the app is copied as you change it.' },
    },
  },
  audio: WaveAudio,
};

export default wave;
