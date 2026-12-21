// Lines for the mix: a track's volume and pan, and the master volume, can follow lines along the song as knobs do (core/automation.ts).
// They are kept with what they move, in Track.auto and Song.auto, and only borrow it while the song plays. To the engine and the rows of
// the tracks view they are knobs of two made-up modules: MIX, one in each track, and MASTER, one in the song.
import { tidyLine, type Line, type PlayedLine } from './automation';
import { engineId, MASTER_PARAM, MIX_PARAMS, updateTrack, type MixLines, type Song, type Track } from './song';
import type { KnobPlace, TrackLine } from './trackLines';
import type { ParamDef } from './types';

/** The made-up module of a track whose knobs are its volume and pan. */
export const MIX = '~mix';
/** The made-up module, of no track, whose knob is the master volume. */
export const MASTER = '~master';

/** Which knob of the mix a line moves. */
export type MixParam = keyof typeof MIX_PARAMS;

/** Whether a place is a knob of the mix, not of an instrument. */
export const isMixPlace = (k: KnobPlace) => k.module === MIX || k.module === MASTER;

/** The definition of a knob of the mix. */
export const mixParamDef = (k: KnobPlace): ParamDef | undefined =>
  k.module === MASTER ? (k.param === 'vol' ? MASTER_PARAM : undefined) : k.module === MIX ? MIX_PARAMS[k.param as MixParam] : undefined;

/** The mix's own value of a knob: the track's volume or pan, or the master volume. */
export function mixValue(s: Song, trackId: string, k: KnobPlace): number | undefined {
  if (k.module === MASTER) return s.vol ?? 1;
  const t = s.tracks.find(x => x.id === trackId);
  return t && k.module === MIX && (k.param === 'vol' || k.param === 'pan') ? t[k.param] : undefined;
}

/** A track's lines of its volume and pan, as the tracks view lists them. */
export function mixLinesOf(t: Track): TrackLine[] {
  return (['vol', 'pan'] as const).flatMap(param => {
    const points = t.auto?.[param];
    return points?.length ? [{ module: MIX, param, pd: MIX_PARAMS[param], points, name: MIX_PARAMS[param].label }] : [];
  });
}

/** The song's line of its master volume, if it has one. */
export function masterLine(s: Song): TrackLine | undefined {
  const points = s.auto?.vol;
  return points?.length ? { module: MASTER, param: 'vol', pd: MASTER_PARAM, points, name: MASTER_PARAM.label } : undefined;
}

/** The line of a knob of the mix, if it has one. */
export function mixLineOf(s: Song, trackId: string, k: KnobPlace): Line | undefined {
  if (k.module === MASTER) return s.auto?.vol;
  return k.module === MIX ? s.tracks.find(t => t.id === trackId)?.auto?.[k.param as MixParam] : undefined;
}

/** Lines with one put in, or taken away for no points; none at all without any. */
function withPoints(lines: object | undefined, param: string, points: Line): Record<string, Line> | undefined {
  const next: Record<string, Line> = {};
  for (const [k, v] of Object.entries(lines ?? {}) as [string, Line | undefined][]) if (k !== param && v?.length) next[k] = v;
  if (points.length) next[param] = points;
  return Object.keys(next).length ? next : undefined;
}

/** The song with other points for a knob of the mix; none take its line away. Points are tidied as sanitizeSong would. */
export function putMixLine(s: Song, trackId: string, k: KnobPlace, points: Line): Song {
  const pd = mixParamDef(k);
  if (!pd) return s;
  const tidy = tidyLine(points, pd);
  if (k.module === MASTER) {
    const { auto: _old, ...rest } = s, auto = withPoints(s.auto, 'vol', tidy);
    return auto ? { ...rest, auto } : rest;
  }
  return updateTrack(s, trackId, ({ auto: _old, ...t }) => {
    const auto: MixLines | undefined = withPoints(_old, k.param, tidy);
    return auto ? { ...t, auto } : t;
  });
}

/** The lines of the mix as the engine plays them: each track's that is on, by the engine id of its MIX, and the master's. */
export function playedMixLines(s: Song): PlayedLine[] {
  const tracks = s.tracks.filter(t => !t.off).flatMap(t => mixLinesOf(t).map(l => ({ module: engineId(t.id, MIX), pd: l.pd, points: l.points })));
  const master = masterLine(s);
  return master ? [...tracks, { module: MASTER, pd: master.pd, points: master.points }] : tracks;
}
