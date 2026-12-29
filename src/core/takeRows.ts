// Which take is in which row, where the takes of a track are shown under each other. A take keeps its row along the track, also past a place where a part of
// it was deleted or something else was put into it, though it is then another in the order of that clip. Pure rules; ui/tracks/takeRows.tsx shows
// them, and core/takeParts.ts changes a row's take. See decision 224.
import { updateTrack, type Clip, type Song, type Track } from './song';
import { noteTakesIn } from './noteTakes';
import { choicesOf, takeCount, takesIn, type SpareTake } from './takeChoices';
import { roundsLeft } from './takeRounds';

/** Slack for clips that touch, in beats. */
const HAIR = 1e-4;

/** Where the rows can show: under the track on the timeline, or in the editor of its clips. */
export type TakesPlace = 'under' | 'editor';
/** Whether the takes of a track show under each other there. It is kept in the song, so that Undo covers it. */
export const takesShown = (t: Pick<Track, 'takesUnder' | 'takesHidden'>, place: TakesPlace) => (place === 'under' ? !!t.takesUnder : !t.takesHidden);
/** The song with them shown there, or hidden. */
export const withTakesShown = (s: Song, trackId: string, place: TakesPlace, on: boolean): Song => updateTrack(s, trackId, t => {
  if (takesShown(t, place) === on) return t;
  const { takesUnder, takesHidden, ...rest } = t, under = place === 'under' ? on : takesUnder, hidden = place === 'editor' ? !on : takesHidden;
  return { ...rest, ...(under ? { takesUnder: true } : {}), ...(hidden ? { takesHidden: true } : {}) };
});

/** What a clip has in a row: the clip, and which of its choices it is. */
export interface InRow { clip: Clip; k: number }

/** What tells a take from others, wherever a clip of it begins: the recording, how it is turned, the round, and where its first sound lies in the song. at: that beat. */
export const takeKey = (t: SpareTake, at: number, round?: number) => [t.sample, t.semis ?? 0, t.back ? 1 : 0, t.bpm ?? 0, round ?? '', Math.round(at * 1024)].join('|');

/** The same for a take of notes, which has an id. */
export const noteKey = (id: string) => `notes|${id}`;

/** The keys of all that a clip can play, in their order. */
function keysOf(c: Clip): string[] {
  if (!c.audio) return noteTakesIn(c).map(t => noteKey(t.id || c.id));
  const takes = takesIn(c.audio);
  return choicesOf(c.audio).map(({ take, round }) => takeKey(takes[take], c.start + c.audio!.at + takes[take].off, round));
}

/** Clips that hang together, each touching another. rows: the keys of the takes in each row; of: the row of each choice of a clip. */
interface Run { end: number; rows: Set<string>[]; of: Map<Clip, Set<string>[]> }

/** Gives each choice of a clip a row of its run: that of the same take before, or one that the clip leaves free, first where its order has it, or a new one. */
function place(run: Run, c: Clip, keys: readonly string[]) {
  const taken = new Set<Set<string>>();
  const found = keys.map(key => {
    const row = run.rows.find(r => r.has(key) && !taken.has(r));
    if (row) taken.add(row);
    return row;
  });
  let last = -1;
  const rows = found.map((row, i) => {
    if (row) { last = run.rows.indexOf(row); return row; }
    const free = run.rows.map((r, n) => (taken.has(r) ? -1 : n)).filter(n => n >= 0);
    const at = free.find(n => n > last) ?? free[free.length - 1], mine = at === undefined ? new Set<string>() : run.rows[at];
    if (at === undefined) run.rows.splice(last + 1, 0, mine);
    mine.add(keys[i]);
    taken.add(mine);
    last = run.rows.indexOf(mine);
    return mine;
  });
  run.of.set(c, rows);
  run.end = Math.max(run.end, c.start + c.length);
}

/** The rows of a track, the oldest take first, those of recordings before those of notes. Clips that have nothing to choose from are in them only where they touch others that have. */
export const takeRowsOf = (t: Pick<Track, 'clips'>): InRow[][] => (['audio', 'notes'] as const).flatMap(kind => rowsOf(t.clips.filter(c => c.kind === kind)));

/** A clip of notes with those that hold parts of the same takes and touch it, or touch one that does: what picking parts of takes made of one clip. */
export function runOf(t: Pick<Track, 'clips'>, id: string): Clip[] {
  const run = t.clips.filter(c => c.id === id), ids = new Set<string>(), takesOf = (c: Clip) => (c.takes ? noteTakesIn(c).map(x => x.id) : []);
  for (const c of run) {
    takesOf(c).forEach(x => ids.add(x));
    run.push(...t.clips.filter(x => !run.includes(x) && x.start <= c.start + c.length + HAIR && c.start <= x.start + x.length + HAIR && takesOf(x).some(y => ids.has(y))));
  }
  return run.sort((x, y) => x.start - y.start);
}

/** The rows of clips of one kind. */
function rowsOf(clips: readonly Clip[]): InRow[][] {
  const runs: Run[] = [];
  for (const c of [...clips].sort((a, b) => a.start - b.start)) {
    const keys = keysOf(c);
    // Whatever the takes in between, as each may have been replaced there
    let run = runs[runs.length - 1];
    if (!run || c.start > run.end + HAIR) runs.push(run = { end: 0, rows: [], of: new Map() });
    place(run, c, keys);
  }
  const out: InRow[][] = [];
  for (const { rows, of } of runs) {
    if (![...of.keys()].some(c => takeCount(c) > 1)) continue;
    for (const [clip, mine] of of) mine.forEach((row, k) => { const n = rows.indexOf(row); while (out.length <= n) out.push([]); out[n].push({ clip, k }); });
  }
  return out;
}

/** The keys of the takes in the rows above one. */
export const keysAbove = (rows: readonly InRow[][], row: number): ReadonlySet<string> => new Set(rows.slice(0, row).flatMap(r => r.map(({ clip, k }) => keysOf(clip)[k])));
/** Whether any round of a take is among some keys. at: the beat of its first sound. */
export const isAmong = (keys: ReadonlySet<string>, t: SpareTake, at: number) =>
  (t.rounds ? roundsLeft(t.rounds).some(round => keys.has(takeKey(t, at, round))) : keys.has(takeKey(t, at)));
