// The scenes over the grid of clips to launch, where the timeline has its ruler: a button that starts each with all its clips, its name, and how many
// times it plays before the next. A scene can be dragged to another place, and has a menu.
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { cableColorName, textOn } from '../../core/cableOps';
import { launchAt, roundLength, sceneState, type LaunchState } from '../../core/launch';
import { addScene, changeScene, copyScene, freeSceneName, moveScene, removeScene, sceneColor, sceneName, scenesOf } from '../../core/launchGrid';
import { barAt } from '../../core/bars';
import { MAX_SCENE_NAME, MAX_SCENE_ROUNDS, MAX_SCENES, type Scene, type Song } from '../../core/song';
import { quoted } from '../../core/undoLabels';
import { ModuleMenu } from '../moduleMenu';
import { useSettings } from '../settings';
import { Swatches } from '../swatches';
import { NameField } from '../tracks/nameField';
import { NumberMenu } from '../tracks/numberMenu';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import { launchScene, usePressNow } from './useLaunch';

/** What the heads work with. song: as it is; draft.shown holds it with a drag's change. */
interface HeadsProps { song: Song; engine: Engine; state: LaunchState; edits: SongEdits; draft: Draft; scroller: () => HTMLElement | null; inset: number }

/** How many bars a round of a scene lasts, as "4 bars", or its beats where they make no whole bars. */
export function lengthText(s: Song, beats: number): string {
  const bars = beats / barAt(s, 0).length, n = (x: number, one: string) => `${+x.toFixed(2)} ${one}${x === 1 ? '' : 's'}`;
  return Math.abs(bars - Math.round(bars)) < 1e-6 ? n(Math.round(bars), 'bar') : n(beats, 'beat');
}

/** The row of scenes. */
export function SceneHeads({ song, engine, state, edits, draft, scroller, inset }: HeadsProps) {
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null), [rounds, setRounds] = useState<typeof menu>(null);
  const [naming, setNaming] = useState<string | null>(null), [lifted, setLifted] = useState<string | null>(null);
  const { shown } = draft, scenes = scenesOf(shown);
  // With Auto-scroll on, the scene that plays comes into sight, also when it begins by itself
  const row = useRef<HTMLDivElement>(null), { followPlayhead } = useSettings(), playing = state.scene?.id;
  useEffect(() => {
    const head = playing && followPlayhead && row.current?.querySelector<HTMLElement>(`[data-head="${playing}"]`), s = scroller();
    if (!head || !s) return;
    const at = head.getBoundingClientRect(), view = s.getBoundingClientRect(), left = view.left + inset;
    if (at.left < left) s.scrollLeft += at.left - left; else if (at.right > view.left + s.clientWidth) s.scrollLeft += at.right - view.left - s.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another scene plays, or Auto-scroll is switched on
  }, [playing, followPlayhead]);
  const down = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const row = e.currentTarget.parentElement!, name = quoted(sceneName(song, id));
    pressDrag(e, {
      scroller: scroller(), inset, pan: e.pointerType !== 'mouse',
      hold: (x, y) => setMenu({ x, y, id }),
      start: () => setLifted(id),
      move: p => {
        const at = [...row.querySelectorAll<HTMLElement>('.lg-scene')].findIndex(x => p.clientX < x.getBoundingClientRect().right);
        const to = at < 0 ? scenes.length - 1 : at;
        draft.preview(s => moveScene(s, id, to));
      },
      drop: () => { setLifted(null); draft.commit(`Moved the scene ${name}`); },
      cancel: () => { setLifted(null); draft.preview(null); },
    });
  };
  const on = menu && scenesOf(song).find(x => x.id === menu.id);
  return (
    <div className="lg-heads" ref={row}>
      <div className="lg-corner" />
      <span className="lg-backs" aria-hidden="true" />
      {scenes.map(x => (
        <SceneHead key={x.id} scene={x} song={shown} state={state} lifted={lifted === x.id} naming={naming === x.id} onLaunch={() => launchScene(engine, x.id)}
          onDown={e => down(e, x.id)} onMenu={(px, py) => setMenu({ x: px, y: py, id: x.id })} onRename={() => setNaming(x.id)}
          onNamed={n => { setNaming(null); if (n !== null) edits.change(s => changeScene(s, x.id, { name: n.trim() ? freeSceneName({ scenes: scenesOf(s).filter(y => y.id !== x.id) }, n.trim()) : undefined }), `Renamed the scene ${quoted(sceneName(song, x.id))}`); }} />
      ))}
      {scenes.length < MAX_SCENES && <button className="lg-add" aria-label="Add a scene" title="Adds an empty scene" onClick={() => edits.change(s => addScene(s), 'Added a scene')}>+</button>}
      {on && menu && <SceneMenu x={menu.x} y={menu.y} scene={on} song={song} edits={edits} onLaunch={() => launchScene(engine, on.id)}
        onRename={() => setNaming(on.id)} onRounds={() => setRounds(menu)} onClose={() => setMenu(null)} />}
      {rounds && <RoundsAsk {...rounds} song={song} edits={edits} onClose={() => setRounds(null)} />}
    </div>
  );
}

/** One scene's head. */
function SceneHead({ scene, song, state, lifted, naming, onLaunch, onDown, onMenu, onRename, onNamed }: {
  scene: Scene; song: Song; state: LaunchState; lifted: boolean; naming: boolean;
  onLaunch(): void; onDown(e: React.PointerEvent): void; onMenu(x: number, y: number): void; onRename(): void; onNamed(name: string | null): void;
}) {
  const { sectionPalette, launchWhen } = useSettings(), color = sceneColor(song, scene, sectionPalette), name = sceneName(song, scene.id), is = sceneState(state, song, scene.id), press = usePressNow(onLaunch);
  const long = lengthText(song, roundLength(song, scene.id));
  return (
    <div className={`lg-scene is-${is}` + (lifted ? ' lifted' : '')} data-head={scene.id} style={{ '--sec': color, color: textOn(color) } as React.CSSProperties} role="group" aria-label={`Scene ${name}`}
      onPointerDown={onDown} onDoubleClick={onRename} onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
      <button className="lg-go" {...press} aria-label={is === 'plays' ? `Stop ${name}` : `Launch ${name}`}
        title={is === 'plays' ? `Stops all clips ${launchAt(launchWhen)}` : is === 'waits' ? 'It waits for its turn. Press again to take it back.' : `Starts all clips of ${name} together. Tracks without one fall silent.`}><LaunchSign is={is} /></button>
      {naming ? <NameField className="lg-rename" label="Name of the scene" title="Leave it empty to use its number" max={MAX_SCENE_NAME} name={scene.name ?? ''} placeholder={name} onDone={onNamed} />
        : <span className="lg-name" title={`${name}, ${long}${scene.rounds ? `: goes on to the next scene by itself after ${scene.rounds === 1 ? 'one round' : `${scene.rounds} rounds`}` : ''}. Drag to move it, double-click to rename it.`}>
          <span>{name}</span>{scene.rounds && <small>×{scene.rounds} →</small>}
        </span>}
      <button className="lg-more" aria-haspopup="menu" aria-label={`Menu of ${name}`} title="Rename, colour, copy, move or delete this scene, or let it go on to the next by itself" onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onMenu(r.left, r.bottom + 2); }}>⋯</button>
    </div>
  );
}

/** The sign on a button that launches: an arrow, a square while a press stops it, or a dot where a press records. */
export function LaunchSign({ is }: { is: 'still' | 'waits' | 'plays' | 'stops' | 'empty' | 'records' }) {
  return <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true">{is === 'records' ? <circle cx="5" cy="5" r="3.6" fill="currentColor" /> : <path fill="currentColor" d={is === 'plays' ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} />}</svg>;
}

/** The menu of a scene. */
function SceneMenu({ x, y, scene, song, edits, onLaunch, onRename, onRounds, onClose }: {
  x: number; y: number; scene: Scene; song: Song; edits: SongEdits; onLaunch(): void; onRename(): void; onRounds(): void; onClose(): void;
}) {
  const { sectionPalette } = useSettings(), { id } = scene, name = sceneName(song, id), all = scenesOf(song), i = all.findIndex(z => z.id === id), full = all.length >= MAX_SCENES;
  const pick = (act: string) => {
    if (act === 'launch') onLaunch();
    else if (act === 'rename') onRename();
    else if (act === 'rounds') onRounds();
    else if (act === 'plaincolor') edits.change(s => changeScene(s, id, { color: undefined }), `Took the colour of ${quoted(name)} from its name`);
    else if (act === 'dup') edits.change(s => copyScene(s, id), `Duplicated the scene ${quoted(name)}`);
    else if (act === 'before') edits.change(s => addScene(s, undefined, i), 'Added a scene');
    else if (act === 'left' || act === 'right') edits.change(s => moveScene(s, id, act === 'left' ? i - 1 : i + 1), `Moved the scene ${quoted(name)}`);
    else edits.change(s => removeScene(s, id), `Deleted the scene ${quoted(name)}`);
  };
  return (
    <ModuleMenu x={x} y={y} title={name} color={sceneColor(song, scene, sectionPalette)} onClose={onClose} onPick={pick} items={[
      { act: 'launch', label: 'Launch' },
      { act: 'rename', label: 'Rename…', keys: 'Double-click', sep: true },
      { act: 'rounds', label: scene.rounds ? `Goes on after ${scene.rounds === 1 ? 'one round' : `${scene.rounds} rounds`}…` : 'Go on to the next by itself…', tip: 'After so many rounds of its longest clip the next scene starts. So the grid can play through by itself.' },
      ...(scene.color ? [{ act: 'plaincolor', label: 'Colour by its name' }] : []),
      { act: 'dup', label: 'Duplicate', disabled: full, sep: true },
      { act: 'before', label: 'Insert a scene before it', disabled: full },
      { act: 'left', label: 'Move left', disabled: !i }, { act: 'right', label: 'Move right', disabled: i === all.length - 1 },
      { act: 'delete', label: 'Delete the scene and its clips', sep: true },
    ]}>
      <Swatches label="Scene colour" palette={sectionPalette} current={sceneColor(song, scene, sectionPalette)}
        onPick={c => { onClose(); edits.change(s => changeScene(s, id, { color: c }), `Coloured ${quoted(name)} ${cableColorName(c).toLowerCase()}`); }} />
    </ModuleMenu>
  );
}

/** Asks how many rounds a scene plays before the next. */
function RoundsAsk({ x, y, id, song, edits, onClose }: { x: number; y: number; id: string; song: Song; edits: SongEdits; onClose(): void }) {
  const scene = scenesOf(song).find(z => z.id === id);
  if (!scene) return null;
  const name = quoted(sceneName(song, id)), set = (rounds?: number) => edits.change(s => changeScene(s, id, { rounds }), rounds ? `Set how long ${name} plays` : `Let ${name} play on`);
  return <NumberMenu x={x} y={y} title={`${sceneName(song, id)}, then the next scene`} unit={`rounds of ${lengthText(song, roundLength(song, id))}`} act="Go on after that" value={scene.rounds ?? 1} min={1} max={MAX_SCENE_ROUNDS}
    onNumber={n => set(Math.round(n))} items={scene.rounds ? [{ act: 'on', label: 'Play on until I launch another', sep: true }] : []} onPick={() => set()} onClose={onClose} />;
}
