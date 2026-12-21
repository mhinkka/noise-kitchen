// The one place where the assistant changes the UI (Facade): carries out the steps of set_ui and transport through what App.tsx gives it
// (AppActions), the settings and the transport, and answers with the state of the UI afterwards, so that Claude sees what its change did.
// A new view or dialog is added here once. See "The tools" and decision 11 in docs/ai-plan.md.
import type { Engine } from '../../audio/Engine';
import { LANE_KINDS } from '../../core/lanes';
import { loopSong, toggleLoop, type Song } from '../../core/song';
import type { SubPath } from '../../core/subPath';
import { SNAPS, ZOOMS } from '../../core/timeline';
import type { ModType } from '../../core/types';
import { loopToggled } from '../../core/undoLabels';
import { planTransport, planUi, transportText, uiStepsText, uiTools, type DialogName, type SettingRule, type UiStep, type UiWorld } from '../../core/ai/uiTools';
import { ToolInputError } from '../../core/ai/toolInput';
import { playSong } from '../playSong';
import { CABLE_OPACITY, CABLE_SAGS, getSettings, setSettings, SPLIT, TIP_DELAYS, UI_RATES, type Settings } from '../settings';
import { showView } from '../splitView';
import type { ToolOutcome } from './assistantLoop';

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
  /** Opens a clip's notes in the piano roll, or closes it. */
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
}

/** The settings Claude may change: what the user changes in Settings and the toolbars, never the key, the model, or MIDI devices. */
export const SETTABLE: Readonly<Partial<Record<keyof Settings, SettingRule>>> = {
  tipDelay: { kind: 'choice', values: TIP_DELAYS.map(o => o.id), about: `how soon tooltips appear in ms (${TIP_DELAYS.map(o => `${o.id} ${o.label}`).join(', ')})` },
  cableSag: { kind: 'choice', values: CABLE_SAGS.map(o => o.id), about: `how far cables droop (${CABLE_SAGS.map(o => `${o.id} ${o.label}`).join(', ')})` },
  cableOpacity: { kind: 'range', min: CABLE_OPACITY.min, max: CABLE_OPACITY.max, about: 'how opaque the cables are' },
  showCables: { kind: 'bool', about: 'draw the cables (false leaves only the plugs)' },
  showCpu: { kind: 'bool', about: 'the CPU meter in the toolbar' },
  uiRate: { kind: 'choice', values: UI_RATES.map(o => o.id), about: 'how often live displays redraw ("full", or times a second; 0 stops them)' },
  splitAt: { kind: 'range', min: SPLIT.min, max: SPLIT.max, about: 'the share of the height the tracks take in the split view' },
  followPlayhead: { kind: 'bool', about: 'scroll the timeline along with the playhead' },
  metronome: { kind: 'bool', about: 'the click while recording' },
  recordKnobs: { kind: 'bool', about: 'a recording also writes knobs turned as lines (the Knobs button)' },
  recordSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what recorded notes snap to' },
  timelineSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what clips snap to in the timeline' },
  timelineZoom: { kind: 'choice', values: [...ZOOMS], about: 'the timeline’s zoom in pixels per beat' },
  rollSnap: { kind: 'choice', values: SNAPS.map(o => o.id), about: 'what notes snap to in the piano roll' },
  rollZoom: { kind: 'choice', values: [...ZOOMS], about: 'the piano roll’s zoom in pixels per beat' },
  rollLane: { kind: 'choice', values: [...LANE_KINDS, 'off'], about: 'the lane shown under the piano roll' },
  rollOthers: { kind: 'bool', about: 'show other clips’ notes faintly in the piano roll' },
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
  async run(name: string, input: unknown): Promise<ToolOutcome> {
    try {
      const chip = name === 'set_ui' ? this.#ui(input) : this.#transport(input);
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
    switch (st.do) {
      case 'view': showView(st.view); break;
      case 'mixer':
        setSettings({ mixer: st.on });
        if (st.on && getSettings().view === 'instrument') showView('split');
        break;
      case 'track': act.showTrack(st.id); break;
      case 'subPatch': act.goTo(st.path); rackInSight(); break;
      case 'select': act.select(st.ids); break;
      case 'show': rackInSight(); act.select([st.id]); act.reveal(st.id); break;
      case 'roll':
        act.openRoll(st.clip);
        // The piano roll lies over the rack and under the tracks, so it needs both
        if (st.clip && getSettings().view !== 'split') showView('split');
        break;
      case 'palettes':
        setSettings({ ...(st.modules !== undefined ? { showModules: st.modules } : {}), ...(st.instruments !== undefined ? { showInstruments: st.instruments } : {}) });
        break;
      case 'rackZoom': act.zoomTo(st.zoom); break;
      case 'settings': setSettings(st.change as Partial<Settings>); break;
      case 'dialog': act.openDialog(st.dialog, st.module); break;
    }
  }

  #transport(input: unknown): string {
    const { song } = this.app.world(), act = this.app.actions(), { transport } = act.engine;
    const st = planTransport(input, song), said = transportText(st, song);
    switch (st.do) {
      case 'play': playSong(act.engine, st.from); break;
      case 'stop': if (transport.playing) transport.stop(); break;
      case 'seek': transport.seek(st.beat); break;
      case 'loop': act.changeSong(s => loopSong(s, st.start, st.end), said); break;
      case 'loopOn': {
        const on = !!song.loop && !song.loop.off;
        if (on !== st.on) act.changeSong(toggleLoop, loopToggled(song));
        break;
      }
    }
    return said;
  }
}
