// The line under the rows of the drum editor that tells of drums without a row: those the clip has hits of, and those just played. So that nothing is heard
// that the view keeps silent about.
import { drumNameTip } from '../drumTip';
import { useDrumNames } from '../kit/drumNames';
import type { HiddenDrums } from './useDrumRows';

/** The line, or nothing where no drum is hidden. held: the drums sounding by hand now, which light up; onShow: gives drums a row. */
export function HiddenDrumsLine({ hidden: { hits, played }, held, onShow }: { hidden: HiddenDrums; held: ReadonlySet<number>; onShow(drums: readonly number[]): void }) {
  const name = useDrumNames();
  if (!hits.length && !played.length) return null;
  const names = (drums: readonly number[]) => drums.map((d, i) => <span key={d} {...drumNameTip(d, name(d))} className={held.has(d) ? 'dn' : undefined}>{name(d)}{i < drums.length - 1 ? ', ' : ''}</span>);
  return (
    <div className="roll-hidden" role="status">
      {!!hits.length && <p>{hits.length === 1 ? 'Another drum has' : `${hits.length} more drums have`} hits in this clip: {names(hits)}.</p>}
      {!!played.length && <p>Played, but not shown: {names(played)}.</p>}
      <button onClick={() => onShow([...hits, ...played])} title={`Gives ${hits.length + played.length === 1 ? 'it a row' : 'them rows'}. Until then, selecting all and quantizing leave ${hits.length + played.length === 1 ? 'it' : 'them'} alone.`}>Show {hits.length + played.length === 1 ? 'it' : 'them'}</button>
    </div>
  );
}
