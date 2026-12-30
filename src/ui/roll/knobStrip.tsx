// The lines of a track's knobs in the piano roll, the drum editor and the audio editor: what Lane offers of them, and the strip under the notes or recordings where
// one is worked on. It is the same line as in the row under the track, and the same strip (../tracks/lineStrip.tsx). Which knob shows is kept in the settings.
import { useMemo } from 'react';
import { changedKnobs, withoutKnobChanges } from '../../core/clipLines';
import { masterLine, MIX } from '../../core/mixLines';
import type { Song } from '../../core/song';
import { knobKey, linesOfTrack, ownValueOf, type TrackLine } from '../../core/trackLines';
import { setSettings, useSettings } from '../settings';
import { DrawnLine, useLineStrip, type LineStripOf } from '../tracks/lineStrip';
import type { SongEdits } from '../tracks/songEdits';
import { LANE_HEIGHT } from './laneFrame';

/** What the values of the knobs in Lane begin with, which no other lane does. */
const KNOB = 'knob:';
/** How the settings name the knob shown: it is one of a track, as the ids of modules repeat between tracks. */
const kept = (trackId: string, knob: string) => `${trackId} ${knob}`;

/** The lines that an editor offers, and the one it shows. */
export interface KnobLanes {
  lines: readonly TrackLine[];
  shown?: TrackLine;
  /** The value of Lane: the knob shown, or else that of the other lanes. */
  value(other: string): string;
  /** Takes a value of Lane. Returns whether it is a knob; if not, none shows from now on. */
  choose(value: string): boolean;
}

/** The lines of a track for its editors. song: with a drag's change; none: a clip of the grid to launch has no place on them. */
export function useKnobLanes(song: Song, trackId: string, none: boolean): KnobLanes {
  const { laneKnob } = useSettings();
  const lines = useMemo(() => {
    const track = none ? undefined : song.tracks.find(t => t.id === trackId), master = track && masterLine(song);
    return track ? [...linesOfTrack(track), ...(master ? [master] : [])] : [];
  }, [song, trackId, none]);
  const shown = lines.find(l => kept(trackId, knobKey(l)) === laneKnob);
  return {
    lines, shown, value: other => (shown ? KNOB + knobKey(shown) : other),
    choose: value => {
      const is = value.startsWith(KNOB);
      setSettings({ laneKnob: is ? kept(trackId, value.slice(KNOB.length)) : '' });
      return is;
    },
  };
}

/** The knobs among the choices of Lane, with a dot for those that change under these clips. */
export function KnobOptions({ of: { lines }, song, clipIds }: { of: KnobLanes; song: Song; clipIds: readonly string[] }) {
  if (!lines.length) return null;
  const changed = new Set(changedKnobs(song, clipIds, true).map(k => knobKey(k.line)));
  return <optgroup label="Knobs">{lines.map(l => <option key={knobKey(l)} value={KNOB + knobKey(l)}>{l.module === MIX ? `${l.name} of the track` : l.name}{changed.has(knobKey(l)) ? ' •' : ''}</option>)}</optgroup>;
}

/** The button that takes the changes of the knob shown away from some clips. what: what they are, as "this clip". */
export function ClearKnob({ line, song, trackId, clipIds, what, edits }: { line: TrackLine; song: Song; trackId: string; clipIds: readonly string[]; what: string; edits: SongEdits }) {
  const some = changedKnobs(song, clipIds, true).some(k => knobKey(k.line) === knobKey(line));
  return (
    <button disabled={!some} title={`Removes the changes of ${line.name} under ${what}: the knob stays there as it was before. The rest of its line stays.`}
      onClick={() => edits.change(s => withoutKnobChanges(s, clipIds, { trackId, place: line }), `Removed changes of ${line.name}`)}>Clear</button>
  );
}

/** The strip. beats: how many the page shows, from `from`; clear: its button to clear it, for an editor with room at the left; within: the beats of the clip, outside which it is darker; part: the pixels drawn, where the whole may be too wide for a picture. */
export function KnobStrip({ beats, clear, within, part, ...of }: Omit<LineStripOf, 'own' | 'height'> & {
  beats: number; clear?: React.ReactNode; within?: { from: number; to: number }; part?: { x0: number; wide: number };
}) {
  const { line, song, trackId, zoom, from = 0 } = of, { name, pd, points } = line, x0 = part?.x0 ?? 0, wide = part?.wide ?? beats * zoom;
  const own = ownValueOf(song, song.tracks.find(t => t.id === trackId)!, line), strip = useLineStrip({ ...of, own, height: LANE_HEIGHT });
  return (
    <div className="roll-lane">
      {clear && (
        <div className="roll-lanehead">
          <b title={name}>{name}</b>
          {clear}
          <button aria-haspopup="menu" aria-label={`Menu of the line of ${name}`} title="Copy, clear or remove this line" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); strip.openMenu(r.left, r.bottom + 2); }}>⋯</button>
        </div>
      )}
      <div className="roll-lanearea ln-area" style={{ height: LANE_HEIGHT }} {...strip.area()}>
        <div className="ln-part" style={{ left: x0 }}><DrawnLine points={points} pd={pd} zoom={zoom} width={wide} from={from + x0 / zoom} height={LANE_HEIGHT} /></div>
        {within && <>
          <div className="roll-out" style={{ left: 0, width: Math.max(0, (within.from - from) * zoom) }} />
          <div className="roll-out" style={{ left: (within.to - from) * zoom, right: 0 }} />
        </>}
        {strip.inside}
      </div>
      {strip.menu}
    </div>
  );
}
