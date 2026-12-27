// The sounds of a recording for the tracks rebuilt from it: cut out in a worker once asked for, listed under their part to be heard first, and kept as samples
// when the tracks are made. The rules are in core/recordedSounds.ts. See decision 165.
import { useEffect, useState } from 'react';
import { soundAnalysis } from '../../audio/soundAnalysis';
import { bufferOf } from '../../audio/zoneSounds';
import type { AloneSound } from '../../core/analysis/aloneHeard';
import { timeText } from '../../core/analysis/words';
import type { RebuildHeard } from '../../core/rebuilt';
import { chosenSounds, soundFile, soundName, soundsAbout, soundsInstrument, standsAlone, type SampledPart } from '../../core/recordedSounds';
import type { SongKey } from '../../core/scales';
import type { Patch } from '../../core/types';
import { useSampleListening } from '../samples/samplePreview';
import { keepTake } from './audioTakes';

/** The sounds found, by their part, with their sample rate. */
type Found = Record<SampledPart, readonly AloneSound[]> & { rate: number };

/** The sounds, and which moment of each is chosen. found: undefined until they are asked for and cut out, null if the recording cannot be read. */
export interface RecordedSounds {
  found: Found | null | undefined;
  /** Whether a part can be played by them: false once it is known that it has none. */
  has(part: SampledPart): boolean;
  /** The list of a part's sounds, with buttons to hear each and to try another moment. */
  list(part: SampledPart): React.ReactNode;
  /** Keeps the sounds of a part as samples, and gives the instrument that plays them. */
  instrument(part: SampledPart, name: string): Promise<{ patch: Patch; warning?: string }>;
}

/** The sounds of a sample for what was heard in it. wanted: whether to cut them out, which waits until it is so. */
export function useRecordedSounds(ctx: BaseAudioContext, sample: string, heard: RebuildHeard | undefined, wanted: boolean, key?: SongKey): RecordedSounds {
  const [at, setAt] = useState<{ of: RebuildHeard; found: Found | null }>(), [picks, setPicks] = useState<Partial<Record<SampledPart, Record<number, number>>>>({}), listening = useSampleListening();
  const found = at && at.of === heard ? at.found : undefined, missing = wanted && !!heard && found === undefined;
  useEffect(() => {
    if (!missing || !heard) return;
    let open = true;
    void soundAnalysis.alone(ctx, sample, { drums: heard.drums.notes, lines: [heard.bass.notes, heard.lead.notes] }).catch(() => null).then(s => {
      if (!open) return;
      setPicks({});
      setAt({ of: heard, found: s && { drums: s.drums, bass: s.lines[0], lead: s.lines[1], rate: s.rate } });
    });
    return () => { open = false; };
  }, [ctx, sample, heard, missing]);
  const chosen = (part: SampledPart) => chosenSounds(found?.[part] ?? [], picks[part]);
  return {
    found, has: part => found === undefined || !!found?.[part].length,
    list: part => {
      if (found === undefined) return <p className="empty" role="status">Looking for moments where they are heard alone…</p>;
      const own = found?.[part] ?? [], now = chosen(part);
      if (!found || !own.length) return <p className="empty" role="status">No moment is long enough to cut a sound out of.</p>;
      return <>
        <p className="empty" role="status">{soundsAbout(part, now)}</p>
        <ul className="recsounds">{own.map((s, i) => {
          const name = soundName(part, s, key), { moment } = now[i], id = `${part} ${s.pitch}`, playing = listening.playing === id;
          return (
            <li key={s.pitch}>
              <button onClick={() => listening.toggle(id, () => bufferOf(moment.channels, found.rate))} aria-label={playing ? `Stop ${name}` : `Hear ${name}`}>{playing ? '■' : '▶'}</button>
              <b>{name}</b><span className={standsAlone(part, moment) ? '' : 'mixed'}>{standsAlone(part, moment) ? 'nearly alone' : 'with traces of others'}, at {timeText(moment.at)}{moment.loop ? ', goes on while held' : ''}</span>
              {s.moments.length > 1 && <button onClick={() => { listening.stop(); setPicks(p => ({ ...p, [part]: { ...p[part], [s.pitch]: ((p[part]?.[s.pitch] ?? 0) + 1) % s.moments.length } })); }} data-tip="Takes it from another place in the recording.">Another</button>}
            </li>
          );
        })}</ul>
      </>;
    },
    instrument: async (part, name) => {
      const now = chosen(part), samples: string[] = [];
      let warning: string | undefined;
      for (const [i, c] of now.entries()) {
        const kept = await keepTake(ctx, `${soundName(part, found![part][i], key)} of ${name}`, soundFile(c, found!.rate));
        samples.push(kept.sample);
        warning ??= kept.warning;
      }
      return { patch: soundsInstrument(part, `${part === 'drums' ? 'Drums' : part === 'bass' ? 'Bass' : 'Lead'} of ${name}`, now, samples), warning };
    },
  };
}
