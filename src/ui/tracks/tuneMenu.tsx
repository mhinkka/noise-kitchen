// Putting recordings in tune: the little box that asks what to bend their notes to and how strongly, and says how far off they are. The rules are in
// core/takeTuning.ts, and the notes are found in a worker while the box is open.
import { useEffect, useMemo, useState } from 'react';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Melody } from '../../core/analysis/melody';
import { isAudioClip } from '../../core/audioClips';
import type { Song } from '../../core/song';
import { tuneChoices, tuned, TUNE_TO, type Tuned, type TuneTo } from '../../core/takeTuning';
import { placedClips } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import { useFieldFocus } from './fieldFocus';
import type { SongEdits } from './songEdits';

const NAMES: Record<TuneTo, string> = { key: 'the key of the song', chords: 'the chords of the song', semitones: 'the nearest semitone' };

/** What the box says of it. */
function aboutTuning({ notes, off, same, unheard, late }: Tuned, one: boolean): string {
  if (!notes && late) return 'Only the first three minutes of a recording are listened to, and this plays what comes after them.';
  if (!notes) return 'No notes could be followed. It works for one voice or instrument at a time, without much noise.';
  const cents = Math.round(off * 100), some = notes === 1 ? '1 note' : `${notes} notes`;
  return [
    same ? `${some}, in tune: nothing is left to change.` : `${some}, recorded ${cents} cents off on average (100 is a semitone).`,
    ...(unheard && !one ? [`${unheard === 1 ? 'One recording has' : `${unheard} recordings have`} no notes that could be followed.`] : []),
    ...(late ? ['Only the first three minutes of a recording are listened to.'] : []),
  ].join(' ');
}

/** The box, for the selected recordings. */
export function TuneMenu({ x, y, ctx, song, selected, edits, onClose }: { x: number; y: number; ctx: BaseAudioContext; song: Song; selected: readonly string[]; edits: SongEdits; onClose(): void }) {
  const can = tuneChoices(song), [to, setTo] = useState<TuneTo>(can[0]), [strength, setStrength] = useState('100'), field = useFieldFocus();
  const samples = [...new Set(placedClips(song, selected).flatMap(p => (isAudioClip(p.clip) ? [p.clip.audio.sample] : [])))].join(' ');
  const [heard, setHeard] = useState<ReadonlyMap<string, Melody | null> | null>(null);
  useEffect(() => {
    let open = true;
    void Promise.all(samples.split(' ').map(async id => [id, await soundAnalysis.melody(ctx, id).catch(() => null)] as const)).then(all => { if (open) setHeard(new Map(all)); });
    return () => { open = false; };
  }, [ctx, samples]);
  const part = Number(strength), right = part >= 10 && part <= 100;
  const done = useMemo(() => (heard && right ? tuned(song, selected, id => heard.get(id), { to, strength: part / 100 }) : null), [heard, right, part, to, song, selected]);
  const ready = !!done?.notes && !done.same;
  const apply = () => { if (heard && ready) edits.change(s => tuned(s, selected, id => heard.get(id), { to, strength: part / 100 }).song, selected.length === 1 ? 'Put a recording in tune' : 'Put recordings in tune'); };
  return (
    <ModuleMenu x={x} y={y} title="Put in tune" onClose={onClose} onPick={apply} items={[{ act: 'tune', label: 'Put in tune', keys: 'Enter', disabled: !ready }]}>
      <label className="tl-numberfield">Bend notes to
        <select value={to} onChange={e => setTo(e.target.value as TuneTo)}>
          {TUNE_TO.map(t => <option key={t} value={t} disabled={!can.includes(t)}>{NAMES[t]}{can.includes(t) ? '' : ' (it has none)'}</option>)}
        </select>
      </label>
      <label className="tl-numberfield">Strength
        <input ref={field} type="number" min={10} max={100} step={10} value={strength} aria-describedby="tl-tune-about" onChange={e => setStrength(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && ready) { e.preventDefault(); apply(); onClose(); } }} />
        %
      </label>
      <p id="tl-tune-about" className={'tl-fitabout' + (right && (!done || done.notes) ? '' : ' wrong')} role="status">
        {!right ? 'From 10 to 100: how much of the way each note goes. Less sounds more natural.' : done ? aboutTuning(done, selected.length === 1) : 'Listening to the notes…'}
      </p>
    </ModuleMenu>
  );
}
