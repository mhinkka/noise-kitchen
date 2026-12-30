// The one place where the assistant changes the UI (Facade): carries out the steps of set_ui and transport through what App.tsx gives it
// (AppActions), the settings and the transport, and answers with the state of the UI afterwards, so that Claude sees what its change did.
// A new view or dialog is added here once. See "The tools" and decision 11 in docs/ai-plan.md.
import type { Engine } from '../../audio/Engine';
import { sceneState, slotState } from '../../core/launch';
import { STAMPS } from '../../core/chordStamp';
import { ROLL_LANES } from '../../core/lanes';
import { REC_LANES } from '../../core/recordingPieces';
import { loopSong, toggleLoop, trackName, type Song } from '../../core/song';
import type { SubPath } from '../../core/subPath';
import { THEMES } from '../../core/themes';
import { SNAPS, ZOOMS } from '../../core/timeline';
import type { ModType } from '../../core/types';
import { loopToggled } from '../../core/undoLabels';
import { planTransport, planUi, transportText, uiStepsText, uiTools, type DialogName, type SettingRule, type UiStep, type UiWorld } from '../../core/ai/uiTools';
import { ToolInputError } from '../../core/ai/toolInput';
import { playSong } from '../playSong';
import { CABLE_OPACITY, CABLE_SAGS, getSettings, setSettings, SPLIT, TIP_DELAYS, UI_RATES, type Settings } from '../settings';
import { soundOn } from '../soundOn';
import { leavePresent, showView } from '../splitView';
import { VISUALIZERS } from '../../core/visualizers';
import type { Recording } from '../useRecording';
import type { Deed } from '../useHistory';
import type { Approve, ToolOutcome } from '../../core/ai/toolOutcome';

/** What App gives the assistant to change the UI: its own setters, so that the assistant does what the user's clicks do. */
export interface AppActions {
  engine: Engine;
  /** Shows a track's instrument on the rack. */
  showTrack(id: string): void;
  /** Shows a level of the rack: the rack itself or a sub-patch inside it. */
  goTo(path: SubPath): void;
  select(ids: string[]): void;
  /** Scrolls a module of the patch on the rack into sight. */
  reveal(id: string): void;
  /** Opens a clip's notes in the piano roll or its recording in the audio editor, or closes that. */
  openRoll(clip: string | null): void;
  /** Opens a dialog (module: for help), or closes every dialog with null. */
  openDialog(d: DialogName | null, module?: ModType): void;
  /** The rack's zoom. */
  zoomTo(z: number): void;
  /** Changes the song as one undo step, or as part of the transaction open. */
  changeSong(fn: (s: Song) => Song, label: string): void;
  /** Opens the transaction of an answer's changes, if none is open (decision 51). */
  openTransaction(): void;
  /** Ends it as one undo step with this label. */
  commit(label: string): void;
  /** Records a deed done outside the song (a save, a deletion) as a step of its history. */
  record(deed: Deed, label: string): void;
  /** Opens a song in place of the one open, as the Song menu does; gives the song as opened. */
  loadSong(s: Song): Song;
  /** Recording, as the Record button does it, as of the latest render. */
  recording(): Recording;
}

/** The settings Claude may change: what the user changes in Settings and the toolbars, never the key, the model, or MIDI devices. */
export const SETTABLE: Readonly<Partial<Record<keyof Settings, SettingRule>>> = {
  theme: { kind: 'choice', values: THEMES.map(t => t.id), about: `the look of the whole app (${THEMES.map(t => `${t.id}: ${t.name}, ${t.about.replace(/\.$/, '')}`).join('; ')}); for weak eyes or bright light contrast, for a dark room dark` },
  decorations: { kind: 'bool', about: 'the pictures of a theme that has any, behind the rack and in the empty space of the tracks' },
  tipDelay: { kind: 'choice', values: TIP_DELAYS.map(o => o.id), about: `how soon tooltips appear in ms (${TIP_DELAYS.map(o => `${o.id} ${o.label}`).join(', ')})` },
  cableSag: { kind: 'choice', values: CABLE_SAGS.map(o => o.id), about: `how far cables droop (${CABLE_SAGS.map(o => `${o.id} ${o.label}`).join(', ')})` },
  cableOpacity: { kind: 'range', min: CABLE_OPACITY.min, max: CABLE_OPACITY.max, about: 'how opaque the cables are' },
  showCables: { kind: 'bool', about: 'draw the cables (false leaves only the plugs)' },
  showCpu: { kind: 'bool', about: 'the CPU meter in the toolbar' },
  uiRate: { kind: 'choice', values: UI_RATES.map(o => o.id), about: 'how often live displays redraw ("full", or times a second; 0 stops them)' },
  splitAt: { kind: 'range', min: SPLIT.min, max: SPLIT.max, about: 'the share of the height the tracks take in the split view' },
  followPlayhead: { kind: 'bool', about: 'Auto-scroll: keep the play position in view, in the timeline and the editors under it; off, they show the place under the mouse instead' },
  metronome: { kind: 'bool', about: 'the metronome (its button in the main toolbar): clicks along with every recording' },
  countIn: { kind: 'bool', about: 'Count-in in the metronome’s menu: clicks before a recording starts; off, it starts at once' },
  countInBars: { kind: 'choice', values: [1, 2], about: 'how many bars the count-in lasts' },
  metronomeAlways: { kind: 'bool', about: 'Always on, in the metronome’s menu: with metronome on it clicks all the time, also while the song stands still' },
  recordAuto: { kind: 'bool', about: 'Start automatically, in the menu beside Record: a recording starts by itself as the user begins to play on a track with R on, and what the user plays on others is kept, so that Capture can write it into the song afterwards. Only the user can press Capture' },
  linesFollow: { kind: 'bool', about: 'Lines follow: the lines of knobs under a clip go along when the user moves or copies it' },
  recordKnobs: { kind: 'bool', about: 'a recording also writes knobs turned as lines (Knobs in the menu beside Record)' },
  punchIn: { kind: 'bool', about: 'a recording keeps to the part marked for the loop, on or off, and replaces the notes there (Punch in, in the menu beside Record)' },
  recordSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what recorded notes snap to' },
  timelineSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what clips snap to in the timeline, and pieces and cuts in the audio editor' },
  timelineZoom: { kind: 'choice', values: [...ZOOMS], about: 'the timeline’s zoom in pixels per beat' },
  rollSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what notes snap to in the piano roll' },
  rollZoom: { kind: 'choice', values: [...ZOOMS], about: 'the piano roll’s zoom in pixels per beat' },
  rollLane: { kind: 'choice', values: [...ROLL_LANES], about: 'the strip under the piano roll: velocities (vel) or a lane' },
  rollDrums: { kind: 'bool', about: 'show a drum kit’s notes as a grid of drums in the piano roll' },
  rollStamp: { kind: 'choice', values: STAMPS.map(o => o.id), about: 'what a click in the piano roll writes: one note (off), the key’s chord (key) or a kind of chord' },
  recLane: { kind: 'choice', values: [...REC_LANES], about: 'the strip under the audio editor, where the volume or the pitch along recordings is painted' },
  chordRow: { kind: 'choice', values: ['auto', 'on', 'off'], about: 'the row of the song’s chords over the tracks (auto: once the song has chords)' },
  sectionRow: { kind: 'choice', values: ['auto', 'on', 'off'], about: 'the row of the song’s sections, such as Verse and Chorus, over the tracks (auto: once the song has sections)' },
  lyricRow: { kind: 'choice', values: ['auto', 'on', 'off'], about: 'the row of the song’s lyrics over the tracks (auto: once the song has lyrics)' },
  presentLyrics: { kind: 'bool', about: 'show the lyrics in the Present view' },
  visualizer: { kind: 'choice', values: ['off', ...VISUALIZERS.map(v => v.id)], about: 'the picture that moves with the music in the Present view' },
  rollScale: { kind: 'bool', about: 'keep new and moved notes in the song’s key in the piano roll (the Scale button)' },
  controllerBar: { kind: 'bool', about: 'the bar of a connected MIDI controller’s knobs' },
};

/** The UI tools' definitions, made once so that they stay the same and cached. */
export const UI_TOOLS = uiTools(SETTABLE as Record<string, SettingRule>);

/** What the Facade reads of the app at the moment a tool runs. */
export interface ControlSource {
  world(): UiWorld;
  actions(): AppActions;
  /** The state of the UI now, as text. */
  describe(): string;
  /** Resolves once the app has drawn the changes made, so that describe() tells them. */
  rendered(): Promise<void>;
}

/** Carries out set_ui and transport (Facade over the app). */
export class AppControl {
  constructor(private readonly app: ControlSource) {}

  /** Whether a tool is one of this Facade's. */
  static owns(name: string) { return UI_TOOLS.some(t => t.name === name); }

  /** Runs set_ui or transport. A wrong input changes nothing and is said back to Claude. */
  async run(name: string, input: unknown, approve: Approve = async () => false): Promise<ToolOutcome> {
    try {
      const chip = name === 'set_ui' ? this.#ui(input) : await this.#transport(input, approve);
      await this.app.rendered();
      return { text: JSON.stringify({ done: chip, stateNow: this.app.describe() }), error: false, chip };
    } catch (e) {
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      throw e;
    }
  }

  #ui(input: unknown): string {
    const steps = planUi(input, this.app.world(), SETTABLE as Record<string, SettingRule>);
    for (const st of steps) this.#step(st, this.app.actions());
    return uiStepsText(steps);
  }

  /** One step: what the user's own click would do. */
  #step(st: UiStep, act: AppActions) {
    // The rack has to be in sight for what is shown on it
    const rackInSight = () => { if (getSettings().view === 'tracks') showView('split'); };
    // What lies under the Present view has to be in sight to be shown
    if (st.do !== 'settings' && st.do !== 'dialog') leavePresent();
    switch (st.do) {
      case 'view':
        if (st.view === 'tracks') act.openRoll(null);
        showView(st.view);
        break;
      case 'mixer':
        setSettings({ mixer: st.on });
        if (st.on && getSettings().view === 'instrument') showView('split');
        break;
      case 'launch':
        setSettings({ launch: st.on, ...(st.on ? { mixer: false } : {}) });
        if (st.on && getSettings().view === 'instrument') showView('split');
        break;
      case 'present': setSettings({ present: st.on }); break;
      case 'track': act.showTrack(st.id); break;
      case 'subPatch': act.goTo(st.path); rackInSight(); break;
      case 'select': act.select(st.ids); break;
      case 'show': rackInSight(); act.select([st.id]); act.reveal(st.id); break;
      case 'roll':
        act.openRoll(st.clip);
        // The piano roll lies under the tracks, also where they show alone, but not over the rack alone
        if (st.clip && getSettings().view === 'instrument') showView('split');
        break;
      case 'palettes':
        setSettings({ ...(st.modules !== undefined ? { showModules: st.modules } : {}), ...(st.instruments !== undefined ? { showInstruments: st.instruments } : {}) });
        break;
      case 'rackZoom': act.zoomTo(st.zoom); break;
      case 'settings': {
        const change = st.change as Partial<Settings>;
        // A lane asked for shows in place of a knob's line
        setSettings({ ...change, ...(change.rollLane || change.recLane ? { laneKnob: '' } : {}) });
        break;
      }
      case 'dialog': act.openDialog(st.dialog, st.module); break;
    }
  }

  async #transport(input: unknown, approve: Approve): Promise<string> {
    const { song, shownTrack } = this.app.world(), act = this.app.actions(), { transport } = act.engine;
    const st = planTransport(input, song, shownTrack), said = transportText(st, song);
    switch (st.do) {
      case 'play': playSong(act.engine, st.from); break;
      case 'stop': if (transport.playing) transport.stop(); break;
      case 'launch': {
        const { launcher } = transport;
        soundOn(act.engine);
        // A press on what plays or waits would take it back
        const is = st.track ? slotState(launcher.state(), song, st.track, st.scene) : sceneState(launcher.state(), song, st.scene);
        if (is !== 'plays' && is !== 'waits') { if (st.track) launcher.clip(st.track, st.scene); else launcher.scene(st.scene); }
        break;
      }
      case 'stopClips': transport.launcher.stop(); break;
      case 'backToTimeline': transport.launcher.back(); break;
      case 'seek': transport.seek(st.beat); break;
      case 'loop': act.changeSong(s => loopSong(s, st.start, st.end), said); break;
      case 'loopOn': {
        const on = !!song.loop && !song.loop.off;
        if (on !== st.on) act.changeSong(toggleLoop, loopToggled(song));
        break;
      }
      case 'record': await this.#record(st.track, st.from, approve); break;
    }
    return said;
  }

  /** Records a track as the Record button does; the microphone only with the user's yes, as using it cannot be undone. */
  async #record(trackId: string, from: number | undefined, approve: Approve) {
    const act = this.app.actions(), t = this.app.world().song.tracks.find(x => x.id === trackId)!;
    if (act.engine.recorder.state().recording) throw new ToolInputError('A recording is already running: stop it first.');
    if (t.mic && !await approve(`Record from your microphone on “${trackName(t)}”? The browser may ask you to let the page use it, and it listens until the recording stops.`)) {
      throw new ToolInputError('The user did not allow recording from the microphone, so nothing was recorded. Do not ask again unless they ask you to.');
    }
    // The Record button records the track on show, as the app reads it after the next render
    act.showTrack(t.id);
    await this.app.rendered();
    if (from !== undefined) act.engine.transport.seek(from);
    act.recording().toggle();
    await this.app.rendered();
    if (!t.mic && !act.engine.recorder.state().recording) {
      throw new ToolInputError(`Recording did not start on “${trackName(t)}”: its instrument may take no notes (it needs KEYS, or TRACK IN with V/Oct and Gate patched), or punchIn is on and no part of the song is marked with a loop. The app said why.`);
    }
  }
}
