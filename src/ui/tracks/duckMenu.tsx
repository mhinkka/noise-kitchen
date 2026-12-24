// Ducking between tracks (core/ducking.ts) in the menu of a track: the list of tracks it can duck under, and the little menu that says how much,
// how fast it comes back, and whether only low sounds count. The depth is also a slider beside the sends (trackMix.tsx).
import { useRef } from 'react';
import { DUCK_DEPTH, DUCK_RELEASE, setDuck, usualDuck, type Duck } from '../../core/ducking';
import { trackName, type Track } from '../../core/song';
import { Amount } from '../menuAmount';
import { ModuleMenu, type MenuChild } from '../moduleMenu';
import type { SongEdits } from './songEdits';

/** How much softer, for the user. */
export const depthText = (db: number) => `−${Number.isInteger(db) ? db : db.toFixed(1)} dB`;

/** The tracks to duck under, as a list to choose from. sources: those there are; onChosen: opens the settings, once one is chosen. */
export function duckChoices(t: Track, sources: readonly Track[], edits: SongEdits, onChosen: () => void): MenuChild {
  const name = trackName(t);
  return {
    onChange: () => () => {},
    read: () => ({ entries: [
      { key: 'none', label: 'Nothing', cur: !t.duck, sep: true, onSelect: () => { if (t.duck) edits.change(s => setDuck(s, t.id, undefined), `Stopped the ducking of “${name}”`); } },
      ...sources.map(x => ({
        key: x.id, label: trackName(x), color: x.color, cur: t.duck?.by === x.id,
        onSelect: () => {
          if (t.duck?.by !== x.id) edits.change(s => setDuck(s, t.id, t.duck ? { ...t.duck, by: x.id, low: usualDuck(x).low } : usualDuck(x)), `Made “${name}” duck under “${trackName(x)}”`);
          onChosen();
        },
      })),
    ] }),
  };
}

/** The settings of a track's ducking. sources: the tracks it could duck under. */
export function DuckMenu({ x, y, track: t, sources, edits, onClose }: { x: number; y: number; track: Track; sources: readonly Track[]; edits: SongEdits; onClose(): void }) {
  /** What was changed last: moving the same slider again goes into the same undo step. */
  const last = useRef('');
  const { duck } = t, by = sources.find(x => x.id === duck?.by);
  if (!by || !duck) return null;
  const turn = (what: string, change: Partial<Duck>) => {
    if (last.current !== what) edits.begin(`Changed ${what} of “${trackName(t)}” under “${trackName(by)}”`);
    last.current = what;
    edits.set(s => { const now = s.tracks.find(x => x.id === t.id)?.duck; return now ? setDuck(s, t.id, { ...now, ...change }) : s; });
  };
  return (
    <ModuleMenu x={x} y={y} title={`${trackName(t)} ducks under ${trackName(by)}`} items={[]} onPick={() => {}} onClose={onClose}>
      <div className="hum">
        <Amount label="Depth" tip={`How much softer this track gets while ${trackName(by)} sounds. Softer hits duck it less. Double-click for the usual amount.`}
          value={duck.depth} min={DUCK_DEPTH.min} max={DUCK_DEPTH.max} step={0.5} usual={DUCK_DEPTH.usual} text={depthText(duck.depth)} onChange={depth => turn('the depth of the ducking', { depth })} />
        <Amount label="Release" tip="How long it takes to swell back. Short keeps it out of the way of a kick drum, unnoticed; long makes the pumping sound of dance music. Double-click for the usual time."
          value={duck.release} min={DUCK_RELEASE.min} max={DUCK_RELEASE.max} step={0.01} usual={DUCK_RELEASE.usual} text={`${Math.round(duck.release * 1000)} ms`} onChange={release => turn('the release of the ducking', { release })} />
        <div className="hum-end">
          <button className={'trk-tog duck-low' + (duck.low ? ' on' : '')} aria-pressed={!!duck.low} onClick={() => { last.current = ''; turn('what is heard for the ducking', { low: !duck.low }); last.current = ''; }}
            title="Low sounds only: duck under the kick drum of a drum kit, and not under its snare and hi-hats. Switch off to duck under everything the track plays."><i className="swled" />Low sounds only</button>
          <button onClick={onClose}>Done</button>
        </div>
        <p className="hum-note">The volume of {trackName(by)} makes no difference: turned down to nothing, it still ducks this track. Mute stops that.</p>
      </div>
    </ModuleMenu>
  );
}
