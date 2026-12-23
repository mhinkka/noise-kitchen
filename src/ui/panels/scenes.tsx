// The panel of SCENES (modules/scenes.ts).
import { useState } from 'react';
import { SCENE_SLOTS } from '../../core/sceneData';
import { slotsOf } from '../../core/scenes';
import { usePanel } from '../context';
import { Grow, K, Knobs } from '../controls';

/** What a click on a scene button does: recall it, store the knobs into it, or empty it. */
type Mode = 'recall' | 'store' | 'clear';

const SLOTS = Array.from({ length: SCENE_SLOTS }, (_, i) => i + 1);

/** The scene buttons, the Store and Clear switches, and the A, B and Morph knobs. */
export default function ScenesPanel() {
  const { mod, a } = usePanel();
  const [mode, setMode] = useState<Mode>('recall');
  const slots = slotsOf(mod);
  const A = Math.round(mod.params.a), B = Math.round(mod.params.b);
  /** A click on scene n: an empty one stores, a filled one recalls, unless Store or Clear is armed. Shift+click stores too. */
  const press = (n: number, shift: boolean) => {
    const filled = !!slots[n - 1];
    if (mode === 'clear') { if (filled) a.clearScene(mod.id, n); }
    else if (mode === 'store' || shift || !filled) a.storeScene(mod.id, n);
    else a.recallScene(mod.id, n);
    setMode('recall');
  };
  const arm = (m: Mode) => setMode(mode === m ? 'recall' : m);
  const hint = mode === 'store' ? 'Click a scene to store the knobs in it.' : mode === 'clear' ? 'Click a scene to empty it.'
    : 'Click an empty scene to store, a lit one to recall.';
  return <>
    <div className={'scn-grid' + (mode !== 'recall' ? ' armed-' + mode : '')} role="group" aria-label="Scenes">
      {SLOTS.map(n => {
        const filled = !!slots[n - 1];
        return (
          <button key={n} className={'scn' + (filled ? ' filled' : '') + (n === A ? ' is-a' : '') + (n === B ? ' is-b' : '')}
            aria-label={`Scene ${n}${filled ? '' : ', empty'}${n === A ? ', A' : ''}${n === B ? ', B' : ''}`}
            onClick={e => press(n, e.shiftKey)}>
            {n}
            {(n === A || n === B) && <span className="scn-tag" aria-hidden="true">{n === A && n === B ? 'AB' : n === A ? 'A' : 'B'}</span>}
          </button>
        );
      })}
    </div>
    <div className="scn-modes">
      <button className={'tg' + (mode === 'store' ? ' on' : '')} aria-pressed={mode === 'store'} onClick={() => arm('store')}
        data-tip-title="Store" data-tip="Arms storing: the next scene you click takes the knobs as they are now, replacing what it held. Shift+click a scene does the same at once.">
        <span className="swled" />Store
      </button>
      <button className={'tg' + (mode === 'clear' ? ' on' : '')} aria-pressed={mode === 'clear'} onClick={() => arm('clear')}
        data-tip-title="Clear" data-tip="Arms clearing: the next scene you click is emptied.">
        <span className="swled" />Clear
      </button>
    </div>
    <p className="scn-hint" aria-live="polite">{hint}</p>
    <Knobs cols={3}>
      <K p="a" size="sm" />
      <K p="morph" />
      <K p="b" size="sm" />
    </Knobs>
    <Grow />
  </>;
}
