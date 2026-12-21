// The bar over the rack that says what the knobs of a connected MIDI controller move in the instrument on show. It is only
// there while a controller is connected whose knobs the app knows.
import { useMemo, useSyncExternalStore } from 'react';
import { controllerKnobs, type KnobSpot } from '../../core/controllerKnobs';
import { defOf } from '../../core/subpatch';
import type { Patch } from '../../core/types';
import { useControllerDevice } from '../midi';
import { useSettings } from '../settings';
import type { ControllerView } from './controllerView';

/** What the bar needs. root: the instrument on show; onReveal: shows a module of its rack. */
interface KnobBarProps { root: Patch; view: ControllerView; onReveal(moduleId: string): void }

/** The bar, or nothing without a controller. */
export function KnobBar(props: KnobBarProps) {
  const device = useControllerDevice(d => d.knobs > 0);
  const { controllerBar } = useSettings();
  return device && controllerBar ? <Bar {...props} device={device.name} count={device.knobs} /> : null;
}

function Bar({ root, view, device, count, onReveal }: KnobBarProps & { device: string; count: number }) {
  const knobs = useMemo(() => controllerKnobs(root), [root]);
  const touch = useSyncExternalStore(view.subscribe, view.read);
  const chip = (s: KnobSpot | undefined, i: number) => {
    if (!s) return <span key={i} className="cbar-knob none"><i>{i + 1}</i><span>–</span></span>;
    const { module, param, at } = s, value = module.params[param.id] ?? param.def, name = defOf(module).name;
    const lit = touch?.knob === i, waits = lit ? touch.waits : undefined;
    return (
      <button key={i} className={`cbar-knob${lit ? ' lit' : ''}${waits ? ' waits' : ''}`} onClick={() => onReveal(at.ids[0] ?? module.id)}
        data-tip-title={`Knob ${i + 1} moves ${name} ${param.label}`}
        data-tip={`${s.chosen ? 'You chose this one.' : 'Suggested, as it changes the sound a lot.'} To give this knob something else to move, right-click any knob on screen (or hold it) and choose Knob ${i + 1} there. Click to see the module.`}>
        <i>{i + 1}</i><span>{param.label}</span>
        <output>{waits ? (waits === 'up' ? 'turn up ↑' : 'turn down ↓') : `${name} ${param.fmt?.(value) ?? value.toFixed(2)}`}</output>
      </button>
    );
  };
  return <div className="cbar" role="group" aria-label={`What the knobs of the ${device} move`}>{knobs.slice(0, count).map(chip)}</div>;
}
