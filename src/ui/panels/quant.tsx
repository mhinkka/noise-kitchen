// The panel of QUANT (modules/quant.ts).
import { useRef, useState } from 'react';
import { NOTE_NAMES } from '../../core/params';
import { SCALES } from '../../core/scales';
import { usePanel, useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import { changedKnob, changedModule } from '../../core/undoLabels';
import { NOTE_IDS, type QuantAudio } from '../../modules/quant';

const BLACK = new Set([1, 3, 6, 8, 10]);
/** Left edge of each black key, as a share of the keyboard width. */
const BLACK_LEFT: Record<number, number> = { 1: 0.095, 3: 0.24, 6: 0.523, 8: 0.666, 10: 0.81 };
/** Scales for the quick-pick buttons: name and the notes in it. */
const QUICK: [string, readonly number[]][] = [
  ['Chrom', NOTE_IDS], ['Major', SCALES.major.notes], ['Minor', SCALES.minor.notes], ['Penta', SCALES.minorpenta.notes],
];

/** The tooltip of what the Song knob puts out of use. */
const BY_SONG = 'The song chooses the notes now, and the lit keys show them. Turn Song to Off to choose them here.';

/** The panel of QUANT. */
export default function QuantPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<QuantAudio>();
  const keys = useRef<(HTMLButtonElement | null)[]>([]);
  /** Whether the song chooses the notes: the keys then only show them. */
  const [song, setSong] = useState(false);
  useRaf(() => {
    setSong(audio()?.bySong() ?? false);
    const n = audio()?.note() ?? -1, allowed = audio()?.allowed();
    keys.current.forEach((k, i) => { k?.classList.toggle('play', i === n); k?.classList.toggle('now', !!allowed?.includes(i)); });
  });
  const toggleNote = (n: number, on: boolean) => { if (song) return; a.begin(changedKnob(mod, 'n' + n)); a.setParam(mod.id, 'n' + n, on ? 0 : 1); };
  const pickScale = (notes: readonly number[]) => { if (song) return; a.begin(changedModule(mod)); NOTE_IDS.forEach(n => a.setParam(mod.id, 'n' + n, notes.includes(n) ? 1 : 0)); };
  const whites = NOTE_IDS.filter(n => !BLACK.has(n));
  return <>
    <div className={'qkb' + (song ? ' song' : '')} role="group" aria-label="Notes to quantize to">
      {[...whites, ...[...BLACK]].map(n => {
        const on = mod.params['n' + n] >= 0.5, black = BLACK.has(n);
        return (
          <button key={n} ref={el => { keys.current[n] = el; }} aria-pressed={on} aria-disabled={song} aria-label={`Note ${NOTE_NAMES[n]}`}
            className={(black ? 'qb' : 'qw') + (on ? ' on' : '')}
            style={black ? { left: BLACK_LEFT[n] * 100 + '%' } : undefined}
            data-tip-title={song ? `QUANT ${NOTE_NAMES[n]}` : `QUANT ${NOTE_NAMES[n]}: ${on ? 'on' : 'off'}`} data-tip={song ? BY_SONG : spec.doc.params['n' + n]}
            onClick={() => toggleNote(n, on)}><i>{NOTE_NAMES[n]}</i></button>
        );
      })}
    </div>
    <div className="tgs qscales">
      {QUICK.map(([name, notes]) => (
        <button key={name} className="tg" aria-disabled={song} data-tip-title={`QUANT ${name}`} data-tip={song ? BY_SONG : spec.doc.extra?.[name]?.text}
          onClick={() => pickScale(notes)}>{name}</button>
      ))}
    </div>
    <Knobs cols={2}><K p="offset" /><K p="song" /></Knobs>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}
