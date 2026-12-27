// What the dialogs that listen to the music of a recording share (tempoDialog.tsx, rebuildDialog.tsx): listening in a worker, what the user chooses of the
// tempo, the bars and the key heard, the fields for that, and hearing the recording with clicks.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { withClicks } from '../../audio/beatClicks';
import { getBuffer } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Progress } from '../../audio/workerRunner';
import { countedAs, type MusicHeard, type WayHeard } from '../../core/analysis/musicHeard';
import { heardFrom } from '../../core/heardSong';
import { keyName, type SongKey } from '../../core/scales';
import type { Song } from '../../core/song';
import { movedKey } from '../../core/songKey';
import { placedClips } from '../../core/timeline';
import { useSampleListening } from '../samples/samplePreview';

/** The bars to choose from, in beats. */
const BARS = [2, 3, 4, 5, 6, 7];

/** What was heard, as the user counts it. base: the way chosen as it was heard; semis: how far the recording is transposed. */
export interface HeardChoice {
  /** The music; null while listening, or where it cannot be read. */
  music: MusicHeard | null; state: 'listening' | 'missing' | 'done'; done: number;
  way?: WayHeard; key?: SongKey; semis: number;
  fields: ReactNode; about: string;
  /** Plays the recording with clicks on the beats, or stops; undefined while it cannot. */
  listen?(): void; playing: boolean;
}

/** Listens to the recording of a clip. more: what else to listen for once its music is known, whose progress goes on from half. It must stay the same between renders. */
export function useHeardMusic(ctx: BaseAudioContext, song: Song, clipId: string, more?: (sample: string, progress: Progress) => Promise<unknown>): HeardChoice {
  const take = placedClips(song, [clipId])[0]?.clip.audio, sample = take?.sample ?? '', semis = Math.round(take?.semis ?? 0);
  const [heard, setHeard] = useState<MusicHeard | 'missing' | null>(null), [done, setDone] = useState(0), [sound, setSound] = useState<AudioBuffer | null>(null);
  /** What the user chose: which tempo, how many half beats later the bars begin, their length, and which key; undefined for as heard. */
  const [pick, setPick] = useState(0), [halves, setHalves] = useState(0), [perBar, setPerBar] = useState<number>(), [keyAt, setKeyAt] = useState(0);
  const listening = useSampleListening();
  useEffect(() => {
    let open = true;
    const share = more ? 0.5 : 1, all = async () => {
      const [found, buffer] = await Promise.all([soundAnalysis.musicOf(ctx, sample, d => { if (open) setDone(d * share); }), getBuffer(ctx, sample)]);
      if (open && more && found?.ways.length) await more(sample, d => { if (open) setDone(share + d * share); });
      return [found, buffer] as const;
    };
    void all().catch(() => [null, null] as const).then(([found, buffer]) => { if (open) { setHeard(found ?? 'missing'); setSound(buffer ?? null); } });
    return () => { open = false; };
  }, [ctx, sample, more]);
  const music = heard === 'missing' ? null : heard, base = music?.ways[pick];
  const way = useMemo(() => (music && base ? (halves || (perBar && perBar !== base.beat.perBar) ? countedAs(music.course, base, { halves, perBar }) : base) : undefined), [music, base, halves, perBar]);
  const heardKeys = way?.harmony.keys, keys = useMemo<(SongKey | undefined)[]>(() => [...(heardKeys?.map(k => movedKey(k.key, semis)) ?? []), undefined], [heardKeys, semis]), key = keys[Math.min(keyAt, keys.length - 1)];
  /** Changes how it is counted; the clicks heard until then are no longer true. */
  const count = (fn: () => void) => { listening.stop(); fn(); };
  return {
    music, state: !heard ? 'listening' : heard === 'missing' ? 'missing' : 'done', done, way, key, semis, playing: !!listening.playing,
    listen: sound && way ? () => listening.toggle(sample, () => withClicks(sound, way.beat), heardFrom(song, clipId)) : undefined,
    about: heard === 'missing' ? 'The recording is not in this browser, or cannot be read.'
      : music && !music.ways.length ? 'No beat was found: nothing in it comes back evenly enough.'
      : music && !music.sure ? 'More than one tempo fits: listen with clicks before you use it.' : 'Listen with clicks to check it.',
    fields: music && way && <>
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
    </>,
  };
}

/** What a dialog says of the listening: how far it is, or what to do with what was found. */
export const HeardState = ({ heard: { state, done, about } }: { heard: HeardChoice }) => (state === 'listening' ? <>
  <p className="empty">Listening to the recording…</p>
  <progress className="bounce-bar" value={done} max={1} aria-label="Listening" />
</> : <p className="empty" role="status">{about}</p>);

/** The button that plays it with clicks. */
export const ListenButton = ({ heard: { listen, playing } }: { heard: HeardChoice }) => <button disabled={!listen} onClick={listen}>{playing ? 'Stop' : 'Listen with clicks'}</button>;
