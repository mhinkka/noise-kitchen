// Where the song is, in the toolbar: the playhead's bar and beat, the song's length in bars, and behind them a bar that fills as the song
// goes on. The position is written straight into the page at every frame, without a render (useRaf).
import { useEffect, useMemo, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { clamp } from '../core/params';
import { barCount, lastBarEnd, type Song } from '../core/song';
import { barBeat, secondsBetween } from '../core/songTime';
import { useRaf } from './hooks';
import { minutes } from './songDialog';

/** A place in the song in seconds, and the song's length if it has one: "14.2 of 153.1 seconds (0:14 of 2:33)". */
const timeText = (at: number, length: number) =>
  (length ? `${at.toFixed(1)} of ${length.toFixed(1)} seconds (${minutes(at)} of ${minutes(length)})` : `${at.toFixed(1)} seconds (${minutes(at)})`);

/** The room around the texts, in pixels: the padding at both sides and the gap between them (see .tport-at). */
const AROUND = 21;
/** The least width of the box: that of the last place in the song, so that the toolbar stays still while it plays. The slash and its space take a digit's room. */
const widest = (bars: number, beatsPerBar: number) => `calc(${barBeat(bars * beatsPerBar - 1, beatsPerBar).length + `${bars}`.length + 1}ch + ${AROUND}px)`;

/** The place in the song, its length and the progress. A song without clips has no end, so only the place shows. */
export function SongPlace({ engine, song }: { engine: Engine; song: Song }) {
  const { transport } = engine, bars = barCount(song);
  const length = useMemo(() => secondsBetween(song, 0, lastBarEnd(song) ?? 0), [song]);
  const box = useRef<HTMLSpanElement>(null), place = useRef<HTMLSpanElement>(null), fill = useRef<HTMLSpanElement>(null);
  // Each is written only when it changes, as they are read at every frame
  const shown = useRef({ text: '', scale: '', beat: -1 });
  useEffect(() => { shown.current.beat = -1; }, [song]); // the same beat may be at another time now
  useRaf(() => {
    const left = transport.countdown(), at = transport.position(); // left: of the count-in before a recording
    const text = left ? `−${left}` : barBeat(at, transport.beatsPerBar);
    if (text !== shown.current.text && place.current) place.current.textContent = shown.current.text = text;
    const scale = `scaleX(${bars ? clamp(at / (bars * song.beatsPerBar), 0, 1).toFixed(3) : 0})`;
    if (scale !== shown.current.scale && fill.current) fill.current.style.transform = shown.current.scale = scale;
    if (at !== shown.current.beat && box.current) {
      shown.current.beat = at;
      box.current.dataset.tipLive = timeText(secondsBetween(song, 0, at), length);
    }
  }, true);

  return (
    <span ref={box} className={'tport-at' + (bars ? ' long' : '')} style={bars ? { minWidth: widest(bars, song.beatsPerBar) } : undefined} role="group" aria-label="Where the song is" data-tip-title="Where the song is" data-tip-hold=""
      data-tip={bars ? `Bar and beat, and the length of the song: ${bars} ${bars === 1 ? 'bar' : 'bars'}. The bar behind fills as the song goes on.`
        : 'Bar and beat. The length of the song shows once it has clips.'}>
      <span className="tport-fill" ref={fill} aria-hidden="true" />
      <span className="tport-now" ref={place} />
      {!!bars && <span className="tport-len">/ {bars}</span>}
    </span>
  );
}
