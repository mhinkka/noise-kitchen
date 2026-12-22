// Where the song is, in the toolbar: the playhead's bar and beat, the song's length in bars, and behind them a bar that fills as the song
// goes on. The position is written straight into the page at every frame, without a render (useRaf).
import { useMemo, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { clamp } from '../core/params';
import { barCount, lastBarEnd, type Song } from '../core/song';
import { barBeat, secondsBetween } from '../core/songTime';
import { useRaf } from './hooks';
import { minutes } from './songDialog';

/** The place in the song, its length and the progress. A song without clips has no end, so only the place shows. */
export function SongPlace({ engine, song }: { engine: Engine; song: Song }) {
  const { transport } = engine, bars = barCount(song);
  const time = useMemo(() => { const end = lastBarEnd(song); return end ? minutes(secondsBetween(song, 0, end)) : ''; }, [song]);
  const place = useRef<HTMLSpanElement>(null), fill = useRef<HTMLSpanElement>(null);
  // Each is written only when it changes, as they are read at every frame
  const shown = useRef({ text: '', scale: '' });
  useRaf(() => {
    const left = transport.countdown(), at = transport.position(); // left: of the count-in before a recording
    const text = left ? `−${left}` : barBeat(at, transport.beatsPerBar);
    if (text !== shown.current.text && place.current) place.current.textContent = shown.current.text = text;
    const scale = `scaleX(${bars ? clamp(at / (bars * song.beatsPerBar), 0, 1).toFixed(3) : 0})`;
    if (scale !== shown.current.scale && fill.current) fill.current.style.transform = shown.current.scale = scale;
  }, true);

  return (
    <span className={'tport-at' + (bars ? ' long' : '')}
      title={bars ? `Where the song is, as bar and beat, and its length: ${bars} ${bars === 1 ? 'bar' : 'bars'}, ${time} minutes. The bar behind fills as the song goes on.`
        : 'Where the song is: bar and beat. Its length shows once it has clips.'}>
      <span className="tport-fill" ref={fill} aria-hidden="true" />
      {/* As wide as the last place in the song, so that the toolbar stays still while it plays */}
      <span className="tport-now" ref={place} style={{ minWidth: `${barBeat(Math.max(0, bars * song.beatsPerBar - 1), song.beatsPerBar).length}ch` }} />
      {!!bars && <span className="tport-len">/ {bars}</span>}
    </span>
  );
}
