// KIT: a whole drum kit, with a sound of its own for each note of General MIDI's drum map. It plays notes as KEYS does, and
// takes triggers as the other drum modules do. The sound is computed by KitDsp.
import type { AudioHost } from '../audio/AudioModule';
import { drumSample, type DrumSample } from '../audio/drumSamples';
import { DspModule } from '../audio/DspModule';
import { KitDsp } from '../audio/kitDsp';
import { noteSignal } from '../audio/fedSignal';
import { LiveNotes } from '../audio/liveNotes';
import { PlayedNotes } from '../audio/playedNotes';
import type { NoteReceiver, NoteSource } from '../audio/noteReceiver';
import { moduleColor } from '../core/moduleGroups';
import { samplesOfKit } from '../core/multi';
import { clamp, param, port } from '../core/params';
import type { KitSounds, ModuleSpec, ModuleState } from '../core/types';

const SETTINGS = ['tune', 'decay', 'tone', 'level', 'drum'];
/** Constant sources that carry notes to the processor, used in turn. More notes than this at once are rare, and a millisecond apart is enough. */
const LANES = 8;
/** How long a note of the song stays on its lane, in seconds: it is planned ahead. */
const LANE_HOLD = 0.001;
/** The same for one played by hand, which is to sound now: the sound thread is often past that moment already, and would miss a short one altogether. */
const HAND_HOLD = 0.2;
/** What is added to the velocity of a note played by hand, too little to hear, so that the same drum of the song on its lane meanwhile is another voltage, and strikes too. */
const HAND_MARK = 0.0002;
/** The processor's input channels after the lanes. */
export const JACKS = ['kick', 'snare', 'closed', 'open', 'gate', 'voct', 'vel'];
/** Its output channels. A jack of its own takes its drums out of the mix. */
export const OUTS = ['l', 'r', 'kicko', 'snareo', 'hatso', 'perco'];
/** The settings that say whether those jacks are patched. */
const OWN: Readonly<Record<string, string>> = { kicko: 'kickOn', snareo: 'snareOn', hatso: 'hatsOn', perco: 'percOn' };
/** How hard a pad, or a computer key, strikes. */
export const PAD_VEL = 0.8;

/**
 * Drum kit audio. Notes travel to the processor as voltages rather than as messages, as those land on the very sample
 * they are meant for, also when a song is rendered to a file. Public so that the panel can play it and show its hits.
 */
export class KitAudio extends DspModule implements NoteReceiver {
  private readonly lanes: ConstantSourceNode[] = [];
  private lane = 0;
  private readonly live: LiveNotes;
  /** The notes given to it, by their source, for showing them at its jacks. */
  private readonly played = new PlayedNotes();
  /** When each drum was last struck. */
  private readonly hits = new Map<number, number>();
  /** The drums that sound otherwise than usual, as asked for, and as the processor has them: once their samples are there. */
  private wanted: KitSounds | undefined;
  private sounds: KitSounds | undefined;
  /** The samples the processor has, by id, and those to give it as it is made. */
  private given = new Set<string>();
  private waiting: DrumSample[] = [];
  private known = false;
  private made = false;
  private running = false;
  private loads = 0;
  /** Settles once the sounds asked for last can be heard. */
  loaded: Promise<unknown> = Promise.resolve();

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, null, 'kit', LANES + JACKS.length, SETTINGS, OUTS.length);
    this.live = new LiveNotes((n, vel, t) => host.notePlayed(id, n, vel, t));
    for (let i = 0; i < LANES; i++) {
      const lane = this.constant(0);
      lane.connect(this.dspIn, 0, i);
      this.lanes.push(lane);
    }
    JACKS.forEach((j, i) => this.input(j).connect(this.dspIn, 0, LANES + i));
    OUTS.forEach((o, i) => this.dspOut.connect(this.output(o, this.gain(1)), i));
  }

  update(state: ModuleState) {
    super.update(state);
    if (this.known && state.kit === this.wanted) return;
    this.known = true;
    this.wanted = state.kit;
    this.load();
  }

  /** Has the processor play the sounds asked for, once their samples are there. Until then those before are heard. */
  private load() {
    const kit = this.wanted, n = ++this.loads, fresh = [...new Set(samplesOfKit(kit))].filter(id => !this.given.has(id));
    if (!fresh.length) { this.give(kit, []); return; }
    this.loaded = Promise.all(fresh.map(id => drumSample(this.ctx, id))).then(found => { if (n === this.loads) this.give(kit, found); });
    this.host.track(this.loaded);
  }

  /**
   * Gives the processor the sounds, and the samples it has not had. It is only made once those of the start are there, and gets them with its making:
   * a message could come after the first hits of a song rendered to a file.
   */
  private give(kit: KitSounds | undefined, found: DrumSample[]) {
    for (const s of found) if (s.channels.length) this.given.add(s.id); else this.given.delete(s.id);
    const used = new Set(samplesOfKit(kit));
    this.given = new Set([...this.given].filter(id => used.has(id)));
    this.sounds = kit;
    if (this.running) { this.setDsp({ sounds: kit ?? {}, samples: found }); return; }
    this.waiting.push(...found);
    if (!this.made) { this.made = true; this.loadDsp(KitDsp, 'kit'); }
  }

  /** Asks again for samples that came or went. */
  samplesChanged(ids: ReadonlySet<string>) {
    const mine = samplesOfKit(this.wanted).filter(id => ids.has(id));
    if (!mine.length) return;
    mine.forEach(id => this.given.delete(id));
    this.load();
  }

  protected onPatched(p: string, on: boolean) { if (p === 'vel') this.setDsp({ velOn: on ? 1 : 0 }); }
  protected onOutputPatched(p: string, on: boolean) { if (OWN[p]) this.setDsp({ [OWN[p]]: on ? 1 : 0 }); }
  protected onDspReady() {
    this.running = true;
    this.setDsp({ sounds: this.sounds ?? {}, samples: this.waiting, velOn: this.isPatched('vel') ? 1 : 0, ...Object.fromEntries(Object.entries(OWN).map(([p, k]) => [k, this.isOutputPatched(p) ? 1 : 0])) });
    this.waiting = [];
  }

  protected onDspMessage(m: { struck?: number[] }) { for (const n of m.struck ?? []) this.hits.set(n, this.ctx.currentTime); }

  noteOn(n: number, vel = PAD_VEL, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') {
      this.host.resume();
      this.live.on(n, vel, t);
    }
    this.played.forget(this.ctx.currentTime);
    this.played.start(source, n, t, vel);
    const { offset } = this.lanes[this.lane];
    this.lane = (this.lane + 1) % LANES;
    const byHand = source !== 'track';
    offset.setValueAtTime(n + (clamp(vel, 0, 1) + (byHand ? HAND_MARK : 0)) / 2, t);
    offset.setValueAtTime(0, t + (byHand ? HAND_HOLD : LANE_HOLD));
  }

  /** Its notes, as the Gate, V/Oct and Vel that would strike the same drums. */
  fed(p: string) { return noteSignal(this.played, p, this.ctx.currentTime, Math.round(this.params.drum)); }

  /** A drum rings out by itself; only a recording, and the light of the Gate jack, need to know that the key is up. */
  noteOff(n: number, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') this.live.off(n, t);
    this.played.end(source, n, t);
  }
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') this.live.allOff(t);
    this.played.endAll(t, source);
  }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** How bright a drum's light is now: 1 when struck, fading in about a tenth of a second. */
  flash(n: number) {
    const t = this.hits.get(n);
    return t === undefined ? 0 : Math.exp(-Math.max(0, this.ctx.currentTime - t) / 0.08);
  }
}

const kit: ModuleSpec = {
  def: {
    type: 'kit', name: 'KIT', full: 'Drum kit', hp: 36, color: moduleColor('kit'),
    params: [
      param('tune', 'Tune', -12, 12, 0, { step: 1, fmt: v => `${v > 0 ? '+' : ''}${Math.round(v)} st` }),
      param('decay', 'Decay', 0.25, 4, 1, { exp: true, fmt: v => `×${v.toFixed(2)}` }),
      param('tone', 'Tone', -1, 1, 0, { fmt: v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` }),
      param('level', 'Level', 0, 2, 1),
      param('drum', 'Drum', 35, 81, 60, { step: 1, norand: true, fmt: v => String(Math.round(v)) }),
      param('oct', 'Octave', 0, 3, 0, { step: 1, norand: true, fmt: v => '+' + v }),
    ],
    inputs: [
      port('kick', 'Kick', 'gate'), port('snare', 'Snare', 'gate'), port('closed', 'Closed', 'gate'), port('open', 'Open', 'gate'),
      port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv'), port('vel', 'Vel', 'cv'),
    ],
    outputs: [port('l', 'L'), port('r', 'R'), port('kicko', 'Kick'), port('snareo', 'Snare'), port('hatso', 'Hats'), port('perco', 'Perc')],
  },
  doc: {
    purpose: 'A whole drum kit in one module: 47 drums, played by notes or triggers.',
    about: 'Every note from B1 (35) to A5 (81) plays a drum of its own, in the order of General MIDI’s drum map, so drum tracks made for other instruments play as they should. Like KEYS, it plays the notes of the track it is on, and it can be played from the computer keyboard, the pads and a MIDI keyboard, and recorded. Closing the hi-hat cuts off the open one, and the whistles, guiros, cuicas and triangles cut each other off too. Up to 16 drums sound at once.',
    params: {
      tune: 'Tunes all the drums up or down, by up to an octave.',
      decay: 'How long the drums ring: a quarter to four times as long as usual.',
      tone: 'Darker to the left, brighter to the right.',
      level: 'The loudness of the kit, at every output.',
      drum: 'The drum that Gate plays, as a MIDI note number. With V/Oct patched, it is the drum at 0 V, and each twelfth of a volt is the next one.',
      oct: 'Shifts which drums the computer keyboard plays. Z and X turn it.',
    },
    inputs: {
      kick: 'Each rise above 1 V plays Bass drum 1. Patch a TRIGS row, EUCLID or a SEQ-3x8 step here.',
      snare: 'Plays the acoustic snare.',
      closed: 'Plays the closed hi-hat, which cuts off the open one.',
      open: 'Plays the open hi-hat.',
      gate: 'Plays the drum chosen by Drum and V/Oct.',
      voct: 'Chooses the drum for Gate, a semitone for each: 0 V is the one on the Drum knob. Patch a sequencer’s pitch here to play fills and melodies of drums.',
      vel: 'How hard the jacks’ hits are, 0–10 V, read at each hit. Without a cable it is 8 V.',
    },
    outputs: {
      l: 'The kit in stereo, left: every drum that has no jack of its own in use.',
      r: 'The kit in stereo, right.',
      kicko: 'The bass drums by themselves. While this is patched, they leave L and R, so you can treat them differently.',
      snareo: 'The snares, side stick and hand clap by themselves.',
      hatso: 'The hi-hats by themselves.',
      perco: 'Everything else by itself: toms, cymbals and hand percussion.',
    },
    usage: [
      'Patch L and R into AUDIO and press the pads, or the keys A to \'.',
      'Put it on a track and write its notes in the piano roll, or record yourself playing.',
      'Without a track, patch the four rows of TRIGS into Kick, Snare, Closed and Open.',
    ],
    tips: [
      'Patch Kick into a COMP’s Sidechain, or Snare into a PLATE, and mix them back in with MIX.',
      'With the cog, give a drum you do not need the sound of another, such as a second snare tuned lower. It keeps its note, its output and what it cuts off.',
      'In a rack with KEYS or MIDI-CV, the track’s notes play both. Use a track of its own for the drums, unless you want them layered.',
    ],
    extra: { sample: { label: 'Sound', text: 'What the drum plays: its own sound, that of another drum, one note of an instrument, or a sample. You can also drop an audio file here, or on the pad of the drum.' }, pads: { label: 'Pads', text: 'Press to play it. It lights up whenever the drum is struck.' }, sounds: { label: 'Drum sounds', text: 'Lists all drums and what they play. Each can have the sound of another drum, an instrument or a sample of yours, and its own tuning, decay, volume and place. A dot marks the pads of those you changed.' } },
  },
  audio: KitAudio,
};

export default kit;
