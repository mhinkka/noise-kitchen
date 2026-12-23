// The panel of TRIGS (modules/trigs.ts).
import { useRef } from 'react';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { TempoK } from '../tempoKnob';
import { changedModule } from '../../core/undoLabels';
import { type TrigsAudio, cell, STEP_IDS, ROW_IDS, outOf } from '../../modules/trigs';

/** The grid: click a cell to light or clear it, or drag across cells to paint several. */
function Grid() {
  const { mod, a } = usePanel();
  const audio = useAudio<TrigsAudio>();
  const cols = useRef<(HTMLDivElement | null)[]>([]);
  /** While painting: the value being painted. */
  const paint = useRef<number | null>(null);
  useRaf(() => {
    const cur = audio()?.current() ?? -1;
    cols.current.forEach((c, i) => c?.classList.toggle('lit', i === cur));
  });
  const len = Math.round(mod.params.len);
  const set = (r: number, s: number, v: number) => { if ((mod.params[cell(r, s)] >= 0.5 ? 1 : 0) !== v) a.setParam(mod.id, cell(r, s), v); };
  const stop = () => { paint.current = null; };
  return (
    <div className="trgrid" role="grid" aria-label="Trigger grid" onPointerUp={stop} onPointerLeave={stop}>
      <div className="trlights" aria-hidden="true">
        {STEP_IDS.map(s => <div key={s} ref={el => { cols.current[s] = el; }} className={s >= len ? 'off' : undefined} />)}
      </div>
      {ROW_IDS.map(r => (
        <div key={r} className="trrow" role="row">
          <span className="trname">{r + 1}</span>
          <div className="trcells">
            {STEP_IDS.map(s => {
              const on = mod.params[cell(r, s)] >= 0.5;
              return (
                <button key={s} role="gridcell" aria-pressed={on} aria-label={`Row ${r + 1}, step ${s + 1}`}
                  className={'trc' + (on ? ' on' : '') + (s % 4 === 0 ? ' beat' : '') + (s >= len ? ' past' : '')}
                  onPointerDown={e => {
                    if (e.button !== 0) return;
                    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); // let the drag reach other cells
                    a.begin(changedModule(mod));
                    paint.current = on ? 0 : 1;
                    set(r, s, paint.current);
                  }}
                  onPointerEnter={() => { if (paint.current !== null) set(r, s, paint.current); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.begin(changedModule(mod)); set(r, s, on ? 0 : 1); } }} />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The panel of TRIGS. */
export default function TrigsPanel() {
  const { a } = usePanel();
  return <>
    <Knobs cols={4}>
      <TempoK size="sm" clock="clk" />
      <K p="swing" size="sm" />
      <K p="len" size="sm" />
      <T p="run" className="sw run" labels={['Run', 'Stop']} onToggle={() => a.engine.resume()} />
    </Knobs>
    <Grid />
    <Grow />
    <PortRow>
      <Ins cols={2}><J p="clk" /><J p="rst" /></Ins>
      <Outs cols={4}>{ROW_IDS.map(r => <J key={r} p={outOf(r)} out />)}</Outs>
    </PortRow>
  </>;
}
