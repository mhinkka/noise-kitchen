// The assistant's operation that draws the line a knob follows along the song (part of edit_song): a filter that opens slowly, an echo that
// swells, a fade of a track or of the whole song. The rules of lines are in core/automation.ts, and where they are kept in trackLines.ts.
import { beatOfBar } from '../bars';
import { canAutomate, type Line } from '../automation';
import type { LanePoint } from '../lanes';
import { MASTER, MIX } from '../mixLines';
import { MAX_MASTER_VOL, MAX_TRACK_VOL, trackName, type Song } from '../song';
import { SubPath } from '../subPath';
import { knobAt, lineAtPlace, putLine, type KnobPlace } from '../trackLines';
import type { Change } from './operations';
import { Fields } from './opFields';
import { knobIn, knobValue, moduleIn } from './patchParts';
import { moduleLabel } from './songReader';
import { ToolInputError, trackIn } from './toolInput';

/** The most points one line may be given, far more than a drawn movement needs, and the last bar one can be in. */
const MOST_POINTS = 500, MAX_BAR = 10_000;

/** What a line moves: where it is kept, its name in a change, how a value is read, and what the change shows. */
interface Target { track: string; place: KnobPlace; name: string; value(f: Fields): number; shows: Omit<Change, 'text'> }

/** A percentage as a part of one. */
const percent = (min: number, max: number) => (f: Fields) => f.num('value', min, max) / 100;

/** What the operation names: the master volume without a track, a track's volume or pan without a module, or a module's knob. */
function targetOf(s: Song, f: Fields): Target {
  const knob = f.str('knob'), k = knob.trim().toLowerCase();
  if (!f.has('track')) {
    if (f.has('module') || k !== 'volume') throw new ToolInputError('setLine without a track moves the master volume: its knob is “volume”. For any other knob give the track.');
    return { track: '', place: { module: MASTER, param: 'vol' }, name: 'the master volume', value: percent(0, MAX_MASTER_VOL * 100), shows: {} };
  }
  const t = trackIn(s, f.str('track')), of = `“${trackName(t)}”`;
  if (!f.has('module')) {
    if (k !== 'volume' && k !== 'pan') throw new ToolInputError('setLine without a module moves the track’s “volume” or “pan”. For a knob of its instrument give the module’s id.');
    return {
      track: t.id, place: { module: MIX, param: k === 'pan' ? 'pan' : 'vol' }, name: `the ${k} of ${of}`,
      value: k === 'pan' ? percent(-100, 100) : percent(0, MAX_TRACK_VOL * 100), shows: { track: t.id },
    };
  }
  const ids = f.str('module').split('/'), id = ids.pop()!, path = SubPath.of(ids), level = path.in(t.instrument);
  if (!level) throw new ToolInputError(`“${ids.join('/')}” leads to no sub-patch of ${of}. Name a module inside one as subPatchId/moduleId.`);
  const m = moduleIn(level, id), pd = knobIn(m, knob);
  if (!canAutomate(pd)) throw new ToolInputError(`${pd.label || pd.id} of ${moduleLabel(m)} cannot follow a line. Set it with setKnob.`);
  return {
    track: t.id, place: knobAt(path, m, pd.id), name: `${pd.label || pd.id} of ${moduleLabel(m)} in ${of}`,
    value: p => knobValue(m, pd, p.raw('value')), shows: { track: t.id, module: m.id, ...(ids.length ? { path: ids } : {}) },
  };
}

/** The points given, each a bar and a value. */
function pointsOf(s: Song, target: Target, list: unknown[]): Line {
  if (list.length > MOST_POINTS) throw new ToolInputError(`setLine takes at most ${MOST_POINTS} points: it moves straight from one to the next, so few are needed.`);
  return list.map((x, i): LanePoint => {
    const f = new Fields((x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as Record<string, unknown>, `setLine, point ${i + 1}`);
    const at = beatOfBar(s, f.num('bar', 1, MAX_BAR)), value = target.value(f);
    f.done();
    return [at, value];
  });
}

/** Applies setLine: the song after it, and what it did. */
export function applyLineOp(s: Song, f: Fields): { song: Song; change: Change } {
  const target = targetOf(s, f), points = pointsOf(s, target, f.list('points')), { track, place, name, shows } = target;
  if (!points.length && !lineAtPlace(s, track, place)?.length) throw new ToolInputError(`There is no line to remove for ${name}.`);
  return { song: putLine(s, track, place, points), change: { text: `${points.length ? 'Drew the line' : 'Removed the line'} of ${name}`, ...shows } };
}
