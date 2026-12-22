// Where the song is, in the toolbar: the playhead's bar and beat, the song's length in bars, and behind them a bar that fills as the song
// goes on, with a mark at each end of the part that the tracks view shows. A press
// or a drag on it moves that view, and switches Auto-scroll off, as the view would jump back to the playhead at once. The position is written straight into the page at every frame, without a render (useRaf).
import { useEffect, useMemo, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { clamp } from '../core/params';
import { barCount, lastBarEnd, type Song } from '../core/song';
import { placeInSong, secondsBetween } from '../core/songTime';
import { shareOf } from '../core/timeline';
import { useRaf } from './hooks';
import { minutes } from './songDialog';
import { setSettings, useSettings } from './settings';
import { timelineWindow, useTimelineWindow } from './tracks/timelineWindow';

/** A place in the song in seconds, and the song's length if it has one: "14.2 of 153.1 seconds (0:14 of 2:33)". */
const timeText = (at: number, length: number) =>
  (length ? `${at.toFixed(1)} of ${length.toFixed(1)} seconds (${minutes(at)} of ${minutes(length)})` : `${at.toFixed(1)} seconds (${minutes(at)})`);

/** The room around the texts, in pixels: the padding at both sides and the gap between them (see .tport-at). */
const AROUND = 21;
/** The least width of the box: that of the last place in the song, so that the toolbar stays still while it plays. The slash and its space take a digit's room. */
const widest = (bars: number, beatsPerBar: number) => `calc(${placeInSong(bars * beatsPerBar, beatsPerBar, bars * beatsPerBar).length + `${bars}`.length + 1}ch + ${AROUND}px)`;

/** The marks at the ends of the part of the song that the tracks view shows. Nothing while it shows no timeline. */
function ShownPart({ length }: { length: number }) {
  const stretch = useTimelineWindow();
  if (!stretch) return null;
  const [from, to] = shareOf(stretch, length);
  return <span className="tport-part" aria-hidden="true" style={{ left: `min(${from * 100}%, 100% - 6px)`, width: `max(${(to - from) * 100}%, 6px)` }} />;
}

/** The place in the song, its length and the progress. A song without clips has no end, so only the place shows. */
export function SongPlace({ engine, song }: { engine: Engine; song: Song }) {
  const { transport } = engine, bars = barCount(song);
  const length = useMemo(() => secondsBetween(song, 0, lastBarEnd(song) ?? 0), [song]);
  const box = useRef<HTMLSpanElement>(null), place = useRef<HTMLSpanElement>(null), fill = useRef<HTMLSpanElement>(null);
  const { followPlayhead } = useSettings(), moves = useTimelineWindow() !== null && !!bars;
  /** Brings the place under the pointer to the middle of the tracks view. */
  const moveTo = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    timelineWindow.centre(clamp((e.clientX - r.left) / r.width, 0, 1) * bars * song.beatsPerBar);
  };
  const press = moves ? {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (e.button !== 0 || !e.isPrimary) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); if (followPlayhead) setSettings({ followPlayhead: false }); moveTo(e); },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e); },
  } : {};
  // Each is written only when it changes, as they are read at every frame
  const shown = useRef({ text: '', scale: '', beat: -1 });
  useEffect(() => { shown.current.beat = -1; }, [song]); // the same beat may be at another time now
  useRaf(() => {
    const left = transport.countdown(), at = transport.position(); // left: of the count-in before a recording
    const text = left ? `−${left}` : placeInSong(at, transport.beatsPerBar, bars * song.beatsPerBar);
    if (text !== shown.current.text && place.current) place.current.textContent = shown.current.text = text;
    const scale = `scaleX(${bars ? clamp(at / (bars * song.beatsPerBar), 0, 1).toFixed(3) : 0})`;
    if (scale !== shown.current.scale && fill.current) fill.current.style.transform = shown.current.scale = scale;
    if (at !== shown.current.beat && box.current) {
      shown.current.beat = at;
      box.current.dataset.tipLive = timeText(secondsBetween(song, 0, at), length);
    }
  }, true);

  return (
    <span ref={box} {...press} className={'tport-at' + (bars ? ' long' : '') + (moves ? ' moves' : '')} style={bars ? { minWidth: widest(bars, song.beatsPerBar) } : undefined} role="group" aria-label="Where the song is" data-tip-title="Where the song is" data-tip-hold=""
      data-tip={bars ? `Bar and beat, and the length of the song: ${bars} ${bars === 1 ? 'bar' : 'bars'}. The bar behind fills as the song goes on, and the two marks in it show which part of the song you see in the tracks view.${moves ? ` Press or drag here to move that view${followPlayhead ? ', which switches Auto-scroll off' : ''}.` : ''}`
        : 'Bar and beat. The length of the song shows once it has clips.'}>
      <span className="tport-fill" ref={fill} aria-hidden="true" />
      {!!bars && <ShownPart length={bars * song.beatsPerBar} />}
      <span className="tport-now" ref={place} />
      {!!bars && <span className="tport-len">/ {bars}</span>}
    </span>
  );
}
