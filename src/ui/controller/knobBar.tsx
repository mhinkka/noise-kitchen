// The bar over the rack that says what the knobs of a connected MIDI controller move in the instrument on show. It is only
// there while a controller is connected whose knobs the app knows.
import { useMemo, useRef, useSyncExternalStore } from 'react';
import { controllerKnobs, type KnobSpot } from '../../core/controllerKnobs';
import { defOf } from '../../core/subpatch';
import type { Patch } from '../../core/types';
import { useControllerDevice } from '../midi';
import { useRaf } from '../hooks';
import { useSettings } from '../settings';
import type { KnobTurns } from '../useKnobTurns';
import type { ControllerView } from './controllerView';

/** What the bar needs. root: the instrument on show; heard: the value a knob is heard with; onReveal: shows a module of its rack. */
interface KnobBarProps { root: Patch; view: ControllerView; heard: KnobTurns['heard']; onReveal(moduleId: string): void }

/** The bar, or nothing without a controller. */
export function KnobBar(props: KnobBarProps) {
  const device = useControllerDevice(d => d.knobs > 0);
  const { controllerBar } = useSettings();
  return device && controllerBar ? <Bar {...props} device={device.name} count={device.knobs} /> : null;
}

/** A knob and its value. While the song plays, its line or a recording may move it, so it is written at the redraw rate, outside React. */
function Value({ spot: { module, param, at }, heard }: { spot: KnobSpot; heard: KnobTurns['heard'] }) {
  const el = useRef<HTMLOutputElement>(null);
  const text = (v: number) => `${defOf(module).name} ${param.fmt?.(v) ?? v.toFixed(2)}`;
  useRaf(() => {
    const now = text(heard(at, module.id, param.id));
    if (el.current && el.current.textContent !== now) el.current.textContent = now;
  });
  return <output ref={el}>{text(module.params[param.id] ?? param.def)}</output>;
}

function Bar({ root, view, heard, device, count, onReveal }: KnobBarProps & { device: string; count: number }) {
  const knobs = useMemo(() => controllerKnobs(root), [root]);
  const touch = useSyncExternalStore(view.subscribe, view.read);
  const chip = (s: KnobSpot | undefined, i: number) => {
    if (!s) return <span key={i} className="cbar-knob none"><i>{i + 1}</i><span>–</span></span>;
    const { module, param, at } = s, name = defOf(module).name;
    const lit = touch?.knob === i, waits = lit ? touch.waits : undefined;
    return (
      <button key={i} className={`cbar-knob${lit ? ' lit' : ''}${waits ? ' waits' : ''}`} onClick={() => onReveal(at.ids[0] ?? module.id)}
        data-tip-title={`Knob ${i + 1} moves ${name} ${param.label}`}
        data-tip={`${s.chosen ? 'You chose this one.' : 'Suggested, as it changes the sound a lot.'} To give this knob something else to move, right-click any knob on screen (or hold it) and choose Knob ${i + 1} there. Click to see the module.`}>
        <i>{i + 1}</i><span>{param.label}</span>
        {waits ? <output key="waits">{waits === 'up' ? 'turn up ↑' : 'turn down ↓'}</output> : <Value key="value" spot={s} heard={heard} />}
      </button>
    );
  };
  return <div className="cbar" role="group" aria-label={`What the knobs of the ${device} move`}>{knobs.slice(0, count).map(chip)}</div>;
}
