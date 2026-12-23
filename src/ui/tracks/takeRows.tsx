// The takes of a track under each other, below its clips: a row for each, in which what plays is lit. A drag along a row picks that take for
// the stretch dragged over, a click for the whole piece, and the button at the left wherever the track has it. The song may play meanwhile.
// The rules are in core/takePicking.ts. See decision 104.
import { memo, useCallback, useMemo, useState } from 'react';
import { isAudioClip, type AudioClip } from '../../core/audioClips';
import { trackName, type Clip, type Track } from '../../core/song';
import { barBeat, type Tempo } from '../../core/songTime';
import { choiceCount, choiceNow, choicesOf, takesIn, withChoice } from '../../core/takeChoices';
import { pickTake } from '../../core/takePicking';
import { isWhole } from '../../core/takeRounds';
import { snapDown } from '../../core/timeline';
import { keptTexts, useLeft } from '../viewMemory';
import { ClipWave } from './clipWave';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import type { TimelineView } from './useClips';

/** The tracks whose takes show. */
export interface OpenTakes { has(trackId: string): boolean; toggle(trackId: string): void }

/** Which tracks show their takes, over a reload too. */
export function useOpenTakes(): OpenTakes {
  const [open, setOpen] = useState<readonly string[]>(() => keptTexts('takes'));
  useLeft('takes', open);
  const toggle = useCallback((id: string) => setOpen(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id])), []);
  return useMemo(() => ({ has: (id: string) => open.includes(id), toggle }), [open, toggle]);
}

/** The most takes that a clip of a track has to choose from; below 2 there is nothing to show. */
export const mostTakes = (t: Track) => t.clips.reduce((n, c) => (isAudioClip(c) ? Math.max(n, choiceCount(c.audio)) : n), 0);

/** What take k of a clip is called: its number, and whether only a part of a round was recorded. */
export function takeText({ audio }: AudioClip, k: number): string {
  const { take, round } = choicesOf(audio)[k], { rounds, secs } = takesIn(audio)[take];
  return `Take ${k + 1}${rounds && round !== undefined && !isWhole(rounds, round, secs) ? ' (a part)' : ''}`;
}

/** Take k of one clip, drawn as the clip would play it. */
const Piece = memo(function Piece({ clip, k, zoom, tempo }: { clip: AudioClip; k: number; zoom: number; tempo: Tempo }) {
  const c = useMemo(() => withChoice(clip, k), [clip, k]);
  return <ClipWave clip={c} take={c.audio!} zoom={zoom} tempo={tempo} />;
});

/** The rows. track: as it is shown, with a drag's change; grid: what a drag snaps to, in beats, unless Alt is held. */
export function TakeRows({ track, zoom, grid, beatsPerBar, tempo, view, draft, edits, onClose }: {
  track: Track; zoom: number; grid: number; beatsPerBar: number; tempo: Tempo; view: TimelineView; draft: Draft; edits: SongEdits; onClose(): void;
}) {
  // Those with nothing to choose stay out of the rows, as they would look like a part of take 1
  const clips = track.clips.filter(isAudioClip).filter(c => choiceCount(c.audio) > 1), name = trackName(track);
  const pick = (k: number, at: { from: number; to: number }) => edits.change(s => pickTake(s, track.id, k, at), `Picked take ${k + 1} on “${name}”`);
  const whole = (c: Clip) => ({ from: c.start, to: c.start + c.length });
  const down = (e: React.PointerEvent, k: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const first = view.beatAt(e.clientX), pressed = clips.find(c => first >= c.start && first < c.start + c.length && k < choiceCount(c.audio));
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      move: p => {
        // Every step of the grid that was touched, whole
        const now = view.beatAt(p.clientX), step = p.altKey ? 0 : grid, a = Math.max(0, Math.min(first, now)), b = Math.max(0, first, now);
        const from = snapDown(a, step), to = step ? snapDown(b, step) + step : b;
        draft.preview(s => pickTake(s, track.id, k, { from, to }));
      },
      drop: () => draft.commit(`Picked take ${k + 1} for a part of “${name}”`),
      cancel: () => draft.preview(null),
      click: () => { if (pressed && choiceNow(pressed.audio) !== k) pick(k, whole(pressed)); },
    });
  };
  return (
    <div className="tk-rows" role="group" aria-label={`Takes of ${name}`}>
      {Array.from({ length: mostTakes(track) }, (_, k) => {
        const having = clips.filter(c => k < choiceCount(c.audio)), all = having.every(c => choiceNow(c.audio) === k);
        return (
          <div className="ln-row tk-row" key={k}>
            <div className="trk-head ln-head">
              {k === 0
                ? <button className="ln-fold" aria-expanded="true" aria-label={`Hide the takes of ${name}`} title="Hide the takes. What you picked stays." onClick={onClose}>▾</button>
                : <span className="tk-gap" />}
              <span className="ln-name">Take {k + 1}</span>
              <button className={'tk-all' + (all ? ' on' : '')} aria-pressed={all} aria-label={`Play take ${k + 1} everywhere`} onClick={() => pick(k, { from: 0, to: Infinity })}
                data-tip={all ? 'This take plays wherever there is one.' : 'Plays this take from beginning to end. Then drag along the other takes to use parts of them.'}>All</button>
            </div>
            <div className="tl-lane tk-lane" onPointerDown={e => down(e, k)}>
              {having.map(c => {
                const on = choiceNow(c.audio) === k;
                return (
                  <div key={c.id} className={'tk-piece' + (on ? ' on' : '')} role="button" tabIndex={0} aria-pressed={on} style={{ left: c.start * zoom, width: c.length * zoom }}
                    aria-label={`${takeText(c, k)} at ${barBeat(c.start, beatsPerBar)}, ${+c.length.toFixed(2)} beats`}
                    onKeyDown={e => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      e.stopPropagation(); // else the song would start to play
                      if (!on) pick(k, whole(c));
                    }}>
                    <Piece clip={c} k={k} zoom={zoom} tempo={tempo} />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
