// The status bar at the bottom of the window: where the line under the mouse and the playhead are, which clips are selected on the tracks and what in an
// editor, and how long the song is, each in bars and beats and in seconds. How they are written is in core/songStatus.ts. The play position is written straight into the page at every frame, without a render (useRaf).
import { memo, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Transport } from '../audio/transport';
import { exactPlace, lengthInBars, secondsText, stretchSeconds } from '../core/songStatus';
import { lastBarEnd, type Song } from '../core/song';
import { placeInSong, secondsBetween } from '../core/songTime';
import { useRaf } from './hooks';
import { clipsSelected, partSelected, useSelected, type SelectedStretch } from './tracks/selectedStretch';
import { beatOfLine, timelineCursor } from './tracks/timelineCursor';

/** How places and lengths are written, for the tooltips. */
const PLACE = 'Bar and beat, and the seconds from the start of the song. A third number is a part of the beat, in hundredths.';
const LENGTH = 'In bars and beats, and in seconds: 2.1 is two bars and a beat.';

/** One thing the bar tells. */
function Item({ name, tip, className = '', children }: { name: string; tip: string; className?: string; children: React.ReactNode }) {
  return <span className={`st-item ${className}`} data-tip-title={name} data-tip={tip}><span className="st-name">{name}</span>{children}</span>;
}

/** Bars and beats, and seconds. */
const Told = ({ beats, secs }: { beats: string; secs: string }) => <><b className="st-beats">{beats}</b><span className="st-secs">{secs}</span></>;

/** The line under the mouse; a dash while there is none, so that the rest stays where it is. */
function CursorItem({ song }: { song: Song }) {
  const beat = useSyncExternalStore(timelineCursor.subscribe, () => beatOfLine());
  return (
    <Item name="Cursor" className="st-cursor" tip={`Where the line under the mouse is, on the grid of Snap. ${PLACE}`}>
      {beat === undefined ? <b className="st-beats">–</b> : <Told beats={exactPlace(beat, song)} secs={stretchSeconds(song, { from: 0, to: beat })} />}
    </Item>
  );
}

/** The playhead. While it moves only whole beats are written, as nobody could read the rest. */
function PlayItem({ song, transport, end }: { song: Song; transport: Transport; end: number }) {
  const beats = useRef<HTMLElement>(null), secs = useRef<HTMLSpanElement>(null), shown = useRef({ beats: '', secs: '' });
  useRaf(() => {
    const at = Math.max(0, transport.position()), atEnd = !!end && Math.abs(at - end) < 1e-6;
    const next = { beats: transport.playing || atEnd ? placeInSong(at, song, end) : exactPlace(at, song), secs: secondsText(secondsBetween(song, 0, at)) };
    if (next.beats !== shown.current.beats && beats.current) beats.current.textContent = next.beats;
    if (next.secs !== shown.current.secs && secs.current) secs.current.textContent = next.secs;
    shown.current = next;
  }, true);
  return (
    <Item name="Playhead" className="st-play" tip={`Where the song plays, or will play from. ${PLACE}`}>
      <b className="st-beats" ref={beats} /><span className="st-secs" ref={secs} />
    </Item>
  );
}

/** Something selected: where it starts and how long it is. Nothing while nothing is. name: what it is called, by how many things it is. */
function SelectedItem({ song, of, name, tip, className }: { song: Song; of: SelectedStretch; name(count: number): string; tip: string; className: string }) {
  const stretch = useSelected(of);
  if (!stretch) return null;
  return (
    <Item name={name(stretch.count ?? 1)} className={className} tip={`${tip} It shows where that starts, and how long it is, each in bars and beats and in seconds.`}>
      <span className="st-from"><Told beats={exactPlace(stretch.from, song)} secs={stretchSeconds(song, { from: 0, to: stretch.from })} /></span>
      <span className="st-name">length</span>
      <Told beats={lengthInBars(stretch, song)} secs={stretchSeconds(song, stretch)} />
    </Item>
  );
}
const clipsNamed = (n: number) => (n === 1 ? 'Clip' : `${n} clips`), partNamed = () => 'Selection';

/** The bar. */
export const StatusBar = memo(function StatusBar({ song, transport }: { song: Song; transport: Transport }) {
  const end = useMemo(() => lastBarEnd(song) ?? 0, [song]), whole = { from: 0, to: end };
  return (
    <div className="st-box"><div className="st-bar" role="group" aria-label="Status">
      <CursorItem song={song} />
      <PlayItem song={song} transport={transport} end={end} />
      <SelectedItem song={song} of={clipsSelected} name={clipsNamed} className="st-clip" tip="The clip selected on the tracks, or all of them, from the start of the first to the end of the last." />
      <SelectedItem song={song} of={partSelected} name={partNamed} className="st-sel" tip="What is selected in the piano roll, the drum view, the recording editor or a take: the notes, the part, or else the beats chosen on the ruler." />
      <Item name="Song" className="st-song" tip={`How long the song is, to the end of its last bar. ${LENGTH}`}><Told beats={lengthInBars(whole, song)} secs={stretchSeconds(song, whole)} /></Item>
    </div></div>
  );
});
