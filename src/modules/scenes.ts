// SCENES: snapshots of every knob on its level of the rack, recalled with one click or morphed between
// with one knob. The scene logic is in core/scenes.ts; the app applies it whenever A, B or Morph moves,
// whether turned on the panel, typed in, or played from a MIDI controller. It makes no sound itself.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param } from '../core/params';
import { SCENE_SLOTS } from '../core/sceneData';
import type { ModuleSpec } from '../core/types';

/** Silent: scenes change other modules' knobs, which the engine then plays as usual. */
class ScenesAudio extends AudioModule {}
const sceneName = (v: number) => 'Scene ' + Math.round(v);

const scenes: ModuleSpec = {
  def: {
    type: 'scenes', name: 'SCENES', full: 'Scene snapshots and morph', hp: 10, color: moduleColor('scenes'),
    params: [
      param('a', 'A', 1, SCENE_SLOTS, 1, { step: 1, fmt: sceneName, norand: true }),
      param('b', 'B', 1, SCENE_SLOTS, 2, { step: 1, fmt: sceneName, norand: true }),
      param('morph', 'Morph', 0, 1, 0, { norand: true }),
    ],
    inputs: [], outputs: [],
  },
  doc: {
    purpose: 'Stores up to eight snapshots of every knob, to recall with a click or morph between with one knob.',
    about: 'A scene is a snapshot of every knob and switch on the modules beside it in the rack. SCENES keeps eight. Click one to recall it at once, or pick two as A and B and turn Morph to glide from one sound to the other: smooth knobs, such as cutoff or the CV rows of SEQ-3x8, move gradually, while switches and stepped knobs change halfway. Map Morph to a MIDI controller for a hands-on crossfade between two whole patches.',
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
      'To replace a scene, press Store and then the scene (or Shift+click it). Clear and then a scene empties it.',
      'Scenes cover every module on the same level as SCENES: the rack, or the inside of the sub-patch it sits in. On a sub-patch, the knobs its panel shows are stored.',
    ],
    tips: [
      'Run switches and the AUDIO volume are never stored, so a scene never stops the music or turns it up suddenly.',
      'Sequencer notes are knobs too: scenes can hold different melodies, and Morph moves from one to the next: SEQ-3x8 glides there, SEQ-8 changes halfway. A QUANT after SEQ-3x8 keeps every passing note in key.',
      'Undo takes back a recall, a store, or a whole Morph turn.',
    ],
    extra: {
      scenes: { label: 'Scene buttons 1–8', text: 'Lit buttons hold a scene. Click an empty one to store the knobs in it, a lit one to recall it. A and B mark the scenes Morph moves between.' },
      store: { label: 'Store', text: 'The next scene you click takes the knobs as they are now.' },
      clear: { label: 'Clear', text: 'The next scene you click is emptied.' },
    },
  },
  audio: ScenesAudio,
};

export default scenes;
