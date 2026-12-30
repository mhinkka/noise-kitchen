// One track's row in the grid of clips to launch: a place for each scene, with its clip drawn as on the timeline, a button that starts and stops it, and
// how far it has come; and before them the buttons that stop the track and give it back to its timeline.
import { memo, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import { isAudioClip } from '../../core/audioClips';
import { launchAt, slotState, type LaunchState, type SlotState } from '../../core/launch';
import { sceneName, scenesOf, takesSlots } from '../../core/launchGrid';
import type { Tempo } from '../../core/songTime';
import type { Clip, Song, Track } from '../../core/song';
import { useRaf } from '../hooks';
import { ClipWave } from '../tracks/clipWave';
import type { NoteSound } from '../../core/noteWave';
import { ClipNotes, useNoteSound } from '../tracks/clipNotes';
import { LaunchSign, lengthText } from './sceneHeads';
import { useSettings } from '../settings';
import { usePressNow } from './useLaunch';

/** The width of a place in the grid, and of what stands before the places, in pixels. */
export const CELL = 132, BACKS = 34;
/** The width of the clip drawn in a place, from its left edge to its right: its notes and the line that shows how far it is both go across all of it. */
const CLIP = CELL - 6;

/** What is done with the places of the grid. */
export interface SlotHandlers {
  /** A press that starts, stops or records. */
  press(trackId: string, sceneId: string): void;
  down(e: React.PointerEvent, trackId: string, sceneId: string, clip?: Clip): void;
  /** A double click: opens the clip there, or makes one. */
  open(trackId: string, sceneId: string, clip?: Clip): void;
  menu(x: number, y: number, trackId: string, sceneId: string, clip?: Clip): void;
}

/** The row. armed: a press on an empty place records there; recording: the scene it is recorded into now; over: the scene whose place a drag is over; open: the clip whose notes are shown. */
export function SlotRow({ track, song, tempo, name, state, engine, selected, links, armed, recording, over, open, on }: {
  track: Track; song: Song; tempo: Tempo; name: string; state: LaunchState; engine: Engine; selected: readonly string[]; links: readonly string[];
  armed: boolean; recording?: string; over?: string; open: string | null; on: SlotHandlers;
}) {
  const { launcher } = engine.transport, at = launchAt(useSettings().launchWhen), mine = state.tracks[track.id], sound = useNoteSound(track.instrument), stop = usePressNow(() => { if (mine?.now?.scene) launcher.clip(track.id, mine.now.scene); }), back = usePressNow(() => launcher.back(track.id));
  if (!takesSlots(track)) return <div className="lg-row lg-none"><span>The tracks of the group have the clips</span></div>;
  return (
    <div className="lg-row" role="group" aria-label={`Clips of ${name}`}>
      <span className="lg-backs">
        <button {...stop} disabled={!mine?.now?.scene} className={mine?.now?.scene && mine.next && !mine.next.scene && !mine.next.back ? 'waits' : ''} aria-label={`Stop the clip of ${name}`} title={`Stops this track’s clip ${at}`}><LaunchSign is="plays" /></button>
        <button {...back} disabled={!mine?.now} className={mine?.next?.back ? 'waits' : ''} aria-label={`${name} back to the timeline`} title={mine?.now ? `This track plays a clip of the grid, or rests, in place of its timeline. Press to give it back to the timeline ${at}.` : 'This track plays its timeline'}>↩</button>
      </span>
      {scenesOf(song).map(({ id }) => {
        const clip = track.slots?.[id];
        return <SlotCell key={id} track={track} sceneId={id} scene={sceneName(song, id)} clip={clip} is={slotState(state, song, track.id, id)} long={clip ? lengthText(song, clip.length) : ''} tempo={tempo} sound={sound} engine={engine}
          selected={!!clip && selected.includes(clip.id)} mate={!!clip?.link && links.includes(clip.link)} armed={armed} recording={recording === id} over={over === id} open={!!clip && clip.id === open} on={on} />;
      })}
    </div>
  );
}

/** What a press on a place does, in words. at: when it counts. */
const pressText = (at: string): Record<SlotState, string> => ({
  still: `Starts this clip ${at}, in place of what the track plays now`, waits: 'It waits for its turn. Press again to take it back.', plays: `Stops this clip ${at}`,
  stops: 'It is about to stop. Press again to let it play on.', empty: 'Nothing here: stops the clip that this track plays',
});

/** One place of the grid. long: how long its clip is, in words; mate: linked to a selected one. */
const SlotCell = memo(function SlotCell({ track, sceneId, scene, clip, is, long, tempo, sound, engine, selected, mate, armed, recording, over, open, on }: {
  track: Track; sceneId: string; scene: string; clip?: Clip; is: SlotState; long: string; tempo: Tempo; sound?: NoteSound; engine: Engine;
  selected: boolean; mate: boolean; armed: boolean; recording: boolean; over: boolean; open: boolean; on: SlotHandlers;
}) {
  const at = launchAt(useSettings().launchWhen), press = usePressNow(() => on.press(track.id, sceneId)), records = recording || (!clip && armed), audio = clip && isAudioClip(clip);
  return (
    <div className={`lg-cell is-${is}` + (clip ? ' has' : '') + (selected ? ' sel' : '') + (mate && !selected ? ' mate' : '') + (records ? ' records' : '') + (recording ? ' is-recording' : '') + (over ? ' over' : '') + (open ? ' open' : '')} data-scene={sceneId} data-slot={clip?.id}
      tabIndex={0} role="button" aria-pressed={selected} aria-label={recording ? `Recording into ${scene}` : clip ? `${audio ? 'Recording' : 'Clip'} in ${scene}, ${long}${is === 'plays' ? ', playing' : ''}` : `Empty place in ${scene}`}
      onPointerDown={e => on.down(e, track.id, sceneId, clip)} onDoubleClick={() => on.open(track.id, sceneId, clip)} onContextMenu={e => { e.preventDefault(); on.menu(e.clientX, e.clientY, track.id, sceneId, clip); }}>
      {clip && (audio ? <ClipWave clip={clip} take={clip.audio} zoom={CLIP / clip.length} tempo={tempo} /> : <ClipNotes clip={clip} sound={sound} zoom={CLIP / clip.length} tempo={tempo} />)}
      <button className="lg-go" tabIndex={-1} {...press} aria-label={recording ? 'End the recording' : records ? `Record into ${scene}` : clip ? (is === 'plays' ? 'Stop' : 'Launch') : 'Stop the track'}
        title={recording ? `Ends the recording ${at}: it then plays, over and over` : records ? `Records what you play here, starting ${at}. Press again to end it.` : pressText(at)[is]}><LaunchSign is={records ? 'records' : clip ? is : 'plays'} /></button>
      {clip && !recording && <span className="lg-long">{clip.link && <i title="Linked: it stays the same as the clips linked to it">⧉ </i>}{long}</span>}
      {recording && <span className="lg-long">Recording</span>}
      {clip && !recording && (is === 'plays' || is === 'stops') && <SlotProgress engine={engine} trackId={track.id} length={clip.length} />}
    </div>
  );
});

/** How far a playing clip is in its round, as a line that moves across it. */
function SlotProgress({ engine, trackId, length }: { engine: Engine; trackId: string; length: number }) {
  const el = useRef<HTMLElement>(null);
  useRaf(() => {
    const at = engine.transport.launcher.phase(trackId);
    if (el.current) el.current.style.transform = `translateX(${((at ?? 0) / length * CLIP).toFixed(1)}px)`;
  }, true);
  return <i className="lg-at" ref={el} aria-hidden="true" />;
}
