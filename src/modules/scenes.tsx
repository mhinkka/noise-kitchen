// SCENES: snapshots of every knob on its level of the rack, recalled with one click or morphed between
// with one knob. The scene logic is in core/scenes.ts; the app applies it whenever A, B or Morph moves,
// whether turned on the panel, typed in, or played from a MIDI controller. It makes no sound itself.
import { useState } from 'react';
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param } from '../core/params';
import { SCENE_SLOTS } from '../core/sceneData';
import { slotsOf } from '../core/scenes';
import type { ModuleSpec } from '../core/types';
import { usePanel } from '../ui/context';
import { Grow, K, Knobs } from '../ui/controls';

/** Silent: scenes change other modules' knobs, which the engine then plays as usual. */
class ScenesAudio extends AudioModule {}

/** What a click on a scene button does: recall it, store the knobs into it, or empty it. */
type Mode = 'recall' | 'store' | 'clear';

const SLOTS = Array.from({ length: SCENE_SLOTS }, (_, i) => i + 1);
const sceneName = (v: number) => 'Scene ' + Math.round(v);

/** The scene buttons, the Store and Clear switches, and the A, B and Morph knobs. */
function ScenesPanel() {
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

const scenes: ModuleSpec = {
  def: {
    type: 'scenes', name: 'SCENES', full: 'Scene snapshots and morph', hp: 10, color: moduleColor('scenes'),
    params: [
      param('a', 'A', 1, SCENE_SLOTS, 1, { step: 1, fmt: sceneName, norand: true, noauto: true }),
      param('b', 'B', 1, SCENE_SLOTS, 2, { step: 1, fmt: sceneName, norand: true, noauto: true }),
      param('morph', 'Morph', 0, 1, 0, { norand: true, noauto: true }),
    ],
    inputs: [], outputs: [],
  },
  doc: {
    purpose: 'Stores up to eight snapshots of every knob, to recall with a click or morph between with one knob.',
    about: 'A scene is a snapshot of every knob and switch on the modules beside it in the rack. SCENES keeps eight. Click one to recall it at once, or pick two as A and B and turn Morph to glide from one sound to the other: smooth knobs, such as cutoff or a sequencer\'s notes, move gradually, while switches and stepped knobs change halfway. Map Morph to a MIDI controller for a hands-on crossfade between two whole patches.',
    params: {
      a: 'The scene heard with Morph at 0%. Recalling a scene makes it A.',
      b: 'The scene heard with Morph at 100%.',
      morph: 'How far the knobs have moved from scene A towards scene B. Turning it sets every stored knob in the rack.',
    },
    inputs: {},
    outputs: {},
    usage: [
      'Set the knobs as you like, then click an empty scene button: it lights up, holding the knobs as they are.',
      'Change the knobs and store another scene. Click a lit scene to recall it.',
      'Choose two scenes with A and B, then turn Morph to morph between them. MIDI-learn Morph to play it from a controller.',
      'To replace a scene, press Store and then the scene, or Shift+click it. Clear and then a scene empties it.',
      'Scenes cover every module on the same level as SCENES: the rack, or the inside of the sub-patch it sits in. On a sub-patch, the knobs its panel shows are stored.',
    ],
    tips: [
      'Run switches and the AUDIO volume are never stored, so a scene never stops the music or turns it up suddenly.',
      'Sequencer notes are knobs too: scenes can hold different melodies, and Morph moves from one to the next. A QUANT after the sequencer keeps every passing note in key.',
      'Undo takes back a recall, a store, or a whole Morph turn.',
    ],
    extra: {
      scenes: { label: 'Scene buttons 1–8', text: 'Lit buttons hold a scene. Click an empty one to store the knobs in it, a lit one to recall it. A and B mark the scenes Morph moves between.' },
      store: { label: 'Store', text: 'The next scene you click takes the knobs as they are now.' },
      clear: { label: 'Clear', text: 'The next scene you click is emptied.' },
    },
  },
  audio: ScenesAudio,
  Panel: ScenesPanel,
};

export default scenes;
