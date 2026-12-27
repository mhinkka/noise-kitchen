// Finding the tempo, the bars, the key and the chords of a recording: the dialog that shows what was heard, lets it be put right and checked by ear with
// clicks, and makes the song fit it. The music is heard in a worker while the dialog is open; the rules are in core/analysis/musicHeard.ts and core/heardSong.ts.
import { useEffect, useMemo, useState } from 'react';
import { withClicks } from '../../audio/beatClicks';
import { getBuffer } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import { countedAs, type MusicHeard } from '../../core/analysis/musicHeard';
import { heardChords, heardFrom, withHeard } from '../../core/heardSong';
import { barNumberAt } from '../../core/bars';
import { keyName, type SongKey } from '../../core/scales';
import type { Song } from '../../core/song';
import { movedKey } from '../../core/songKey';
import { placedClips } from '../../core/timeline';
import { useSampleListening } from '../samples/samplePreview';
import { SmallDialog } from '../smallDialog';
import type { SongEdits } from './songEdits';

/** The bars to choose from, in beats. */
const BARS = [2, 3, 4, 5, 6, 7];
/** How many bars of chords are shown. */
const SHOWN = 32;

/** The dialog, for one recording. onClose must stay the same while it is open. */
export function TempoDialog({ ctx, song, clipId, edits, flash, onClose }: { ctx: BaseAudioContext; song: Song; clipId: string; edits: SongEdits; flash(text: string): void; onClose(): void }) {
  const take = placedClips(song, [clipId])[0]?.clip.audio, sample = take?.sample ?? '', semis = Math.round(take?.semis ?? 0);
  const [heard, setHeard] = useState<MusicHeard | 'missing' | null>(null), [done, setDone] = useState(0), [sound, setSound] = useState<AudioBuffer | null>(null);
  /** What the user chose: which tempo, how many half beats later the bars begin, their length, and which key; undefined for as heard. */
  const [pick, setPick] = useState(0), [halves, setHalves] = useState(0), [perBar, setPerBar] = useState<number>(), [keyAt, setKeyAt] = useState(0), [chords, setChords] = useState(true);
  const listening = useSampleListening();
  useEffect(() => {
    let open = true;
    void Promise.all([soundAnalysis.musicOf(ctx, sample, d => { if (open) setDone(d); }), getBuffer(ctx, sample)]).catch(() => [null, null] as const)
      .then(([found, buffer]) => { if (open) { setHeard(found ?? 'missing'); setSound(buffer ?? null); } });
    return () => { open = false; };
  }, [ctx, sample]);
  const music = heard === 'missing' ? null : heard, base = music?.ways[pick];
  const way = useMemo(() => (music && base ? (halves || (perBar && perBar !== base.beat.perBar) ? countedAs(music.course, base, { halves, perBar }) : base) : undefined), [music, base, halves, perBar]);
  const keys: (SongKey | undefined)[] = [...(way?.harmony.keys.map(k => movedKey(k.key, semis)) ?? []), undefined], key = keys[Math.min(keyAt, keys.length - 1)];
  const next = useMemo(() => (way ? withHeard(song, clipId, { way, key, chords }) : undefined), [song, clipId, way, key?.root, key?.scale, chords]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Changes how it is counted; the clicks heard until then are no longer true. */
  const count = (fn: () => void) => { listening.stop(); fn(); };
  const use = () => {
    if (!way || !next) return;
    edits.change(s => withHeard(s, clipId, { way, key, chords })?.song ?? s, 'Made the song fit a recording');
    flash(`The song goes at ${Math.round(next.bpm)} bpm with the recording${next.changes ? `, with ${next.changes} tempo changes that follow it` : ''}. Its first whole bar is bar ${barNumberAt(next.song, next.bar)}.`);
    onClose();
  };
  const listen = () => { if (sound && way) listening.toggle(sample, () => withClicks(sound, way.beat), heardFrom(song, clipId)); };
  const about = heard === 'missing' ? 'The recording is not in this browser, or cannot be read.'
    : music && !music.ways.length ? 'No beat was found: nothing in it comes back evenly enough.'
    : music && !music.sure ? 'More than one tempo fits: listen with clicks before you use it.' : 'Listen with clicks to check it.';
  return (
    <SmallDialog id="heard-title" title="Find tempo and chords" className="heard-dialog" onCancel={onClose} resizable={{ w: 320, h: 300 }} buttons={<>
      <button disabled={!sound || !way} onClick={listen}>{listening.playing ? 'Stop' : 'Listen with clicks'}</button>
      <button className="heard-use" disabled={!next} onClick={use}>Use</button>
      <button onClick={onClose}>Cancel</button>
    </>}>
      {!heard ? <>
        <p className="empty">Listening to the recording…</p>
        <progress className="bounce-bar" value={done} max={1} aria-label="Listening" />
      </> : <p className="empty" role="status">{about}</p>}
      {music && way && base && <>
        <div className="heard-form">
          <label>Tempo
            <select value={pick} onChange={e => count(() => { setPick(Number(e.target.value)); setHalves(0); setPerBar(undefined); })}>
              {music.ways.map((w, i) => <option key={i} value={i}>{w.beat.bpm.toFixed(1)} bpm{i ? '' : ' (likeliest)'}</option>)}
            </select>
          </label>
          <label>Beats in a bar
            <select value={way.beat.perBar} onChange={e => count(() => setPerBar(Number(e.target.value)))}>{BARS.map(n => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <div role="group" aria-label="Where the bars begin"><span>Bars begin</span>
            <button onClick={() => count(() => setHalves(h => h - 1))} data-tip="Every bar begins half a beat earlier. The high click is the first beat of a bar.">½ beat earlier</button>
            <button onClick={() => count(() => setHalves(h => h + 1))} data-tip="Every bar begins half a beat later. The high click is the first beat of a bar.">½ beat later</button>
          </div>
          <label>Key
            <select value={keys.indexOf(key)} onChange={e => setKeyAt(Number(e.target.value))}>
              {keys.map((k, i) => <option key={i} value={i}>{k ? keyName(k) : 'leave the song’s as it is'}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={chords} onChange={e => setChords(e.target.checked)} /> Write the chords to the chord row</label>
        </div>
        <h4>Chords, bar by bar</h4>
        <p className="heard-chords">{heardChords(way, { key, semis, most: SHOWN })}</p>
        <p className="empty">These are guesses. Chords and key come out best where few instruments play at once, without much distortion.</p>
      </>}
    </SmallDialog>
  );
}
