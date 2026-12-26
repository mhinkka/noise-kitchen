// Taking the silence out of recordings: the little box that asks what counts as silence, and says what would go. The rules are in core/silence.ts,
// and the level of the recordings along the way is found in a worker while the box is open.
import { useEffect, useMemo, useState } from 'react';
import { levelsOfSamples } from '../../audio/soundAnalysis';
import { MOST_CUTS } from '../../core/hits';
import { guessUnder, MAX_QUIET, MAX_UNDER, MIN_QUIET, MIN_UNDER, USUAL_QUIET, withoutSilence, type LevelCourse, type Unsilenced } from '../../core/silence';
import type { Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import { useFieldFocus } from './fieldFocus';
import type { SongEdits } from './songEdits';

/** Silences, in words. */
const silences = (n: number) => (n === 1 ? '1 silence' : `${n} silences`);

/** What the box says of it. */
function aboutSilence({ gone, secs, silent, unknown, parts }: Unsilenced): string {
  if (silent) return 'All of it is that quiet. Take a larger number of dB.';
  if (!gone) return unknown ? 'The recording is not in this browser.' : 'There is no silence like that to take out.';
  if (parts.length > MOST_CUTS) return `That would leave ${parts.length} pieces, and ${MOST_CUTS} at once is the most. Let a silence be longer.`;
  return `Takes out ${silences(gone)}, ${secs.toFixed(1)} seconds in all, and leaves ${parts.length === 1 ? '1 piece' : `${parts.length} pieces`}.${unknown ? ' Some recordings are not in this browser and stay as they are.' : ''}`;
}

/** The box, for the selected recordings. onDone is given the clips that are left. */
export function SilenceMenu({ x, y, ctx, song, selected, edits, onDone, onClose }: { x: number; y: number; ctx: BaseAudioContext; song: Song; selected: readonly string[]; edits: SongEdits; onDone(parts: readonly string[], said: string): void; onClose(): void }) {
  const [under, setUnder] = useState<string | null>(null), [least, setLeast] = useState(String(USUAL_QUIET)), field = useFieldFocus();
  const samples = [...new Set(placedClips(song, selected).flatMap(p => p.clip.audio?.sample ?? []))].join(' ');
  const [courses, setCourses] = useState<ReadonlyMap<string, LevelCourse> | null>(null);
  useEffect(() => {
    let open = true;
    void levelsOfSamples(ctx, samples.split(' ')).then(found => { if (open) setCourses(found); });
    return () => { open = false; };
  }, [ctx, samples]);
  // Until the user says otherwise, as the noise of the recordings suggests
  const shown = under ?? (courses ? String(guessUnder([...courses.values()])) : ''), db = Number(shown), secs = Number(least);
  const right = shown !== '' && least !== '' && db >= MIN_UNDER && db <= MAX_UNDER && secs >= MIN_QUIET && secs <= MAX_QUIET;
  const done = useMemo(() => (courses && right ? withoutSilence(song, selected, id => courses.get(id), { under: db, least: secs }) : null), [courses, right, song, selected, db, secs]);
  const ready = !!done?.gone && done.parts.length <= MOST_CUTS;
  const apply = () => {
    if (!done || !ready) return;
    edits.change(s => (s === song ? done.song : withoutSilence(s, selected, id => courses!.get(id), { under: db, least: secs }).song), selected.length === 1 ? 'Took the silence out of a recording' : 'Took the silence out of recordings');
    onDone(done.parts, `Took out ${silences(done.gone)}. What sounds stayed where it was; pull an edge to bring some back.`);
  };
  const onKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && ready) { e.preventDefault(); apply(); onClose(); } };
  return (
    <ModuleMenu x={x} y={y} title="Remove silence" onClose={onClose} onPick={apply} items={[{ act: 'silence', label: 'Remove silence', keys: 'Enter', disabled: !ready }]}>
      <label className="tl-numberfield">Quieter than its loudest by
        <input ref={field} type="number" min={MIN_UNDER} max={MAX_UNDER} step={1} value={shown} aria-describedby="tl-silence-about" onChange={e => setUnder(e.target.value)} onKeyDown={onKeyDown} />
        dB
      </label>
      <label className="tl-numberfield">For at least
        <input type="number" min={MIN_QUIET} max={MAX_QUIET} step={0.1} value={least} aria-describedby="tl-silence-about" onChange={e => setLeast(e.target.value)} onKeyDown={onKeyDown} />
        seconds
      </label>
      <p id="tl-silence-about" className={'tl-fitabout' + (!courses || (right && done && !done.silent) ? '' : ' wrong')} role="status">
        {!courses ? 'Listening to the recording…' : !right ? `From ${MIN_UNDER} to ${MAX_UNDER} dB, and from ${MIN_QUIET} to ${MAX_QUIET} seconds.` : aboutSilence(done!)}
      </p>
    </ModuleMenu>
  );
}
