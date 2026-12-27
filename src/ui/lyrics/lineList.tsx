// The lines of the lyrics, one under another, with one of them kept in the middle: the one sung now, or the one that waits for its time.
// Whoever scrolls by hand is left alone until they ask to go back to it.
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { isSung, type LyricLine } from '../../core/lyrics';
import { calm } from '../calm';

/** The furthest the list glides, in lines: further, as when the song goes back to its start, it jumps. */
const GLIDE = 4;

/** The list. at: the line to keep in the middle, or null for the top; lit: how many of its characters are sung already, where that is known; back: what the button says that goes back to it; classOf: more classes for a line;
 * before: what stands before a line, if anything; tip: what a press on a line does; canPress: whether it does anything; rest: what stands in place of a rest while it is the line now, or over the first line before that. */
export function LineList({ lines, at, lit = null, back, classOf, before, tip, canPress = () => true, rest, onPress }: {
  lines: readonly LyricLine[]; at: number | null; lit?: number | null; back: string; tip: string;
  classOf(line: LyricLine, index: number): string; before?(line: LyricLine, index: number): React.ReactNode;
  canPress?(line: LyricLine): boolean; rest?: React.ReactNode; onPress(index: number): void;
}) {
  const box = useRef<HTMLDivElement>(null), last = useRef<number | null>(null);
  const [follows, setFollows] = useState(true);
  useLayoutEffect(() => {
    const el = box.current, from = last.current;
    if (!el || !follows) return;
    last.current = at;
    const line = at === null ? null : el.querySelector<HTMLElement>(`[data-line="${at}"]`);
    const near = from !== null && at !== null && at !== from && Math.abs(at - from) <= GLIDE;
    el.scrollTo({ top: line ? line.offsetTop - (el.clientHeight - line.offsetHeight) / 2 : 0, behavior: near && !calm() ? 'smooth' : 'auto' });
  }, [at, follows, lines]);
  const leave = () => setFollows(false);

  return (
    <div className="ly-lines">
      <div className="ly-scroll" ref={box} onWheel={leave} onTouchMove={leave}>
        {at === null && rest && <div className="ly-intro">{rest}</div>}
        {lines.map((line, i) => (
          <Line key={i} index={i} text={isSung(line) ? line.text : line.beat === undefined ? '' : '· · ·'} className={classOf(line, i)} current={i === at} lit={i === at ? lit : null}
            before={before?.(line, i)} rest={i === at && !isSung(line) ? rest : undefined} tip={canPress(line) ? tip : undefined} onPress={index => { setFollows(true); onPress(index); }} />
        ))}
      </div>
      {!follows && <button className="ly-back" onClick={() => setFollows(true)}>{back}</button>}
    </div>
  );
}

/** One line. tip: what a press on it does; without it, it cannot be pressed. */
const Line = memo(function Line({ index, text, className, current, lit, before, rest, tip, onPress }: { index: number; text: string; className: string; current: boolean; lit: number | null; before?: React.ReactNode; rest?: React.ReactNode; tip?: string; onPress(index: number): void }) {
  if (!text) return <div className="ly-gap" data-line={index} />;
  return (
    <button className={`ly-line ${className}`} data-line={index} aria-current={current || undefined} aria-disabled={!tip || undefined} title={tip} onClick={() => { if (tip) onPress(index); }}>
      {before}{rest ?? <span dir="auto">{lit === null ? text : <><b className="ly-lit">{text.slice(0, lit)}</b>{text.slice(lit)}</>}</span>}
    </button>
  );
});
