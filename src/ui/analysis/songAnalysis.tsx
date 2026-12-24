// The song in the Analyse window: the whole mix or a track of it, over the bars that loop or are on screen, and over it another track or the rest of the mix,
// to see where they cover each other. The bars are rendered silently, as an export is, once for each piece looked at.
import { useEffect, useMemo, useState } from 'react';
import { bufferOf } from '../../audio/zoneSounds';
import { renderSong } from '../../audio/offline';
import { soundAnalysis, type Pictured } from '../../audio/soundAnalysis';
import { pieceOf, stretchesOf, type SongPiece } from '../../core/analysis/songParts';
import { barEarlier, barNumberAt, barsBetween } from '../../core/bars';
import { barsText } from '../../core/ai/measureTool';
import { isEffectTrack } from '../../core/sends';
import { trackName, type Song } from '../../core/song';
import { barBeat, beatsIn, secondsBetween } from '../../core/songTime';
import type { BeatStretch } from '../tracks/timelineWindow';
import { AnalysisView } from './analysisView';
import type { TimeMark } from './picture';
import { FactRow } from './sampleAnalysis';

/** A piece of the song rendered and analysed. */
interface Rendered { sound: AudioBuffer; found: Pictured }
/** How one goes: how much is done, what came of it, or why nothing did. */
type Progress = { done: number } | { rendered: Rendered } | { failed: string };

/** Renders a piece of a song between two beats, from a bar before them, so that what rings on from there is heard. */
async function render(s: Song, piece: SongPiece, { from, to }: BeatStretch, rate: number, cancelled: () => boolean, onProgress: (done: number) => void): Promise<Rendered | null> {
  const song = pieceOf(s, piece);
  if (!song) return null;
  const early = barEarlier(s, from), all = await renderSong(song, { from: early, to, tail: 0 }, { sampleRate: rate, cancelled, onProgress });
  const skip = Math.round(secondsBetween(s, early, from) * rate);
  const sound = bufferOf(Array.from({ length: all.numberOfChannels }, (_, c) => all.getChannelData(c).slice(Math.min(skip, all.length - 1))), rate);
  return { sound, found: await soundAnalysis.pictureOf(sound) };
}

const keyOf = (p: SongPiece, at: BeatStretch) => `${JSON.stringify(p)} ${at.from} ${at.to}`;
/** A piece as the value of a list, and back. */
const valueOf = (p: SongPiece | null) => (p === null ? '' : p === 'mix' ? 'mix' : 'track' in p ? `t ${p.track}` : `w ${p.without}`);
const pieceFrom = (v: string): SongPiece | null => (!v ? null : v === 'mix' ? 'mix' : v.startsWith('t ') ? { track: v.slice(2) } : { without: v.slice(2) });

/** The view. song: as it was when the window opened; track: the track it opened for, or null for the whole mix; seen: the beats on screen. */
export function SongAnalysis({ song, track, seen, rate }: { song: Song; track: string | null; seen: BeatStretch | null; rate: number }) {
  const [stretches] = useState(() => stretchesOf(song, seen)), [which, setWhich] = useState(0), at = stretches[which].at;
  const [piece, setPiece] = useState<SongPiece>(track ? { track } : 'mix'), [other, setOther] = useState<SongPiece | null>(null);
  const [all, setAll] = useState<ReadonlyMap<string, Progress>>(new Map());
  const tracks = song.tracks.filter(t => !isEffectTrack(t)), nameOf = (p: SongPiece) => (p === 'mix' ? 'The whole mix' : 'track' in p ? trackName(song.tracks.find(t => t.id === p.track)!) : 'the rest of the mix');
  const wanted = useMemo(() => [piece, other].filter((p): p is SongPiece => p !== null), [piece, other]);
  const missing = wanted.find(p => { const x = all.get(keyOf(p, at)); return !x || 'done' in x; }), missingKey = missing && keyOf(missing, at);

  // One at a time: the picture first, then what goes over it
  useEffect(() => {
    if (!missing || !missingKey) return;
    let on = true;
    const tell = (p: Progress) => { if (on) setAll(m => new Map(m).set(missingKey, p)); };
    render(song, missing, at, rate, () => !on, done => tell({ done })).then(
      r => tell(r ? { rendered: r } : { failed: 'Nothing of it can be heard now: it is off, muted, silenced by a solo, or has neither an AUDIO module nor a recording.' }),
      () => tell({ failed: 'It could not be played here: it is too heavy for this computer, or the browser cannot do it.' }));
    return () => { on = false; };
    // Only a new piece starts a render: its own progress must not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingKey, song, rate]);

  const marks = useMemo(() => {
    const mark = (beat: number): TimeMark => ({ at: secondsBetween(song, at.from, beat), text: `${barNumberAt(song, beat)}` });
    return [...barsBetween(song, at.from, at.to).map(b => mark(b.start)), mark(at.to)];
  }, [song, at]);
  const main = all.get(keyOf(piece, at)), over = other && all.get(keyOf(other, at));
  const pct = (p?: Progress | null) => `${Math.round((p && 'done' in p ? p.done : 0) * 100)}%`;
  const overName = other && nameOf(other), overPicture = over && 'rendered' in over ? over.rendered.found.picture : undefined;
  const shownOver = useMemo(() => (overName && overPicture ? { name: overName, picture: overPicture } : undefined), [overName, overPicture]);
  const mine = piece !== 'mix' && 'track' in piece ? piece.track : null;
  return <>
    <div className="ana-pick">
      <label>Show <select value={valueOf(piece)} onChange={e => { setPiece(pieceFrom(e.target.value)!); setOther(null); }}>
        <option value="mix">The whole mix</option>
        {tracks.map(t => <option key={t.id} value={`t ${t.id}`}>{trackName(t)}</option>)}
      </select></label>
      {mine && tracks.length > 1 && <label>over <select value={valueOf(other)} onChange={e => setOther(pieceFrom(e.target.value))} aria-label="What to compare it with">
        <option value="">nothing</option>
        <option value={`w ${mine}`}>the rest of the mix</option>
        {tracks.filter(t => t.id !== mine).map(t => <option key={t.id} value={`t ${t.id}`}>{trackName(t)}</option>)}
      </select></label>}
      {stretches.length > 1
        ? <label>in <select value={which} onChange={e => setWhich(Number(e.target.value))} aria-label="Which bars">{stretches.map((s, i) => <option key={s.id} value={i}>{s.id === 'loop' ? 'the loop' : 'the bars on screen'}: {barsText(song, s.at)}</option>)}</select></label>
        : <span>in {barsText(song, at)}</span>}
    </div>
    {main && 'rendered' in main
      ? <AnalysisView key={keyOf(piece, at)} name={nameOf(piece)} sound={main.rendered.sound} found={main.rendered.found} over={shownOver} marks={marks}
        barAt={secs => `bar ${barBeat(at.from + beatsIn(song, at.from, secs), song)}`}>
        <FactRow facts={main.rendered.found.facts} song />
      </AnalysisView>
      : <p className="ana-wait" role="status">{main && 'failed' in main ? main.failed : `Playing these bars silently… ${pct(main)}`}</p>}
    {main && 'rendered' in main && other && !shownOver && <p className="ana-legend" role="status">{over && 'failed' in over ? `${overName}: ${over.failed}` : `Playing ${overName}… ${pct(over)}`}</p>}
  </>;
}
