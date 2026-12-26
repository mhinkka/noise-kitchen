// The assistant's operations on the grid of clips to launch (part of edit_song): its scenes, the clips put into them, and an order of scenes laid out
// on the timeline. The notes of a clip there are changed by the operations for any clip, which are given the song of core/slotSong.ts.
import { putCopy } from '../launchCopy';
import { roundLength } from '../launch';
import { addScene, changeScene, copyScene, moveScene, putSlot, removeScene, sceneName, scenesFromSections, scenesOf, slotOf, slotPlace, takesSlots } from '../launchGrid';
import { arrangeScenes } from '../performed';
import { overLimit } from '../rearrange';
import { makeClip, MAX_SCENE_NAME, MAX_SCENE_ROUNDS, MAX_SCENES, trackName, type Clip, type Note, type Scene, type Song } from '../song';
import { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The names of these operations. */
export const SCENE_OPS = ['addScene', 'changeScene', 'copyScene', 'removeScene', 'scenesFromSections', 'putInScene', 'arrangeScenes'] as const;
/** One of them. */
export type SceneOp = typeof SCENE_OPS[number];
/** Whether an operation is one of them. */
export const isSceneOp = (op: string): op is SceneOp => (SCENE_OPS as readonly string[]).includes(op);

/** The operations for any clip that also change one in the grid. */
export const ALSO_IN_GRID: readonly string[] = ['setNotes', 'addNotes', 'changeNotes', 'humanize', 'setFades', 'clipVolume', 'setClipVolumeLine', 'setClipPitchLine', 'tuneRecording', 'fitTempo', 'transposeRecording', 'reverseRecording', 'moveClip', 'removeClip', 'unlinkClip', 'showClip'];

/** What one did: the song after it, in the user's words, and the track, clip or scene it made. */
export interface SceneChange { song: Song; text: string; track?: string; clip?: string; made?: Record<string, string> }

const quoted = (name: string) => `“${name}”`;

/** The scene with this id or name, its capitals ignored. */
export function sceneIn(s: Song, key: string): Scene {
  const all = scenesOf(s), name = key.trim().toLowerCase(), found = all.find(x => x.id === key) ?? all.find(x => sceneName(s, x.id).toLowerCase() === name);
  if (!found) throw new ToolInputError(all.length ? `There is no scene ${quoted(key)}. The scenes: ${all.map(x => sceneName(s, x.id)).join(', ')}.` : 'The grid has no scenes. Make them with addScene or scenesFromSections first.');
  return found;
}

/** The name, colour and rounds given for a scene. */
function given(f: Fields): Partial<Scene> {
  const name = f.optStr('name')?.trim(), color = f.optStr('color')?.toLowerCase(), rounds = f.has('rounds') ? f.whole('rounds', 0, MAX_SCENE_ROUNDS) : undefined;
  if (name && name.length > MAX_SCENE_NAME) throw new ToolInputError(`A scene’s name has ${MAX_SCENE_NAME} characters at most.`);
  if (color && !/^#[0-9a-f]{6}$/.test(color)) throw new ToolInputError('“color” must be a colour as #rrggbb.');
  return { ...(name !== undefined ? { name: name || undefined } : {}), ...(color ? { color } : {}), ...(rounds !== undefined ? { rounds: rounds || undefined } : {}) };
}

/** The order of scenes given, each with its rounds. */
function order(s: Song, list: unknown[]): { id: string; rounds: number }[] {
  if (!list.length) throw new ToolInputError('arrangeScenes needs at least one scene.');
  return list.map((x, i) => {
    const f = new Fields((x && typeof x === 'object' && !Array.isArray(x) ? x : { scene: x }) as Record<string, unknown>, `arrangeScenes, scene ${i + 1}`);
    const scene = sceneIn(s, f.str('scene')), rounds = f.has('rounds') ? f.whole('rounds', 1, MAX_SCENE_ROUNDS) : scene.rounds ?? 1;
    f.done();
    return { id: scene.id, rounds };
  });
}

/** Applies one of these operations. notes: reads the notes given; bars: how many beats some bars are at the start of the song. */
export function applySceneOp(s: Song, op: SceneOp, f: Fields, notes: (list: unknown[]) => Note[], bars: (n: number) => number): SceneChange {
  const room = () => { if (scenesOf(s).length >= MAX_SCENES) throw new ToolInputError(`The grid can have ${MAX_SCENES} scenes at most.`); };
  const scene = () => sceneIn(s, f.str('scene'));
  switch (op) {
    case 'addScene': {
      room();
      const about = given(f), before = f.has('before') ? scenesOf(s).indexOf(sceneIn(s, f.str('before'))) : undefined;
      const added = addScene(s, about.name, before), made = scenesOf(added).find(x => !scenesOf(s).some(y => y.id === x.id))!;
      const { name: _name, ...rest } = about, song = changeScene(added, made.id, rest), name = sceneName(song, made.id);
      return { song, text: `Added the scene ${quoted(name)}`, made: { [name]: made.id } };
    }
    case 'changeScene': {
      const x = scene(), change = given(f), to = f.has('position') ? f.whole('position', 1, MAX_SCENES) : undefined, was = sceneName(s, x.id);
      if (to === undefined && !Object.keys(change).length) throw new ToolInputError('changeScene needs a name, color, rounds or position.');
      const changed = changeScene(s, x.id, change), song = to === undefined ? changed : moveScene(changed, x.id, to - 1);
      return { song, text: `Changed the scene ${quoted(was)}` };
    }
    case 'copyScene': {
      room();
      const x = scene(), song = copyScene(s, x.id), made = scenesOf(song).find(y => !scenesOf(s).some(z => z.id === y.id))!, name = sceneName(song, made.id);
      return { song, text: `Copied the scene ${quoted(sceneName(s, x.id))} as ${quoted(name)}`, made: { [name]: made.id } };
    }
    case 'removeScene': { const x = scene(); return { song: removeScene(s, x.id), text: `Deleted the scene ${quoted(sceneName(s, x.id))}` }; }
    case 'scenesFromSections': {
      if (!s.sections?.length) throw new ToolInputError('The song has no sections. Name them with setSections first.');
      room();
      const { song, lost } = scenesFromSections(s), made = scenesOf(song).filter(x => !scenesOf(s).some(y => y.id === x.id));
      return { song, text: `Made scenes from the sections: ${made.map(x => sceneName(song, x.id)).join(', ')}${lost ? `; ${lost} recordings found no place` : ''}`, made: Object.fromEntries(made.map(x => [sceneName(song, x.id), x.id])) };
    }
    case 'putInScene': {
      const t = trackIn(s, f.str('track')), x = scene(), name = quoted(trackName(t));
      if (!takesSlots(t)) throw new ToolInputError(`${name} is a group, which has no clips of its own.`);
      if (f.has('clip') === f.has('notes')) throw new ToolInputError('putInScene needs either a clip to copy, or notes.');
      let song: Song;
      if (f.has('clip')) {
        const id = f.str('clip'), from: Clip | undefined = s.tracks.flatMap(y => y.clips).find(c => c.id === id) ?? slotPlace(s, id)?.clip;
        if (!from) throw new ToolInputError(`There is no clip “${id}”. read_song with a track lists its clips.`);
        song = putCopy(s, t.id, x.id, from, f.optBool('linked'));
      } else {
        const every = f.optNum('repeatEvery', 1 / 16, 1000), length = f.optNum('bars', 1 / 16, 1000);
        song = putSlot(s, t.id, x.id, { ...makeClip(0, length ? bars(length) : roundLength(s, x.id), notes(f.list('notes'))), ...(every ? { loop: bars(every) } : {}) });
      }
      const clip = slotOf(song, t.id, x.id)!.id, where = sceneName(s, x.id);
      return { song, text: `Put a clip of ${name} into the scene ${quoted(where)}`, track: t.id, clip, made: { [`${trackName(t)} in ${where}`]: clip } };
    }
    case 'arrangeScenes': {
      const list = order(s, f.list('scenes')), song = arrangeScenes(s, list), problem = overLimit(song);
      if (problem) throw new ToolInputError(`arrangeScenes: ${problem}`);
      return { song, text: `Put scenes on the timeline: ${list.map(x => sceneName(s, x.id)).join(', ')}` };
    }
  }
}
