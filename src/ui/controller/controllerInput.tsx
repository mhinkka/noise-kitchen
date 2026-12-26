// Carries out what the controls of a known MIDI controller ask for (core/midiDevices/controlAction.ts): its knobs move the
// main knobs of the instrument on show, its faders the mix, its main knob goes through tracks and instruments, and its
// transport buttons run the song. A control the user taught something with MIDI learn does only that.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { controllerKnobs } from '../../core/controllerKnobs';
import type { ControlAction, TransportButton } from '../../core/midiDevices';
import { fromNorm, isToggle, toNorm } from '../../core/params';
import { SoftTakeover } from '../../core/softTakeover';
import { toggleLoop, trackName, type Song, type Track } from '../../core/song';
import { defOf } from '../../core/subpatch';
import { TapTempo } from '../../core/tapTempo';
import { setTempoAt } from '../../core/tempo';
import { useLatest } from '../hooks';
import { midiPorts } from '../midi';
import { isMapped } from '../midiMap';
import { playOrStop } from '../playSong';
import type { LoadInstrument } from '../presetMenu';
import { getSettings } from '../settings';
import type { SongEdits } from '../tracks/songEdits';
import type { KnobTurns } from '../useKnobTurns';
import type { Recording } from '../useRecording';
import type { ControllerView } from './controllerView';
import { useKeepMarks } from './knobMarks';
import { useControllerScreen } from './useControllerScreen';
import { slideOf } from './faders';
import { browserItems, groupFrom, InstrumentBrowser, type BrowserItem } from './instrumentBrowser';
import { loopToggled } from '../../core/undoLabels';

/** A pause this long between moves starts a new undo step, in ms. */
const GESTURE = 1000;

/** What the controller plays with. */
interface ControllerProps {
  engine: Engine; song: Song; track: Track; edits: SongEdits; recording: Recording; view: ControllerView;
  /** Whether a knob on screen waits to be taught its controller, which then gets every message. */
  learning: boolean;
  show(trackId: string): void; load: LoadInstrument;
  /** Moves the knobs of the instrument on show. */
  knobs: KnobTurns;
  flash(text: string): void;
}

/** Listens to the controller, and shows the list of instruments while its main knob goes through it. */
export function ControllerInput(props: ControllerProps) {
  const { instrument } = props.track;
  const [browser, setBrowser] = useState<{ items: BrowserItem[]; at: number } | null>(null);
  // The list of instruments shows on the controller's display too
  const chosen = browser?.items[browser.at];
  const screen = useControllerScreen(props.engine, props.song, props.track, chosen && [chosen.group, chosen.name]);
  const spots = useMemo(() => controllerKnobs(instrument), [instrument]);
  useKeepMarks(spots, props.track.id);
  const latest = useLatest({ ...props, browser, spots });
  const [takeover] = useState(() => new SoftTakeover());
  const [taps] = useState(() => new TapTempo());
  const gesture = useRef({ what: '', at: 0 });
  const close = useCallback(() => setBrowser(null), []);

  const run = useCallback((a: ControlAction) => {
    const now = performance.now(), { engine, song, track, edits, recording, view, flash, ...l } = latest.current;
    /** Changes the song: one undo step for one movement. */
    const edit = (what: string, fn: (s: Song) => Song, label: string) => {
      if (gesture.current.what !== what || now - gesture.current.at > GESTURE) edits.begin(label);
      gesture.current = { what, at: now };
      edits.set(fn);
    };
    /** Whether a control may move its target yet, or which way it has to go to meet it. */
    const meets = (control: string, value: number, at: number, target: string, lands = value) =>
      (getSettings().midiPickup ? takeover.move(control, value, at, now, lands, target) : 'moves');
    /** Whether tracks and instruments stay as they are for now. */
    const fixed = () => {
      if (recording.recording) flash('Stop recording first: changing the track or its instrument would end it.');
      return recording.recording;
    };

    const turnKnob = (index: number, value: number) => {
      const spot = l.spots[index];
      if (!spot) { view.touch(index); return; }
      const { module, param, at } = spot, v = fromNorm(param, value);
      const way = isToggle(param) ? 'moves'
        : meets(`knob${index}`, value, toNorm(param, l.knobs.heard(at, module.id, param.id)), [track.id, ...at.ids, module.id, param.id].join('/'), toNorm(param, v));
      view.touch(index, way === 'moves' ? undefined : way);
      if (way === 'moves') l.knobs.midi(at, module.id, param.id, v);
      else l.knobs.waits(at, module.id, param.id);
      const name = `${defOf(module).name} ${param.label}`;
      screen.say(name, way === 'moves' ? param.fmt?.(v) ?? v.toFixed(2) : `Turn ${way} to meet it`);
      // Without the bar over the rack, say what moves
      if (getSettings().view !== 'tracks' && getSettings().controllerBar) return;
      flash(way === 'moves' ? `${name}: ${param.fmt?.(v) ?? v.toFixed(2)}` : `Turn it ${way} until it meets ${name}.`);
    };

    const moveFader = (index: number, value: number) => {
      const slide = slideOf(getSettings().faders, song, track, index);
      if (!slide) return;
      const way = meets(`fader${index}`, value, slide.at, slide.id);
      if (way === 'moves') edit(slide.id, s => slide.write(s, value), `Moved the ${slide.name}`);
      screen.say(slide.short[0], way === 'moves' ? `${slide.short[1]} ${slide.text(value)}` : `Move ${way} to meet it`);
      flash(way === 'moves' ? `The ${slide.name}: ${slide.text(value)}` : `Move it ${way} until it meets the ${slide.name}.`);
    };

    const openBrowser = () => {
      const items = browserItems((...args) => latest.current.load(...args));
      setBrowser({ items, at: Math.max(0, items.findIndex(x => x.name === track.instrument.name)) });
    };
    const turnMain = (steps: number, shift: boolean) => {
      if (!steps) return;
      if (l.browser) {
        setBrowser(b => b && { ...b, at: shift ? groupFrom(b.items, b.at, Math.sign(steps)) : Math.min(b.items.length - 1, Math.max(0, b.at + steps)) });
        return;
      }
      if (fixed()) return;
      if (shift) { openBrowser(); return; }
      const { tracks } = song, i = tracks.findIndex(t => t.id === track.id), to = Math.min(tracks.length - 1, Math.max(0, i + Math.sign(steps)));
      if (to !== i) l.show(tracks[to].id);
      flash(`Track ${to + 1} of ${tracks.length}: ${trackName(tracks[to])}`);
    };
    const clickMain = () => {
      if (fixed()) { setBrowser(null); return; }
      if (!l.browser) { openBrowser(); return; }
      l.browser.items[l.browser.at]?.load();
      setBrowser(null);
    };

    const { transport } = engine;
    const press: Record<TransportButton, () => void> = {
      play: () => playOrStop(engine),
      stop: () => { if (transport.playing) transport.stop(); else transport.seek(0); },
      record: () => recording.toggle(),
      loop: () => edits.change(toggleLoop, loopToggled(song)),
      tap: () => {
        const bpm = taps.tap(now);
        if (!bpm) return;
        edit('tap', s => setTempoAt(s, transport.position(), bpm), `Set the tempo to ${bpm}`);
        flash(`Tempo: ${bpm} bpm`);
        screen.say('Tempo', `${bpm} bpm`);
      },
    };

    switch (a.kind) {
      case 'knob': turnKnob(a.index, a.value); break;
      case 'fader': moveFader(a.index, a.value); break;
      case 'browse': turnMain(a.steps, a.shift); break;
      case 'choose': clickMain(); break;
      case 'transport': press[a.button](); break;
    }
  }, [latest, takeover, taps, screen]);

  useEffect(() => midiPorts.claim((d, device) => {
    const a = device.action(d), { learning, track } = latest.current;
    if (!a || learning || isMapped(track.instrument, d)) return false;
    run(a);
    return true;
  }), [run, latest]);

  return browser && <InstrumentBrowser {...browser} onClose={close} onPick={i => { browser.items[i].load(); close(); }} />;
}
